import type { CapabilityOperationLookup, CapabilityResult, HuhuEvent, WorkbenchEndpoint } from "@huhu/contracts";

export type EngineEndpoint = WorkbenchEndpoint;

export function terminalToken(endpoint: EngineEndpoint): string | undefined {
  return endpoint.host.kind === "desktop" ? endpoint.host.token : undefined;
}

type VerifySession = () => Promise<"same" | "changed" | "offline">;
const verifiers = new WeakMap<EngineEndpoint, VerifySession>();
export function bindBrowserVerifier(endpoint: EngineEndpoint, verify: VerifySession) {
  verifiers.set(endpoint, verify);
  return () => {
    if (verifiers.get(endpoint) === verify) verifiers.delete(endpoint);
  };
}
export async function verifySession(endpoint: EngineEndpoint) {
  if (endpoint.host.kind === "desktop") return "same";
  return (await verifiers.get(endpoint)?.()) ?? "offline";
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

export interface EventCursor {
  epoch: string;
  seq: number;
}
type ObserveCursor = (mark: EventCursor | undefined) => void;

export interface CallOptions {
  observeCursor?: ObserveCursor;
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
    readonly retryable = false,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "CapabilityError";
  }
}

let nextConnectionGeneration = 0;

/** Engine HTTP 客户端：调用能力；业务错误抛 CapabilityError。 */
export class EngineClient {
  readonly connectionGeneration = ++nextConnectionGeneration;
  // Imperative readers (notably open document sessions) are not QueryCache entries.
  private readonly snapshots = new Set<ObserveCursor>();
  // Imperative work may outlive a pane, but not the provider's event continuity.
  private readonly sessionObservers = new Set<(event?: HuhuEvent) => void>();
  onSessionObservation(observe: (event?: HuhuEvent) => void) {
    this.sessionObservers.add(observe);
    return () => {
      this.sessionObservers.delete(observe);
    };
  }
  observeSession(event?: HuhuEvent) {
    for (const observe of Array.from(this.sessionObservers)) observe(event);
  }
  onSnapshot(check: ObserveCursor) {
    this.snapshots.add(check);
    return () => {
      this.snapshots.delete(check);
    };
  }
  reconcileSnapshot(hello?: EventCursor) {
    // Subscription changes during a check apply to the next watermark.
    const current = Array.from(this.snapshots);
    for (const check of current) check(hello);
  }

  constructor(
    readonly endpoint: EngineEndpoint,
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  get vaultId(): string {
    return this.endpoint.vaultId;
  }

  private async request<T>(
    url: string | URL,
    init: RequestInit,
    signal: AbortSignal | undefined,
    consume: (res: Response) => Promise<T>,
    observeCursor?: ObserveCursor,
  ): Promise<T> {
    const lifetime = browserSessionLifetime(this.endpoint);
    if (lifetime?.signal.aborted)
      throw new CapabilityError("UNAUTHENTICATED", "浏览器会话已失效", { outcome: "rejected" });
    // Disconnect this response before freezing the session. Aborting its own
    // fetch would also discard a 401 body that proves the write was rejected.
    const relay = new AbortController();
    const revoke = () => relay.abort(lifetime?.signal.reason);
    lifetime?.signal.addEventListener("abort", revoke, { once: true });
    try {
      const combined = lifetime ? (signal ? AbortSignal.any([signal, relay.signal]) : relay.signal) : signal;
      const response = await this.fetchImpl(url, { ...init, ...(combined && { signal: combined }) });
      if (observeCursor) {
        const epoch = response.headers.get("x-huhu-event-epoch");
        const seq = response.headers.get("x-huhu-event-seq");
        observeCursor(
          epoch && seq && /^\d+$/.test(seq) && Number.isSafeInteger(Number(seq))
            ? { epoch, seq: Number(seq) }
            : undefined,
        );
      }
      if (response.status === 401 && lifetime) {
        lifetime.signal.removeEventListener("abort", revoke);
        lifetime.abort();
      }
      return await consume(response);
    } finally {
      lifetime?.signal.removeEventListener("abort", revoke);
    }
  }

  private async decode(res: Response, write = false): Promise<unknown> {
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      /* A proxy or an interrupted stream may not return JSON. */
    }
    const error =
      json && typeof json === "object" && "ok" in json && json.ok === false && "error" in json ? json.error : null;
    const structured =
      error &&
      typeof error === "object" &&
      "code" in error &&
      typeof error.code === "string" &&
      "message" in error &&
      typeof error.message === "string"
        ? (error as {
            code: string;
            message: string;
            details?: Record<string, unknown>;
            retryable?: boolean;
            retryAfterMs?: number;
          })
        : undefined;
    if (res.status === 401) {
      const details = structured?.details;
      const outcome = details?.["outcome"] === "rejected" ? "rejected" : "unknown";
      throw new CapabilityError(
        "UNAUTHENTICATED",
        this.endpoint.host.kind === "desktop" ? "引擎令牌失效" : "浏览器会话已失效",
        write ? { ...details, outcome } : details,
      );
    }
    if (res.ok && !structured && json !== undefined) return json;
    const limited = res.status === 429;
    const header = res.headers.get("retry-after")?.trim();
    const fromHeader = header
      ? /^\d+$/.test(header)
        ? Number(header) * 1000
        : Math.max(0, Date.parse(header) - Date.now())
      : undefined;
    const delay = structured?.retryAfterMs ?? structured?.details?.["retryAfterMs"] ?? fromHeader;
    const retryAfterMs = typeof delay === "number" && Number.isFinite(delay) && delay >= 0 ? delay : undefined;
    const rejected = [400, 403, 404, 405, 413, 415, 429].includes(res.status);
    const details = structured
      ? structured.details
      : write
        ? { outcome: rejected ? "rejected" : "unknown" }
        : undefined;
    throw new CapabilityError(
      structured?.code ??
        (res.status === 403 ? "PERMISSION_DENIED" : rejected && !limited ? "INVALID_INPUT" : "INTERNAL"),
      structured?.message ?? (limited ? "并发调用过多" : `引擎返回了无法解析的响应（HTTP ${res.status}）`),
      retryAfterMs === undefined ? details : { ...details, retryAfterMs },
      structured?.retryable ?? limited,
      retryAfterMs,
    );
  }

