import {
  utimesSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import parcelWatcher from "@parcel/watcher";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ReceiptLog, SystemDeletion, VaultFiles, VaultWatcher, VaultIndex, type FileChange } from "../src/index.js";

const coarse = vi.hoisted(() => new Set<string>());
const coarseHandles = vi.hoisted(() => new Set<string>());

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  const times = { mtimeNs: 10n, ctimeNs: 10n, mtimeMs: 0n };
  return {
    ...fs,
    fstatSync: (...args: Parameters<typeof fs.fstatSync>) => {
      const st = fs.fstatSync(...args);
      if ("mtimeNs" in st && coarseHandles.has(st.dev + ":" + st.ino)) Object.assign(st, times);
      return st;
    },
    readFileSync: vi.fn(fs.readFileSync),
    lstatSync: (...args: Parameters<typeof fs.lstatSync>) => {
      const st = fs.lstatSync(...args);
      if (st && coarse.has(String(args[0])) && "mtimeNs" in st) Object.assign(st, times);
      return st;
    },
  };
});

const dirs: string[] = [];
const watchers: VaultWatcher[] = [];
afterEach(async () => {
  for (const w of watchers.splice(0)) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
async function setup(opts: { forcePolling?: boolean } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
  dirs.push(root);
  const receipts = new ReceiptLog();
  const seen: FileChange[] = [];
  const degraded: string[] = [];
  const w = new VaultWatcher({
    root,
    receipts,
    batchMs: 50,
    pollMs: 100000,
    ...opts,
    onChanges: (c) => seen.push(...c),
    onDegraded: (r) => degraded.push(r),
  });
  watchers.push(w);
  await w.start();
  return { root, receipts, seen, degraded, w };
}
async function until(cond: () => boolean, ms = process.platform === "win32" ? 10_000 : 3000) {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
}

test("没有有效回执时不为判断回声读取大附件", async () => {
  const { root, seen, w } = await setup({ forcePolling: true });
  const file = path.join(root, "外写.bin");
  writeFileSync(file, Buffer.alloc(2 * 1024 * 1024));
  const read = vi.mocked(readFileSync);
  read.mockClear();
  w.poll();
  expect(seen).toEqual([{ path: "外写.bin", change: "created" }]);
  expect(read.mock.calls.some(([name]) => name === file)).toBe(false);
});

test.each(["native", "polling"] as const)("系统回收站立即还原同一文件会在 %s 模式上报新建事件", async (mode) => {
  const { root, receipts, seen, w } = await setup({ forcePolling: mode === "polling" });
  expect(w.mode).toBe(mode);
  const files = new VaultFiles(root, receipts);
  const relative = "原始 数据 · 副本.json";
  const contents = Buffer.from('{ "值": 42 }\r\n');
  await files.write(relative, contents, { expectedVersion: null });
  w.poll();
  expect(seen).toEqual([]);
  receipts.record(relative, files.currentVersion(relative)!);
  const trash = path.join(root, ".huhu", "trash-fixture");
  mkdirSync(trash, { recursive: true });
  const saved = path.join(trash, relative);
  const deletion = new SystemDeletion(files, async ({ path: original }) => {
    renameSync(files.abs(original), saved);
    return true;
  });
  expect(await deletion.remove(relative, { owner: "desktop" })).toMatchObject({
    status: "removed",
    disposition: "trash",
  });
  renameSync(saved, files.abs(relative));
  if (mode === "polling") w.poll();
  else await until(() => seen.length > 0);
  expect(seen).toEqual([{ path: relative, change: "created" }]);
  expect(files.read(relative)?.bytes).toEqual(contents);
});

describe("目录变化（A05）", () => {
  test("目录删除事件补报该目录内仍在快照中的文件删除", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
    dirs.push(root);
    const folder = path.join(root, "记录");
    mkdirSync(folder);
    writeFileSync(path.join(folder, "index.md"), "正文");
    const received: FileChange[] = [];
    const dirChanges: string[] = [];
    const backend = vi.spyOn(parcelWatcher, "subscribe");
    backend.mockResolvedValueOnce({ unsubscribe: async () => {} });
    try {
      const w = new VaultWatcher({
        root,
        receipts: new ReceiptLog(),
        batchMs: 5,
        onChanges: (changes) => received.push(...changes),
        onDirChanges: (paths) => dirChanges.push(...paths),
      });
      watchers.push(w);
      await w.start();
      expect(backend.mock.calls[0]?.[2]?.backend).toBe(process.platform === "win32" ? "windows" : undefined);
      const removed = realpathSync(folder);
      rmSync(folder, { recursive: true });
      backend.mock.calls[0]![1](null, [{ path: removed, type: "delete" }]);
      await until(() => dirChanges.includes("记录"));
      expect(dirChanges).toContain("记录");
      expect(received).toEqual([{ path: "记录/index.md", change: "deleted" }]);
    } finally {
      backend.mockRestore();
    }
  });
  test("外部创建 / 删除空目录触发 onDirChanges，且不产生文件事件", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
    dirs.push(root);
    const dirChanges: string[] = [];
    const files: FileChange[] = [];
    const w = new VaultWatcher({
      root,
      receipts: new ReceiptLog(),
      batchMs: 50,
      pollMs: 100000,
      onChanges: (c) => files.push(...c),
      onDirChanges: (p) => dirChanges.push(...p),
    });
    watchers.push(w);
    await w.start();
    mkdirSync(path.join(root, "新目录"));
    await until(() => dirChanges.includes("新目录"));
    expect(dirChanges).toContain("新目录");
    rmSync(path.join(root, "新目录"), { recursive: true });
    await until(() => dirChanges.filter((p) => p === "新目录").length >= 2);
    expect(dirChanges.filter((p) => p === "新目录").length).toBeGreaterThanOrEqual(2);
    expect(files).toEqual([]);
  }, 30_000);
});

