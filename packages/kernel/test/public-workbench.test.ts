import { fixtureEntry, writeWebFixture } from "./fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { WebBootstrapSchema } from "@huhu/contracts";
import { Vault, VaultIndex, endpointRootBinding } from "@huhu/vault";
import { assert, expect, onTestFinished, test } from "vitest";
import { WebSocket } from "ws";
import { z } from "zod";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  KnowledgeAccessGate,
  PublicHostConfigService,
  TokenTable,
  WebSessions,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  defineCapability,
  registerVaultCapabilities,
  startEngineServer,
  type KnowledgeAccessState,
  type WebSessionGeneration,
} from "../src/index.js";
import {
  attachPublicWorkbenchStreams,
  createPublicCapabilityHttpHandler,
  type PublicTerminalAccess,
} from "../src/server/public-workbench.js";
import type { WorkbenchStreamPrincipal } from "../src/server/ws-workbench.js";

const paths = { a: "Notes/A.md", b: "Notes/B.md" };
const config = { enabled: true, bind: "127.0.0.1", port: 0 };

async function fixture(authorize = true) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-public-workbench-"));
  const sockets = new Set<WebSocket>();
  let openVault: Vault | undefined;
  let host: PublicHostConfigService | undefined;
  let privateServer: Awaited<ReturnType<typeof startEngineServer>> | undefined;
  let sessionStore: WebSessions | undefined;
  onTestFinished(async () => {
    for (const socket of sockets) socket.terminate();
    try {
      await Promise.all([host?.close(), privateServer?.close()]);
    } finally {
      sessionStore?.close();
      try {
        await openVault?.close();
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });

  const assetRoot = path.join(root, "assets");
  const vaultRoot = path.join(root, "vault");
  mkdirSync(assetRoot);
  mkdirSync(vaultRoot);
  const vault = await Vault.open(vaultRoot, { create: true });
  openVault = vault;
  writeWebFixture(assetRoot, fixtureEntry("Workbench fixture"));
  mkdirSync(path.join(vault.root, "Notes"));
  writeFileSync(path.join(vault.root, paths.a), "fixture note A");
  writeFileSync(path.join(vault.root, paths.b), "fixture note B");
  const index = new VaultIndex(vault.root);
  await index.build();
  const vaultInstance = JSON.stringify([vault.id, endpointRootBinding(vault.root)]);
  const tokens = new TokenTable();
  const desktop = tokens.issue("desktop");
  const cli = tokens.issue("cli");
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const aKey = keys.create({ name: "Web A", purpose: "web" });
  const bKey = keys.create({ name: "Web B", purpose: "web" });
  const tool = keys.create({ name: "Tool", purpose: "tool" });
  const sessions = new WebSessions({
    vaultId: vault.id,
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
  sessionStore = sessions;
  const a = { scopeId: "fixture-a", projectId: "a" };
  const b = { scopeId: "fixture-b", projectId: "b" };
  let grants: KnowledgeAccessState["grants"] = [
    { subject: aKey.id, scope: a, purposes: ["recall"] },
    { subject: bKey.id, scope: b, purposes: ["recall"] },
  ];
  const knowledgeAccess = new KnowledgeAccessGate(
    vault.root,
    () => ({
      active: true,
      available: true,
      roots: ["Notes"],
      grants,
      paths: [
        { path: paths.a, state: "admitted", scope: a, purposes: ["recall"] },
        { path: paths.b, state: "admitted", scope: b, purposes: ["recall"] },
      ],
    }),
    () => [a.scopeId, b.scopeId],
  );
  const events = new EventBus(() => vault.id);
  const registry = new CapabilityRegistry();
  registerVaultCapabilities(registry, vault, index);
  const requests = new Map<string, AbortSignal>();
  registry.register(
    defineCapability({
      name: "fixture.identity",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.object({ caller: z.string(), subject: z.string().optional() }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller, subject }) => ({ caller, subject }),
    }),
  );
  registry.register(
    defineCapability({
      name: "fixture.pending",
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.null(),
      exposable: false,
      defaultExposed: false,
      handler: ({ caller, signal }) => {
        requests.set(caller, signal);
        if (signal.aborted) return null;
        return new Promise<null>((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true }));
      },
    }),
  );
  const dispatcher = new Dispatcher({
    registry,
    knowledgeAccess,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: { "fixture.identity": true } }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  privateServer = await startEngineServer({ dispatcher, registry, tokens, events });

  let generation: WebSessionGeneration | undefined;
  const owners = new Map<string, Pick<WorkbenchStreamPrincipal, "caller" | "subject">>();
  const attachments: { id: string; viewer: WorkbenchStreamPrincipal }[] = [];
  const terminal: PublicTerminalAccess = {
    ownerOf: (terminalId) => owners.get(terminalId),
    bridge(terminalId, ws, _opts, viewer) {
      attachments.push({ id: terminalId, viewer });
      ws.send("fixture terminal output");
      return true;
    },
  };
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    dispatcher,
    hostVersion: "fixture-host",
    webVersion: "fixture-web",
    generation: (id) => (generation?.generation === id ? generation : undefined),
  });
  let plansEnabled = true;
  const capabilities = createPublicCapabilityHttpHandler({ dispatcher, tokens, webSessions });
  const hostStatus = () => service.status();
  const handler = createPublicHostHttpHandler({
    assetRoot,
    hostStatus,
    enginePhase: () => "ready",
    webSessions,
    handlers: { capabilities },
  });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler,
    onBound(server, id) {
      const current = sessions.openGeneration(id);
      generation = current;
      const streams = attachPublicWorkbenchStreams(server, {
        generation: id,
        hostStatus,
        webSessions,
        events,
        plansEnabled: () => plansEnabled,
        ...(authorize && { knowledgeAccess, terminal }),
      });
      return () => {
        current.close();
        streams.close();
        if (generation === current) generation = undefined;
      };
    },
  });
  host = service;
  const status = await service.start("required", config);
  assert(status.state === "running");
  const origin = `http://127.0.0.1:${status.port}`;

  function connect(url: string, headers: Record<string, string>, protocols: string[] = []) {
    const socket = new WebSocket(url, protocols, { headers, handshakeTimeout: 3_000 });
    socket.on("error", () => undefined);
    sockets.add(socket);
    const messages: string[] = [];
    socket.on("message", (message) => messages.push(message.toString()));
    const closed = new Promise<void>((resolve) => socket.once("close", () => resolve()));
    return { socket, closed, messages };
  }

  function open(pathname: string, cookie: string) {
    return connect(origin.replace("http:", "ws:") + pathname, { cookie, origin });
  }

  async function login(key = aKey.token) {
    const response = await fetch(`${origin}/api/v1/session`, {
      method: "POST",
      headers: { origin, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(3_000),
    });
    expect(response.status).toBe(204);
    const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
    assert(cookie);
    const bootstrap = await fetch(`${origin}/api/v1/bootstrap`, {
      headers: { cookie },
      signal: AbortSignal.timeout(3_000),
    });
    expect(bootstrap.status).toBe(200);
    return { cookie, caller: `web:${WebBootstrapSchema.parse(await bootstrap.json()).sessionId}` as const };
  }

  async function call(capability: string, input: unknown, headers: Record<string, string>) {
    const response = await fetch(`${origin}/api/v1/call`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify({ capability, input, requestId: randomUUID() }),
      signal: AbortSignal.timeout(5_000),
    });
    return { status: response.status, body: await response.json() };
  }

  function upgradeStatus(pathname: string, headers: Record<string, string>, protocols: string[] = []) {
    const { socket } = connect(origin.replace("http:", "ws:") + pathname, headers, protocols);
    return new Promise<number>((resolve, reject) => {
      socket.once("unexpected-response", (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
        socket.terminate();
      });
      socket.once("open", () => {
        resolve(101);
        socket.terminate();
      });
      socket.once("error", reject);
    });
  }

  return {
    aKey,
    bKey,
    tool,
    cli,
    service,
    origin,
    events,
    requests,
    owners,
    attachments,
    disablePlans: () => {
      plansEnabled = false;
    },
    revokeKey: (id: string) => keys.revoke(id),
    session: (caller: string, subject: string) => generation?.principal(caller, subject),
    removeGrant: (subject: string) => {
      grants = grants.filter((grant) => grant.subject !== subject);
    },
    privateEvents: () => connect(`ws://127.0.0.1:${privateServer!.port}/ws/events`, {}, [`bearer.${desktop}`]),
    login,
    open,
    call,
    upgradeStatus,
  };
}

