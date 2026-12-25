import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import watcher from "@parcel/watcher";
import { RootChanged, type ReadOnlyRoot } from "../identity.js";
import type { ReceiptLog } from "../receipts.js";
import { versionOf } from "../write.js";
import { infoOf, isIgnored, moduleAncestor, SnapshotIncomplete, takeSnapshot, type FileInfo } from "./snapshot.js";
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
  prepareChanges?(changes: FileChange[], current: () => boolean, renew: WatchPreparationRenewal): Promise<void> | undefined;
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

type Initialize = (snapshot: Map<string, FileInfo>) => Promise<boolean>;
type FreshObservations = { rows: ReadonlyMap<string, FileInfo>; startedAt: number };
const FRESH_OBSERVATION_MIN = 128;
const FRESH_OBSERVATION_MAX = 4096;
const FRESH_OBSERVATION_CHUNK = 64;
const FRESH_OBSERVATION_BUDGET_MS = 8;
const FRESH_OBSERVATION_FILE_BYTES = 64 * 1024;
const FRESH_OBSERVATION_TOTAL_BYTES = 16 * 1024 * 1024;

/** 监听 Vault：250ms 批处理，过滤自写回声，配对重命名；原生监听失败时回退 30 秒轮询。 */
export class VaultWatcher {
  private snapshot = new Map<string, FileInfo>();
  private subscription: watcher.AsyncSubscription | null = null;
  private refreshingSubscription: Promise<void> | null = null;
  private nativeCreates = new Set<string>();
  private pending = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private pollTimer: NodeJS.Timeout | null = null;
  private heldCreated: { path: string; info: FileInfo; at: number }[] = [];
  private holdTimer: NodeJS.Timeout | null = null;
  private recentlyDeleted: { path: string; info: FileInfo; at: number }[] = [];
  private removeReceiptListener: (() => void) | undefined;
  private confirmedRemoved = new Set<string>();
  private closed = false;
  private closing = false;
  private closingWork: Promise<void> | undefined;
  private preparingStopped = false;
  private eventRevision = 0;
  private flushedEventRevision = 0;
  private applying: Promise<void> | undefined;
  private applyFailure: { error: unknown } | undefined;
  private flushAfter = false;
  private pollAfter = false;
  private starting = true;
  private startupDeletes = new Set<string>();
  private subscribing: Promise<void> | undefined;
  private retiring: Promise<void> | undefined;
  mode: "native" | "polling" | "failed" = "native";

  private readonly root: string;
  private baseline = 0;
  private initialize: Initialize | undefined;
  private restoring: Promise<void> | undefined;
  private catchupPending = false;
  private removeRootListener: (() => void) | undefined;
  private readonly checkRoot: (() => void) | undefined;

  /** The shared recovery baseline is complete; changes after it still need verification. */
  get recoveryCatchupPending(): boolean {
    return this.catchupPending;
  }

  constructor(private readonly o: WatcherOptions) {
    const binding = o.readOnlyRoot;
    this.root = binding?.physical ?? o.root;
    if (binding) this.checkRoot = () => binding.assertCurrent(this.baseline);
  }

  private discardEvents() {
    this.eventRevision++;
    this.catchupPending = false;
    this.pending.clear();
    this.nativeCreates.clear();
    this.startupDeletes.clear();
    this.confirmedRemoved.clear();
    this.heldCreated = [];
    this.recentlyDeleted = [];
    if (!this.starting) this.degrade("只读资料库目录身份失效");
  }

