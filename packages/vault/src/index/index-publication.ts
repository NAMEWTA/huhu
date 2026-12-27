import { errors, HuhuError } from "@huhu/contracts";
import { isIgnored } from "../watch/snapshot.js";
import type { IndexSourceReader } from "./index-file-source.js";
import type {
  Changes,
  IndexProjection,
  PreparedCreationProjection,
  ProjectionMutationPort,
} from "./index-projection.js";
import type { SearchCorpus } from "./search-corpus.js";
import { WATCH_STAGE_MAX_ROWS, WATCH_STAGE_ROWS } from "./index-watch-preparation.js";

export function cleanupError() {
  return new HuhuError("WRITE_PARTIAL", "未能确认磁盘搜索索引已清除。请检查文件占用和可用空间后重试。", {
    retryable: true,
    details: { reason: "SEARCH_CACHE_CLEAR_FAILED" },
  });
}

/** Live owner facts, evaluated at their original call sites. Commands and
 * projection mutations must use the single current VaultIndex instances. */
export interface PublicationLifecycle {
  closed(): boolean;
  indexing(): boolean;
  built(): boolean;
  searchIncomplete(): boolean;
  searchCleared(): boolean;
  rootUnavailable(): boolean;
  corpus(): SearchCorpus | undefined;
  cancel(): void;
}

/** Owns the actual requested/withdrawn sets and orders the original
 * durable corpus versus structural and FTS publication transaction. It does
 * not allocate a Vault, a SearchIndex, a corpus connection or a new policy. */
export class IndexPublication {
  // 最近要求的集合与实际屏蔽集合分开。清除得到确认后才能重新读取已解除屏蔽的文件。
  requested: ReadonlySet<string> | null = new Set();
  withdrawn = new Set<string>();

  constructor(
    private readonly source: IndexSourceReader,
    private readonly projection: IndexProjection,
    private readonly mutations: ProjectionMutationPort,
    private readonly lifecycle: PublicationLifecycle,
  ) {}

  invalidateVisibility(withdrawn?: ReadonlySet<string> | null): boolean {
    if (this.lifecycle.closed()) return false;
    this.mutations.search().invalidateVisibility(withdrawn === null);
    if (withdrawn === undefined) return !this.lifecycle.corpus()?.mandatoryPending;
    this.requested = withdrawn === null ? null : new Set(withdrawn);
    for (const rel of this.requested ?? []) {
      if (this.withdrawn.has(rel)) continue;
      this.withdrawn.add(rel);
      this.projection.notes.delete(rel);
      this.mutations.search().withdraw(rel);
      if (this.lifecycle.indexing()) this.projection.dirty.add(rel);
    }
    this.lifecycle.corpus()?.requestPurge(this.requested);
    const result = this.syncProjections([]);
    return result.confirmed && !result.failed.size;
  }

  reconcileCleanup() {
    const corpus = this.lifecycle.corpus();
    if (!corpus?.mandatoryPending) return true;
    if (this.lifecycle.indexing()) this.lifecycle.cancel();
    return corpus.reconcileCleanup();
  }

  /** Settle only the corpus transaction owned by this rebuild. Published
   * changes must be reconciled even if the persistent cache couldn't commit. */
  finishRebuild(started: boolean, published: boolean, first: boolean, removed: Set<string>) {
    const corpus = this.lifecycle.corpus();
    const persisted =
      started && corpus?.rebuilding && corpus.finish(published, published && this.projection.failedPaths.size === 0);
    corpus?.settleLive(published, (p) => this.mutations.search().sourceOf(p));
    if (published && corpus) {
      if (this.requested && (!persisted || !this.projection.failedPaths.size))
        corpus.recordPersistence(null, !!persisted);
      if (first && this.requested && !persisted) corpus.requestPurge(null);
      corpus.requestPurge(removed);
      if (persisted && removed.size) this.reconcileCleanup();
    }
  }