async function frame<T>(messages: string[], index = 0): Promise<T> {
  await expect.poll(() => messages.length).toBeGreaterThan(index);
  return JSON.parse(messages[index]!) as T;
}

type StreamHead = { type: string; epoch: string; seq: number };

test("public HTTP uses the admitted Web caller, Key subject and Tool credentials", async () => {
  const f = await fixture();
  const a = await f.login();
  const b = await f.login(f.bKey.token);
  expect(await f.call("fixture.identity", {}, { cookie: a.cookie })).toMatchObject({
    status: 200,
    body: { ok: true, data: { caller: a.caller, subject: f.aKey.id } },
  });
  expect(await f.call("fixture.identity", {}, { cookie: b.cookie })).toMatchObject({
    status: 200,
    body: { ok: true, data: { caller: b.caller, subject: f.bKey.id } },
  });
  expect(await f.call("vault.readFile", { path: paths.a }, { cookie: a.cookie })).toMatchObject({
    body: { ok: true, data: { text: "fixture note A" } },
  });
  expect(await f.call("vault.readFile", { path: paths.a }, { cookie: b.cookie })).toMatchObject({
    body: { ok: false, error: { code: "NOT_FOUND" } },
  });
  expect(await f.call("fixture.identity", {}, { authorization: `Bearer ${f.tool.token}` })).toMatchObject({
    status: 200,
    body: { ok: true, data: { caller: "http", subject: f.tool.id } },
  });
  for (const credential of [f.aKey.token, f.cli])
    expect(await f.call("fixture.identity", {}, { authorization: `Bearer ${credential}` })).toMatchObject({
      status: 401,
    });
  expect(
    await f.call("fixture.identity", {}, { cookie: a.cookie, authorization: `Bearer ${f.tool.token}` }),
  ).toMatchObject({
    status: 400,
    body: { ok: false, error: { code: "INVALID_INPUT", message: "ambiguous-credentials", retryable: false } },
  });
  expect(await f.call("fixture.identity", {}, { cookie: a.cookie, authorization: "unsupported" })).toMatchObject({
    status: 400,
    body: { ok: false, error: { code: "INVALID_INPUT", message: "ambiguous-credentials", retryable: false } },
  });
});

