import { getEventListeners, once } from "node:events";
import { createServer } from "node:http";
import { describe, expect, onTestFinished, test, vi } from "vitest";
import { WebSocket } from "ws";
import { EventBus } from "../src/context.js";
import { EVENT_SOCKET_BYTES } from "../src/server/ws-events.js";
import { attachWorkbenchStreams, type WorkbenchStreamPrincipal } from "../src/server/ws-workbench.js";

type Head = { type: "hello" | "resync"; epoch: string; seq: number };

async function fixture() {
  const server = createServer();
  const events = new EventBus(() => "p06");
  const principals = new Map<string, WorkbenchStreamPrincipal>();
  function credential(name: string, desktop = false) {
    const controller = new AbortController();
    principals.set(name, {
      caller: desktop ? "desktop" : `web:${name}`,
      subject: desktop ? "desktop" : name,
      signal: controller.signal,
    });
    return controller;
  }

  const denied = new Set<string>();
  const projections: { id: string; subject: string; allowed: boolean }[] = [];
  const terminal = vi.fn(() => true);
  const streams = attachWorkbenchStreams(server, {
    events,
    authorize: (req) => principals.get(String(req.headers["x-fixture"])) ?? { status: 401 },
    authorizeTerminal: (id) => id === "p06",
    terminal,
    filterEvent(_caller, event, { subject }) {
      const path = event.type === "vault.fileChanged" ? (event.payload as { path: string }).path : "";
      const allowed = !denied.has(subject) && !denied.has(path);
      projections.push({ id: event.id, subject, allowed });
      if (!allowed) return null;
      // Distinguish the two authorized payloads even when both groups see the same file.
      if (subject === "b" && event.type === "vault.fileChanged")
        return { ...event, payload: { path, change: "modified" } };
      return event;
    },
  });
  const clients: WebSocket[] = [];
  const send = vi.spyOn(WebSocket.prototype, "send");
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    streams.close();
  }
  onTestFinished(async () => {
    close();
    send.mockRestore();
    for (const socket of clients) if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing TCP address");
  const { port } = address;

  async function open(name: string, cursor?: Head | "terminal") {
    const route =
      cursor === "terminal" ? "terminal/p06" : cursor ? `events?lastSeq=${cursor.seq}&epoch=${cursor.epoch}` : "events";
    const started = performance.now();
    const before = projections.length;
    const sends = send.mock.calls.length;
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws/${route}`, { headers: { "x-fixture": name } });
    clients.push(socket);
    const frames: unknown[] = [];
    socket.on("message", (bytes) => frames.push(JSON.parse(bytes.toString())));
    await once(socket, "open");
    if (cursor === "terminal") await expect.poll(() => terminal.mock.calls.length).toBe(1);
    else await expect.poll(() => frames.length).toBeGreaterThan(0);
    console.info(
      "P06 open",
      JSON.stringify({
        name,
        resumeFrom: typeof cursor === "object" ? cursor.seq : null,
        ...counts(),
        projections: projections.slice(before),
        sent: send.mock.calls.length - sends,
        observedMs: performance.now() - started,
      }),
    );
    return { socket, frames };
  }

  function counts() {
    const connections = streams.activeConnections();
    const terminals = clients.filter(
      (ws) => ws.url.endsWith("/terminal/p06") && ws.readyState === WebSocket.OPEN,
    ).length;
    return { connections, terminals, eventConnections: connections - terminals };
  }
  function publish(path: string) {
    const start = projections.length;
    const before = send.mock.calls.length;
    const started = performance.now();
    const event = events.publish("vault.fileChanged", { path, change: "modified", writeId: "writer-a" });
    const elapsedMs = performance.now() - started;
    const calls = projections.slice(start);
    const sent = send.mock.calls.length - before;
    const memory = process.memoryUsage();
    const sockets = counts();
    console.info(
      "P06",
      JSON.stringify({ id: event.id, ...sockets, calls, sent, elapsedMs, heapUsed: memory.heapUsed, rss: memory.rss }),
    );
    return { event, calls, sent };
  }
  function listeners() {
    return [...principals.values()].map(({ signal }) => getEventListeners(signal, "abort").length);
  }
  return { credential, open, counts, close, listeners, publish, projections, denied, events };
}

function wire(event: ReturnType<Awaited<ReturnType<typeof fixture>>["publish"]>["event"], epoch: string, seq: number) {
  return { ...event, seq, id: epoch + "-" + seq };
}

function head(frames: unknown[], type: Head["type"], seq: number) {
  const frame = frames.at(-1);
  expect(frame).toEqual({ type, seq, epoch: expect.any(String) });
  return frame as Head;
}

describe.skipIf(process.env["HUHU_P06"] !== "1")("P06 workbench event delivery", () => {
  test("projects once per group, excludes terminals and retains only authorized offline replay", async () => {
    const f = await fixture();
    const a = f.credential("a");
    const b = f.credential("b");
    f.credential("terminal");
    const terminal = await f.open("terminal", "terminal");
    const first = await f.open("a");
    const sibling = await f.open("a");
    const hello = head(first.frames, "hello", 0);
    expect(sibling.frames).toEqual([hello]);
    expect(f.counts()).toEqual({ connections: 3, eventConnections: 2, terminals: 1 });
    const one = f.publish("one.md");
    expect(one.calls).toEqual([{ id: one.event.id, subject: "a", allowed: true }]);
    expect(one.sent).toBe(2);

    const other = await f.open("b");
    const otherHello = head(other.frames, "hello", 0);
    expect(otherHello.epoch).not.toBe(hello.epoch);
    expect(f.counts()).toEqual({ connections: 4, eventConnections: 3, terminals: 1 });
    f.denied.add("b");
    for (let i = 0; i < 19; i++) {
      const path = `hidden-${i}.md`;
      f.denied.add(path);
      const filtered = f.publish(path);
      expect(filtered.calls).toEqual(["a", "b"].map((subject) => ({ id: filtered.event.id, subject, allowed: false })));
      expect(filtered.sent).toBe(0);
    }
    const two = f.publish("two.md");
    expect(two.calls).toEqual(["a", "b"].map((subject) => ({ id: two.event.id, subject, allowed: subject === "a" })));
    expect(two.sent).toBe(2);
    f.denied.delete("b");
    const shared = f.publish("shared.md");
    expect(shared.calls).toEqual(["a", "b"].map((subject) => ({ id: shared.event.id, subject, allowed: true })));
    expect(shared.sent).toBe(3);
    const expected = [
      hello,
      wire(one.event, hello.epoch, 1),
      wire(two.event, hello.epoch, 2),
      wire(shared.event, hello.epoch, 3),
    ];
    const clients = [first, sibling, other, terminal];
    const closed = clients.map(({ socket }) => once(socket, "close"));
    for (const client of clients) client.socket.close();
    await Promise.all(closed);
    await expect.poll(f.counts).toEqual({ connections: 0, eventConnections: 0, terminals: 0 });
    expect(first.frames).toEqual(expected);
    expect(sibling.frames).toEqual(expected);
    expect(other.frames).toEqual([
      otherHello,
      { ...wire(shared.event, otherHello.epoch, 1), payload: { path: "shared.md", change: "modified" } },
    ]);
    expect(terminal.frames).toEqual([]);
    expect(f.listeners()).toEqual([1, 1, 0]);

    const offline = f.publish("offline.md");
    expect(offline.calls).toHaveLength(2);
    expect(offline.sent).toBe(0);
    b.abort();
    const last = f.publish("last.md");
    expect(last.calls).toEqual([{ id: last.event.id, subject: "a", allowed: true }]);
    expect(last.sent).toBe(0);
    const cursor = { ...hello, seq: 3 };
    const start = f.projections.length;
    const resumed = await f.open("a", cursor);
    await expect
      .poll(() => resumed.frames)
      .toEqual([wire(offline.event, hello.epoch, 4), wire(last.event, hello.epoch, 5)]);
    expect(f.projections.slice(start)).toEqual(
      [offline, last].map(({ event }) => ({ id: event.id, subject: "a", allowed: true })),
    );

    // Revoking only the second event must also withhold the otherwise valid prefix.
    f.denied.add("last.md");
    const rejected = await f.open("a", cursor);
    expect(rejected.frames).toEqual([{ ...cursor, type: "resync", seq: 5 }]);
    const tail = f.publish("tail.md");
    await expect
      .poll(() => rejected.frames)
      .toEqual([{ ...cursor, type: "resync", seq: 5 }, wire(tail.event, hello.epoch, 6)]);
    a.abort();
    await expect.poll(() => f.counts().connections).toBe(0);
    expect(f.publish("revoked.md")).toMatchObject({ calls: [], sent: 0 });
    expect(f.listeners()).toEqual([0, 0, 0]);
  });

  test("shares desktop history across credentials and rotates epochs on policy and Notes changes", async () => {
    const f = await fixture();
    f.credential("left", true);
    const right = f.credential("right", true);
    f.credential("web");
    const left = await f.open("left");
    const original = head(left.frames, "hello", 0);
    const first = f.publish("first.md");
    const second = await f.open("right", original);
    expect(second.frames).toEqual([wire(first.event, original.epoch, 1)]);
    right.abort();
    await expect.poll(() => f.counts().connections).toBe(1);
    const next = f.publish("next.md");
    expect(next.calls).toHaveLength(1);
    await expect.poll(() => left.frames.at(-1)).toEqual(wire(next.event, original.epoch, 2));
    const web = await f.open("web");
    let desktopEpoch = original.epoch;
    let webEpoch = head(web.frames, "hello", 0).epoch;
    f.denied.add("web");
    for (const state of ["policy", "disabled", "active"] as const) {
      const expectedLengths = [left.frames.length + 1, web.frames.length + 1];
      if (state === "policy") f.events.publish("knowledge.policyChanged", {});
      else f.events.publish("plugin.stateChanged", { id: "notes", state });
      await expect.poll(() => [left.frames.length, web.frames.length]).toEqual(expectedLengths);
      const desktopReset = head(left.frames, "resync", 0);
      const webReset = head(web.frames, "resync", 0);
      expect(desktopReset.epoch).not.toBe(desktopEpoch);
      expect(webReset.epoch).not.toBe(webEpoch);
      expect(webReset.epoch).not.toBe(desktopReset.epoch);
      desktopEpoch = desktopReset.epoch;
      webEpoch = webReset.epoch;
    }
    const stale = await f.open("left", original);
    expect(stale.frames).toEqual([{ type: "resync", seq: 0, epoch: desktopEpoch }]);
    const fresh = f.publish("fresh.md");
    expect(fresh.sent).toBe(2);
    await expect.poll(() => stale.frames.at(-1)).toEqual(wire(fresh.event, desktopEpoch, 1));
    f.close();
    await expect.poll(() => f.counts().connections).toBe(0);
    expect(f.listeners()).toEqual([0, 0, 0]);
    expect(f.publish("closed.md")).toMatchObject({ calls: [], sent: 0 });
  });

  test("resyncs without a partial replay when authorized frames together exceed the socket budget", async () => {
    const f = await fixture();
    f.credential("a");
    const client = await f.open("a");
    const hello = head(client.frames, "hello", 0);
    client.socket.close();
    await expect.poll(() => f.counts().connections).toBe(0);
    const body = "a".repeat(EVENT_SOCKET_BYTES / 2);
    f.publish(body + "1");
    f.publish(body + "2");
    const start = f.projections.length;
    const resumed = await f.open("a", hello);
    expect(f.projections.slice(start)).toHaveLength(2);
    const live = f.publish("live.md");
    await expect
      .poll(() => resumed.frames)
      .toEqual([{ type: "resync", seq: 2, epoch: hello.epoch }, wire(live.event, hello.epoch, 3)]);
  });
});
