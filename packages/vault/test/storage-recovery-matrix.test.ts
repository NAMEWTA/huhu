import {
  cpSync,
  existsSync,
  openSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import {
  OperationLog,
  SemanticRepository,
  Vault,
  VaultFiles,
  VaultIndex,
  VaultWatcher,
  SystemDeletion,
  SearchIndex,
} from "../src/index.js";

const cache = ".huhu/cache/search.sqlite";
const search = (index: VaultIndex, term: string) =>
  index.query(term, { allow: (p) => p === "a.md" }).hits.map((row) => row.path);
const source = (text: string) => "---\nhuhu: {kind: task, id: task-sample01, schema: 999}\n---\n" + text;
const task = ".huhu/tasks/items/fixture.md";

// Only the persistent corpus can run out of disk space. The private in-memory
// FTS also commits during a rebuild and has its own failure/rollback tests.
function failCorpusCommits() {
  const exec = DatabaseSync.prototype.exec;
  vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
    if (sql === "COMMIT" && this.prepare("SELECT 1 FROM sqlite_schema WHERE name='corpus'").get())
      throw Object.assign(new Error("full"), { code: "ENOSPC" });
    return exec.call(this, sql);
  });
}

test.each(["writable", "read-only", "plain", "EBUSY", "ENOSPC", "interrupted", "restart"])(
  "全文与语义读模型 · %s",
  async (fault) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-fts-"));
    const root = dir.path;
    const file = path.join(root, cache);
    const note = path.join(root, "a.md");
    writeFileSync(note, "firstword");
    writeFileSync(path.join(root, "b.md"), "secretword");
    const readOnly = fault === "read-only" || fault === "plain";
    if (fault !== "plain") {
      const initial = await Vault.open(root, { create: true });
      await initial.close();
    }
    const vault = await Vault.open(root, { readOnly });
    const index = new VaultIndex(root, vault.files);
    const repo = new SemanticRepository(
      vault.files,
      new OperationLog(vault.files, path.join(vault.stateDir, "operations")),
      undefined,
      true,
    );
    let lock: DatabaseSync | undefined;
    try {
      if (readOnly) {
        expect(existsSync(path.join(root, ".huhu/writer.pid"))).toBe(false);
        expect(() => vault.files.assertWritable()).toThrow(expect.objectContaining({ code: "READ_ONLY_VAULT" }));
      }
      if (fault === "plain") {
        expect(repo.list("task")).toEqual([]);
        expect(await index.build()).toBe(true);
        expect(search(index, "firstword")).toEqual(["a.md"]);
        expect(existsSync(path.join(root, ".huhu"))).toBe(false);
        return;
      }
      mkdirSync(path.dirname(path.join(root, task)), { recursive: true });
      writeFileSync(path.join(root, task), source("before"));
      expect(repo.read("task", "task-sample01").readOnly).toBe(true);
      if (fault === "EBUSY") {
        mkdirSync(path.dirname(file), { recursive: true });
        lock = new DatabaseSync(file);
        lock.exec("BEGIN EXCLUSIVE");
      }
      if (fault === "ENOSPC") {
        failCorpusCommits();
      }
      if (fault === "interrupted") {
        for (let i = 0; i < 60; i++) writeFileSync(path.join(root, "file" + i + ".md"), "unfinished");
        const started = index.build();
        index.applyChanges([{ path: "a.md", change: "modified" }]);
        expect(search(index, "firstword")).toEqual([]);
        index.cancel();
        expect(await started).toBe(false);
        expect(index.searchIncomplete).toBe(true);
        expect(index.query("unfinished").hits).toEqual([]);
        const probe = new DatabaseSync(file, { readOnly: true });
        try {
          expect(probe.prepare("SELECT count(*) AS n FROM corpus").get()?.n).toBe(0);
        } finally {
          probe.close();
        }
      }
      expect(await index.build()).toBe(true);
      vi.restoreAllMocks();
      expect(index.searchIncomplete).toBe(false);
      expect(search(index, "firstword")).toEqual(["a.md"]);
      expect(search(index, "secretword")).toEqual([]);
      if (fault === "ENOSPC") {
        expect(index.searchCacheFailure).toMatchObject({ code: "ENOSPC" });
        expect(index.searchCleanupPending).toBe(true);
        expect(persisted(root)).toEqual([]);
        expect(await index.build()).toBe(true);
        expect(index.searchCacheFailure).toBeUndefined();
        expect(index.searchCleanupPending).toBe(false);
        expect(persisted(root)).toContain("a.md");
        expect(search(index, "secretword")).toEqual([]);
      } else if (fault === "EBUSY") expect(index.searchCacheFailure).toBeDefined();
      else expect(index.searchCacheFailure).toBeUndefined();
      expect(existsSync(file)).toBe(!readOnly);
      writeFileSync(path.join(root, task), source("after"));
      repo.invalidatePaths([task]);
      expect(repo.list("task")[0]?.body).toContain("after");
      if (fault === "writable") {
        renameSync(note, path.join(root, "renamed.md"));
        index.applyChanges([{ from: "a.md", path: "renamed.md", change: "renamed" }]);
        expect(index.query("firstword").hits).toMatchObject([{ path: "renamed.md" }]);
        rmSync(path.join(root, "renamed.md"));
        expect(index.refreshPaths(["renamed.md"]).size).toBe(0);
        expect(index.query("firstword").hits).toEqual([]);
        const db = new DatabaseSync(file, { readOnly: true });
        try {
          expect(db.prepare("SELECT path FROM corpus WHERE terms LIKE '%firstword%'").all()).toEqual([]);
          expect(index.clearSearch()).toBe(true);
          expect(db.prepare("SELECT count(*) AS n FROM corpus").get()?.n).toBe(0);
        } finally {
          db.close();
        }
        expect(readFileSync(path.join(root, task), "utf8")).toContain("after");
      }
      if (fault === "restart") {
        await index.close();
        const fixed = new Date("2026-01-01T00:00:00Z");
        utimesSync(note, fixed, fixed);
        const before = statSync(note);
        writeFileSync(note, "otherword");
        utimesSync(note, before.atime, before.mtime);
        expect(statSync(note)).toMatchObject({ size: before.size, mtimeMs: before.mtimeMs });
        const reopened = new VaultIndex(root, vault.files);
        try {
          const pending = reopened.build();
          expect(reopened.searchIncomplete).toBe(true);
          expect(search(reopened, "firstword")).toEqual([]);
          await pending;
          expect(search(reopened, "firstword")).toEqual([]);
          expect(search(reopened, "otherword")).toEqual(["a.md"]);
          expect(reopened.searchCacheFailure).toBeUndefined();
        } finally {
          await reopened.close();
        }
      }
    } finally {
      vi.restoreAllMocks();
      lock?.close();
      await index.close();
      await vault.close();
    }
  },
);

