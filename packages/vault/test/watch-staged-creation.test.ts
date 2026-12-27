import { lstatSync, mkdirSync, mkdtempDisposableSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync, StatementSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { searchFileKey, SearchIndex, Vault, VaultIndex, type FileChange, type SearchDoc } from "../src/index.js";
import { IndexWatchPreparation } from "../src/index/index-watch-preparation.js";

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
async function fixture(root: string, extraNotes = 0) {
  writeFileSync(path.join(root, original.path), original.body);
  for (let i = 0; i < extraNotes; i++)
    writeFileSync(path.join(root, `existing-${String(i).padStart(4, "0")}.md`), "ordinary existing document\n");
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

test.each(["事件已失效", "同批自写已入库"])(
  "监听批次回退重读（%s）第二行写入失败，先前写入的目录、标签和反链也不发布",
  async (fallbackCause) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-fallback-rollback-"));
    const { index, vault, prepare } = await fixture(dir.path);
    const fallback = vi.spyOn(index, "applyChanges");
    const actual = StatementSync.prototype.run;
    const failure = new Error("second fallback FTS insert failed");
    let inserted = 0;
    let inject = false;
    const run = vi.spyOn(StatementSync.prototype, "run").mockImplementation(function (
      this: StatementSync,
      ...args: unknown[]
    ) {
      const inserting = inject && this.sourceSQL.startsWith("INSERT INTO docs(");
      if (inserting && inserted === 1) throw failure;
      const result = Reflect.apply(actual, this, args) as ReturnType<typeof actual>;
      if (inserting) inserted++;
      return result;
    });
    try {
      let current = true;
      const before = vi.fn();
      const pending = prepare(changes, () => current, before);
      if (!pending) throw new Error("普通新建批次没有接纳私有准备");
      if (fallbackCause === "同批自写已入库") {
        expect(index.refreshPaths([docs[2]!.path]).size).toBe(0);
        expect(index.backlinks(original.path)).toHaveLength(1);
      } else current = false;
      const revision = index.treeRevision;
      const entries = index.entries();
      const disk = cacheRows(dir.path);
      const backlinks = index.backlinks(original.path);
      inject = true;
      await expect(pending).rejects.toBe(failure);
      run.mockRestore();
      expect(fallback).toHaveBeenCalledExactlyOnceWith(changes);
      expect(before).toHaveBeenCalledOnce();
      expect(inserted).toBe(1);
      expect(cacheRows(dir.path)).toEqual(disk);
      expect(index.entries()).toEqual(entries);
      expect(index.searchIncomplete).toBe(true);
      expect(index.query("batchcommon").hits).toEqual([]);
      expect(() => index.query("batchcommon", { allow: () => true })).toThrow();
      expect(index.treeRevision).toBe(revision);
      expect(index.tagsOf(docs[0]!.path)).toEqual([]);
      expect(index.backlinks(original.path)).toEqual(backlinks);
      expect(await index.reindex()).toBe(true);
      expect(index.tagsOf(docs[0]!.path)).toEqual(["private-stage"]);
      expect(index.backlinks(original.path)).toHaveLength(docs.length);
      expect(cacheRows(dir.path)).toHaveLength(docs.length + 1);
    } finally {
      run.mockRestore();
      fallback.mockRestore();
      await index.close();
      await vault.close();
    }
  },
);

test("新建目录和笔记在最终物理核验前已加入私有副本，公开树和磁盘仍是旧代次", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-additions-"));
  const { index, vault, prepare } = await fixture(dir.path);
  const revision = index.treeRevision;
  const paths = docs.map((doc) => doc.path);
  const stagedFiles: string[] = [];
  const stagedNotes: string[] = [];
  const stage = IndexWatchPreparation.prototype.stageCreationProjection;
  const probe = vi.spyOn(IndexWatchPreparation.prototype, "stageCreationProjection").mockImplementation(async function (
    this: IndexWatchPreparation,
    ...args
  ) {
    const result = await stage.apply(this, args);
    if (result) {
      for (const key of result.tree.keys()) if (key !== original.path) stagedFiles.push(key);
      for (const key of result.notes.keys()) if (key !== original.path) stagedNotes.push(key);
    }
    return result;
  });
  try {
    const before = vi.fn(() => {
      expect(index.entries("new")).toEqual([]);
      expect(index.treeRevision).toBe(revision);
      expect(index.tagsOf(paths[0]!)).toEqual([]);
      expect(index.backlinks(original.path)).toEqual([]);
      expect(cacheRows(dir.path)).toEqual([original.path]);
    });
    const pending = prepare(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    await pending;
    expect(probe).toHaveBeenCalledOnce();
    expect(before).toHaveBeenCalledOnce();
    expect(index.treeRevision).toBe(revision + paths.length + 1);
    expect(index.entry("new")?.type).toBe("dir");
    expect(index.tagsOf(paths[0]!)).toEqual(["private-stage"]);
    expect(index.backlinks(original.path)).toHaveLength(paths.length);
    expect(cacheRows(dir.path)).toEqual([original.path, ...paths].sort());
    expect(stagedFiles.sort()).toEqual(["new", ...paths]);
    expect(stagedNotes).toEqual(paths);
  } finally {
    probe.mockRestore();
    await index.close();
    await vault.close();
  }
});

function observeProjectionCopy(index: VaultIndex) {
  // Count only actual reads from this original live map, not other Maps used
  // by the test or implementation. Leave its iterator values and order intact.
  const { tree } = (index as unknown as { projection: { tree: Map<string, unknown> } }).projection;
  const treeSize = tree.size;
  const iterate = tree[Symbol.iterator].bind(tree);
  let visited = 0;
  const probe = vi.spyOn(tree, Symbol.iterator).mockImplementation(() => {
    const it = iterate();
    const next = it.next.bind(it);
    Object.defineProperty(it, "next", {
      value: () => {
        const value = next();
        if (!value.done) visited++;
        return value;
      },
    });
    return it;
  });
  return { treeSize, visited: () => visited, restore: () => probe.mockRestore() };
}

test("已有千篇普通笔记的树和元数据私有复制先分片完成，最终文件确认不阻塞整库复制", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-projection-"));
  const { index, vault, prepare } = await fixture(dir.path, 1024);
  const probe = observeProjectionCopy(index);
  const { treeSize } = probe;
  try {
    expect(treeSize).toBeGreaterThanOrEqual(1025);
    const generation = index.searchGeneration;
    let atApply = -1;
    let finished = false;
    let observedPartial = false;
    const before = vi.fn(() => {
      atApply = probe.visited();
      expect(index.entry(docs[0]!.path)).toBeUndefined();
      expect(index.searchGeneration).toBe(generation);
    });
    const pending = prepare(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    const done = pending.finally(() => {
      finished = true;
    });
    for (let i = 0; i < 1000 && !finished; i++) {
      await turn();
      if (!observedPartial && probe.visited() > 0 && probe.visited() < treeSize) {
        observedPartial = true;
        expect(index.entry(docs[0]!.path)).toBeUndefined();
        expect(index.entry("existing-0000.md")).toBeDefined();
        expect(index.searchGeneration).toBe(generation);
        expect(index.query("batchcommon").hits.map((hit) => hit.path)).toEqual([original.path]);
        expect(cacheRows(dir.path)).toHaveLength(1025);
      }
    }
    await done;
    expect(before).toHaveBeenCalledOnce();
    expect(atApply).toBe(treeSize);
    expect(observedPartial).toBe(true);
    expect(probe.visited()).toBe(treeSize);
    expect(index.query("batchcommon", { limit: 100 }).hits).toHaveLength(65);
    expect(index.entry("existing-0000.md")).toBeDefined();
    expect(index.backlinks(original.path)).toHaveLength(docs.length);
    expect(cacheRows(dir.path)).toHaveLength(1025 + docs.length);
  } finally {
    probe.restore();
    await index.close();
    await vault.close();
  }
}, 15_000);

test("私有树复制途中真实普通自写使旧候选取消，既有新正文和完整新批均留在有效代次", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-private-projection-cancel-"));
  const { index, vault, prepare } = await fixture(dir.path, 1024);
  const probe = observeProjectionCopy(index);
  const fallback = vi.spyOn(index, "applyChanges");
  try {
    const generation = index.searchGeneration;
    const before = vi.fn();
    const pending = prepare(changes, () => true, before);
    if (!pending) throw new Error("普通新建批次没有接纳私有准备");
    let finished = false;
    let changedDuringCopy = false;
    const done = pending.finally(() => {
      finished = true;
    });
    for (let i = 0; i < 1000 && !finished; i++) {
      await turn();
      if (!changedDuringCopy && probe.visited() > 0 && probe.visited() < probe.treeSize) {
        changedDuringCopy = true;
        writeFileSync(path.join(dir.path, original.path), "ordinary changed while copying\n");
        expect(index.refreshPaths([original.path]).size).toBe(0);
        expect(index.searchGeneration).not.toBe(generation);
        expect(index.query("copying").hits.map((hit) => hit.path)).toEqual([original.path]);
        expect(index.entry(docs[0]!.path)).toBeUndefined();
      }
    }
    await done;
    expect(changedDuringCopy).toBe(true);
    expect(fallback).toHaveBeenCalledExactlyOnceWith(changes);
    expect(before).toHaveBeenCalledOnce();
    expect(index.query("copying").hits.map((hit) => hit.path)).toEqual([original.path]);
    expect(index.query("originalmarker").hits).toEqual([]);
    expect(index.query("batchcommon", { limit: 100 }).hits).toHaveLength(docs.length);
    expect(index.entry("existing-0000.md")).toBeDefined();
    expect(cacheRows(dir.path)).toHaveLength(1025 + docs.length);
  } finally {
    fallback.mockRestore();
    probe.restore();
    await index.close();
    await vault.close();
  }
}, 15_000);
