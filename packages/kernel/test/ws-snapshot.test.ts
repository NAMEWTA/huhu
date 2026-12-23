import { once } from "node:events";
import { createServer } from "node:http";
import { expect, onTestFinished, test, vi } from "vitest";
import { WebSocket } from "ws";
import { EventBus } from "../src/context.js";
import { CapabilityRegistry } from "../src/capabilities/define.js";
import type { Dispatcher } from "../src/dispatcher.js";
import { startEngineServer } from "../src/server/http-app.js";
import { RENDERER_ORIGIN } from "../src/server/ingress.js";
import { TokenTable } from "../src/server/tokens.js";
import { attachPublicWorkbenchStreams, createPublicCapabilityHttpHandler } from "../src/server/public-workbench.js";
import type { WebSessionPrincipal } from "../src/server/web-sessions.js";

async function setup() {
  const events = new EventBus(() => "vault");
  const tokens = new TokenTable();
  const token = tokens.issue("desktop");
  const call = vi.fn(async () => ({ ok: true, data: "before" }));
  const server = await startEngineServer({
    tokens,
    events,
    registry: new CapabilityRegistry(),
    dispatcher: {
      call,
      filterKnowledgeEvent: (_caller: string, event: unknown, subject: string) => (subject === "other" ? null : event),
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
  return { read, connect, write, call, events, tokens };
}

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
