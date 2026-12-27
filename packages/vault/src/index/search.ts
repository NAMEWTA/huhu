import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import type { SearchCorpus } from "./search-corpus.js";
import { normalizeRelPath } from "../paths.js";
import { tokenize } from "./search-tokenizer.js";
export { tokenize } from "./search-tokenizer.js";

export type SearchSource =
  | { kind: "text"; fileKey: string; sha256: string }
  | { kind: "path"; fileKey: string }
  | { kind: "oversize"; fileKey: string };

export interface SearchDoc {
  path: string;
  kind: string;
  id?: string;
  title: string;
  body: string;
  tags: string;
}

export interface SearchHit {
  path: string;
  kind: string;
  id?: string;
  title: string;
  score: number;
}

type RankedRow = Omit<SearchHit, "id"> & { entity_id: string | null };

export interface SearchOptions {
  kind?: string;
  limit?: number;
  allow?: (path: string) => boolean;
  /** Internal, invocation-owned negative proof only. False/uncertain must
   * preserve the original per-path live allow check. A positive authorization
   * is never derived from this callback. */
  denyParent?: (parent: string) => boolean;
  relaxed?: boolean;
  scopeKey?: string;
  policyStamp?: string;
}

/**
 * Structural metadata only. Match the original normalized full logical key's
 * parent, including Unicode NFC/case behavior. Uncertain or root-level paths
 * are never put in an eligible shortcut group.
 */
function searchParent(relative: string): string | undefined {
  try {
    if (normalizeRelPath(relative) !== relative) return;
    const slash = relative.lastIndexOf("/");
    if (slash <= 0) return;
    const parent = relative.slice(0, slash);
    const fullKey = relative.normalize("NFC").toLowerCase();
    if (fullKey.slice(0, fullKey.lastIndexOf("/")) !== parent.normalize("NFC").toLowerCase()) return;
    return parent;
  } catch {
    return;
  }
}

const insertDoc =
  "INSERT INTO docs(rowid, path, kind, title, entity_id, ftitle, fbody, ftags, fpath) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
const FRESH_INSERT_ROWS = 64;
const nextDocValues = ", (?, ?, ?, ?, ?, ?, ?, ?, ?)";
type FreshInsertBatch = {
  expected: readonly { path: string }[];
  next: number;
  rows: { path: string; id: number; source: SearchSource; parent: string | undefined }[];
  values: SQLInputValue[];
};

/**
 * 全文索引：Node 内置的 SQLite（`node:sqlite`）+ FTS5，内存库。倒排表由 SQLite 紧凑存放，不占 Engine 的 JS 堆
 * （原先的 JS 对象索引在 10,000 篇笔记时常驻内存超过 600 MiB 目标）。
 * 分词使用 `tokenize`（中文二元切分、英文小写）：写入时把每个字段变成去重后的词表（空格分隔），
 * FTS5 只负责按空格切分与前缀匹配；查询用同一分词器，每个词都要命中（任意字段）。
 * 打分用 bm25，标题权重 3、标签 2、正文与路径 1。 */
export class SearchIndex {
  private db = SearchIndex.open();
  private ids = new Map<string, { id: number; source?: SearchSource; parent?: string }>();
  // Pure path membership only; never a cached access decision or filesystem identity.
  private parentCounts = new Map<string, number>();

  private uncertain = false;
  get needsRebuild(): boolean {
    return this.uncertain;
  }

  sourceOf(relative: string): Readonly<SearchSource> | undefined {
    return this.uncertain ? undefined : this.ids.get(relative)?.source;
  }
  private reserved = new Map<string, number>();
  private sequence = 0;
  private token?: symbol;

  get generation() {
    return (this.token ??= Symbol());
  }

