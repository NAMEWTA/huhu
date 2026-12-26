import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { SearchIndex, Vault, VaultIndex } from "../src/index.js";

const seed = { path: "notes/seed.md", kind: "note", title: "seed", body: "sharedword seedonly\n", tags: "" };
const ordinaryDocs = Array.from({ length: 40 }, (_, i) => {
  const id = String(39 - i).padStart(3, "0");
  const title = "doc-" + id;
  return { path: "notes/" + title + ".md", kind: "note", title, body: "sharedword fixture" + id + "\n", tags: "" };
});
const changes = ordinaryDocs.map((doc) => ({ path: doc.path, change: "created" as const }));
const names = [...ordinaryDocs.map((doc) => doc.path), seed.path].sort();
const write = (root: string, doc: typeof seed) => writeFileSync(path.join(root, doc.path), doc.body);
function normalSetup(root: string) {
  mkdirSync(path.join(root, "notes"), { recursive: true });
  write(root, seed);
}
function persisted(root: string) {
  const db = new DatabaseSync(path.join(root, ".huhu/cache/search.sqlite"), { readOnly: true });
  try {
    return db.prepare("SELECT path, terms FROM corpus WHERE path LIKE 'notes/%' ORDER BY path").all();
  } finally {
    db.close();
  }
}
const isFts = (db: DatabaseSync) => Boolean(db.prepare("SELECT name FROM sqlite_schema WHERE name='docs'").get());

test("一组按原次序产生的普通新文件一次提交 FTS，重复通知不重复行或改变原有评分", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-new-batch-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const reference = new SearchIndex();
  try {
    normalSetup(dir.path);
    reference.upsert(seed);
    expect(await index.build()).toBe(true);
    const oldGeneration = index.searchGeneration;
    for (const doc of ordinaryDocs) {
      write(dir.path, doc);
      reference.upsert(doc);
    }
    const original = DatabaseSync.prototype.exec;
    const transitions: [string, boolean][] = [];
    const spy = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (this: DatabaseSync, sql: string) {
      const capture = ["BEGIN", "COMMIT", "ROLLBACK"].includes(sql) && isFts(this);
      original.call(this, sql);
      if (capture) transitions.push([sql, this.isTransaction]);
    });
    try {
      index.applyChanges(changes);
    } finally {
      spy.mockRestore();
    }
    // A real in-memory FTS transaction, separate from the on-disk corpus.
    expect(transitions).toEqual([
      ["BEGIN", true],
      ["COMMIT", false],
    ]);
    expect(index.searchIncomplete).toBe(false);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(index.searchGeneration).not.toBe(oldGeneration);
    const query = { kind: "note", limit: 100 };
    const independentlyRanked = reference.query("sharedword", query);
    expect(index.query("sharedword", query).hits).toEqual(independentlyRanked);
    expect(independentlyRanked).toHaveLength(names.length);
    const permitted = new Set(ordinaryDocs.slice(0, 11).map((doc) => doc.path));
    const filter = { ...query, allow: (p: string) => permitted.has(p) };
    expect(index.query("sharedword", filter).hits).toEqual(reference.query("sharedword", filter));
    const before = persisted(dir.path);
    expect(before.map((row) => row.path)).toEqual(names);
    const treeRevision = index.treeRevision;

    // Replaying the same real already-observed ordinary creation notification
    // is not another fresh batch; existing row IDs and disk content stay intact.
    index.applyChanges(changes);
    expect(index.treeRevision).toBe(treeRevision);
    expect(index.searchIncomplete).toBe(false);
    expect(index.query("sharedword", query).hits).toEqual(independentlyRanked);
    expect(index.query("sharedword", filter).hits).toEqual(reference.query("sharedword", filter));
    expect(persisted(dir.path)).toEqual(before);
  } finally {
    reference.close();
    await index.close();
    await vault.close();
  }
});

test.each(["before-commit", "after-commit"] as const)(
  "普通新文件批次无法确认内存提交 (%s)：不返回部分结果，完整重建后按原磁盘内容可查",
  async (fault) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-new-batch-fault-"));
    const vault = await Vault.open(dir.path, { create: true });
    const index = new VaultIndex(dir.path, vault.files);
    const error = new Error("simulated ordinary FTS commit failure");
    try {
      normalSetup(dir.path);
      expect(await index.build()).toBe(true);
      const generation = index.searchGeneration;
      for (const doc of ordinaryDocs) write(dir.path, doc);
      const original = DatabaseSync.prototype.exec;
      let commitAttempt = 0;
      const spy = vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(function (
        this: DatabaseSync,
        sql: string,
      ) {
        if (sql === "COMMIT" && isFts(this)) {
          commitAttempt++;
          if (fault === "after-commit") original.call(this, sql);
          throw error;
        }
        return original.call(this, sql);
      });
      try {
        expect(() => index.applyChanges(changes)).toThrow(error);
        expect(commitAttempt).toBe(1);
      } finally {
        spy.mockRestore();
      }
      expect(index.searchIncomplete).toBe(true);
      expect(index.searchGeneration).not.toBe(generation);
      expect(index.query("sharedword", { limit: 100 }).hits).toEqual([]);
      expect(() => index.query("sharedword", { allow: () => true })).toThrow();

      expect(await index.reindex()).toBe(true);
      expect(index.searchIncomplete).toBe(false);
      expect(index.searchCacheFailure).toBeUndefined();
      expect(
        index
          .query("sharedword", { limit: 100 })
          .hits.map((row) => row.path)
          .sort(),
      ).toEqual(names);
      expect(persisted(dir.path).map((row) => row.path)).toEqual(names);
      for (const doc of ordinaryDocs) {
        const unique = doc.body.trim().split(" ")[1]!;
        expect(index.query(unique).hits.map((row) => row.path)).toEqual([doc.path]);
      }
    } finally {
      await index.close();
      await vault.close();
    }
  },
);