test("public WS projects and replays events by session and rechecks knowledge authorization", async () => {
  const f = await fixture();
  const a = await f.login();
  const b = await f.login(f.bKey.token);
  const first = f.open("/ws/events", a.cookie);
  const second = f.open("/ws/events", b.cookie);
  const helloA = await frame<StreamHead>(first.messages);
  const helloB = await frame<StreamHead>(second.messages);
  expect(helloA).toMatchObject({ type: "hello", seq: 0 });
  expect(helloB).toMatchObject({ type: "hello", seq: 0 });
  expect(helloA.epoch).not.toBe(helloB.epoch);
  await expect(f.upgradeStatus("/ws/events", { cookie: a.cookie })).resolves.toBe(403);
  await expect(f.upgradeStatus("/ws/events", { cookie: a.cookie, origin: "http://other.invalid" })).resolves.toBe(403);
  await expect(
    f.upgradeStatus("/ws/events", { cookie: a.cookie, origin: f.origin, "x-forwarded-proto": "https" }),
  ).resolves.toBe(403);
  await expect(f.upgradeStatus("/ws/events", { origin: f.origin }, [`bearer.${f.cli}`])).resolves.toBe(401);

  f.events.publish("vault.fileChanged", {
    path: paths.a,
    change: "modified",
    noteIndex: {
      before: 0,
      revision: 1,
      entry: { path: paths.a, type: "file", size: 1, mtimeMs: 0 },
      tagsChanged: false,
    },
  });
  f.events.publish("vault.fileChanged", { path: paths.b, change: "modified" });
  expect(await frame(first.messages, 1)).toMatchObject({ seq: 1, payload: { path: paths.a } });
  expect(JSON.parse(first.messages[1]!).payload).not.toHaveProperty("noteIndex");
  expect(await frame(second.messages, 1)).toMatchObject({ seq: 1, payload: { path: paths.b } });

  first.socket.close();
  await first.closed;
  f.events.publish("vault.fileChanged", { path: paths.a, change: "deleted" });
  const resume = `/ws/events?lastSeq=1&epoch=${helloA.epoch}`;
  const replay = f.open(resume, a.cookie);
  expect(await frame(replay.messages)).toMatchObject({ seq: 2, payload: { path: paths.a, change: "deleted" } });

  const sibling = await f.login();
  const foreignReplay = f.open(resume, sibling.cookie);
  expect(await frame(foreignReplay.messages)).toMatchObject({ type: "resync", seq: 0 });
  f.removeGrant(f.aKey.id);
  const revokedReplay = f.open(resume, a.cookie);
  expect(await frame(revokedReplay.messages)).toMatchObject({ type: "resync" });
  expect(revokedReplay.messages.join("")).not.toContain(paths.a);
});

