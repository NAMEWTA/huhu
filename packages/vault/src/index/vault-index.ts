import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  realpathSync,
  readSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { errors, HuhuError, KINDS } from "@huhu/contracts";
import { parseFrontmatter } from "../semantic/frontmatter.js";
import { normalizeRelPath } from "../paths.js";
import { isIgnored, SnapshotIncomplete, takeSnapshot, type FileInfo } from "../watch/snapshot.js";
import { folderNoteDir, folderNoteLinkTargets } from "../markdown/folder-note.js";
import { parseWikiLinks, type WikiLink } from "./links.js";
import { directoryInstance, RootChanged, type ReadOnlyRoot } from "../identity.js";
import type { VaultFiles } from "../write.js";
import { SearchCorpus } from "./search-corpus.js";
import { SearchIndex, type SearchDoc, type SearchHit, type SearchOptions, type SearchSource } from "./search.js";

const MAX_INDEX_BYTES = 10 * 1024 * 1024;
// An individual synchronous observation still cannot guarantee a host's I/O
// latency. Only small ordinary text files qualify for cooperative staging.
const WATCH_STAGE_MAX_BYTES = 64 * 1024;
const WATCH_STAGE_BUDGET_MS = 8;
const WATCH_STAGE_ROWS = 32;
const WATCH_STAGE_MAX_ROWS = 4096;
// The base maps can be much larger than the watcher batch. Copy them in
// private bounded turns, before the final native confirmation transaction.
const WATCH_STAGE_PROJECTION_ROWS = 512;

export function searchFileKey(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.ctimeNs, info.mtimeNs, info.birthtimeNs].join("\0");
}

type FileKeyFields = Pick<BigIntStats, "dev" | "ino" | "size" | "ctimeNs" | "mtimeNs" | "birthtimeNs">;

// Exactly the six fields in searchFileKey. Only compare current, independently
// obtained BigIntStats (or the immutable values copied from the first one).
// The decimal string identity is still emitted for every accepted source.
function sameFileKey(a: FileKeyFields, b: FileKeyFields): boolean {
  return (
    a.dev === b.dev &&
    a.ino === b.ino &&
    a.size === b.size &&
    a.ctimeNs === b.ctimeNs &&
    a.mtimeNs === b.mtimeNs &&
    a.birthtimeNs === b.birthtimeNs
  );
}

export interface SearchAccess {
  realRelative: string;
  stat: BigIntStats;
  dynamic: boolean;
  sha256?: string;
}

const regular = (info: BigIntStats) => info.isFile() && info.nlink === 1n;
const sourceDigest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

// 沿用库路径守卫的规范化和真实路径规则。即使链接仍在库内，也不能换到另一个逻辑目录。
function sameDirectory(root: string, dir: string, binding?: ReadOnlyRoot) {
  const actual = realpathSync.native(path.join(root, dir));
  const expected = binding?.physical ?? realpathSync.native(root);
  if (binding && !binding.current()) return false;
  const logical = path.join(expected, dir);
  // Exact strings prove path.relative(logical, actual) === "" without a
  // second normalization. Different spellings retain the original platform
  // comparator (notably Windows case/volume rules); neither realpath is cached.
  return logical === actual || path.relative(logical, actual) === "";
}

/** 只接受同一文件完整读出的原字节。内容增长超限时仅允许当前路径的元数据行。 */
function readIndexBytes(root: string, rel: string, expected: BigIntStats, binding?: ReadOnlyRoot) {
  const dir = path.posix.dirname(rel);
  if (normalizeRelPath(rel) !== rel || !sameDirectory(root, dir, binding)) return;
  const abs = path.join(root, rel);
  const fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd, { bigint: true });
    // Keep the original first observation at this exact point, before any
    // reads/checks. Do not rely on a later mutable stat object as the baseline.
    const key: FileKeyFields = {
      dev: expected.dev,
      ino: expected.ino,
      size: expected.size,
      ctimeNs: expected.ctimeNs,
      mtimeNs: expected.mtimeNs,
      birthtimeNs: expected.birthtimeNs,
    };
    if (!regular(stat) || !sameFileKey(stat, key) || stat.size > MAX_INDEX_BYTES || !sameDirectory(root, dir, binding))
      return;
    const bytes = Buffer.allocUnsafe(Number(stat.size) + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    const after = fstatSync(fd, { bigint: true });
    const current = lstatSync(abs, { bigint: true });
    if (!sameDirectory(root, dir, binding) || !regular(after) || !regular(current)) return;
    // All physical observations and byte checks stay in their original order.
    // Serialize the exact confirmed file key once, never an old observation.
    if (!sameFileKey(after, current)) return;
    if (current.size > MAX_INDEX_BYTES) return { kind: "oversize" as const, fileKey: searchFileKey(current) };
    if (length !== Number(stat.size) || !sameFileKey(current, key)) return;
    const data = bytes.subarray(0, length);
    return { kind: "text" as const, fileKey: searchFileKey(current), sha256: sourceDigest(data), bytes: data };
  } finally {
    closeSync(fd);
  }
}

function cleanupError() {
  return new HuhuError("WRITE_PARTIAL", "未能确认磁盘搜索索引已清除。请检查文件占用和可用空间后重试。", {
    retryable: true,
    details: { reason: "SEARCH_CACHE_CLEAR_FAILED" },
  });
}

type Changes = { path: string; change: "created" | "modified" | "deleted" | "renamed"; from?: string }[];

export interface TreeEntry {
  path: string;
  type: "file" | "dir";
  size: number;
  mtimeMs: number;
}

interface NoteMeta {
  path: string;
  title: string;
  tags: string[];
  links: WikiLink[];
}

type PreparedCreation = {
  doc: SearchDoc;
  source: Extract<SearchSource, { kind: "text" }>;
  note?: NoteMeta;
  stat: BigIntStats;
};

type PreparedCreationProjection = {
  rows: PreparedCreation[];
  sourceTree: Map<string, TreeEntry>;
  sourceNotes: Map<string, NoteMeta>;
  sourceFailures: Set<string>;
  revision: number;
  tree: Map<string, TreeEntry>;
  notes: Map<string, NoteMeta>;
};

export interface BuildProgress {
  indexing: boolean;
}