test("换库、损坏及不可用的缓存不能发布旧语料或写到链接目标", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-corpus-"));
  const elsewhere = path.join(dir.path, "outside");
  mkdirSync(elsewhere);
  const root = path.join(dir.path, "root");
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  const file = path.join(root, cache);
  const link = path.dirname(file);
  const files = new VaultFiles(root);
  for (const fault of ["linked", "corrupt", "valid", "copy"]) {
    if (fault === "linked") symlinkSync(elsewhere, link, process.platform === "win32" ? "junction" : "dir");
    if (fault === "corrupt") {
      rmSync(link);
      mkdirSync(link);
      writeFileSync(file, "bad sqlite");
    }
    if (fault === "valid") rmSync(file);
    writeFileSync(path.join(root, "a.md"), fault === "copy" ? "fresh" : "previous");
    const index = new VaultIndex(root, files);
    try {
      await index.build();
      expect(Boolean(index.searchCacheFailure)).toBe(fault === "linked" || fault === "corrupt");
      expect(existsSync(path.join(elsewhere, "search.sqlite"))).toBe(false);
      expect(search(index, "previous")).toEqual(fault === "copy" ? [] : ["a.md"]);
    } finally {
      await index.close();
    }
  }
});

test("写入前同名目录换成库外符号链接，即使目标字节相同也必须拒绝", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-realpath-"));
  const root = path.join(dir.path, "vault");
  const target = path.join(dir.path, "outside");
  const folder = path.join(root, "notes");
  for (const name of [folder, target]) {
    mkdirSync(name, { recursive: true });
    writeFileSync(path.join(name, "same.md"), "original");
  }
  const files = new VaultFiles(root);
  const rel = "notes/same.md";
  const before = files.read(rel)!;
  renameSync(folder, path.join(root, "old"));
  symlinkSync(target, folder, process.platform === "win32" ? "junction" : "dir");
  await expect(files.write(rel, Buffer.from("denied"), { expectedVersion: before.version })).rejects.toMatchObject({
    code: "PATH_OUTSIDE_VAULT",
  });
  expect(readFileSync(path.join(target, "same.md"), "utf8")).toBe("original");
});

