import type { CapabilityResult, HuhuEvent } from "@huhu/contracts";

export interface EngineEndpoint {
  baseUrl: string;
  /** 桌面使用回环令牌，浏览器由同源会话 cookie 鉴权。 */
  token?: string;
  vaultId: string;
  /** Scope for local drafts. This identifier does not authenticate requests. */
  browserSessionId?: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** 普通请求 ID 在 LAN HTTP 上使用 32 位十六进制。 */
export function createRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
}

/** 生成 UUID v4，包括 `randomUUID` 不可用的普通 LAN HTTP。 */
export function randomUuidV4(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // 按 RFC 9562 §5.4 设置版本与变体位，保留 122 个随机位。
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface CallOptions {
  write?: boolean;
  signal?: AbortSignal;
  /** 失败后核实或重交同一次操作时复用原键。 */
  idempotencyKey?: string;
  /** 启用持久意图的能力通过此键恢复操作。 */
  intentKey?: string;
}

export class CapabilityError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "CapabilityError";
  }
}

let nextConnectionGeneration = 0;

/** Engine HTTP 客户端：调用能力；业务错误抛 CapabilityError。 */
export class EngineClient {
  readonly connectionGeneration = ++nextConnectionGeneration;

  constructor(
    readonly endpoint: EngineEndpoint,
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  get vaultId(): string {
    return this.endpoint.vaultId;
  }

  async capabilities(signal: AbortSignal, view?: "names"): Promise<{ name: string }[]> {
    const headers = new Headers();
    if (this.endpoint.token) headers.set("authorization", `Bearer ${this.endpoint.token}`);
    const search = view ? `?${new URLSearchParams({ view })}` : "";
    const response = await this.fetchImpl(`${this.endpoint.baseUrl}/api/v1/capabilities${search}`, { headers, signal });
    if (!response.ok) throw new Error("无法读取当前会话的能力目录");
    return (await response.json()) as { name: string }[];
  }

  async call<T>(capability: string, input: unknown = {}, opts: CallOptions = {}): Promise<T> {
    const idempotencyKey = opts.idempotencyKey ?? (opts.write ? createRequestId() : undefined);
    const body = { capability, input, requestId: createRequestId(), idempotencyKey, intentKey: opts.intentKey };
    const headers = new Headers({ "content-type": "application/json" });
    if (this.endpoint.token) headers.set("authorization", `Bearer ${this.endpoint.token}`);
    const res = await this.fetchImpl(`${this.endpoint.baseUrl}/api/v1/call`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (res.status === 401) throw new CapabilityError("UNAUTHENTICATED", this.endpoint.token ? "引擎令牌失效" : "浏览器会话已失效");
    let json: CapabilityResult<T>;
    try {
      json = (await res.json()) as CapabilityResult<T>;
    } catch {
      throw new CapabilityError("INTERNAL", `引擎返回了无法解析的响应（HTTP ${res.status}）`, opts.write ? { outcome: "unknown" } : undefined);
    }
    if (!json.ok) throw new CapabilityError(json.error.code, json.error.message, json.error.details);
    return json.data;
  }
}

export type EngineEventHandler = (e: HuhuEvent & { seq: number }) => void;

export interface EventStreamOptions {
  onEvent: EngineEventHandler;
  /** 需要全量刷新（Engine 重启或补发缓冲溢出）。 */
  onResync(): void;
  onState?(s: "connected" | "reconnecting"): void;
  /** 注入以便测试。 */
  WebSocketImpl?: typeof WebSocket;
  backoffMs?: (attempt: number) => number;
}

export const defaultBackoff = (attempt: number): number => Math.min(15_000, 500 * 2 ** attempt);

/** WS 事件流：带 lastSeq/epoch 重连，指数退避；丢弃其他 Vault 的事件。 */
export class EventStream {
  private ws: WebSocket | null = null;
  private lastSeq: number | null = null;
  private epoch: string | null = null;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private readonly endpoint: EngineEndpoint,
    private readonly o: EventStreamOptions,
  ) {}

  start(): void {
    this.connect();
  }

  private connect(): void {
    if (this.closed) return;
    const WS = this.o.WebSocketImpl ?? WebSocket;
    const url = new URL(this.endpoint.baseUrl.replace(/^http/, "ws") + "/ws/events");
    if (this.lastSeq !== null) url.searchParams.set("lastSeq", String(this.lastSeq));
    if (this.epoch !== null) url.searchParams.set("epoch", this.epoch);
    const ws = new WS(url.toString(), this.endpoint.token ? [`bearer.${this.endpoint.token}`] : undefined);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.o.onState?.("connected");
    };
    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as { type: string; seq: number; epoch?: string; vaultId?: string };
      if (msg.epoch) this.epoch = msg.epoch;
      if (msg.type === "hello") this.lastSeq = msg.seq;
      else if (msg.type === "resync") {
        this.lastSeq = msg.seq;
        this.o.onResync();
      } else {
        this.lastSeq = msg.seq;
        if (msg.vaultId === this.endpoint.vaultId) this.o.onEvent(msg as unknown as HuhuEvent & { seq: number });
      }
    };
    ws.onclose = () => {
      if (this.closed) return;
      this.o.onState?.("reconnecting");
      this.timer = setTimeout(() => this.connect(), (this.o.backoffMs ?? defaultBackoff)(this.attempt++));
    };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }
}