/** 内存索引：路径树、笔记元数据、反链、全文检索。构建可取消，取消保留旧索引。 */
export class VaultIndex {
  private tree = new Map<string, TreeEntry>();
  private sortedPaths: string[] | undefined;
  private revision = 0;
  private notes = new Map<string, NoteMeta>();
  private search: SearchIndex;
  private _indexing = false;
  private cancelRequested = false;
  private closed = false;
  private building: Promise<boolean> | undefined;
  private watchPreparation: Promise<void> | undefined;
  private watchEpoch = 0;
  /** 已经完成过一次内容索引（之后重建才有“旧索引”可以保留）。 */
  private built = false;
  private awaitingFirstBuild = false;
  private searchCleared = false;
  private failedPaths = new Set<string>();
  /** 重建期间被监听器/自写更新过的路径：新索引换上后按磁盘现状补一遍，避免这些更新被整体替换冲掉。 */
  private dirty = new Set<string>();

  private readonly corpus?: SearchCorpus;
  // 最近要求的集合与实际屏蔽集合分开。清除得到确认后才能重新读取已解除屏蔽的文件。
  private requested: ReadonlySet<string> | null = new Set();
  private withdrawn = new Set<string>();

  private readonly root: string;
  private readonly binding: ReadOnlyRoot | undefined;
  private readonly removeRootListener: (() => void) | undefined;
  private publishedRevision: number | undefined = 0;
  // 手动重建可以先恢复查询，监听基线仍须用自己的共享快照完成对账。
  private watchedRevision = 0;
  private recoveryFailure: { files: Map<string, FileInfo | undefined>; retried: boolean } | undefined;

  constructor(root: string, files?: VaultFiles) {
    this.binding = files?.readOnlyRoot;
    this.root = this.binding?.physical ?? root;
    // 只有由 Engine 传入本库可写句柄才能落盘。普通目录及只读会话不触碰原库缓存。
    if (files && !files.readOnly && files.root === root)
      this.corpus = new SearchCorpus(files, () => this.requested !== null);
    this.search = new SearchIndex(undefined, this.corpus);
    this.removeRootListener = this.binding?.onLost(() => {
      this.recoveryFailure = undefined;
      this.cancel();
      this.revision++;
      this.search.invalidateVisibility(true);
    });
  }

  // 路径恢复并不证明旧投影有效。只有针对原实例的完整构建可以解除隔离。
  get rootUnavailable() {
    return !!this.binding && (!this.binding.current() || this.binding.revision !== this.publishedRevision);
  }

  private snapshot(recovering = false) {
    const binding = this.binding;
    const revision = binding?.revision;
    try {
      return takeSnapshot(
        this.root,
        recovering ? "verify" : false,
        undefined,
        binding ? () => binding.assertCurrent(revision) : undefined,
        recovering,
      );
    } catch (error) {
      if (error instanceof RootChanged || (recovering && error instanceof SnapshotIncomplete)) return;
      throw error;
    }
  }

  private retirementFailure?: unknown;

  // 新代次已发布。退役失败需要报告，但不能把管理版本留在旧代次。
  private retire(previous: SearchIndex) {
    try {
      previous.close();
      this.retirementFailure = undefined;
    } catch (error) {
      this.retirementFailure = error;
    }
  }

  get searchCacheFailure() {
    return this.corpus?.failure ?? this.retirementFailure;
  }

  get searchCleanupPending() {
    return this.corpus?.cleanupPending ?? false;
  }

  get searchGeneration() {
    return this.search.generation;
  }

  invalidateVisibility(withdrawn?: ReadonlySet<string> | null): boolean {
    if (this.closed) return false;
    this.search.invalidateVisibility(withdrawn === null);
    if (withdrawn === undefined) return !this.corpus?.mandatoryPending;
    this.requested = withdrawn === null ? null : new Set(withdrawn);
    for (const rel of this.requested ?? []) {
      if (this.withdrawn.has(rel)) continue;
      this.withdrawn.add(rel);
      this.notes.delete(rel);
      this.search.withdraw(rel);
      if (this._indexing) this.dirty.add(rel);
    }
    this.corpus?.requestPurge(this.requested);
    const result = this.syncProjections([]);
    return result.confirmed && !result.failed.size;
  }

  private reconcileCleanup() {
    if (!this.corpus?.mandatoryPending) return true;
    if (this._indexing) this.cancel();
    return this.corpus.reconcileCleanup();
  }

  get indexing(): boolean {
    return this._indexing || this.watchPreparation !== undefined;
  }

  private recoveryAttempt(snapshot: Map<string, FileInfo>, automatic: boolean) {
    const prior = this.recoveryFailure;
    if (!prior) return "first";
    let changed = false;
    const names = new Map<string, Set<string> | null>();
    for (const [rel, before] of prior.files) {
      const now = snapshot.get(rel);
      if (!now) {
        // 摘要读取失败也会使路径从快照消失。只有实际目录项缺失才按移除处理。
        if (!this.firstMissingPrefix(rel, names)) return "wait";
        changed = true;
      } else if (
        !before ||
        now.identity !== before.identity ||
        now.revision !== before.revision ||
        now.size !== before.size ||
        (now.hash !== null && before.hash !== null && now.hash !== before.hash)
      )
        changed = true;
    }
    if (changed) return "first";
    return automatic && prior.retried ? "wait" : "retry";
  }

  /** 先同步给出路径树，再后台（分批让出事件循环）建立内容索引。 */
  async build(signal?: AbortSignal, snapshot?: ReturnType<typeof takeSnapshot>): Promise<boolean> {
    if (this.closed || this._indexing || signal?.aborted) return false;
    const binding = this.binding;
    const revision = binding?.revision ?? 0;
    const recovering =
      !!binding &&
      (revision !== this.publishedRevision || (snapshot !== undefined && revision !== this.watchedRevision));
    const snap = snapshot ?? this.snapshot(recovering);
    if (!snap || (binding && (!binding.current() || binding.revision !== revision))) return false;
    const attempt = recovering ? this.recoveryAttempt(snap, !!snapshot) : undefined;
    if (attempt === "wait") return false;
    if (recovering) this.publishedRevision = undefined;
    this.awaitingFirstBuild = !this.built;
    this.tree = this.treeFrom(snap);
    this.sortedPaths = undefined;
    this.revision++;
    const building = (this.building = this.rebuildContent([...snap.keys()], signal));
    try {
      if (!(await building) || this.closed) return false;
      if (binding && (!binding.current() || binding.revision !== revision)) return false;
      // 普通构建可部分成功。原根回归时要等脏路径补刷结束，再决定是否允许监听推进基线。
      if (recovering && this.failedPaths.size) {
        const files = new Map<string, FileInfo | undefined>();
        for (const rel of this.failedPaths) {
          const previous = attempt === "retry" && !snapshot ? this.recoveryFailure?.files.get(rel) : undefined;
          files.set(rel, previous ?? snap.get(rel));
        }
        this.recoveryFailure = {
          files,
          retried: attempt === "retry" && (!!snapshot || !!this.recoveryFailure?.retried),
        };
        return false;
      }
      this.recoveryFailure = undefined;
      if (snapshot) this.watchedRevision = revision;
      this.publishedRevision = revision;
      return true;
    } finally {
      if (this.building === building) this.building = undefined;
    }
  }