test("核验未改语料不重写，墓碑清除缓存并阻止旧文件填回，同 ID 副本重开只认所在库", async () => {
  using first = mkdtempDisposableSync(path.join(tmpdir(), "huhu-cache-original-"));
  using copy = mkdtempDisposableSync(path.join(tmpdir(), "huhu-cache-copy-"));
  const vault = await Vault.open(first.path, { create: true });
  const index = new VaultIndex(first.path, vault.files);
  writeFileSync(path.join(first.path, "a.md"), "retained");
  writeFileSync(path.join(first.path, "b.md"), "forgotten");
  try {
    await index.build();
    const observer = new DatabaseSync(path.join(first.path, cache), { readOnly: true });
    try {
      const generation = () => observer.prepare("PRAGMA data_version").get()?.data_version;
      const before = generation();
      await index.reindex();
      expect(generation()).toBe(before);
      const cached = () =>
        observer
          .prepare("SELECT path FROM corpus ORDER BY path")
          .all()
          .map((row) => row.path);
      expect(cached()).toEqual(["a.md", "b.md"]);
      expect(index.query("forgotten", { allow: (p) => p === "b.md" }).hits).toHaveLength(1);
      index.invalidateVisibility(new Set(["b.md"]));
      expect(cached()).toEqual(["a.md"]);
      expect(index.query("forgotten").hits).toEqual([]);
      index.refreshPaths(["a.md", "b.md"]);
      expect(cached()).toEqual(["a.md"]);
      expect(index.query("forgotten", { allow: () => true }).hits).toEqual([]);
      await index.reindex();
      expect(cached()).toEqual(["a.md"]);
      expect(index.query("forgotten").hits).toEqual([]);
      writeFileSync(path.join(first.path, "b.md"), "restored");
      index.invalidateVisibility(new Set());
      expect(index.query("forgotten").hits).toEqual([]);
      expect(index.query("restored").hits).toMatchObject([{ path: "b.md" }]);
      expect(cached()).toEqual(["a.md", "b.md"]);
    } finally {
      observer.close();
    }
  } finally {
    await index.close();
    await vault.close();
  }
  cpSync(path.join(first.path, ".huhu"), path.join(copy.path, ".huhu"), { recursive: true });
  writeFileSync(path.join(copy.path, "a.md"), "replaced");
  const other = await Vault.open(copy.path);
  const restored = new VaultIndex(copy.path, other.files);
  try {
    expect(other.id).toBe(vault.id);
    await restored.build();
    expect(search(restored, "retained")).toEqual([]);
    expect(search(restored, "replaced")).toEqual(["a.md"]);
    expect(restored.searchCacheFailure).toBeUndefined();
  } finally {
    await restored.close();
    await other.close();
  }
});

function persisted(root: string) {
  const db = new DatabaseSync(path.join(root, cache), { readOnly: true });
  try {
    return db
      .prepare("SELECT path FROM corpus ORDER BY path")
      .all()
      .map((row) => row.path);
  } finally {
    db.close();
  }
}

test("重开后首建前刷新已删除投影，打开磁盘库失败时必须按原路径重试", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-purge-open-"));
  const root = dir.path;
  const vault = await Vault.open(root, { create: true });
  try {
    writeFileSync(path.join(root, "gone.md"), "gone");
    const initial = new VaultIndex(root, vault.files);
    try {
      await initial.build();
    } finally {
      await initial.close();
    }
    rmSync(path.join(root, "gone.md"));
    const index = new VaultIndex(root, vault.files);
    try {
      const holder = new DatabaseSync(path.join(root, cache));
      try {
        holder.exec("BEGIN EXCLUSIVE");
        expect(index.refreshPaths(["gone.md"])).toEqual(new Set(["gone.md"]));
        expect(index.searchCleanupPending).toBe(true);
        expect(index.searchCacheFailure).toBeDefined();
      } finally {
        holder.close();
      }
      expect(persisted(root)).toContain("gone.md");
      expect(index.refreshPaths(["gone.md"])).toEqual(new Set());
      expect(index.searchCleanupPending).toBe(false);
      expect(persisted(root)).not.toContain("gone.md");
    } finally {
      await index.close();
    }
  } finally {
    await vault.close();
  }
});

