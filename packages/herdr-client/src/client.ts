import net from "node:net";
import { HuhuError } from "@huhu/contracts";
import { FrameDecoder, FrameKind, MAX_PAYLOAD, creditFrame, encodeFrame, resizeFrame, type Frame } from "./frames.js";

export interface RpcError {
  code: number;
  message: string;
  data?: { kind?: string; hint?: string };
}

export class HerdrError extends Error {
  constructor(readonly rpc: RpcError) {
    super(rpc.message);
    this.name = "HerdrError";
  }
  get kind(): string | undefined {
    return this.rpc.data?.kind;
  }
}

interface Pending {
  resolve(v: unknown): void;
  reject(e: unknown): void;
  switchToFramed: boolean;
}

export interface CoreHello {
  core: { id: string; name: string };
  version: string;
  generation: number;
  features: string[];
  methods: string[];
  framed: boolean;
}

export function verifyCoreHello(
  value: unknown,
  methods: readonly string[] = [],
  features: readonly string[] = [],
): CoreHello {
  const hello = value as Partial<CoreHello> | null;
  const advertisedMethods = hello?.methods;
  const advertisedFeatures = hello?.features;
  if (
    hello?.generation !== 1 ||
    typeof hello.core?.id !== "string" ||
    !hello.core.id ||
    typeof hello.core.name !== "string" ||
    typeof hello.version !== "string" ||
    typeof hello.framed !== "boolean" ||
    !Array.isArray(advertisedMethods) ||
    !advertisedMethods.every((method) => typeof method === "string") ||
    !Array.isArray(advertisedFeatures) ||
    !advertisedFeatures.every((feature) => typeof feature === "string") ||
    !methods.every((method) => advertisedMethods.includes(method)) ||
    !features.every((feature) => advertisedFeatures.includes(feature))
  )
    throw new HuhuError("HERDR_UNAVAILABLE", "Herdr Core 未提供所需的协议代次、方法或特性");
  return hello as CoreHello;
}

const MAX_PLAIN_LINE_BYTES = MAX_PAYLOAD;
const STARTING_STREAM_BUFFER = 8 * 1024 * 1024;

export interface HerdrClientOptions {
  /** Unix socket 路径或 Windows 命名管道名。 */
  endpoint: string;
  /** 每次调用的超时（毫秒），默认 10 秒。 */
  timeoutMs?: number;
  onEvent?(e: { seq: number; type: string; terminal?: string; data?: unknown }): void;
  /** 其他通知（heartbeat、missed）。missed 表示中间丢了事件，需要重新读取快照。 */
  onNotify?(method: string, params: unknown): void;
  onClose?(): void;
}

/** Herdr Core 客户端：先 plain 模式 JSON-RPC，`hello {framed:true}` 后切换到 framed。 */
export class HerdrClient {
  private socket: net.Socket | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private framed = false;
  private readonly plainUtf8 = new TextDecoder("utf-8", { fatal: true });
  private lineBuffer = Buffer.alloc(0);
  private lineLength = 0;
  private decoder = new FrameDecoder();
  private streams = new Map<number, (f: Frame) => void>();
  /** attach 回复之后、订阅注册之前到达的流帧先缓存，避免丢首屏。 */
  private early = new Map<number, Frame[]>();
  private earlyBytes = 0;

  constructor(private readonly o: HerdrClientOptions) {}

