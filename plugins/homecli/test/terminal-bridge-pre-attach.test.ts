import { EventEmitter, once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
import { expect, test, vi } from "vitest";

const attaches: {
  observe: boolean;
  closeCount: number;
  writes: Buffer[];
  inputOrder: ({ kind: "write"; data: Buffer } | { kind: "resize"; cols: number; rows: number })[];
  canSend?: () => boolean;
  emit(bytes: Buffer): void;
}[] = [];
vi.mock("@huhu/herdr-client", () => ({
  attachTerminal: async (
    endpoint: unknown,
    o: {
      cols: number;
      rows: number;
      observe: boolean;
      verifyTerminal: (terminal: unknown) => void;
      canSend?: () => boolean;
    },
  ) => {
    let data: ((bytes: Buffer) => void) | undefined;
    let closed: ((reason: unknown) => void) | undefined;
    let open = true;
    const rec = {
      observe: o.observe,
      closeCount: 0,
      writes: [] as Buffer[],
      inputOrder: [] as (typeof attaches)[number]["inputOrder"],
      ...(o.canSend && { canSend: o.canSend }),
      emit: (bytes: Buffer) => {
        if (open) data?.(bytes);
      },
    };
    attaches.push(rec);
    return {
      write: (b: Buffer) => {
        if (endpoint === "fixture-second-write-error" && rec.writes.length === 1)
          throw new Error("fixture pending write failed");
        if (open) {
          rec.writes.push(b);
          rec.inputOrder.push({ kind: "write", data: b });
        }
      },
      resize: (c: number, r: number) => {
        if (endpoint === "fixture-first-grid-error") throw new Error("fixture initial resize failed");
        if (open) {
          rec.inputOrder.push({ kind: "resize", cols: c, rows: r });
        }
      },
      onData: (handler: typeof data) => {
        data = handler;
      },
      onClose: (handler: typeof closed) => {
        closed = handler;
      },
      close: () => {
        if (open) {
          open = false;
          rec.closeCount++;
          closed?.(null);
        }
      },
    };
  },
}));
const { createTerminalBridge, hasRemoteTerminalControl } = await import("../src/engine/terminal-bridge.js");

class FakeWs extends EventEmitter {
  OPEN = 1;
  readyState = 1;
  bufferedAmount = 0;
  sent: (string | Buffer)[] = [];
  closes: { code?: number; reason?: string }[] = [];
  send(d: string | Buffer) {
    this.sent.push(d);
  }
  close(code?: number, reason?: string) {
    this.closes.push({ ...(code !== undefined && { code }), ...(reason !== undefined && { reason }) });
    this.readyState = 3;
    this.emit("close");
  }
}
// Model the public WebSocket pause/resume contract, not the bridge's queue.
// A receiver can finish emitting frames it has already read while socket reads
// are paused. receive() separately represents the next transport read.
class PendingInputWs extends FakeWs {
  readonly CLOSING = 2;
  isPaused = false;
  pauses = 0;
  resumes = 0;
  private transportPending: [Buffer, boolean][] = [];
  pause() {
    this.isPaused = true;
    this.pauses++;
  }
  resume() {
    this.isPaused = false;
    this.resumes++;
    for (const [data, isBinary] of this.transportPending.splice(0)) this.receive(data, isBinary);
  }
  receive(data: Buffer, isBinary = true) {
    if (this.isPaused) this.transportPending.push([data, isBinary]);
    else this.emit("message", data, isBinary);
  }
}

function delayedLocal(endpoint = "fixture") {
  let ready!: () => void;
  let fail!: (error: Error) => void;
  const gate = new Promise<void>((resolve, reject) => {
    ready = resolve;
    fail = reject;
  });
  const core = { ensure: () => gate, endpoint };
  const bridge = createTerminalBridge({
    sessions: {
      find: (id: string) => ({ id, terminalId: "t1" }),
      terminalAttachment: () => ({ verify: async () => undefined, verifyTerminal: () => undefined }),
    } as never,
    core: core as never,
  });
  return { bridge, ready, fail, core };
}

const localRequest = { cols: 80, rows: 24, observe: false };
const resize = (cols: number, rows: number) => Buffer.from(JSON.stringify({ type: "resize", cols, rows }));
const mib = 1024 * 1024;

test("本地首附着按消息数量背压，已接收键盘和尺寸调整先于恢复传输后的输入", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  const keys = Array.from({ length: 127 }, (_, index) => Buffer.from(`fragment-${index}`));
  try {
    for (const key of keys) ws.receive(key);
    expect(ws.isPaused).toBe(false);
    ws.receive(resize(91, 31), false);
    expect(ws.pauses).toBe(1);
    expect(ws.isPaused).toBe(true);
    // This next read is held by transport; it must not overtake the accepted FIFO.
    ws.receive(Buffer.from("after-resize"));
    expect(attaches).toHaveLength(before);
    ready();
    await expect(attached).resolves.toBe(true);
    expect(ws.resumes).toBe(1);
    expect(ws.isPaused).toBe(false);
    expect(attaches[before]?.inputOrder).toEqual([
      { kind: "resize", cols: 80, rows: 24 },
      ...keys.map((data) => ({ kind: "write", data })),
      { kind: "resize", cols: 91, rows: 31 },
      { kind: "write", data: Buffer.from("after-resize") },
    ]);
  } finally {
    ready();
    await attached;
    ws.close();
  }
});

