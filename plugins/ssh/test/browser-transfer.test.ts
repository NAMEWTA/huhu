import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EVENT_PAYLOADS, PluginManifestSchema, type Caller, type CapabilityResult } from "@huhu/contracts";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  PluginManager,
  PublicHostConfigService,
  TokenTable,
  TransferHandles,
  WebSessions,
  createHuhuContext,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  createTransferHttpHandler,
  type WebSessionGeneration,
  type WebSessionPrincipal,
} from "@huhu/kernel";
import { expect, onTestFinished, test } from "vitest";
import { createModuleCredentialHost } from "../../../apps/engine/src/module-credential-host.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { OperationLog, SemanticRepository, SystemDeletion, Vault, VaultIndex, endpointRootBinding } from "../../../packages/vault/src/index.js";
import manifestJson from "../huhu-plugin.json" with { type: "json" };
import { apply, sshCapabilityDescriptors, type SshManager } from "../src/engine/index.js";
import { startFakeSsh, type FakeSshOptions } from "./fake-server.js";

const remotePath = "/home/test/浏览器传输.bin";
const requestPath = (handle: string) => `/api/v1/transfers/${handle}`;
const downloadGrant = "ssh.sftp.download.grant";
const manifest = PluginManifestSchema.parse(manifestJson);

function data<T>(result: CapabilityResult<unknown>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.data as T;
}

