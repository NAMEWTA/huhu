import { EventEmitter } from "node:events";
import { describe, expect, test, vi } from "vitest";

const attaches: {
  cols: number;
  rows: number;
  observe: boolean;
  writes: Buffer[];
  resizes: [number, number][];
  emit(bytes: Buffer): void;
  end(reason: unknown): void;
}[] = [];
vi.mock("@huhu/herdr-client", () => ({
  attachTerminal: async (
    endpoint: unknown,
    o: { cols: number; rows: number; observe: boolean; verifyTerminal: (terminal: unknown) => void },
  ) => {
    if (endpoint === "shell-grid") o.verifyTerminal({ cols: 200, rows: 120 });
    let data: ((bytes: Buffer) => void) | undefined;
    let closed: ((reason: unknown) => void) | undefined;
    let open = true;
    const rec = {
      cols: o.cols,
      rows: o.rows,
      observe: o.observe,
      writes: [] as Buffer[],
      resizes: [] as [number, number][],
      emit: (bytes: Buffer) => {
        if (open) data?.(bytes);
      },
      end: (reason: unknown) => {
        if (!open) return;
        open = false;
        closed?.(reason);
      },
    };
    attaches.push(rec);
    return {
      write: (b: Buffer) => {
        if (open) rec.writes.push(b);
      },
      resize: (c: number, r: number) => {
        if (open) rec.resizes.push([c, r]);
      },
      onData: (handler: typeof data) => {
        data = handler;
        if (endpoint === "shell-grid") data?.(Buffer.from("paint"));
      },
      onClose: (handler: typeof closed) => {
        closed = handler;
      },
      close: () => {
        if (open) {
          open = false;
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
const tick = () => new Promise((r) => setTimeout(r, 10));

test("仅 Windows 本地 Shell 控制流在同代校验后先发送首屏网格，再转交早到字节", async () => {
  attaches.length = 0;
  const verifyTerminal = vi.fn();
  const bridge = createTerminalBridge({
    sessions: {
      find: (id: string) => ({ id, terminalId: "t1", provider: id }),
      terminalAttachment: () => ({ verify: async () => undefined, verifyTerminal }),
    } as never,
    core: { ensure: async () => undefined, endpoint: "shell-grid" } as never,
  });
  const request = { cols: 64, rows: 13, observe: false };
  const ws = new FakeWs();
  verifyTerminal.mockImplementationOnce(() => {
    throw new Error("wrong generation");
  });
  await expect(bridge("shell", ws as never, request)).rejects.toThrow("wrong generation");
  expect(ws.sent).toEqual([]);
  await bridge("shell", ws as never, request);
  expect(verifyTerminal).toHaveBeenCalledWith({ cols: 200, rows: 120 });
  expect(attaches[0]).toMatchObject({ cols: 0, rows: 0, resizes: [[64, 13]] });
  const grid = JSON.stringify({ type: "shell-paint-grid", cols: 200, rows: 120 });
  expect(ws.sent).toEqual(process.platform === "win32" ? [grid, Buffer.from("paint")] : [Buffer.from("paint")]);
  const viewer = new FakeWs();
  await bridge("shell", viewer as never, request);
  expect(viewer.sent).not.toContain(grid);
  expect(attaches[1]).toMatchObject({ observe: true, resizes: [] });
  const agent = new FakeWs();
  await bridge("codex", agent as never, request);
  expect(agent.sent).toEqual([Buffer.from("paint")]);
  viewer.close();
  agent.close();
  ws.close();
});

describe("终端桥：同一会话只有一个视图可输入（ACC-AG-09）", () => {
  const bridge = createTerminalBridge({
    sessions: {
      find: () => ({ id: "s1", terminalId: "t1" }),
      terminalAttachment: () => ({ verify: async () => undefined, verifyTerminal: () => undefined }),
    } as never,
    core: { ensure: async () => undefined, endpoint: {} } as never,
  });

  test("第二个视图被降级为观察者：输入与尺寸调整都被忽略，并收到 mode 消息；第一个视图离开后下一个可以接管", async () => {
    attaches.length = 0;
    const a = new FakeWs();
    const b = new FakeWs();
    await bridge("s1", a as never, { cols: 80, rows: 24, observe: false });
    await bridge("s1", b as never, { cols: 100, rows: 30, observe: false });
    expect(attaches.map(({ cols, rows, observe }) => ({ cols, rows, observe }))).toEqual([
      { cols: 0, rows: 0, observe: false },
      { cols: 100, rows: 30, observe: true },
    ]);
    expect(attaches[0]?.resizes).toEqual([[80, 24]]);
    expect(b.sent).toContain(JSON.stringify({ type: "mode", mode: "observe" }));
    a.emit("message", Buffer.from("ls\n"), true);
    b.emit("message", Buffer.from("rm -rf /\n"), true);
    b.emit("message", Buffer.from(JSON.stringify({ type: "resize", cols: 10, rows: 10 })), false);
    await tick();
    expect(attaches[0]?.writes.map(String)).toEqual(["ls\n"]);
    expect(attaches[1]?.writes).toEqual([]);
    expect(attaches[1]?.resizes).toEqual([]);

    a.close();
    // 控制者离开：通知被降级的视图重新连接以接管输入（它不会永远只读）
    expect(b.sent).toContain(JSON.stringify({ type: "mode", mode: "control-free" }));
    const c = new FakeWs();
    await bridge("s1", c as never, { cols: 80, rows: 24, observe: false });
    expect(attaches[2]?.observe).toBe(false);
    a.emit("message", Buffer.from("former writer\n"), true);
    b.emit("message", Buffer.from("observer\n"), true);
    c.emit("message", Buffer.from("new writer\n"), true);
    expect(attaches[0]?.writes.map(String)).toEqual(["ls\n"]);
    expect(attaches[1]?.writes).toEqual([]);
    expect(attaches[2]?.writes.map(String)).toEqual(["new writer\n"]);
    c.close();
  });

  test("受控任务派遣的终端连接只能观察", async () => {
    attaches.length = 0;
    const bridge = createTerminalBridge({
      sessions: {
        find: () => ({ id: "task", terminalId: "t1", dispatchOwned: true }),
        terminalAttachment: () => ({ verify: async () => undefined, verifyTerminal: () => undefined }),
      } as never,
      core: { ensure: async () => undefined, endpoint: {} } as never,
    });
    const viewer = new FakeWs();
    await bridge("task", viewer as never, { cols: 80, rows: 24, observe: false });
    expect(attaches[0]?.observe).toBe(true);
    viewer.emit("message", Buffer.from("blocked\n"), true);
    expect(attaches[0]?.writes).toEqual([]);
    viewer.close();
  });
});

test("远端中继断流通知跨帧时关闭局部附着，停止旧流输入", async () => {
  attaches.length = 0;
  const sessionId = "hc-terminal-0123456789abcdef0123456789abcdef";
  const remote = {
    view: { id: sessionId, address: "box/t3", machineId: "host-box" },
    identity: { coreId: "fixture", machineId: "host-box", processGeneration: "first", pid: 41, controlled: false },
  };
  const machines = { allowsInput: () => true, terminal: vi.fn(async () => remote) };
  const core = { ensure: vi.fn(), endpoint: "fixture" };
  const bridge = createTerminalBridge({
    sessions: { list: () => [] } as never,
    core: core as never,
    machines: machines as never,
  });
  const ws = new FakeWs();
  await bridge(sessionId, ws as never, { cols: 80, rows: 24, observe: false });
  expect(core.ensure).not.toHaveBeenCalled();
  const proof = ws.sent
    .filter((frame): frame is string => typeof frame === "string")
    .map((frame) => JSON.parse(frame))
    .find(({ mode }) => mode === "control")?.controlId;
  expect(proof).toEqual(expect.any(String));
  expect(hasRemoteTerminalControl(machines as never, remote as never, proof)).toBe(true);
  expect(
    hasRemoteTerminalControl(
      machines as never,
      { ...remote, identity: { ...remote.identity, external: true } } as never,
      proof,
    ),
  ).toBe(false);
  const notice = Buffer.from("\x18\r\n[line to box lost; reconnecting...]\r\n");
  attaches[0]!.emit(notice.subarray(0, 5));
  expect(ws.readyState).toBe(ws.OPEN);
  attaches[0]!.emit(notice.subarray(5));
  expect(ws.readyState).toBe(3);
  expect(hasRemoteTerminalControl(machines as never, remote as never, proof)).toBe(false);
  ws.emit("message", Buffer.from("old-input"), true);
  expect(attaches[0]!.writes).toEqual([]);
  const next = new FakeWs();
  await bridge(sessionId, next as never, { cols: 80, rows: 24, observe: false });
  expect(machines.terminal.mock.calls).toHaveLength(2);
  expect(attaches[1]!.writes).toEqual([]);
  next.close();
});

test("核对期间收到机器撤销通知，旧 WebSocket 不取得输入租约也不发起附着", async () => {
  const id = "hc-terminal-0123456789abcdef0123456789abcdef";
  const original = { view: { id, address: "box/t3", machineId: "host-box" }, identity: { processGeneration: "first" } };
  const withoutStream = vi.fn();
  const machines = {
    allowsInput: () => true,
    terminal: async () => ({
      ...original,
      watchRelay: (revoke: () => void) => {
        revoke();
        return withoutStream;
      },
    }),
  };
  const bridge = createTerminalBridge({
    sessions: {} as never,
    core: { endpoint: "fixture" } as never,
    machines: machines as never,
  });
  const before = attaches.length;
  const ws = new FakeWs();
  await expect(bridge(id, ws as never, { cols: 80, rows: 24, observe: false })).resolves.toBe(true);
  expect(attaches).toHaveLength(before);
  expect(ws.closes).toEqual([{ code: 1011, reason: "Core transport disconnected" }]);
  expect(ws.sent.some((data) => typeof data === "string" && JSON.parse(data).mode === "control")).toBe(false);
  expect(hasRemoteTerminalControl(machines as never, original as never, "anything")).toBe(false);
});

describe("Core 传输丢失与进程退出的区分", () => {
  const managed = () =>
    createTerminalBridge({
      sessions: {
        find: () => ({ id: "s1", terminalId: "t1" }),
        terminalAttachment: () => ({ verify: async () => undefined, verifyTerminal: () => undefined }),
      } as never,
      core: { ensure: async () => undefined, endpoint: {} } as never,
    });

  test("本机已管理会话在 Core 传输断开时按异常断开关闭，不发送 closed（视图保留重新附着）", async () => {
    attaches.length = 0;
    const ws = new FakeWs();
    await managed()("s1", ws as never, { cols: 80, rows: 24, observe: false });
    attaches[0]!.end(null);
    expect(ws.closes).toEqual([{ code: 1011, reason: "Core transport disconnected" }]);
    expect(ws.sent.some((frame) => typeof frame === "string" && frame.includes('"closed"'))).toBe(false);
  });

  test("本机已管理会话的进程退出仍发送 closed 与退出原因", async () => {
    attaches.length = 0;
    const ws = new FakeWs();
    await managed()("s1", ws as never, { cols: 80, rows: 24, observe: false });
    attaches[0]!.end({ reason: "exited", exit_code: 0 });
    expect(ws.sent).toContain(JSON.stringify({ type: "closed", reason: { reason: "exited", exit_code: 0 } }));
    expect(ws.closes).toEqual([{ code: 1000, reason: "terminal closed" }]);
  });
});