test("本地首附着按实际字节背压，正常分段粘贴逐字保留且输出继续使用原CREDIT", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  const first = Buffer.alloc(mib / 2, "a");
  const second = Buffer.alloc(mib / 2, "b");
  const last = Buffer.from("paste-end");
  try {
    const fragments = [Buffer.from(first.subarray(0, mib / 4)), Buffer.from(first.subarray(mib / 4))];
    const raw = Uint8Array.from(second);
    ws.emit("message", fragments, true);
    expect(ws.isPaused).toBe(false);
    ws.emit("message", raw.buffer, true);
    fragments[0]!.fill(0);
    raw.fill(0);
    expect(ws.pauses).toBe(1);
    ws.receive(last);
    expect(attaches).toHaveLength(before);
    ready();
    await attached;
    const rec = attaches[before]!;
    expect(rec.writes.map((frame) => frame.length)).toEqual([first.length, second.length, last.length]);
    expect(rec.writes.map((frame, index) => frame.equals([first, second, last][index]!))).toEqual([true, true, true]);
    expect(ws.resumes).toBe(1);
    expect(rec.canSend?.()).toBe(true);
    ws.bufferedAmount = 4 * mib;
    expect(rec.canSend?.()).toBe(false);
    ws.bufferedAmount--;
    expect(rec.canSend?.()).toBe(true);
    const output = Buffer.from("ordinary terminal output");
    rec.emit(output);
    expect(ws.sent).toContainEqual(output);
  } finally {
    ready();
    await attached;
    ws.close();
  }
});

test.each([
  { name: "message count", count: 256, fragment: Buffer.from("pending") },
  { name: "byte count", count: 4, fragment: Buffer.alloc(mib, "p") },
])("already-read $name boundary rejects the entire unattached input batch explicitly", async ({ count, fragment }) => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  const replacement = new PendingInputWs();
  try {
    // These events are already read by the receiver, not additional simulated socket reads.
    for (let index = 0; index < count; index++) ws.emit("message", fragment, true);
    expect(ws.pauses).toBe(1);
    expect(ws.closes).toEqual([]);
    ws.emit("message", Buffer.from("next fragment"), true);
    expect(ws.closes).toEqual([{ code: 1013, reason: "Terminal input not accepted before attach" }]);
    expect(attaches).toHaveLength(before);
    ready();
    await attached;
    expect(attaches).toHaveLength(before);
    expect(ws.sent.some((frame) => typeof frame === "string" && frame.includes('"closed"'))).toBe(false);
    await bridge("local", replacement as never, localRequest);
    replacement.receive(Buffer.from("new attachment only"));
    expect(attaches[before]?.observe).toBe(false);
    expect(attaches[before]?.writes.map(String)).toEqual(["new attachment only"]);
  } finally {
    ready();
    await attached;
    if (ws.readyState === ws.OPEN) ws.close();
    if (replacement.readyState === replacement.OPEN) replacement.close();
  }
});