  private partition?: { key: string; ids: number[]; db: DatabaseSync };
  // SQL shape only: at most two statements per live FTS connection.
  // The statement never carries a reusable principal, authorization or result.
  private readonly ranking = new WeakMap<DatabaseSync, [all?: StatementSync, kind?: StatementSync]>();
  private insert = this.db.prepare(insertDoc);
  private remove = this.db.prepare("DELETE FROM docs WHERE rowid = ?");
  // At most one full and one tail SQL shape, only bound to this FTS connection.
  private freshFullInsert?: StatementSync;
  private freshTailInsert?: { rows: number; statement: StatementSync };
  private freshInsertBatch: FreshInsertBatch | undefined;

  constructor(
    private readonly tokenizer = { index: tokenize, query: tokenize },
    private readonly corpus?: SearchCorpus,
  ) {}

  invalidateVisibility(invalidateGeneration = false) {
    if (invalidateGeneration) delete this.token;
    if (this.partition) {
      this.ranking.delete(this.partition.db);
      this.partition.db.close();
    }
    delete this.partition;
  }

  private static open(): DatabaseSync {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(
        `CREATE VIRTUAL TABLE docs USING fts5(path UNINDEXED, kind UNINDEXED, title UNINDEXED, entity_id UNINDEXED, ftitle, fbody, ftags, fpath, tokenize = 'unicode61 remove_diacritics 0')`,
      );
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  /** 词表：去重后以空格连接；FTS5 的 unicode61 分词器会按空白与标点再切一次，词内不含这些字符，所以与 `tokenize` 的结果一致。 */
  private words(text: string): string {
    return [...new Set(this.tokenizer.index(text))].join(" ");
  }

  private computeDocumentTerms(doc: SearchDoc): string[] {
    return [doc.title, doc.body, doc.tags, doc.path].map((value) => this.words(value));
  }

  // Weak invocation-owned token and parent syntax, bound to this connection and
  // the exact immutable document, not to a path, policy or mutable source.
  private readonly preparedRows = new WeakMap<SearchDoc, { terms: string[]; parent: string | undefined }>();
  prepareDocument(doc: SearchDoc, source?: SearchSource): SearchDoc {
    const exact = Object.freeze({ ...doc });
    const terms = this.computeDocumentTerms(exact);
    Object.freeze(terms);
    this.preparedRows.set(exact, { terms, parent: searchParent(exact.path) });
    // This is only pure preparation. The real corpus is still read, checked
    // and committed in the original final transaction for the actual source.
    if (source?.kind === "text") this.corpus?.prepareDocumentTerms(exact, terms, source.sha256);
    return exact;
  }

  private documentTerms(doc: SearchDoc, source?: SearchSource, prepared = this.preparedRows.get(doc)) {
    this.preparedRows.delete(doc);
    const compute = () => prepared?.terms ?? this.computeDocumentTerms(doc);
    // Even for a prepared row, the actual current corpus validates and writes
    // its own terms in the original transaction; no persisted proof is cached.
    return this.corpus?.terms(doc, compute, source?.kind === "text" ? source.sha256 : undefined) ?? compute();
  }

  private addPath(relative: string, id: number, source: SearchSource | undefined, parent: string | undefined) {
    this.ids.set(relative, { id, ...(source && { source }), ...(parent && { parent }) });
    if (parent) this.parentCounts.set(parent, (this.parentCounts.get(parent) ?? 0) + 1);
  }

  private flushFreshInsert(batch: FreshInsertBatch) {
    const rows = batch.rows.length;
    if (!rows) return;
    let stmt: StatementSync;
    if (rows === 1) stmt = this.insert;
    else if (rows === FRESH_INSERT_ROWS)
      stmt = this.freshFullInsert ??= this.db.prepare(insertDoc + nextDocValues.repeat(rows - 1));
    else {
      if (this.freshTailInsert?.rows !== rows) {
        this.freshTailInsert = { rows, statement: this.db.prepare(insertDoc + nextDocValues.repeat(rows - 1)) };
      }
      stmt = this.freshTailInsert.statement;
    }
    // Each explicit original rowid is inserted in order in the actual FTS5
    // statement. Bookkeeping follows successful SQL; the outer commit and
    // quarantine still own publication.
    stmt.run(...batch.values);
    for (const row of batch.rows) this.addPath(row.path, row.id, row.source, row.parent);
    batch.rows = [];
    batch.values = [];
  }

  upsert(doc: SearchDoc, source?: SearchSource): void {
    if (this.uncertain) return;
    const batch = this.freshInsertBatch;
    if (batch) {
      const prepared = this.preparedRows.get(doc);
      if (
        batch.expected[batch.next]?.path !== doc.path ||
        this.ids.has(doc.path) ||
        this.reserved.has(doc.path) ||
        !prepared ||
        source?.kind !== "text"
      )
        throw new Error("新建索引批次不再符合原有顺序");
      const id = ++this.sequence;
      this.drop(doc.path);
      // Every actual current corpus read, digest validation and save remains
      // in documentTerms. Only the FTS5 INSERT shape is grouped.
      const terms = this.documentTerms(doc, source, prepared);
      batch.values.push(id, doc.path, doc.kind, doc.title, doc.id ?? null, ...terms);
      batch.rows.push({ path: doc.path, id, source, parent: prepared.parent });
      batch.next++;
      if (batch.rows.length === FRESH_INSERT_ROWS) this.flushFreshInsert(batch);
      return;
    }
    const id = this.ids.get(doc.path)?.id ?? this.reserved.get(doc.path) ?? ++this.sequence;
    this.drop(doc.path);
    const terms = this.documentTerms(doc, source);
    this.insert.run(id, doc.path, doc.kind, doc.title, doc.id ?? null, ...terms);
    this.reserved.delete(doc.path);
    this.addPath(doc.path, id, source, searchParent(doc.path));
  }

  /**
   * One synchronous application of a disjoint ordinary creation batch. The
   * corpus's own disk transaction is separate. Nothing observes a successful
   * memory batch before its FTS commit returns; an uncertain row/map outcome
   * forces the existing rebuild path instead of exposing a partial generation.
   */
  commitCreationBatch(mutate: () => undefined, fresh?: readonly { path: string }[]): void {
    if (this.uncertain || this.db.isTransaction) throw new Error("检索索引事务未就绪");
    // The already-admitted pure fresh rows can use an ordered statement group.
    // Reserved, existing, mixed or small work retains the original row path.
    const batch: FreshInsertBatch | undefined =
      fresh &&
      fresh.length >= FRESH_INSERT_ROWS &&
      new Set(fresh.map(({ path }) => path)).size === fresh.length &&
      fresh.every(({ path }) => !this.ids.has(path) && !this.reserved.has(path))
        ? { expected: fresh, next: 0, rows: [], values: [] }
        : undefined;
    try {
      this.db.exec("BEGIN");
      if (!this.db.isTransaction) throw new Error("检索索引事务尚未开始");
      this.freshInsertBatch = batch;
      mutate();
      if (batch) {
        if (batch.next !== batch.expected.length) throw new Error("新建索引批次未完整登记");
        this.flushFreshInsert(batch);
      }
      this.db.exec("COMMIT");
      if (this.db.isTransaction) throw new Error("检索索引事务尚未结束");
    } catch (error) {
      this.uncertain = true;
      delete this.token;
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
      } catch {
        // Even a failed rollback must leave this generation unavailable.
      }
      throw error;
    } finally {
      this.freshInsertBatch = undefined;
    }
  }

