import {
  mkdtempDisposableSync,
  openSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmdirSync,
  readdirSync,
  realpathSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Vault, VaultIndex, VaultWatcher, type FileChange, type WatcherOptions } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import {
  CapabilityRegistry,
  createHuhuContext,
  EventBus,
  PluginManager,
  registerHealthCapabilities,
  registerVaultCapabilities,
} from "../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, openSync: vi.fn(fs.openSync), readFileSync: vi.fn(fs.readFileSync) };
});

function controls(vault: Vault, index: VaultIndex, watcher?: VaultWatcher) {
  const registry = new CapabilityRegistry();
  const events = new EventBus(() => vault.id);
  const { root, facade } = createHuhuContext({ registry, events, vault: undefined as never, call: async () => null });
  const plugins = new PluginManager(root, facade, events);
  registerHealthCapabilities(registry, {
    vault,
    index,
    plugins,
    fileProblems: () => [],
    watcherMode: () => watcher?.mode ?? "native",
    watcherCatchupPending: () => watcher?.recoveryCatchupPending ?? false,
  });
  registerVaultCapabilities(registry, vault, index);
  const call = async (name: string) => {
    const capability = registry.get(name)!;
    return capability.output.parse(
      await capability.handler(
        { signal: new AbortController().signal, caller: "desktop", requestId: name },
        capability.input.parse({}),
      ),
    );
  };
  const health = async (status: string, detail?: string) => {
    const report = await call("health.run");
    expect(report).toMatchObject({
      checks: expect.arrayContaining([
        expect.objectContaining({ id: "index", status, ...(detail && { detail: expect.stringContaining(detail) }) }),
      ]),
    });
    expect(JSON.stringify(report)).not.toMatch(/search\.sqlite|SQLITE|database is locked|huhu-index-health/);
  };
  return { call, health };
}

test.each(["refresh", "watch", "pair", "idle", "echo", "commit", "purge", "withdraw", "readonly"])(
  "S8 取消候选后按在用语料的持久进度报告 %s",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-"));
    const root = dir.path;
    const a = "a.md",
      b = "b.md";
    const write = (p: string, text: string) => writeFileSync(path.join(root, p), text);
    for (let i = 0; i < 53; i++) write("fill" + i + ".md", "fill");
    write(a, "oldalpha");
    write(b, "oldbeta");
    const seed = await Vault.open(root, { create: true });
    const readonly = mode === "readonly";
    if (readonly) await seed.close();
    const vault = readonly ? await Vault.open(root, { readOnly: true }) : seed;
    const index = new VaultIndex(root, vault.files);
    const { call, health } = controls(vault, index);
    const file = path.join(root, ".huhu/cache/search.sqlite");
    const terms = (p: string) => {
      const db = new DatabaseSync(file, { readOnly: true });
      try {
        return db.prepare("SELECT terms FROM corpus WHERE path=?").get(p)?.terms;
      } finally {
        db.close();
      }
    };
    try {
      expect(await index.build()).toBe(true);
      await health("ok");
      if (!readonly) expect(terms(a)).toContain("oldalpha");
      const running = call("vault.reindex");
      expect(index.indexing).toBe(true);
      if (mode === "idle") {
        expect(await call("vault.reindexCancel")).toEqual({ cancelled: true });
        expect(await running).toEqual({ completed: false });
        expect(index.searchCacheFailure).toBeUndefined();
        expect(terms(a)).toContain("oldalpha");
        await health("ok");
        return;
      }
      if (mode !== "echo") write(a, "newalpha");
      if (mode === "watch" || mode === "readonly") index.applyChanges([{ path: a, change: "modified" }]);
      else expect(index.refreshPaths([a])).toEqual(new Set([a]));
      if (mode === "pair" || mode === "withdraw") {
        write(b, "newbeta");
        index.applyChanges([{ path: b, change: "modified" }]);
      }
      if (mode === "purge") expect(index.invalidateVisibility(null)).toBe(true);
      else if (mode === "withdraw") expect(index.invalidateVisibility(new Set([a]))).toBe(true);
      else if (mode !== "commit") expect(await call("vault.reindexCancel")).toEqual({ cancelled: true });
      expect(await running).toEqual({ completed: mode === "commit" });
      expect(index.indexing).toBe(false);
      expect(index.searchCleanupPending).toBe(false);
      if (mode === "readonly" || mode === "commit" || mode === "echo" || mode === "purge") {
        if (readonly) expect(existsSync(file)).toBe(false);
        else if (mode === "purge") expect(terms(a)).toBeUndefined();
        else expect(terms(a)).toContain(mode === "echo" ? "oldalpha" : "newalpha");
        expect(index.searchCacheFailure).toBeUndefined();
        await health("ok");
        return;
      }
      if (mode === "withdraw") expect(terms(a)).toBeUndefined();
      else {
        expect(index.query("newalpha").hits.map((h) => h.path)).toEqual([a]);
        expect(index.query("oldalpha").hits).toEqual([]);
        expect(terms(a)).toContain("oldalpha");
      }
      await health("warning", "重建");
      expect(index.searchCacheFailure).toBeDefined();
      expect(index.refreshPaths(["fill1.md"])).toEqual(new Set());
      await health("warning");
      if (mode !== "withdraw") {
        expect(index.refreshPaths([a])).toEqual(new Set());
        expect(terms(a)).toContain("newalpha");
      }
      if (mode === "pair" || mode === "withdraw") {
        expect(terms(b)).toContain("oldbeta");
        await health("warning");
        if (mode === "pair") expect(await call("vault.reindex")).toEqual({ completed: true });
        else expect(index.refreshPaths([b])).toEqual(new Set());
        expect(terms(b)).toContain("newbeta");
      }
      expect(readFileSync(path.join(root, a), "utf8")).toBe("newalpha");
      expect(index.searchCacheFailure).toBeUndefined();
      await health("ok");
    } finally {
      await index.close();
      await vault.close();
    }
  },
);