test.each(["cancel", "EBUSY", "ENOSPC", "restart"])(
  "重建与撤回交错，必须从独立连接确认删除 · %s",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-purge-"));
    const root = dir.path;
    const vault = await Vault.open(root, { create: true });
    const index = new VaultIndex(root, vault.files);
    const withdrawn = new Set(["a.md"]);
    for (let i = 0; i < 55; i++) writeFileSync(path.join(root, "f" + i + ".md"), "other");
    writeFileSync(path.join(root, "a.md"), "withdrawnterm");
    let holder: DatabaseSync | undefined;
    try {
      await index.build();
      expect(persisted(root)).toContain("a.md");
      if (mode === "cancel") {
        const pending = index.reindex();
        expect(index.indexing).toBe(true);
        expect(index.invalidateVisibility(withdrawn)).toBe(true);
        expect(index.refreshPaths([...withdrawn])).toEqual(new Set());
        index.cancel();
        expect(await pending).toBe(false);
        expect(persisted(root)).not.toContain("a.md");
      } else {
        if (mode === "ENOSPC") {
          failCorpusCommits();
        } else {
          holder = new DatabaseSync(path.join(root, cache));
          holder.exec("BEGIN IMMEDIATE");
        }
        expect(index.invalidateVisibility(withdrawn)).toBe(false);
        expect(index.searchCleanupPending).toBe(true);
        expect(index.refreshPaths([...withdrawn])).toEqual(withdrawn);
        expect(index.query("withdrawnterm").hits).toEqual([]);
        expect(() => index.clearSearch()).toThrow(retryClear);
        expect(index.query("withdrawnterm").hits).toEqual([]);
        expect(index.searchCacheFailure).toBeDefined();
        expect(persisted(root)).toContain("a.md");
        holder?.close();
        holder = undefined;
        vi.restoreAllMocks();
        if (mode !== "restart") {
          expect(index.invalidateVisibility(withdrawn)).toBe(true);
          expect(index.refreshPaths([...withdrawn])).toEqual(new Set());
          expect(persisted(root)).not.toContain("a.md");
          expect(index.clearSearch()).toBe(true);
          expect(persisted(root)).toEqual([]);
          expect(index.searchCleanupPending).toBe(false);
        }
      }
    } finally {
      vi.restoreAllMocks();
      holder?.close();
      await index.close();
      await vault.close();
    }
    const reopened = await Vault.open(root);
    const rebuilt = new VaultIndex(root, reopened.files);
    try {
      expect(rebuilt.invalidateVisibility(withdrawn)).toBe(true);
      expect(persisted(root)).not.toContain("a.md");
      expect(await rebuilt.build()).toBe(true);
      expect(rebuilt.query("withdrawnterm").hits).toEqual([]);
      expect(persisted(root)).not.toContain("a.md");
    } finally {
      await rebuilt.close();
      await reopened.close();
    }
  },
  30000,
);

test("撤回首行再恢复只改变成员资格，主库与分区的同分截断保持原快照顺序", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-rank-"));
  const files = new VaultFiles(dir.path);
  const index = new VaultIndex(dir.path, files);
  const paths = ["a.md", "b.md", "c.md"];
  for (const name of paths) writeFileSync(files.abs(name), "# common\nsame");
  try {
    await index.build();
    for (const rebuild of [false, true]) {
      index.invalidateVisibility(new Set(["a.md"]));
      expect(index.query("common", { limit: 1 }).hits[0]?.path).toBe("b.md");
      if (rebuild) await index.reindex();
      index.invalidateVisibility(new Set());
      // 恢复后同一版文件也可能再收到监听刷新。
      if (rebuild) index.refreshPaths(["a.md"]);
      for (const count of [2, 3]) {
        const clean = new SearchIndex();
        const allow = (name: string) => paths.slice(0, count).includes(name);
        try {
          for (const name of paths.filter(allow))
            clean.upsert({ path: name, title: "common", kind: "note", body: "# common\nsame", tags: "" });
          for (const limit of [1, 2, 4]) {
            expect(index.query("common", { allow, limit }).hits).toStrictEqual(clean.query("common", { limit }));
            if (count === 3)
              expect(index.query("common", { limit }).hits).toStrictEqual(clean.query("common", { limit }));
          }
        } finally {
          clean.close();
        }
      }
    }
  } finally {
    await index.close();
  }
});

test("监听仓储在事务各阶段重核读集，回滚后不沿用中间诊断，移目录和降级后可整库重开", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-model-watch-"));
  const root = dir.path;
  const vault = await Vault.open(root, { create: true });
  const { files } = vault;
  const ops = new OperationLog(files, path.join(vault.stateDir, "operations"));
  const folder = path.posix.dirname(task);
  const neighbor = folder + "/other.md";
  const body = (text: string) => source(text).replace("task-sample01", "task-sample02");
  mkdirSync(files.abs(folder), { recursive: true });
  writeFileSync(files.abs(task), source("old"));
  writeFileSync(files.abs(neighbor), body("neighbor"));
  const repo = new SemanticRepository(files, ops, undefined, true);
  const get = () => repo.read("task", "task-sample01");
  const prior = get();
  const checks: string[] = [];
  const unsubscribe = files.receipts.onRemoval((path) => repo.invalidatePaths([path]));
  const watcher = new VaultWatcher({
    root,
    receipts: files.receipts,
    forcePolling: true,
    onChanges: (changes) => repo.invalidatePaths(changes.flatMap((c) => [c.path, c.from ?? c.path])),
    onDirChanges: (paths) => repo.invalidatePaths(paths),
    onDegraded: () => repo.onWatchDegraded(),
  });
  try {
    writeFileSync(files.abs(neighbor), body("edited"));
    await expect(
      ops.run(
        "pending",
        "fixture",
        [{ action: "write", path: task, expectedVersion: prior.version, bytes: Buffer.from(source("temporary")) }],
        {
          beforeCommit() {
            expect(repo.read("task", "task-sample02").body).toContain("edited");
            checks.push("before");
          },
          beforeFinalize() {
            expect(get().body).toContain("temporary");
            writeFileSync(files.abs(neighbor), "---\na: [\n---\n");
            expect(repo.problemList()).toMatchObject([{ path: neighbor, code: "BAD_YAML" }]);
            writeFileSync(files.abs(neighbor), body("final"));
            checks.push("after");
            throw new Error("abort");
          },
        },
      ),
    ).rejects.toMatchObject({ details: { state: "rolled_back" } });
    expect(checks).toEqual(["before", "after"]);
    expect(get()).toEqual(prior);
    expect(repo.problemList()).toEqual([]);
    const deletion = new SystemDeletion(files, async () => {
      renameSync(files.abs(task), files.abs(folder + "/moved.md"));
      return true;
    });
    await deletion.remove(task, { owner: "desktop", expectedVersion: prior.version });
    expect(get().path).toBe(folder + "/moved.md");
    await watcher.start();
    expect(watcher.mode).toBe("polling");
    renameSync(files.abs(folder), files.abs(folder + "-away"));
    expect(repo.list("task")).toEqual([]);
    watcher.poll();
    renameSync(files.abs(folder + "-away"), files.abs(folder));
    watcher.poll();
    expect(repo.list("task")).toHaveLength(2);
  } finally {
    unsubscribe();
    await watcher.close();
    await vault.close();
  }
  const reopened = await Vault.open(root);
  try {
    const fresh = new SemanticRepository(
      reopened.files,
      new OperationLog(reopened.files, path.join(reopened.stateDir, "operations")),
      undefined,
      true,
    );
    expect(fresh.read("task", "task-sample01").body).toContain("old");
    expect(fresh.read("task", "task-sample02").body).toContain("final");
    expect(fresh.problemList()).toEqual([]);
  } finally {
    await reopened.close();
  }
});

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, openSync: vi.fn(fs.openSync) };
});

