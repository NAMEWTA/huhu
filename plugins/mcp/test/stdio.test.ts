import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, expect, test, vi } from "vitest";
import { GroupStdioTransport } from "../src/engine/stdio.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

async function source() {
  const child = Object.assign(new EventEmitter(), { pid: 91234, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
  vi.mocked(spawn).mockReturnValueOnce(child as unknown as ChildProcess);
  const transport = new GroupStdioTransport({ command: "fixture" });
  const onerror = vi.fn();
  const onclose = vi.fn();
  transport.onerror = onerror;
  transport.onclose = onclose;
  const started = transport.start();
  child.emit("spawn");
  await started;
  return { child, transport, onerror, onclose };
}

test.each(["EPERM", "ESRCH"])("closing stdio releases all pipes and stops targeting the group after a %s probe", async (code) => {
  const { child, transport, onerror, onclose } = await source();
  const kill = vi.spyOn(process, "kill").mockImplementation((_pid, signal) => {
    if (signal === 0) throw Object.assign(new Error("sensitive fixture detail"), { code });
    return true;
  });
  const closed = transport.close();
  child.emit("exit");
  expect(transport.close()).toBe(closed);
  await expect(closed).resolves.toBeUndefined();
  expect(kill.mock.calls).toEqual([
    [-child.pid, "SIGTERM"],
    [-child.pid, 0],
  ]);
  expect([child.stdin, child.stdout, child.stderr].every((pipe) => pipe.destroyed)).toBe(true);
  expect(onclose).toHaveBeenCalledOnce();
  if (code === "EPERM") {
    expect(onerror).toHaveBeenCalledOnce();
    expect(onerror).toHaveBeenCalledWith(expect.objectContaining({ code, message: "MCP stdio process group cleanup denied" }));
  } else {
    expect(onerror).not.toHaveBeenCalled();
  }
});

test("a surviving stdio group still receives SIGKILL after the grace period", async () => {
  const { child, transport, onerror } = await source();
  const kill = vi.spyOn(process, "kill").mockReturnValue(true);
  await transport.close();
  expect(kill).toHaveBeenNthCalledWith(1, -child.pid, "SIGTERM");
  expect(kill).toHaveBeenLastCalledWith(-child.pid, "SIGKILL");
  expect(onerror).not.toHaveBeenCalled();
});