  /** One previously withdrawn, currently absent row. No async or filesystem call inside the FTS transaction. */
  restoreMissing(doc: SearchDoc, source: SearchSource, confirm: () => boolean): boolean {
    const id = this.reserved.get(doc.path);
    if (this.uncertain || id === undefined || this.ids.has(doc.path) || this.db.isTransaction) return false;
    const terms = this.documentTerms(doc, source);
    if (!confirm() || this.reserved.get(doc.path) !== id || this.ids.has(doc.path)) return false;
    const find = this.db.prepare("SELECT rowid FROM docs WHERE rowid = ?");
    const quarantine = () => {
      this.uncertain = true;
      delete this.token;
      return false;
    };
    if (find.get(id)) return quarantine();
    this.invalidateVisibility();
    try {
      this.db.exec("BEGIN");
      this.insert.run(id, doc.path, doc.kind, doc.title, doc.id ?? null, ...terms);
      this.db.exec("COMMIT");
      if (this.db.isTransaction) throw new Error("索引行未确认提交");
    } catch {
      try {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
        if (this.db.isTransaction || find.get(id)) return quarantine();
      } catch {
        return quarantine();
      }
      return false;
    }
    this.addPath(doc.path, id, source, searchParent(doc.path));
    this.reserved.delete(doc.path);
    delete this.token;
    return true;
  }