  /** 重建；返回 false 表示被取消（旧索引保持不变）。 */
  async reindex(): Promise<boolean> {
    return this.build();
  }

  /** 清除全文搜索索引（可随时从原文件重建）；路径树、笔记元数据与反链不动。正在重建时不清，返回 false。 */
  clearSearch(): boolean {
    if (this.closed) throw errors.engineClosing();
    if (this._indexing) return false;
    const empty = new SearchIndex(undefined, this.corpus);
    if (this.corpus && !this.corpus.clearExplicitly()) {
      empty.close();
      throw cleanupError();
    }
    const previous = this.search;
    this.search = empty;
    this.searchCleared = true;
    this.retire(previous);
    return true;
  }

  get searchIncomplete(): boolean {
    return (
      this.rootUnavailable || !this.built || this.searchCleared || this.search.needsRebuild || this.failedPaths.size > 0
    );
  }

  /** 是否有已完成的旧索引。 */
  get hasContentIndex(): boolean {
    return this.built && !this.rootUnavailable;
  }

  cancel(): void {
    this.cancelRequested = true;
    this.watchEpoch++;
  }

  async close(): Promise<void> {
    this.closed = true;
    this.recoveryFailure = undefined;
    this.removeRootListener?.();
    this.cancel();
    try {
      // No private observation may resume on the connection being closed.
      const [watch, build] = await Promise.allSettled([this.watchPreparation, this.building]);
      if (watch.status === "rejected") throw watch.reason;
      if (build.status === "rejected") throw build.reason;
    } finally {
      this.search.close();
      this.corpus?.close();
    }
  }

  private treeFrom(snap: ReturnType<typeof takeSnapshot>): Map<string, TreeEntry> {
    const t = new Map<string, TreeEntry>();
    for (const [p, info] of snap) {
      t.set(p, { path: p, type: "file", size: info.size, mtimeMs: info.mtimeMs });
      const parentEnd = p.lastIndexOf("/");
      // 目录条目建立时已登记其各级父目录，同目录下的后续文件可跳过这些前缀。
      if (parentEnd < 0 || t.get(p.slice(0, parentEnd))?.type === "dir") continue;
      for (let i = p.indexOf("/"); i !== -1; i = p.indexOf("/", i + 1)) {
        const d = p.slice(0, i);
        if (!t.has(d)) t.set(d, { path: d, type: "dir", size: 0, mtimeMs: 0 });
      }
    }
    return t;
  }

  private async rebuildContent(paths: string[], signal?: AbortSignal): Promise<boolean> {
    const nextSearch = new SearchIndex(undefined, this.corpus);
    const first = !this.built;
    const ready = this.reconcileCleanup();
    // 候选构建可以尝试恢复，但取消时旧库仍须保留待恢复集合。
    const requested = this.requested;
    const suppressed = ready && requested ? requested : this.withdrawn;
    const started = ready && this.corpus?.begin(true);
    const removed = new Set<string>();
    this._indexing = true;
    this.cancelRequested = false;
    this.dirty.clear();
    const nextNotes = new Map<string, NoteMeta>();
    const nextFailures = new Set<string>();
    try {
      if (!this.built && paths.length < 50) await new Promise<void>((resolve) => setImmediate(resolve));
      let i = 0;
      for (const p of paths) {
        if (++i % 50 === 0) await new Promise((r) => setImmediate(r));
        if (this.cancelRequested || signal?.aborted || (this.binding && !this.binding.current())) return false;
        if (!this.indexFile(p, nextNotes, nextSearch, undefined, suppressed)) nextFailures.add(p);
      }
      if (this.cancelRequested || signal?.aborted || (this.binding && !this.binding.current())) return false;
      if (ready && requested && requested === this.requested) {
        for (const p of this.withdrawn) {
          if (!requested.has(p) && !nextFailures.has(p)) this.withdrawn.delete(p);
        }
      }
      this.notes = nextNotes;
      const old = this.search;
      this.search = nextSearch;
      this.retire(old);
      this.built = true;
      this.awaitingFirstBuild = false;
      this.searchCleared = false;
      this.failedPaths = nextFailures;
      this._indexing = false;
      const touched = [...this.dirty];
      this.dirty.clear();
      this.refreshBatch(touched, removed);
      return true;
    } finally {
      this._indexing = false;
      const published = this.search === nextSearch;
      const persisted =
        started && this.corpus?.rebuilding && this.corpus.finish(published, published && this.failedPaths.size === 0);
      this.corpus?.settleLive(published, (p) => this.search.sourceOf(p));
      if (published && this.corpus) {
        if (this.requested && (!persisted || !this.failedPaths.size)) this.corpus.recordPersistence(null, !!persisted);
        if (first && this.requested && !persisted) this.corpus.requestPurge(null);
        this.corpus.requestPurge(removed);
        if (persisted && removed.size) this.reconcileCleanup();
      }
      if (this.search !== nextSearch) nextSearch.close(); // 取消或出错：没被换入的新索引要释放（已换入的是当前索引，不能关）
    }
  }

