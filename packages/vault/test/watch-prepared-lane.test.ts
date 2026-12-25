import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { ReceiptLog, VaultWatcher, type FileChange, type WatcherOptions } from "../src/index.js";

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const waitUntil = async (predicate: () => boolean) => {
  const until = Date.now() + 10000;
  while (!predicate() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 10));
  expect(predicate()).toBe(true);
};
type PrepareOption = { prepareChanges?: (changes: FileChange[], current: () => boolean) => Promise<void> | undefined };

test("实际原生监听保留待处理批次顺序、后续文件和目录通知不得提前、close真实等待", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-lane-"));
  const release = deferred();
  const published: string[] = [];
  const fence: { current?: () => boolean; initial?: boolean } = {};
  const receive = (changes: FileChange[]) => published.push(...changes.map((change) => "file:" + change.path));
  const options: WatcherOptions & PrepareOption = {
    root: dir.path,
    receipts: new ReceiptLog(),
    batchMs: 10,
    onChanges: receive,
    onDirChanges: (paths) => {
      for (const relative of paths) published.push("dir:" + relative);
    },
    prepareChanges: (changes, current) => {
      if (!changes.some(({ path }) => path === "first.md")) return;
      fence.current = current;
      fence.initial = current();
      return release.promise.then(() => {
        receive(changes);
      });
    },
  };
  const watcher = new VaultWatcher(options);
  let closing: Promise<void> | undefined;
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    writeFileSync(path.join(dir.path, "first.md"), "first ordinary file\n");
    await waitUntil(() => !!fence.current);
    expect(fence.initial).toBe(true);
    expect(fence.current?.()).toBe(true);
    expect(published).toEqual([]);
    mkdirSync(path.join(dir.path, "later"));
    writeFileSync(path.join(dir.path, "later/second.md"), "second ordinary file\n");
    // Actual native receipt (not a manual DOM/adapter event) invalidates the
    // ongoing candidate. An explicit real poll also must not overtake it.
    await waitUntil(() => fence.current?.() === false);
    watcher.poll();
    expect(published).toEqual([]);
    let closed = false;
    closing = watcher.close({ flush: true }).then(() => {
      closed = true;
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(closed).toBe(false);
    expect(published).toEqual([]);
    release.resolve();
    await closing;
    expect(closed).toBe(true);
    expect(published.filter((value) => value.startsWith("file:"))).toEqual(["file:first.md", "file:later/second.md"]);
    expect(published[0]).toBe("file:first.md");
  } finally {
    release.resolve();
    await (closing ?? watcher.close({ flush: true }));
  }
}, 30000);

test("真实监听批次准备拒绝不会伪造文件通知或下一批确认，关闭回读原失败", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-lane-failure-"));
  const entered = deferred(),
    fail = deferred();
  const error = new Error("ordinary preparation failed");
  const published: string[] = [];
  const degraded: string[] = [];
  const options: WatcherOptions & PrepareOption = {
    root: dir.path,
    receipts: new ReceiptLog(),
    batchMs: 10,
    onChanges: (changes) => {
      published.push(...changes.map(({ path }) => path));
    },
    onDegraded: (message) => {
      degraded.push(message);
    },
    prepareChanges: (changes) => {
      if (!changes.some(({ path }) => path === "first.md")) return;
      entered.resolve();
      return fail.promise.then(() => {
        throw error;
      });
    },
  };
  const watcher = new VaultWatcher(options);
  let close: Promise<void> | undefined;
  try {
    await watcher.start();
    expect(watcher.mode).toBe("native");
    writeFileSync(path.join(dir.path, "first.md"), "ordinary first\n");
    let started = false;
    void entered.promise.then(() => {
      started = true;
    });
    await waitUntil(() => started);
    writeFileSync(path.join(dir.path, "later.md"), "ordinary later\n");
    fail.resolve();
    await waitUntil(() => degraded.length > 0);
    expect(watcher.mode).toBe("failed");
    expect(published).toEqual([]);
    watcher.poll();
    expect(published).toEqual([]);
    close = watcher.close({ flush: true });
    await expect(close).rejects.toBe(error);
  } finally {
    fail.resolve();
    await (close ?? watcher.close()).catch(() => undefined);
  }
}, 30000);
