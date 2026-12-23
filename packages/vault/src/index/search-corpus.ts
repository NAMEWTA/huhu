import { createHash } from "node:crypto";
import { closeSync, lstatSync, mkdirSync, openSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { VaultFiles } from "../write.js";
import type { SearchDoc } from "./search.js";

// 仅保存分词语料。每次开库都从文件重建元数据与 FTS 行序，磁盘库本身没有查询权。
const schema = "CREATE TABLE corpus(path TEXT PRIMARY KEY, digest TEXT NOT NULL, terms TEXT NOT NULL) WITHOUT ROWID";

function openCorpus(files: VaultFiles) {
  files.assertWritable();
  for (const rel of [".huhu", ".huhu/cache"]) {
    const dir = files.abs(rel);
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
    if (!lstatSync(dir).isDirectory()) throw new Error("索引缓存目录无效");
  }
  const file = files.abs(".huhu/cache/search.sqlite");
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (entry && (!entry.isFile() || entry.nlink !== 1 || (entry.mode & 0o077 && process.platform !== "win32")))
    throw new Error("索引缓存文件不安全");
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    const sidecar = lstatSync(file + suffix, { throwIfNoEntry: false });
    if (sidecar && (suffix !== "-journal" || !entry || !sidecar.isFile() || sidecar.nlink !== 1))
      throw new Error("索引缓存日志无效");
  }
  if (!entry) closeSync(openSync(file, "wx", 0o600));
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA journal_mode=DELETE");
    if (!entry?.size) db.exec(schema);
    const objects = db.prepare("SELECT sql FROM sqlite_schema").all();
    if (objects.length !== 1 || objects[0]?.sql !== schema) throw new Error("索引缓存结构无效");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function statements(db: DatabaseSync) {
  return {
    db,
    read: db.prepare("SELECT digest, terms FROM corpus WHERE path=?"),
    save: db.prepare("INSERT OR REPLACE INTO corpus VALUES(?, ?, ?)"),
    remove: db.prepare("DELETE FROM corpus WHERE path=?"),
  };
}

export class SearchCorpus {
  private store: ReturnType<typeof statements> | undefined;
  private stale: Set<string> | undefined;
  private verified = true;
  failure?: unknown;

  constructor(private readonly files: VaultFiles) {}

  private attempt<T>(run: (store: ReturnType<typeof statements>) => T): T | undefined {
    try {
      if (!this.store) return;
      if (!this.store.db.isTransaction) this.files.assertWritable();
      return run(this.store);
    } catch (error) {
      this.failure = error;
      this.close();
      return;
    }
  }

  begin() {
    if (!this.store) {
      let db: DatabaseSync | undefined;
      try {
        db = openCorpus(this.files);
        this.store = statements(db);
        delete this.failure;
      } catch (error) {
        db?.close();
        this.failure = error;
        return;
      }
    }
    this.attempt(({ db }) => {
      db.exec("BEGIN IMMEDIATE");
      this.stale = new Set(
        db
          .prepare("SELECT path FROM corpus")
          .all()
          .map((row) => String(row.path)),
      );
    });
  }

  finish(commit: boolean) {
    this.attempt(({ db, remove }) => {
      if (commit) {
        this.files.assertWritable();
        for (const path of this.stale ?? []) remove.run(path);
      }
      db.exec(commit ? "COMMIT" : "ROLLBACK");
      this.stale = undefined;
    });
  }

  // 墓碑不可核验时清除已有投影，并暂停持久化。
  setVerified(verified: boolean) {
    this.verified = verified;
    if (!verified) this.clear();
  }

  batch<T>(work: () => T): T {
    if (!this.store || this.store.db.isTransaction) return work();
    this.attempt(({ db }) => db.exec("BEGIN IMMEDIATE"));
    let completed = false;
    try {
      const result = work();
      completed = true;
      return result;
    } finally {
      this.finish(completed);
    }
  }

  terms(doc: SearchDoc, compute: () => string[], bytes?: Uint8Array) {
    if (!this.verified) return;
    return this.attempt(({ read, save }) => {
      this.stale?.delete(doc.path);
      const row = read.get(doc.path);
      // 校验当前完整检索输入与缓存值的联合摘要，mtime、大小、Vault ID 均不是内容证据。
      const source = createHash("sha256")
        .update(bytes ?? doc.body)
        .digest();
      const metadata = JSON.stringify([doc.path, doc.kind, doc.id, doc.title, doc.tags]);
      const digest = (value: string) =>
        createHash("sha256").update(source).update(metadata).update(value).digest("hex");
      if (typeof row?.terms === "string" && digest(row.terms) === row.digest) {
        const terms: unknown = JSON.parse(row.terms);
        if (Array.isArray(terms) && terms.length === 4 && terms.every((term) => typeof term === "string"))
          return terms as string[];
      }
      const terms = compute();
      const value = JSON.stringify(terms);
      save.run(doc.path, digest(value), value);
      return terms;
    });
  }

  remove(path: string) {
    this.attempt(({ remove }) => remove.run(path));
  }

  clear() {
    this.attempt(({ db }) => db.exec("DELETE FROM corpus"));
  }

  close() {
    this.store?.db.close();
    this.store = undefined;
    this.stale = undefined;
  }
}
