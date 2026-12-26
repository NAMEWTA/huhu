import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import parcelWatcher from "@parcel/watcher";
import { afterEach, expect, test, vi } from "vitest";
import { Vault, VaultIndex, VaultWatcher } from "../src/index.js";

const coarse = vi.hoisted(() => new Set<string>());
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    openSync: vi.fn(fs.openSync),
    // 仅为同一实例模拟粗时间。路径和打开的句柄必须一致。
    lstatSync: (...args: Parameters<typeof fs.lstatSync>) => {
      const st = fs.lstatSync(...args);
      if (st && "mtimeNs" in st && coarse.has(st.dev + ":" + st.ino))
        Object.assign(st, { mtimeNs: 10n, ctimeNs: 10n, mtimeMs: 0n });
      return st;
    },
    fstatSync: (...args: Parameters<typeof fs.fstatSync>) => {
      const st = fs.fstatSync(...args);
      if ("mtimeNs" in st && coarse.has(st.dev + ":" + st.ino))
        Object.assign(st, { mtimeNs: 10n, ctimeNs: 10n, mtimeMs: 0n });
      return st;
    },
    mkdirSync: vi.fn(fs.mkdirSync),
    writeFileSync: vi.fn(fs.writeFileSync),
    renameSync: vi.fn(fs.renameSync),
    rmSync: vi.fn(fs.rmSync),
    readFileSync: vi.fn(fs.readFileSync),
    readSync: vi.fn(fs.readSync),
    readdirSync: vi.fn(fs.readdirSync),
    statSync: vi.fn(fs.statSync),
  };
});
afterEach(() => {
  coarse.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
const rel = "same.md";
const content = (name: string) =>
  "---\ntitle: " + name + "title\ntags: [" + name + "tag]\n---\n" + name + "word [[" + name + "target]]";
async function fixture(base: string, plain = false) {
  const a = path.join(base, "a"),
    b = path.join(base, "b"),
    link = path.join(base, "entry");
  for (const p of [a, b]) mkdirSync(p);
  const seed = await Vault.open(a, { create: true });
  await seed.close();
  mkdirSync(path.join(b, ".huhu"));
  copyFileSync(path.join(a, ".huhu/vault.json"), path.join(b, ".huhu/vault.json"));
  const manifest = [a, b].map((p) => readFileSync(path.join(p, ".huhu/vault.json")));
  writeFileSync(path.join(a, rel), content("alpha"));
  writeFileSync(path.join(b, rel), content("bravo"));
  const point = (target: string) => {
    if (existsSync(link)) rmSync(link);
    symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  };
  if (!plain) point(a);
  const root = plain ? a : link;
  const vault = await Vault.open(root, { readOnly: true });
  const saved = path.join(base, "saved");
  const replace = () => {
    if (!plain) return point(b);
    renameSync(a, saved);
    renameSync(b, a);
  };
  const restore = () => {
    if (!plain) return point(a);
    renameSync(a, b);
    renameSync(saved, a);
  };
  const untouched = () => {
    for (const [i, p] of [a, b].entries()) {
      expect(readdirSync(path.join(p, ".huhu"))).toEqual(["vault.json"]);
      expect(readFileSync(path.join(p, ".huhu/vault.json"))).toEqual(manifest[i]);
      expect(readFileSync(path.join(p, rel), "utf8")).toBe(content(i ? "bravo" : "alpha"));
    }
  };
  return { root, vault, a, b, replace, restore, untouched };
}
function noReads() {
  expect(openSync).not.toHaveBeenCalled();
  expect(readSync).not.toHaveBeenCalled();
  expect(readFileSync).not.toHaveBeenCalled();
}
function hidden(index: VaultIndex) {
  expect(index.searchIncomplete).toBe(true);
  expect(index.query("bravoword").hits).toEqual([]);
  expect(index.query("alphaword").hits).toEqual([]);
  expect(index.entries()).toEqual([]);
  expect(index.entry(rel)).toBeUndefined();
  expect(index.counts()).toEqual({ files: 0, notes: 0 });
  expect(index.tagsOf(rel)).toEqual([]);
  expect(index.allTags()).toEqual([]);
  expect(index.backlinks("bravotarget.md")).toEqual([]);
  expect(index.backlinks("alphatarget.md")).toEqual([]);
}
function visible(index: VaultIndex) {
  expect(index.searchIncomplete).toBe(false);
  expect(index.query("alphaword").hits).toMatchObject([{ path: rel, title: "alphatitle" }]);
  expect(index.query("bravoword").hits).toEqual([]);
  expect(index.tagsOf(rel)).toEqual(["alphatag"]);
  expect(index.backlinks("alphatarget.md")).toMatchObject([{ path: rel }]);
  expect(index.entries()).toHaveLength(1);
}
test.each(["construct", "yield", "samepath", "read", "update", "refresh", "query", "empty"])(
  "S4 只读打开的目录实例在 %s 改变",
  async (phase) => {
    using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-"));
    const { root, vault, a, replace, restore, untouched } = await fixture(temp.path, phase === "samepath");
    if (phase === "construct") replace();
    const index = new VaultIndex(root, vault.files);
    try {
      const live = ["update", "refresh", "query"].includes(phase);
      if (live) {
        expect(await index.build()).toBe(true);
        visible(index);
      }
      const generation = index.searchGeneration;
      if (phase === "empty") renameSync(path.join(a, rel), path.join(temp.path, rel));
      vi.clearAllMocks();
      if (phase === "read") {
        const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
        vi.mocked(readSync).mockImplementationOnce((...args) => {
          const n = disk.readSync(...args);
          replace();
          return n;
        });
      }
      const building = live ? undefined : index.build();
      if (phase !== "construct" && phase !== "read") replace();
      if (phase === "update") index.applyChanges([{ path: rel, change: "modified" }]);
      if (phase === "refresh") expect(index.refreshPaths([rel])).toEqual(new Set([rel]));
      if (phase === "query") expect(index.query("alphaword").hits).toEqual([]);
      if (building) expect(await building).toBe(false);
      if (phase !== "read") noReads();
      else expect(readSync).toHaveBeenCalled();
      hidden(index);
      expect(index.searchGeneration).not.toBe(generation);
      expect(index.searchCacheFailure).toBeUndefined();
      expect(await index.reindex()).toBe(false);
      restore();
      if (phase === "empty") renameSync(path.join(temp.path, rel), path.join(a, rel));
      hidden(index);
      expect(await index.reindex()).toBe(true);
      visible(index);
      untouched();
    } finally {
      await index.close();
      await vault.close();
    }
  },
);

test.each(["native", "poll", "digest", "startup", "subscribe", "stable"])(
  "S4 只读链接根监听 %s 采集和恢复",
  async (phase) => {
    using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-watch-"));
    const { root, vault, a, replace, restore, untouched } = await fixture(temp.path);
    const index = new VaultIndex(root, vault.files);
    const changes = vi.fn(),
      dirs = vi.fn(),
      unsubscribe = vi.fn(async () => {});
    let emit!: Parameters<typeof parcelWatcher.subscribe>[1];
    const sub = vi.spyOn(parcelWatcher, "subscribe").mockImplementation(async (real, send) => {
      expect(real).toBe(realpathSync(a));
      emit = send;
      if (phase === "subscribe") replace();
      return { unsubscribe };
    });
    const watcher = new VaultWatcher({
      root,
      readOnlyRoot: vault.files.readOnlyRoot,
      receipts: vault.files.receipts,
      forcePolling: phase === "poll" || phase === "digest",
      batchMs: 5,
      pollMs: 100000,
      onChanges(batch) {
        changes(batch);
        index.applyChanges(batch);
      },
      onDirChanges: dirs,
    });
    try {
      vi.clearAllMocks();
      const start = watcher.start(async (snapshot) => {
        const building = index.build(undefined, snapshot);
        if (phase === "startup") replace();
        return building;
      });
      if (phase === "startup" || phase === "subscribe") {
        await expect(start).rejects.toThrow();
        expect(unsubscribe).toHaveBeenCalledOnce();
        noReads();
        hidden(index);
      } else {
        await start;
        visible(index);
        if (phase === "stable") {
          expect(sub).toHaveBeenCalledOnce();
          expect(vi.mocked(readdirSync).mock.calls.filter(([dir]) => dir === root || dir === a)).toHaveLength(1);
          vi.clearAllMocks();
          visible(index);
          noReads();
          writeFileSync(path.join(a, rel), "changedword");
          watcher.poll();
          expect(index.query("changedword").hits).toHaveLength(1);
          writeFileSync(path.join(a, rel), content("alpha"));
          expect(await index.reindex()).toBe(true);
          visible(index);
          untouched();
          return;
        }
        vi.clearAllMocks();
        if (phase === "digest") {
          const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
          vi.mocked(readFileSync).mockImplementationOnce((...args) => {
            const bytes = disk.readFileSync(...args);
            replace();
            return bytes;
          });
        } else replace();
        if (phase === "native") {
          vi.useFakeTimers({ toFake: ["setTimeout"] });
          emit(null, [{ type: "update", path: path.join(realpathSync(a), rel) }]);
          vi.advanceTimersByTime(10);
          vi.useRealTimers();
        } else watcher.poll();
        if (phase === "digest") {
          expect(readFileSync).toHaveBeenCalledOnce();
          expect(vi.mocked(readFileSync).mock.calls[0]?.[0]).toBe(path.join(realpathSync(a), rel));
        } else noReads();
        hidden(index);
      }
      expect(changes).not.toHaveBeenCalled();
      expect(dirs).not.toHaveBeenCalled();
      restore();
      if (phase === "native" || phase === "poll" || phase === "digest") {
        hidden(index);
        watcher.poll();
        await vi.waitFor(() => visible(index));
        expect(changes).not.toHaveBeenCalled();
      }
      untouched();
    } finally {
      await watcher.close();
      await index.close();
      await vault.close();
    }
  },
);

test("S4 只读实例取证失败不能降级到路径比较或在恢复后直接显示旧页", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-weak-"));
  const { root, vault, untouched } = await fixture(temp.path);
  const index = new VaultIndex(root, vault.files);
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  try {
    expect(await index.build()).toBe(true);
    visible(index);
    vi.clearAllMocks();
    vi.mocked(statSync).mockImplementationOnce(() => {
      throw new Error("unavailable");
    });
    expect(index.refreshPaths([rel])).toEqual(new Set([rel]));
    noReads();
    hidden(index);
    expect(await index.reindex()).toBe(true);
    vi.clearAllMocks();
    vi.mocked(statSync).mockImplementationOnce((...args) => Object.assign(disk.statSync(...args)!, { ino: 0n }));
    index.applyChanges([{ path: rel, change: "modified" }]);
    noReads();
    hidden(index);
    expect(await index.reindex()).toBe(true);
    visible(index);
    untouched();
  } finally {
    await index.close();
    await vault.close();
  }
});

test("S4 打开元数据期间入口换向不能交出会话，稳定链接根可重新打开", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-open-"));
  const { root, vault, replace, restore, untouched } = await fixture(temp.path);
  await vault.close();
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  vi.mocked(readFileSync).mockImplementationOnce((...args) => {
    const bytes = disk.readFileSync(...args);
    replace();
    return bytes;
  });
  await expect(Vault.open(root, { readOnly: true })).rejects.toThrow("原目录");
  restore();
  const again = await Vault.open(root, { readOnly: true });
  try {
    expect(again.root).toBe(root);
    expect(again.files.read(rel)?.bytes.toString()).toBe(content("alpha"));
    untouched();
  } finally {
    await again.close();
  }
});

