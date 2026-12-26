import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PluginManifestSchema, type CapabilityResult } from "@huhu/contracts";
import {
  attachPublicWorkbenchStreams,
  CapabilityRegistry,
  createHuhuContext,
  createPublicCapabilityHttpHandler,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  PluginManager,
  PublicHostConfigService,
  startEngineServer,
  TokenTable,
  WebSessions,
  type PublicTerminalAccess,
  type VaultServices,
  type WebSessionGeneration,
} from "@huhu/kernel";
import { endpointRootBinding, Vault } from "@huhu/vault";
import { assert, expect, onTestFinished, test } from "vitest";
import { WebSocket } from "ws";
import { agentToolDescriptors, apply, type TerminalBridge } from "../src/engine/index.js";
import { startHcMachineCore } from "./fixtures/hc-machine-core.js";

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-terminal-owner-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const core = await startHcMachineCore();
  const assetRoot = path.join(root, "assets");
  const vaultRoot = path.join(root, "vault");
  const sockets = new Set<WebSocket>();
  let vault: Vault | undefined;
  let manager: PluginManager | undefined;
  let store: WebSessions | undefined;
  let host: PublicHostConfigService | undefined;
  let privateServer: Awaited<ReturnType<typeof startEngineServer>> | undefined;
  onTestFinished(async () => {
    for (const socket of sockets) socket.terminate();
    await Promise.all([host?.close(), privateServer?.close()]);
    store?.close();
    await manager?.disposeAll();
    await core.close();
    await vault?.close();
  });
  await mkdir(assetRoot);
  await mkdir(vaultRoot);
  writeWebFixture(assetRoot, fixtureEntry("Terminal fixture"));
  vault = await Vault.open(vaultRoot, { create: true });
  await mkdir(vault.runtimeDir, { recursive: true, mode: 0o700 });
  const vaultId = vault.id;
  const vaultInstance = JSON.stringify([vaultId, endpointRootBinding(vault.root)]);
  const tokens = new TokenTable();
  const desktop = tokens.issue("desktop");
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const key = keys.create({ name: "fixture shared Web Key", purpose: "web" });
  const webSessions = new WebSessions({
    vaultId,
    vaultInstance,
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
    policy: {
      ttlMs: 30_000,
      maxSessionsPerKey: 4,
      maxSessions: 8,
      failuresPerAddress: { attempts: 6, windowMs: 5_000 },
      failuresGlobal: { attempts: 8, windowMs: 5_000 },
    },
  });
  store = webSessions;
  let generation: WebSessionGeneration | undefined;
  const registry = new CapabilityRegistry();
  registry.declareDescriptors("homecli", agentToolDescriptors);
  const events = new EventBus(() => vaultId);
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => manager?.isEnabled(id) === true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  const context = createHuhuContext({
    registry,
    events,
    vault: { files: vault.files, stateDir: vault.stateDir, vaultId } as VaultServices,
    call: async () => {
      throw new Error("fixture does not call other plugins");
    },
  });
  manager = new PluginManager(context.root, context.facade, events);
  manager.register({
    manifest: PluginManifestSchema.parse({
      id: "homecli",
      title: "homecli",
      description: "",
      version: "1.0.0",
      origin: "builtin",
      defaultEnabled: true,
    }),
    apply: (ctx, api) => {
      apply(ctx, api, {
        borrowedCore: { endpoint: core.endpoint, session: "fixture-session" },
        history: { home: root, env: {} },
        webSessionPrincipal: (caller, subject) => generation?.principal(caller, subject) ?? null,
      });
    },
  });
  expect(await manager.enable("homecli")).toBe("active");
  const access = context.getService<PublicTerminalAccess>("publicTerminalAccess:homecli");
  const terminal = context.getService<TerminalBridge>("terminalBridge:homecli");
  assert(access && terminal);
  const web = createPublicWebSessionHttp({
    vaultInstance,
    dispatcher,
    hostVersion: "fixture-host",
    webVersion: "fixture-web",
    generation: (id) => (generation?.generation === id ? generation : undefined),
  });
  const capabilities = createPublicCapabilityHttpHandler({ dispatcher, tokens, webSessions: web });
  const hostStatus = () => listener.status();
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus,
    enginePhase: () => "ready",
    webSessions: web,
    handlers: { capabilities },
  });
  const listener = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(server, id) {
      const current = webSessions.openGeneration(id);
      generation = current;
      const streams = attachPublicWorkbenchStreams(server, {
        events,
        generation: id,
        hostStatus,
        webSessions: web,
        terminal: access,
      });
      return () => {
        current.close();
        streams.close();
        if (generation === current) generation = undefined;
      };
    },
  });
  host = listener;
  const status = await listener.start("required", { enabled: true, bind: "127.0.0.1", port: 0 });
  assert(status.state === "running" && generation);
  const generationId = status.generation;
  const origin = `http://127.0.0.1:${status.port}`;
  privateServer = await startEngineServer({ dispatcher, registry, tokens, events, terminal });
  const privateOrigin = `ws://127.0.0.1:${privateServer.port}`;

  async function login() {
    const response = await fetch(`${origin}/api/v1/session`, {
      method: "POST",
      headers: { origin, authorization: `Bearer ${key.token}` },
      signal: AbortSignal.timeout(3_000),
    });
    expect(response.status).toBe(204);
    const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
    assert(cookie);
    const principal = web.authenticate(cookie, { origin, generation: generationId, via: "direct" });
    assert(principal);
    return { cookie, principal };
  }

  async function request(cookie: string, capability: string, input: unknown): Promise<CapabilityResult<unknown>> {
    const response = await fetch(`${origin}/api/v1/call`, {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      signal: AbortSignal.timeout(3_000),
    });
    expect(response.status).toBe(200);
    return response.json();
  }

  function connect(id: string, cookie?: string) {
    const url = cookie ? origin.replace("http:", "ws:") : privateOrigin;
    const socket = new WebSocket(`${url}/ws/terminal/${id}`, cookie ? [] : [`bearer.${desktop}`], {
      headers: cookie ? { cookie, origin } : {},
      handshakeTimeout: 3_000,
    });
    sockets.add(socket);
    socket.on("error", () => undefined);
    const status = new Promise<number>((resolve, reject) => {
      socket.once("open", () => resolve(101));
      socket.once("unexpected-response", (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
        socket.terminate();
      });
      socket.once("error", reject);
    });
    const messages: string[] = [];
    socket.on("message", (data) => messages.push(data.toString()));
    const closed = new Promise<number>((resolve) => socket.once("close", resolve));
    return { socket, status, messages, closed };
  }

  return {
    core,
    access,
    connect,
    login,
    request,
    desktopCall: (capability: string, input: unknown) =>
      dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
    logout: (cookie: string) =>
      fetch(`${origin}/api/v1/session`, {
        method: "DELETE",
        headers: { origin, cookie },
        signal: AbortSignal.timeout(3_000),
      }),
  };
}

