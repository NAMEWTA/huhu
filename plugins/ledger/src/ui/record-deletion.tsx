import type { CapabilityResult, LedgerRecord } from "@huhu/contracts";
import { Dialog, dismissWorkbenchFeedback, showWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { CapabilityError, createRequestId, registerExitParticipant, useEngine, useQueryClient, type EngineClient, type ExitRequest } from "@huhu/workbench";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { BatchPreview, RecordsPage } from "../shared/entries.js";
import { canDelete, confirmDeletion, watchDeletionConnection } from "./deletion-connection.js";

type Target = { vaultId: string; bookId: string; recordId: string; version: string; intentKey: string };
type Choice = "delete" | "undo" | "cancel";
type Notice = { target: Target; seconds: number; phase: "waiting" | "leaving" | "deleting" | "review" | "checking" };
type Receipt = { state: string; result?: CapabilityResult<unknown> };

// Only a live notice may hold a client. Receipts outlive a connection and
// retain just the original operation coordinates, never a transport or token.
const unresolved = new Map<string, Target>();
const owners = new WeakMap<EngineClient, RecordDeletion>();
const notices = new Map<string, RecordDeletion>();
let nextNotice = 0;
let connection: symbol | undefined;

export function activeDeletionNotice(id: string) {
  return notices.get(id)?.snapshot();
}

class RecordDeletion {
  private readonly identity = Symbol();
  private current: Notice | null = null;
  private readonly listeners = new Set<() => void>();
  private deadline = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private noticeId = "";
  private release?: () => void;
  private committing: Promise<boolean> | undefined;
  private settle: ((ok: boolean) => void) | undefined;
  private decide: ((choice: Choice) => void) | undefined;

  constructor(
    private readonly engine: EngineClient,
    private readonly queries: ReturnType<typeof useQueryClient>,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.current;
  target = () => this.current?.target;
  reviewPhase = () => (this.current?.phase === "review" || this.current?.phase === "checking" ? this.current.phase : undefined);

  private publish(value: Notice | null) {
    this.current = value;
    for (const listener of this.listeners) listener();
  }

  connect() {
    if (connection !== this.identity) {
      connection = this.identity;
      for (const owner of notices.values()) owner.withdraw();
    }
    if (this.current || !unresolved.has(this.engine.vaultId)) return;
    this.restoreReview();
    if (this.current) return;
    // A new provider may mount Records before its capability list has loaded.
    const stop = this.queries.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success" || event.query.queryKey[0] !== this.engine.vaultId) return;
      this.restoreReview();
      if (this.current || connection !== this.identity) stop();
    });
    return stop;
  }

  private restoreReview() {
    const target = unresolved.get(this.engine.vaultId);
    if (target && !this.current && this.attach(target)) this.publish({ target, phase: "review", seconds: 0 });
  }

  private attach(target: Target) {
    if (this.current || connection !== this.identity || target.vaultId !== this.engine.vaultId || !canDelete(this.engine, this.queries)) return false;
    const id = "ledger-delete-" + ++nextNotice;
    let stop: () => void;
    try {
      stop = watchDeletionConnection(this.engine, this.queries, () => {
        if (this.noticeId === id) this.withdraw();
      });
    } catch {
      showWorkbenchFeedback("无法确认账本连接，请连接后重试。", "error");
      return false;
    }
    const unregister = registerExitParticipant(this.leave);
    this.release = () => {
      unregister();
      stop();
    };
    this.noticeId = id;
    notices.set(id, this);
    showWorkbenchFeedback("流水删除", "info", {
      id,
      duration: Infinity,
      dismissible: false,
      closeButton: false,
      description: <DeleteNotice noticeId={id} />,
    });
    return true;
  }

  undoClone({ bookId, id, revision }: LedgerRecord) {
    if (!this.start(bookId, id, revision, true)) showWorkbenchFeedback("暂时无法撤销复制，请先核对连接与待删流水。", "error");
  }

  start(bookId: string, recordId: string, version: string, immediate = false) {
    if (this.current || connection !== this.identity) return false;
    const vaultId = this.engine.vaultId;
    if (unresolved.has(vaultId)) {
      this.restoreReview();
      return false;
    }
    if (!canDelete(this.engine, this.queries)) {
      showWorkbenchFeedback("账本连接或删除权限不可用，请刷新后再试。", "error");
      return false;
    }
    const target = { vaultId, bookId, recordId, version, intentKey: createRequestId() };
    if (!this.attach(target)) return false;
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
    this.release?.();
    delete this.release;
    this.publish(null);
    dismissWorkbenchFeedback(id);
  }

  recheck = () => {
    if (this.current?.phase === "review") void this.commit(this.current.target, true);
  };

  private commit(target: Target, review = false) {
    clearTimeout(this.timer);
    const notice: Notice = { target, seconds: 0, phase: review ? "checking" : "deleting" };
    const wait = new Promise<boolean>((resolve) => {
      this.settle = resolve;
    });
    this.committing = wait;
    this.publish(notice);
    void this.run(notice);
    return wait;
  }

  // Each awaited step must still belong to the same notice. A replacement
  // client can check an outstanding intent, but must never replay its write.
  private live(notice: Notice) {
    if (this.current !== notice) return false;
    if (this.engine.vaultId !== notice.target.vaultId || !canDelete(this.engine, this.queries)) {
      this.withdraw();
      showWorkbenchFeedback("原资料库已切换或账本连接不可用。", "error");
      return false;
    }
    return true;
  }

  private async run(notice: Notice) {
    const { target } = notice;
    const { vaultId, bookId, recordId, version, intentKey } = target;
    let failure: string | undefined;
    try {
      if (!this.live(notice)) return;
      if (notice.phase === "deleting") {
        const { book } = await this.engine.call<RecordsPage>("ledger.records.list", { bookId, pageSize: 1 });
        if (!this.live(notice)) return;
        const input = { bookId, expectedRevision: book.revision, selection: [{ recordId, recordRevision: version }], action: { kind: "delete" } };
        const { previewId } = await this.engine.call<BatchPreview>("ledger.records.previewBatch", input);
        if (!this.live(notice)) return;
        unresolved.set(vaultId, target);
        try {
          await this.engine.call(confirmDeletion, { ...input, previewId }, { write: true, intentKey, idempotencyKey: intentKey });
        } catch (error) {
          if (error instanceof CapabilityError && error.details?.["outcome"] !== "unknown") throw error;
          if (!this.live(notice)) return;
          return this.verify(notice);
        }
      } else return this.verify(notice);
    } catch (error) {
      failure = error instanceof CapabilityError && error.code === "VERSION_CONFLICT" ? "流水或账本版本已变化，已拒绝删除并保留最新版本。" : error instanceof Error ? error.message : "无法删除流水，请核对原记录。";
    }
    this.finish(notice, failure);
  }

  private async verify(notice: Notice) {
    const receipt = await this.engine.readOperation<Receipt>({ capability: confirmDeletion, intentKey: notice.target.intentKey }).catch(() => undefined);
    if (!this.live(notice)) return;
    if (receipt?.state === "completed") {
      this.finish(notice);
      showWorkbenchFeedback("已核实，流水已删除。", "success");
      return;
    }
    if (receipt?.state === "failed") return this.finish(notice, receipt.result?.ok === false ? receipt.result.error.message : "删除失败，请核对原流水。");
    this.endWait(false);
    this.publish({ ...notice, phase: "review" });
  }

  private finish(notice: Notice, failure?: string) {
    if (this.current !== notice) return;
    const { vaultId } = notice.target;
    unresolved.delete(vaultId);
    this.withdraw(failure === undefined);
    if (failure !== undefined) showWorkbenchFeedback(failure, "error");
    void this.queries.invalidateQueries({ predicate: ({ queryKey: [vault, name] }) => vault === vaultId && typeof name === "string" && name.startsWith("ledger.") });
  }

  private leave = async (request: ExitRequest) => {
    const notice = this.current;
    if (!notice || request.reason === "navigation") return true;
    if (this.committing) return this.committing;
    if (request.signal.aborted) return false;
    if (notice.phase === "review") return this.commit(notice.target, true);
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
  if (notice.phase === "checking") return <>正在复核删除结果…</>;
  if (notice.phase === "review")
    return (
      <>
        <span>删除结果尚未确认。</span>{" "}
        <Button controlSize="compact" onClick={owner.recheck}>
          复核删除结果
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

export function useRecordDeletion() {
  const engine = useEngine();
  const queries = useQueryClient();
  let owner = owners.get(engine);
  if (!owner) {
    owner = new RecordDeletion(engine, queries);
    owners.set(engine, owner);
  }
  const current = owner;
  useLayoutEffect(() => current.connect(), [current]);
  const pending = useSyncExternalStore(owner.subscribe, owner.target);
  const reviewPhase = useSyncExternalStore(owner.subscribe, owner.reviewPhase);
  return { owner, pending, reviewPhase };
}