  private indexFile(
    rel: string,
    notes: Map<string, NoteMeta>,
    search: Pick<SearchIndex, "upsert" | "withdraw">,
    expected?: BigIntStats,
    suppressed: ReadonlySet<string> = this.withdrawn,
  ): boolean {
    if (suppressed.has(rel)) {
      notes.delete(rel);
      search.withdraw(rel);
      return true;
    }
    const ext = path.extname(rel).toLowerCase();
    const stat = expected ?? this.statPath(rel);
    if (!stat || !regular(stat)) return false;
    const base = path.basename(rel, ext);
    if (ext !== ".md" && ext !== ".txt") {
      search.upsert(
        { path: rel, kind: "file", title: base, body: "", tags: "" },
        { kind: "path", fileKey: searchFileKey(stat) },
      );
      return true;
    }
    let source: ReturnType<typeof readIndexBytes>;
    try {
      source =
        stat.size > MAX_INDEX_BYTES
          ? { kind: "oversize", fileKey: searchFileKey(stat) }
          : readIndexBytes(this.root, rel, stat, this.binding);
    } catch {
      return false;
    }
    if (!source) return false;
    if (source.kind === "oversize") {
      notes.delete(rel);
      search.upsert({ path: rel, kind: "note", title: base, body: "", tags: "" }, source);
      return true;
    }
    const { bytes, ...proof } = source;
    const fm = parseFrontmatter(bytes.toString("utf8"));
    const body = fm.doc.body;
    const meta = fm.data["huhu"] as { kind?: unknown; id?: unknown } | undefined;
    const huhuKind = typeof meta?.kind === "string" ? meta.kind : undefined;
    const knowledgeKind = huhuKind === "memory" || huhuKind === "wiki" ? huhuKind : undefined;
    const typedKnowledge = knowledgeKind && KINDS[knowledgeKind].schema.safeParse(fm.data).success;
    // 文件夹笔记（文件夹里的 index.md）没有显式标题时，以文件夹名为标题（不取 H1）
    const folder = folderNoteDir(rel);
    const title =
      typeof fm.data["title"] === "string"
        ? (fm.data["title"] as string)
        : folder !== null
          ? path.posix.basename(folder)
          : (/^#\s+(.+)$/m.exec(body)?.[1] ?? base);
    const yamlTags = fm.data["tags"];
    const tags = [
      ...new Set(
        (Array.isArray(yamlTags) ? yamlTags : [yamlTags]).flatMap((tag) =>
          typeof tag === "string" && tag.trim() ? [tag.trim()] : [],
        ),
      ),
    ];
    const links = parseWikiLinks(body);
    if (!huhuKind || typedKnowledge) notes.set(rel, { path: rel, title, tags, links });
    else notes.delete(rel);
    const id = (huhuKind === "task" || typedKnowledge) && typeof meta?.id === "string" ? meta.id : undefined;
    search.upsert({ path: rel, kind: huhuKind ?? "note", title, body, tags: tags.join(" "), ...(id && { id }) }, proof);
    return true;
  }

  /**
   * 对账：按磁盘现状补上“建立索引的快照”与“监听器启动”之间发生的变化（监听器以自己的快照为基线，不会报告这段时间的写入）。
   * 返回有变化的路径数；Engine 在监听器启动后调用一次。
   */
  reconcile(): { path: string; change: "created" | "modified" | "deleted" }[] {
    if (this.rootUnavailable) return [];
    const snap = this.snapshot();
    if (!snap) return [];
    const changes: { path: string; change: "created" | "modified" | "deleted" }[] = [];
    for (const [p, info] of snap) {
      const known = this.tree.get(p);
      if (!known || known.type !== "file") changes.push({ path: p, change: "created" });
      else if (known.size !== info.size || known.mtimeMs !== info.mtimeMs)
        changes.push({ path: p, change: "modified" });
    }
    for (const [p, e] of this.tree) if (e.type === "file" && !snap.has(p)) changes.push({ path: p, change: "deleted" });
    if (changes.length > 0) this.applyChanges(changes);
    return changes;
  }

  /** 监听事件的增量更新。 */
  applyChanges(changes: Changes): void {
    if (this.closed || this.rootUnavailable) return;
    this.invalidateVisibility();
    this.syncProjections([], changes);
  }

  private freshCreationBatch(changes: Changes): boolean {
    return (
      changes.length >= WATCH_STAGE_ROWS &&
      changes.length <= WATCH_STAGE_MAX_ROWS &&
      !this.binding &&
      this.built &&
      !this.closed &&
      !this._indexing &&
      !this.searchIncomplete &&
      this.requested !== null &&
      !this.withdrawn.size &&
      !this.corpus?.mandatoryPending &&
      changes.every((c) => c.change === "created" && !c.from && !isIgnored(c.path) && !this.tree.has(c.path)) &&
      new Set(changes.map((c) => c.path)).size === changes.length
    );
  }

  /** Attempt only the same disjoint, healthy ordinary creations that can use
   * the original single FTS transaction. During yields the live tree, notes,
   * search connection, disk corpus and their original row order are untouched.
   * The watcher owns the batch and supplies its current-event fence. Other
   * callers/conditions keep the existing synchronous path. */
  prepareWatchChanges(
    changes: Changes,
    eventCurrent: () => boolean,
    beforeApply: () => void,
  ): Promise<void> | undefined {
    if (this.watchPreparation || !eventCurrent() || !this.freshCreationBatch(changes)) return;
    const owner = this.search;
    const generation = this.searchGeneration;
    const revision = this.revision;
    const requested = this.requested;
    const epoch = this.watchEpoch;
    const current = () =>
      !this.closed &&
      !this._indexing &&
      owner === this.search &&
      generation === this.searchGeneration &&
      revision === this.revision &&
      requested === this.requested &&
      epoch === this.watchEpoch &&
      eventCurrent();
    const fallback = () => {
      if (this.closed || this.rootUnavailable) return;
      beforeApply();
      this.applyChanges(changes);
    };
    const task: Promise<void> = this.stageFreshCreation(changes, owner, current)
      .then((rows) => (rows && current() ? this.stageCreationProjection(rows, current) : undefined))
      .catch(() => undefined)
      .then((prepared) => {
        if (!prepared || !current() || !this.freshCreationBatch(changes)) return fallback();
        // At the final ordinary, single-threaded commit boundary every path
        // is freshly checked. Same strong identity is an existing index
        // proof; on weak filesystems read the complete bytes and compare SHA
        // using the original guarded reader. A changed path is not a candidate.
        for (const row of prepared.rows) {
          let realRelative: string;
          let stat: BigIntStats | undefined;
          try {
            // Same native identity boundary as the live search guard: both
            // full physical paths are read afresh for THIS file, followed by
            // its current ordinary directory entry. No parent/root cache.
            const absolute = path.join(this.root, row.doc.path);
            const file = realpathSync.native(absolute);
            const root = realpathSync.native(this.root);
            // Both native observations are still fresh for this row. Staging
            // has already accepted this normalized relative path; equality of
            // both independently resolved POSIX strings proves the pure
            // relative-path result without another formatting pass.
            realRelative =
              path.sep === "/" && root === this.root && file === absolute
                ? row.doc.path
                : path.relative(root, file).split(path.sep).join("/");
            stat = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
          } catch {
            return fallback();
          }
          if (!stat || !regular(stat) || stat.size > WATCH_STAGE_MAX_BYTES) return fallback();
          const key = this.confirmedSourceKey(row.doc.path, row.source, { realRelative, stat, dynamic: false });
          if (key !== row.source.fileKey) return fallback();
          row.stat = stat;
        }
        if (!current() || !this.freshCreationBatch(changes)) return fallback();
        beforeApply();
        if (!current() || !this.freshCreationBatch(changes)) {
          this.applyChanges(changes);
          return;
        }
        // No await follows final verification. Original generation invalidation,
        // separate durable corpus transaction and single FTS publication remain.
        this.invalidateVisibility();
        this.syncProjections([], changes, prepared);
      })
      .finally(() => {
        if (this.watchPreparation === task) this.watchPreparation = undefined;
      });
    this.watchPreparation = task;
    return task;
  }

  private async stageFreshCreation(changes: Changes, owner: SearchIndex, current: () => boolean) {
    await new Promise<void>((resolve) => setImmediate(resolve));
    let started = performance.now();
    let rows = 0;
    let bytes = 0;
    const prepared: PreparedCreation[] = [];
    for (const { path: relative } of changes) {
      if (!current()) return;
      // No remote, large, special, ignored or already registered path takes
      // this route. Use the exact original stat, source and Markdown rules.
      const ext = path.extname(relative).toLowerCase();
      const stat = this.statPath(relative);
      if ((ext !== ".md" && ext !== ".txt") || !stat || !regular(stat) || stat.size > WATCH_STAGE_MAX_BYTES) return;
      bytes += Number(stat.size);
      // Keep private candidate text/terms bounded, including ordinary large
      // bursts. A larger batch retains the original synchronous behavior.
      if (bytes > 16 * 1024 * 1024) return;
      const notes = new Map<string, NoteMeta>();
      const observation: { row?: { doc: SearchDoc; source: Extract<SearchSource, { kind: "text" }> } } = {};
      const capture: Pick<SearchIndex, "upsert" | "withdraw"> = {
        upsert: (doc, source) => {
          if (source?.kind === "text") observation.row = { doc, source };
        },
        withdraw: () => undefined,
      };
      if (!this.indexFile(relative, notes, capture, stat) || !observation.row) return;
      const row = observation.row;
      const note = notes.get(relative);
      prepared.push({ ...row, doc: owner.prepareDocument(row.doc, row.source), stat, ...(note && { note }) });
      if (++rows >= WATCH_STAGE_ROWS || performance.now() - started >= WATCH_STAGE_BUDGET_MS) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        started = performance.now();
        rows = 0;
      }
    }
    return current() ? prepared : undefined;
  }

