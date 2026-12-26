import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";
import { mkdtempSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, DashboardView } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { boot } from "../src/boot.js";

function openStream(base: string, route: string, headers: Record<string, string>, bearer?: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + route, bearer ? [`bearer.${bearer}`] : [], { headers });
  const messages: unknown[] = [];
  const output: Buffer[] = [];
  ws.on("message", (frame, binary) => {
    if (binary) output.push(Array.isArray(frame) ? Buffer.concat(frame) : Buffer.from(frame as Buffer));
    else messages.push(JSON.parse(String(frame)));
  });
  const closed = new Promise<number>((resolve) => ws.once("close", resolve));
  return new Promise<{ ws: WebSocket; messages: unknown[]; output: Buffer[]; closed: Promise<number> }>(
    (resolve, reject) => {
      ws.on("error", reject);
      ws.once("unexpected-response", (_request, response) => {
        response.resume();
        reject(new Error(`WebSocket HTTP ${response.statusCode}`));
      });
      ws.once("open", () => resolve({ ws, messages, output, closed }));
    },
  );
}

test("桌面启用分享后，独立浏览器会话可访问同一 Vault 并按 Web Key 撤销", async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-web-share-"));
  const webAssetsDir = path.join(fixture, "web");
  const vaultPath = path.join(fixture, "vault");
  mkdirSync(webAssetsDir);
  mkdirSync(vaultPath);
  writeWebFixture(webAssetsDir, fixtureEntry("已打包工作台"));
  const e = await boot({ vaultPath, webAssetsDir, create: true });
  const control = `http://127.0.0.1:${e.port}`;
  const call = (
    base: string,
    capability: string,
    input: unknown = {},
    headers: Record<string, string> = {},
    idempotencyKey = "web-share-test-intent",
  ) =>
    fetch(`${base}/api/v1/call`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ capability, input, requestId: "web-share-test", idempotencyKey, caller: "desktop" }),
    });
  const desktop = async <T = unknown>(capability: string, input: unknown = {}): Promise<CapabilityResult<T>> => {
    const response = await call(control, capability, input, { authorization: `Bearer ${e.rendererToken}` });
    expect(response.status).toBe(200);
    return (await response.json()) as CapabilityResult<T>;
  };

  try {
    expect(await desktop("host.status")).toMatchObject({ ok: true, data: { listener: { state: "stopped" } } });
    expect(
      await (
        await call(
          control,
          "host.configure",
          { enabled: true, bind: "127.0.0.1", port: 0 },
          { authorization: `Bearer ${e.cliToken}` },
        )
      ).json(),
    ).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    const started = await desktop<{ addresses: { url: string }[]; generation: string }>("host.configure", {
      enabled: true,
      bind: "127.0.0.1",
      port: 0,
    });
    expect(started).toMatchObject({ ok: true, data: { state: "running" } });
    if (!started.ok) throw new Error(started.error.message);
    const origin = started.data.addresses[0]!.url;
    expect(origin).not.toBe(control);
    expect(await (await fetch(`${origin}/notes/intro.md`)).text()).toContain("已打包工作台");
    expect((await fetch(`${origin}/mcp`)).status).toBe(404);
    expect((await call(origin, "vault.info", {}, { origin, authorization: `Bearer ${e.rendererToken}` })).status).toBe(
      401,
    );

    const createKey = async (name: string) => {
      const result = await desktop<{ id: string; token: string }>("access.keys.create", { name, purpose: "web" });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    };
    const a = await createKey("工作台 A");
    const b = await createKey("工作台 B");
    const listing = await desktop("access.keys.list");
    expect(listing).toMatchObject({
      ok: true,
      data: expect.arrayContaining([expect.objectContaining({ id: a.id, purpose: "web" })]),
    });
    expect(JSON.stringify(listing)).not.toContain(a.token);
    const join = (token: string) =>
      fetch(`${origin}/api/v1/session`, { method: "POST", headers: { origin, authorization: `Bearer ${token}` } });
    const cookies: string[] = [];
    for (const key of [a, a, b]) {
      const response = await join(key.token);
      expect(response.status).toBe(204);
      cookies.push(response.headers.get("set-cookie")!.split(";")[0]!);
    }

    const user = (index: number) => ({ origin, cookie: cookies[index]! });
    const bootstrap = async (index: number) => {
      const response = await fetch(`${origin}/api/v1/bootstrap`, { headers: user(index) });
      expect(response.status).toBe(200);
      return (await response.json()) as { sessionId: string };
    };
    const bootstrapped = await bootstrap(0);
    expect(bootstrapped).toMatchObject({
      vaultId: e.vault.id,
      generation: started.data.generation,
      sessionId: expect.any(String),
    });
    expect(await bootstrap(0)).toEqual(bootstrapped);
    expect((await bootstrap(1)).sessionId).not.toBe(bootstrapped.sessionId);
    expect(cookies[0]).not.toContain(bootstrapped.sessionId);
    const discovered = (await (await fetch(`${origin}/api/v1/capabilities`, { headers: user(0) })).json()) as {
      name: string;
    }[];
    expect(discovered.some(({ name }) => name === "tasks.create")).toBe(true);
    expect(discovered.map(({ name }) => name)).toContain("access.keys.list");
    expect(discovered.map(({ name }) => name)).not.toContain("host.configure");
    await expect(
      openStream(origin, "/ws/events", { origin: "http://example.invalid", cookie: cookies[0]! }),
    ).rejects.toThrow("403");
    await expect(openStream(origin, "/ws/events", { origin }, e.rendererToken)).rejects.toThrow("401");
    const streams = await Promise.all([0, 1, 2].map((i) => openStream(origin, "/ws/events", user(i))));
    const desktopStream = await openStream(control, "/ws/events", {}, e.rendererToken);
    await expect(openStream(origin, "/ws/terminal/missing-session", user(0))).rejects.toThrow("404");
    expect(
      await (await call(origin, "host.configure", { enabled: false, bind: "127.0.0.1", port: 0 }, user(0))).json(),
    ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    const create = (await (
      await call(origin, "tasks.create", { title: "Web 任务", body: "同一个 Vault" }, user(0))
    ).json()) as CapabilityResult<{ id: string }>;
    expect(create).toMatchObject({ ok: true, data: { title: "Web 任务" } });
    if (!create.ok) throw new Error(create.error.message);
    expect(await desktop("tasks.read", { id: create.data.id })).toMatchObject({
      ok: true,
      data: { title: "Web 任务" },
    });
    await expect
      .poll(() =>
        [...streams, desktopStream].map(({ messages }) =>
          messages.some((frame) => (frame as { type?: string }).type === "entity.changed"),
        ),
      )
      .toEqual([true, true, true, true]);

    const readBoard = async (index: number) =>
      (await (await call(origin, "home.dashboard.get", {}, user(index))).json()) as CapabilityResult<DashboardView>;
    const startingBoard = await readBoard(0);
    if (!startingBoard.ok) throw new Error(startingBoard.error.message);
    expect(await readBoard(1)).toEqual(startingBoard);
    const { revision, layout, instances } = startingBoard.data.board;
    const input = {
      baseRevision: revision,
      instances,
      layout: layout.map((placement) =>
        placement.instanceId === "default-focus" ? { ...placement, x: 2 } : placement,
      ),
    };
    const saved = await (await call(origin, "home.dashboard.update", input, user(0), "dashboard-save")).json();
    expect(saved).toMatchObject({ ok: true, data: { source: "stored", board: { layout: input.layout } } });
    expect(
      await (await call(origin, "home.dashboard.update", { ...input, layout }, user(1), "stale-dashboard-save")).json(),
    ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(await readBoard(2)).toEqual(saved);
    expect(await desktop("home.dashboard.get")).toEqual(saved);
    await expect
      .poll(() =>
        [...streams, desktopStream].map(({ messages }) =>
          messages.some((frame) => (frame as { payload?: { kind?: string } }).payload?.kind === "home-dashboard"),
        ),
      )
      .toEqual([true, true, true, true]);

    expect(await desktop("access.keys.revoke", { id: a.id })).toMatchObject({ ok: true, data: { revoked: true } });
    await Promise.all([streams[0]!.closed, streams[1]!.closed]);
    expect(streams[2]!.ws.readyState).toBe(WebSocket.OPEN);
    expect(desktopStream.ws.readyState).toBe(WebSocket.OPEN);
    expect((await join(a.token)).status).toBe(401);
    await expect(openStream(origin, "/ws/events", user(0))).rejects.toThrow("401");
    expect((await call(origin, "vault.info", {}, user(0))).status).toBe(401);
    expect((await call(origin, "vault.info", {}, user(1))).status).toBe(401);
    expect(await (await call(origin, "vault.info", {}, user(2))).json()).toMatchObject({
      ok: true,
      data: { id: e.vault.id },
    });
    expect(await readBoard(2)).toEqual(saved);

    expect(await desktop("host.configure", { enabled: false, bind: "127.0.0.1", port: 0 })).toMatchObject({
      ok: true,
      data: { state: "stopped" },
    });
    await streams[2]!.closed;
    expect(desktopStream.ws.readyState).toBe(WebSocket.OPEN);
    expect(await desktop("vault.info")).toMatchObject({ ok: true, data: { id: e.vault.id } });
    expect((await fetch(`${control}/healthz`)).status).toBe(200);
  } finally {
    await e.shutdown();
    rmSync(fixture, { recursive: true, force: true, maxRetries: 3 });
  }
});