test("S4 静态受限页只在页边界查根，筛选期间失配整页失效", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-query-"));
  const { root, vault, a, replace, restore, untouched } = await fixture(temp.path);
  for (let i = 0; i < 25; i++) writeFileSync(path.join(a, i + ".txt"), "something");
  const index = new VaultIndex(root, vault.files);
  try {
    expect(await index.build()).toBe(true);
    const generation = index.searchGeneration;
    const allow = vi.fn((p: string) => p === rel);
    expect(index.query("alphaword", { allow }).hits).toHaveLength(1);
    vi.clearAllMocks();
    expect(index.query("alphaword", { allow }).hits).toHaveLength(1);
    expect(allow).toHaveBeenCalledTimes(26);
    expect(vi.mocked(statSync).mock.calls.length).toBeLessThanOrEqual(3);
    noReads();
    allow.mockImplementationOnce((p) => {
      replace();
      return p === rel;
    });
    expect(index.query("alphaword", { allow }).hits).toEqual([]);
    expect(index.searchGeneration).not.toBe(generation);
    noReads();
    hidden(index);
    restore();
    hidden(index);
    expect(await index.reindex()).toBe(true);
    expect(index.query("alphaword", { allow }).hits).toHaveLength(1);
    untouched();
  } finally {
    await index.close();
    await vault.close();
  }
});