test("暂停接收的旧连接撤销时，待输入全部清除且新同会话不会重复输入", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const abort = new AbortController();
  const attached = bridge.attachForSession("local", ws as never, localRequest, abort.signal);
  const replacement = new PendingInputWs();
  try {
    for (let index = 0; index < 128; index++) ws.receive(Buffer.from("pending"));
    expect(ws.pauses).toBe(1);
    abort.abort();
    expect(ws.closes).toEqual([{ code: 1001, reason: "Web session ended" }]);
    ready();
    await attached;
    expect(attaches).toHaveLength(before);
    await bridge("local", replacement as never, localRequest);
    replacement.receive(Buffer.from("new connection only"));
    expect(attaches[before]?.observe).toBe(false);
    expect(attaches[before]?.writes.map(String)).toEqual(["new connection only"]);
  } finally {
    ready();
    await attached;
    if (ws.readyState === ws.OPEN) ws.close();
    replacement.close();
  }
});

test("Core附着准备失败清空待输入、恢复本次传输并保留原始错误", async () => {
  const { bridge, ready, fail } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  const err = new Error("fixture attach unready");
  try {
    for (let index = 0; index < 128; index++) ws.receive(Buffer.from("pending"));
    expect(ws.pauses).toBe(1);
    ws.receive(Buffer.from("held by transport"));
    fail(err);
    await expect(attached).rejects.toBe(err);
    expect(attaches).toHaveLength(before);
    expect(ws.resumes).toBe(1);
    expect(ws.isPaused).toBe(false);
  } finally {
    // The actual ws-workbench caller closes on this rejection.
    ready();
    await attached.catch(() => undefined);
    ws.close();
  }
});

test("只读视图不占用待输入背压预算，也不转交输入或尺寸", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, { ...localRequest, observe: true });
  try {
    for (let index = 0; index < 129; index++) ws.receive(Buffer.from("read only"));
    ws.receive(resize(91, 31), false);
    expect(ws.pauses).toBe(0);
    ready();
    await attached;
    expect(attaches[before]?.observe).toBe(true);
    expect(attaches[before]?.inputOrder).toEqual([]);
    expect(ws.closes).toEqual([]);
  } finally {
    ready();
    await attached;
    ws.close();
  }
});

test("未附着时超出既有单输入帧约束，普通待粘贴片段不能静默部分转交", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  try {
    ws.receive(Buffer.from("paste start"));
    ws.receive(Buffer.alloc(mib + 1, "p"));
    expect(ws.closes).toEqual([{ code: 1013, reason: "Terminal input not accepted before attach" }]);
    ready();
    await attached;
    expect(attaches).toHaveLength(before);
  } finally {
    ready();
    await attached;
    if (ws.readyState === ws.OPEN) ws.close();
  }
});

test("真实用户关闭未附着暂停连接后不再移交其旧输入", async () => {
  const { bridge, ready } = delayedLocal();
  const ws = new PendingInputWs();
  const before = attaches.length;
  const attached = bridge("local", ws as never, localRequest);
  const replacement = new PendingInputWs();
  try {
    for (let index = 0; index < 128; index++) ws.receive(Buffer.from("pending"));
    expect(ws.pauses).toBe(1);
    ws.close(1000, "view closed");
    ready();
    await attached;
    expect(attaches).toHaveLength(before);
    await bridge("local", replacement as never, localRequest);
    replacement.receive(Buffer.from("replacement"));
    expect(attaches[before]?.writes.map(String)).toEqual(["replacement"]);
    expect(attaches[before]?.observe).toBe(false);
  } finally {
    ready();
    await attached;
    if (ws.readyState === ws.OPEN) ws.close();
    replacement.close();
  }
});

test.each([
  { endpoint: "fixture-first-grid-error", expected: "fixture initial resize failed", writes: [] },
  { endpoint: "fixture-second-write-error", expected: "fixture pending write failed", writes: ["pending"] },
])("已校验附着后 $endpoint 失败清理真实流，不把可能已提交的输入误标未发送", async ({ endpoint, expected, writes }) => {
  const { bridge, ready, core } = delayedLocal(endpoint);
  const ws = new PendingInputWs(),
    replacement = new PendingInputWs();
  const before = attaches.length;
  const abort = new AbortController();
  const attached = bridge.attachForSession("local", ws as never, localRequest, abort.signal);
  try {
    for (let index = 0; index < 128; index++) ws.receive(Buffer.from("pending"));
    expect(ws.pauses).toBe(1);
    ws.receive(Buffer.from("transport held"));
    ready();
    await expect(attached).rejects.toThrow(expected);
    expect(attaches).toHaveLength(before + 1);
    expect(attaches[before]?.writes.map(String)).toEqual(writes);
    expect(attaches[before]?.closeCount).toBe(1);
    expect(ws.resumes).toBe(1);
    expect(ws.isPaused).toBe(false);
    abort.abort();
    expect(ws.closes).toEqual([]);
    core.endpoint = "fixture";
    await bridge("local", replacement as never, localRequest);
    expect(attaches[before + 1]?.observe).toBe(false);
    replacement.receive(Buffer.from("replacement"));
    expect(attaches[before + 1]?.writes.map(String)).toEqual(["replacement"]);
    // The actual ws-workbench caller uses this ordinary generic error close.
    ws.close(1011, "终端桥接失败");
    expect(attaches[before]?.closeCount).toBe(1);
    expect(ws.closes).toEqual([{ code: 1011, reason: "终端桥接失败" }]);
  } finally {
    ready();
    await attached.catch(() => undefined);
    if (ws.readyState === ws.OPEN) ws.close();
    replacement.close();
  }
});