const retryClear = expect.objectContaining({
  code: "WRITE_PARTIAL",
  retryable: true,
  details: { reason: "SEARCH_CACHE_CLEAR_FAILED" },
});
test.each(["refresh", "empty", "withdraw", "reopen", "known"])("待清义务独立于连接和当前集合 %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-purge-state-"));
  const root = dir.path;
  const files = new VaultFiles(root);
  let index = new VaultIndex(root, files);
  for (const name of ["a.md", "b.md"]) writeFileSync(files.abs(name), name === "a.md" ? "oldneedle" : "neighbor");
  let holder: DatabaseSync | undefined;
  try {
    await index.build();
    holder = new DatabaseSync(files.abs(cache));
    holder.exec("BEGIN IMMEDIATE");
    const known = mode === "known";
    expect(index.invalidateVisibility(known ? new Set(["a.md"]) : null)).toBe(false);
    expect(index.searchCleanupPending).toBe(true);
    expect(index.searchCacheFailure).toBeDefined();
    expect(persisted(root)).toEqual(["a.md", "b.md"]);
    expect(index.refreshPaths(["b.md"])).toEqual(new Set(["b.md"]));
    expect(index.invalidateVisibility()).toBe(false);
    expect(() => index.refreshPaths([])).toThrow(retryClear);
    if (known) {
      expect(index.query("oldneedle").hits).toEqual([]);
      writeFileSync(files.abs("a.md"), "freshneedle");
      expect(index.invalidateVisibility(new Set(["b.md"]))).toBe(false);
      expect(index.query("freshneedle").hits).toEqual([]);
      expect(index.query("neighbor").hits).toEqual([]);
    } else {
      expect(() => index.query("oldneedle", { allow: () => true })).toThrow(
        expect.objectContaining({ code: "NOT_FOUND" }),
      );
      if (mode === "empty") expect(index.invalidateVisibility(new Set())).toBe(false);
      if (mode === "reopen") {
        await index.close();
        index = new VaultIndex(root, files);
        index.invalidateVisibility(new Set());
        expect(await index.build()).toBe(true);
        expect(index.searchCleanupPending).toBe(true);
        expect(index.refreshPaths(["b.md"])).toEqual(new Set(["b.md"]));
      }
    }
    expect(persisted(root)).toEqual(["a.md", "b.md"]);
    holder.close();
    holder = undefined;
    if (known) {
      expect(index.invalidateVisibility(new Set(["b.md"]))).toBe(true);
      expect(index.query("freshneedle").hits).toHaveLength(1);
      expect(index.query("oldneedle").hits).toEqual([]);
      expect(persisted(root)).toEqual(["a.md"]);
    } else if (mode === "refresh" || mode === "reopen") {
      expect(index.refreshPaths(["a.md"])).toEqual(new Set());
      expect(persisted(root)).toEqual(mode === "refresh" ? [] : ["a.md"]);
      if (mode === "refresh") {
        index.applyChanges([{ path: "b.md", change: "modified" }]);
        expect(persisted(root)).toEqual([]);
        expect(index.invalidateVisibility(new Set())).toBe(true);
        expect(index.refreshPaths(["a.md"])).toEqual(new Set());
        expect(persisted(root)).toEqual(["a.md"]);
      }
    } else {
      expect(index.invalidateVisibility(mode === "withdraw" ? new Set(["a.md"]) : new Set())).toBe(true);
      expect(persisted(root)).toEqual([]);
    }
    expect(index.searchCacheFailure).toBeUndefined();
    expect(index.searchCleanupPending).toBe(false);
  } finally {
    holder?.close();
    await index.close();
  }
});
test.each(["delete", "confirm", "manual", "commit"])("待清义务 删除与提交后核对故障 %s", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-confirm-"));
  const files = new VaultFiles(dir.path);
  const index = new VaultIndex(dir.path, files);
  writeFileSync(files.abs("a.md"), "needle");
  try {
    await index.build();
    const token = index.searchGeneration;
    const hits = index.query("needle", { allow: () => true });
    const exec = DatabaseSync.prototype.exec;
    const prepare = DatabaseSync.prototype.prepare;
    let committed = false;
    vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
      if ((mode === "delete" && sql === "DELETE FROM corpus") || (mode === "commit" && sql === "COMMIT"))
        throw new Error("private path EIO");
      const result = exec.call(this, sql);
      if (sql === "COMMIT") committed = true;
      return result;
    });
    vi.spyOn(DatabaseSync.prototype, "prepare").mockImplementation(function (this: DatabaseSync, sql: string) {
      if (committed && sql.includes("SELECT 1 FROM corpus")) throw new Error("private path EIO");
      return prepare.call(this, sql);
    });
    const manual = mode === "manual" || mode === "commit";
    if (manual) {
      expect(() => index.clearSearch()).toThrow(retryClear);
      expect(index.searchGeneration).toBe(token);
      expect(index.searchIncomplete).toBe(false);
      expect(index.query("needle", { allow: () => true })).toStrictEqual(hits);
    } else expect(index.invalidateVisibility(null)).toBe(false);
    vi.restoreAllMocks();
    expect(index.searchCleanupPending).toBe(true);
    expect(index.searchCacheFailure).toBeDefined();
    expect(persisted(dir.path)).toEqual(mode === "delete" || mode === "commit" ? ["a.md"] : []);
    if (manual) expect(index.clearSearch()).toBe(true);
    else expect(index.invalidateVisibility(new Set())).toBe(true);
    expect(persisted(dir.path)).toEqual([]);
    expect(index.searchCleanupPending).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
  } finally {
    vi.restoreAllMocks();
    await index.close();
  }
  expect(() => index.clearSearch()).toThrow(expect.objectContaining({ code: "ENGINE_CLOSING" }));
});
test("待清义务 重建中的存活投影不可提前确认，目录移除及同名恢复按最终状态对账", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-current-"));
  const files = new VaultFiles(dir.path);
  const index = new VaultIndex(dir.path, files);
  mkdirSync(files.abs("folder"));
  for (let i = 0; i < 55; i++) writeFileSync(files.abs("folder/f" + i + ".md"), "old");
  const rel = "folder/f0.md";
  try {
    await index.build();
    const building = index.reindex();
    expect(index.clearSearch()).toBe(false);
    writeFileSync(files.abs(rel), "replacement");
    expect(index.refreshPaths([rel])).toEqual(new Set([rel]));
    expect(index.indexing).toBe(true);
    index.cancel();
    expect(await building).toBe(false);
    const terms = () => {
      const db = new DatabaseSync(files.abs(cache), { readOnly: true });
      try {
        return db.prepare("SELECT terms FROM corpus WHERE path=?").get(rel)?.terms;
      } finally {
        db.close();
      }
    };
    expect(terms()).toContain("old");
    expect(index.query("replacement").hits.map((hit) => hit.path)).toEqual([rel]);
    expect(index.query("old").hits.some((hit) => hit.path === rel)).toBe(false);
    expect(index.searchCleanupPending).toBe(false);
    expect(index.searchCacheFailure).toBeDefined();
    expect(index.refreshPaths([rel])).toEqual(new Set());
    expect(index.searchCacheFailure).toBeUndefined();
    expect(terms()).toContain("replacement");
    const pending = index.reindex();
    expect(index.invalidateVisibility(null)).toBe(true);
    expect(await pending).toBe(false);
    expect(persisted(dir.path)).toEqual([]);
    expect(index.invalidateVisibility(new Set())).toBe(true);
    await index.reindex();
    const holder = new DatabaseSync(files.abs(cache));
    try {
      holder.exec("BEGIN IMMEDIATE");
      renameSync(files.abs("folder"), files.abs("away"));
      expect(index.refreshPaths(["folder"])).toContain("folder");
      expect(index.searchCleanupPending).toBe(true);
      expect(persisted(dir.path)).toHaveLength(55);
    } finally {
      holder.close();
    }
    mkdirSync(files.abs("folder"));
    writeFileSync(files.abs(rel), "newword");
    index.applyChanges([
      { path: rel, change: "deleted" },
      { path: rel, change: "created" },
    ]);
    expect(persisted(dir.path)).toEqual([rel]);
    expect(terms()).toContain("newword");
    expect(index.searchCleanupPending).toBe(false);
  } finally {
    await index.close();
  }
});

