import { errors } from "@huhu/contracts";
import type { takeSnapshot } from "../watch/snapshot.js";
import type { ReadOnlyRoot } from "../identity.js";
import type { VaultFiles } from "../write.js";
import { SearchCorpus } from "./search-corpus.js";
import { SearchIndex, type SearchHit, type SearchOptions } from "./search.js";
import { IndexSourceReader, type NoteMeta, type SearchAccess } from "./index-file-source.js";
import { IndexProjection, type Changes, type ProjectionMutationPort, type TreeEntry } from "./index-projection.js";
import { InitialIndexReaders } from "./initial-index-readers.js";
import { IndexWatchPreparation } from "./index-watch-preparation.js";
import type { WatchPreparationRenewal } from "../watch/preparation-fence.js";
import {
  recoveryAttempt,
  recoveryFailureFrom,
  repairObservedRead,
  type RecoveryFailure,
} from "./index-read-recovery.js";
import { cleanupError, IndexPublication } from "./index-publication.js";

export { isLocalSearchRoot, sameSearchFileKey, searchFileKey } from "./index-file-source.js";
export type { SearchAccess, TreeEntry };

export interface BuildProgress {
  indexing: boolean;
}

/** 内存索引：路径树、笔记元数据、反链、全文检索。构建可取消，取消保留旧索引。 */
export class VaultIndex {
  private readonly projection = new IndexProjection();
  private readonly projectionMutations: ProjectionMutationPort = {
    indexing: () => this._indexing,
    search: () => this.search,
    withdrawn: () => this.publication.withdrawn,
    trackLive: (rel) => {
      if (this._indexing && this.built && this.publication.requested && !this.publication.withdrawn.has(rel))
        this.corpus?.trackLive(rel, this.search.sourceOf(rel));
    },
  };
  private search: SearchIndex;
  private _indexing = false;
  private cancelRequested = false;
  private initialReaders: InitialIndexReaders | undefined;
  private closed = false;
  private building: Promise<boolean> | undefined;
  private watchPreparation: Promise<void> | undefined;
  private watchEpoch = 0;
  /** 已经完成过一次内容索引（之后重建才有“旧索引”可以保留）。 */
  private built = false;
  private awaitingFirstBuild = false;
  private searchCleared = false;
  private readonly corpus?: SearchCorpus;
  private readonly publication: IndexPublication;

  private readonly root: string;
  private readonly binding: ReadOnlyRoot | undefined;
  private readonly source: IndexSourceReader;
  private readonly preparation: IndexWatchPreparation;
  private readonly removeRootListener: (() => void) | undefined;
  private publishedRevision: number | undefined = 0;
  // 手动重建可以先恢复查询，监听基线仍须用自己的共享快照完成对账。
  private watchedRevision = 0;
  private recoveryFailure: RecoveryFailure | undefined;

  constructor(root: string, files?: VaultFiles) {
    this.binding = files?.readOnlyRoot;
    this.root = this.binding?.physical ?? root;
    this.source = new IndexSourceReader(this.root, this.binding);
    this.preparation = new IndexWatchPreparation(this.source, this.projection);
    this.publication = new IndexPublication(this.source, this.projection, this.projectionMutations, {
      closed: () => this.closed,
      indexing: () => this._indexing,
      built: () => this.built,
      searchIncomplete: () => this.searchIncomplete,
      searchCleared: () => this.searchCleared,
      rootUnavailable: () => this.rootUnavailable,
      corpus: () => this.corpus,
      cancel: () => this.cancel(),
    });
    // 只有由 Engine 传入本库可写句柄才能落盘。普通目录及只读会话不触碰原库缓存。
    if (files && !files.readOnly && files.root === root)
      this.corpus = new SearchCorpus(files, () => this.publication.requested !== null);
    this.search = new SearchIndex(undefined, this.corpus);
    this.removeRootListener = this.binding?.onLost(() => {
      this.recoveryFailure = undefined;
      this.cancel();
      this.projection.revision++;
      this.search.invalidateVisibility(true);
    });
  }

  // 路径恢复并不证明旧投影有效。只有针对原实例的完整构建可以解除隔离。
  get rootUnavailable() {
    return !!this.binding && (!this.binding.current() || this.binding.revision !== this.publishedRevision);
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
    if (withdrawn !== undefined) this.initialReaders?.cancel();
    return this.publication.invalidateVisibility(withdrawn);
  }

