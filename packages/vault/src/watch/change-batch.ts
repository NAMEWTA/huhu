import { lstatSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type watcher from "@parcel/watcher";
import { RootChanged, type ReadOnlyRoot } from "../identity.js";
import type { ReceiptLog } from "../receipts.js";
import { versionOf } from "../write.js";
import { infoOf, isIgnored, moduleAncestor, type FileInfo } from "./snapshot.js";
import { preparationFence, type WatchPreparationRenewal } from "./preparation-fence.js";

export interface FileChange {
  path: string;
  change: "created" | "modified" | "deleted" | "renamed";
  from?: string;
}

export interface WatcherOptions {
  root: string;
  readOnlyRoot?: ReadOnlyRoot | undefined;
  receipts: ReceiptLog;
  onChanges(changes: FileChange[]): void;
  /** Optional private work owns the same ordered publication. While pending no
   * later notification may overtake it. A renewal permits one fresh private
   * attempt, not a receipt; rejection remains an actual failure. */
  prepareChanges?(
    changes: FileChange[],
    current: () => boolean,
    renew: WatchPreparationRenewal,
    waitForBatch: (signal: AbortSignal) => Promise<boolean> | undefined,
  ): Promise<void> | undefined;
  /**
   * 目录（含空目录）的创建 / 删除 / 改名：只给路径，供资源目录（vault.list）失效。
   * 原生监听可用时才有；轮询回退只比较文件快照，检测不到空目录变化（文件树仍会在下次文件事件或手动刷新时更新）。
   */
  onDirChanges?(paths: string[]): void;
  /** 原生监听不可用（如 Linux inotify 上限）而回退轮询时通知，用于登记健康问题。 */
  onDegraded?(reason: string): void;
  batchMs?: number;
  pollMs?: number;
  /** 测试用：强制使用轮询。 */
  forcePolling?: boolean;
  renameWindowMs?: number;
}

type WatchedChange = { path: string; info: FileInfo; modified: boolean };
type FreshObservations = { rows: ReadonlyMap<string, FileInfo>; startedAt: number };
const FRESH_OBSERVATION_MIN = 128;
const FRESH_OBSERVATION_MAX = 4096;
const FRESH_OBSERVATION_CHUNK = 64;
const FRESH_OBSERVATION_BUDGET_MS = 8;
const FRESH_OBSERVATION_FILE_BYTES = 64 * 1024;
const FRESH_OBSERVATION_TOTAL_BYTES = 16 * 1024 * 1024;

/** File observations and ordered publication share the same revision and native subscription. */
export abstract class VaultChangeBatch {
  protected snapshot = new Map<string, FileInfo>();
  protected subscription: watcher.AsyncSubscription | null = null;
  protected refreshingSubscription: Promise<void> | null = null;
  protected nativeCreates = new Set<string>();
  protected pending = new Set<string>();
  protected heldCreated: (WatchedChange & { at: number })[] = [];
  protected holdTimer: NodeJS.Timeout | null = null;
  protected recentlyDeleted: (WatchedChange & { at: number })[] = [];
  protected confirmedRemoved = new Set<string>();
  protected closed = false;
  protected closing = false;
  protected preparingStopped = false;
  protected eventRevision = 0;
  protected flushedEventRevision = 0;
  protected pollAfter = false;
  protected starting = true;
  protected startupDeletes = new Set<string>();
  mode: "native" | "polling" | "failed" = "native";

  protected readonly root: string;
  protected baseline = 0;
  protected readonly checkRoot: (() => void) | undefined;
  constructor(protected readonly o: WatcherOptions) {
    const binding = o.readOnlyRoot;
    this.root = binding?.physical ?? o.root;
    if (binding) this.checkRoot = () => binding.assertCurrent(this.baseline);
  }

  protected abstract waitForBatch(changes: FileChange[], signal: AbortSignal): Promise<boolean> | undefined;
  protected abstract refreshNativeSubscription(roots: string[]): void;
  protected abstract flush(immediate?: boolean, polled?: ReadonlyMap<string, FileInfo>): void;
  /** Private cooperative capture for a disjoint, newly created native text
   * batch. This first watcher observation is NOT a final index byte/identity
   * proof: the original held-create publication, prepareChanges and its
   * final physical recheck still run. No snapshot, receipt or notification is
   * committed during a yield. Any intervening watcher or receipt mutation
   * discards this capture. A disjoint append can start over once. */
  protected prepareFreshObservations(
    immediate: boolean,
    polled?: ReadonlyMap<string, FileInfo>,
    renewable = true,
  ): Promise<void> | undefined {
    if (
      immediate ||
      polled ||
      !this.o.prepareChanges ||
      this.starting ||
      this.checkRoot ||
      this.mode !== "native" ||
      !this.subscription ||
      this.refreshingSubscription ||
      this.preparingStopped ||
      this.closing ||
      this.closed ||
      this.recentlyDeleted.length ||
      this.pending.size < FRESH_OBSERVATION_MIN ||
      this.pending.size + this.heldCreated.length > FRESH_OBSERVATION_MAX ||
      // A second native event for any path, or an intervening non-native
      // revision, must retain the original coalesced lane.
      this.eventRevision - this.flushedEventRevision !== this.pending.size
    )
      return;
    const paths = [...this.pending];
    const held = this.heldCreated;
    // A writer may finish its last file in the next delivery. Leave that
    // single due path to flushChanges for a live read in its original slot.
    // Only the independent creations enter the private observation map.
    const overlap = held.filter((row) => this.pending.has(row.path));
    if (overlap.length > 1 || overlap[0]?.info.hash === null || paths.length - overlap.length < FRESH_OBSERVATION_MIN)
      return;
    const live = overlap[0]?.path;
    if (
      paths.some(
        (relative) =>
          (relative === live
            ? this.nativeCreates.has(relative)
            : !this.nativeCreates.has(relative) || this.snapshot.has(relative)) ||
          this.confirmedRemoved.has(relative) ||
          this.o.receipts.hasAnyObservationReceipt(relative) ||
          ![".md", ".txt"].includes(path.extname(relative).toLowerCase()),
      )
    )
      return;
    const revision = this.eventRevision;
    const flushedRevision = this.flushedEventRevision;
    const receipts = this.o.receipts.observationRevision;
    const snapshot = this.snapshot;
    const pending = this.pending;
    const nativeCreates = this.nativeCreates;
    const subscription = this.subscription;
    // Preserve the first cohort's release time and order. Never serve
    // an incoming observation from a held row.
    const startedAt = Date.now();
    const hold = this.o.batchMs ?? 250;
    if (
      held.some(
        (row) =>
          startedAt - row.at < hold ||
          this.snapshot.get(row.path) !== row.info ||
          this.o.receipts.hasAnyObservationReceipt(row.path),
      )
    )
      return;
    const sameOwner = () =>
      this.flushedEventRevision === flushedRevision &&
      this.o.receipts.observationRevision === receipts &&
      this.snapshot === snapshot &&
      this.pending === pending &&
      this.nativeCreates === nativeCreates &&
      this.subscription === subscription &&
      this.mode === "native" &&
      !this.refreshingSubscription &&
      !this.starting &&
      !this.preparingStopped &&
      !this.closing &&
      !this.closed &&
      this.heldCreated === held &&
      !this.recentlyDeleted.length;
    const current = () => this.eventRevision === revision && pending.size === paths.length && sameOwner();
    const fallback = () => {
      // Do not consume pending events during close; closeOnce still owns its
      // original optional final flush. A mode change requires the real poll.
      if (this.closed || this.closing) return;
      if (this.mode !== "native") {
        this.pollAfter = true;
        return;
      }
      // A new update to a disjoint hold follows the original creation.
      // An already queued held path, however, can now belong to a rename.
      // Keep the pair together in the pending poll or the full delivery.
      if (live !== undefined && this.pollAfter) return;
      const first =
        live === undefined && held.length && this.heldCreated.some((row) => this.pending.has(row.path))
          ? { paths, revision }
          : undefined;
      return this.flushChanges(immediate, polled, undefined, first);
    };
    const invalidated = () => {
      // Keep the same applying promise and pending order. Full admission
      // (including one native create per unique path) runs again. Never
      // reuse a digest, even for a path with no intervening notification.
      // Do not extend an already due hold across another capture attempt.
      if (!held.length && renewable && pending.size > paths.length && sameOwner()) {
        const restarted = this.prepareFreshObservations(immediate, polled, false);
        if (restarted) return restarted;
      }
      return fallback();
    };
    const run = async (): Promise<void> => {
      // Give flush() the owned applying promise before any observations.
      await new Promise<void>((resolve) => setImmediate(resolve));
      let started = performance.now();
      let count = 0;
      let bytes = 0;
      const rows = new Map<string, FileInfo>();
      for (const relative of paths) {
        if (!current()) return invalidated();
        if (relative === live) continue;
        // EXACT original current lstat plus ordinary file SHA, once on this
        // observation. An absent, large or unfamiliar entry takes the old lane.
        const remaining = Math.min(FRESH_OBSERVATION_FILE_BYTES, FRESH_OBSERVATION_TOTAL_BYTES - bytes);
        const info = infoOf(path.join(this.root, relative), true, this.checkRoot, false, remaining);
        if (!info) return fallback();
        bytes += info.size;
        rows.set(relative, info);
        if (++count >= FRESH_OBSERVATION_CHUNK || performance.now() - started >= FRESH_OBSERVATION_BUDGET_MS) {
          await new Promise<void>((resolve) => setImmediate(resolve));
          count = 0;
          started = performance.now();
        }
      }
      if (!current()) return invalidated();
      if (rows.size !== paths.length - overlap.length) return fallback();
      // No yield between the exact fence and the original hold/snapshot
      // commit. This cannot advance any file's publication or index receipt.
      return this.flushChanges(immediate, polled, { rows, startedAt });
    };
    return run();
  }

  protected flushChanges(
    immediate: boolean,
    polled?: ReadonlyMap<string, FileInfo>,
    captured?: FreshObservations,
    first?: { paths: readonly string[]; revision: number },
  ) {
    const paths = new Set(first?.paths ?? this.pending);
    this.flushedEventRevision = first?.revision ?? this.eventRevision;
    if (first) {
      for (const relative of paths) this.pending.delete(relative);
    } else this.pending.clear();
    const nativeCreates = this.nativeCreates;
    this.nativeCreates = new Set();
    if (first) {
      for (const relative of this.pending) if (nativeCreates.has(relative)) this.nativeCreates.add(relative);
    }
    const refreshRoots = new Set<string>();
    const now = captured?.startedAt ?? Date.now();
    const created: { path: string; info: FileInfo }[] = [];
    const deleted: WatchedChange[] = [];
    const changes: FileChange[] = [];
    const dirs: string[] = [];

    // A hold timer may consume a later native batch before that batch's
    // own timer fires. Keep its updates behind the original rename decision.
    const heldByPath =
      paths.size && this.heldCreated.length ? new Map(this.heldCreated.map((row) => [row.path, row])) : undefined;
    for (const p of paths) {
      if (this.o.receipts.isTemporaryFile(p)) continue;
      const absolute = path.join(this.root, p);
      const before = this.snapshot.get(p);
      const restoredAfterRemoval = this.confirmedRemoved.delete(p);
      // The poll already enumerated exact directory names. Looking up an absent
      // old spelling again can resolve to its renamed file on case-insensitive volumes.
      const after = polled
        ? (polled.get(p) ?? null)
        : (captured?.rows.get(p) ?? infoOf(absolute, true, this.checkRoot));
      if (!after && !before) {
        // 不是已跟踪的文件：目录被创建 / 删除 / 改名，或已不存在的未跟踪项（保守地都通知，只会多刷新一次列表）
        try {
          const entry = lstatSync(absolute);
          if (entry.isDirectory() || entry.isSymbolicLink()) dirs.push(p);
          // inotify adds the new directory itself, but misses children created before that watch.
          if (entry.isDirectory() && process.platform === "linux" && nativeCreates.has(p)) {
            for (const child of readdirSync(absolute, { withFileTypes: true })) {
              const rel = `${p}/${child.name}`;
              if (isIgnored(rel) && !moduleAncestor(rel)) continue;
              if (child.isDirectory()) refreshRoots.add(p);
              else if (child.isFile()) paths.add(rel);
            }
          }
        } catch {
          dirs.push(p);
          if (this.startupDeletes.has(p)) changes.push({ path: p, change: "deleted" });
          // Some native backends report a removed directory without its file descendants.
          const prefix = `${p}/`;
          for (const tracked of this.snapshot.keys()) {
            if (tracked.startsWith(prefix)) paths.add(tracked);
          }
        }
        continue;
      }
      if (!after) {
        if (before) {
          deleted.push({ path: p, info: before, modified: heldByPath?.get(p)?.modified ?? false });
          this.snapshot.delete(p);
        }
        continue;
      }
      this.snapshot.set(p, after);
      if (this.isEcho(p)) continue;
      if (before && !restoredAfterRemoval && !(this.starting && nativeCreates.has(p))) {
        if (
          (!polled && before.hash === null) ||
          before.identity !== after.identity ||
          before.revision !== after.revision ||
          before.size !== after.size ||
          before.hash !== after.hash
        ) {
          const held = heldByPath?.get(p);
          if (held) held.modified = true;
          else changes.push({ path: p, change: "modified" });
        }
      } else created.push({ path: p, info: after });
    }

    // 配对重命名：新增（含上一批暂扣的）与删除（含最近 2 秒内的）按 inode / 哈希配对。
    // 原生监听可能把 rename 拆成相隔数百毫秒的两个批次，所以未配对的"新增"先暂扣一个批处理周期再上报。
    const window = this.o.renameWindowMs ?? 2000;
    const hold = this.o.batchMs ?? 250;
    this.recentlyDeleted = this.recentlyDeleted.filter((d) => now - d.at < window);
    const createdPool = [
      ...this.heldCreated.filter((h) => this.snapshot.has(h.path) && (!polled || polled.has(h.path))),
      ...created.map((c) => ({ ...c, at: now, modified: false })),
    ];
    this.heldCreated = [];
    const pool = [...this.recentlyDeleted, ...deleted];
    const takenDeleted = new Set<string>();
    for (const c of createdPool) {
      const match = pool.find(
        (d) =>
          d.path !== c.path &&
          !takenDeleted.has(d.path) &&
          ((c.info.identity !== null && d.info.identity === c.info.identity) ||
            (c.info.identity === null && d.info.hash !== null && d.info.hash === c.info.hash)),
      );
      if (match) {
        takenDeleted.add(match.path);
        changes.push({ path: c.path, change: "renamed", from: match.path });
      } else if (immediate || now - c.at >= hold) changes.push({ path: c.path, change: "created" });
      else {
        this.heldCreated.push(c);
        continue;
      }
      // The update can belong to the old spelling even when its removal
      // and the new name arrived in different native batches.
      // A rewrite followed by a rename can be coalesced before the old
      // name is read. Compare the held bytes with the surviving file.
      const rewritten =
        match &&
        heldByPath?.has(match.path) &&
        (match.info.size !== c.info.size ||
          (match.info.hash !== null && c.info.hash !== null && match.info.hash !== c.info.hash));
      if (c.modified || match?.modified || rewritten) changes.push({ path: c.path, change: "modified" });
    }
    for (const d of deleted) if (!takenDeleted.has(d.path)) changes.push({ path: d.path, change: "deleted" });
    this.recentlyDeleted = [
      ...this.recentlyDeleted.filter((d) => !takenDeleted.has(d.path)),
      ...deleted.filter((d) => !takenDeleted.has(d.path)).map((d) => ({ ...d, at: now })),
    ];
    if (this.heldCreated.length && !this.holdTimer) {
      this.holdTimer = setTimeout(() => {
        this.holdTimer = null;
        this.flush();
      }, hold);
    }

    this.checkRoot?.();
    const finish = () => {
      this.checkRoot?.();
      if (dirs.length) this.o.onDirChanges?.(dirs);
      if (refreshRoots.size && !this.closing) this.refreshNativeSubscription([...refreshRoots]);
    };
    if (changes.length) {
      const { current, renew, retire } = preparationFence(
        () => this.eventRevision,
        () =>
          !this.preparingStopped &&
          !this.closing &&
          !this.closed &&
          this.mode === "native" &&
          this.subscription !== null &&
          this.refreshingSubscription === null,
        changes.every((c) => c.change === "created" && c.from === undefined),
      );
      const receipts = this.o.receipts.observationRevision;
      const prepared =
        !polled && !this.starting && !this.checkRoot && current()
          ? this.o.prepareChanges?.(changes, current, renew, (signal) => {
              if (receipts !== this.o.receipts.observationRevision) return;
              const wait = this.waitForBatch(changes, signal);
              return wait?.then((reached) => reached && receipts === this.o.receipts.observationRevision);
            })
          : undefined;
      if (prepared) return prepared.then(finish).finally(retire);
      retire();
      this.o.onChanges(changes);
    }
    finish();
  }

  private isEcho(rel: string): boolean {
    if (!this.o.receipts.hasPending(rel)) return false;
    this.checkRoot?.();
    try {
      const bytes = readFileSync(path.join(this.root, rel));
      this.checkRoot?.();
      return this.o.receipts.consume(rel, versionOf(bytes));
    } catch (error) {
      if (error instanceof RootChanged) throw error;
      return false;
    }
  }
}