  async start(initialize?: Initialize, signal?: AbortSignal): Promise<void> {
    if (this.closed || this.removeReceiptListener) throw new Error("监听器不可重复启动");
    try {
      signal?.throwIfAborted();
      this.initialize = initialize;
      this.removeRootListener = this.o.readOnlyRoot?.onLost(() => this.discardEvents());
      this.checkRoot?.();
      this.removeReceiptListener = this.o.receipts.onRemoval((relative) => {
        if (this.closing || this.closed || isIgnored(relative)) return;
        this.eventRevision++;
        // The item may return before the native delete/create events are flushed.
        const removed = (candidate: string) => candidate === relative || candidate.startsWith(relative + "/");
        this.pending.add(relative);
        for (const entry of this.snapshot.keys()) {
          if (!removed(entry)) continue;
          this.confirmedRemoved.add(entry);
          this.pending.add(entry);
        }
        this.heldCreated = this.heldCreated.filter(({ path }) => !removed(path));
        this.recentlyDeleted = this.recentlyDeleted.filter(({ path }) => !removed(path));
        this.schedule();
      });
      if (this.o.forcePolling) this.degrade("强制轮询");
      else {
        try {
          this.subscribing = this.subscribeNative();
          await this.subscribing;
        } catch (e) {
          if (e instanceof RootChanged) throw e;
          this.degrade(e instanceof Error ? e.message : String(e));
        }
      }
      if (this.closed) return;
      this.snapshot = takeSnapshot(this.root, this.mode === "polling" ? "verify" : "fallback", signal, this.checkRoot);
      if (initialize && !(await initialize(this.snapshot))) {
        signal?.throwIfAborted();
        throw new Error("资料库索引建立已取消");
      }
      signal?.throwIfAborted();
      if (this.closed) return;
      // Native callbacks can arrive on either side of an entry's enumeration.
      // Treat creates already in the snapshot and deletes already absent as events too.
      this.flush(true);
      this.checkRoot?.();
      this.starting = false;
      this.startupDeletes.clear();
      // A failed subscription leaves no event buffer to cover a lengthy build.
      if (initialize && this.mode === "polling") this.poll();
      this.checkRoot?.();
    } catch (error) {
      try {
        await this.close();
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "监听启动与清理均失败", { cause: error });
      }
      throw error;
    }
  }

  private async subscribeNative(): Promise<void> {
    // Native callbacks report real paths, even when the Vault root is a symlink.
    this.checkRoot?.();
    const real = this.o.readOnlyRoot?.physical ?? realpathSync(this.root);
    const subscription = await watcher.subscribe(
      real,
      (err, events) => {
        if (this.closed || this.closing || this.mode !== "native") return;
        if (err) {
          this.eventRevision++;
          return this.degrade(String(err.message ?? err));
        }
        for (const e of events) {
          const rel = path.relative(real, e.path).split(path.sep).join("/");
          if (!rel || rel.startsWith("..") || (isIgnored(rel) && !moduleAncestor(rel))) continue;
          this.eventRevision++;
          this.pending.add(rel);
          if (e.type === "create") this.nativeCreates.add(rel);
          if (this.starting && e.type === "delete") this.startupDeletes.add(rel);
        }
        this.schedule();
      },
      {
        // The automatic backend probes Watchman via cmd.exe on each Windows subscription.
        ...(process.platform === "win32" && { backend: "windows" }),
        ignore: [
          ".git",
          "node_modules",
          ".huhu/local",
          ".huhu/runtime",
          ".huhu/history",
          ".huhu/cache",
          ".huhu/knowledge/state",
          ".agents",
        ].map((d) => path.join(real, d)),
      },
    );
    if (this.closed || this.mode !== "native") await subscription.unsubscribe();
    else this.subscription = subscription;
    this.checkRoot?.();
  }

  private refreshNativeSubscription(roots: string[]): void {
    const old = this.subscription;
    if (!old || this.refreshingSubscription || this.closed) return;
    this.subscription = null;
    this.refreshingSubscription = old
      .unsubscribe()
      .then(async () => {
        if (this.closed || this.closing || this.mode !== "native") return;
        await this.subscribeNative();
        if (this.subscription) {
          while (this.applying) await this.applying;
          if (this.closed || this.closing || this.applyFailure) return;
          this.poll();
          // A file removed during re-subscription may never have entered either snapshot.
          this.checkRoot?.();
          this.o.onDirChanges?.(roots);
        }
      })
      .catch((error: unknown) => this.degrade(error instanceof Error ? error.message : String(error)))
      .finally(() => {
        this.refreshingSubscription = null;
      });
  }

  private degrade(reason: string): void {
    if (this.mode !== "native" || this.closed) return;
    this.mode = "polling";
    this.retiring = this.subscription?.unsubscribe().catch(() => undefined);
    this.subscription = null;
    this.o.onDegraded?.(reason);
    this.pollTimer = setInterval(() => this.poll(), this.o.pollMs ?? 30_000);
  }

  /** 全量 stat 比较（轮询模式与测试使用）。 */
  poll(): void {
    if (this.closed || this.starting || this.restoring || this.applyFailure) return;
    if (this.applying) {
      this.eventRevision++;
      this.pollAfter = true;
      return;
    }
    const binding = this.o.readOnlyRoot;
    if (binding) {
      if (!binding.current()) return;
      if (binding.revision !== this.baseline) {
        this.restoring = this.restore(binding).finally(() => {
          this.restoring = undefined;
        });
        return;
      }
    }
    try {
      this.compareSnapshot();
    } catch (error) {
      if (!(error instanceof RootChanged) && !(this.catchupPending && error instanceof SnapshotIncomplete)) throw error;
    }
  }

  // 丢失目录实例后的事件不能配对成整库删除。原实例回归后先用同一份新快照重建内容与监听基线。
  private async restore(binding: ReadOnlyRoot) {
    const revision = binding.revision;
    try {
      // On first return, a partial read set is not a baseline. A failed
      // ordinary entry can be retried on the next poll without publishing it.
      const snapshot = takeSnapshot(this.root, "verify", undefined, () => binding.assertCurrent(revision), true);
      if (this.initialize && !(await this.initialize(snapshot))) return;
      if (this.closed) return;
      binding.assertCurrent(revision);
      this.snapshot = snapshot;
      this.baseline = revision;
      this.catchupPending = true;
      this.compareSnapshot();
    } catch {
      // 首建失败时保留隔离状态；首建成功但后置核对失败时，保留已发布的完整基线。
      // 下一次轮询继续完整核对后置变化，不重复建立内容，也不把读失败当作删除。
    }
  }

  private compareSnapshot() {
    // A poll or re-subscription crosses an event gap. Even identical timestamps
    // cannot prove equality. A missing prior digest forces a refresh once.
    const next = takeSnapshot(this.root, "verify", undefined, this.checkRoot, this.catchupPending);
    const paths = new Set([...this.snapshot.keys(), ...next.keys()]);
    for (const p of paths) {
      const a = this.snapshot.get(p);
      const b = next.get(p);
      if (!a || !b || a.identity !== b.identity || a.size !== b.size || a.revision !== b.revision || a.hash !== b.hash)
        this.pending.add(p);
    }
    this.flush(true, next);
    this.catchupPending = false;
  }

  private schedule(): void {
    if (this.starting || this.closed || this.closing || this.timer || this.applyFailure) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.o.batchMs ?? 250);
  }

  private flush(immediate = false, polled?: ReadonlyMap<string, FileInfo>): void {
    if (this.applyFailure || (this.catchupPending && !polled)) return;
    if ((this.pending.size === 0 && this.heldCreated.length === 0) || this.closed) return;
    if (this.applying) {
      this.flushAfter = true;
      return;
    }
    try {
      this.checkRoot?.();
      const result = this.prepareFreshObservations(immediate, polled) ?? this.flushChanges(immediate, polled);
      if (result) {
        const settleFailure = (error: unknown) => {
          this.applyFailure = { error };
          this.mode = "failed";
          // Do not report an acknowledged batch or run later callbacks after
          // a failed prepared publication. Expose degradation and preserve the
          // original error to the close boundary rather than lose it in a void promise.
          try {
            this.o.onDegraded?.("监听批次未确认，请检查索引并重新打开资料库");
          } catch (diagnostic) {
            this.applyFailure = { error: new AggregateError([error, diagnostic], "监听批次及错误登记失败") };
          }
        };
        const owned: Promise<void> = result.then(
          () => {
            if (this.applying !== owned) return;
            this.applying = undefined;
            if (this.closing || this.closed) return;
            const poll = this.pollAfter,
              flush = this.flushAfter;
            this.pollAfter = false;
            this.flushAfter = false;
            try {
              if (poll) this.poll();
              else if (flush) this.flush();
            } catch (error) {
              settleFailure(error);
            }
          },
          (error) => {
            if (this.applying === owned) this.applying = undefined;
            settleFailure(error);
          },
        );
        this.applying = owned;
      }
    } catch (error) {
      if (this.starting || !(error instanceof RootChanged)) throw error;
    }
  }

  /** Private cooperative capture for a disjoint, newly created native text
   * batch. This first watcher observation is NOT a final index byte/identity
   * proof: the original held-create publication, prepareChanges and its
   * final physical recheck still run. No snapshot, receipt or notification is
   * committed during a yield. Any intervening watcher or receipt mutation
   * discards this capture and uses the old exact pending path. */
  private prepareFreshObservations(
    immediate: boolean,
    polled?: ReadonlyMap<string, FileInfo>,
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
      this.heldCreated.length ||
      this.recentlyDeleted.length ||
      this.pending.size < FRESH_OBSERVATION_MIN ||
      this.pending.size > FRESH_OBSERVATION_MAX ||
      // A second native event for any path, or an intervening non-native
      // revision, must retain the original coalesced lane.
      this.eventRevision - this.flushedEventRevision !== this.pending.size
    )
      return;
    const paths = [...this.pending];
    if (
      paths.some(
        (relative) =>
          !this.nativeCreates.has(relative) ||
          this.snapshot.has(relative) ||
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
    const startedAt = Date.now();
    const current = () =>
      this.eventRevision === revision &&
      this.flushedEventRevision === flushedRevision &&
      this.o.receipts.observationRevision === receipts &&
      this.snapshot === snapshot &&
      this.pending === pending &&
      this.pending.size === paths.length &&
      this.nativeCreates === nativeCreates &&
      this.subscription === subscription &&
      this.mode === "native" &&
      !this.refreshingSubscription &&
      !this.starting &&
      !this.preparingStopped &&
      !this.closing &&
      !this.closed &&
      !this.heldCreated.length &&
      !this.recentlyDeleted.length;
    const fallback = () => {
      // Do not consume pending events during close; closeOnce still owns its
      // original optional final flush. A mode change requires the real poll.
      if (this.closed || this.closing) return;
      if (this.mode !== "native") {
        this.pollAfter = true;
        return;
      }
      return this.flushChanges(immediate, polled);
    };
    const run = async (): Promise<void> => {
      // Give flush() the owned applying promise before any observations.
      await new Promise<void>((resolve) => setImmediate(resolve));
      let started = performance.now();
      let count = 0;
      let bytes = 0;
      const rows = new Map<string, FileInfo>();
      for (const relative of paths) {
        if (!current()) return fallback();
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
      if (!current() || rows.size !== paths.length) return fallback();
      // No yield between the exact fence and the original hold/snapshot
      // commit. This cannot advance any file's publication or index receipt.
      return this.flushChanges(immediate, polled, { rows, startedAt });
    };
    return run();
  }

  private flushChanges(immediate: boolean, polled?: ReadonlyMap<string, FileInfo>, captured?: FreshObservations) {
    const paths = new Set(this.pending);
    this.flushedEventRevision = this.eventRevision;
    this.pending.clear();
    const nativeCreates = this.nativeCreates;
    this.nativeCreates = new Set();
    const refreshRoots = new Set<string>();
    const now = captured?.startedAt ?? Date.now();
    const created: { path: string; info: FileInfo }[] = [];
    const deleted: { path: string; info: FileInfo }[] = [];
    const changes: FileChange[] = [];
    const dirs: string[] = [];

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
          deleted.push({ path: p, info: before });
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
        )
          changes.push({ path: p, change: "modified" });
      } else created.push({ path: p, info: after });
    }

    // 配对重命名：新增（含上一批暂扣的）与删除（含最近 2 秒内的）按 inode / 哈希配对。
    // 原生监听可能把 rename 拆成相隔数百毫秒的两个批次，所以未配对的"新增"先暂扣一个批处理周期再上报。
    const window = this.o.renameWindowMs ?? 2000;
    const hold = this.o.batchMs ?? 250;
    this.recentlyDeleted = this.recentlyDeleted.filter((d) => now - d.at < window);
    const createdPool = [
      ...this.heldCreated
        .filter((h) => !polled || polled.has(h.path))
        .map((h) => ({ path: h.path, info: h.info, at: h.at })),
      ...created.map((c) => ({ ...c, at: now })),
    ];
    this.heldCreated = [];
    const pool = [...this.recentlyDeleted.map((d) => ({ path: d.path, info: d.info })), ...deleted];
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
      else this.heldCreated.push(c);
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
        () => !this.preparingStopped && !this.closing && !this.closed && this.mode === "native" &&
          this.subscription !== null && this.refreshingSubscription === null,
        changes.every((c) => c.change === "created" && c.from === undefined),
      );
      const prepared =
        !polled && !this.starting && !this.checkRoot && current()
          ? this.o.prepareChanges?.(changes, current, renew)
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

  /** Fence new private work at shutdown, while retaining the already admitted
   * ordered callback. Synchronous legacy notifications keep their existing path. */
  stopPreparing(): void {
    this.preparingStopped = true;
    this.eventRevision++;
  }

  /** The engine waits for already-admitted notifications before releasing
   * their plugin consumers. Any actual failure remains owned by close(). */
  async waitForPrepared(): Promise<void> {
    if (this.applying) await this.applying;
  }

  close({ flush = false } = {}): Promise<void> {
    if (this.closingWork) return this.closingWork;
    if (this.closed) return Promise.resolve();
    // Register the one close before its synchronous initial flush, including
    // any reentrant close requested from an ordinary event consumer.
    let resolve!: () => void;
    let reject!: (reason: unknown) => void;
    const owned = new Promise<void>((done, fail) => {
      resolve = done;
      reject = fail;
    });
    this.closingWork = owned;
    const release = () => {
      if (this.closingWork === owned) this.closingWork = undefined;
    };
    void this.closeOnce(flush).then(
      () => {
        release();
        resolve();
      },
      (error) => {
        release();
        reject(error);
      },
    );
    return owned;
  }

  private async closeOnce(flush: boolean): Promise<void> {
    this.closing = true;
    this.stopPreparing();
    let primary: { error: unknown } | undefined;
    try {
      if (this.applying) await this.waitForPrepared();
      if (this.applyFailure) throw this.applyFailure.error;
      if (flush) {
        if (this.pollAfter) this.poll();
        this.flush(true);
      }
    } catch (error) {
      primary = { error };
    }
    try {
      await this.dispose();
    } catch (cleanup) {
      if (primary) throw new AggregateError([primary.error, cleanup], "监听停止与清理均失败", { cause: primary.error });
      throw cleanup;
    }
    if (primary) throw primary.error;
  }
  private async dispose() {
    this.closed = true;
    this.removeRootListener?.();
    this.removeReceiptListener?.();
    if (this.timer) clearTimeout(this.timer);
    if (this.holdTimer) clearTimeout(this.holdTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    await this.subscribing?.catch(() => undefined);
    await this.restoring;
    await this.retiring;
    await this.refreshingSubscription;
    const subscription = this.subscription;
    this.subscription = null;
    try {
      await subscription?.unsubscribe();
    } catch (error) {
      // The kernel can remove an inotify watch before Parcel processes the removal.
      if (!(error instanceof Error) || !error.message.startsWith("Unable to remove watcher")) throw error;
    }
  }
}
