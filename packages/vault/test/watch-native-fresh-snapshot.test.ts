import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { expect, test, vi } from "vitest";
import { ReceiptLog, VaultFiles, VaultWatcher, versionOf, type FileChange } from "../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn(fs.readFileSync) };
});

const count = 256;
const waitUntil = async (done: () => boolean) => {
  const until = Date.now() + 10_000;
  while (!done() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 10));
  expect(done()).toBe(true);
};

async function witness(mode: "fresh" | "receipt" | "coalesced") {
  const mutate = mode === "receipt";
  const coalesced = mode === "coalesced";
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-fresh-native-snapshot-"));
  // Prepare complete files outside the watch, as in watch-fresh-byte-bound.
  // Creating and writing in the watched directory can produce two native events.
  const incoming = path.join(dir.path, "incoming");
  const watched = path.join(dir.path, "vault");
  mkdirSync(incoming);
  mkdirSync(watched);
  const root = realpathSync.native(watched);
  const names = Array.from({ length: count }, (_, i) => `external-${String(i).padStart(3, "0")}.md`);
  for (const name of names) writeFileSync(path.join(incoming, name), "ordinary externally created note\n");
  const absolute = new Set(names.map((name) => path.join(root, name)));
  const nativeOrder = new Set<string>();
  const nativeCounts = new Map<string, number>();
  let nativeEvents = 0;
  let onlyCreates = true;
  const originally = parcelWatcher.subscribe;
  const native = vi.spyOn(parcelWatcher, "subscribe").mockImplementation(async (directory, listener, options) =>
    originally(
      directory,
      (error, events) => {
        for (const row of events ?? []) {
          if (!absolute.has(row.path)) continue;
          const name = path.relative(root, row.path);
          nativeOrder.add(name);
          nativeCounts.set(name, (nativeCounts.get(name) ?? 0) + 1);
          nativeEvents++;
          if (row.type !== "create") onlyCreates = false;
        }
        listener(error, events);
      },
      options,
    ),
  );
  const receipts = new ReceiptLog();
  const seen: FileChange[] = [];
  const watcher = new VaultWatcher({
    root,
    receipts,
    batchMs: coalesced ? 1200 : 200,
    onChanges: (changes) => seen.push(...changes),
    prepareChanges: () => undefined,
  });
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  const read = vi.mocked(readFileSync);
  const reads = new Map<string, number>();
  let firstTurn: number | undefined;
  let nativeAtFirst: number | undefined;
  let eventsAtFirst = 0;
  let onlyCreatesAtFirst = false;
  let latestFirstBytes: string | undefined;
  let selfWrite: Promise<unknown> | undefined;
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    read.mockImplementation((...args) => {
      const contents = Reflect.apply(actual.readFileSync, actual, args) as ReturnType<typeof readFileSync>;
      const file = String(args[0]);
      if (absolute.has(file)) {
        reads.set(file, (reads.get(file) ?? 0) + 1);
        if (file === path.join(root, names[0]!)) latestFirstBytes = String(contents);
        if (nativeAtFirst === undefined) {
          nativeAtFirst = nativeOrder.size;
          eventsAtFirst = nativeEvents;
          onlyCreatesAtFirst = onlyCreates;
          setImmediate(() => {
            firstTurn = reads.size;
            if (mutate) {
              // A normal cancelled receipt and a real same-vault self-write
              // occur on the ordinary event loop during the private capture.
              const temporary = "ordinary-cancelled-receipt.md";
              const version = versionOf(Buffer.from("ordinary cancelled draft"));
              receipts.record(temporary, version);
              receipts.forget(temporary, version);
              const files = new VaultFiles(root, receipts);
              selfWrite = files.write("self-write.md", Buffer.from("ordinary self write"), { expectedVersion: null });
            }
          });
        }
      }
      return contents;
    });
    for (const name of names) renameSync(path.join(incoming, name), path.join(root, name));
    if (coalesced) {
      // Wait for the first real backend delivery, then perform an ordinary
      // edit. Its second event must be visible before the first hash.
      await waitUntil(() => nativeOrder.size === count);
      expect(nativeCounts.get(names[0]!)).toBe(1);
      writeFileSync(path.join(root, names[0]!), "ordinary edited note\n");
      await waitUntil(() => (nativeCounts.get(names[0]!) ?? 0) > 1);
    }
    await waitUntil(() => firstTurn !== undefined);
    // Prove these were a single real native pending cohort, rather than a
    // different small operating-system batch passing the old assertion.
    expect(nativeAtFirst).toBe(count);
    if (coalesced) {
      expect(eventsAtFirst).toBeGreaterThan(count);
      expect(firstTurn).toBe(count);
      expect(latestFirstBytes).toBe("ordinary edited note\n");
    } else {
      // Qualify the actual old/new yield assertion only on the exact fresh
      // one-event-per-path native cohort, not a different coalesced input.
      expect(eventsAtFirst).toBe(count);
      expect(onlyCreatesAtFirst).toBe(true);
      expect(firstTurn).toBeLessThan(count);
    }
    if (mutate) {
      await waitUntil(() => !!selfWrite);
      await selfWrite;
    }
    await waitUntil(() => seen.filter((change) => names.includes(change.path)).length >= count);
    await watcher.close({ flush: true });
    const published = seen.filter((change) => names.includes(change.path));
    expect(published.map((change) => change.path)).toEqual([...nativeOrder]);
    expect(published.every((change) => change.change === "created")).toBe(true);
    expect(new Set(published.map((change) => change.path)).size).toBe(count);
    expect(seen.some((change) => change.path === "self-write.md")).toBe(false);
    expect(reads.size).toBe(count);
    if (mutate) {
      // After a real receipt mutation the partly captured SHA observations
      // cannot be committed. The original pending path is read again.
      expect([...reads.values()].some((n) => n > 1)).toBe(true);
    } else {
      expect([...reads.values()].every((n) => n === 1)).toBe(true);
    }
  } finally {
    await selfWrite?.catch(() => undefined);
    await watcher.close({ flush: true });
    read.mockImplementation(actual.readFileSync);
    native.mockRestore();
  }
}

