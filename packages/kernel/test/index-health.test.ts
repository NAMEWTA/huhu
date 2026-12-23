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
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Vault, VaultIndex, VaultWatcher } from "@huhu/vault";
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
  return { ...fs, openSync: vi.fn(fs.openSync) };
});

function controls(vault: Vault, index: VaultIndex) {
  const registry = new CapabilityRegistry();
  const events = new EventBus(() => vault.id);
  const { root, facade } = createHuhuContext({ registry, events, vault: undefined as never, call: async () => null });
  const plugins = new PluginManager(root, facade, events);
  registerHealthCapabilities(registry, { vault, index, plugins, fileProblems: () => [], watcherMode: () => "native" });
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