describe("原生监听", () => {
  test("原生监听已被内核移除时仍能关闭，且重复关闭不会再次退订", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
    dirs.push(root);
    const unsubscribe = vi
      .fn<() => Promise<void>>()
      .mockResolvedValue(undefined)
      .mockRejectedValueOnce(new Error("Unable to remove watcher: Invalid argument"));
    const backend = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValueOnce({ unsubscribe });
    try {
      const w = new VaultWatcher({ root, receipts: new ReceiptLog(), onChanges: () => {} });
      watchers.push(w);
      await expect(w.start()).resolves.toBeUndefined();
      await expect(w.close()).resolves.toBeUndefined();
      await expect(w.close()).resolves.toBeUndefined();
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    } finally {
      backend.mockRestore();
    }
  });

  test.each(["update", "delete", "rename", "split rename"] as const)(
    "暂扣创建被下一批 %s 命中时，在最新名称上按顺序发布且不补发消失的创建",
    async (kind) => {
      const backend = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValue({ unsubscribe: async () => {} });
      vi.useFakeTimers();
      try {
        const { root, seen, w } = await setup();
        const send = backend.mock.calls[0]![1];
        const first = path.join(realpathSync(root), "first.md");
        const next = path.join(realpathSync(root), "second.md");
        writeFileSync(first, "一");
        send(null, [{ path: first, type: "create" }]);
        await vi.advanceTimersByTimeAsync(60);
        writeFileSync(next, "二");
        send(null, [{ path: next, type: "create" }]);
        await vi.advanceTimersByTimeAsync(45);
        // The first hold just sampled second.md. Its native timer is still due at 110.
        const initial = { change: "created", path: "first.md" };
        expect(seen).toEqual([initial]);
        if (kind === "delete") rmSync(next);
        else writeFileSync(next, "改写后的正文");
        send(null, [{ path: next, type: kind === "delete" ? "delete" : "update" }]);
        await vi.advanceTimersByTimeAsync(5);
        if (kind !== "delete") expect(seen).toEqual([initial]);
        if (kind === "rename" || kind === "split rename") {
          const target = path.join(realpathSync(root), "third.md");
          renameSync(next, target);
          const expected: FileChange[] = [{ change: "created", path: "first.md" }];
          if (kind === "split rename") {
            send(null, [{ path: next, type: "delete" }]);
            await vi.advanceTimersByTimeAsync(40);
            expected.push({ change: "deleted", path: "second.md" });
            send(null, [{ path: target, type: "create" }]);
          } else w.poll();
          await w.close({ flush: true });
          expect(seen).toEqual([
            ...expected,
            { change: "renamed", from: "second.md", path: "third.md" },
            { change: "modified", path: "third.md" },
          ]);
          return;
        }
        await vi.advanceTimersByTimeAsync(40);
        await w.close({ flush: true });
        expect(seen).toEqual(
          kind === "update"
            ? [initial, { change: "created", path: "second.md" }, { change: "modified", path: "second.md" }]
            : [initial, { change: "deleted", path: "second.md" }],
        );
      } finally {
        vi.useRealTimers();
        backend.mockRestore();
      }
    },
  );

  test("暂扣创建后轮询发现改名时，只用仍存在的新名配对删除记录", async () => {
    const backend = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValue({ unsubscribe: async () => {} });
    vi.useFakeTimers();
    try {
      const { root, seen, w } = await setup();
      const original = path.join(root, "readme.md");
      writeFileSync(original, "正文");
      backend.mock.calls[0]![1](null, [{ path: realpathSync(original), type: "create" }]);
      await vi.advanceTimersByTimeAsync(50);
      expect(seen).toEqual([]);
      renameSync(original, path.join(root, "README.md"));
      w.poll();
      expect(seen).toEqual([{ path: "README.md", change: "renamed", from: "readme.md" }]);
      await vi.advanceTimersByTimeAsync(100);
      w.poll();
      expect(seen).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      backend.mockRestore();
    }
  });

  test.skipIf(process.platform !== "linux")("补订阅期间新页消失后再次报告父目录", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
    dirs.push(root);
    const page = path.join(root, "Wiki", "nested", "A.md");
    const backend = vi
      .spyOn(parcelWatcher, "subscribe")
      .mockResolvedValueOnce({
        unsubscribe: async () => {
          rmSync(page);
        },
      })
      .mockResolvedValue({ unsubscribe: async () => {} });
    const hints: boolean[] = [];
    try {
      const w = new VaultWatcher({
        root,
        receipts: new ReceiptLog(),
        batchMs: 5,
        onChanges: () => {},
        onDirChanges: (paths) => {
          if (paths.includes("Wiki")) hints.push(existsSync(page));
        },
      });
      watchers.push(w);
      await w.start();
      mkdirSync(path.dirname(page), { recursive: true });
      writeFileSync(page, "正文");
      backend.mock.calls[0]![1](null, [{ path: realpathSync(path.join(root, "Wiki")), type: "create" }]);
      await until(() => hints.length === 2);
      expect(hints).toEqual([true, false]);
      expect(backend).toHaveBeenCalledTimes(2);
    } finally {
      backend.mockRestore();
    }
  });

  test.skipIf(process.platform !== "linux")("移入完整目录后继续监听所有子目录里的文件", async () => {
    const { root, seen } = await setup();
    const staging = mkdtempSync(path.join(tmpdir(), "huhu-wt-stage-"));
    dirs.push(staging);
    mkdirSync(path.join(staging, "类型", "档案"), { recursive: true });
    writeFileSync(path.join(staging, "类型", "档案", "index.md"), "原题");
    renameSync(staging, path.join(root, "Archives"));
    const entry = "Archives/类型/档案/index.md";
    await until(() => seen.some((change) => change.path === entry));
    expect(seen).toContainEqual({ path: entry, change: "created" });
    writeFileSync(path.join(root, entry), "外部改写的新正文");
    await until(() => seen.some((change) => change.path === entry && change.change === "modified"));
    expect(seen).toContainEqual({ path: entry, change: "modified" });
  });

  test("外部创建/修改/删除在 1 秒内反映", async () => {
    const { root, seen } = await setup();
    const t0 = Date.now();
    writeFileSync(path.join(root, "a.md"), "1");
    await until(() => seen.some((c) => c.path === "a.md" && c.change === "created"));
    expect(Date.now() - t0).toBeLessThan(1000);
    await new Promise((r) => setTimeout(r, 1100)); // 让 mtime 变化可辨
    writeFileSync(path.join(root, "a.md"), "22");
    await until(() => seen.some((c) => c.change === "modified"));
    expect(seen.some((c) => c.path === "a.md" && c.change === "modified")).toBe(true);
    rmSync(path.join(root, "a.md"));
    await until(() => seen.some((c) => c.change === "deleted"));
    expect(seen.some((c) => c.path === "a.md" && c.change === "deleted")).toBe(true);
  });
  test("外部重命名按 inode 配对为 renamed", async () => {
    const { root, seen } = await setup();
    writeFileSync(path.join(root, "old.md"), "hello");
    await until(() => seen.length > 0);
    seen.length = 0;
    renameSync(path.join(root, "old.md"), path.join(root, "new.md"));
    await until(() => seen.some((c) => c.change === "renamed"));
    expect(seen).toContainEqual({ path: "new.md", change: "renamed", from: "old.md" });
    expect(seen.some((c) => c.change === "created" || c.change === "deleted")).toBe(false);
  }, 30_000);
  test.skipIf(process.platform === "win32")("自写不回声", async () => {
    const { root, receipts, seen } = await setup();
    const files = new VaultFiles(root, receipts);
    await files.write("self.md", Buffer.from("mine"));
    writeFileSync(path.join(root, "other.md"), "theirs");
    await until(() => seen.some((c) => c.path === "other.md"));
    await new Promise((r) => setTimeout(r, 200));
    expect(seen.map((c) => c.path)).toEqual(["other.md"]);
  });
  test("忽略 .huhu、.git 与 .DS_Store", async () => {
    const { root, seen } = await setup();
    mkdirSync(path.join(root, ".huhu"));
    mkdirSync(path.join(root, ".git"));
    writeFileSync(path.join(root, ".huhu/x.json"), "1");
    writeFileSync(path.join(root, ".git/y"), "1");
    writeFileSync(path.join(root, ".DS_Store"), "1");
    writeFileSync(path.join(root, "visible.md"), "1");
    await until(() => seen.some((c) => c.path === "visible.md"));
    await new Promise((r) => setTimeout(r, 200));
    expect(seen.map((c) => c.path)).toEqual(["visible.md"]);
  });
});