test("真实原生普通新建批的首轮全字节观察每个有界片让出且仍按实际事件顺序恰一次发布", () => witness("fresh"), 30_000);
test(
  "首轮私有快照让出期间真实普通自写与取消回执令部分观察失效，原批不漏且自写不回声",
  () => witness("receipt"),
  30_000,
);
test("真实原生重复事件合流保留第一轮原同步顺序与实际最新字节", () => witness("coalesced"), 30_000);

test.each(["追加", "追加后关闭", "追加兼同名更新"] as const)(
  "分片首轮读取中%s，实盘重新观察不丢失、不复用旧 SHA，只对独立追加继续分片",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-append-"));
    const root = realpathSync.native(dir.path);
    const names = Array.from({ length: count + 1 }, (_, i) => "burst-" + i + ".md");
    const files = names.map((name) => path.join(root, name));
    const first = files[0]!;
    const next = files[count]!;
    const seen: FileChange[] = [];
    const unsubscribe = vi.fn(async () => {});
    const native = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValueOnce({ unsubscribe });
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    const read = vi.mocked(readFileSync);
    const watcher = new VaultWatcher({
      root,
      receipts: new ReceiptLog(),
      batchMs: 20,
      onChanges: (changes) => seen.push(...changes),
      prepareChanges: () => undefined,
    });
    let reread = 0;
    let turn: number | undefined;
    let latest = "";
    let close: Promise<void> | undefined;
    try {
      await watcher.start();
      // Only the native delivery schedule is controlled. The files, SHA reads,
      // watcher timer, held creations and optional closing flush are real.
      const deliver = native.mock.calls[0]![1];
      for (const file of files.slice(0, count)) writeFileSync(file, "before");
      const observed = new Set(files);
      read.mockImplementation((...args) => {
        const bytes = Reflect.apply(actual.readFileSync, actual, args) as ReturnType<typeof readFileSync>;
        const file = String(args[0]);
        if (file === first) {
          latest = String(bytes);
          if (latest === "before") {
            setImmediate(() => {
              // The earlier row changed without an event of its own in the
              // append-only case. Resuming an old prefix would miss the edit.
              writeFileSync(first, "after");
              writeFileSync(next, "addition");
              deliver(
                null,
                mode === "追加兼同名更新"
                  ? [
                      { type: "create", path: next },
                      { type: "update", path: first },
                    ]
                  : [{ type: "create", path: next }],
              );
            });
          } else if (!reread) {
            setImmediate(() => {
              turn = reread;
              if (mode === "追加后关闭") close = watcher.close({ flush: true });
            });
          }
        }
        if (latest === "after" && observed.has(file)) reread++;
        return bytes;
      });
      deliver(
        null,
        files.slice(0, count).map((file) => ({ type: "create", path: file })),
      );
      await waitUntil(() => turn !== undefined);
      if (mode === "追加后关闭") await close;
      else await waitUntil(() => seen.length >= names.length);
      await watcher.close({ flush: true });
      expect(latest).toBe("after");
      expect(seen).toEqual(names.map((name) => ({ path: name, change: "created" })));
      expect(unsubscribe).toHaveBeenCalledOnce();
      expect(reread).toBe(mode === "追加后关闭" ? names.length + turn! : names.length);
      if (mode === "追加兼同名更新") expect(turn).toBe(names.length);
      else expect(turn).toBeLessThanOrEqual(64);
    } finally {
      read.mockImplementation(actual.readFileSync);
      native.mockRestore();
      await watcher.close({ flush: true });
    }
  },
  30_000,
);

