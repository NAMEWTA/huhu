import { lstatSync, mkdirSync, mkdtempDisposableSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { searchFileKey, SearchIndex, Vault, VaultIndex, type FileChange, type SearchDoc } from "../src/index.js";

const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
const original = { path: "seed.md", title: "seed", kind: "note", body: "batchcommon originalmarker\n", tags: "" };
const docs: SearchDoc[] = Array.from({ length: 64 }, (_, i) => {
  const title = `doc${String(i).padStart(3, "0")}`;
  return {
    path: `new/${title}.md`,
    title,
    kind: "note",
    body: `batchcommon marker${title} [[seed]]\n`,
    tags: i === 0 ? "private-stage" : "",
  };
});
const changes: FileChange[] = docs.map(({ path }) => ({ path, change: "created" }));
const cacheRows = (root: string) => {
  const db = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
  try {
    return db
      .prepare("SELECT path FROM corpus ORDER BY path")
      .all()
      .map((row) => row.path);
  } finally {
    db.close();
  }
};
async function fixture(root: string) {
  writeFileSync(path.join(root, original.path), original.body);
  const vault = await Vault.open(root, { create: true });
  const index = new VaultIndex(root, vault.files);
  try {
    expect(await index.build()).toBe(true);
    mkdirSync(path.join(root, "new"));
    for (const doc of docs)
      writeFileSync(path.join(root, doc.path), doc.tags ? `---\ntags: [${doc.tags}]\n---\n${doc.body}` : doc.body);
    const prepare = (
      index as VaultIndex & {
        prepareWatchChanges?: (
          batch: FileChange[],
          current: () => boolean,
          beforeApply: () => void,
        ) => Promise<void> | undefined;
      }
    ).prepareWatchChanges;
    expect(prepare).toBeTypeOf("function");
    if (!prepare) throw new Error("未实现私有监听候选");
    return { index, vault, prepare: prepare.bind(index) };
  } catch (error) {
    await index.close();
    await vault.close();
    throw error;
  }
}

test("准备中的普通新文件没有半批树、笔记、持久索引或排名；一次确认后整批同代可见", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-"));
  const { index, vault, prepare } = await fixture(dir.path);
  const old = new SearchIndex();
  const full = new SearchIndex();
  old.upsert(original);
  for (const doc of [original, ...docs]) full.upsert(doc);
  const fallback = vi.spyOn(index, "applyChanges");
  try {
    const generation = index.searchGeneration;
    const checkOld = () => {
      expect(index.query("batchcommon", { limit: 100, allow: () => true })).toEqual({
        indexing: true,
        hits: old.query("batchcommon", { limit: 100 }),
      });
      expect(index.entries("new")).toEqual([]);
      expect(index.tagsOf(docs[0]!.path)).toEqual([]);
      expect(index.backlinks(original.path)).toEqual([]);
      expect(index.searchGeneration).toBe(generation);
      expect(cacheRows(dir.path)).toEqual([original.path]);
    };
    const before = vi.fn(checkOld);
    const pending = prepare(changes, () => true, before);
    expect(pending).toBeInstanceOf(Promise);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    let settled = false;
    const finished = pending.then(() => {
      settled = true;
    });
    checkOld();
    await turn();
    // The first actual staged slice has had time to read/process ordinary
    // files; a distinct later event loop turn still sees only the old generation.
    expect(settled).toBe(false);
    checkOld();
    let observations = 1;
    while (!settled) {
      await Promise.race([finished, turn()]);
      if (!settled) {
        checkOld();
        observations++;
      }
    }
    await finished;
    expect(observations).toBeGreaterThan(0);
    expect(before).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
    expect(index.searchGeneration).not.toBe(generation);
    expect(index.query("batchcommon", { limit: 100, allow: () => true })).toEqual({
      indexing: false,
      hits: full.query("batchcommon", { limit: 100 }),
    });
    expect(
      index
        .entries("new")
        .filter((entry) => entry.type === "file")
        .map((entry) => entry.path),
    ).toEqual(docs.map((doc) => doc.path));
    expect(index.tagsOf(docs[0]!.path)).toEqual(["private-stage"]);
    expect(index.backlinks(original.path)).toHaveLength(docs.length);
    expect(cacheRows(dir.path)).toEqual([original.path, ...docs.map((doc) => doc.path)].sort());
    for (const { path: relative } of docs) {
      const stat = lstatSync(path.join(dir.path, relative), { bigint: true });
      expect(index.confirmedSearchFileKey(relative, { realRelative: relative, stat, dynamic: false })).toBe(
        searchFileKey(stat),
      );
    }
  } finally {
    fallback.mockRestore();
    old.close();
    full.close();
    await index.close();
    await vault.close();
  }
});

