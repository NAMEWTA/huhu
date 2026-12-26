import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { KnowledgeCatalog } from "@huhu/plugin-notes/engine";
import { expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { boot, type RunningEngine } from "../src/boot.js";

const predecessor = "OrdinaryBurst/";
const member = (relative: string | undefined) => relative?.startsWith(predecessor) === true;
function writeBatch(root: string, count: number) {
  for (let i = 0; i < count; i++)
    writeFileSync(
      path.join(root, predecessor, `note-${i}.md`),
      `# Ordinary fixture ${i}
actual contents
`,
      {
        flag: "wx",
      },
    );
}
type Wire = { type: string; seq: number; epoch?: string; payload?: { path?: string; change?: string } };
const fileFrames = (frames: Wire[]) =>
  frames.filter((frame) => frame.type === "vault.fileChanged" && member(frame.payload?.path));
async function openEvents(engine: RunningEngine, sockets: WebSocket[], query = "") {
  return new Promise<{ ws: WebSocket; frames: Wire[] }>((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${engine.port}/ws/events${query}`, [`bearer.${engine.rendererToken}`]);
    sockets.push(ws);
    const frames: Wire[] = [];
    ws.on("message", (raw) => frames.push(JSON.parse(String(raw)) as Wire));
    ws.on("open", () => resolve({ ws, frames }));
    ws.on("error", reject);
    ws.on("unexpected-response", (_, response) => {
      response.resume();
      reject(new Error(`status ${response.statusCode}`));
    });
  });
}
async function snapshot(engine: RunningEngine) {
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: "Bearer " + engine.rendererToken, "content-type": "application/json" },
    body: JSON.stringify({ capability: "vault.indexEntries", input: {}, requestId: randomUUID() }),
  });
  const body = (await response.json()) as { ok: boolean; data: { path: string }[] };
  expect(response.ok && body.ok).toBe(true);
  return {
    paths: body.data.map((row) => row.path).filter(member),
    epoch: response.headers.get("x-huhu-event-epoch"),
    seq: Number(response.headers.get("x-huhu-event-seq")),
  };
}

test("原生准备批次后通知真实让出事件循环，完整投影、WS风格水位接续与Notes同批折叠保持", async () => {
  using root = mkdtempDisposableSync(path.join(tmpdir(), "huhu-prepared-fanout-"));
  mkdirSync(path.join(root.path, predecessor));
  const engine = await boot({ vaultPath: root.path, create: true, taskDispatchExecutor: null });
  const sockets: WebSocket[] = [];
  const reconcile = vi.spyOn(KnowledgeCatalog.prototype, "reconcile");
  const prepare = vi.spyOn(engine.index, "prepareWatchChanges");
  const count = 384;
  const seen: string[] = [];
  let countAtFirst = -1;
  let firstTurnCount = -1;
  let receiveSnapshot!: (value: Awaited<ReturnType<typeof snapshot>>) => void;
  let rejectSnapshot!: (reason: unknown) => void;
  const middle = new Promise<Awaited<ReturnType<typeof snapshot>>>((resolve, reject) => {
    receiveSnapshot = resolve;
    rejectSnapshot = reject;
  });
  // Avoid an unhandled rejection if a prior genuine watchdog assertion ends the fixture.
  void middle.catch(() => undefined);
  const off = engine.events.subscribe((event) => {
    if (event.type !== "vault.fileChanged" || !("path" in event.payload) || !("change" in event.payload)) return;
    const relative = event.payload.path;
    if (typeof relative !== "string" || !member(relative) || event.payload.change !== "created") return;
    seen.push(relative);
    if (seen.length === 1) {
      countAtFirst = engine.index.counts().notes;
      setImmediate(() => {
        firstTurnCount = seen.length;
        void snapshot(engine).then(receiveSnapshot, rejectSnapshot);
      });
    }
  });
  try {
    await engine.index.build();
    const start = engine.index.counts().notes;
    const initial = await openEvents(engine, sockets);
    await expect.poll(() => initial.frames[0]?.type).toBe("hello");
    writeBatch(root.path, count);
    await expect.poll(() => seen.length, { timeout: 20_000, interval: 20 }).toBe(count);
    const observedBatch = prepare.mock.calls
      .map(([changes], i) => ({ changes, result: prepare.mock.results[i] }))
      .filter(({ changes }) => changes.some(({ path }) => member(path)));
    expect(observedBatch).toHaveLength(1);
    const actual = observedBatch[0]!;
    expect(actual.changes).toHaveLength(count);
    expect(actual.result?.value).toBeInstanceOf(Promise);
    expect(seen).toEqual(actual.changes.map(({ path }) => path));
    expect(new Set(seen).size).toBe(count);
    expect(countAtFirst).toBe(start + count);
    await expect.poll(() => fileFrames(initial.frames).length, { timeout: 10_000 }).toBe(count);
    const frames = fileFrames(initial.frames);
    expect(frames.map(({ payload }) => payload?.path)).toEqual(seen);
    const read = await middle;
    expect(new Set(read.paths)).toEqual(new Set(seen));
    expect(read.epoch).toBe(initial.frames[0]?.epoch);
    expect(firstTurnCount).toBeGreaterThan(0);
    expect(firstTurnCount).toBeLessThan(count);
    expect(read.seq).toBeGreaterThanOrEqual(frames[0]!.seq);
    expect(read.seq).toBeLessThan(frames.at(-1)!.seq);
    const replay = await openEvents(engine, sockets, `?lastSeq=${read.seq}&epoch=${encodeURIComponent(read.epoch!)}`);
    const expected = frames.filter((frame) => frame.seq > read.seq);
    await expect.poll(() => fileFrames(replay.frames), { timeout: 10_000 }).toEqual(expected);
    const groups = () =>
      reconcile.mock.calls.flatMap(([paths, scope]) => {
        if (scope === "documents") return [];
        const collected = paths?.filter(member) ?? [];
        return collected.length ? [collected] : [];
      });
    await expect.poll(() => groups().flat().length, { timeout: 15_000 }).toBe(count);
    expect(groups()).toEqual([seen]);
    for (const i of [0, count - 1]) {
      const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
        method: "POST",
        headers: { authorization: "Bearer " + engine.rendererToken, "content-type": "application/json" },
        body: JSON.stringify({
          capability: "notes.read",
          input: { path: `${predecessor}note-${i}.md` },
          requestId: randomUUID(),
        }),
      });
      expect(await response.json()).toMatchObject({
        ok: true,
        data: { path: `${predecessor}note-${i}.md`, text: `# Ordinary fixture ${i}\nactual contents\n` },
      });
    }
  } finally {
    off();
    reconcile.mockRestore();
    prepare.mockRestore();
    for (const ws of sockets) ws.terminate();
    await engine.shutdown();
  }
}, 45_000);