  connect(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const s = net.createConnection(this.o.endpoint);
      const clean = () => {
        signal?.removeEventListener("abort", onAbort);
        s.off("connect", onConnect);
      };
      const onErr = (error: Error) => {
        clean();
        reject(new HuhuError("HERDR_UNAVAILABLE", `无法连接 Herdr Core：${error.message}`));
      };
      const onAbort = () => {
        clean();
        s.destroy();
        reject(signal?.reason);
      };
      const onConnect = () => {
        clean();
        s.off("error", onErr);
        this.socket = s;
        s.on("data", (d) => {
          if (this.socket === s) this.onData(d);
        });
        s.on("error", () => undefined); // 连接建立后的错误（ECONNRESET 等）由 close 事件处理，不能变成未捕获异常
        s.on("close", () => {
          if (this.socket !== s) return;
          this.socket = null;
          for (const p of this.pending.values())
            p.reject(new HuhuError("HERDR_UNAVAILABLE", "与 Herdr Core 的连接已断开"));
          this.clearPlainLine();
          this.framed = false;
          this.decoder = new FrameDecoder();
          this.early.clear();
          this.earlyBytes = 0;
          this.streams.clear();
          this.o.onClose?.();
        });
        resolve();
      };
      s.once("error", onErr);
      s.once("connect", onConnect);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  private onData(d: Buffer): void {
    try {
      this.handleData(d);
    } catch {
      this.socket?.destroy(); // 协议数据异常：关闭连接并拒绝挂起的调用。
    }
  }

  private bufferPlainBytes(part: Buffer): void {
    const length = this.lineLength + part.length;
    if (length > this.lineBuffer.length) {
      const capacity = Math.max(length, Math.min(MAX_PLAIN_LINE_BYTES, this.lineBuffer.length * 2));
      const grown = Buffer.allocUnsafe(capacity);
      this.lineBuffer.copy(grown, 0, 0, this.lineLength);
      this.lineBuffer = grown;
    }
    part.copy(this.lineBuffer, this.lineLength);
    this.lineLength = length;
  }

  private clearPlainLine(): void {
    this.lineBuffer = Buffer.alloc(0);
    this.lineLength = 0;
  }

  private handleData(d: Buffer): void {
    let start = 0;
    while (!this.framed && start < d.length) {
      const newline = d.indexOf(0x0a, start);
      const part = d.subarray(start, newline < 0 ? d.length : newline);
      if (this.lineLength + part.length > MAX_PLAIN_LINE_BYTES) throw new RangeError("Herdr JSON-RPC 行超过 16 MiB");
      if (newline < 0) {
        this.bufferPlainBytes(part);
        return;
      }
      let bytes = part;
      if (this.lineLength) {
        this.bufferPlainBytes(part);
        bytes = this.lineBuffer.subarray(0, this.lineLength);
        this.clearPlainLine();
      }
      const line = this.plainUtf8.decode(bytes).trim();
      if (line) this.onMessage(line);
      start = newline + 1;
    }
    // hello 回执之后同一块的剩余内容已经是帧，原字节直接交给帧解码器。
    if (start < d.length) this.dispatchFrames(this.decoder.push(d.subarray(start)));
  }

  private dispatchFrames(frames: Frame[]): void {
    for (const f of frames) {
      if (f.channel === 0 && f.kind === FrameKind.DATA) this.onMessage(this.plainUtf8.decode(f.payload));
      else {
        const h = this.streams.get(f.channel);
        if (h) h(f);
        else {
          this.earlyBytes += f.payload.length + 9;
          if (this.earlyBytes > STARTING_STREAM_BUFFER) throw new RangeError("Herdr 首屏帧缓冲超限");
          let queue = this.early.get(f.channel);
          if (!queue) this.early.set(f.channel, (queue = []));
          queue.push(f);
        }
      }
    }
  }

  private onMessage(line: string): void {
    let msg: {
      id?: number;
      result?: unknown;
      error?: RpcError;
      method?: string;
      params?: { seq: number; type: string; terminal?: string; data?: unknown };
    };
    try {
      msg = JSON.parse(line);
    } catch {
      return; // 非 JSON 行忽略
    }
    if (msg.id !== undefined) {
      const p = this.pending.get(msg.id);
      if (!p) return;
      if (msg.error) p.reject(new HerdrError(msg.error));
      else {
        if (p.switchToFramed) {
          if ((msg.result as { framed?: boolean } | undefined)?.framed !== true) {
            p.reject(new HuhuError("HERDR_UNAVAILABLE", "Herdr Core 未接受帧协议"));
            return;
          }
          this.framed = true;
        }
        p.resolve(msg.result);
      }
    } else if (msg.method === "event" && msg.params) this.o.onEvent?.(msg.params);
    else if (msg.method) this.o.onNotify?.(msg.method, msg.params);
  }

  call<T = unknown>(method: string, params: unknown = {}, signal?: AbortSignal): Promise<T> {
    return this.request(method, params, signal, false);
  }

  private request<T>(
    method: string,
    params: unknown,
    signal: AbortSignal | undefined,
    switchToFramed: boolean,
  ): Promise<T> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const s = this.socket;
    if (!s) return Promise.reject(new HuhuError("HERDR_UNAVAILABLE", "尚未连接 Herdr Core"));
    const id = this.nextId++;
    const text = JSON.stringify({ jsonrpc: "2.0", id, method, params });
    return new Promise<T>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.pending.delete(id);
        signal?.removeEventListener("abort", onAbort);
      };
      const fail = (error: unknown) => {
        cleanup();
        reject(error);
      };
      const onAbort = () => fail(signal?.reason);
      const timer = setTimeout(
        () => fail(new HuhuError("HERDR_UNAVAILABLE", `Herdr 调用超时：${method}`)),
        this.o.timeoutMs ?? 10_000,
      );
      this.pending.set(id, {
        switchToFramed,
        resolve: (value) => {
          cleanup();
          resolve(value as T);
        },
        reject: fail,
      });
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        if (this.framed) s.write(encodeFrame({ channel: 0, kind: FrameKind.DATA, payload: Buffer.from(text) }));
        else s.write(text + "\n");
      } catch (error) {
        fail(error);
      }
    });
  }

  /** 切换到 framed 模式（attach 需要）。 */
  async hello(signal?: AbortSignal, features: string[] = []): Promise<CoreHello> {
    return verifyCoreHello(
      await this.request("hello", { generation: 1, framed: true, features }, signal, true),
      [],
      ["framed"],
    );
  }

  onStream(channel: number, fn: (f: Frame) => void): () => void {
    this.streams.set(channel, fn);
    const queued = this.early.get(channel) ?? [];
    this.early.delete(channel);
    for (const f of queued) {
      this.earlyBytes -= f.payload.length + 9;
      fn(f);
    }
    return () => this.streams.delete(channel);
  }

  sendFrame(f: Frame): void {
    this.socket?.write(encodeFrame(f));
  }

  close(): void {
    this.socket?.destroy();
  }
}