  private discovery = 0;
  private dashboardIntent: boolean | undefined;
  dashboardIntentSupported() {
    return this.dashboardIntent;
  }
  resetDiscovery() {
    this.discovery++;
    this.dashboardIntent = undefined;
  }

  async capabilities(signal: AbortSignal, observeCursor?: ObserveCursor): Promise<{ name: string }[]> {
    const headers = new Headers();
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    const generation = ++this.discovery;
    const { result, intent } = await this.request(
      `${this.endpoint.baseUrl}/api/v1/capabilities?view=names`,
      { headers, cache: "no-store" },
      signal,
      async (res) => ({ result: await this.decode(res), intent: res.headers.get("x-huhu-dashboard-intent") }),
      observeCursor,
    );
    if (
      !Array.isArray(result) ||
      !result.every(
        (entry): entry is { name: string } =>
          typeof entry === "object" &&
          entry !== null &&
          "name" in entry &&
          typeof entry.name === "string" &&
          entry.name.length > 0,
      )
    ) {
      throw new CapabilityError("INTERNAL", "引擎返回了无效的能力目录");
    }
    if (!signal.aborted && !browserSessionLifetime(this.endpoint)?.signal.aborted && generation === this.discovery) {
      this.dashboardIntent =
        result.some(({ name }) => name === "home.dashboard.update") && (intent === "1" || intent === "0")
          ? intent === "1"
          : undefined;
    }
    return result.map(({ name }) => ({ name }));
  }

  /** Query the original write under this endpoint's authenticated identity. */
  async readOperation<T>(lookup: CapabilityOperationLookup, signal?: AbortSignal): Promise<T> {
    const headers = new Headers();
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    const url = new URL("/api/v1/operations", this.endpoint.baseUrl);
    url.search = new URLSearchParams(lookup).toString();
    return this.request(url, { headers, cache: "no-store" }, signal, (res) => this.result<T>(res));
  }

  async call<T>(capability: string, input: unknown = {}, opts: CallOptions = {}): Promise<T> {
    const idempotencyKey = opts.idempotencyKey ?? (opts.write ? createRequestId() : undefined);
    const body = { capability, input, requestId: createRequestId(), idempotencyKey, intentKey: opts.intentKey };
    const headers = new Headers({ "content-type": "application/json" });
    if (this.endpoint.host.kind === "desktop") headers.set("authorization", `Bearer ${this.endpoint.host.token}`);
    return this.request(
      `${this.endpoint.baseUrl}/api/v1/call`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      },
      opts.signal,
      (res) => this.result<T>(res, opts.write),
      opts.observeCursor,
    );
  }

  async uploadBrowserTransfer<T>(handle: string, file: File, signal: AbortSignal): Promise<T> {
    if (this.endpoint.host.kind !== "browser") throw new CapabilityError("PERMISSION_DENIED", "需要浏览器会话");
    try {
      return await this.request(
        "/api/v1/transfers/" + encodeURIComponent(handle),
        {
          method: "PUT",
          credentials: "same-origin",
          redirect: "error",
          headers: { "content-type": "application/octet-stream" },
          body: file,
        },
        signal,
        (res) => this.result<T>(res, true),
      );
    } catch (error) {
      if (signal.aborted) throw error;
      if (error instanceof CapabilityError) {
        if (error.details?.["outcome"] !== "unknown") throw error;
        throw new CapabilityError(error.code, error.message, { ...error.details, handle }, false, error.retryAfterMs);
      }
      throw new CapabilityError("INTERNAL", "数据包上传连接中断。", { outcome: "unknown", handle });
    }
  }

  private async result<T>(res: Response, write = false): Promise<T> {
    const json = (await this.decode(res, write)) as CapabilityResult<T> | null;
    if (json?.ok !== true || !("data" in json))
      throw new CapabilityError(
        "INTERNAL",
        `引擎返回了无法解析的响应（HTTP ${res.status}）`,
        write ? { outcome: "unknown" } : undefined,
      );
    return json.data;
  }
}