test("准备批次通知进行中真实关闭仍待本次已承诺的普通创建顺序排空", async () => {
  using root = mkdtempDisposableSync(path.join(tmpdir(), "huhu-prepared-fanout-close-"));
  mkdirSync(path.join(root.path, predecessor));
  const engine = await boot({ vaultPath: root.path, create: true, taskDispatchExecutor: null });
  const prepare = vi.spyOn(engine.index, "prepareWatchChanges");
  const seen: string[] = [];
  const count = 96;
  let closeAt = -1;
  let closed: Promise<void> | undefined;
  const off = engine.events.subscribe((event) => {
    if (event.type !== "vault.fileChanged" || !("path" in event.payload) || !("change" in event.payload)) return;
    const relative = event.payload.path;
    if (typeof relative !== "string" || !member(relative) || event.payload.change !== "created") return;
    seen.push(relative);
    if (seen.length === 1)
      setImmediate(() => {
        closeAt = seen.length;
        closed = engine.shutdown();
      });
  });
  try {
    await engine.index.build();
    writeBatch(root.path, count);
    await expect.poll(() => closeAt, { timeout: 20_000 }).not.toBe(-1);
    expect(closed).toBeDefined();
    await closed;
    const batches = prepare.mock.calls
      .map(([changes], i) => ({ changes, result: prepare.mock.results[i] }))
      .filter(({ changes }) => changes.some(({ path }) => member(path)));
    expect(batches).toHaveLength(1);
    expect(batches[0]!.changes).toHaveLength(count);
    expect(batches[0]!.result?.value).toBeInstanceOf(Promise);
    expect(seen).toEqual(batches[0]!.changes.map(({ path }) => path));
    expect(new Set(seen).size).toBe(count);
    expect(closeAt).toBeGreaterThan(0);
    expect(closeAt).toBeLessThan(count);
  } finally {
    off();
    prepare.mockRestore();
    await (closed ?? engine.shutdown());
  }
}, 35_000);