export interface TerminalStream {
  onData(fn: (b: Buffer) => void): void;
  /** reason 为 null 表示与 Core 的传输丢失（或 CLOSE 未带原因），不是进程退出；进程退出时带 reason / exit_code。 */
  onClose(fn: (reason: { reason?: string; exit_code?: number | null; signal?: string | null } | null) => void): void;
  write(b: Buffer): void;
  resize(cols: number, rows: number): void;
  close(): void;
}

/**
 * 在独立连接上 attach 到终端：返回字节流。framed 模式只影响这条连接，不影响共享的 plain 客户端。
 * 每转交一段输出就回报 CREDIT（Herdr 的流控）。
 */
export async function attachTerminal(
  endpoint: string,
  o: {
    terminal: string;
    cols: number;
    rows: number;
    observe?: boolean;
    history?: number;
    canSend?: () => boolean;
    signal?: AbortSignal;
    verify?: (client: HerdrClient, hello: CoreHello) => Promise<void>;
    verifyTerminal?: (terminal: unknown) => void;
  },
): Promise<TerminalStream> {
  const dataFns: ((b: Buffer) => void)[] = [];
  const closeFns: Parameters<TerminalStream["onClose"]>[0][] = [];
  // 订阅者尚未注册时到达的输出/结束事件先暂存，注册时补发（首屏和 CLOSE 不会丢）
  const pendingData: Buffer[] = [];
  let pendingClose: { reason: Parameters<Parameters<TerminalStream["onClose"]>[0]>[0] } | null = null;
  let closed = false;
  let owed = 0;
  let creditTimer: NodeJS.Timeout | undefined;
  const c = new HerdrClient({ endpoint, timeoutMs: 10_000, onClose: () => finish(null) });
  let r: { channel: number; terminal?: unknown };
  try {
    await c.connect(o.signal);
    const hello = await c.hello(o.signal);
    verifyCoreHello(hello, ["terminal.attach"], ["attach"]);
    await o.verify?.(c, hello);
    r = await c.call<typeof r>(
      "terminal.attach",
      {
        terminal: o.terminal,
        cols: o.cols,
        rows: o.rows,
        ...(o.observe ? { observe: true } : {}),
        ...(o.history ? { history: o.history } : {}),
      },
      o.signal,
    );
    if (!Number.isSafeInteger(r?.channel) || r.channel <= 0)
      throw new HuhuError("HERDR_UNAVAILABLE", "Herdr Core 返回无效的终端通道");
    o.verifyTerminal?.(r.terminal);
  } catch (e) {
    c.close(); // attach 失败：不留下泄漏的 socket
    throw e;
  }
  function finish(reason: Parameters<Parameters<TerminalStream["onClose"]>[0]>[0]) {
    if (closed) return;
    closed = true;
    clearTimeout(creditTimer);
    owed = 0;
    if (closeFns.length === 0) pendingClose = { reason };
    for (const f of closeFns) f(reason);
    c.close();
  }
  const flushCredit = () => {
    creditTimer = undefined;
    if (closed || !owed) return;
    if (o.canSend && !o.canSend()) {
      creditTimer = setTimeout(flushCredit, 50);
      return;
    }
    while (!closed && owed > 0) {
      const bytes = Math.min(owed, 0xffffffff);
      owed -= bytes;
      c.sendFrame({ channel: r.channel, kind: FrameKind.CREDIT, payload: creditFrame(0, bytes).subarray(9) });
    }
  };
  const credit = (n: number) => {
    if (closed) return;
    owed += n;
    if (!creditTimer) flushCredit();
  };
  c.onStream(r.channel, (f) => {
    if (f.kind === FrameKind.DATA) {
      if (dataFns.length === 0) pendingData.push(f.payload);
      else {
        for (const fn of dataFns) fn(f.payload);
        credit(f.payload.length);
      }
    } else if (f.kind === FrameKind.CLOSE) {
      let reason = null;
      try {
        reason = f.payload.length ? JSON.parse(f.payload.toString("utf8")) : null;
      } catch {
        /* 空/非 JSON 的 CLOSE */
      }
      finish(reason);
    }
  });
  return {
    onData: (fn) => {
      dataFns.push(fn);
      for (const b of pendingData.splice(0)) {
        fn(b);
        credit(b.length);
      }
    },
    onClose: (fn) => {
      closeFns.push(fn);
      if (pendingClose) {
        const p = pendingClose;
        pendingClose = null;
        fn(p.reason);
      }
    },
    write: (b) => {
      if (!closed && !o.observe) c.sendFrame({ channel: r.channel, kind: FrameKind.DATA, payload: b });
    },
    resize: (cols, rows) => {
      if (!closed && !o.observe)
        c.sendFrame({ channel: r.channel, kind: FrameKind.RESIZE, payload: resizeFrame(0, cols, rows).subarray(9) });
    },
    close: () => {
      if (!closed) {
        c.sendFrame({ channel: r.channel, kind: FrameKind.CLOSE, payload: Buffer.alloc(0) });
        finish(null);
      }
    },
  };
}

