import type { CapabilityOperationLookup, CapabilityResult, HuhuEvent, WorkbenchEndpoint } from "@huhu/contracts";

export type EngineEndpoint = WorkbenchEndpoint;

export function terminalToken(endpoint: EngineEndpoint): string | undefined {
  return endpoint.host.kind === "desktop" ? endpoint.host.token : undefined;
}

const browserSessionControllers = new WeakMap<EngineEndpoint, AbortController>();

export function browserSessionLifetime(endpoint: EngineEndpoint): AbortController | undefined {
  if (endpoint.host.kind !== "browser") return undefined;
  let lifetime = browserSessionControllers.get(endpoint);
  if (!lifetime) {
    lifetime = new AbortController();
    browserSessionControllers.set(endpoint, lifetime);
  }
  return lifetime;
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

  private signalFor(signal?: AbortSignal): AbortSignal | undefined {
    const lifetime = browserSessionLifetime(this.endpoint);
    if (lifetime?.signal.aborted) throw new CapabilityError("UNAUTHENTICATED", "浏览器会话已失效");
    return lifetime && signal ? AbortSignal.any([lifetime.signal, signal]) : (lifetime?.signal ?? signal);
  }

  private rejectExpired(response: Response) {
    if (response.status !== 401) return;
    browserSessionLifetime(this.endpoint)?.abort();
    throw new CapabilityError("UNAUTHENTICATED", this.endpoint.host.kind === "desktop" ? "引擎令牌失效" : "浏览器会话已失效");
  }

  async capabilities(signal: AbortSignal): Promise<{ name: string }[]> {
    const headers = new Headers();
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    const response = await this.fetchImpl(`${this.endpoint.baseUrl}/api/v1/capabilities?view=names`, { headers, signal: this.signalFor(signal)! });
    this.rejectExpired(response);
    if (!response.ok) throw new Error("无法读取当前会话的能力目录");
    const result: unknown = await response.json();
    if (!Array.isArray(result) || !result.every((entry): entry is { name: string } => typeof entry === "object" && entry !== null && "name" in entry && typeof entry.name === "string" && entry.name.length > 0)) {
      throw new Error("引擎返回了无效的能力目录");
    }
    return result.map(({ name }) => ({ name }));
  }

  /** Query the original write under this endpoint's authenticated identity. */
  async readOperation<T>(lookup: CapabilityOperationLookup, signal?: AbortSignal): Promise<T> {
    const headers = new Headers();
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    const url = new URL("/api/v1/operations", this.endpoint.baseUrl);
    url.search = new URLSearchParams(lookup).toString();
    const requestSignal = this.signalFor(signal);
    const response = await this.fetchImpl(url, { headers, cache: "no-store", ...(requestSignal && { signal: requestSignal }) });
    return this.result<T>(response);
  }

  async call<T>(capability: string, input: unknown = {}, opts: CallOptions = {}): Promise<T> {
    const signal = this.signalFor(opts.signal);
    const idempotencyKey = opts.idempotencyKey ?? (opts.write ? createRequestId() : undefined);
    const body = { capability, input, requestId: createRequestId(), idempotencyKey, intentKey: opts.intentKey };
    const headers = new Headers({ "content-type": "application/json" });
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    const res = await this.fetchImpl(`${this.endpoint.baseUrl}/api/v1/call`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
    return this.result<T>(res, opts.write);
  }

  private async result<T>(res: Response, write = false): Promise<T> {
    this.rejectExpired(res);
    let json: CapabilityResult<T>;
    try {
      json = (await res.json()) as CapabilityResult<T>;
    } catch {
      throw new CapabilityError("INTERNAL", `引擎返回了无法解析的响应（HTTP ${res.status}）`, write ? { outcome: "unknown" } : undefined);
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
    const ws = new WS(url.toString(), this.endpoint.host.kind === "desktop" ? [`bearer.${this.endpoint.host.token}`] : undefined);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      // A resumed connection may have no missed events and receive no frame.
      if (this.lastSeq !== null) this.o.onState?.("connected");
    };
    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as { type: string; seq: number; epoch?: string; vaultId?: string };
      if (msg.epoch) this.epoch = msg.epoch;
      if (msg.type === "hello") {
        this.lastSeq = msg.seq;
        // The server has registered this subscriber before sending its initial sequence.
        this.o.onState?.("connected");
      } else if (msg.type === "resync") {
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
      if (this.closed) return;
      this.timer = setTimeout(() => this.connect(), (this.o.backoffMs ?? defaultBackoff)(this.attempt++));
    };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }
}