test.each([false, true])(
  "恢复读失败保留待恢复路径，再次提交相同快照只使用新内容（中间取消重建 %s）",
  async (cancel) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-retry-restore-"));
    const files = new VaultFiles(dir.path);
    const index = new VaultIndex(dir.path, files);
    const file = files.abs("a.md");
    writeFileSync(file, "oldword");
    try {
      await index.build();
      expect(index.invalidateVisibility(new Set(["a.md"]))).toBe(true);
      expect(persisted(dir.path)).toEqual([]);
      writeFileSync(file, "newword");
      // 临时无法核实文件时，不能回填旧词表。
      const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
      vi.mocked(openSync).mockImplementation((p, ...args) => {
        if (p === file) throw Object.assign(new Error("read failed"), { code: "EIO" });
        return disk.openSync(p, ...args);
      });
      try {
        expect(index.invalidateVisibility(new Set())).toBe(false);
      } finally {
        vi.mocked(openSync).mockReset();
      }
      expect(index.query("oldword").hits).toEqual([]);
      expect(persisted(dir.path)).toEqual([]);
      if (cancel) {
        vi.mocked(openSync).mockImplementation((p, ...args) => {
          if (p === file) index.cancel();
          return disk.openSync(p, ...args);
        });
        try {
          expect(await index.reindex()).toBe(false);
        } finally {
          vi.mocked(openSync).mockReset();
        }
        expect(persisted(dir.path)).toEqual([]);
      }
      expect(index.invalidateVisibility(new Set())).toBe(true);
      expect(index.query("newword").hits).toHaveLength(1);
      expect(persisted(dir.path)).toEqual(["a.md"]);
    } finally {
      await index.close();
    }
  },
);