export interface EventSubscription {
  /** 订阅时的快照（匹配的终端记录）。 */
  snapshot: { seq: number; terminals: Record<string, unknown>[] };
  readonly closed: boolean;
  close(): void;
}

/**
 * 在独立连接上订阅 Core 事件（`events.subscribe`，plain 模式下连接之后只收通知）。
 * `missed` 通知或断线都会触发 `onLost`，调用方据此重新订阅并用快照对账；断线后不在这里重连（退避策略由调用方决定）。
 */
export async function subscribeEvents(
  endpoint: string,
  o: {
    labels?: Record<string, string>;
    onSnapshot?(snapshot: EventSubscription["snapshot"]): Promise<void> | void;
    onEvent(e: { seq: number; type: string; terminal?: string; data?: unknown }): void;
    onLost(reason: "closed" | "missed"): void;
  },
): Promise<EventSubscription> {
  let closed = false;
  let seq: number | undefined;
  const early: Parameters<typeof o.onEvent>[0][] = [];
  const lost = (r: "closed" | "missed") => {
    if (closed) return;
    closed = true;
    c.close();
    o.onLost(r);
  };
  const onEvent: typeof o.onEvent = (event) => {
    if (closed) return;
    if (seq === undefined) {
      early.push(event);
      if (early.length > 1024) lost("missed");
    } else if (Number.isSafeInteger(event.seq) && event.seq > seq) {
      if (!o.labels && event.seq !== seq + 1) return lost("missed");
      seq = event.seq;
      o.onEvent(event);
    }
  };
  const c = new HerdrClient({
    endpoint,
    timeoutMs: 10_000,
    onEvent,
    onNotify: (m) => m === "missed" && lost("missed"),
    onClose: () => lost("closed"),
  });
  try {
    await c.connect();
    const snapshot = await c.call<EventSubscription["snapshot"]>(
      "events.subscribe",
      o.labels ? { labels: o.labels } : {},
    );
    if (!Number.isSafeInteger(snapshot?.seq) || !Array.isArray(snapshot.terminals))
      throw new HuhuError("HERDR_UNAVAILABLE", "Herdr Core 返回无效的订阅快照");
    await o.onSnapshot?.(snapshot);
    seq = snapshot.seq;
    for (const event of early.splice(0)) onEvent(event);
    return {
      snapshot,
      get closed() {
        return closed;
      },
      close: () => {
        closed = true;
        c.close();
      },
    };
  } catch (e) {
    closed = true;
    c.close();
    throw e;
  }
}