async function fixture(options: FakeSshOptions = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-ssh-browser-transfer-"));
  const assetRoot = path.join(root, "web");
  const vaultRoot = path.join(root, "vault");
  const privateRoot = path.join(root, "device");
  for (const directory of [assetRoot, vaultRoot, privateRoot]) mkdirSync(directory);
  writeFileSync(path.join(assetRoot, "index.html"), "<!doctype html><title>SSH download fixture</title>");
  const vault = await Vault.open(vaultRoot, { create: true });
  const credentials = createModuleCredentialHost(vault, privateRoot, new TestProtection(privateRoot));
  if (!credentials) throw new Error("SSH credential fixture did not initialize");
  const vaultInstance = JSON.stringify([vault.id, endpointRootBinding(vault.root)]);
  const handles = new TransferHandles(vaultInstance);
  const gateway = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), new TokenTable());
  const webKey = gateway.create({ name: "SSH download fixture", purpose: "web" });
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    authenticateKey: (bearer) => gateway.authenticateKey(bearer),
    policy: { ttlMs: 60_000, maxSessionsPerKey: 4, maxSessions: 8, failuresPerAddress: { attempts: 10, windowMs: 10_000 }, failuresGlobal: { attempts: 10, windowMs: 10_000 } },
  });
  const ssh = await startFakeSsh(options);
  let activeGeneration: WebSessionGeneration | undefined;
  let manager: SshManager;
  const registry = new CapabilityRegistry();
  registry.declareDescriptors(manifest.id, Object.values(sshCapabilityDescriptors), manifest.contributes.capabilities);
  const events = new EventBus(() => vault.id);
  const { root: context, facade } = createHuhuContext({
    registry,
    events,
    vault: {
      vaultId: vault.id,
      files: vault.files,
      stateDir: vault.stateDir,
      repo: new SemanticRepository(vault.files, new OperationLog(vault.files, path.join(vault.stateDir, "operations"))),
      index: new VaultIndex(vault.root),
      deletion: new SystemDeletion(vault.files, async () => false),
    },
    call: (caller, capability, input) => invoke(caller, capability, input),
  });
  const plugins = new PluginManager(context, facade, events);
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    toolAccess: () => ({ state: "ready", revision: 0, choices: { [downloadGrant]: true } }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  function invoke(caller: Caller, capability: string, input: unknown, subject: string = caller) {
    return dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }, undefined, subject);
  }
  events.subscribe((event) => {
    if (event.type !== "ssh.hostKeyPrompt") return;
    const prompt = EVENT_PAYLOADS["ssh.hostKeyPrompt"].safeParse(event.payload);
    if (!prompt.success) return;
    const { attemptId, hop } = prompt.data;
    queueMicrotask(() => manager.decide(attemptId, hop, true, undefined, false));
  });
  plugins.register({
    manifest,
    apply(ctx, api) {
      ({ manager } = apply(ctx, api, { vault, ...credentials }, undefined, {
        browserDownload: {
          principal: (caller, subject) => activeGeneration?.principal(caller, subject) ?? null,
          issue: (grant) => handles.issue(grant),
        },
      }));
    },
  });
  const webSessions = createPublicWebSessionHttp({ vaultInstance, generation: (id) => (activeGeneration?.generation === id ? activeGeneration : undefined), dispatcher, hostVersion: "fixture-host", webVersion: "fixture-web" });
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus: () => service.status(),
    enginePhase: () => "ready",
    webSessions,
    handlers: { transfer: createTransferHttpHandler({ handles, webSessions, stagingRoot: vault.runtimeDir }) },
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(_server, id) {
      const generation = sessions.openGeneration(id);
      activeGeneration = generation;
      return () => {
        generation.close();
        activeGeneration = undefined;
      };
    },
  });
  onTestFinished(async () => {
    try {
      await service.close();
      sessions.close();
      await plugins.disposeAll();
    } finally {
      await ssh.close();
      await vault.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
  expect(manifest.contributes.capabilities).toContain(downloadGrant);
  expect(await plugins.enable("ssh"), plugins.error("ssh")).toBe("active");
  const ready = await service.start("required", { enabled: true, bind: "127.0.0.1", port: 0 });
  if (ready.state !== "running") throw new Error("SSH transfer fixture did not start");
  const origin = `http://127.0.0.1:${ready.port}`;
  const request = (pathname: string, init?: RequestInit) => fetch(origin + pathname, { signal: AbortSignal.timeout(10_000), ...init });
  const login = async () => {
    const response = await request("/api/v1/session", { method: "POST", headers: { origin, authorization: `Bearer ${webKey.token}` } });
    const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
    const principal = webSessions.authenticate(cookie, { via: "direct", origin, generation: ready.generation });
    if (response.status !== 204 || !cookie || !principal) throw new Error("SSH transfer fixture did not log in");
    return { cookie, principal };
  };
  const browser = await login();
  const call = (capability: string, input: unknown, actor: WebSessionPrincipal = browser.principal) => invoke(actor.caller, capability, input, actor.subject);
  const { hostId } = data<{ hostId: string }>(
    await invoke("desktop", "ssh.hosts.configure", {
      name: "browser fixture",
      host: "127.0.0.1",
      port: ssh.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    }),
  );
  data(await call("ssh.connect", { hostId }));
  const { fileSessionId } = data<{ fileSessionId: string }>(await call("ssh.fileSessions.open", { hostId, attached: true }));
  const selection = async (actor: WebSessionPrincipal = browser.principal) => {
    const { revision } = data<{ revision: string }>(await call("ssh.fileSessions.properties", { fileSessionId, path: remotePath }, actor));
    return { fileSessionId, remotePath, expectedRevision: revision };
  };
  const grant = async (actor: WebSessionPrincipal = browser.principal) => data<{ handle: string }>(await call(downloadGrant, await selection(actor), actor)).handle;
  const logout = (cookie: string) => request("/api/v1/session", { method: "DELETE", headers: { origin, cookie } });
  return { ...browser, ssh, plugins, dispatcher, fileSessionId, request, login, logout, call, invoke, selection, grant };
}

test("真实 SFTP 文件通过公开 Web 句柄下载超过 32 MiB，边读边校验摘要", { timeout: 45_000 }, async () => {
  const f = await fixture();
  const bytes = Buffer.alloc(33 * 1024 * 1024 + 17, 0xcb);
  bytes.write("bounded upload fixture", bytes.length - 32, "utf8");
  const expected = createHash("sha256").update(bytes).digest("hex");
  f.ssh.fs.files.set(remotePath, bytes);
  const handle = await f.grant();
  const response = await f.request(requestPath(handle), { headers: { cookie: f.cookie }, signal: AbortSignal.timeout(40_000) });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-length")).toBe(String(bytes.length));
  expect(response.headers.get("content-disposition")).toContain("filename*=UTF-8''%E6%B5%8F%E8%A7%88%E5%99%A8%E4%BC%A0%E8%BE%93.bin");
  const hash = createHash("sha256");
  const stream = response.body!.getReader();
  let received = 0;
  let largest = 0;
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    received += value.length;
    largest = Math.max(largest, value.length);
    hash.update(value);
  }
  expect(received).toBe(bytes.length);
  expect(largest).toBeLessThan(512 * 1024);
  expect(hash.digest("hex")).toBe(expected);
  await expect.poll(() => f.ssh.sftpChannels()).toMatchObject({ opened: 3, closed: 3 });
});

test("签发和领取之间版本变化被拒，关闭文件会话撤销未领取句柄", async () => {
  const f = await fixture();
  f.ssh.fs.files.set(remotePath, Buffer.from("old"));
  const selected = await f.selection();
  expect(await f.call(downloadGrant, { ...selected, expectedRevision: "0".repeat(64) })).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  const handle = await f.grant();
  f.ssh.fs.files.set(remotePath, Buffer.from("changed"));
  const response = await f.request(requestPath(handle), { headers: { cookie: f.cookie } });
  expect(response.status).toBe(409);
  expect(response.headers.has("content-disposition")).toBe(false);
  const expired = await f.grant();
  expect(await f.call("ssh.fileSessions.close", { fileSessionId: f.fileSessionId })).toMatchObject({ ok: true });
  expect((await f.request(requestPath(expired), { headers: { cookie: f.cookie } })).status).toBe(404);
  expect(await f.call(downloadGrant, selected)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
});

test("签发只信任 Web 工作台的实际 caller 和 subject，输入限制为远端文件与版本", async () => {
  const f = await fixture();
  f.ssh.fs.files.set(remotePath, Buffer.from("selected"));
  const selected = await f.selection();
  expect(f.dispatcher.discover(f.principal.caller).map(({ name }) => name)).toContain(downloadGrant);
  for (const caller of ["http", "mcp", "cli"] as const) {
    expect(f.dispatcher.discover(caller).map(({ name }) => name)).not.toContain(downloadGrant);
    expect(await f.invoke(caller, downloadGrant, selected)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  }
  expect(await f.invoke("desktop", downloadGrant, selected)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  expect(await f.invoke(f.principal.caller, downloadGrant, selected, randomUUID())).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  const forged = { ...selected, caller: f.principal.caller, subject: f.principal.subject, localPath: "/fixture/local-path", handle: randomUUID() };
  expect(await f.call(downloadGrant, forged)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  expect(await f.call(downloadGrant, { ...selected, fileSessionId: randomUUID() })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
});

test("共享工作台文件会话可分别签发，退出浏览器和停用插件撤销各自句柄", async () => {
  const f = await fixture();
  f.ssh.fs.files.set(remotePath, Buffer.from("shared file"));
  const other = await f.login();
  expect(other.principal.subject).toBe(f.principal.subject);
  expect(other.principal.caller).not.toBe(f.principal.caller);

  const firstHandle = await f.grant();
  const otherHandle = await f.grant(other.principal);
  expect((await f.request(requestPath(firstHandle), { headers: { cookie: other.cookie } })).status).toBe(404);
  expect((await f.request(requestPath(otherHandle), { headers: { cookie: f.cookie } })).status).toBe(404);

  const selected = await f.selection();
  expect((await f.logout(f.cookie)).status).toBe(204);
  expect(await f.call(downloadGrant, selected)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  const response = await f.request(requestPath(otherHandle), { headers: { cookie: other.cookie } });
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("shared file");
  expect((await f.request(requestPath(otherHandle), { headers: { cookie: other.cookie } })).status).toBe(404);

  const pending = await f.grant(other.principal);
  await f.plugins.disable("ssh");
  expect(await f.call(downloadGrant, selected, other.principal)).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
  expect((await f.request(requestPath(pending), { headers: { cookie: other.cookie } })).status).toBe(404);
});

test("客户端取消真实 SFTP 下载后原通道被释放", async () => {
  const blocked = new AbortController();
  const waiting = new AbortController();
  const f = await fixture({
    waitReadFile(name, offset) {
      if (name !== remotePath || offset < 512 * 1024) return;
      waiting.abort();
      return once(blocked.signal, "abort").then(() => undefined);
    },
  });
  f.ssh.fs.files.set(remotePath, Buffer.alloc(1024 * 1024, 97));
  const transfer = await f.grant();
  const client = new AbortController();
  try {
    const response = await f.request(requestPath(transfer), { headers: { cookie: f.cookie }, signal: client.signal });
    expect(response.status).toBe(200);
    if (!waiting.signal.aborted) await once(waiting.signal, "abort");
    const body = expect(response.arrayBuffer()).rejects.toThrow();
    client.abort();
    await body;
    await expect.poll(() => f.ssh.sftpChannels()).toMatchObject({ opened: 3, closed: 3 });
  } finally {
    blocked.abort();
  }
});
