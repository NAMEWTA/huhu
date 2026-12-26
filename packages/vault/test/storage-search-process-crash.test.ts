import { forceOwnedCrash } from "../../../tests/fixtures/owned-crash.js";
import { existsSync, lstatSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { SearchIndex, Vault, VaultIndex } from "../src/index.js";

const loader = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
const script = path.resolve(import.meta.dirname, "fixtures/crash-search-corpus.mjs");
const sources = [
  { path: "a.md", kind: "note", title: "a", tags: "", body: "editedcrash ordinary text\n" },
  { path: "b.md", kind: "note", title: "b", tags: "", body: "keepcrash ordinary text\n" },
  { path: "c.md", kind: "note", title: "c", tags: "", body: "addedcrash ordinary text\n" },
];
const terms = ["editedcrash", "keepcrash", "addedcrash", "beforecrash"];
const rows = (file: string, readOnly = true) => {
  const db = new DatabaseSync(file, { readOnly });
  try {
    return db.prepare("SELECT path, digest, terms FROM corpus ORDER BY path").all();
  } finally {
    db.close();
  }
};

// This is an actual child process interruption with real SQLite transaction
// state, not an injected exception, truncated file or graceful index cancel.
// No real user data, disk-filling, machine permissions or native credentials.
test.each(["before", "after"])(
  "原库 FTS 派生缓存真实事务 %s 提交时进程退出，原字节/只读查询/写者重开恢复",
  interrupted("update"),
  30_000,
);
test.each(["before", "after"])(
  "空缓存 FTS 首次建库 %s 提交时进程退出，整代可见性/只读查询/写者重开恢复",
  interrupted("initial"),
  30_000,
);

function interrupted(mode: "initial" | "update") {
  return async (phase: string) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-process-crash-"));
    const root = dir.path;
    const cache = path.join(root, ".huhu/cache/search.sqlite");
    const lock = path.join(root, ".huhu/writer.lock");
    const pid = path.join(root, ".huhu/writer.pid");
    if (mode === "initial") {
      for (const doc of sources) writeFileSync(path.join(root, doc.path), doc.body, { flush: true });
    } else {
      writeFileSync(path.join(root, "a.md"), "beforecrash ordinary text\n");
      writeFileSync(path.join(root, "b.md"), sources[1]!.body);
    }
    const initial = await Vault.open(root, { create: true });
    try {
      if (mode === "update") {
        const first = new VaultIndex(root, initial.files);
        try {
          expect(await first.build()).toBe(true);
          expect(first.searchIncomplete).toBe(false);
          expect(first.searchCacheFailure).toBeUndefined();
          expect(first.query("beforecrash").hits).toMatchObject([{ path: "a.md" }]);
          expect(rows(cache).map(({ path }) => path)).toEqual(["a.md", "b.md"]);
        } finally {
          await first.close();
        }
      }
    } finally {
      await initial.close();
    }
    expect(existsSync(lock)).toBe(false);
    expect(existsSync(pid)).toBe(false);
    const suffixes = ["", "-journal", "-wal", "-shm"];
    if (mode === "initial") {
      for (const suffix of suffixes) expect(existsSync(cache + suffix)).toBe(false);
    }
    const prior = mode === "initial" ? [] : rows(cache);
    const marker = `corpus-${mode}-${phase}-actual-rows`;
    const aborted = await forceOwnedCrash(loader, script, root, [mode, phase], marker);
    expect(aborted.stdout.trim()).toBe(marker);
    // The process really did not run Vault.close or return an acknowledged
    // cache commit. The original admitted source edits survive both boundaries.
    expect(existsSync(lock)).toBe(true);
    expect(existsSync(pid)).toBe(true);
    if (phase === "before") expect(existsSync(cache + "-journal")).toBe(true);
    if (phase === "after") expect(existsSync(cache + "-journal")).toBe(false);
    const checkFiles = () => {
      for (const { path: relative, body } of sources)
        expect(readFileSync(path.join(root, relative), "utf8")).toBe(body);
    };
    checkFiles();
    const diskSnapshot = () =>
      suffixes.map((suffix) => (existsSync(cache + suffix) ? readFileSync(cache + suffix) : null));
    const crashedCache = diskSnapshot();
    const crashedPid = readFileSync(pid);
    const crashedLock = lstatSync(lock, { bigint: true });
    // 先让 SQLite 只在副本上恢复日志，原库重建不能掩盖崩溃时已提交的部分行。
    using probe = mkdtempDisposableSync(path.join(tmpdir(), "huhu-corpus-recovery-"));
    const copy = path.join(probe.path, "search.sqlite");
    for (const [i, suffix] of suffixes.entries()) {
      const bytes = crashedCache[i];
      if (bytes) writeFileSync(copy + suffix, bytes);
    }
    const recovered = rows(copy, false);
    if (phase === "before") expect(recovered).toEqual(prior);
    else expect(recovered.map(({ path }) => path)).toEqual(sources.map(({ path }) => path));
    const reference = new SearchIndex();
    for (const doc of sources) reference.upsert(doc);
    const check = async (index: VaultIndex) => {
      const pending = index.build();
      expect(index.searchIncomplete).toBe(true);
      for (const query of terms) expect(index.query(query).hits).toEqual([]);
      expect(await pending).toBe(true);
      expect(index.searchIncomplete).toBe(false);
      expect(index.searchCacheFailure).toBeUndefined();
      for (const query of terms) {
        // Unique marker hits and score use an independently rebuilt current
        // corpus. The old pre-crash term must not be returned.
        expect(index.query(query, { allow: () => true }).hits).toEqual(reference.query(query));
      }
      checkFiles();
    };
    try {
      const viewer = await Vault.open(root, { readOnly: true });
      const readOnly = new VaultIndex(root, viewer.files);
      try {
        await check(readOnly);
        expect(() => viewer.files.assertWritable()).toThrow(expect.objectContaining({ code: "READ_ONLY_VAULT" }));
      } finally {
        await readOnly.close();
        await viewer.close();
      }
      // A read-only current projection must not repair, clear or write the
      // damaged disk cache or retire the previous writable process's lease.
      expect(diskSnapshot()).toEqual(crashedCache);
      expect(readFileSync(pid)).toEqual(crashedPid);
      expect(lstatSync(lock, { bigint: true }).ino).toBe(crashedLock.ino);
      // Use the ordinary real writer admission/recovery, not deletion of the
      // crashed lock or changing its recorded age/identity in the fixture.
      const reopened = await Vault.open(root);
      const newIndex = new VaultIndex(root, reopened.files);
      try {
        await check(newIndex);
        const persisted = rows(cache);
        if (phase === "after") expect(persisted).toEqual(recovered);
        expect(persisted.map(({ path }) => path)).toEqual(sources.map(({ path }) => path));
        expect(persisted.every(({ digest }) => typeof digest === "string" && /^[0-9a-f]{64}$/.test(digest))).toBe(true);
        for (const [i, row] of persisted.entries()) {
          expect(JSON.parse(String(row.terms))[1]).toContain(terms[i]);
          expect(String(row.terms)).not.toContain("beforecrash");
        }
        expect(existsSync(cache + "-journal")).toBe(false);
      } finally {
        await newIndex.close();
        await reopened.close();
      }
      expect(existsSync(lock)).toBe(false);
      expect(existsSync(pid)).toBe(false);
    } finally {
      reference.close();
    }
  };
}
