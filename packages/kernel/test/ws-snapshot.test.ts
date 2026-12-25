import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HomeStore, registerHomeCapabilities } from "../src/capabilities/home.js";
import type { Vault } from "@huhu/vault";
import { createServer } from "node:http";
import { expect, onTestFinished, test, vi } from "vitest";
import { WebSocket } from "ws";
import { EventBus } from "../src/context.js";
import { CapabilityRegistry } from "../src/capabilities/define.js";
import { Dispatcher, GatewayAudit, IdempotencyStore, OperationReceipts, defineCapability } from "../src/index.js";
import { z } from "zod";
import { startEngineServer } from "../src/server/http-app.js";
import { RENDERER_ORIGIN } from "../src/server/ingress.js";
import { TokenTable } from "../src/server/tokens.js";
import { attachPublicWorkbenchStreams, createPublicCapabilityHttpHandler } from "../src/server/public-workbench.js";
import type { WebSessionPrincipal } from "../src/server/web-sessions.js";

test.each([false, true])("精简发现随已授权的看板更新报告持久意图 %s 并按原意图回读", async (durable) => {
  const dir = mkdtempSync(join(tmpdir(), "huhu-intent-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const registry = new CapabilityRegistry();
  const handler = vi.fn(() => ({ revision: "1" }));
  const capability = "home.dashboard.update";
  registry.register(
    defineCapability({
      name: capability,
      plugin: "kernel",
      scope: "write",
      exposable: true,
      defaultExposed: false,
      idempotency: "durable",
      input: z.object({ baseRevision: z.string() }),
      output: z.object({ revision: z.string() }),
      handler,
    }),
  );
  const dispatcher = new Dispatcher({
    registry,
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
    audit: new GatewayAudit(join(dir, "audit.ndjson")),
    idempotency: new IdempotencyStore(join(dir, "idem.ndjson")),
    ...(durable && {
      operations: { vaultInstance: "v", ledger: new OperationReceipts(join(dir, "operations.ndjson")) },
    }),
  });
  const tokens = new TokenTable(),
    token = tokens.issue("desktop");
  const server = await startEngineServer({ tokens, registry, dispatcher, events: new EventBus(() => "v") });
  onTestFinished(() => server.close());
  const get = (path: string, body?: unknown) =>
    fetch("http://127.0.0.1:" + server.port + "/api/v1/" + path, {
      headers: { authorization: "Bearer " + token, origin: RENDERER_ORIGIN, "content-type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
  const names = await get("capabilities?view=names");
  expect(names.headers.get("access-control-expose-headers")).toContain("x-huhu-dashboard-intent");
  expect(names.headers.get("x-huhu-dashboard-intent")).toBe(durable ? "1" : "0");
  expect(await names.json()).toEqual([{ name: capability }]);
  if (!durable) return;
  const key = "dashboard-test-intent";
  const lookup = async () => await (await get("operations?capability=" + capability + "&intentKey=" + key)).json();
  expect(await lookup()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  const post = async (baseRevision: string) =>
    await (
      await get("call", { capability, requestId: "r", input: { baseRevision }, idempotencyKey: key, intentKey: key })
    ).json();
  const result = await post("0");
  expect(result).toMatchObject({ ok: true, data: { revision: "1" } });
  expect(await post("0")).toEqual(result);
  expect(await lookup()).toMatchObject({
    ok: true,
    data: { state: "completed", result, operationId: expect.any(String) },
  });
  expect(await post("1")).toMatchObject({ ok: false });
  expect(handler).toHaveBeenCalledTimes(1);
});

async function setup(
  project = (_caller: string, event: unknown, subject: string) => (subject === "other" ? null : event),
) {
  const events = new EventBus(() => "vault");
  const tokens = new TokenTable();
  const token = tokens.issue("desktop");
  const call = vi.fn(async (_caller: string, _req: { capability: string; input: unknown }) => ({
    ok: true,
    data: "before" as unknown,
  }));
  const server = await startEngineServer({
    tokens,
    events,
    registry: new CapabilityRegistry(),
    dispatcher: {
      call,
      filterKnowledgeEvent: project,
    } as unknown as Dispatcher,
  });
  const host = "127.0.0.1:" + server.port;
  const sockets: WebSocket[] = [];
  onTestFinished(async () => {
    for (const ws of sockets) ws.terminate();
    await server.close();
  });
  const read = async (key = token) => {
    const res = await fetch("http://" + host + "/api/v1/call", {
      method: "POST",
      headers: { authorization: "Bearer " + key, origin: RENDERER_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ requestId: "read", capability: "vault.info", input: {} }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-expose-headers")).toContain("x-huhu-event-seq");
    await res.json();
    return { epoch: res.headers.get("x-huhu-event-epoch"), seq: Number(res.headers.get("x-huhu-event-seq")) };
  };
  const connect = async (key = token, suffix = "") => {
    const ws = new WebSocket("ws://" + host + "/ws/events" + suffix, ["bearer." + key]);
    sockets.push(ws);
    const [data] = await once(ws, "message");
    return JSON.parse(String(data)) as { type: string; epoch: string; seq: number };
  };
  const write = () => events.publish("entity.changed", { kind: "task", id: "a", op: "updated" });
  return { read, connect, write, call, events, tokens, host, sockets, token };
}

async function frame(ws: WebSocket) {
  const [data] = await once(ws, "message");
  return JSON.parse(String(data)) as { id: string; epoch: string; seq: number; type: string };
}
test.each([true, false])("实际日志过期，仅同代正常缺口允许复核恢复，闲置后撤权 %s", async (revoked) => {
  const { connect, sockets, events, token, write } = await setup();
  const first = await connect();
  const closed = once(sockets[0]!, "close");
  sockets[0]!.close();
  await closed;
  await new Promise((resolve) => setTimeout(resolve, 1150));
  if (revoked) events.publish("knowledge.policyChanged", {});
  const next = await connect(token, "?epoch=" + first.epoch + "&lastSeq=0");
  if (revoked) {
    expect(next.epoch).not.toBe(first.epoch);
    expect(next).toEqual({ type: "resync", epoch: next.epoch, seq: 0 });
  } else {
    expect(next).toEqual({ type: "resync", epoch: first.epoch, seq: 1, reason: "history-gap" });
    const visible = frame(sockets[1]!);
    write();
    expect(await visible).toMatchObject({ seq: 2, id: first.epoch + "-2" });
  }
});

test("局部 ID 和水印同步，隐藏事件无空洞，重放保持原出站 ID", async () => {
  let hidden = false;
  const { tokens, read, connect, write, sockets } = await setup((_caller, event, subject) =>
    hidden && subject === "other" ? null : event,
  );
  tokens.addHash(TokenTable.hashHex("other"), "desktop", "other");
  const a = await read(),
    b = await read("other");
  expect(await connect()).toEqual({ type: "hello", ...a });
  expect(await connect("other")).toEqual({ type: "hello", ...b });
  const visible = async () => {
    const pair = Promise.all([frame(sockets[0]!), frame(sockets[1]!)]);
    write();
    return pair;
  };
  const [first, left] = await visible();
  hidden = true;
  const only = frame(sockets[0]!);
  write();
  await only;
  hidden = false;
  const [third, right] = await visible();
  expect([first.id, third.id]).toEqual([a.epoch + "-1", a.epoch + "-3"]);
  expect([left.id, right.id]).toEqual([b.epoch + "-1", b.epoch + "-2"]);
  expect(await read("other")).toEqual({ ...b, seq: 2 });
  expect(await connect("other", "?epoch=" + b.epoch + "&lastSeq=1")).toEqual(right);
});
test("投影异常使受影响的 HTTP 与已连接日志换代且不透出原事件，明确拒绝不变", async () => {
  let fail = false;
  const { tokens, read, connect, write, sockets } = await setup((_caller, event, subject) => {
    if (subject === "other") return null;
    if (fail) throw new Error("projection");
    return event;
  });
  tokens.addHash(TokenTable.hashHex("other"), "desktop", "other");
  const a = await read(),
    b = await read("other");
  fail = true;
  write();
  const hello = await connect();
  expect(hello.epoch).not.toBe(a.epoch);
  const pending = frame(sockets[0]!);
  write();
  const reset = await pending;
  expect(reset.epoch).not.toBe(hello.epoch);
  expect(reset).toEqual({ type: "resync", epoch: reset.epoch, seq: 0 });
  expect(await read("other")).toEqual(b);
});

test("重放复核抛错时同一主体所有连接换代，后续可见事件从新日志开头恢复", async () => {
  let fail = false;
  const { read, connect, write, sockets, token } = await setup((_caller, event) => {
    if (fail) throw new Error("replaying");
    return event;
  });
  const original = await connect();
  const visible = frame(sockets[0]!);
  write();
  await visible;
  fail = true;
  const notified = frame(sockets[0]!);
  const resumed = await connect(token, "?epoch=" + original.epoch + "&lastSeq=0");
  expect(resumed).toEqual({ type: "resync", seq: 0, epoch: expect.any(String) });
  expect(resumed.epoch).not.toBe(original.epoch);
  expect(await notified).toEqual(resumed);
  expect(await read()).toEqual({ epoch: resumed.epoch, seq: 0 });
  fail = false;
  const live = sockets.map(frame);
  write();
  for (const event of await Promise.all(live))
    expect(event).toMatchObject({ type: "entity.changed", seq: 1, id: resumed.epoch + "-1" });
});

test("习惯添加成功后丢响应，同一主体换请求号沿用原添加键，只写一次且只回读一个 ID", async () => {
  const dir = mkdtempSync(join(tmpdir(), "huhu-habit-replay-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const registry = new CapabilityRegistry();
  const home = new HomeStore({ dir, zone: () => "UTC", now: () => new Date(), deadlineAvailable: () => false });
  const changed = vi.fn();
  registerHomeCapabilities(registry, home, {} as Vault, [], changed);
  const run = vi.spyOn(home, "habitsAction");
  const dispatcher = new Dispatcher({
    registry,
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(join(dir, "idempotency.ndjson")),
  });
  const read = () =>
    dispatcher.call("desktop", { capability: "home.habits.get", requestId: crypto.randomUUID(), input: {} });
  expect(await read()).toMatchObject({ ok: true, data: { habits: [] } });
  const idempotencyKey = crypto.randomUUID();
  const add = () =>
    dispatcher.call("desktop", {
      capability: "home.habits.update",
      input: { action: "add", title: "散步" },
      idempotencyKey,
      requestId: crypto.randomUUID(),
    });
  const lost = async () => {
    const result = await add();
    expect(result.ok).toBe(true);
    throw Error("response lost");
  };
  await expect(lost()).rejects.toThrow("response lost");
  const stored = home.habits().habits;
  expect(stored).toMatchObject([{ title: "散步", id: expect.any(String) }]);
  expect(await add()).toMatchObject({ ok: true, data: { habits: stored } });
  expect(run).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledExactlyOnceWith("home-habits");
  expect(await read()).toMatchObject({ ok: true, data: { habits: stored } });
});

test.each(["none", "during", "before", "live"])("两个桌面客户端调用真实习惯能力 %s", async (when) => {
  const { host, token, tokens, events, call, connect, sockets } = await setup();
  const dir = mkdtempSync(join(tmpdir(), "huhu-habits-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const registry = new CapabilityRegistry();
  const home = new HomeStore({ dir, zone: () => "UTC", now: () => new Date(), deadlineAvailable: () => false });
  registerHomeCapabilities(registry, home, {} as Vault, [], (kind) =>
    events.publish("entity.changed", { kind, id: "home", op: "updated" }),
  );
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
      release = resolve;
    }),
    waiting = new Promise<void>((resolve) => {
      started = resolve;
    });
  call.mockImplementation(async (caller, { capability, input }) => {
    const def = registry.get(capability)!;
    const data = await def.handler(
      { caller, requestId: "r", signal: new AbortController().signal },
      def.input.parse(input),
    );
    if (capability === "home.habits.get") {
      started();
      if (when === "during") await gate;
    }
    return { ok: true, data };
  });
  const other = tokens.issue("desktop");
  const invoke = async (key: string, capability: string, input: object) => {
    const res = await fetch("http://" + host + "/api/v1/call", {
      method: "POST",
      headers: { authorization: "Bearer " + key, "content-type": "application/json", origin: RENDERER_ORIGIN },
      body: JSON.stringify({ capability, input, requestId: "habits" }),
    });
    const body = (await res.json()) as { ok: boolean; data: { habits: unknown[] } };
    expect(body.ok).toBe(true);
    return { seq: Number(res.headers.get("x-huhu-event-seq")), habits: body.data.habits };
  };
  const read = () => invoke(token, "home.habits.get", {});
  const write = () => invoke(other, "home.habits.update", { action: "add", title: "walk" });
  const first = read();
  await waiting;
  if (when === "during") await write();
  release();
  const before = await first;
  expect(before.habits).toEqual([]);
  if (when === "before") await write();
  const hello = await connect();
  expect(hello.seq - before.seq).toBe(when === "during" || when === "before" ? 1 : 0);
  if (when === "live") {
    const change = frame(sockets[0]!);
    await write();
    expect(await change).toMatchObject({
      type: "entity.changed",
      payload: { kind: "home-habits" },
      seq: hello.seq + 1,
    });
  }
  if (when !== "none") expect((await read()).habits).toMatchObject([{ title: "walk" }]);
  else expect(call).toHaveBeenCalledTimes(1);
});

test("Web 同一密钥的两个会话独立订阅，首连水印只计各自可见的变化", async () => {
  const events = new EventBus(() => "web");
  const sessions = new Map<string, WebSessionPrincipal>();
  const webSessions = {
    hasSessionCookie: () => true,
    authenticate: (cookie: string | undefined) => sessions.get(cookie ?? "") ?? null,
  };
  const dispatcher = { call: async () => ({ ok: true, data: {} }) } as unknown as Dispatcher;
  const read = createPublicCapabilityHttpHandler({ dispatcher, tokens: new TokenTable(), webSessions });
  const generation = "current";
  const server = createServer((req, res) => read(req, res, { origin, via: "direct", generation }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing address");
  const origin = "http://127.0.0.1:" + address.port;
  const streams = attachPublicWorkbenchStreams(server, {
    events,
    generation,
    webSessions,
    hostStatus: () => ({
      state: "running",
      bind: "127.0.0.1",
      requested: null,
      addresses: [{ url: origin, interfaceName: null }],
      port: address.port,
      generation,
    }),
    knowledgeAccess: {
      allowsEvent: (actor) => actor.caller === "web:a",
      guard: () => {
        throw new Error("unexpected path read");
      },
    },
  });
  const sockets: WebSocket[] = [];
  onTestFinished(async () => {
    for (const ws of sockets) ws.terminate();
    streams.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const snapshot = async (sessionId: string) => {
    sessions.set(sessionId, {
      sessionId,
      caller: `web:${sessionId}`,
      subject: "same-key",
      origin,
      generation,
      vaultId: "web",
      vaultInstance: "i",
      createdAt: 1,
      expiresAt: Date.now() + 60000,
      signal: new AbortController().signal,
    });
    const res = await fetch(origin + "/api/v1/call", {
      method: "POST",
      headers: { cookie: sessionId, "content-type": "application/json" },
      body: JSON.stringify({ requestId: "read", capability: "vault.info", input: {} }),
    });
    expect(res.status).toBe(200);
    await res.json();
    expect(res.headers.get("x-huhu-event-seq")).toBe("0");
    return res.headers.get("x-huhu-event-epoch");
  };
  const a = await snapshot("a"),
    b = await snapshot("b");
  expect(a).not.toBe(b);
  events.publish("entity.changed", { kind: "task", id: "event", op: "created" });
  for (const cookie of ["a", "b"]) {
    const ws = new WebSocket(origin.replace("http", "ws") + "/ws/events", { headers: { cookie, origin } });
    sockets.push(ws);
    const [message] = await once(ws, "message");
    expect(JSON.parse(String(message))).toEqual({
      type: "hello",
      epoch: cookie === "a" ? a : b,
      seq: cookie === "a" ? 1 : 0,
    });
  }
});

test("HTTP 首读与首次 hello 共用水印，无并发写入只读一次", async () => {
  const { read, connect, call } = await setup();
  const mark = await read();
  expect(mark.epoch).toBeTruthy();
  expect(await connect()).toEqual({ type: "hello", ...mark });
  expect(call).toHaveBeenCalledTimes(1);
});

test.each(["during", "after"])("HTTP %s 写入在首连前推进序号，可以从读前水印补回", async (when) => {
  const { read, connect, write, call } = await setup();
  if (when === "during")
    call.mockImplementationOnce(async () => {
      write();
      return { ok: true, data: "before" };
    });
  const mark = await read();
  if (when === "after") write();
  expect(await connect()).toEqual({ type: "hello", epoch: mark.epoch, seq: mark.seq + 1 });
  expect(await connect(undefined, "?lastSeq=" + mark.seq + "&epoch=" + mark.epoch)).toMatchObject({
    type: "entity.changed",
    seq: mark.seq + 1,
    payload: { id: "a" },
  });
});

test("HTTP 与订阅均按主体投影，撤权换代，旧游标只能 resync", async () => {
  const { read, connect, write, events, tokens } = await setup();
  tokens.addHash(TokenTable.hashHex("other"), "desktop", "other");
  const a = await read(),
    b = await read("other");
  expect(a.epoch).not.toBe(b.epoch);
  write();
  expect(await connect("other")).toEqual({ type: "hello", ...b });
  expect((await connect()).seq).toBe(a.seq + 1);
  events.publish("knowledge.policyChanged", {});
  const next = await read();
  expect(next.epoch).not.toBe(a.epoch);
  expect(await connect(undefined, "?lastSeq=0&epoch=" + a.epoch)).toEqual({ type: "resync", ...next });
  expect((await read(tokens.issue("cli"))).epoch).toBeNull();
});