export type EngineEventHandler = (e: HuhuEvent & { seq: number }) => void;

export interface EventStreamOptions {
  onEvent: EngineEventHandler;
  /** 需要全量刷新（Engine 重启或补发缓冲溢出）。 */
  onResync(gap?: EventCursor): void;
  onHeartbeat?(serverNowMs: number): void;
  onState?(s: "connected" | "reconnecting", hello?: EventCursor): void;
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
  private lastFrame = 0;
  private connected = false;

  get healthy(): boolean {
    return this.connected && Date.now() - this.lastFrame < 35_000;
  }

  checkHeartbeat(): void {
    if (this.ws && Date.now() - this.lastFrame >= 35_000) {
      const stale = this.ws;
      this.ws = null;
      stale.close();
      this.reconnect();
    }
  }

  private reconnect() {
    this.connected = false;
    if (this.closed) return;
    this.o.onState?.("reconnecting");
    if (!this.closed)
      this.timer = setTimeout(() => this.retryNow(), (this.o.backoffMs ?? defaultBackoff)(this.attempt++));
  }

  /** The button and the timer consume the same scheduled reconnect and cursor. */
  retryNow(): void {
    if (this.closed || this.ws || this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.connect();
  }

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
    const ws = new WS(
      url.toString(),
      this.endpoint.host.kind === "desktop" ? [`bearer.${this.endpoint.host.token}`] : undefined,
    );
    this.ws = ws;
    this.lastFrame = Date.now();
    ws.onopen = () => {
      if (this.closed || this.ws !== ws) return;
      this.attempt = 0;
      // A resumed connection may have no missed events and receive no frame.
      if (this.lastSeq !== null) {
        this.connected = true;
        this.lastFrame = Date.now();
        this.o.onState?.("connected");
      }
    };
    ws.onmessage = (m) => {
      if (this.closed || this.ws !== ws) return;
      const msg = JSON.parse(String(m.data)) as {
        type: string;
        seq: number;
        epoch?: string;
        vaultId?: string;
        reason?: string;
        serverNowMs?: number;
      };
      const previousEpoch = this.epoch;
      const previousSeq = this.lastSeq;
      const expired = this.connected && !this.healthy;
      this.lastFrame = Date.now();
      const changed = this.epoch !== null && msg.epoch !== undefined && msg.epoch !== this.epoch;
      if (msg.epoch) this.epoch = msg.epoch;
      if (msg.type === "hello") {
        this.lastSeq = msg.seq;
        if (changed) this.o.onResync();
        this.connected = true;
        this.o.onState?.("connected", msg.epoch ? { epoch: msg.epoch, seq: msg.seq } : undefined);
        return;
      }
      const heartbeat = msg.type === "heartbeat";
      const gap = this.lastSeq !== null && msg.seq !== this.lastSeq + (heartbeat ? 0 : 1);
      this.lastSeq = msg.seq;
      if (
        msg.type === "resync" &&
        msg.reason === "history-gap" &&
        (!msg.vaultId || msg.vaultId === this.endpoint.vaultId) &&
        typeof msg.epoch === "string" &&
        msg.epoch &&
        msg.epoch === previousEpoch &&
        previousSeq !== null &&
        Number.isSafeInteger(previousSeq) &&
        previousSeq >= 0 &&
        Number.isSafeInteger(msg.seq) &&
        msg.seq > previousSeq
      )
        this.o.onResync({ epoch: msg.epoch, seq: msg.seq });
      else if (msg.type === "resync" || changed || gap || expired) this.o.onResync();
      else if (
        heartbeat &&
        this.connected &&
        previousEpoch &&
        msg.epoch === previousEpoch &&
        typeof msg.serverNowMs === "number" &&
        Number.isSafeInteger(msg.serverNowMs) &&
        Math.abs(msg.serverNowMs) <= 8.64e15
      )
        this.o.onHeartbeat?.(msg.serverNowMs);
      if (!heartbeat && msg.type !== "resync" && msg.vaultId === this.endpoint.vaultId)
        this.o.onEvent(msg as unknown as HuhuEvent & { seq: number });
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.reconnect();
    };
  }

  close(): void {
    this.closed = true;
    this.connected = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.ws?.close();
  }
}