test("S4 只读从开库、监听与索引恢复到关闭均不创建或改写库内缓存", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-root-readonly-"));
  const { root, vault: seed, a } = await fixture(temp.path);
  await seed.close();
  const cache = path.join(a, ".huhu/cache");
  mkdirSync(cache);
  const file = path.join(cache, "search.sqlite");
  writeFileSync(file, "untouched");
  vi.clearAllMocks();
  const vault = await Vault.open(root, { readOnly: true });
  const index = new VaultIndex(root, vault.files);
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    onChanges: (changes) => index.applyChanges(changes),
  });
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    visible(index);
    watcher.poll();
    expect(index.refreshPaths([rel])).toEqual(new Set());
    expect(index.clearSearch()).toBe(true);
    expect(await index.reindex()).toBe(true);
    visible(index);
  } finally {
    await watcher.close();
    await index.close();
    await vault.close();
  }
  for (const write of [mkdirSync, writeFileSync, renameSync, rmSync]) expect(write).not.toHaveBeenCalled();
  expect(vi.mocked(openSync).mock.calls.length).toBeGreaterThan(0);
  for (const [, flags] of vi.mocked(openSync).mock.calls) {
    expect(typeof flags).toBe("number");
    expect(
      Number(flags) &
        (constants.O_WRONLY | constants.O_RDWR | constants.O_CREAT | constants.O_TRUNC | constants.O_APPEND),
    ).toBe(0);
  }
  expect(readdirSync(cache)).toEqual(["search.sqlite"]);
  expect(readFileSync(file, "utf8")).toBe("untouched");
});