test("原生订阅先于单次枚举，首建中的同尺寸同时间写、删除和改名均补齐", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-wt-"));
  dirs.push(root);
  const file = path.join(root, "a.md");
  const before = path.join(root, "before.md");
  const after = path.join(root, "after.md");
  const stamp = new Date(1700000000000);
  writeFileSync(file, "old");
  utimesSync(file, stamp, stamp);
  writeFileSync(before, "move");
  const seen: FileChange[] = [];
  let send!: Parameters<typeof parcelWatcher.subscribe>[1];
  const unsubscribe = vi.fn(async () => {});
  const backend = vi.spyOn(parcelWatcher, "subscribe").mockImplementationOnce(async (_, cb) => {
    send = cb;
    writeFileSync(path.join(root, "early.md"), "early");
    cb(null, [{ type: "create", path: path.join(realpathSync(root), "early.md") }]);
    return { unsubscribe };
  });
  const w = new VaultWatcher({ root, receipts: new ReceiptLog(), onChanges: (changes) => seen.push(...changes) });
  watchers.push(w);
  try {
    vi.mocked(readFileSync).mockClear();
    await w.start(async (snap) => {
      expect(snap.has("early.md")).toBe(true);
      if (snap.get("a.md")?.identity) expect(vi.mocked(readFileSync).mock.calls.some(([p]) => p === file)).toBe(false);
      writeFileSync(file, "new");
      utimesSync(file, stamp, stamp);
      renameSync(before, after);
      const real = realpathSync(root);
      send(null, [
        { type: "update", path: path.join(real, "a.md") },
        { type: "delete", path: path.join(real, "before.md") },
        { type: "create", path: path.join(real, "after.md") },
      ]);
      expect(seen).toEqual([]);
      return true;
    });
    expect(seen).toEqual(
      expect.arrayContaining([
        { change: "modified", path: "a.md" },
        { change: "renamed", path: "after.md", from: "before.md" },
        { change: "created", path: "early.md" },
      ]),
    );
  } finally {
    backend.mockRestore();
    await w.close();
  }
  expect(unsubscribe).toHaveBeenCalledOnce();
});