  private drop(p: string) {
    delete this.token;
    this.invalidateVisibility();
    const row = this.ids.get(p);
    if (row !== undefined) {
      this.remove.run(row.id);
      this.ids.delete(p);
      if (row.parent) {
        const count = this.parentCounts.get(row.parent)! - 1;
        if (count === 0) this.parentCounts.delete(row.parent);
        else this.parentCounts.set(row.parent, count);
      }
    }
  }

  /** 撤回只保留与快照顺序对应的行号，不保留正文、词表或标题。 */
  withdraw(p: string) {
    if (this.uncertain) return;
    if (!this.reserved.has(p)) this.reserved.set(p, this.ids.get(p)?.id ?? ++this.sequence);
    this.drop(p);
  }

  removePath(p: string): void {
    if (this.uncertain) return;
    this.reserved.delete(p);
    this.drop(p);
  }

  clear(): void {
    delete this.token;
    this.reserved.clear();
    this.invalidateVisibility();
    this.db.exec("DELETE FROM docs");
    this.ids.clear();
    this.parentCounts.clear();
  }

  /** 释放数据库（索引被新建的一份替换后调用）。 */
  close(): void {
    delete this.token;
    this.reserved.clear();
    this.invalidateVisibility();
    this.ranking.delete(this.db);
    if (this.db.isOpen) this.db.close();
    this.ids.clear();
    this.parentCounts.clear();
  }

  get size(): number {
    return this.ids.size;
  }

  /** Logical SQLite page footprint, including FTS shadow tables and free pages. */
  get storageBytes(): number {
    const pages = this.db.prepare("PRAGMA page_count").get()?.page_count;
    const pageSize = this.db.prepare("PRAGMA page_size").get()?.page_size;
    return Number(pages) * Number(pageSize);
  }

  /** If a delivery guard cannot independently confirm an omitted group,
   * restore its paths in their ORIGINAL global order relative to every other
   * path still needing examination. The caller owns the generation proof. */
  recheckSearchPaths(provenDenied: ReadonlySet<string>, verify: (path: string) => boolean): boolean {
    if (this.uncertain) return false;
    for (const [relative, { parent }] of this.ids) {
      if ((!parent || !provenDenied.has(parent)) && !verify(relative)) return false;
    }
    return true;
  }

  // A proven negative can exclude a group. Every remaining path still
  // requires the caller's own live authorization, in original global order.
  private excludedParents(denyParent?: SearchOptions["denyParent"]) {
    let excluded: Set<string> | undefined;
    let skipped = 0;
    if (denyParent) {
      for (const [parent, count] of this.parentCounts) {
        if (denyParent(parent)) {
          (excluded ??= new Set()).add(parent);
          skipped += count;
        }
      }
    }
    return skipped === this.ids.size ? null : excluded;
  }

  *searchCandidates(denyParent: (parent: string) => boolean) {
    const excluded = this.excludedParents(denyParent);
    if (excluded === null) return;
    for (const [relative, { parent }] of this.ids) {
      if (!parent || !excluded?.has(parent)) yield relative;
    }
  }