  get indexing(): boolean {
    return this._indexing || this.watchPreparation !== undefined;
  }

  /** 先同步给出路径树，再后台（分批让出事件循环）建立内容索引。 */
  async build(signal?: AbortSignal, snapshot?: ReturnType<typeof takeSnapshot>, initialReader?: URL): Promise<boolean> {
    if (this.closed || this._indexing || signal?.aborted) return false;
    const binding = this.binding;
    const revision = binding?.revision ?? 0;
    const recovering =
      !!binding &&
      (revision !== this.publishedRevision || (snapshot !== undefined && revision !== this.watchedRevision));
    const snap = snapshot ?? this.source.snapshot(recovering);
    if (!snap || (binding && (!binding.current() || binding.revision !== revision))) return false;
    const attempt = recovering ? recoveryAttempt(this.recoveryFailure, snap, !!snapshot, this.source) : undefined;
    if (attempt === "wait") return false;
    if (recovering) this.publishedRevision = undefined;
    this.awaitingFirstBuild = !this.built;
    this.projection.tree = this.projection.treeFrom(snap);
    this.projection.sortedPaths = undefined;
    this.projection.revision++;
    const building = (this.building = this.rebuildContent(
      [...snap.keys()],
      signal,
      snapshot ? initialReader : undefined,
    ));
    try {
      if (!(await building) || this.closed) return false;
      if (binding && (!binding.current() || binding.revision !== revision)) return false;
      // 普通构建可部分成功。原根回归时要等脏路径补刷结束，再决定是否允许监听推进基线。
      if (recovering && this.projection.failedPaths.size) {
        this.recoveryFailure = recoveryFailureFrom(
          this.projection.failedPaths,
          snap,
          attempt,
          this.recoveryFailure,
          !!snapshot,
        );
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
      this.rootUnavailable ||
      !this.built ||
      this.searchCleared ||
      this.search.needsRebuild ||
      this.projection.failedPaths.size > 0
    );
  }

  /** 是否有已完成的旧索引。 */
  get hasContentIndex(): boolean {
    return this.built && !this.rootUnavailable;
  }

  cancel(): void {
    this.cancelRequested = true;
    this.initialReaders?.cancel();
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

  private async rebuildContent(paths: string[], signal?: AbortSignal, initialReader?: URL): Promise<boolean> {
    const nextSearch = new SearchIndex(undefined, this.corpus);
    const first = !this.built;
    const ready = this.publication.reconcileCleanup();
    // 候选构建可以尝试恢复，但取消时旧库仍须保留待恢复集合。
    const requested = this.publication.requested;
    const suppressed = ready && requested ? requested : this.publication.withdrawn;
    const started = ready && this.corpus?.begin(true);
    const removed = new Set<string>();
    this._indexing = true;
    this.cancelRequested = false;
    this.projection.dirty.clear();
    const nextNotes = new Map<string, NoteMeta>();
    const nextFailures = new Set<string>();
    try {
      const local = (p: string) => {
        if (!this.source.indexFile(p, nextNotes, nextSearch, undefined, suppressed)) nextFailures.add(p);
      };
      if (
        initialReader &&
        first &&
        !this.binding &&
        started &&
        requested?.size === 0 &&
        !this.publication.withdrawn.size
      ) {
        // Before the first publication there are no queryable rows. Restrict
        // this to a writable shared startup snapshot without any exclusions.
        const readers = (this.initialReaders = new InitialIndexReaders());
        const complete = await readers.run(initialReader, this.root, paths, signal, local, (row) => {
          if (row.kind === "ready") {
            if (row.note) nextNotes.set(row.path, row.note);
            nextSearch.upsert(row.doc, row.source);
          } else if (row.kind === "failed") nextFailures.add(row.path);
          else local(row.path);
        });
        if (!complete || requested !== this.publication.requested) return false;
      } else {
        if (!this.built && paths.length < 50) await new Promise<void>((resolve) => setImmediate(resolve));
        let i = 0;
        for (const p of paths) {
          if (++i % 50 === 0) await new Promise((r) => setImmediate(r));
          if (this.cancelRequested || signal?.aborted || (this.binding && !this.binding.current())) return false;
          local(p);
        }
      }
      if (this.cancelRequested || signal?.aborted || (this.binding && !this.binding.current())) return false;
      if (ready && requested && requested === this.publication.requested) {
        for (const p of this.publication.withdrawn) {
          if (!requested.has(p) && !nextFailures.has(p)) this.publication.withdrawn.delete(p);
        }
      }
      this.projection.notes = nextNotes;
      const old = this.search;
      this.search = nextSearch;
      this.retire(old);
      this.built = true;
      this.awaitingFirstBuild = false;
      this.searchCleared = false;
      this.projection.failedPaths = nextFailures;
      this._indexing = false;
      const touched = [...this.projection.dirty];
      this.projection.dirty.clear();
      this.projection.refreshBatch(touched, removed, this.source, this.projectionMutations);
      return true;
    } finally {
      this._indexing = false;
      this.initialReaders = undefined;
      const published = this.search === nextSearch;
      const persisted =
        started &&
        this.corpus?.rebuilding &&
        this.corpus.finish(published, published && this.projection.failedPaths.size === 0);
      this.corpus?.settleLive(published, (p) => this.search.sourceOf(p));
      if (published && this.corpus) {
        if (this.publication.requested && (!persisted || !this.projection.failedPaths.size))
          this.corpus.recordPersistence(null, !!persisted);
        if (first && this.publication.requested && !persisted) this.corpus.requestPurge(null);
        this.corpus.requestPurge(removed);
        if (persisted && removed.size) this.publication.reconcileCleanup();
      }
      if (this.search !== nextSearch) nextSearch.close(); // 取消或出错：没被换入的新索引要释放（已换入的是当前索引，不能关）
    }
  }

  /**
   * 对账：按磁盘现状补上“建立索引的快照”与“监听器启动”之间发生的变化（监听器以自己的快照为基线，不会报告这段时间的写入）。
   * 返回有变化的路径数；Engine 在监听器启动后调用一次。
   */
  reconcile(): { path: string; change: "created" | "modified" | "deleted" }[] {
    if (this.rootUnavailable) return [];
    const snap = this.source.snapshot();
    if (!snap) return [];
    const changes = this.projection.snapshotChanges(snap);
    if (changes.length > 0) this.applyChanges(changes);
    return changes;
  }

  /** 监听事件的增量更新。 */
  applyChanges(changes: Changes): void {
    if (this.closed || this.rootUnavailable) return;
    this.invalidateVisibility();
    this.publication.syncProjections([], changes);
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
    renewCurrent?: WatchPreparationRenewal,
  ): Promise<void> | undefined {
    if (this.watchPreparation || !eventCurrent() || !this.publication.freshCreationBatch(changes)) return;
    const fallback = () => {
      if (this.closed || this.rootUnavailable) return;
      beforeApply();
      this.applyChanges(changes);
    };
    const attempt = async (eventFence: () => boolean, renewable: boolean): Promise<void> => {
      const owner = this.search;
      const generation = this.searchGeneration;
      const revision = this.projection.revision;
      const requested = this.publication.requested;
      const epoch = this.watchEpoch;
      const current = () =>
        !this.closed &&
        !this._indexing &&
        owner === this.search &&
        generation === this.searchGeneration &&
        revision === this.projection.revision &&
        requested === this.publication.requested &&
        epoch === this.watchEpoch &&
        eventFence();
      const prepared = await this.preparation
        .stageFreshCreation(changes, owner, current, () => this.publication.withdrawn)
        .then((rows) =>
          rows && current()
            ? this.preparation.stageCreationProjection(
                rows,
                current,
                () => !this.searchIncomplete && !this.publication.withdrawn.size,
              )
            : undefined,
        )
        .catch(() => undefined);
      if (!prepared || !current() || !this.publication.freshCreationBatch(changes)) {
        // A distinct later native event may cancel an otherwise healthy
        // private observation. The watcher keeps ownership of this same
        // earlier batch. Renew at most once and read/parse/confirm afresh;
        // root loss, shutdown, withdrawal, mixed or repeated changes keep
        // the original fallback. No successful receipt has been issued.
        if (renewable && !eventFence() && renewCurrent && this.publication.freshCreationBatch(changes)) {
          const next = renewCurrent();
          if (next?.()) return attempt(next, false);
        }
        return fallback();
      }
      if (!this.preparation.confirmPreparedCreationRows(prepared.rows)) return fallback();
      if (!current() || !this.publication.freshCreationBatch(changes)) return fallback();
      beforeApply();
      if (!current() || !this.publication.freshCreationBatch(changes)) {
        this.applyChanges(changes);
        return;
      }
      // No await follows final verification. Original generation invalidation,
      // separate durable corpus transaction and single FTS publication remain.
      this.invalidateVisibility();
      this.publication.syncProjections([], changes, prepared);
    };
    const task = attempt(eventCurrent, true).finally(() => {
      if (this.watchPreparation === task) this.watchPreparation = undefined;
    });
    this.watchPreparation = task;
    return task;
  }

  hasFailedWatchRead(path: string): boolean {
    return (
      this.projection.failedPaths.has(path) &&
      !this.publication.withdrawn.has(path) &&
      !this.searchCleared &&
      !this.search.needsRebuild
    );
  }

  /**
   * A watcher read failure has already withheld the old row. Retry only that named, small regular file:
   * use the same guarded reader, parser, metadata, tokenizer and reserved row order as the normal index.
   * Large/unknown files remain honestly incomplete until the user's existing reindex action.
   */
  retryObservedRead(rel: string): boolean {
    if (!this.hasFailedWatchRead(rel) || this.closed || this.rootUnavailable) return true;
    if (this._indexing || !this.publication.requested || this.corpus?.mandatoryPending) return false;
    const search = this.search;
    const policy = this.publication.requested;
    return repairObservedRead(
      rel,
      this.source,
      this.projection,
      search,
      this.corpus,
      () => this.publication.withdrawn,
      {
        beforePhysical: (tree) =>
          !this.closed &&
          !this._indexing &&
          !this.rootUnavailable &&
          this.search === search &&
          this.publication.requested === policy &&
          this.hasFailedWatchRead(rel) &&
          this.projection.tree.get(rel) === tree,
        afterPhysical: (tree) =>
          !this.closed &&
          !this.rootUnavailable &&
          this.publication.requested === policy &&
          this.hasFailedWatchRead(rel) &&
          this.projection.tree.get(rel) === tree,
      },
    );
  }

  /** 自写后主动刷新，返回无法确认已更新或已删除的路径。 */
  refreshPaths(paths: string[]): Set<string> {
    return this.publication.refreshPaths(paths);
  }

  get treeRevision(): number {
    return this.projection.revision;
  }

  entry(path: string): TreeEntry | undefined {
    return this.projection.entry(path, () => this.rootUnavailable);
  }

  entries(prefix = ""): TreeEntry[] {
    return this.projection.entries(prefix, () => this.rootUnavailable);
  }

  /** 守卫已经独立核对授权。确认排序来源后，只返回本次真实文件键；不以旧索引键替代当前身份。 */
  confirmedSearchFileKey(relative: string, access: SearchAccess): string | undefined {
    const source = this.search.sourceOf(relative);
    return source && this.source.confirmedSourceKey(relative, source, access);
  }

  /** Invocation-owned fallback for omitted parent groups, in original
   * row order among all paths that still need checking. It cannot validate a
   * new generation or disclose paths on its own. */
  recheckSearchPaths(provenDenied: ReadonlySet<string>, verify: (path: string) => boolean): boolean {
    if (this.awaitingFirstBuild || this.closed || this.rootUnavailable || this.publication.requested === null)
      return false;
    return this.search.recheckSearchPaths(provenDenied, verify);
  }

  /** Only large, readable projections need a resumable first pass. The
   * dispatcher checks generation and authority before resuming the iterator. */
  searchCandidates(denyParent: (parent: string) => boolean) {
    if (this.search.size <= 256 || this.awaitingFirstBuild || this.closed || this.rootUnavailable) return;
    if (this.publication.requested === null || this.search.needsRebuild) throw errors.notFound("资料不存在或不可访问");
    return this.search.searchCandidates(denyParent);
  }

  query(term: string, opts: SearchOptions = {}): { indexing: boolean; hits: SearchHit[] } {
    if (opts.allow && (this.publication.requested === null || this.search.needsRebuild))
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
    return this.projection.backlinksTo(notePaths, assetPaths, () => this.rootUnavailable);
  }

  /** 全部标签及出现的笔记数（标签云用）。 */
  allTags(allow?: (path: string) => boolean): { tag: string; count: number }[] {
    return this.projection.allTags(() => this.rootUnavailable, allow);
  }

  tagsOf(rel: string): string[] {
    return this.projection.tagsOf(rel, () => this.rootUnavailable);
  }

  counts(allow?: (path: string) => boolean): { files: number; notes: number } {
    return this.projection.counts(() => this.rootUnavailable, allow);
  }
}