test("public terminal attachment is session-owned and revocation leaves other sockets and the private listener running", async () => {
  const f = await fixture();
  const a = await f.login();
  const sibling = await f.login();
  const owner = { caller: a.caller, subject: f.aKey.id };
  f.owners.set("fixture-terminal", owner);
  f.owners.set("wrong-key-terminal", { ...owner, subject: f.bKey.id });
  const path = "/ws/terminal/fixture-terminal";
  const privateSocket = f.privateEvents();
  await frame(privateSocket.messages);
  const owningEvents = f.open("/ws/events", a.cookie);
  const siblingEvents = f.open("/ws/events", sibling.cookie);
  await Promise.all([frame(owningEvents.messages), frame(siblingEvents.messages)]);
  await expect(f.upgradeStatus(path, { cookie: sibling.cookie, origin: f.origin })).resolves.toBe(404);
  await expect(
    f.upgradeStatus("/ws/terminal/wrong-key-terminal", { cookie: a.cookie, origin: f.origin }),
  ).resolves.toBe(404);
  await expect(f.upgradeStatus("/ws/terminal/missing", { cookie: a.cookie, origin: f.origin })).resolves.toBe(404);
  expect(f.attachments).toEqual([]);
  const terminal = f.open(path, a.cookie);
  await expect.poll(() => terminal.messages).toEqual(["fixture terminal output"]);
  const attachment = f.attachments[0];
  assert(attachment && f.attachments.length === 1);
  expect(attachment).toMatchObject({ id: "fixture-terminal", viewer: owner });
  expect(attachment.viewer.signal).toBe(f.session(a.caller, f.aKey.id)?.signal);

  const pending = f.call("fixture.pending", {}, { cookie: a.cookie });
  // Keep failures observed if setup fails before the pending request settles.
  void pending.catch(() => undefined);
  await expect.poll(() => f.requests.has(a.caller)).toBe(true);
  const logout = await fetch(`${f.origin}/api/v1/session`, {
    method: "DELETE",
    headers: { cookie: a.cookie, origin: f.origin },
    signal: AbortSignal.timeout(3_000),
  });
  expect(logout.status).toBe(204);
  expect((await pending).status).toBe(401);
  await Promise.all([terminal.closed, owningEvents.closed]);
  expect(f.requests.get(a.caller)?.aborted).toBe(true);
  expect(attachment.viewer.signal.aborted).toBe(true);
  expect(siblingEvents.socket.readyState).toBe(WebSocket.OPEN);
  expect(privateSocket.socket.readyState).toBe(WebSocket.OPEN);
  expect(f.owners.has("fixture-terminal")).toBe(true);

  f.events.publish("safe.unlocked", {});
  expect(await frame(siblingEvents.messages, 1)).toMatchObject({ type: "safe.unlocked" });
  expect(await frame(privateSocket.messages, 1)).toMatchObject({ type: "safe.unlocked" });

  const other = await f.login(f.bKey.token);
  const otherEvents = f.open("/ws/events", other.cookie);
  await frame(otherEvents.messages);
  expect(f.revokeKey(f.aKey.id)).toBe(true);
  await siblingEvents.closed;
  expect(otherEvents.socket.readyState).toBe(WebSocket.OPEN);
  expect((await f.service.configure({ ...config, enabled: false })).state).toBe("stopped");
  await otherEvents.closed;
  const rebound = await f.service.start("required", config);
  assert(rebound.state === "running");
  expect(f.session(other.caller, f.bKey.id)).toBeNull();
  const oldCookie = await fetch(`http://127.0.0.1:${rebound.port}/api/v1/bootstrap`, {
    headers: { cookie: other.cookie },
    signal: AbortSignal.timeout(3_000),
  });
  expect(oldCookie.status).toBe(401);
  expect(privateSocket.socket.readyState).toBe(WebSocket.OPEN);
});

test("no public event or terminal route is admitted without its resource authority", async () => {
  const f = await fixture(false);
  const { cookie } = await f.login();
  await expect(f.upgradeStatus("/ws/events", { cookie, origin: f.origin })).resolves.toBe(403);
  await expect(f.upgradeStatus("/ws/terminal/fixture-terminal", { cookie, origin: f.origin })).resolves.toBe(404);
  expect(f.attachments).toEqual([]);
});

test("authenticated public workbenches receive plan hints and cannot replay them after Automations is disabled", async () => {
  const f = await fixture();
  const a = await f.login();
  const b = await f.login(f.bKey.token);
  const one = f.open("/ws/events", a.cookie);
  const two = f.open("/ws/events", b.cookie);
  const head = await frame<StreamHead>(one.messages);
  await frame(two.messages);
  const planId = randomUUID();
  const payload = {
    kind: "automation-occurrence",
    id: randomUUID(),
    planId,
    sourcePlugin: "tasks",
    op: "updated",
  } as const;
  f.events.publish("entity.changed", payload);
  for (const stream of [one, two])
    expect(await frame(stream.messages, 1)).toMatchObject({ seq: 1, type: "entity.changed", payload });
  f.disablePlans();
  f.events.publish("entity.changed", payload);
  f.events.publish("safe.unlocked", {});
  for (const stream of [one, two])
    expect(await frame(stream.messages, 2)).toMatchObject({ seq: 2, type: "safe.unlocked" });
  const replay = f.open(`/ws/events?lastSeq=0&epoch=${head.epoch}`, a.cookie);
  expect(await frame(replay.messages)).toMatchObject({ type: "resync" });
});
