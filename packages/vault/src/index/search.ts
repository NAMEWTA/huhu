import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { SearchCorpus } from "./search-corpus.js";

const CJK = /[㐀-鿿豈-﫿]/;

/** 中日韩文本按二元切分，其余按空白/标点分词并小写。 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const chunk of text.toLowerCase().split(/[\s\p{P}\p{S}]+/u)) {
    if (!chunk) continue;
    // Ordinary words are already lowercase and contain no characters needing
    // the legacy CJK split. Emit the identical chunk without rebuilding it.
    if (!CJK.test(chunk)) {
      tokens.push(chunk);
      continue;
    }
    let run = "";
    const flush = () => {
      if (run.length === 1) tokens.push(run);
      for (let i = 0; i + 1 < run.length; i++) tokens.push(run.slice(i, i + 2));
      run = "";
    };
    let word = "";
    for (const ch of chunk) {
      if (CJK.test(ch)) {
        if (word) {
          tokens.push(word);
          word = "";
        }
        run += ch;
      } else {
        flush();
        word += ch;
      }
    }
    flush();
    if (word) tokens.push(word);
  }
  return tokens;
}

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

export interface SearchOptions {
  kind?: string;
  limit?: number;
  allow?: (path: string) => boolean;
  relaxed?: boolean;
  scopeKey?: string;
  policyStamp?: string;
}

const insertDoc =
  "INSERT INTO docs(rowid, path, kind, title, entity_id, ftitle, fbody, ftags, fpath) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";

/**
 * 全文索引：Node 内置的 SQLite（`node:sqlite`）+ FTS5，内存库。倒排表由 SQLite 紧凑存放，不占 Engine 的 JS 堆
 * （原先的 JS 对象索引在 10,000 篇笔记时常驻内存超过 600 MiB 目标）。
 * 分词仍是本文件的 `tokenize`（中文二元切分、英文小写）：写入时把每个字段变成去重后的词表（空格分隔），
 * FTS5 只负责按空格切分与前缀匹配；查询用同一分词器，每个词都要命中（任意字段）。
 * 打分用 bm25，标题权重 3、标签 2、正文与路径 1。 */
export class SearchIndex {
  private db = SearchIndex.open();
  private ids = new Map<string, { id: number; source?: SearchSource }>();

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

  private documentTerms(doc: SearchDoc, source?: SearchSource) {
    const compute = () => [doc.title, doc.body, doc.tags, doc.path].map((value) => this.words(value));
    return this.corpus?.terms(doc, compute, source?.kind === "text" ? source.sha256 : undefined) ?? compute();
  }

  upsert(doc: SearchDoc, source?: SearchSource): void {
    if (this.uncertain) return;
    const id = this.ids.get(doc.path)?.id ?? this.reserved.get(doc.path) ?? ++this.sequence;
    this.drop(doc.path);
    const terms = this.documentTerms(doc, source);
    this.insert.run(id, doc.path, doc.kind, doc.title, doc.id ?? null, ...terms);
    this.reserved.delete(doc.path);
    this.ids.set(doc.path, { id, ...(source && { source }) });
  }

  /**
   * One synchronous application of a disjoint ordinary creation batch. The
   * corpus's own disk transaction is separate. Nothing observes a successful
   * memory batch before its FTS commit returns; an uncertain row/map outcome
   * forces the existing rebuild path instead of exposing a partial generation.
   */
  commitCreationBatch(mutate: () => undefined): void {
    if (this.uncertain || this.db.isTransaction) throw new Error("检索索引事务未就绪");
    try {
      this.db.exec("BEGIN");
      if (!this.db.isTransaction) throw new Error("检索索引事务尚未开始");
      mutate();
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
    this.ids.set(doc.path, { id, source });
    this.reserved.delete(doc.path);
    delete this.token;
    return true;
  }

  private drop(p: string) {
    delete this.token;
    this.invalidateVisibility();
    const id = this.ids.get(p)?.id;
    if (id !== undefined) {
      this.remove.run(id);
      this.ids.delete(p);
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
  }

  /** 释放数据库（索引被新建的一份替换后调用）。 */
  close(): void {
    delete this.token;
    this.reserved.clear();
    this.invalidateVisibility();
    this.ranking.delete(this.db);
    if (this.db.isOpen) this.db.close();
    this.ids.clear();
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

  // 仅缓存最近一个可见集合。每次重算授权，主体键不能替代物理路径与撤权检查。
  private visible(allow: (path: string) => boolean, key: string): DatabaseSync | undefined {
    const ids: number[] = [];
    try {
      for (const [path, { id }] of this.ids) if (allow(path)) ids.push(id);
    } catch (error) {
      this.invalidateVisibility();
      throw error;
    }
    const prior = this.partition;
    if (prior?.key === key && ids.length === prior.ids.length && ids.every((id, i) => id === prior.ids[i]))
      return prior.db;
    this.invalidateVisibility();
    if (!ids.length) return;
    if (ids.length === this.ids.size) return this.db;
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
    const db = opts.allow ? this.visible(opts.allow, JSON.stringify([opts.scopeKey, opts.policyStamp])) : this.db;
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
    ) as {
      path: string;
      kind: string;
      title: string;
      score: number;
      entity_id: string | null;
    }[];
    return rows.map(({ entity_id, ...row }) => (entity_id === null ? row : { ...row, id: entity_id }));
  }
}
