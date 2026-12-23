import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { attachTerminal } from "../src/client.js";
import { HerdrCore, hostCoreEndpoint } from "../src/herdr-core.js";

async function privateCoreFixture(run: (core: HerdrCore, server: Server) => Promise<void>) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-core-stop-"));
  vi.stubEnv("XDG_RUNTIME_DIR", root);
  const core = new HerdrCore({
    bin: path.join(root, "no-executable"),
    vaultId: "vault-fixture",
    machineId: "test",
    runtimeDir: path.join(root, "state"),
    socketName: "huhu-ssh-fixture",
  });
  const server = createServer();
  try {
    mkdirSync(path.dirname(core.endpoint), { mode: 0o700 });
    await run(core, server);
  } finally {
    core.dispose();
    try {
      if (server.listening) {
        const closed = once(server, "close");
        server.close();
        await closed;
      }
    } finally {
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true, force: true });
    }
  }
}

test.skipIf(process.platform === "win32")(
  "私有 Core 关闭使用当前 Core 的 RPC 回执，不依赖再次启动可执行文件",
  async () => {
    await privateCoreFixture(async (core, server) => {
      const methods: string[] = [];
      server.on("connection", (wire) => {
        wire.once("data", (buffer) => {
          const { id, method } = JSON.parse(buffer.toString("utf8")) as { id: number; method: string };
          methods.push(method);
          wire.end(JSON.stringify({ jsonrpc: "2.0", id, result: { stopped: true } }) + "\n");
          server.close();
        });
      });
      server.listen(core.endpoint);
      await once(server, "listening");
      await expect(
        Promise.all([core.stop({ requireConfirmation: true }), core.stop({ requireConfirmation: true })]),
      ).resolves.toEqual([undefined, undefined]);
      expect(methods).toEqual(["server.stop"]);
      expect(server.listening).toBe(false);
    });
  },
);

test.skipIf(process.platform === "win32")("只有私有 holder 可达时，Core 关闭结果仍未知", async () => {
  await privateCoreFixture(async (core, server) => {
    server.listen(core.endpoint.replace(/\.sock$/u, ".holder.1234abcd.sock"));
    await once(server, "listening");
    await expect(core.stop({ requireConfirmation: true })).rejects.toMatchObject({
      code: "HERDR_UNAVAILABLE",
      details: { outcome: "unknown" },
    });
    expect(server.listening).toBe(true);
  });
});

test.skipIf(process.platform === "win32")("终端 attach 在等待 framed hello 回执时可取消并释放连接", async () => {
  await privateCoreFixture(async (core, server) => {
    let receivedHello!: () => void;
    let releasedConnection!: () => void;
    const hello = new Promise<void>((resolve) => {
      receivedHello = resolve;
    });
    const disconnected = new Promise<void>((resolve) => {
      releasedConnection = resolve;
    });
    let connection: Socket | undefined;
    server.on("connection", (wire) => {
      connection = wire;
      wire.once("data", receivedHello);
      wire.once("close", releasedConnection);
    });
    server.listen(core.endpoint);
    await once(server, "listening");
    const cancellation = new AbortController();
    const reason = new Error("fixture cancelled attach");
    const reply = attachTerminal(core.endpoint, {
      terminal: "t-fixture",
      cols: 80,
      rows: 24,
      signal: cancellation.signal,
    }).catch((error: unknown) => error);
    await hello;
    cancellation.abort(reason);
    try {
      const timeout = AbortSignal.timeout(500);
      const missed = new Promise<undefined>((resolve) =>
        timeout.addEventListener("abort", () => resolve(undefined), { once: true }),
      );
      expect(await Promise.race([reply, missed])).toBe(reason);
      expect(await Promise.race([disconnected.then(() => true), missed])).toBe(true);
    } finally {
      connection?.destroy();
    }
  });
});

test("全局端点遵循 HC_SOCKET、TOML、Unix runtime 和 Windows pipe 的优先级", () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-core-path-"));
  try {
    const config = path.join(root, "herdr-core");
    mkdirSync(config);
    const socket = path.join(root, "set by config#1.sock");
    writeFileSync(
      path.join(config, "config.toml"),
      `socket = ${JSON.stringify(socket)} # comment\n[tools]\nsocket = "ignored"\n`,
    );
    const env = { XDG_CONFIG_HOME: root, XDG_RUNTIME_DIR: root, HC_SESSION: " staging " };
    expect(hostCoreEndpoint({ ...env, HC_SOCKET: "explicit" }, "linux", undefined)).toBe("explicit");
    if (process.platform !== "win32") expect(hostCoreEndpoint(env, "linux", undefined)).toBe(socket);
    writeFileSync(path.join(config, "config.toml"), '[tools]\nsocket = "ignored"\n');
    expect(hostCoreEndpoint(env, "linux", undefined)).toBe(path.posix.join(root, "herdr-core", "staging.sock"));
    expect(hostCoreEndpoint({ HOME: "/home/test", XDG_CONFIG_HOME: root }, "linux", undefined)).toBe(
      "/home/test/.local/state/herdr-core/default/default.sock",
    );
    expect(
      hostCoreEndpoint({ USERNAME: "T.est-42", APPDATA: "C:\\Profile", HC_SESSION: " dev " }, "win32", undefined),
    ).toBe("\\\\.\\pipe\\herdr-core-Test42-dev.sock");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test.skipIf(process.platform === "win32")("共享 Core 复用连接并仅关闭客户端，私有模式覆盖连接环境", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-core-host-"));
  const endpoint = path.join(root, "mock.sock");
  const server = createServer();
  const hadConnection = once(server, "connection");
  vi.stubEnv("HC_SOCKET", endpoint);
  vi.stubEnv("HC_SESSION", "mock");
  vi.stubEnv("XDG_RUNTIME_DIR", root);
  vi.stubEnv("HUHU_HOMECLI_ISOLATED_CORE", undefined);
  const options = {
    hostGlobal: true,
    bin: "/must-not-start",
    vaultId: "vault-fixture",
    machineId: "test",
    runtimeDir: path.join(root, "runtime"),
  };
  const core = new HerdrCore(options);
  try {
    server.listen(endpoint);
    await once(server, "listening");
    await core.ensure();
    const [connection] = (await hadConnection) as [Socket];
    const disconnected = once(connection, "close");
    expect(core.commandEnvironment()).toEqual({});
    await expect(core.stop()).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    core.dispose();
    await disconnected;
    expect(server.listening).toBe(true);
    expect(core.connected).toBeNull();
    expect(new HerdrCore({ ...options, session: "alternate" }).commandEnvironment()).toEqual({
      HC_SESSION: "alternate",
    });
    vi.stubEnv("HUHU_HOMECLI_ISOLATED_CORE", "1");
    const isolated = new HerdrCore(options);
    expect(isolated.ownership).toBe("owned");
    expect(isolated.endpoint).not.toBe(endpoint);
    expect(isolated.commandEnvironment()).toMatchObject({
      XDG_CONFIG_HOME: path.join(root, "runtime", "config"),
      XDG_STATE_HOME: path.join(root, "runtime", "state"),
      HC_SESSION: "huhu",
    });
  } finally {
    core.dispose();
    server.close();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