test("清除已确认后旧库释放异常不掩盖成功，诊断可读", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-retire-"));
  const files = new VaultFiles(dir.path);
  const index = new VaultIndex(dir.path, files);
  writeFileSync(files.abs("a.md"), "oldword");
  try {
    await index.build();
    const previous = index.searchGeneration;
    const close = DatabaseSync.prototype.close;
    const error = new Error("close failed");
    const spy = vi.spyOn(DatabaseSync.prototype, "close").mockImplementationOnce(function (this: DatabaseSync) {
      close.call(this);
      throw error;
    });
    try {
      expect(index.clearSearch()).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(index.searchGeneration).not.toBe(previous);
    expect(index.searchCacheFailure).toBe(error);
    expect(index.query("oldword").hits).toEqual([]);
    expect(persisted(dir.path)).toEqual([]);
  } finally {
    await index.close();
  }
});

test("重开未知快照在锁忙和重建后依然阻断写回，核实前的刷新不得遗漏其他旧行", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-reopen-unknown-"));
  const files = new VaultFiles(dir.path);
  for (const name of ["a.md", "b.md"]) writeFileSync(files.abs(name), "oldword");
  const initial = new VaultIndex(dir.path, files);
  try {
    await initial.build();
  } finally {
    await initial.close();
  }
  const reopened = new VaultIndex(dir.path, files);
  const holder = new DatabaseSync(files.abs(cache));
  try {
    holder.exec("BEGIN IMMEDIATE");
    expect(reopened.invalidateVisibility(null)).toBe(false);
    expect(await reopened.build()).toBe(true);
    expect(reopened.searchCleanupPending).toBe(true);
    expect(reopened.searchCacheFailure).toBeDefined();
    expect(() => reopened.query("oldword", { allow: () => true })).toThrow(
      expect.objectContaining({ code: "NOT_FOUND" }),
    );
    expect(persisted(dir.path)).toEqual(["a.md", "b.md"]);
    holder.exec("ROLLBACK");
    expect(reopened.refreshPaths(["a.md"])).toEqual(new Set());
    expect(persisted(dir.path)).toEqual([]);
    expect(reopened.searchCleanupPending).toBe(false);
    expect(reopened.searchCacheFailure).toBeUndefined();
    expect(await reopened.reindex()).toBe(true);
    expect(persisted(dir.path)).toEqual([]);
  } finally {
    holder.close();
    await reopened.close();
  }
});

