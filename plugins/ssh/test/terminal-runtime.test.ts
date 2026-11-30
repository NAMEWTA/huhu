import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { HuhuError } from "@huhu/contracts";
import type { WebSocket } from "ws";
import { expect, test, vi } from "vitest";
import { makeSshTerminalBridge } from "../src/engine/terminal-bridge.js";

class ViewSocket extends EventEmitter {
  readonly OPEN = 1;
  readyState = this.OPEN;
  bufferedAmount = 0;
  sent: string[] = [];
  send(data: string) {
    this.sent.push(data.toString());
  }
  close() {
    this.readyState = 3;
    this.emit("close");
  }
  terminate() {
    this.close();
  }
  asSocket() {
    return this as unknown as WebSocket;
  }
}

test("SSH 终端按当前 socket 授予输入和 resize，仅请求控制的后继会自动重挂", async () => {
  const writes: string[] = [];
  const resizes: number[][] = [];
  const attach = makeSshTerminalBridge((_id, view) => {
    view.onData(Buffer.from("回放"));
    return {
      write: (data) => {
        writes.push(data.toString());
      },
      resize: (cols, rows) => {
        resizes.push([cols, rows]);
      },
      setOutputPaused: vi.fn(),
      detach: () => undefined,
    };
  });
  const original = new ViewSocket();
  const observing = new ViewSocket();
  const successor = new ViewSocket();
  const opts = { cols: 80, rows: 20, observe: false };
  await attach("ssh-fixture", original.asSocket(), opts);
  await attach("ssh-fixture", observing.asSocket(), { ...opts, observe: true });
  await attach("ssh-fixture", successor.asSocket(), opts);
  expect(successor.sent).toContain("回放");
  expect(successor.sent).toContainEqual(expect.stringContaining('"mode":"observe"'));
  original.emit("message", Buffer.from("first"), true);
  successor.emit("message", Buffer.from("forbidden"), true);
  observing.emit("message", Buffer.from('{"type":"resize","cols":93,"rows":33}'), false);
  expect(writes).toEqual(["first"]);
  expect(resizes).toEqual([[80, 20]]);
  original.close();
  expect(observing.sent).not.toContainEqual(expect.stringContaining("control-free"));
  expect(successor.sent).toContainEqual(expect.stringContaining("control-free"));
  successor.close();
  const remount = new ViewSocket();
  await attach("ssh-fixture", remount.asSocket(), opts);
  original.emit("message", Buffer.from("late"), true);
  remount.emit("message", Buffer.from("second"), true);
  remount.emit("message", Buffer.from('{"type":"resize","cols":9999,"rows":0}'), false);
  expect(writes).toEqual(["first", "second"]);
  expect(resizes).toEqual([
    [80, 20],
    [80, 20],
  ]);
});

test("慢终端视图退出时释放控制，其他视图仍收到输出", async () => {
  const views: { onData(buffer: Buffer): void; detach: ReturnType<typeof vi.fn> }[] = [];
  const attach = makeSshTerminalBridge((_id, view) => {
    const detach = vi.fn();
    views.push({ onData: view.onData, detach });
    return { write: vi.fn(), resize: vi.fn(), setOutputPaused: vi.fn(), detach };
  });
  const slow = new ViewSocket();
  const next = new ViewSocket();
  const options = { cols: 80, rows: 20, observe: false };
  await attach("ssh-fixture", slow.asSocket(), options);
  await attach("ssh-fixture", next.asSocket(), options);
  slow.bufferedAmount = 4 * 1024 * 1024;
  for (const view of views) view.onData(Buffer.from("live output"));
  await Promise.resolve();
  expect(views[0]!.detach).toHaveBeenCalledOnce();
  expect(slow.sent).not.toContain("live output");
  expect(views[1]!.detach).not.toHaveBeenCalled();
  expect(next.sent).toContain("live output");
  expect(next.sent).toContainEqual(expect.stringContaining("control-free"));
  next.close();
});

test("控制者消费 ACK 有高低水位，交接后忽略旧代次且输入仍可取消命令", async () => {
  const viewers: { output(bytes: Buffer): void; pause: ReturnType<typeof vi.fn> }[] = [];
  const write = vi.fn();
  const attach = makeSshTerminalBridge((_id, view) => {
    const pause = vi.fn();
    viewers.push({ output: view.onData, pause });
    return { write, resize: vi.fn(), setOutputPaused: pause, detach: vi.fn() };
  });
  const first = new ViewSocket();
  const second = new ViewSocket();
  const view = { cols: 80, rows: 24, observe: false, allowHandoff: true };
  await attach("ssh-flow", first.asSocket(), view);
  await attach("ssh-flow", second.asSocket(), { ...view, observe: true });
  const send = (socket: ViewSocket, value: object) => socket.emit("message", Buffer.from(JSON.stringify(value)), false);
  const epoch = (socket: ViewSocket) => JSON.parse(socket.sent.findLast((frame) => frame.includes('"output-window"'))!).generation as number;
  const acknowledge = (socket: ViewSocket, generation: number, position: number) => send(socket, { type: "output-ack", generation, position });
  const bytes = Buffer.alloc(512 * 1024, "x");
  const firstGeneration = epoch(first);
  const priorObserver = epoch(second);
  for (const viewer of viewers) viewer.output(bytes);
  await Promise.resolve();
  expect(viewers[0]!.pause.mock.calls).toEqual([[true]]);
  expect(viewers[1]!.pause).not.toHaveBeenCalled();
  acknowledge(first, firstGeneration, bytes.length + 1);
  acknowledge(first, firstGeneration, 100);
  expect(viewers[0]!.pause.mock.calls).toEqual([[true]]);
  first.emit("message", Buffer.from([3]), true);
  expect(write).toHaveBeenCalledWith(Buffer.from([3]));
  acknowledge(first, firstGeneration, bytes.length);
  expect(viewers[0]!.pause.mock.calls).toEqual([[true], [false]]);
  const id = randomUUID();
  send(first, { type: "prepare-handoff", id });
  send(second, { type: "claim-handoff", id });
  const controlGeneration = epoch(second);
  expect(controlGeneration).not.toBe(priorObserver);
  expect(viewers[1]!.pause.mock.calls).toEqual([[true]]);
  acknowledge(second, priorObserver, bytes.length);
  expect(viewers[1]!.pause.mock.calls).toEqual([[true]]);
  acknowledge(second, controlGeneration, bytes.length);
  expect(viewers[1]!.pause.mock.calls).toEqual([[true], [false]]);
  second.close();
  expect(epoch(first)).not.toBe(firstGeneration);
  first.close();
});

