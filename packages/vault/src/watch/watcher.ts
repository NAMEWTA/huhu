import { realpathSync } from "node:fs";
import path from "node:path";
import watcher from "@parcel/watcher";
import { RootChanged, type ReadOnlyRoot } from "../identity.js";
import { isIgnored, moduleAncestor, SnapshotIncomplete, takeSnapshot, type FileInfo } from "./snapshot.js";
import { VaultChangeBatch, type FileChange } from "./change-batch.js";
export { type FileChange, type WatcherOptions } from "./change-batch.js";

type Initialize = (snapshot: Map<string, FileInfo>) => Promise<boolean>;

/** 监听 Vault：250ms 批处理，过滤自写回声，配对重命名；原生监听失败时回退 30 秒轮询。 */
export class VaultWatcher extends VaultChangeBatch {
  private timer: NodeJS.Timeout | null = null;
  // Only a native update observed during the current application can
  // identify a writer finishing a held file. A missing create may be a delete.
  private latestUpdate: { path: string; revision: number } | undefined;
  private renewalWindow: { accepts(path: string): boolean; finish(reached: boolean): void } | undefined;
  private pollTimer: NodeJS.Timeout | null = null;
  private removeReceiptListener: (() => void) | undefined;
  private closingWork: Promise<void> | undefined;
  private applying: Promise<void> | undefined;
  private applyFailure: { error: unknown } | undefined;
  private flushAfter = false;
  private subscribing: Promise<void> | undefined;
  private retiring: Promise<void> | undefined;
  private initialize: Initialize | undefined;
  private restoring: Promise<void> | undefined;
  private catchupPending = false;
  private removeRootListener: (() => void) | undefined;

  /** The shared recovery baseline is complete; changes after it still need verification. */
  get recoveryCatchupPending(): boolean {
    return this.catchupPending;
  }

  private discardEvents() {
    this.renewalWindow?.finish(false);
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
        this.renewalWindow?.finish(false);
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
          const waiting = this.renewalWindow;
          if (
            waiting &&
            (e.type === "delete" || (e.type === "update" && !this.nativeCreates.has(rel)) || !waiting.accepts(rel))
          )
            waiting.finish(false);
          this.pending.add(rel);
          if (e.type === "create") this.nativeCreates.add(rel);
          else if (this.applying && e.type === "update")
            this.latestUpdate = { path: rel, revision: this.eventRevision };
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

  protected override refreshNativeSubscription(roots: string[]): void {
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
    this.renewalWindow?.finish(false);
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
      this.renewalWindow?.finish(false);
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

  // Wait only for the already scheduled native batch, never a new timer
  // or a later publication (which is itself waiting for this owner).
  protected override waitForBatch(changes: FileChange[], signal: AbortSignal): Promise<boolean> | undefined {
    if (
      !this.timer ||
      !this.applying ||
      this.renewalWindow ||
      this.pollAfter ||
      this.preparingStopped ||
      this.closing ||
      this.closed ||
      this.mode !== "native" ||
      !this.subscription ||
      this.refreshingSubscription ||
      signal.aborted ||
      !this.pending.size ||
      this.eventRevision - this.flushedEventRevision !== this.pending.size
    )
      return;

    const occupied = new Set<string>(),
      parents = new Set<string>();
    const key = (name: string) => name.normalize().toLowerCase();
    // A fallback can consume an earlier update inside the same applying promise.
    const update = this.latestUpdate;
    const updating =
      this.pending.size > 1 && update && update.revision > this.flushedEventRevision
        ? this.heldCreated.find((row) => row.path === update.path)
        : undefined;
    const occupy = (relative: string) => {
      const name = key(relative);
      occupied.add(name);
      for (let i = name.indexOf("/"); i >= 0; i = name.indexOf("/", i + 1)) parents.add(name.slice(0, i));
    };
    for (const entry of [...changes, ...this.heldCreated]) if (entry !== updating) occupy(entry.path);
    const accepts = (relative: string, held = false) => {
      const name = key(relative);
      if (
        (!held && this.snapshot.has(relative)) ||
        this.confirmedRemoved.has(relative) ||
        this.o.receipts.hasAnyObservationReceipt(relative) ||
        occupied.has(name) ||
        parents.has(name)
      )
        return false;
      for (let i = name.indexOf("/"); i >= 0; i = name.indexOf("/", i + 1))
        if (occupied.has(name.slice(0, i))) return false;
      return true;
    };
    // The held file is never part of the retry. Leave it in pending for
    // the existing rename decision and a fresh read by the next flush.
    if (updating) {
      const { path, info } = updating;
      if (
        !this.pending.has(path) ||
        this.nativeCreates.has(path) ||
        updating.modified ||
        info.hash === null ||
        this.snapshot.get(path) !== info ||
        !accepts(path, true)
      )
        return;
      occupy(path);
    }
    for (const path of this.pending)
      if (path !== updating?.path && (!this.nativeCreates.has(path) || !accepts(path))) return;

    return new Promise<boolean>((resolve) => {
      const cancel = () => finish(false);
      const finish = (reached: boolean) => {
        signal.removeEventListener("abort", cancel);
        this.renewalWindow = undefined;
        resolve(reached);
      };
      this.renewalWindow = { accepts, finish };
      signal.addEventListener("abort", cancel, { once: true });
    });
  }

  private schedule(): void {
    if (this.starting || this.closed || this.closing || this.timer || this.applyFailure) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
      this.renewalWindow?.finish(true);
    }, this.o.batchMs ?? 250);
  }

  protected override flush(immediate = false, polled?: ReadonlyMap<string, FileInfo>): void {
    if (this.applyFailure || (this.catchupPending && !polled)) return;
    if ((this.pending.size === 0 && this.heldCreated.length === 0) || this.closed) return;
    if (this.applying) {
      this.flushAfter = true;
      return;
    }
    try {
      this.checkRoot?.();
      this.latestUpdate = undefined;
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

  /** Fence new private work at shutdown, while retaining the already admitted
   * ordered callback. Synchronous legacy notifications keep their existing path. */
  stopPreparing(): void {
    this.preparingStopped = true;
    this.renewalWindow?.finish(false);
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