test("远程HC未校验的输入仍不在本地待输入队列，也不改动原控制证明", async () => {
  const id = "hc-terminal-0123456789abcdef0123456789abcdef";
  let ready!: () => void;
  const gate = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const remote = {
    view: { id, address: "box/t3", machineId: "host-box" },
    identity: { coreId: "fixture", machineId: "host-box", processGeneration: "first", pid: 41, controlled: false },
  };
  const machines = {
    allowsInput: () => true,
    terminal: async () => {
      await gate;
      return remote;
    },
  };
  const core = { ensure: vi.fn(), endpoint: "fixture" };
  const bridge = createTerminalBridge({ sessions: {} as never, core: core as never, machines: machines as never });
  const before = attaches.length;
  const ws = new PendingInputWs();
  const attached = bridge(id, ws as never, localRequest);
  try {
    for (let index = 0; index < 129; index++) ws.receive(Buffer.from("before proof"));
    expect(ws.pauses).toBe(0);
    ready();
    await attached;
    expect(core.ensure).not.toHaveBeenCalled();
    expect(attaches[before]?.writes).toEqual([]);
    const control = ws.sent
      .filter((frame): frame is string => typeof frame === "string")
      .map((frame) => JSON.parse(frame))
      .find(({ mode }) => mode === "control")?.controlId;
    expect(control).toEqual(expect.any(String));
    expect(hasRemoteTerminalControl(machines as never, remote as never, control)).toBe(true);
    ws.receive(Buffer.from("after proof"));
    expect(attaches[before]?.writes.map(String)).toEqual(["after proof"]);
  } finally {
    ready();
    await attached;
    ws.close();
  }
});

test("真实回环 WebSocket 在首附着期间暂停读取，保留正常键盘与resize到原PTY的顺序", async () => {
  const { bridge, ready } = delayedLocal();
  const before = attaches.length;
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0, maxPayload: 2 * mib });
  let client: WebSocket | undefined;
  let accepted: WebSocket | undefined;
  let attached: Promise<boolean> | undefined;
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("expected owned loopback server");
    const connection = new Promise<WebSocket>((resolve) => {
      server.once("connection", (socket) => {
        accepted = socket;
        attached = bridge("local", socket, localRequest);
        resolve(socket);
      });
    });
    client = new WebSocket(`ws://127.0.0.1:${address.port}`);
    await once(client, "open");
    const socket = await connection;
    const first = Buffer.alloc(mib, "a");
    const seen = once(socket, "message");
    client.send(first);
    await seen;
    expect(socket.isPaused).toBe(true);
    expect(attaches).toHaveLength(before);
    const rest = new Promise<void>((resolve) => {
      let received = 0;
      socket.on("message", () => {
        if (++received === 2) resolve();
      });
    });
    client.send(resize(91, 31), { binary: false });
    client.send(Buffer.from("paste-end"));
    ready();
    await attached;
    await rest;
    expect(socket.isPaused).toBe(false);
    const rec = attaches[before]!;
    expect(rec.writes.map((frame) => frame.length)).toEqual([first.length, "paste-end".length]);
    expect(rec.writes[0]?.equals(first)).toBe(true);
    expect(rec.writes[1]?.toString()).toBe("paste-end");
    expect(rec.inputOrder.map((input) => (input.kind === "write" ? input.kind : [input.cols, input.rows]))).toEqual([
      [80, 24],
      "write",
      [91, 31],
      "write",
    ]);
  } finally {
    ready();
    await attached?.catch(() => undefined);
    client?.terminate();
    accepted?.terminate();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