test(
  "停用 Agent 且缺少 HC 和原生 PTY 时，SSH 仍可执行并分别释放远程 Shell 与文件会话",
  { timeout: 30_000 },
  async () => {
    const fixture = mkdtempSync(path.join(tmpdir(), "huhu-ssh-remote-"));
    const bin = path.join(fixture, "bin");
    const runtime = path.join(fixture, "run");
    const vaultPath = path.join(fixture, "vault");
    const userData = path.join(fixture, "user-data");
    for (const directory of [bin, runtime, path.join(vaultPath, ".huhu"), userData])
      mkdirSync(directory, { recursive: true, mode: 0o700 });
    seedPluginPreferences(vaultPath, { homecli: false, ssh: true });
    const fake = await startFakeSsh();
    fake.fs.files.set("/home/test/readme", Buffer.from("fixture"));
    vi.stubEnv("PATH", bin);
    vi.stubEnv("HUHU_HOMECLI_HC_BIN", undefined);
    vi.stubEnv("HUHU_AGENT_PTY_HOST", undefined);
    vi.stubEnv("XDG_RUNTIME_DIR", runtime);
    let engine: Awaited<ReturnType<typeof boot>> | undefined;
    try {
      const running = (engine = await boot({
        vaultPath,
        create: true,
        desktopUserData: userData,
        moduleCredentialProtection: new TestProtection(userData),
      }));
      const call = async <T>(capability: string, input: object = {}): Promise<T> => {
        const result = await running.dispatcher.call("desktop", {
          capability,
          input,
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        });
        if (!result.ok) throw new Error(capability + " " + result.error.code + " " + result.error.message);
        return result.data as T;
      };
      expect(await call("plugins.list")).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "homecli", runtimeState: "inactive" })]),
      );
      const catalog = await call<{ name: string }[]>("capabilities.list", { includeInactive: true });
      expect(catalog.some(({ name }) => name.startsWith("ssh.local."))).toBe(false);
      const { hostId } = await call<{ hostId: string }>("ssh.hosts.configure", {
        name: "fake remote",
        host: "127.0.0.1",
        port: fake.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ action: "replace", purpose: "password", value: "pw" }],
      });
      const { attemptId } = await call<{ attemptId: string }>("ssh.connect", { hostId, background: true });
      let promptId: string | undefined;
      await expect
        .poll(async () => {
          const statuses =
            await call<{ attemptId: string; prompt?: { promptId: string; fingerprint: string } }[]>(
              "ssh.connections.status",
            );
          const prompt = statuses.find((status) => status.attemptId === attemptId)?.prompt;
          promptId = prompt?.promptId;
          return prompt?.fingerprint;
        })
        .toBe(fake.fingerprint);
      expect(await call("ssh.hostKey.decide", { attemptId, hop: 0, promptId, accept: true })).toEqual({
        applied: true,
      });
      await expect
        .poll(async () => call("ssh.connections.status"))
        .toEqual(expect.arrayContaining([expect.objectContaining({ attemptId, state: "connected" })]));
      expect(await call("ssh.exec.run", { hostId, command: "echo fixture" })).toMatchObject({
        state: "exited",
        exitCode: 0,
        stdout: { text: "fixture\n" },
      });

      const { id } = await call<{ id: string }>("ssh.shells.open", { hostId });
      const socket = await openStream(
        "http://127.0.0.1:" + running.port,
        "/ws/terminal/" + id,
        {},
        running.rendererToken,
      );
      await expect.poll(() => socket.messages).toContainEqual({ type: "mode", mode: "control" });
      const openFiles = () => call<{ fileSessionId: string }>("ssh.fileSessions.open", { hostId });
      const first = await openFiles();
      await call("ssh.fileSessions.close", { fileSessionId: first.fileSessionId });
      socket.ws.send(Buffer.from("lease-probe\n"));
      await expect.poll(() => Buffer.concat(socket.output).toString()).toContain("ECHO:lease-probe");
      const second = await openFiles();
      await call("ssh.shells.close", { id });
      await socket.closed;
      expect(
        await call("ssh.sftp.read", { fileSessionId: second.fileSessionId, path: "/home/test/readme" }),
      ).toMatchObject({ text: "fixture" });
      expect(fake.conns).toHaveLength(1);
      await call("ssh.disconnect", { hostId });
      await expect.poll(() => fake.closed()).toBe(1);
      expect(readdirSync(runtime, { recursive: true })).toEqual([]);
    } finally {
      try {
        await engine?.shutdown();
        await fake.close();
      } finally {
        vi.unstubAllEnvs();
        rmSync(fixture, { recursive: true, force: true, maxRetries: 3 });
      }
    }
  },
);