test("重开首建前刷新存活文件，先清未对账旧行再保留后续新行", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-prebuild-"));
  const files = new VaultFiles(dir.path);
  for (const p of ["a.md", "gone.md"]) writeFileSync(files.abs(p), "oldword");
  const initial = new VaultIndex(dir.path, files);
  try {
    await initial.build();
  } finally {
    await initial.close();
  }
  rmSync(files.abs("gone.md"));
  writeFileSync(files.abs("a.md"), "newword");
  const index = new VaultIndex(dir.path, files);
  const holder = new DatabaseSync(files.abs(cache));
  try {
    holder.exec("BEGIN IMMEDIATE");
    expect(index.refreshPaths(["a.md"])).toEqual(new Set(["a.md"]));
    expect(persisted(dir.path)).toEqual(["a.md", "gone.md"]);
    expect(index.searchCleanupPending).toBe(true);
    holder.exec("ROLLBACK");
    expect(index.refreshPaths(["a.md"])).toEqual(new Set());
    expect(persisted(dir.path)).toEqual(["a.md"]);
    expect(index.searchCleanupPending).toBe(false);
    writeFileSync(files.abs("b.md"), "nextword");
    expect(index.refreshPaths(["b.md"])).toEqual(new Set());
    expect(persisted(dir.path)).toEqual(["a.md", "b.md"]);
  } finally {
    holder.close();
    await index.close();
  }
});

test.each(["build", "watch", "refresh"])("S4 %s 快照后祖先目录改为库外链接，禁止读取或保存库外正文", async (mode) => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-parent-swap-"));
  const root = path.join(dir.path, "vault");
  const parent = path.join(root, "group");
  const saved = path.join(dir.path, "original");
  const outside = path.join(dir.path, "outside");
  const rel = "group/nested/same.md";
  const abs = path.join(root, rel);
  for (const base of [parent, outside]) mkdirSync(path.join(base, "nested"), { recursive: true });
  writeFileSync(abs, "insideword");
  writeFileSync(path.join(outside, "nested", "same.md"), "# outsidetitle\noutsideword");
  const index = new VaultIndex(root, new VaultFiles(root));
  try {
    const building = index.build();
    if (mode !== "build") {
      expect(await building).toBe(true);
      expect(persisted(root)).toEqual([rel]);
    }
    renameSync(parent, saved);
    symlinkSync(outside, parent, process.platform === "win32" ? "junction" : "dir");
    vi.mocked(openSync).mockClear();
    if (mode === "build") expect(await building).toBe(true);
    else if (mode === "watch") index.applyChanges([{ change: "modified", path: rel }]);
    else expect(index.refreshPaths([rel])).toEqual(new Set([rel]));
    expect(vi.mocked(openSync).mock.calls.filter(([file]) => file === abs)).toEqual([]);
    expect(index.query("outsideword").hits).toEqual([]);
    expect(index.query("outsidetitle").hits).toEqual([]);
    expect(index.query("insideword").hits).toEqual([]);
    expect(index.counts().notes).toBe(0);
    expect(persisted(root)).toEqual([]);
    rmSync(parent);
    renameSync(saved, parent);
    expect(await index.reindex()).toBe(true);
    expect(index.query("insideword").hits).toHaveLength(1);
    expect(persisted(root)).toEqual([rel]);
  } finally {
    await index.close();
  }
});

test("S8 取消只记录尚未提交的实际变化，失败重试与提前删除按路径核销", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-settle-"));
  const files = new VaultFiles(dir.path);
  const index = new VaultIndex(dir.path, files);
  const rel = "f0.md";
  for (let i = 0; i < 55; i++) writeFileSync(files.abs("f" + i + ".md"), "original");
  let lock: DatabaseSync | undefined;
  try {
    expect(await index.build()).toBe(true);
    const idle = index.reindex();
    index.cancel();
    expect(await idle).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
    const update = (text: string) => {
      writeFileSync(files.abs(rel), text);
      index.applyChanges([{ path: rel, change: "modified" }]);
    };
    const reverted = index.reindex();
    update("changed");
    update("original");
    index.cancel();
    expect(await reverted).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
    const pending = index.reindex();
    update("newword");
    update("newword");
    index.cancel();
    expect(await pending).toBe(false);
    expect(index.searchCacheFailure).toBeDefined();
    lock = new DatabaseSync(files.abs(cache));
    lock.exec("BEGIN IMMEDIATE");
    expect(index.refreshPaths([rel])).toEqual(new Set([rel]));
    expect(index.searchCacheFailure).toBeDefined();
    lock.exec("ROLLBACK");
    const again = index.reindex();
    index.cancel();
    expect(await again).toBe(false);
    expect(index.searchCacheFailure).toBeDefined();
    expect(index.refreshPaths([rel])).toEqual(new Set());
    expect(index.searchCacheFailure).toBeUndefined();
    expect(lock.prepare("SELECT terms FROM corpus WHERE path=?").get(rel)?.terms).toContain("newword");
    const removed = index.reindex();
    update("last");
    rmSync(files.abs(rel));
    index.applyChanges([{ path: rel, change: "deleted" }]);
    expect(await removed).toBe(false);
    expect(index.searchCleanupPending).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(persisted(dir.path)).not.toContain(rel);
  } finally {
    lock?.close();
    await index.close();
  }
});