test("S4 只读同名根的索引健康状态单列告警，原实例回归重建才恢复", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-"));
  const root = path.join(dir.path, "vault"),
    saved = path.join(dir.path, "saved");
  mkdirSync(root);
  const writer = await Vault.open(root, { create: true });
  await writer.close();
  const vault = await Vault.open(root, { readOnly: true });
  const index = new VaultIndex(root, vault.files);
  const { health } = controls(vault, index);
  try {
    expect(await index.build()).toBe(true);
    await health("ok");
    renameSync(root, saved);
    mkdirSync(root);
    await health("warning", "原目录");
    expect(index.searchCacheFailure).toBeUndefined();
    expect(index.searchCleanupPending).toBe(false);
    expect(readdirSync(root)).toEqual([]);
    rmdirSync(root);
    renameSync(saved, root);
    await health("warning", "原目录");
    expect(await index.reindex()).toBe(true);
    await health("ok");
    expect(readdirSync(path.join(root, ".huhu"))).toEqual(["vault.json"]);
  } finally {
    await index.close();
    await vault.close();
  }
});

test.each(["poll", "manual"])("S4 首次恢复摘要缺项时索引健康保持告警 %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-"));
  const root = path.join(dir.path, "vault"),
    saved = path.join(dir.path, "saved");
  mkdirSync(root);
  const writer = await Vault.open(root, { create: true });
  await writer.close();
  writeFileSync(path.join(root, "same.md"), "originalword");
  const vault = await Vault.open(root, { readOnly: true });
  const index = new VaultIndex(root, vault.files);
  const { call, health } = controls(vault, index);
  const changes = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges: changes,
  });
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    await health("ok");
    renameSync(root, saved);
    mkdirSync(root);
    await poll();
    await health("warning", "原目录");
    rmdirSync(root);
    renameSync(saved, root);
    const file = path.join(realpathSync(root), "same.md");
    let busy = true;
    const injected = vi.fn();
    vi.mocked(readFileSync).mockImplementation((...args) => {
      if (busy && args[0] === file) {
        injected();
        throw Object.assign(new Error("ordinary digest I/O"), { code: "EIO" });
      }
      return disk.readFileSync(...args);
    });
    if (mode === "manual") {
      expect(await call("vault.reindex")).toMatchObject({ completed: false });
    } else await poll();
    expect(injected.mock.calls.length).toBeGreaterThan(0);
    expect(index.rootUnavailable).toBe(true);
    expect(index.query("originalword").hits).toEqual([]);
    await health("warning", "原目录");
    expect(index.searchCacheFailure).toBeUndefined();
    expect(index.searchCleanupPending).toBe(false);
    busy = false;
    if (mode === "manual") expect(await call("vault.reindex")).toMatchObject({ completed: true });
    await poll();
    await health("ok");
    expect(index.query("originalword").hits).toMatchObject([{ path: "same.md" }]);
    expect(disk.readFileSync(file, "utf8")).toBe("originalword");
    expect(readdirSync(path.join(root, ".huhu"))).toEqual(["vault.json"]);
    expect(changes).not.toHaveBeenCalled();
  } finally {
    vi.mocked(readFileSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test.each(["retry", "root-loss"])("S4 恢复交接摘要缺项只告警监听，保留已完成首建 %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-"));
  const root = path.join(dir.path, "vault"),
    saved = path.join(dir.path, "saved");
  mkdirSync(root);
  const writer = await Vault.open(root, { create: true });
  await writer.close();
  writeFileSync(path.join(root, "same.md"), "originalword");
  const vault = await Vault.open(root, { readOnly: true });
  const index = new VaultIndex(root, vault.files);
  const changes = vi.fn();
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
  });
  const { call, health } = controls(vault, index, watcher);
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  const results: boolean[] = [];
  let recovering = false,
    busy = true;
  const injected = vi.fn();
  try {
    await watcher.start(async (snapshot) => {
      const result = await index.build(undefined, snapshot);
      if (recovering) results.push(result);
      return result;
    });
    await health("ok");
    renameSync(root, saved);
    mkdirSync(root);
    await poll();
    await health("warning", "原目录");
    rmdirSync(root);
    renameSync(saved, root);
    const file = path.join(realpathSync(root), "same.md");
    recovering = true;
    vi.mocked(readFileSync).mockImplementation((...args) => {
      if (busy && results.includes(true) && args[0] === file) {
        injected();
        throw Object.assign(new Error("ordinary catch-up I/O"), { code: "EIO" });
      }
      return disk.readFileSync(...args);
    });
    for (let i = 0; i < 2; i++) {
      await poll();
      expect(results).toEqual([true]);
      expect(injected).toHaveBeenCalledTimes(i + 1);
      expect(index.rootUnavailable).toBe(false);
      expect(index.query("originalword").hits).toMatchObject([{ path: "same.md" }]);
      await health("ok", "已索引 1 个文件");
      expect(await call("health.run")).toMatchObject({
        checks: expect.arrayContaining([
          expect.objectContaining({
            id: "watcher",
            status: "warning",
            detail: expect.stringContaining("核实恢复后的文件变化"),
          }),
        ]),
      });
      expect(changes).not.toHaveBeenCalled();
    }
    if (mode === "root-loss") {
      // A new genuine loss invalidates the completed recovery, including its pending hand-off.
      renameSync(root, saved);
      mkdirSync(root);
      await poll();
      await health("warning", "原目录");
      expect(index.rootUnavailable).toBe(true);
      expect(index.query("originalword").hits).toEqual([]);
      expect(await call("health.run")).toMatchObject({
        checks: expect.arrayContaining([
          expect.objectContaining({ id: "watcher", status: "warning", detail: expect.stringContaining("已回退") }),
        ]),
      });
      rmdirSync(root);
      renameSync(saved, root);
    }
    busy = false;
    await poll();
    await health("ok", "已索引 1 个文件");
    expect(await call("health.run")).toMatchObject({
      checks: expect.arrayContaining([
        expect.objectContaining({ id: "watcher", status: "warning", detail: expect.stringContaining("已回退") }),
      ]),
    });
    expect(results).toEqual(mode === "root-loss" ? [true, true] : [true]);
    expect(changes).not.toHaveBeenCalled();
    expect(disk.readFileSync(file, "utf8")).toBe("originalword");
    expect(readdirSync(path.join(root, ".huhu"))).toEqual(["vault.json"]);
  } finally {
    vi.mocked(readFileSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test.each(["once", "persistent"])("S4 正文缺项时索引健康保持告警 %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-"));
  const root = path.join(dir.path, "vault"),
    saved = path.join(dir.path, "saved");
  mkdirSync(root);
  const writer = await Vault.open(root, { create: true });
  await writer.close();
  writeFileSync(path.join(root, "same.md"), "originalword");
  const vault = await Vault.open(root, { readOnly: true });
  const index = new VaultIndex(root, vault.files);
  const { call, health } = controls(vault, index);
  const changes = vi.fn();
  const watcher = new VaultWatcher({
    root,
    readOnlyRoot: vault.files.readOnlyRoot,
    receipts: vault.files.receipts,
    forcePolling: true,
    pollMs: 100_000,
    onChanges: changes,
  });
  const poll = async () => {
    watcher.poll();
    await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const failBody = () =>
    vi.mocked(openSync).mockImplementationOnce(() => {
      throw Object.assign(new Error("body busy"), { code: "EBUSY" });
    });
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    await health("ok");
    renameSync(root, saved);
    mkdirSync(root);
    await poll();
    await health("warning", "原目录");
    rmdirSync(root);
    renameSync(saved, root);
    failBody();
    await poll();
    expect(index.searchIncomplete).toBe(true);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(index.searchCleanupPending).toBe(false);
    await health("warning", "原目录");
    if (mode === "persistent") {
      failBody();
      await poll();
      await poll();
      await health("warning", "原目录");
      failBody();
      expect(await call("vault.reindex")).toMatchObject({ completed: false });
      await health("warning", "原目录");
      expect(await call("vault.reindex")).toMatchObject({ completed: true });
      await health("ok");
    }
    await poll();
    expect(index.searchIncomplete).toBe(false);
    expect(index.query("originalword").hits).toMatchObject([{ path: "same.md" }]);
    await health("ok");
    expect(changes).not.toHaveBeenCalled();
    expect(readdirSync(path.join(root, ".huhu"))).toEqual(["vault.json"]);
  } finally {
    vi.mocked(openSync).mockReset();
    await watcher.close();
    await index.close();
    await vault.close();
  }
});

