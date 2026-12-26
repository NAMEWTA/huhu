import { createHash } from "node:crypto";
import { closeSync, lstatSync, mkdirSync, openSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { VaultFiles } from "../write.js";
import type { SearchDoc, SearchSource } from "./search.js";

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

// 文本使用完整内容摘要。其他两类仅按路径生成元数据，不因文件时间改变而产生新词项。
function projection(source: Readonly<SearchSource> | undefined) {
  return source?.kind === "text" ? source.sha256 : source?.kind;
}

export class SearchCorpus {
  private store: ReturnType<typeof statements> | undefined;
  private stale: Set<string> | undefined;
  private pending = new Set<string>();
  private clearPending = false;
  private reconciled = false;

  requireInitialCleanup() {
    if (!this.reconciled) this.requestPurge(null);
  }
  private cleanupFailure?: unknown;
  private manualFailure?: unknown;
  private ioFailure?: unknown;
  // null 表示整代未提交，只有完整重建或已确认的全清才能解除。
  private unwritten: Set<string> | null = new Set();
  private readonly liveBefore = new Map<string, string | undefined>();

  // 仅在重建让出时记录在用索引真正被改写的行。多次刷新仍对照第一次改写前的内容。
  trackLive(path: string, source: Readonly<SearchSource> | undefined) {
    if (!this.liveBefore.has(path)) this.liveBefore.set(path, projection(source));
  }

  settleLive(published: boolean, current: (path: string) => Readonly<SearchSource> | undefined) {
    if (!published && this.verified()) {
      const missing: string[] = [];
      for (const [path, before] of this.liveBefore) {
        const after = current(path);
        if (after && projection(after) !== before) missing.push(path);
      }
      if (missing.length) this.recordPersistence(missing, false);
    }
    this.liveBefore.clear();
  }

  recordPersistence(paths: Iterable<string> | null, persisted: boolean) {
    if (paths === null) this.unwritten = persisted ? new Set() : null;
    else if (this.unwritten) {
      for (const p of paths) {
        if (persisted) this.unwritten.delete(p);
        else this.unwritten.add(p);
      }
    }
    if (this.unwritten?.size === 0) this.ioFailure = undefined;
    else this.ioFailure ??= new Error("检索缓存尚未同步");
  }

  constructor(
    private readonly files: VaultFiles,
    private readonly verified: () => boolean,
  ) {}

  get failure() {
    return this.cleanupFailure ?? this.manualFailure ?? this.ioFailure;
  }

  get mandatoryPending() {
    return this.clearPending || this.pending.size > 0;
  }

  get cleanupPending() {
    return this.mandatoryPending || this.manualFailure !== undefined;
  }

  private connect() {
    if (!this.store) {
      const db = openCorpus(this.files);
      try {
        this.store = statements(db);
      } catch (error) {
        db.close();
        throw error;
      }
    }
    return this.store;
  }

  // 每次事务只由启动者完成。打开失败时本批仅构建内存，不在遍历中逐行重连。
  begin(rebuild = false): boolean {
    if (!this.verified() || this.mandatoryPending) return false;
    try {
      this.files.assertWritable();
      const { db } = this.connect();
      db.exec("BEGIN IMMEDIATE");
      if (rebuild)
        this.stale = new Set(
          db
            .prepare("SELECT path FROM corpus")
            .all()
            .map((row) => String(row.path)),
        );
      return true;
    } catch (error) {
      this.ioFailure = error;
      this.close();
      return false;
    }
  }

  finish(commit: boolean, completeRebuild = false): boolean {
    try {
      if (!this.store?.db.isTransaction) return false;
      const { db, remove } = this.store;
      if (commit) {
        this.files.assertWritable();
        for (const path of this.stale ?? []) remove.run(path);
      }
      db.exec(commit ? "COMMIT" : "ROLLBACK");
      if (db.isTransaction) throw new Error("检索缓存事务尚未结束");
      if (commit) {
        if (this.stale) {
          this.reconciled = true;
          if (completeRebuild) this.manualFailure = undefined;
        }
      }
      this.stale = undefined;
      return true;
    } catch (error) {
      this.ioFailure = error;
      this.close();
      return false;
    }
  }

  get rebuilding() {
    return this.stale !== undefined;
  }

  requestPurge(paths: ReadonlySet<string> | null) {
    if (paths === null) this.clearPending = true;
    else for (const p of paths) this.pending.add(p);
  }

  reconcileCleanup() {
    return !this.mandatoryPending || this.deleteAndConfirm(false);
  }

  clearExplicitly() {
    return this.deleteAndConfirm(true);
  }

  // 全清优先。冻结这一批，重入时新登记的请求只能由下一次独立提交核销。
  private deleteAndConfirm(manual: boolean) {
    const full = manual || this.clearPending;
    const priorFull = this.clearPending;
    const paths = this.pending;
    this.pending = new Set();
    this.clearPending = false;
    try {
      if (this.rebuilding && !this.finish(false)) throw this.ioFailure ?? new Error("无法撤销索引事务");
      this.files.assertWritable();
      const { db, remove, read } = this.connect();
      db.exec("BEGIN IMMEDIATE");
      if (full) db.exec("DELETE FROM corpus");
      else for (const path of paths) remove.run(path);
      this.files.assertWritable();
      db.exec("COMMIT");
      if (
        db.isTransaction ||
        (full ? db.prepare("SELECT 1 FROM corpus LIMIT 1").get() : [...paths].some((p) => read.get(p)))
      )
        throw new Error("检索缓存仍有待清理的记录");
      if (full) this.reconciled = true;
      this.cleanupFailure = undefined;
      // 独立清理可能已经提前回滚候选事务，结算时不得再次挂回已确认删除的行。
      if (full) this.liveBefore.clear();
      else for (const path of paths) this.liveBefore.delete(path);
      this.recordPersistence(full ? null : paths, true);
      if (manual) this.manualFailure = undefined;
      return !this.mandatoryPending;
    } catch (error) {
      this.close();
      if (priorFull) this.clearPending = true;
      this.requestPurge(paths);
      if (manual) this.manualFailure = error;
      else this.cleanupFailure = error;
      return false;
    }
  }

  private readonly prepared = new WeakMap<
    SearchDoc,
    { terms: string[]; sourceDigest: string; value: string; digest: string }
  >();

  private digestFor(doc: SearchDoc, sourceDigest?: string) {
    const source = sourceDigest ? Buffer.from(sourceDigest, "hex") : createHash("sha256").update(doc.body).digest();
    const metadata = JSON.stringify([doc.path, doc.kind, doc.id, doc.title, doc.tags]);
    return (value: string) => createHash("sha256").update(source).update(metadata).update(value).digest("hex");
  }

  /** Pure, invocation-owned preparation; no access to the durable store or
   * current authority. Both the projection and token array must be immutable. */
  prepareDocumentTerms(doc: SearchDoc, terms: string[], sourceDigest: string) {
    if (
      !Object.isFrozen(doc) ||
      !Object.isFrozen(terms) ||
      terms.length !== 4 ||
      terms.some((term) => typeof term !== "string")
    )
      return;
    const value = JSON.stringify(terms);
    this.prepared.set(doc, { terms, sourceDigest, value, digest: this.digestFor(doc, sourceDigest)(value) });
  }

  terms(doc: SearchDoc, compute: () => string[], sourceDigest?: string) {
    const candidate = this.prepared.get(doc);
    this.prepared.delete(doc);
    const prepared = candidate?.sourceDigest === sourceDigest ? candidate : undefined;
    if (!this.store?.db.isTransaction || !this.verified() || this.mandatoryPending) return;
    try {
      const { read, save } = this.store;
      this.stale?.delete(doc.path);
      const row = read.get(doc.path);
      // 校验当前完整检索输入与缓存值的联合摘要，mtime、大小、Vault ID 均不是内容证据。
      // The actual current row is still read. If it differs from the exact
      // prepared terms/digest, preserve the original complete row validation
      // (including an older, valid tokenizer's stored terms).
      if (prepared && row?.terms === prepared.value && row.digest === prepared.digest) return prepared.terms;
      let calculate: ((value: string) => string) | undefined;
      const digest = (value: string) => (calculate ??= this.digestFor(doc, sourceDigest))(value);
      if (typeof row?.terms === "string" && digest(row.terms) === row.digest) {
        const terms: unknown = JSON.parse(row.terms);
        if (Array.isArray(terms) && terms.length === 4 && terms.every((term) => typeof term === "string"))
          return terms as string[];
      }
      const terms = compute();
      if (prepared && prepared.terms === terms) save.run(doc.path, prepared.digest, prepared.value);
      else {
        const value = JSON.stringify(terms);
        save.run(doc.path, digest(value), value);
      }
      return terms;
    } catch (error) {
      this.ioFailure = error;
      this.close();
      return;
    }
  }

  close() {
    const store = this.store;
    this.store = undefined;
    this.stale = undefined;
    try {
      store?.db.close();
    } catch (error) {
      this.ioFailure = error;
    }
  }
}