  freshCreationBatch(changes: Changes): boolean {
    return (
      changes.length >= WATCH_STAGE_ROWS &&
      changes.length <= WATCH_STAGE_MAX_ROWS &&
      !this.source.binding &&
      this.lifecycle.built() &&
      !this.lifecycle.closed() &&
      !this.lifecycle.indexing() &&
      !this.lifecycle.searchIncomplete() &&
      this.requested !== null &&
      !this.withdrawn.size &&
      !this.lifecycle.corpus()?.mandatoryPending &&
      changes.every(
        (c) => c.change === "created" && !c.from && !isIgnored(c.path) && !this.projection.tree.has(c.path),
      ) &&
      new Set(changes.map((c) => c.path)).size === changes.length
    );
  }

  /** 自写后主动刷新，返回无法确认已更新或已删除的路径。 */
  refreshPaths(paths: string[]): Set<string> {
    if (this.lifecycle.closed()) throw errors.engineClosing();
    if (this.lifecycle.rootUnavailable()) return new Set(paths);
    // 重开后的第一次全量对账尚未发生，不能拿单行提交替旧库的清理作证。
    if (!this.lifecycle.indexing()) this.lifecycle.corpus()?.requireInitialCleanup();
    const { failed, confirmed } = this.syncProjections(paths);
    if (this.lifecycle.rootUnavailable()) return new Set(paths);
    if (!confirmed) {
      if (!paths.length) throw cleanupError();
      for (const p of paths) failed.add(p);
    }
    return failed;
  }

  // 独立清理优先于恢复。普通批写只在自己的事务提交后确认，不能借未完成的重建作回执。
  syncProjections(paths: string[], changes?: Changes, prepared?: PreparedCreationProjection) {
    if (this.lifecycle.rootUnavailable()) return { failed: new Set(paths), confirmed: false };
    const disk = this.lifecycle.corpus();
    const suppressed = new Set(paths.filter((p) => this.requested?.has(p)));
    disk?.requestPurge(suppressed);
    const ready = this.reconcileCleanup();
    const restore: string[] = [];
    if (ready && this.requested) {
      for (const p of this.withdrawn) {
        if (this.requested.has(p)) continue;
        this.withdrawn.delete(p);
        if (!this.lifecycle.searchCleared() && (this.projection.tree.has(p) || this.projection.failedPaths.has(p)))
          restore.push(p);
        if (this.lifecycle.indexing()) this.projection.dirty.add(p);
      }
    }
    const batch = restore.length ? [...new Set([...paths, ...restore])] : paths;
    const removed = new Set<string>();
    const write =
      !!disk && ready && !!this.requested && (batch.some((p) => !this.withdrawn.has(p)) || !!changes?.length);
    const started = write && !this.lifecycle.indexing() && disk?.begin() === true;
    let failed: Set<string>;
    let committed = false;
    try {
      // A self-write may have published some of these paths while a fresh
      // batch was being prepared. Protect the remaining creations together
      // with the rereads. Only a fully verified private batch groups inserts.
      const creationBatch =
        changes &&
        changes.length >= 32 &&
        !this.source.binding &&
        this.lifecycle.built() &&
        !this.lifecycle.indexing() &&
        !this.lifecycle.searchIncomplete() &&
        this.requested !== null &&
        !this.withdrawn.size &&
        !batch.length &&
        ready &&
        changes.every((c) => c.change === "created" && !c.from) &&
        changes.some((c) => !this.projection.tree.has(c.path)) &&
        new Set(changes.map((c) => c.path)).size === changes.length;
      if (changes && creationBatch) {
        this.projection.commitCreationBatch(changes, removed, this.source, this.mutations, prepared);
      } else if (changes) {
        this.projection.applyBatch(changes, removed, this.source, this.mutations);
      }
      failed = this.projection.refreshBatch(batch, removed, this.source, this.mutations);
      committed = true;
    } finally {
      if (started) committed = disk!.finish(committed);
    }
    if (disk && this.requested && !this.lifecycle.indexing()) {
      const updated = [...batch, ...(changes?.map((c) => c.path) ?? [])].filter(
        (p) =>
          this.projection.tree.get(p)?.type === "file" && !this.withdrawn.has(p) && !removed.has(p) && !isIgnored(p),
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
      if (failed.has(p) || (!confirmed && this.projection.tree.has(p))) {
        this.withdrawn.add(p);
        this.projection.notes.delete(p);
        this.mutations.search().withdraw(p);
      }
    }
    return { failed, confirmed };
  }
}