test("真实原生监听批次失败后健康入口报告未确认错误而不是原生或轮询正常", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-health-watch-failure-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const error = new Error("ordinary watcher publication failed");
  const options: WatcherOptions & {
    prepareChanges?: (changes: FileChange[], current: () => boolean) => Promise<void> | undefined;
  } = {
    root: dir.path,
    receipts: vault.files.receipts,
    onChanges: (changes) => index.applyChanges(changes),
    batchMs: 10,
    prepareChanges: (changes) => (changes.some(({ path }) => path === "actual.md") ? Promise.reject(error) : undefined),
  };
  const watcher = new VaultWatcher(options);
  const { call } = controls(vault, index, watcher);
  try {
    await watcher.start((snapshot) => index.build(undefined, snapshot));
    expect(await call("health.run")).toMatchObject({
      checks: expect.arrayContaining([expect.objectContaining({ id: "watcher", status: "ok" })]),
    });
    writeFileSync(path.join(dir.path, "actual.md"), "ordinary new file");
    await vi.waitFor(() => expect(watcher.mode).toBe("failed"), { timeout: 10000 });
    const report = await call("health.run");
    expect(report).toMatchObject({
      overall: "error",
      checks: expect.arrayContaining([
        expect.objectContaining({
          id: "watcher",
          status: "error",
          detail: "监听批次未确认，请检查索引并重新打开资料库",
        }),
      ]),
    });
    expect(JSON.stringify(report)).not.toContain(error.message);
    await expect(watcher.close()).rejects.toBe(error);
  } finally {
    await watcher.close().catch(() => undefined);
    await index.close();
    await vault.close();
  }
}, 30000);