test("原生窗口交接绑定原控制者和 shell，失败保留输入，关闭目标将输入交回", async () => {
  const write = vi.fn();
  const attach = makeSshTerminalBridge((_id, view) => {
    view.onData(Buffer.from("existing history"));
    return { write, resize: vi.fn(), setOutputPaused: vi.fn(), detach: vi.fn() };
  });
  const source = new ViewSocket();
  const target = new ViewSocket();
  const invalid = new ViewSocket();
  const browser = new ViewSocket();
  const id = randomUUID();
  const shellId = "ssh-original";
  const control = { cols: 80, rows: 24, observe: false, allowHandoff: true };
  const stage = { ...control, observe: true };
  const send = (socket: ViewSocket, type: string, id: string) => socket.emit("message", Buffer.from(JSON.stringify({ type, id })), false);
  await attach(shellId, source.asSocket(), control);
  await attach(shellId, invalid.asSocket(), stage);
  await attach(shellId, browser.asSocket(), { ...stage, allowHandoff: false });
  send(source, "prepare-handoff", id);
  expect(source.sent).toContain(JSON.stringify({ type: "handoff-prepared", id }));
  send(invalid, "claim-handoff", randomUUID());
  send(browser, "claim-handoff", id);
  expect(invalid.readyState).toBe(3);
  source.emit("message", Buffer.from("before handoff"), true);
  await attach(shellId, target.asSocket(), stage);
  expect(target.sent).toContain("existing history");
  send(target, "claim-handoff", id);
  expect(source.sent.at(-1)).toContain('"mode":"observe"');
  expect(target.sent.at(-1)).toContain('"mode":"control"');
  source.emit("message", Buffer.from("stale source"), true);
  target.emit("message", Buffer.from("new owner"), true);
  target.close();
  expect(source.sent.at(-1)).toContain('"mode":"control"');
  source.emit("message", Buffer.from("restored"), true);
  expect(write.mock.calls.map(([data]) => data.toString())).toEqual(["before handoff", "new owner", "restored"]);
});

test("工作区全部 Shell 就绪后才交接，缺少分栏保留原控制，目标关闭交回全部", async () => {
  const write = vi.fn();
  const attach = makeSshTerminalBridge((shell) => ({
    write: (bytes) => write(shell, bytes.toString()),
    resize: vi.fn(),
    setOutputPaused: vi.fn(),
    detach: vi.fn(),
  }));
  const ids = ["ssh-left", "ssh-right"];
  const sources = ids.map(() => new ViewSocket());
  const targets = ids.map(() => new ViewSocket());
  const control = { cols: 80, rows: 24, observe: false, allowHandoff: true };
  const stage = { ...control, observe: true };
  const event = (socket: ViewSocket, payload: object) => socket.emit("message", Buffer.from(JSON.stringify(payload)), false);
  const input = (socket: ViewSocket, value: string) => socket.emit("message", Buffer.from(value), true);
  const prepare = (id: string) => sources.forEach((socket) => event(socket, { type: "prepare-handoff", id, members: ids.length }));
  for (const [index, shell] of ids.entries()) await attach(shell, sources[index]!.asSocket(), control);

  const failedId = randomUUID();
  prepare(failedId);
  const failed = new ViewSocket();
  await attach(ids[0]!, failed.asSocket(), stage);
  event(failed, { type: "claim-handoff", id: failedId });
  input(failed, "premature");
  failed.close();
  input(sources[0]!, "unchanged");
  expect(write.mock.calls).toEqual([["ssh-left", "unchanged"]]);

  const id = randomUUID();
  prepare(id);
  for (const [index, shell] of ids.entries()) await attach(shell, targets[index]!.asSocket(), stage);
  event(targets[0]!, { type: "claim-handoff", id });
  expect(sources[0]!.sent.at(-1)).toContain("handoff-prepared");
  event(targets[1]!, { type: "claim-handoff", id });
  input(sources[0]!, "demoted");
  input(targets[0]!, "moved left");
  input(targets[1]!, "moved right");
  targets[1]!.close();
  expect(targets[0]!.readyState).toBe(3);
  input(sources[0]!, "restored left");
  input(sources[1]!, "restored right");
  expect(write.mock.calls).toEqual([
    ["ssh-left", "unchanged"],
    ["ssh-left", "moved left"],
    ["ssh-right", "moved right"],
    ["ssh-left", "restored left"],
    ["ssh-right", "restored right"],
  ]);
});