function result<T>(reply: CapabilityResult<unknown>): T {
  assert(reply.ok, JSON.stringify(reply));
  return reply.data as T;
}

test("公开终端仅归创建它的 Web 会话，注销后原 Core 终端仍可由桌面控制", async () => {
  const f = await fixture();
  const one = await f.login();
  const two = await f.login();
  expect(one.principal.subject).toBe(two.principal.subject);
  expect(one.principal.caller).not.toBe(two.principal.caller);
  const [space] = result<{ id: string; revision: number }[]>(
    await f.request(one.cookie, "homecli.workspaces.local.list", {}),
  );
  assert(space);
  const input = { spaceId: space.id, spaceRevision: space.revision, provider: "shell", requestId: randomUUID() };
  const workspace = { ...input, baseVersion: 0, target: { kind: "tab" } };
  const created = result<{ sessionId: string; receipt: { address: string } }>(
    await f.request(one.cookie, "homecli.sessions.launchInWorkspace", workspace),
  );
  const {
    sessionId: id,
    receipt: { address },
  } = created;
  expect(f.access.ownerOf(id, one.principal)).toEqual({ caller: one.principal.caller, subject: one.principal.subject });
  expect(f.access.ownerOf(id, { ...one.principal, signal: two.principal.signal })).toBeUndefined();
  expect(result(await f.request(two.cookie, "homecli.sessions.list", { spaceId: space.id }))).toEqual(
    expect.arrayContaining([expect.objectContaining({ id })]),
  );
  expect(result(await f.request(two.cookie, "homecli.sessions.launchInWorkspace", workspace))).toMatchObject({
    sessionId: id,
  });
  expect(
    result(await f.request(two.cookie, "homecli.sessions.recover", { id, requestId: input.requestId })),
  ).toMatchObject({ id });
  await expect(f.connect(id, two.cookie).status).resolves.toBe(404);
  await expect(f.connect(address, one.cookie).status).resolves.toBe(404);
  expect(f.core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
  expect(f.core.attached).toEqual([]);

  const publicSocket = f.connect(id, one.cookie);
  await expect(publicSocket.status).resolves.toBe(101);
  await expect.poll(() => publicSocket.messages).toContain("fixture-ready");
  expect(f.core.attached).toEqual([address]);
  expect((await f.logout(one.cookie)).status).toBe(204);
  await publicSocket.closed;
  expect(one.principal.signal.aborted).toBe(true);
  expect(two.principal.signal.aborted).toBe(false);
  expect(f.access.ownerOf(id, one.principal)).toBeUndefined();
  await expect(f.connect(id, one.cookie).status).resolves.toBe(401);
  await expect(f.connect(id, two.cookie).status).resolves.toBe(404);
  expect(f.core.terminals.get(address)?.state).toBe("live");
  expect(f.core.calls.some(({ method }) => method === "terminal.kill")).toBe(false);

  const privateSocket = f.connect(id);
  await expect(privateSocket.status).resolves.toBe(101);
  await expect.poll(() => privateSocket.messages).toContain("fixture-ready");
  privateSocket.socket.send(Buffer.from("desktop-fixture-input"));
  await expect.poll(() => f.core.input.map((data) => data.toString())).toContain("desktop-fixture-input");
  expect(f.core.attached).toEqual([address, address]);
});

test("直接启动的并发复用只有一个所有者，桌面启动和替换后的 Core 进程不能通过公开附着", async () => {
  const f = await fixture();
  const one = await f.login();
  const two = await f.login();
  const [space] = result<{ id: string; revision: number }[]>(
    await f.request(one.cookie, "homecli.workspaces.local.list", {}),
  );
  assert(space);
  const input = { spaceId: space.id, spaceRevision: space.revision, provider: "shell", requestId: randomUUID() };
  const [first, second] = await Promise.all(
    [one, two].map(async ({ cookie }) =>
      result<{ id: string; terminalId: string }>(await f.request(cookie, "homecli.sessions.launch", input)),
    ),
  );
  assert(first && second);
  expect(second.id).toBe(first.id);
  expect(f.core.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
  const owners = [one, two].filter(({ principal }) => f.access.ownerOf(first.id, principal));
  expect(owners).toHaveLength(1);
  const creator = owners[0]!;
  const other = creator === one ? two : one;
  await expect(f.connect(first.id, other.cookie).status).resolves.toBe(404);

  const desktopInput = { ...input, requestId: randomUUID() };
  const desktop = result<{ id: string }>(await f.desktopCall("homecli.sessions.launch", desktopInput));
  expect(result(await f.request(creator.cookie, "homecli.sessions.launch", desktopInput))).toMatchObject({
    id: desktop.id,
  });
  await expect(f.connect(desktop.id, creator.cookie).status).resolves.toBe(404);

  const replaced = f.core.terminals.get(first.terminalId);
  assert(replaced);
  replaced.pid += 1;
  const stale = f.connect(first.id, creator.cookie);
  await expect(stale.status).resolves.toBe(101);
  await expect(stale.closed).resolves.toBe(1011);
  expect(f.core.attached).toEqual([]);
});