test.each([
  "稳定",
  "回执新增后撤销",
  "先到路径再修改",
  "已到更新",
  "已到删除",
  "已到更新后再修改",
  "已到更新后改名",
  "内容不变改名",
  "轮询改名",
] as const)(
  "上一批创建等候改名时独立的新文件仍分片观察，%s只按原时序发布",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-held-"));
    const root = realpathSync.native(dir.path);
    const names = Array.from({ length: count }, (_, i) => "following-" + i + ".md");
    const files = names.map((name) => path.join(root, name));
    const pending = new Set(files);
    const held = "earlier.md";
    const polled = mode === "轮询改名";
    const renamed = polled || mode === "已到更新后改名" || mode === "内容不变改名";
    const overlaps = renamed || mode === "已到更新" || mode === "已到删除" || mode === "已到更新后再修改";
    const reread = renamed || mode === "回执新增后撤销" || mode === "先到路径再修改" || mode === "已到更新后再修改";
    const earlier = path.join(root, held);
    const receipts = new ReceiptLog();
    const seen: FileChange[][] = [];
    const watcher = new VaultWatcher({
      root,
      receipts,
      batchMs: 250,
      onChanges: (changes) => seen.push(changes),
      prepareChanges: () => undefined,
    });
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    const read = vi.mocked(readFileSync);
    const native = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValueOnce({ unsubscribe: async () => {} });
    const firstBytes: string[] = [];
    let turn: number | undefined;
    let reads = 0;
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    try {
      await watcher.start();
      const deliver = native.mock.calls[0]![1];
      writeFileSync(earlier, "held");
      deliver(null, [{ type: "create", path: earlier }]);
      vi.advanceTimersByTime(260);
      expect(seen).toEqual([]);
      for (const file of files) writeFileSync(file, "before");
      read.mockImplementation((...args) => {
        const bytes = Reflect.apply(actual.readFileSync, actual, args) as ReturnType<typeof readFileSync>;
        const file = String(args[0]);
        if (file === files[0]) firstBytes.push(String(bytes));
        if (pending.has(file) && ++reads === 1) {
          setImmediate(() => {
            turn = reads;
            if (mode === "回执新增后撤销") {
              const version = versionOf(Buffer.from("cancelled"));
              receipts.record("cancelled.md", version);
              receipts.forget("cancelled.md", version);
              writeFileSync(files[0]!, "after");
            } else if (renamed) {
              writeFileSync(files[0]!, "after");
              const moved = path.join(root, "moved.md");
              renameSync(earlier, moved);
              if (polled) watcher.poll();
              else
                deliver(null, [
                  { type: "delete", path: earlier },
                  { type: "create", path: moved },
                ]);
            } else if (mode === "先到路径再修改" || mode === "已到更新后再修改") {
              writeFileSync(files[0]!, "after");
              writeFileSync(earlier, "held now edited");
              deliver(null, [{ type: "update", path: earlier }]);
            }
          });
        }
        return bytes;
      });
      if (overlaps) {
        if (mode === "已到删除") unlinkSync(earlier);
        else if (mode !== "内容不变改名") writeFileSync(earlier, "change before hold release");
        deliver(null, [{ type: mode === "已到删除" ? "delete" : "update", path: earlier }]);
      }
      deliver(
        null,
        files.map((file) => ({ type: "create", path: file })),
      );
      // The earlier hold timer is first. It must not release the later creations.
      vi.advanceTimersByTime(240);
      await watcher.waitForPrepared();
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(turn).toBeGreaterThan(0);
      expect(turn).toBeLessThanOrEqual(64);
      expect(firstBytes).toEqual(reread ? ["before", "after"] : ["before"]);
      expect(reads).toBe(reread ? count + turn! : count);
      const expected: FileChange[][] = [[{ path: held, change: mode === "已到删除" ? "deleted" : "created" }]];
      if (renamed) {
        expected[0] = [{ path: "moved.md", from: held, change: "renamed" }];
        if (mode !== "内容不变改名") expected[0].push({ path: "moved.md", change: "modified" });
        if (polled) expected[0].unshift(...names.map((path) => ({ path, change: "created" as const })));
      } else if (overlaps && mode !== "已到删除") expected[0]!.push({ path: held, change: "modified" });
      expect(seen).toEqual(expected);
      vi.advanceTimersByTime(249);
      if (mode === "先到路径再修改") expected.push([{ path: held, change: "modified" }]);
      expect(seen).toEqual(expected);
      vi.advanceTimersByTime(1);
      await watcher.waitForPrepared();
      if (!polled) expected.push(names.map((name) => ({ path: name, change: "created" })));
      expect(seen).toEqual(expected);
      await watcher.close({ flush: true });
      expect(seen).toEqual(expected);
    } finally {
      read.mockImplementation(actual.readFileSync);
      native.mockRestore();
      vi.useRealTimers();
      await watcher.close({ flush: true });
    }
  },
  30_000,
);