test("原生订阅失败后轮询检出恢复原时间的同尺寸改写", async () => {
  const backend = vi.spyOn(parcelWatcher, "subscribe").mockRejectedValueOnce(new Error("no watches"));
  try {
    const { root, w, seen } = await setup();
    expect(w.mode).toBe("polling");
    const file = path.join(root, "a.md");
    const stamp = new Date(1700000000000);
    writeFileSync(file, "old");
    utimesSync(file, stamp, stamp);
    w.poll();
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(file, "new");
    utimesSync(file, stamp, stamp);
    w.poll();
    expect(seen.map((c) => c.change)).toEqual(["created", "modified"]);
  } finally {
    backend.mockRestore();
  }
});

test.each([true, false])("无事件且所有修订字段不变时补扫可更新搜索正文，初始轮询 %s", async (forcePolling) => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-gap-"));
  dirs.push(root);
  const file = path.join(root, "a.md");
  writeFileSync(file, "oldword");
  // 粗粒度文件系统对同一文件的路径和句柄返回相同修订，替换掉的实例不继承此模拟。
  const { dev, ino } = statSync(file, { bigint: true });
  const identity = dev + ":" + ino;
  coarseHandles.add(identity);
  coarse.add(file);
  const native = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValue({ unsubscribe: async () => {} });
  const ix = new VaultIndex(root);
  const seen: FileChange[] = [];
  const w = new VaultWatcher({
    root,
    forcePolling,
    receipts: new ReceiptLog(),
    onChanges: (changes) => {
      seen.push(...changes);
      ix.applyChanges(changes);
    },
  });
  try {
    await w.start((snap) => ix.build(undefined, snap));
    expect(ix.query("oldword").hits).toHaveLength(1);
    writeFileSync(file, "newword");
    w.poll();
    w.poll();
    expect(seen).toEqual([{ path: "a.md", change: "modified" }]);
    expect(ix.query("oldword").hits).toHaveLength(0);
    expect(ix.query("newword").hits).toMatchObject([{ path: "a.md" }]);
  } finally {
    native.mockRestore();
    coarse.delete(file);
    coarseHandles.delete(identity);
    await w.close();
    await ix.close();
  }
});