test("普通同名文件在准备读取后被新文件替换，即使监听尚未通知也不能提交旧正文", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-replace-"));
  const { index, vault, prepare } = await fixture(dir.path);
  const fallback = vi.spyOn(index, "applyChanges");
  const target = docs[0]!;
  try {
    const before = vi.fn();
    const pending = prepare(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    await turn();
    // The first file was observed in the first slice. Another ordinary writer
    // replaces that pathname while the rest of the batch is private.
    const replacement = path.join(dir.path, "temporary-replacement.txt");
    writeFileSync(replacement, "batchcommon replacementmarker\n");
    renameSync(replacement, path.join(dir.path, target.path));
    expect(index.query("markerdoc000").hits).toEqual([]);
    await pending;
    expect(fallback).toHaveBeenCalledExactlyOnceWith(changes);
    expect(before).toHaveBeenCalledOnce();
    expect(index.query("markerdoc000").hits).toEqual([]);
    expect(index.query("replacementmarker").hits).toMatchObject([{ path: target.path }]);
    expect(index.tagsOf(target.path)).toEqual([]);
    expect(cacheRows(dir.path)).toContain(target.path);
  } finally {
    fallback.mockRestore();
    await index.close();
    await vault.close();
  }
});

test("下一批/自写/明确撤回使私有候选失效，原移除不被旧创建恢复", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-next-"));
  const { index, vault, prepare } = await fixture(dir.path);
  const fallback = vi.spyOn(index, "applyChanges");
  let eventCurrent = true;
  try {
    const before = vi.fn();
    const pending = prepare(changes, () => eventCurrent, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    await turn();
    const target = docs[0]!;
    // Ordinary delete, later event fence, self-write, and a real changed
    // withdrawal set. Stale earlier candidate data must not be restored.
    rmSync(path.join(dir.path, target.path));
    eventCurrent = false;
    writeFileSync(path.join(dir.path, original.path), "ordinarynewseed\n");
    expect(index.refreshPaths([original.path]).size).toBe(0);
    expect(index.query("ordinarynewseed").hits).toMatchObject([{ path: original.path }]);
    expect(index.invalidateVisibility(new Set([original.path]))).toBe(true);
    expect(index.query("ordinarynewseed").hits).toEqual([]);
    await pending;
    expect(fallback).toHaveBeenCalledExactlyOnceWith(changes);
    expect(before).toHaveBeenCalledOnce();
    expect(index.entry(target.path)).toBeUndefined();
    expect(index.query("markerdoc000").hits).toEqual([]);
    expect(index.query("ordinarynewseed").hits).toEqual([]);
    expect(cacheRows(dir.path)).not.toContain(target.path);
    expect(cacheRows(dir.path)).not.toContain(original.path);
    const later = "new/later.md";
    writeFileSync(path.join(dir.path, later), "laterordinary\n");
    const nextBatch: FileChange[] = [
      { path: target.path, change: "deleted" },
      { path: later, change: "created" },
    ];
    expect(prepare(nextBatch, () => true, before)).toBeUndefined();
    index.applyChanges(nextBatch);
    expect(index.entry(target.path)).toBeUndefined();
    expect(index.query("laterordinary").hits).toMatchObject([{ path: later }]);
  } finally {
    fallback.mockRestore();
    await index.close();
    await vault.close();
  }
});

test("真实FTS写入中途失败回滚磁盘词表、从不暴露半批树和反链、查询代次隔离", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-reject-"));
  const { index, vault, prepare } = await fixture(dir.path);
  const error = new Error("ordinary FTS insertion failure");
  const actual = SearchIndex.prototype.upsert;
  let inserted = 0;
  const failing = vi.spyOn(SearchIndex.prototype, "upsert").mockImplementation(function (
    this: SearchIndex,
    doc,
    source,
  ) {
    if (doc.path === docs[1]!.path) throw error;
    actual.call(this, doc, source);
    inserted++;
  });
  try {
    const before = vi.fn();
    const pending = prepare(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    await expect(pending).rejects.toBe(error);
    expect(inserted).toBe(1);
    expect(before).toHaveBeenCalledOnce();
    expect(index.entries("new")).toEqual([]);
    expect(index.tagsOf(docs[0]!.path)).toEqual([]);
    expect(index.backlinks(original.path)).toEqual([]);
    expect(cacheRows(dir.path)).toEqual([original.path]);
    expect(index.searchIncomplete).toBe(true);
    expect(index.indexing).toBe(false);
    expect(() => index.query("batchcommon", { allow: () => true })).toThrow();
    expect(index.query("batchcommon").hits).toEqual([]);
    failing.mockRestore();
    expect(await index.reindex()).toBe(true);
    expect(index.query("batchcommon").hits.length).toBeGreaterThan(1);
    expect(index.entries("new").filter(({ type }) => type === "file")).toHaveLength(docs.length);
  } finally {
    failing.mockRestore();
    await index.close();
    await vault.close();
  }
});