test("S4 原目录回归后一次正文忙，静默轮询补齐后才恢复可见", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-reconcile-"));
  const { root, vault, a, replace, restore, untouched } = await fixture(temp.path);
  const index = new VaultIndex(root, vault.files);
  const changes = vi.fn(),
    dirs = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges(batch) {
      changes(batch);
      index.applyChanges(batch);
    },
    onDirChanges: dirs,
  });
  const poll = async () => {
    watcher.poll();
    // The single-file rebuild settles through microtasks before the next turn.
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  let recovering = false;
  const results: boolean[] = [];
  try {
    await watcher.start(async (snapshot) => {
      if (recovering) {
        expect(snapshot.get(rel)?.hash).toEqual(expect.any(String));
        if (!results.length)
          vi.mocked(openSync).mockImplementationOnce(() => {
            throw Object.assign(new Error("body busy"), { code: "EBUSY" });
          });
      }
      const result = await index.build(undefined, snapshot);
      if (recovering) results.push(result);
      return result;
    });
    visible(index);
    replace();
    await poll();
    hidden(index);
    restore();
    recovering = true;
    vi.clearAllMocks();
    await poll();
    expect(openSync).toHaveBeenCalledOnce();
    expect(vi.mocked(openSync).mock.calls[0]?.[0]).toBe(path.join(realpathSync(a), rel));
    expect(index.searchIncomplete).toBe(true);
    expect(index.query("alphaword").hits).toEqual([]);
    expect.soft(results).toEqual([false]);
    expect.soft(index.rootUnavailable).toBe(true);
    await poll();
    expect.soft(results).toEqual([false, true]);
    expect(index.query("alphaword").hits).toMatchObject([{ path: rel, title: "alphatitle" }]);
    visible(index);
    expect(index.counts()).toEqual({ files: 1, notes: 1 });
    await poll();
    expect(openSync).toHaveBeenCalledTimes(2);
    for (const [, flags] of vi.mocked(openSync).mock.calls) {
      expect(typeof flags).toBe("number");
      expect(
        Number(flags) &
          (constants.O_WRONLY | constants.O_RDWR | constants.O_CREAT | constants.O_TRUNC | constants.O_APPEND),
      ).toBe(0);
    }
    for (const fn of [changes, dirs, mkdirSync, writeFileSync, renameSync, rmSync]) expect(fn).not.toHaveBeenCalled();
    untouched();
  } finally {
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test.each(["old", "new", "old-enoent"])("S4 首次恢复摘要缺项不能发布不完整内容 %s", async (mode) => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-s4-digest-"));
  // Ordinary same physical directory returning; test-only files, no credentials.
  const { root, vault, a, replace, restore, untouched } = await fixture(temp.path, true);
  const index = new VaultIndex(root, vault.files);
  const changes = vi.fn(),
    dirs = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges: changes,
    onDirChanges: dirs,
  });
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const results: boolean[] = [];
  let restoring = false,
    busy = true;
  const injected = vi.fn();
  try {
    await watcher.start(async (snapshot) => {
      const result = await index.build(undefined, snapshot);
      if (restoring) results.push(result);
      return result;
    });
    visible(index);
    replace();
    await poll();
    hidden(index);
    restore();
    const name = mode === "new" ? "new.md" : rel;
    const file = path.join(realpathSync(a), name);
    if (mode === "new") disk.writeFileSync(file, content("new"));
    const original = disk.readFileSync(file);
    const identity = disk.statSync(file, { bigint: true });
    restoring = true;
    vi.clearAllMocks();
    vi.mocked(readFileSync).mockImplementation((...args) => {
      if (busy && args[0] === file) {
        injected();
        throw Object.assign(new Error("ordinary digest unavailable"), {
          code: mode === "old-enoent" ? "ENOENT" : "EBUSY",
        });
      }
      return disk.readFileSync(...args);
    });
    const previousRevision = index.treeRevision;
    for (let i = 0; i < 2; i++) {
      await poll();
      expect(injected).toHaveBeenCalledTimes(i + 1);
      expect(disk.existsSync(file)).toBe(true);
      expect(index.rootUnavailable).toBe(true);
      hidden(index);
      expect(index.query("newword").hits).toEqual([]);
      expect(index.treeRevision).toBe(previousRevision);
      expect(results).not.toContain(true);
    }
    busy = false;
    await poll();
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(index.rootUnavailable).toBe(false);
    expect(index.searchIncomplete).toBe(false);
    expect(index.query("alphaword").hits).toMatchObject([{ path: rel, title: "alphatitle" }]);
    if (mode === "new") expect(index.query("newword").hits).toMatchObject([{ path: "new.md", title: "newtitle" }]);
    expect(index.counts()).toEqual({ files: mode === "new" ? 2 : 1, notes: mode === "new" ? 2 : 1 });
    expect(disk.readFileSync(file)).toEqual(original);
    expect(disk.statSync(file, { bigint: true })).toMatchObject({ dev: identity.dev, ino: identity.ino });
    expect(changes).not.toHaveBeenCalled();
    expect(dirs).not.toHaveBeenCalled();
    untouched();
  } finally {
    vi.mocked(readFileSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test("S4 首次恢复时已确认移除的普通文件不算摘要缺项", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-s4-gone-"));
  const { root, vault, a, replace, restore } = await fixture(temp.path, true);
  const index = new VaultIndex(root, vault.files);
  const changes = vi.fn(),
    dirs = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges: changes,
    onDirChanges: dirs,
  });
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    visible(index);
    replace();
    await poll();
    hidden(index);
    restore();
    const file = path.join(realpathSync(a), rel);
    const saved = path.join(temp.path, "removed.md");
    const original = disk.readFileSync(file);
    const removed = vi.fn(() => disk.renameSync(file, saved));
    vi.mocked(readFileSync).mockImplementation((...args) => {
      if (args[0] === file && !removed.mock.calls.length) {
        removed();
        throw Object.assign(new Error("ordinary file removed"), { code: "ENOENT" });
      }
      return disk.readFileSync(...args);
    });
    await poll();
    expect(removed).toHaveBeenCalledOnce();
    expect(index.rootUnavailable).toBe(false);
    expect(index.searchIncomplete).toBe(false);
    expect(index.counts()).toEqual({ files: 0, notes: 0 });
    expect(disk.readFileSync(saved)).toEqual(original);
    expect(existsSync(file)).toBe(false);
    expect(changes).not.toHaveBeenCalled();
    expect(dirs).not.toHaveBeenCalled();
  } finally {
    vi.mocked(readFileSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test.each(["transient", "removed"])("S4 恢复交接只上报已核实的删除 %s", async (mode) => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-s4-catchup-"));
  const { root, vault, a, replace, restore } = await fixture(temp.path, true);
  const index = new VaultIndex(root, vault.files);
  const changes = vi.fn(),
    dirs = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges(batch) {
      changes(batch);
      index.applyChanges(batch);
    },
    onDirChanges: dirs,
  });
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const results: boolean[] = [];
  let recovering = false,
    built = false,
    unavailable = true,
    publishedRevision = -1;
  const injected = vi.fn();
  try {
    await watcher.start(async (snapshot) => {
      const result = await index.build(undefined, snapshot);
      if (recovering) {
        results.push(result);
        built = result;
        publishedRevision = index.treeRevision;
      }
      return result;
    });
    visible(index);
    replace();
    await poll();
    hidden(index);
    restore();
    const file = path.join(realpathSync(a), rel);
    const saved = path.join(temp.path, "removed.md");
    const original = disk.readFileSync(file);
    const identity = disk.statSync(file, { bigint: true });
    recovering = true;
    vi.mocked(readFileSync).mockImplementation((...args) => {
      // The first complete shared snapshot and index have already succeeded.
      if (built && unavailable && args[0] === file) {
        injected();
        if (mode === "removed") disk.renameSync(file, saved);
        throw Object.assign(new Error("ordinary catch-up digest unavailable"), { code: "ENOENT" });
      }
      return disk.readFileSync(...args);
    });
    await poll();
    expect(results).toEqual([true]);
    expect(injected).toHaveBeenCalledOnce();
    expect(index.rootUnavailable).toBe(false);
    if (mode === "transient") {
      visible(index);
      expect(index.treeRevision).toBe(publishedRevision);
      expect(changes).not.toHaveBeenCalled();
      await poll();
      expect(injected).toHaveBeenCalledTimes(2);
      expect(results).toEqual([true]);
      visible(index);
      expect(index.treeRevision).toBe(publishedRevision);
      expect(changes).not.toHaveBeenCalled();
      expect(disk.readFileSync(file)).toEqual(original);
      expect(disk.statSync(file, { bigint: true })).toMatchObject({ dev: identity.dev, ino: identity.ino });
      unavailable = false;
      await poll();
      visible(index);
      expect(changes).not.toHaveBeenCalled();
      expect(results).toEqual([true]);
      // Once the hand-off has completed, ordinary polling processes a real removal.
      disk.renameSync(file, saved);
      await poll();
    }
    expect(changes.mock.calls).toEqual([[[{ path: rel, change: "deleted" }]]]);
    expect(dirs).not.toHaveBeenCalled();
    expect(index.rootUnavailable).toBe(false);
    expect(index.searchIncomplete).toBe(false);
    expect(index.counts()).toEqual({ files: 0, notes: 0 });
    expect(index.query("alphaword").hits).toEqual([]);
    expect(disk.existsSync(file)).toBe(false);
    expect(disk.readFileSync(saved)).toEqual(original);
    expect(disk.statSync(saved, { bigint: true })).toMatchObject({ dev: identity.dev, ino: identity.ino });
    await poll();
    expect(changes).toHaveBeenCalledOnce();
    expect(results).toEqual([true]);
  } finally {
    vi.mocked(readFileSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test.each([
  "manual",
  "change",
  "delete",
  "switch",
  "close",
  "missing",
  "cancel",
  "manual-first",
  "switch-in-flight",
  "close-in-flight",
])("S4 恢复缺项只允许一次静默补建 %s", async (mode) => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-reconcile-"));
  const { root, vault, a, replace, restore } = await fixture(temp.path);
  const file = path.join(realpathSync(a), rel);
  const index = new VaultIndex(root, vault.files);
  const events = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges: events,
    onDirChanges: events,
  });
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  if (mode === "change") {
    const st = statSync(file, { bigint: true });
    coarse.add(st.dev + ":" + st.ino);
  }
  let busy = true,
    opens = 0;
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    visible(index);
    replace();
    await poll();
    hidden(index);
    restore();
    vi.mocked(openSync).mockImplementation((p, flags, permissions) => {
      if (p === file) {
        opens++;
        if (mode === "cancel" && opens === 2) index.cancel();
        if (busy) throw Object.assign(new Error("body busy"), { code: "EBUSY" });
      }
      return disk.openSync(p, flags, permissions);
    });
    await poll();
    expect(opens).toBe(1);
    hidden(index);
    if (mode === "switch-in-flight" || mode === "close-in-flight") {
      busy = false;
      watcher.poll();
      expect(opens).toBe(2);
      if (mode === "close-in-flight") {
        await index.close();
        await watcher.close();
        expect(index.rootUnavailable).toBe(true);
      } else {
        replace();
        await new Promise<void>((resolve) => setImmediate(resolve));
        hidden(index);
        restore();
        await poll();
        visible(index);
      }
      return;
    }
    if (mode === "manual-first") {
      busy = false;
      expect(await index.reindex()).toBe(true);
      visible(index);
      busy = true;
      await poll();
      hidden(index);
      busy = false;
      await poll();
      visible(index);
      return;
    }
    if (mode === "missing") {
      vi.mocked(readFileSync).mockImplementationOnce(() => {
        throw Object.assign(new Error("digest busy"), { code: "EBUSY" });
      });
      await poll();
      hidden(index);
      expect(opens).toBe(1);
      busy = false;
      await poll();
      visible(index);
      return;
    }
    await poll();
    hidden(index);
    expect(opens).toBe(2);
    if (mode === "cancel") {
      busy = false;
      await poll();
      expect(opens).toBe(3);
      visible(index);
      return;
    }
    const rev = index.treeRevision;
    for (let i = 0; i < 3; i++) await poll();
    busy = false;
    await poll();
    expect(opens).toBe(2);
    expect(index.treeRevision).toBe(rev);
    hidden(index);
    if (mode === "close") {
      await watcher.close();
      await index.close();
      await poll();
      expect(await index.reindex()).toBe(false);
      expect(opens).toBe(2);
      return;
    }
    if (mode === "switch") {
      replace();
      await poll();
      hidden(index);
      expect(opens).toBe(2);
      restore();
    } else if (mode === "change") {
      writeFileSync(file, content("delta"));
    } else if (mode === "delete") {
      renameSync(file, path.join(temp.path, rel));
    } else {
      expect(await index.reindex()).toBe(true);
      visible(index);
    }
    await poll();
    expect(index.rootUnavailable).toBe(false);
    expect(index.searchIncomplete).toBe(false);
    if (mode === "change") {
      expect(index.query("deltaword").hits).toMatchObject([{ path: rel, title: "deltatitle" }]);
      expect(index.tagsOf(rel)).toEqual(["deltatag"]);
      expect(index.backlinks("deltatarget.md")).toMatchObject([{ path: rel }]);
    } else if (mode === "delete") {
      expect(index.counts()).toEqual({ files: 0, notes: 0 });
      expect(index.query("alphaword").hits).toEqual([]);
    } else visible(index);
    const settled = opens;
    await poll();
    expect(opens).toBe(settled);
  } finally {
    vi.mocked(openSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
    expect(events).not.toHaveBeenCalled();
  }
});

test("S4 稳定只读根的首建允许部分成功，按路径补刷", async () => {
  using temp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-partial-"));
  const { root, vault, a } = await fixture(temp.path);
  writeFileSync(path.join(a, "other.md"), "otherword");
  const index = new VaultIndex(root, vault.files);
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    onChanges: (batch) => index.applyChanges(batch),
  });
  try {
    await watcher.start((snapshot) => {
      vi.mocked(openSync).mockImplementationOnce(() => {
        throw new Error("EBUSY");
      });
      return index.build(undefined, snapshot);
    });
    expect(index.searchIncomplete).toBe(true);
    expect(index.rootUnavailable).toBe(false);
    expect(index.counts()).toEqual({ files: 2, notes: 1 });
    expect(index.refreshPaths([rel, "other.md"])).toEqual(new Set());
    expect(index.searchIncomplete).toBe(false);
    expect(index.counts()).toEqual({ files: 2, notes: 2 });
  } finally {
    await watcher.close();
    await index.close();
    await vault.close();
  }
});