  // 仅缓存最近一个可见集合。每次重算授权，主体键不能替代物理路径与撤权检查。
  private visible(
    allow: (path: string) => boolean,
    key: string,
    denyParent?: SearchOptions["denyParent"],
  ): DatabaseSync | undefined {
    const prior = this.partition?.key === key ? this.partition : undefined;
    // 只计数本次已逐项通过授权、行号与原分区（无分区时为 1..n）相同的前缀。
    // 稳定分区和连续的全可见语料无需另存整份行号，首次分歧才复制已确认部分。
    let prefix = 0;
    let ids: number[] | undefined;
    const copyPrefix = () => (prior ? prior.ids.slice(0, prefix) : Array.from({ length: prefix }, (_, i) => i + 1));
    try {
      const excluded = this.excludedParents(denyParent);
      if (excluded !== null) {
        for (const [path, { id, parent }] of this.ids) {
          if ((parent && excluded?.has(parent)) || !allow(path)) continue;
          if (!ids && id === (prior ? prior.ids[prefix] : prefix + 1)) prefix++;
          else (ids ??= copyPrefix()).push(id);
        }
      }
    } catch (error) {
      this.invalidateVisibility();
      throw error;
    }
    const count = ids?.length ?? prefix;
    const current = this.partition;
    if (current?.key === key && count === current.ids.length) {
      // 授权回调可能重入并关闭原分区。若已替换，必须与当前分区重新逐项比较。
      const same = current === prior ? !ids : (ids ??= copyPrefix()).every((id, i) => id === current.ids[i]);
      if (same) return current.db;
    }
    this.invalidateVisibility();
    if (!count) return;
    if (count === this.ids.size) return this.db;
    ids ??= copyPrefix();
    const db = SearchIndex.open();
    try {
      db.exec("BEGIN");
      const insert = db.prepare(insertDoc);
      const row = this.db.prepare("SELECT * FROM docs WHERE rowid = ?");
      for (const id of ids) {
        const doc = row.get(id)!;
        // 分区使用主库行号，撤回再恢复也不改变同分行的顺序。
        insert.run(
          id,
          doc.path!,
          doc.kind!,
          doc.title!,
          doc.entity_id ?? null,
          doc.ftitle!,
          doc.fbody!,
          doc.ftags!,
          doc.fpath!,
        );
      }
      db.exec("COMMIT");
      this.partition = { key, ids, db };
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  private rankStatement(db: DatabaseSync, kind: boolean): StatementSync {
    let statements = this.ranking.get(db);
    if (!statements) {
      statements = [];
      this.ranking.set(db, statements);
    }
    const slot = kind ? 1 : 0;
    return (statements[slot] ??= db.prepare(
      `SELECT path, kind, title, entity_id, -bm25(docs, 0, 0, 0, 0, 3.0, 1.0, 2.0, 1.0) AS score FROM docs WHERE docs MATCH ?${kind ? " AND kind = ?" : ""} ORDER BY score DESC, rowid LIMIT ?`,
    ));
  }

  query(term: string, opts: SearchOptions = {}): SearchHit[] {
    if (this.uncertain) return [];
    const db = opts.allow
      ? this.visible(opts.allow, JSON.stringify([opts.scopeKey, opts.policyStamp]), opts.denyParent)
      : this.db;
    if (!db) return [];
    const toks = [...new Set(this.tokenizer.query(term))];
    if (toks.length === 0) return [];
    // 每个词：双引号包住（词里的双引号翻倍），加 * 表示前缀；词之间是 AND
    const terms = toks.map((t) => `"${t.replace(/"/g, '""')}"*`);
    const match = opts.relaxed
      ? terms.flatMap((first, i) => terms.slice(i + 1).map((second) => `(${first} AND ${second})`)).join(" OR ")
      : terms.join(" AND ");
    if (!match) return [];
    const rows = this.rankStatement(db, !!opts.kind).all(
      match,
      ...(opts.kind ? [opts.kind] : []),
      opts.limit ?? 50,
    ) as RankedRow[];
    return rows.map(({ entity_id, ...row }) => (entity_id === null ? row : { ...row, id: entity_id }));
  }
}
