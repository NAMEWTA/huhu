import { EVENT_PAYLOADS, type CapabilityResult, type LedgerRecord } from "@huhu/contracts";
import { Dialog, dismissWorkbenchFeedback, showWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import {
  browserSessionLifetime,
  CapabilityError,
  createRequestId,
  useEngineEvents,
  type EngineEndpoint,
  registerExitParticipant,
  useEngine,
  useQueryClient,
  type EngineClient,
  type ExitRequest,
} from "@huhu/workbench";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { BatchPreview, RecordsPage } from "../shared/entries.js";
import {
  accessFailure,
  confirmDeletion,
  deletionAccess,
  deletionAuthorityKeys,
  deletionScope,
  isAuthorityQuery,
  verifyDeletionAccess,
  watchDeletionConnection,
} from "./deletion-connection.js";

type Target = { vaultId: string; bookId: string; recordId: string; version: string; intentKey: string };
type Choice = "delete" | "undo" | "cancel";
type Notice = {
  target: Target;
  seconds: number;
  reason?: string | undefined;
  waitingForAccess?: boolean;
  phase: "waiting" | "leaving" | "deleting" | "review" | "checking";
};
type Receipt = { capability?: string; state: string; result?: CapabilityResult<unknown> };

// A receipt can outlive the client. Keep only operation coordinates by
// stable subject, never the transport, token or short-lived session ID.
const unresolved = new Map<string, Target>();
const owners = new WeakMap<EngineClient, RecordDeletion>();
const notices = new Map<string, RecordDeletion>();
let nextNotice = 0;
type Binding = { owner: RecordDeletion; engine: EngineClient; generation: number; scope: string; dispose: () => void };
let binding: Binding | undefined;
let activeScope: string | undefined;
let unregister: (() => void) | undefined;

// One participant follows the current subject across provider gaps. It never
// captures a client and cannot short-circuit an authorized receipt check.
function syncExit() {
  if (binding?.owner.target() || (activeScope && unresolved.has(activeScope))) {
    unregister ??= registerExitParticipant((request) => {
      if (request.reason === "navigation") return true;
      if (binding) return binding.owner.leave(request);
      return !activeScope || !unresolved.has(activeScope);
    });
  } else {
    unregister?.();
    unregister = undefined;
  }
}

export function notifyLedgerConnection(endpoint: EngineEndpoint | null, status: "connected" | "reconnecting") {
  if (binding?.engine.endpoint === endpoint) binding.owner.connectionChanged(status === "connected");
}

export function activeDeletionNotice(id: string) {
  return notices.get(id)?.snapshot();
}

const delays = [1000, 2000, 4000];
type Attempt = { controller: AbortController; done: Promise<boolean>; settle(ok: boolean): void };

class RecordDeletion {
  private readonly scope: string;
  private watch: ReturnType<typeof watchDeletionConnection> | undefined;
  private write: AbortController | undefined;
  private connected = true;
  private offline = false;
  private disabled = false;
  private denied: { reason: string; reads: WeakMap<object, "fetching" | "success"> } | undefined;
  private retryDue = false;
  private attempt: Attempt | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private retryIndex = 0;
  private lastReviewed: Target | undefined;
  private current: Notice | null = null;
  private readonly listeners = new Set<() => void>();
  private deadline = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private noticeId = "";
  private committing: Promise<boolean> | undefined;
  private settle: ((ok: boolean) => void) | undefined;
  private decide: ((choice: Choice) => void) | undefined;

  constructor(
    private readonly engine: EngineClient,
    private readonly queries: ReturnType<typeof useQueryClient>,
  ) {
    this.scope = deletionScope(engine);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.current;
  target = () => this.current?.target;
  pending = () => this.target() ?? unresolved.get(this.scope);
  review = () => (this.current?.phase === "review" || this.current?.phase === "checking" ? this.current : undefined);

  blocksDelete(bookId: string, recordId: string) {
    const target = this.target();
    return !this.active() || unresolved.has(this.scope) || (target?.bookId === bookId && target.recordId === recordId);
  }

  private publish(value: Notice | null) {
    this.current = value;
    syncExit();
    for (const listener of this.listeners) listener();
  }

  private active(token = binding) {
    return (
      token &&
      binding === token &&
      token.owner === this &&
      token.engine === this.engine &&
      token.generation === this.engine.connectionGeneration &&
      token.scope === deletionScope(this.engine)
    );
  }

  bind() {
    const previous = binding;
    const engine = this.engine;
    const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
    const token: Binding = { owner: this, engine, generation: engine.connectionGeneration, scope: this.scope, dispose };
    activeScope = this.scope;
    binding = token;
    previous?.dispose();
    syncExit();

    this.connected = true;
    this.offline = engine.endpoint.host.kind === "browser" && !navigator.onLine;
    const online = () => {
      if (!this.offline) return;
      this.offline = false;
      this.denied = undefined;
      this.accessChanged();
    };
    const offline = () => {
      this.offline = true;
      this.accessChanged();
    };
    const cache = this.queries.getQueryCache();
    const unsubscribe = cache.subscribe((event) => {
      if (
        binding !== token ||
        (event.type !== "updated" && event.type !== "removed") ||
        !isAuthorityQuery(event.query.queryKey, engine)
      )
        return;
      const reads = this.denied?.reads;
      // Only count successful reads started after the denial. Cached success,
      // manual writes and late responses from earlier reads are not evidence.
      if (reads && event.type === "updated") {
        const { query, action } = event;
        if (action.type === "fetch") reads.set(query, "fetching");
        else if (action.type === "success" && !action.manual && reads.get(query) === "fetching")
          reads.set(query, "success");
        else if (action.type === "error" || action.type === "success") reads.delete(query);
      }
      this.accessChanged();
    });
    let disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      lifetime?.removeEventListener("abort", dispose);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      if (binding === token) binding = undefined;
      token.owner.withdraw();
    }
    if (lifetime?.aborted) {
      dispose();
      return dispose;
    }
    lifetime?.addEventListener("abort", dispose);
    if (lifetime) {
      window.addEventListener("offline", offline);
      window.addEventListener("online", online);
    }
    const target = unresolved.get(this.scope);
    if (target) this.publish({ target, phase: "review", seconds: 0 });
    this.accessChanged();
    return dispose;
  }

  connectionChanged(connected: boolean) {
    if (!this.active() || this.connected === connected) return;
    this.connected = connected;
    if (connected) {
      this.disabled = false;
      this.denied = undefined;
    }
    this.accessChanged();
  }

  pluginChanged(active: boolean) {
    if (!this.active()) return;
    if (active && this.disabled) this.denied = undefined;
    this.disabled = !active;
    this.accessChanged();
  }

  private access(): ReturnType<typeof deletionAccess> {
    if (!this.connected || this.offline) return { denied: "账本连接已断开" };
    if (this.disabled) return { denied: "账本插件已停用" };
    return deletionAccess(this.engine, this.queries);
  }

  private accessChanged() {
    const { denied, pending } = this.access();
    const notice = this.current;
    if (!notice) return;
    if (!this.review()) {
      if (denied) this.interrupt(denied);
      return;
    }
    if (denied) {
      this.cancelCheck();
      this.lastReviewed = undefined;
      this.publish({ target: notice.target, phase: "review", seconds: 0, reason: denied });
      return;
    }
    // Web resync can briefly evict vault.info without changing permissions.
    // Keep the existing backoff and resume only a retry that came due.
    if (pending) {
      if (!this.attempt && !this.denied && notice.reason !== pending)
        this.publish({ ...notice, reason: pending, waitingForAccess: true });
      return;
    }
    if (this.denied) {
      const { reads } = this.denied;
      const cache = this.queries.getQueryCache();
      const refreshed = Object.values(deletionAuthorityKeys(this.engine)).every((queryKey) => {
        const query = cache.find({ queryKey, exact: true });
        return query && reads.get(query) === "success";
      });
      if (!refreshed) return;
      this.denied = undefined;
      this.lastReviewed = undefined;
    }
    if (this.lastReviewed !== notice.target) void this.check(notice.target, "recover");
    else if (this.retryDue) void this.check(notice.target, "retry");
    else if (notice.waitingForAccess) this.publish({ target: notice.target, phase: "review", seconds: 0 });
  }

  private interrupt(reason: string) {
    const target = this.current?.target;
    if (!target) return;
    if (unresolved.get(this.scope) === target) {
      this.write?.abort();
      this.write = undefined;
      this.endWait(false);
      this.publish({ target, phase: "review", seconds: 0, reason });
      return;
    }
    this.withdraw();
    showWorkbenchFeedback(reason + "，已取消删除。", "error");
  }

  // A Web session replaces the whole tree, including the Toaster. Its
  // subscription is installed in a passive effect, after the exit guard.
  showReview() {
    if (this.active() && this.review() && !this.noticeId) this.show();
  }

  private show() {
    const id = "ledger-delete-" + ++nextNotice;
    this.noticeId = id;
    notices.set(id, this);
    showWorkbenchFeedback("流水删除", "info", {
      id,
      duration: Infinity,
      dismissible: false,
      closeButton: false,
      description: <DeleteNotice noticeId={id} />,
    });
  }

  undoClone({ bookId, id, revision }: LedgerRecord) {
    if (!this.start(bookId, id, revision, true))
      showWorkbenchFeedback("暂时无法撤销复制，请先核对连接与待删流水。", "error");
  }

  start(bookId: string, recordId: string, version: string, immediate = false) {
    if (!this.active() || this.pending()) return false;
    const vaultId = this.engine.vaultId;
    const { denied, pending } = this.access();
    if (denied || pending) {
      showWorkbenchFeedback("账本连接或删除权限不可用，请刷新后再试。", "error");
      return false;
    }
    const target = { vaultId, bookId, recordId, version, intentKey: createRequestId() };
    try {
      this.watch = watchDeletionConnection(this.engine, this.queries, (reason) => {
        if (this.current?.target === target && this.watch) this.interrupt(reason);
      });
    } catch {
      showWorkbenchFeedback("无法确认账本连接，请连接后重试。", "error");
      return false;
    }
    this.show();
    if (immediate) void this.commit(target);
    else this.resume(target, 5000);
    return true;
  }

  private resume(target: Target, remaining: number) {
    this.deadline = performance.now() + remaining;
    const tick = () => {
      const left = this.deadline - performance.now();
      if (left <= 0) {
        void this.commit(target);
        return;
      }
      const seconds = Math.ceil(left / 1000);
      this.publish({ target, seconds, phase: "waiting" });
      this.timer = setTimeout(tick, left - (seconds - 1) * 1000);
    };
    tick();
  }

  choose(target: Target, choice: Choice) {
    if (this.current?.target !== target) return;
    if (this.current.phase === "leaving") this.decide?.(choice);
    if (this.current.phase === "waiting" && choice === "undo") {
      if (performance.now() >= this.deadline) void this.commit(target);
      else this.withdraw();
    }
  }

  private endWait(ok: boolean) {
    this.settle?.(ok);
    this.settle = undefined;
    this.committing = undefined;
  }

  private withdraw(ok = false) {
    clearTimeout(this.timer);
    this.decide?.("cancel");
    this.decide = undefined;
    this.endWait(ok);
    const id = this.noticeId;
    this.noticeId = "";
    notices.delete(id);
    this.watch?.close();
    this.watch = undefined;
    this.write?.abort();
    this.write = undefined;
    this.cancelCheck();
    this.publish(null);
    if (id) dismissWorkbenchFeedback(id);
  }

  private commit(target: Target) {
    clearTimeout(this.timer);
    const notice: Notice = { target, seconds: 0, phase: "deleting" };
    const wait = new Promise<boolean>((resolve) => {
      this.settle = resolve;
    });
    this.committing = wait;
    this.publish(notice);
    this.write = new AbortController();
    void this.run(notice, this.write.signal);
    return wait;
  }

  private live(notice: Notice) {
    if (this.current !== notice) return false;
    if (!this.active() || !this.watch?.valid()) {
      this.interrupt("原资料库已切换或账本连接不可用");
      return false;
    }
    return true;
  }

  private async run(notice: Notice, signal: AbortSignal) {
    const { target } = notice;
    const { bookId, recordId, version, intentKey } = target;
    try {
      while (this.current === notice && this.watch?.pending) await this.watch.pending;
      if (!this.live(notice)) return;
      const { book } = await this.engine.call<RecordsPage>("ledger.records.list", { bookId, pageSize: 1 }, { signal });
      while (this.current === notice && this.watch?.pending) await this.watch.pending;
      if (!this.live(notice)) return;
      const input = {
        bookId,
        expectedRevision: book.revision,
        selection: [{ recordId, recordRevision: version }],
        action: { kind: "delete" },
      };
      const { previewId } = await this.engine.call<BatchPreview>("ledger.records.previewBatch", input, { signal });
      while (this.current === notice && this.watch?.pending) await this.watch.pending;
      if (!this.live(notice)) return;

      // No path after this point can prepare or resubmit the write.
      this.watch?.close();
      this.watch = undefined;
      unresolved.set(this.scope, target);
      await this.engine.call(
        confirmDeletion,
        { ...input, previewId },
        { write: true, intentKey, idempotencyKey: intentKey, signal },
      );
      this.finish(notice);
    } catch (error) {
      if (this.current !== notice || signal.aborted || !this.active()) return;
      if (
        unresolved.get(this.scope) === target &&
        (!(error instanceof CapabilityError) || error.details?.["outcome"] === "unknown")
      ) {
        this.write = undefined;
        this.endWait(false);
        this.publish({ target, phase: "review", seconds: 0 });
        this.accessChanged();
        return;
      }
      this.finish(
        notice,
        error instanceof CapabilityError && error.code === "VERSION_CONFLICT"
          ? "流水或账本版本已变化，已拒绝删除并保留最新版本。"
          : error instanceof Error
            ? error.message
            : "无法删除流水，请核对原记录。",
      );
    }
  }

  private cancelCheck() {
    clearTimeout(this.retry);
    this.retryDue = false;
    const attempt = this.attempt;
    this.attempt = undefined;
    attempt?.controller.abort();
    attempt?.settle(false);
  }

  recheck = (notice: Notice | undefined = this.review()) => {
    if (notice && this.current === notice && notice.phase === "review") void this.check(notice.target, "manual");
  };

  private check(target: Target, source: "recover" | "manual" | "retry" | "exit"): Promise<boolean> {
    const token = binding;
    if (!token || !this.active(token) || unresolved.get(this.scope) !== target || this.review()?.target !== target)
      return Promise.resolve(false);
    if (this.attempt) return this.attempt.done;
    const access = this.access();
    const denied = access.denied ?? this.denied?.reason;
    if (denied || (source !== "manual" && access.pending)) {
      if (source === "retry" && !denied) this.retryDue = true;
      this.publish({
        target,
        phase: "review",
        seconds: 0,
        reason: denied ?? access.pending,
        waitingForAccess: !denied,
      });
      return Promise.resolve(false);
    }
    if (source === "recover" || source === "manual") {
      clearTimeout(this.retry);
      this.retryIndex = 0;
    }
    this.retryDue = false;
    this.lastReviewed = target;
    const controller = new AbortController();
    const { signal } = controller;
    let resolve!: (ok: boolean) => void;
    const done = new Promise<boolean>((settle) => {
      resolve = settle;
    });
    const timeout = setTimeout(() => {
      controller.abort();
      complete(undefined, "核对超时");
    }, 5000);
    // Attempt identity also fences out clients that ignore cancellation.
    const attempt: Attempt = {
      controller,
      done,
      settle(ok) {
        clearTimeout(timeout);
        resolve(ok);
      },
    };
    this.attempt = attempt;
    const notice: Notice = { target, phase: "checking", seconds: 0 };
    this.publish(notice);
    const current = () =>
      this.attempt === attempt &&
      this.active(token) &&
      this.current === notice &&
      unresolved.get(token.scope) === target;
    const complete = (receipt?: Receipt, reason?: string) => {
      if (this.attempt !== attempt) return;
      if (!current()) {
        this.cancelCheck();
        return;
      }
      this.attempt = undefined;
      if (receipt?.state === "completed") {
        attempt.settle(true);
        this.finish(notice);
        showWorkbenchFeedback("已核实，流水已删除。", "success");
        return;
      }
      attempt.settle(false);
      if (receipt?.state === "failed") {
        this.finish(notice, receipt.result?.ok === false ? receipt.result.error.message : "删除失败，请核对原流水。");
        return;
      }
      this.publish({ target, phase: "review", seconds: 0, reason });
      const delay = delays[this.retryIndex];
      if (source !== "exit" && !this.denied && delay !== undefined) {
        this.retryIndex++;
        this.retry = setTimeout(() => {
          if (this.active(token)) void this.check(target, "retry");
        }, delay);
      }
    };
    const run = async () => {
      try {
        await verifyDeletionAccess(token.engine, signal);
        if (signal.aborted || !current()) return;
        const reply = await token.engine.readOperation<Receipt>(
          { capability: confirmDeletion, intentKey: target.intentKey },
          signal,
        );
        if (signal.aborted || !current()) return;
        complete(reply?.capability === confirmDeletion ? reply : undefined);
      } catch (error) {
        if (signal.aborted || !current()) return;
        // Stop any remaining permission reads when one of the three fails.
        controller.abort();
        const reason = accessFailure(error);
        if (reason) this.denied = { reason, reads: new WeakMap() };
        complete(undefined, reason ?? "暂时无法核对");
      }
    };
    void run();
    return done;
  }

  private finish(notice: Notice, failure?: string) {
    if (!this.active() || this.current !== notice) return;
    if ((notice.phase === "checking" || !this.watch) && unresolved.get(this.scope) !== notice.target) return;
    this.write = undefined;
    const { vaultId } = notice.target;
    unresolved.delete(this.scope);
    this.lastReviewed = undefined;
    this.withdraw(failure === undefined);
    if (failure !== undefined) showWorkbenchFeedback(failure, "error");
    void this.queries.invalidateQueries({
      predicate: ({ queryKey: [vault, name] }) =>
        vault === vaultId && typeof name === "string" && name.startsWith("ledger."),
    });
  }

  leave = async (request: ExitRequest) => {
    const notice = this.current;
    if (!notice || !this.active()) return !unresolved.has(this.scope);
    if (this.review()) return this.check(notice.target, "exit");
    if (this.committing) return this.committing;
    if (request.signal.aborted) return false;
    if (notice.phase !== "waiting") return false;
    const remaining = this.deadline - performance.now();
    if (remaining <= 0) return this.commit(notice.target);
    clearTimeout(this.timer);
    const id = this.noticeId;
    const decision = new Promise<Choice>((resolve) => {
      this.decide = resolve;
    });
    const cancel = () => this.decide?.("cancel");
    request.signal.addEventListener("abort", cancel, { once: true });
    this.publish({ ...notice, phase: "leaving" });
    let choice: Choice = "cancel";
    try {
      choice = await request.waitForUser(decision);
    } finally {
      request.signal.removeEventListener("abort", cancel);
      if (id === this.noticeId) {
        this.decide = undefined;
        if (request.signal.aborted || choice === "cancel") this.resume(notice.target, remaining);
      }
    }
    if (this.noticeId !== id || request.signal.aborted || choice === "cancel") return false;
    if (choice === "delete") return this.commit(notice.target);
    this.withdraw();
    return true;
  };
}

const inactive = () => () => {};
function DeleteNotice({ noticeId }: { noticeId: string }) {
  const owner = notices.get(noticeId);
  const notice = useSyncExternalStore(owner?.subscribe ?? inactive, () => activeDeletionNotice(noticeId));
  const cancel = useRef<HTMLButtonElement>(null);
  if (!owner || !notice) return null;
  const { target } = notice;
  if (notice.phase === "deleting") return <>正在删除流水…</>;
  if (notice.phase === "review" || notice.phase === "checking")
    return (
      <>
        <span>删除结果尚未确认。{notice.reason}</span>{" "}
        <Button controlSize="compact" disabled={notice.phase === "checking"} onClick={() => owner.recheck(notice)}>
          {notice.phase === "checking" ? "正在核对…" : "重新核对删除结果"}
        </Button>
      </>
    );
  const stay = () => owner.choose(target, "cancel");
  return (
    <>
      <span>待删除 1 笔流水</span> <span>{notice.seconds} 秒后删除</span>{" "}
      <Button controlSize="compact" onClick={() => owner.choose(target, "undo")}>
        撤销
      </Button>
      <Dialog
        open={notice.phase === "leaving"}
        layout="confirmation"
        title="离开前处理待删除的流水"
        onClose={stay}
        initialFocusRef={cancel}
        actions={
          <>
            <Button ref={cancel} onClick={stay}>
              取消离开
            </Button>
            <Button onClick={() => owner.choose(target, "undo")}>撤销删除并离开</Button>
            <Button variant="danger" onClick={() => owner.choose(target, "delete")}>
              立即删除并离开
            </Button>
          </>
        }
      >
        <p>有 1 笔流水等待删除，倒计时已暂停。取消离开后将继续倒计时。</p>
      </Dialog>
    </>
  );
}

function useDeletionOwner() {
  const engine = useEngine();
  const queries = useQueryClient();
  let owner = owners.get(engine);
  if (!owner) {
    owner = new RecordDeletion(engine, queries);
    owners.set(engine, owner);
  }
  return owner;
}

export function LedgerDeletionConnection() {
  const owner = useDeletionOwner();
  useLayoutEffect(() => owner.bind(), [owner]);
  useEffect(() => owner.showReview(), [owner]);
  useEngineEvents((event) => {
    if (event.type === "engine.closing") owner.connectionChanged(false);
    if (event.type === "plugin.stateChanged") {
      const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
      if (change.success && change.data.id === "ledger") owner.pluginChanged(change.data.state === "active");
    }
  });
  return null;
}

export function useRecordDeletion() {
  const owner = useDeletionOwner();
  const pending = useSyncExternalStore(owner.subscribe, owner.pending);
  const review = useSyncExternalStore(owner.subscribe, owner.review);
  return { owner, pending, review, reviewPhase: review?.phase };
}