  /** Clone only the existing in-memory structural maps privately. The original
   * generation/epoch fence remains authoritative across every yield. Existing
   * map values are shallow-copied exactly as in the former synchronous clone;
   * no path, file identity, disk result, authorization or row bytes are saved
   * in this work. Final per-file confirmation and allocation of all added
   * entries still happen in their original atomically published transaction. */
  private async stageCreationProjection(
    rows: PreparedCreation[],
    current: () => boolean,
  ): Promise<PreparedCreationProjection | undefined> {
    const sourceTree = this.tree;
    const sourceNotes = this.notes;
    const sourceFailures = this.failedPaths;
    const revision = this.revision;
    const same = () =>
      current() &&
      this.tree === sourceTree &&
      this.notes === sourceNotes &&
      this.failedPaths === sourceFailures &&
      sourceFailures.size === 0 &&
      this.revision === revision &&
      !this.searchIncomplete &&
      !this.withdrawn.size;
    if (!same()) return;
    const tree = new Map<string, TreeEntry>();
    const notes = new Map<string, NoteMeta>();
    let copied = 0;
    let started = performance.now();
    const full = () => ++copied >= WATCH_STAGE_PROJECTION_ROWS || performance.now() - started >= WATCH_STAGE_BUDGET_MS;
    for (const [key, entry] of sourceTree) {
      tree.set(key, entry);
      if (full()) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        if (!same()) return;
        copied = 0;
        started = performance.now();
      }
    }
    for (const [key, note] of sourceNotes) {
      notes.set(key, note);
      if (full()) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        if (!same()) return;
        copied = 0;
        started = performance.now();
      }
    }
    if (!same()) return;
    return { rows, sourceTree, sourceNotes, sourceFailures, revision, tree, notes };
  }

  hasFailedWatchRead(path: string): boolean {
    return this.failedPaths.has(path) && !this.withdrawn.has(path) && !this.searchCleared && !this.search.needsRebuild;
  }

  /**
   * A watcher read failure has already withheld the old row. Retry only that named, small regular file:
   * use the same guarded reader, parser, metadata, tokenizer and reserved row order as the normal index.
   * Large/unknown files remain honestly incomplete until the user's existing reindex action.
   */
  retryObservedRead(rel: string): boolean {
    if (!this.hasFailedWatchRead(rel) || this.closed || this.rootUnavailable) return true;
    if (this._indexing || !this.requested || this.corpus?.mandatoryPending) return false;
    const search = this.search;
    const policy = this.requested;
    const tree = this.tree.get(rel);
    const stat = this.statPath(rel);
    if (tree?.type !== "file" || search.sourceOf(rel) || !stat || !regular(stat) || stat.size > 65536n) return false;
    const real = realpathSync.native(this.root);
    const rootId = directoryInstance(real);
    if (!rootId) return false;
    const rootStamp = JSON.stringify([real, ...rootId]);
    const version = searchFileKey(stat);
    const notes = new Map<string, NoteMeta>();
    const prepared: { row?: { doc: SearchDoc; source: SearchSource } } = {};
    const read = this.indexFile(
      rel,
      notes,
      {
        withdraw() {},
        upsert(doc, source) {
          if (source) prepared.row = { doc, source };
        },
      },
      stat,
    );
    if (!read || !prepared.row) return false;
    const { doc, source } = prepared.row;
    const confirm = () => {
      if (
        this.closed ||
        this._indexing ||
        this.rootUnavailable ||
        this.search !== search ||
        this.requested !== policy ||
        !this.hasFailedWatchRead(rel) ||
        this.tree.get(rel) !== tree
      )
        return false;
      const actual = realpathSync.native(this.root);
      const id = directoryInstance(actual);
      if (
        !id ||
        JSON.stringify([actual, ...id]) !== rootStamp ||
        path
          .relative(actual, realpathSync.native(path.join(this.root, rel)))
          .split(path.sep)
          .join("/") !== rel
      )
        return false;
      const current = this.statPath(rel);
      if (!current || !regular(current) || searchFileKey(current) !== version || source.fileKey !== version)
        return false;
      if (source.kind === "text") {
        const reread = readIndexBytes(this.root, rel, current, this.binding);
        if (reread?.kind !== "text" || reread.fileKey !== version || reread.sha256 !== source.sha256) return false;
      }
      return (
        !this.closed &&
        !this.rootUnavailable &&
        this.requested === policy &&
        this.hasFailedWatchRead(rel) &&
        this.tree.get(rel) === tree
      );
    };
    const disk = this.corpus;
    if (disk && !disk.begin()) return false;
    let published = false;
    try {
      published = search.restoreMissing(doc, source, confirm);
    } finally {
      if (disk) {
        const persisted = disk.finish(published);
        if (published) disk.recordPersistence([rel], persisted);
        else if (!persisted) {
          disk.requestPurge(new Set([rel]));
          disk.reconcileCleanup();
        }
      }
    }
    if (!published) return false;
    const note = notes.get(rel);
    if (note) this.notes.set(rel, note);
    if (tree.size !== Number(stat.size) || tree.mtimeMs !== Number(stat.mtimeMs)) {
      this.tree.set(rel, { path: rel, type: "file", size: Number(stat.size), mtimeMs: Number(stat.mtimeMs) });
      this.revision++;
    }
    this.failedPaths.delete(rel);
    return true;
  }

  private applyBatch(changes: Changes, removed: Set<string>) {
    if (this._indexing)
      for (const c of changes) {
        this.dirty.add(c.path);
        if (c.from) this.dirty.add(c.from);
      }
    for (const c of changes) {
      if (isIgnored(c.path)) continue;
      if (c.change === "deleted" || c.change === "renamed") {
        const gone = c.change === "deleted" ? c.path : (c.from as string);
        this.removePath(gone, removed);
      }
      if (c.change !== "deleted") {
        const stat = this.statPath(c.path);
        if (stat?.isFile()) {
          if (this.updatePath(c.path, stat) && !this.withdrawn.has(c.path)) removed.delete(c.path);
          else removed.add(c.path);
        } else {
          this.removePath(c.path, removed);
          if (stat === null) this.failedPaths.add(c.path);
        }
      }
    }
  }

  /** undefined 表示路径不存在，null 表示无法核实。lstat 排除文件符号链接。 */
  private statPath(rel: string): BigIntStats | null | undefined {
    try {
      if (normalizeRelPath(rel) !== rel || !sameDirectory(this.root, path.posix.dirname(rel), this.binding))
        return null;
      return lstatSync(path.join(this.root, rel), { bigint: true, throwIfNoEntry: false });
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ENOENT" ? undefined : null;
    }
  }

  private updateTreePath(rel: string, stat: BigIntStats, tree = this.tree) {
    const old = tree.get(rel);
    const size = Number(stat.size);
    const mtimeMs = Number(stat.mtimeMs);
    let revision = 0;
    let added = false;
    if (old?.type !== "file" || old.size !== size || old.mtimeMs !== mtimeMs) {
      if (!old) added = true;
      tree.set(rel, { path: rel, type: "file", size, mtimeMs });
      revision++;
    }
    for (let i = rel.indexOf("/"); i !== -1; i = rel.indexOf("/", i + 1)) {
      const dir = rel.slice(0, i);
      if (!tree.has(dir)) {
        tree.set(dir, { path: dir, type: "dir", size: 0, mtimeMs: 0 });
        added = true;
        revision++;
      }
    }
    if (tree === this.tree) {
      if (added) this.sortedPaths = undefined;
      this.revision += revision;
    }
    return revision;
  }

  private updatePath(rel: string, stat: BigIntStats): boolean {
    this.updateTreePath(rel, stat);
    // 重写失败时不能保留上一个修订的正文、标签或反链。
    this.notes.delete(rel);
    this.failedPaths.add(rel);
    if (this._indexing && this.built && this.requested && !this.withdrawn.has(rel))
      this.corpus?.trackLive(rel, this.search.sourceOf(rel));
    if (!this.indexFile(rel, this.notes, this.search, stat)) {
      this.search.withdraw(rel);
      return false;
    }
    this.failedPaths.delete(rel);
    return true;
  }

  private removePath(rel: string, removed: Set<string>): void {
    removed.add(rel);
    this.failedPaths.delete(rel);
    if (this.tree.delete(rel)) {
      this.sortedPaths = undefined;
      this.revision++;
    }
    this.notes.delete(rel);
    this.search.removePath(rel);
  }

  /** 自写后主动刷新，返回无法确认已更新或已删除的路径。 */
  refreshPaths(paths: string[]): Set<string> {
    if (this.closed) throw errors.engineClosing();
    if (this.rootUnavailable) return new Set(paths);
    // 重开后的第一次全量对账尚未发生，不能拿单行提交替旧库的清理作证。
    if (!this._indexing) this.corpus?.requireInitialCleanup();
    const { failed, confirmed } = this.syncProjections(paths);
    if (this.rootUnavailable) return new Set(paths);
    if (!confirmed) {
      if (!paths.length) throw cleanupError();
      for (const p of paths) failed.add(p);
    }
    return failed;
  }

  // 独立清理优先于恢复。普通批写只在自己的事务提交后确认，不能借未完成的重建作回执。
  private syncProjections(paths: string[], changes?: Changes, prepared?: PreparedCreationProjection) {
    if (this.rootUnavailable) return { failed: new Set(paths), confirmed: false };
    const disk = this.corpus;
    const suppressed = new Set(paths.filter((p) => this.requested?.has(p)));
    disk?.requestPurge(suppressed);
    const ready = this.reconcileCleanup();
    const restore: string[] = [];
    if (ready && this.requested) {
      for (const p of this.withdrawn) {
        if (this.requested.has(p)) continue;
        this.withdrawn.delete(p);
        if (!this.searchCleared && (this.tree.has(p) || this.failedPaths.has(p))) restore.push(p);
        if (this._indexing) this.dirty.add(p);
      }
    }
    const batch = restore.length ? [...new Set([...paths, ...restore])] : paths;
    const removed = new Set<string>();
    const write =
      !!disk && ready && !!this.requested && (batch.some((p) => !this.withdrawn.has(p)) || !!changes?.length);
    const started = write && !this._indexing && disk?.begin() === true;
    let failed: Set<string>;
    let committed = false;
    try {
      // Only the normal, disjoint fresh-creation workload enters the single
      // synchronous FTS transaction. Rebuild, recovery, withdrawal, repeated
      // events and mixed change order keep the existing individual path.
      const newCreations =
        changes &&
        changes.length >= 32 &&
        !this.binding &&
        this.built &&
        !this._indexing &&
        !this.searchIncomplete &&
        this.requested !== null &&
        !this.withdrawn.size &&
        !batch.length &&
        ready &&
        changes.every((c) => c.change === "created" && !c.from && !this.tree.has(c.path)) &&
        new Set(changes.map((c) => c.path)).size === changes.length;
      if (changes && newCreations) {
        const admitted =
          prepared &&
          prepared.sourceTree === this.tree &&
          prepared.sourceNotes === this.notes &&
          prepared.sourceFailures === this.failedPaths &&
          prepared.revision === this.revision &&
          !this.failedPaths.size &&
          prepared.rows.length === changes.length &&
          prepared.rows.every((row, i) => row.doc.path === changes[i]!.path)
            ? prepared
            : undefined;
        // Prepare complete replacement map values before the FTS transaction.
        // No allocation/parsing or user callback follows the committed FTS
        // other than the same original separate durable cache bookkeeping.
        let next:
          | { tree: Map<string, TreeEntry>; notes: Map<string, NoteMeta>; failures: Set<string>; revision: number }
          | undefined;
        if (admitted) {
          const { tree, notes } = admitted;
          const failures = new Set<string>(); // the admitted failed-path set is still exactly empty
          let revision = this.revision;
          for (const row of admitted.rows) {
            const relative = row.doc.path;
            revision += this.updateTreePath(relative, row.stat, tree);
            notes.delete(relative);
            if (row.note) notes.set(relative, row.note);
            failures.delete(relative);
          }
          next = { tree, notes, failures, revision };
        }
        this.search.commitCreationBatch(
          () => {
            if (admitted) {
              for (const row of admitted.rows) this.search.upsert(row.doc, row.source);
            } else this.applyBatch(changes, removed);
            return undefined;
          },
          admitted ? changes : undefined,
        );
        // A rejected FTS commit leaves the previous complete live maps; the
        // FTS connection's existing quarantine prevents partial search. The
        // successful case swaps only prepared fields, with no intervening await.
        if (next) {
          this.tree = next.tree;
          this.notes = next.notes;
          this.failedPaths = next.failures;
          this.revision = next.revision;
          this.sortedPaths = undefined;
        }
        // The checked empty refresh has no additional paths to apply.
      } else if (changes) {
        this.applyBatch(changes, removed);
      }
      failed = this.refreshBatch(batch, removed);
      committed = true;
    } finally {
      if (started) committed = disk!.finish(committed);
    }
    if (disk && this.requested && !this._indexing) {
      const updated = [...batch, ...(changes?.map((c) => c.path) ?? [])].filter(
        (p) => this.tree.get(p)?.type === "file" && !this.withdrawn.has(p) && !removed.has(p) && !isIgnored(p),
      );
      if (updated.length) disk.recordPersistence(updated, started && committed);
    }
    // 同一批已独立确认的撤回项不重复删除。
    for (const p of suppressed) removed.delete(p);
    disk?.requestPurge(removed);
    const cleaned = ready && this.reconcileCleanup();
    const live = batch.some((p) => !this.withdrawn.has(p) && !removed.has(p));
    const confirmed = cleaned && (!write || !live || (started && committed));
    for (const p of restore) {
      if (failed.has(p) || (!confirmed && this.tree.has(p))) {
        this.withdrawn.add(p);
        this.notes.delete(p);
        this.search.withdraw(p);
      }
    }
    return { failed, confirmed };
  }

  private refreshBatch(paths: string[], removed: Set<string>) {
    const failed = new Set<string>();
    const directoryNames = new Map<string, Set<string> | null>();
    const removedDirs = new Set<string>();
    for (const p of paths) {
      if (this._indexing) this.dirty.add(p);
      if (isIgnored(p)) continue;
      const stat = this.statPath(p);
      if (stat && !stat.isFile() && !stat.isDirectory()) {
        this.removePath(p, removed);
        continue;
      }
      const missing = stat === null ? null : this.firstMissingPrefix(p, directoryNames);
      if (missing && this.tree.get(missing)?.type === "dir") removedDirs.add(missing);
      if (missing === undefined && stat?.isFile()) {
        if (!this.updatePath(p, stat)) {
          removed.add(p);
          failed.add(p);
        } else if (!this.withdrawn.has(p)) removed.delete(p);
      } else {
        this.removePath(p, removed);
        if (stat === null || missing === null || (missing === undefined && !stat)) {
          this.failedPaths.add(p);
          failed.add(p);
        }
      }
    }

    if (removedDirs.size) {
      for (const rel of this.tree.keys()) {
        for (let prefix = rel; prefix !== "."; prefix = path.posix.dirname(prefix)) {
          if (!removedDirs.has(prefix)) continue;
          if (this._indexing) this.dirty.add(rel);
          this.removePath(rel, removed);
          break;
        }
      }
    }
    return failed;
  }

  /** 大小写不敏感的路径查找可以命中别名。逐层核对实际目录项，批内每个目录只读一次。 */
  private firstMissingPrefix(rel: string, directoryNames: Map<string, Set<string> | null>): string | null | undefined {
    let dir = "";
    for (const name of rel.split("/")) {
      let names = directoryNames.get(dir);
      if (names === undefined) {
        try {
          names = sameDirectory(this.root, dir, this.binding) ? new Set(readdirSync(path.join(this.root, dir))) : null;
        } catch {
          names = null;
        }
        directoryNames.set(dir, names);
      }
      // 目录读失败时只能清理这条刷新路径，无法确认整个子树已消失。
      if (names === null) return null;
      dir = dir ? `${dir}/${name}` : name;
      if (!names.has(name)) return dir;
    }
    return undefined;
  }

  get treeRevision(): number {
    return this.revision;
  }

  entry(path: string): TreeEntry | undefined {
    return this.rootUnavailable ? undefined : this.tree.get(path);
  }

  entries(prefix = ""): TreeEntry[] {
    if (this.rootUnavailable) return [];
    const paths = (this.sortedPaths ??= [...this.tree.keys()].sort((a, b) => a.localeCompare(b)));
    const selected = prefix ? paths.filter((path) => path === prefix || path.startsWith(`${prefix}/`)) : paths;
    return selected.map((path) => this.tree.get(path)!);
  }

  /** 守卫已经独立核对授权。确认排序来源后，只返回本次真实文件键；不以旧索引键替代当前身份。 */
  confirmedSearchFileKey(relative: string, access: SearchAccess): string | undefined {
    const source = this.search.sourceOf(relative);
    return source && this.confirmedSourceKey(relative, source, access);
  }

  private confirmedSourceKey(
    relative: string,
    source: Readonly<SearchSource>,
    access: SearchAccess,
  ): string | undefined {
    const { stat, realRelative, dynamic, sha256 } = access;
    if (realRelative !== relative || !regular(stat)) return;
    if (source.kind === "path") return searchFileKey(stat);
    if (source.kind === "oversize") return stat.size > MAX_INDEX_BYTES ? searchFileKey(stat) : undefined;
    if (stat.size > MAX_INDEX_BYTES) return;
    if (sha256 !== undefined) return sha256 === source.sha256 ? searchFileKey(stat) : undefined;
    // 动态授权、弱文件身份及时间粒度不足时逐条核对完整摘要。
    const strong =
      stat.dev !== 0n &&
      stat.ino !== 0n &&
      stat.birthtimeNs > 0n &&
      stat.ctimeNs > 0n &&
      stat.ctimeNs % 1000000n !== 0n;
    if (!dynamic && strong) {
      const key = searchFileKey(stat);
      if (key === source.fileKey) return key;
    }
    try {
      const current = readIndexBytes(this.root, relative, stat, this.binding);
      return current?.kind === "text" && current.sha256 === source.sha256 ? current.fileKey : undefined;
    } catch {
      return;
    }
  }

  /** Invocation-owned fallback for omitted parent groups, in original
   * row order among all paths that still need checking. It cannot validate a
   * new generation or disclose paths on its own. */
  recheckSearchPaths(provenDenied: ReadonlySet<string>, verify: (path: string) => boolean): boolean {
    if (this.awaitingFirstBuild || this.closed || this.rootUnavailable || this.requested === null) return false;
    return this.search.recheckSearchPaths(provenDenied, verify);
  }

  query(term: string, opts: SearchOptions = {}): { indexing: boolean; hits: SearchHit[] } {
    if (opts.allow && (this.requested === null || this.search.needsRebuild))
      throw errors.notFound("资料不存在或不可访问");
    const hits = !this.awaitingFirstBuild && !this.closed && !this.rootUnavailable ? this.search.query(term, opts) : [];
    return { indexing: this.indexing, hits: this.rootUnavailable ? [] : hits };
  }

  /**
   * 反向链接：按目标笔记的文件名（不含扩展名）或完整路径匹配。
   * 文件夹笔记（`目录/index.md`）不参与裸名匹配（否则 `[[index]]` 会算成每个文件夹笔记的反链），只认 `[[目录/]]`、`[[目录]]` 和完整路径。
   */
  backlinks(targetPath: string): { path: string; title: string }[] {
    return this.backlinksTo([targetPath]);
  }

  /** 对一组文档解析笔记别名，附件使用完整的 Vault 相对路径。 */
  backlinksTo(notePaths: readonly string[], assetPaths: readonly string[] = []): { path: string; title: string }[] {
    if (this.rootUnavailable) return [];
    const targets = new Set([...notePaths, ...assetPaths]);
    const matches = new Set(assetPaths);
    for (const target of notePaths) {
      const forms = folderNoteLinkTargets(target);
      if (forms) {
        for (const form of forms) matches.add(form);
      } else {
        matches.add(target);
        matches.add(target.replace(/\.[^./]+$/, ""));
        matches.add(path.basename(target, path.extname(target)));
      }
    }
    return [...this.notes.values()]
      .filter((n) => !targets.has(n.path) && n.links.some((l) => matches.has(l.target)))
      .map((n) => ({ path: n.path, title: n.title }));
  }

  /** 全部标签及出现的笔记数（标签云用）。 */
  allTags(allow?: (path: string) => boolean): { tag: string; count: number }[] {
    if (this.rootUnavailable) return [];
    const m = new Map<string, number>();
    for (const n of this.notes.values()) {
      if (allow && !allow(n.path)) continue;
      for (const t of new Set(n.tags)) m.set(t, (m.get(t) ?? 0) + 1);
    }
    if (this.rootUnavailable) return [];
    return [...m.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  tagsOf(rel: string): string[] {
    return this.rootUnavailable ? [] : (this.notes.get(rel)?.tags ?? []);
  }

  counts(allow?: (path: string) => boolean): { files: number; notes: number } {
    if (this.rootUnavailable) return { files: 0, notes: 0 };
    let files = 0;
    for (const e of this.tree.values()) if (e.type === "file" && (!allow || allow(e.path))) files++;
    const notes = allow ? [...this.notes.keys()].filter(allow).length : this.notes.size;
    return this.rootUnavailable ? { files: 0, notes: 0 } : { files, notes };
  }
}
