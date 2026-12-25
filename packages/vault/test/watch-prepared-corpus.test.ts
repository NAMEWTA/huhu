import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import {
  SearchIndex,
  searchFileKey,
  tokenize,
  Vault,
  VaultIndex,
  type FileChange,
  type SearchDoc,
  type SearchSource,
} from "../src/index.js";
import { SearchCorpus } from "../src/index/search-corpus.js";

const phase = vi.hoisted(() => ({ stage: 0, durable: 0, stageHashes: 0, durableHashes: 0 }));
vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return {
    ...actual,
    createHash(...args: Parameters<typeof actual.createHash>) {
      if (phase.stage) phase.stageHashes++;
      if (phase.durable) phase.durableHashes++;
      return actual.createHash(...args);
    },
  };
});

const sha = (bytes: string) => createHash("sha256").update(bytes).digest("hex");
function digest(doc: SearchDoc, source: string, value: string) {
  return createHash("sha256")
    .update(Buffer.from(source, "hex"))
    .update(JSON.stringify([doc.path, doc.kind, doc.id, doc.title, doc.tags]))
    .update(value)
    .digest("hex");
}
const dbPath = (root: string) => path.join(root, ".huhu/cache/search.sqlite");
function rowAt(root: string, relative: string) {
  const db = new DatabaseSync(dbPath(root), { readOnly: true });
  try {
    return db.prepare("SELECT digest, terms FROM corpus WHERE path=?").get(relative);
  } finally {
    db.close();
  }
}

// Observe only actual calls made by the existing private prepare and durable
// terms methods. The old product reaches both real paths: this is not a new
// missing-API failure, nor a substituted tokenizer or digest.
test("普通私有创建的完整语料摘要在原有分片内准备，最终真实持久写不重复计算", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-corpus-prepared-"));
  writeFileSync(path.join(dir.path, "seed.md"), "seed corpus\n");
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const originalPrepare = SearchIndex.prototype.prepareDocument;
  const originalTerms = SearchCorpus.prototype.terms;
  phase.stageHashes = phase.durableHashes = 0;
  const prepare = vi.spyOn(SearchIndex.prototype, "prepareDocument").mockImplementation(function (
    this: SearchIndex,
    ...args
  ) {
    phase.stage++;
    try {
      return originalPrepare.apply(this, args);
    } finally {
      phase.stage--;
    }
  });
  let commit = false;
  const terms = vi.spyOn(SearchCorpus.prototype, "terms").mockImplementation(function (this: SearchCorpus, ...args) {
    if (commit) phase.durable++;
    try {
      return originalTerms.apply(this, args);
    } finally {
      if (commit) phase.durable--;
    }
  });
  try {
    expect(await index.build()).toBe(true);
    mkdirSync(path.join(dir.path, "fresh"));
    const docs = Array.from({ length: 64 }, (_, i) => {
      const name = `doc${String(i).padStart(3, "0")}`;
      return { path: `fresh/${name}.md`, title: name, kind: "note", body: `shared marker${name}\n`, tags: "" };
    });
    for (const doc of docs) writeFileSync(path.join(dir.path, doc.path), doc.body);
    const changes: FileChange[] = docs.map(({ path }) => ({ path, change: "created" }));
    const beforeApply = vi.fn(() => {
      commit = true;
    });
    const pending = index.prepareWatchChanges(changes, () => true, beforeApply);
    expect(pending).toBeInstanceOf(Promise);
    if (!pending) throw new Error("ordinary candidate not admitted");
    expect(index.entries("fresh")).toEqual([]);
    await pending;
    expect(beforeApply).toHaveBeenCalledOnce();
    expect(prepare).toHaveBeenCalledTimes(64);
    expect(index.query("shared", { limit: 100 }).hits).toHaveLength(64);
    for (const doc of docs) {
      const value = JSON.stringify([doc.title, `shared marker${doc.title}`, "", `fresh ${doc.title} md`]);
      expect(rowAt(dir.path, doc.path)).toMatchObject({ terms: value, digest: digest(doc, sha(doc.body), value) });
    }
    expect(phase.durableHashes).toBe(0); // old behavior hashes once for every actual fresh corpus row
    expect(phase.stageHashes).toBe(64);
  } finally {
    prepare.mockRestore();
    terms.mockRestore();
    await index.close();
    await vault.close();
  }
});

const record: SearchDoc = { path: "ordinary.md", title: "ordinary", kind: "note", tags: "", body: "shared body\n" };
const oldRaw = "---\n---\nshared body\n";
const newRaw = "---\n# comment\n---\nshared body\n";
function writeSource(root: string, bytes: string): Extract<SearchSource, { kind: "text" }> {
  const file = path.join(root, record.path);
  writeFileSync(file, bytes);
  return { kind: "text", fileKey: searchFileKey(lstatSync(file, { bigint: true })), sha256: sha(bytes) };
}
// The old callable already has the first argument and ignores the optional
// source. Both source versions exercise real ordinary persisted terms logic.
const stage = (search: SearchIndex, doc: SearchDoc, source: SearchSource) =>
  (search.prepareDocument as (doc: SearchDoc, source?: SearchSource) => SearchDoc).call(search, doc, source);

test.each(["valid-existing", "invalid-existing", "changed-source"] as const)(
  "普通已有语料与来源变化保持原完整核验：%s",
  async (scenario) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-watch-corpus-current-"));
    const vault = await Vault.open(dir.path, { create: true });
    try {
      const oldSource = writeSource(dir.path, oldRaw);
      const previous = new SearchCorpus(vault.files, () => true);
      const old = new SearchIndex({ index: () => ["legacytoken"], query: tokenize }, previous);
      try {
        expect(previous.begin()).toBe(true);
        old.upsert(record, oldSource);
        expect(previous.finish(true)).toBe(true);
      } finally {
        old.close();
        previous.close();
      }
      if (scenario === "invalid-existing") {
        const db = new DatabaseSync(dbPath(dir.path));
        try {
          db.prepare("UPDATE corpus SET digest=? WHERE path=?").run("invalid", record.path);
        } finally {
          db.close();
        }
      }
      const corpus = new SearchCorpus(vault.files, () => true);
      const search = new SearchIndex({ index: () => ["newtoken"], query: tokenize }, corpus);
      try {
        const prepared = stage(search, record, oldSource);
        expect(corpus.begin()).toBe(true);
        const committedSource = scenario === "changed-source" ? writeSource(dir.path, newRaw) : oldSource;
        search.upsert(prepared, committedSource);
        expect(corpus.finish(true)).toBe(true);
        const expected = scenario === "valid-existing" ? "legacytoken" : "newtoken";
        const absent = expected === "legacytoken" ? "newtoken" : "legacytoken";
        const value = JSON.stringify(Array.from({ length: 4 }, () => expected));
        expect(search.query(expected)).toMatchObject([{ path: record.path }]);
        expect(search.query(absent)).toEqual([]);
        expect(rowAt(dir.path, record.path)).toMatchObject({
          terms: value,
          digest: digest(record, committedSource.sha256, value),
        });
      } finally {
        search.close();
        corpus.close();
      }
    } finally {
      await vault.close();
    }
  },
);