test("只有路径修订被改动时必须拒绝与句柄不符的内容，恢复后一致才可索引", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-revision-"));
  dirs.push(root);
  const file = path.join(root, "a.md");
  writeFileSync(file, "differentword");
  const ix = new VaultIndex(root);
  coarse.add(file);
  try {
    expect(await ix.build()).toBe(true);
    expect(ix.searchIncomplete).toBe(true);
    expect(ix.query("differentword").hits).toEqual([]);
    coarse.delete(file);
    expect(await ix.reindex()).toBe(true);
    expect(ix.searchIncomplete).toBe(false);
    expect(ix.query("differentword").hits).toMatchObject([{ path: "a.md" }]);
  } finally {
    coarse.delete(file);
    await ix.close();
  }
});

test("首建和退订同时失败保留原始原因，关闭不二次退订", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-dual-"));
  dirs.push(root);
  const primary = new Error("build"),
    cleanup = new Error("unsubscribe");
  const unsubscribe = vi.fn(async () => {
    throw cleanup;
  });
  const native = vi.spyOn(parcelWatcher, "subscribe").mockResolvedValueOnce({ unsubscribe });
  const w = new VaultWatcher({ root, receipts: new ReceiptLog(), onChanges: () => {} });
  try {
    await expect(
      w.start(async () => {
        throw primary;
      }),
    ).rejects.toMatchObject({ cause: primary, errors: [primary, cleanup] });
    await w.close();
    expect(unsubscribe).toHaveBeenCalledOnce();
  } finally {
    native.mockRestore();
  }
});

describe("轮询回退", () => {
  test("强制轮询：通知 degraded，poll() 发现变化与重命名", async () => {
    const { root, seen, degraded, w } = await setup({ forcePolling: true });
    expect(w.mode).toBe("polling");
    expect(degraded).toHaveLength(1);
    writeFileSync(path.join(root, "p.md"), "x");
    w.poll();
    expect(seen).toContainEqual({ path: "p.md", change: "created" });
    seen.length = 0;
    renameSync(path.join(root, "p.md"), path.join(root, "q.md"));
    w.poll();
    expect(seen).toContainEqual({ path: "q.md", change: "renamed", from: "p.md" });
  });
});
