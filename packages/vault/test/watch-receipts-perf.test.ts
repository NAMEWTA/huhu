import { createHash } from "node:crypto";
import { mkdtempSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import type { FileChange } from "../src/watch/watcher.js";

// Each opt-in invocation is ONE side of an independent pair. Run the same file
// against the actual checkouts, e.g.
// HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AB-01-1 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts
const enabled = process.env.HUHU_WATCH_RECEIPTS_PERF === "1";
let probe: typeof import("./watch-receipts-fixture.js") | undefined;
let vault: typeof import("../src/index.js");
beforeAll(async () => {
  // Install read counters before loading the real modules, only for explicit measurements.
  if (enabled) probe = await import("./watch-receipts-fixture.js");
  vault = await import("../src/index.js");
});
afterAll(() => probe?.finish());

const name = "附件.bin";
const created: FileChange = { path: name, change: "created" };
const modified: FileChange = { path: name, change: "modified" };
const deleted: FileChange = { path: name, change: "deleted" };
const digest = (body: Buffer) => createHash("sha256").update(body).digest("hex");

async function open(root: string, native: boolean) {
  let age = 0;
  const receipts = new vault.ReceiptLog(() => age);
  const files = new vault.VaultFiles(root, receipts);
  const reader = new vault.VaultFiles(root);
  const index = new vault.VaultIndex(root);
  await index.build();
  const batches: FileChange[][] = [];
  const watcher = new vault.VaultWatcher({
    root,
    receipts,
    forcePolling: !native,
    onChanges(changes) {
      batches.push(changes);
      if (probe) probe.deliver(changes, () => index.applyChanges(changes));
      else index.applyChanges(changes);
    },
  });
  await watcher.start();
  function poll() {
    if (probe) probe.poll(() => watcher.poll());
    else watcher.poll();
  }
  function readBack(body: Buffer, relative = name) {
    const actual = probe ? probe.read(() => reader.read(relative, "sha256")) : reader.read(relative, "sha256");
    const expected = digest(body);
    expect(actual?.sha256).toBe(expected);
    expect(actual?.version).toBe(expected.slice(0, 16));
    expect(actual?.bytes.equals(body)).toBe(true);
  }
  function external(body: Buffer, relative = name) {
    writeFileSync(path.join(root, relative), body);
  }
  function setAge(ms: number) {
    age = ms;
  }
  return { files, receipts, index, watcher, batches, poll, readBack, external, setAge };
}

type Session = Awaited<ReturnType<typeof open>>;
async function scenario(id: string, run: (session: Session) => Promise<FileChange[][]>, native = false) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-watch-receipts-")));
  let session: Session | undefined;
  try {
    probe?.begin(id);
    session = await open(root, native);
    expect(session.watcher.mode).toBe(native ? "native" : "polling");
    const expected = await run(session);
    expect(session.batches).toEqual(expected);
    // A second reconciliation and close must not produce a duplicate.
    session.watcher.poll();
    await session.watcher.close({ flush: true });
    expect(session.batches).toEqual(expected);
    probe?.complete();
  } catch (error) {
    probe?.fail(error);
    throw error;
  } finally {
    try {
      await session?.watcher.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
}

const states = ["empty", "live", "expired", "mismatch"] as const;
type State = (typeof states)[number];

async function attachment(state: State, bytes: number, round: string) {
  const body = Buffer.alloc(bytes, 0x5a);
  const hash = digest(body);
  await scenario(`${round}/${bytes}/${state}`, async ({ files, external, setAge, poll, batches, readBack, index }) => {
    // Fix the receipt clock, not the monotonic wall clock. A different final
    // byte forces a full-content comparison even at identical size and path.
    if (state !== "empty") {
      const mine = Buffer.from(body);
      if (state === "mismatch") mine[bytes - 1] = 0x41;
      const written = await files.write(name, mine, { expectedVersion: null });
      expect(written.version).toBe(digest(mine).slice(0, 16));
      setAge(state === "expired" ? 10_000 : 9_999);
    }
    probe?.input(state, bytes, hash);
    if (state === "empty" || state === "mismatch") external(body);
    poll();
    readBack(body);
    const expected = state === "live" ? [] : [[created]];
    expect(batches).toEqual(expected);
    if (state !== "live") expect(index.entry(name)).toMatchObject({ path: name, type: "file", size: bytes });
    // The same version after one suppression must reach the consumer. Give
    // polling an unambiguous mtime without sleeping or relying on timestamp precision.
    if (state === "live") {
      external(body);
      utimesSync(files.abs(name), 1_700_000_000, 1_700_000_000);
      poll();
      readBack(body);
      return [[modified]];
    }
    return expected;
  });
}

test.each(states)("回执 %s 的精确版本、10 秒边界与一次消费", (state) => attachment(state, 257, "control"));

test("同路径同版本的两张回执各消费一次，第三次必须送达", async () => {
  await scenario("identical", async ({ files, external, poll, batches, readBack }) => {
    const data = Buffer.from("identical");
    await files.write(name, data);
    await files.write(name, data);
    poll();
    expect(batches).toEqual([]);
    for (const time of [1_700_000_000, 1_700_000_010]) {
      external(data);
      utimesSync(files.abs(name), time, time);
      poll();
      if (time === 1_700_000_000) expect(batches).toEqual([]);
    }
    readBack(data);
    return [[modified]];
  });
});

test("同路径多次自写，覆盖不吞外写，错版保留各自一次匹配", async () => {
  await scenario("overwrites", async ({ files, external, poll, batches, readBack }) => {
    const first = Buffer.from("a");
    const second = Buffer.from("bb");
    const outside = Buffer.from("ccc");
    await files.write(name, first);
    await files.write(name, second);
    external(outside);
    poll();
    expect(batches).toEqual([[created]]);
    readBack(outside);
    for (const pending of [second, first]) {
      external(pending);
      poll();
      expect(batches).toEqual([[created]]);
      readBack(pending);
    }
    external(second);
    poll();
    expect(batches).toEqual([[created], [modified]]);
    await files.write(name, first);
    poll();
    expect(batches).toEqual([[created], [modified]]);
    external(outside);
    poll();
    expect(batches).toEqual([[created], [modified], [modified]]);
    readBack(outside);
    await files.write(name, second);
    poll();
    readBack(second);
    return [[created], [modified], [modified]];
  });
});

test("删除清除未决回执，同内容还原和分批删除重建均不丢事件", async () => {
  await scenario("removal", async ({ files, receipts, external, poll, batches, readBack, index }) => {
    const data = Buffer.from("restored");
    await files.write(name, data);
    poll();
    await files.write(name, data);
    rmSync(files.abs(name));
    receipts.recordRemoval(name);
    external(data);
    poll();
    expect(batches).toEqual([[created]]);
    readBack(data);
    rmSync(files.abs(name));
    poll();
    expect(batches).toEqual([[created], [deleted]]);
    expect(index.entry(name)).toBeUndefined();
    external(data);
    poll();
    readBack(data);
    expect(index.entry(name)?.size).toBe(data.length);
    return [[created], [deleted], [created]];
  });
});

test("原子写暂存路径只在登记期间忽略，另一条路径的同版本回执不能误吞", async () => {
  await scenario("temporary", async ({ receipts, external, poll, batches, readBack }) => {
    const data = Buffer.from("staging");
    receipts.record("other.bin", digest(data).slice(0, 16));
    const release = receipts.trackTemporaryFile(name);
    external(data);
    poll();
    expect(batches).toEqual([]);
    release();
    poll();
    readBack(data);
    return [[created]];
  });
});

test("跨批改名先收到新名创建，下一批收到旧名删除，只发一次改名", async () => {
  const backend = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValue({ unsubscribe: async () => {} });
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  try {
    await scenario(
      "split-rename",
      async ({ files, external, batches, poll, readBack, index }) => {
        const data = Buffer.from("rename");
        const next = "移动后.bin";
        const send = backend.mock.calls[0]![1];
        external(data);
        poll();
        expect(batches).toEqual([[created]]);
        renameSync(files.abs(name), files.abs(next));
        function advance(virtualMs: number) {
          if (probe) probe.poll(() => vi.advanceTimersByTime(250), virtualMs);
          else vi.advanceTimersByTime(250);
        }
        send(null, [{ type: "create", path: files.abs(next) }]);
        advance(250);
        expect(batches).toEqual([[created]]);
        send(null, [{ type: "delete", path: files.abs(name) }]);
        advance(500);
        const expected: FileChange[][] = [[created], [{ path: next, from: name, change: "renamed" }]];
        expect(batches).toEqual(expected);
        expect(index.entry(name)).toBeUndefined();
        expect(index.entry(next)?.size).toBe(data.length);
        readBack(data, next);
        vi.advanceTimersByTime(250);
        return expected;
      },
      true,
    );
  } finally {
    vi.useRealTimers();
    backend.mockRestore();
  }
});

if (enabled) {
  test("P03 真实轮询入口的分阶段逻辑读取及版本回读", async () => {
    const { plan } = probe!;
    for (const mib of plan.sizesMiB) {
      const bytes = mib * 1024 ** 2;
      await attachment(plan.warmup, bytes, "warmup");
      for (const state of plan.states) await attachment(state, bytes, "sample");
    }
  }, 120_000);
}
