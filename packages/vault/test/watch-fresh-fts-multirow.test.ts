import { createHash } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync, StatementSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { SearchIndex, Vault, VaultIndex, tokenize, type SearchDoc } from "../src/index.js";

const seed: SearchDoc = { path: "notes/seed.md", kind: "note", title: "seed", body: "sharedword seedonly\n", tags: "" };
const docs: SearchDoc[] = Array.from({ length: 192 }, (_, i) => {
  const id = String(191 - i).padStart(3, "0"),
    title = "doc-" + id;
  return { path: "notes/" + title + ".md", kind: "note", title, body: "sharedword ordinary" + id + "\n", tags: "" };
});
const changes = docs.map(({ path }) => ({ path, change: "created" as const }));
const write = (root: string, doc: SearchDoc) => writeFileSync(path.join(root, doc.path), doc.body);
function cacheRows(root: string) {
  const db = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
  try {
    return db.prepare("SELECT path, digest, terms FROM corpus ORDER BY path").all();
  } finally {
    db.close();
  }
}
function expectedCorpus(doc: SearchDoc) {
  const terms = JSON.stringify(
    [doc.title, doc.body, doc.tags, doc.path].map((text) => [...new Set(tokenize(text))].join(" ")),
  );
  const source = createHash("sha256").update(Buffer.from(doc.body)).digest();
  const metadata = JSON.stringify([doc.path, doc.kind, doc.id, doc.title, doc.tags]);
  const digest = createHash("sha256").update(source).update(metadata).update(terms).digest("hex");
  return { path: doc.path, digest, terms };
}
function expectedAll() {
  return [seed, ...docs].map(expectedCorpus).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

test("普通私有新建批原逐条回读与完整可见评分不变，SQLite实际按原rowid顺序有界合并插入", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-private-fresh-fts-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const reference = new SearchIndex();
  try {
    mkdirSync(path.join(dir.path, "notes"));
    write(dir.path, seed);
    reference.upsert(seed);
    expect(await index.build()).toBe(true);
    for (const doc of docs) {
      write(dir.path, doc);
      reference.upsert(doc);
    }
    const sqlRows: Array<{ id: number; path: string }> = [];
    const statementSizes: number[] = [];
    let diskReads = 0,
      diskSaves = 0;
    const original = StatementSync.prototype.run;
    const actualGet = StatementSync.prototype.get;
    const run = vi.spyOn(StatementSync.prototype, "run").mockImplementation(function (
      this: StatementSync,
      ...args: unknown[]
    ) {
      const result = Reflect.apply(original, this, args) as ReturnType<typeof original>;
      if (this.sourceSQL.startsWith("INSERT INTO docs(")) {
        expect(args.length % 9).toBe(0);
        statementSizes.push(args.length / 9);
        for (let i = 0; i < args.length; i += 9) sqlRows.push({ id: Number(args[i]), path: String(args[i + 1]) });
      }
      if (this.sourceSQL === "INSERT OR REPLACE INTO corpus VALUES(?, ?, ?)") diskSaves++;
      return result;
    });
    const get = vi.spyOn(StatementSync.prototype, "get").mockImplementation(function (
      this: StatementSync,
      ...args: unknown[]
    ) {
      if (this.sourceSQL === "SELECT digest, terms FROM corpus WHERE path=?") diskReads++;
      return Reflect.apply(actualGet, this, args) as ReturnType<typeof actualGet>;
    });
    try {
      const before = vi.fn();
      const pending = index.prepareWatchChanges(changes, () => true, before);
      if (!pending) throw new Error("普通新建候选没有接纳");
      await pending;
      expect(before).toHaveBeenCalledOnce();
    } finally {
      get.mockRestore();
      run.mockRestore();
    }
    expect(sqlRows.map(({ path }) => path)).toEqual(docs.map(({ path }) => path));
    expect(sqlRows.map(({ id }) => id)).toEqual(docs.map((_, i) => i + 2));
    expect(diskReads).toBe(docs.length);
    expect(diskSaves).toBe(docs.length);
    expect(cacheRows(dir.path)).toEqual(expectedAll());
    expect(index.searchIncomplete).toBe(false);
    const query = { kind: "note", limit: 200 };
    const ref = reference.query("sharedword", query);
    expect(index.query("sharedword", query).hits).toEqual(ref);
    const selected = new Set(docs.filter((_, i) => i % 5 === 0).map((doc) => doc.path));
    const restricted = { ...query, allow: (p: string) => selected.has(p) };
    expect(index.query("sharedword", restricted).hits).toEqual(reference.query("sharedword", restricted));
    // Only the SQL grouping is direct old-red/new-green. All earlier actual
    // physical persistence and rank assertions must already pass.
    expect(statementSizes).toEqual([64, 64, 64]);
  } finally {
    reference.close();
    await index.close();
    await vault.close();
  }
}, 30_000);

test("第二段真实FTS插入失败时首段实际写入仍整体回滚，持久词表与旧代次安全隔离", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-private-fresh-fts-rollback-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  try {
    mkdirSync(path.join(dir.path, "notes"));
    write(dir.path, seed);
    expect(await index.build()).toBe(true);
    const beforeDisk = cacheRows(dir.path);
    const generation = index.searchGeneration;
    for (const doc of docs) write(dir.path, doc);
    const original = StatementSync.prototype.run;
    const failure = new Error("ordinary second actual FTS statement failed");
    let attempts = 0,
      physicalRows = 0;
    const spy = vi.spyOn(StatementSync.prototype, "run").mockImplementation(function (
      this: StatementSync,
      ...args: unknown[]
    ) {
      if (this.sourceSQL.startsWith("INSERT INTO docs(")) {
        if (++attempts === 2) throw failure;
        const result = Reflect.apply(original, this, args) as ReturnType<typeof original>;
        physicalRows += args.length / 9;
        return result;
      }
      return Reflect.apply(original, this, args) as ReturnType<typeof original>;
    });
    try {
      const pending = index.prepareWatchChanges(
        changes,
        () => true,
        () => {},
      );
      if (!pending) throw new Error("普通新建候选没有接纳");
      await expect(pending).rejects.toBe(failure);
    } finally {
      spy.mockRestore();
    }
    expect(attempts).toBe(2);
    expect(cacheRows(dir.path)).toEqual(beforeDisk);
    expect(index.searchIncomplete).toBe(true);
    expect(index.searchGeneration).not.toBe(generation);
    expect(index.entry(docs[0]!.path)).toBeUndefined();
    expect(index.query("sharedword", { limit: 200 }).hits).toEqual([]);
    expect(() => index.query("sharedword", { allow: () => true })).toThrow();
    expect(await index.reindex()).toBe(true);
    expect(index.searchIncomplete).toBe(false);
    expect(cacheRows(dir.path)).toEqual(expectedAll());
    expect(index.query("sharedword", { limit: 200 }).hits).toHaveLength(docs.length + 1);
    // One real earlier SQLite statement actually finished; the old path
    // physically inserts one row, not 64, before the injected failure.
    expect(physicalRows).toBe(64);
  } finally {
    await index.close();
    await vault.close();
  }
}, 30_000);
