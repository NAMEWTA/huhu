import { execFile, spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, expect, test, vi } from "vitest";
import { GroupStdioTransport } from "../src/engine/stdio.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(),
  execFile: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

async function source(
  platform: NodeJS.Platform = "linux",
  args = ["--token", "fakeArgValue", "--api-key=fakeKeyValue"],
) {
  const child = Object.assign(new EventEmitter(), {
    pid: 91234,
    exitCode: null,
    signalCode: null,
    kill: vi.fn(),
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  });
  vi.mocked(spawn).mockReturnValueOnce(child as unknown as ChildProcess);
  const transport = new GroupStdioTransport({ command: "fixture", args, env: { AUTH: "fakeEnvValue" } }, platform);
  const onerror = vi.fn();
  const onclose = vi.fn();
  transport.onerror = onerror;
  transport.onclose = onclose;
  const started = transport.start();
  child.emit("spawn");
  await started;
  return { child, transport, onerror, onclose };
}

test.each(["EPERM", "ESRCH"])(
  "closing stdio releases all pipes and stops targeting the group after a %s probe",
  async (code) => {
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
      expect(onerror).toHaveBeenCalledWith(
        expect.objectContaining({ code, message: "MCP stdio process group cleanup denied" }),
      );
    } else {
      expect(onerror).not.toHaveBeenCalled();
    }
  },
);

test("a surviving stdio group still receives SIGKILL after the grace period", async () => {
  const { child, transport, onerror } = await source();
  const kill = vi.spyOn(process, "kill").mockReturnValue(true);
  await transport.close();
  expect(kill).toHaveBeenNthCalledWith(1, -child.pid, "SIGTERM");
  expect(kill).toHaveBeenLastCalledWith(-child.pid, "SIGKILL");
  expect(onerror).not.toHaveBeenCalled();
});

test("Windows never hands an unresolved batch file to native spawn", async () => {
  for (const extension of ["cmd", "bat"]) {
    const transport = new GroupStdioTransport(
      { command: import.meta.dirname + "/fixtures/missing-launcher." + extension, args: ["one & two"] },
      "win32",
    );
    await expect(async () => transport.start()).rejects.toMatchObject({
      code: "INVALID_INPUT",
      message: expect.stringContaining("批处理"),
    });
  }
  expect(spawn).not.toHaveBeenCalled();
});

test("Windows targets only a live owned PID tree, even on repeated close", async () => {
  const { child, transport } = await source("win32");
  expect(spawn).toHaveBeenCalledWith(
    expect.any(String),
    expect.any(Array),
    expect.objectContaining({ shell: false, windowsHide: true, windowsVerbatimArguments: false }),
  );
  vi.mocked(execFile).mockImplementationOnce((...args) => {
    const done = args.at(-1);
    if (typeof done === "function") done(null, "", "");
    return child as unknown as ChildProcess;
  });
  await Promise.all([transport.close(), transport.close()]);
  expect(execFile).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/System32[\\/]taskkill\.exe$/i),
    ["/PID", "91234", "/T", "/F"],
    expect.objectContaining({ windowsHide: true }),
    expect.any(Function),
  );
  expect(child.kill).not.toHaveBeenCalled();
});

test("Windows never targets a retired PID and publishes only byte-limited, redacted diagnostics", async () => {
  const { child, transport, onclose } = await source("win32");
  child.stderr.write("连接失败\nAuthori");
  child.stderr.write(
    "zation: Basic fakeLogin\nBearer fakeBearer\nToken=fakeToken\nAPI Key: fakeHeader\nBasic fakeBasic\n--password fakePassword\nkey=fakeInline\n--token\nfakeNext\nfakeArgValue\nfakeKeyValue\nfakeEnvValue\n",
  );
  child.stderr.end("界".repeat(2400) + "fakeTail");
  child.emit("exit", 12, null);
  await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  expect(execFile).not.toHaveBeenCalled();
  expect(transport.exit).toMatchObject({ code: 12, signal: null, error: null, truncated: true });
  expect(transport.exit!.stderr).toContain("连接失败\n[已脱敏]");
  expect(JSON.stringify(transport.exit)).not.toContain("fake");
  expect(Buffer.byteLength(transport.exit!.stderr)).toBeLessThanOrEqual(4096);
});

test("a process error never forwards its raw message and a missing PID is ignored", async () => {
  const { child, transport } = await source("win32");
  Object.assign(child, { pid: undefined });
  child.emit("error", Object.assign(new Error("fakeSecret"), { code: "ENOENT" }));
  await transport.close();
  expect(transport.exit).toEqual({ code: null, signal: null, error: "ENOENT", stderr: "", truncated: false });
  expect(execFile).not.toHaveBeenCalled();
});

test("an exited process records its signal and truncates an unfinished first line without any trailing bytes", async () => {
  const { child, transport, onclose } = await source("win32");
  child.stderr.end("前".repeat(4096) + "secretTail");
  child.emit("exit", null, "SIGTERM");
  await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  expect(transport.exit).toEqual({ code: null, signal: "SIGTERM", error: null, stderr: "[已脱敏]", truncated: true });
  expect(execFile).not.toHaveBeenCalled();
});

test("a child echoing only credential option values never leaks them through a normal EOF", async () => {
  const { child, transport, onclose } = await source("win32", [
    "--accessToken=valOne",
    "--clientSecret=valTwo",
    "--apiKey",
    "-valThree",
    "--access_token",
    "valFour",
    "--client-secret=valFive",
    "key=valSix",
  ]);
  child.stderr.end("failed\nvalOne\nvalTwo\n-valThree\nvalFour\nvalFive\nvalSix");
  child.emit("exit", 1, null);
  await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  expect(transport.exit).toMatchObject({
    truncated: false,
    stderr: ["failed", ...Array(6).fill("[已脱敏]")].join("\n"),
  });
});

test.each(["invalid", "timeout", "close"])(
  "early stderr shutdown (%s) never emits an unfinished line or partial character",
  async (reason) => {
    const { child, transport, onclose } = await source("win32");
    child.stderr.write("完整行\nAuthorization: Basic bad\nfakeEnv");
    child.stderr.write(Buffer.from("密").subarray(0, 2));
    Object.assign(child, { exitCode: 7 });
    if (reason === "invalid") child.stdout.write("not json\n");
    else if (reason === "timeout") child.emit("exit", 7, null);
    else await transport.close();
    await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
    expect(transport.exit).toMatchObject({
      stderr: "完整行\n[已脱敏]",
      truncated: true,
      error: reason === "invalid" ? "INVALID_OUTPUT" : null,
    });
  },
);
