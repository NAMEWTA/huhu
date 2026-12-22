import type { LedgerRecord } from "@huhu/contracts";
import { Dialog, dismissWorkbenchFeedback, showWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { CapabilityError, createRequestId, registerExitParticipant, useEngine, useQueryClient, type EngineClient, type ExitRequest } from "@huhu/workbench";
import { useRef, useSyncExternalStore } from "react";
import type { BatchPreview, RecordsPage } from "../shared/entries.js";

type Target = { vaultId: string; bookId: string; recordId: string; version: string; intentKey: string };
type Choice = "delete" | "undo" | "cancel";
type Notice = { target: Target; seconds: number; phase: "waiting" | "leaving" | "deleting" };
type Client = Pick<EngineClient, "vaultId" | "call" | "readOperation">;
const confirm = "ledger.records.confirmBatch";

async function remove(engine: Client, { vaultId, bookId, recordId, version, intentKey }: Target) {
  if (engine.vaultId !== vaultId) throw new Error("原资料库已切换");
  // An unrelated book edit can advance its revision. Never refresh the selected
  // record's revision. Both preview and confirmation check that exact version.
  const { book } = await engine.call<RecordsPage>("ledger.records.list", { bookId, pageSize: 1 });
  const input = { bookId, expectedRevision: book.revision, selection: [{ recordId, recordRevision: version }], action: { kind: "delete" } };
  const { previewId } = await engine.call<BatchPreview>("ledger.records.previewBatch", input);
  if (engine.vaultId !== vaultId) throw new Error("原资料库已切换");
  try {
    await engine.call(confirm, { ...input, previewId }, { write: true, intentKey, idempotencyKey: intentKey });
  } catch (error) {
    if (error instanceof CapabilityError && error.details?.["outcome"] !== "unknown") throw error;
    const receipt = await engine.readOperation<{ state: string }>({ capability: confirm, intentKey }).catch(() => undefined);
    if (receipt?.state !== "completed") throw new Error("删除结果尚未确认，请先核对原流水。");
  }
}

// A client belongs to one workbench connection. Neither the page nor the
// lifetime of a React effect owns the deadline, the toast or the exit guard.
const owners = new WeakMap<EngineClient, RecordDeletion>();

class RecordDeletion {
  private current: Notice | null = null;
  private listeners = new Set<() => void>();
  private deadline = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unregister?: () => void;
  private committing: Promise<boolean> | undefined;
  private decide: ((choice: Choice) => void) | undefined;

  constructor(
    private readonly engine: Client,
    private readonly refresh: () => void,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.current;
  target = () => this.current?.target;

  private publish(value: Notice | null) {
    this.current = value;
    for (const listener of this.listeners) listener();
  }

  async undoClone({ bookId, id, revision }: LedgerRecord) {
    try {
      await remove(this.engine, { vaultId: this.engine.vaultId, bookId, recordId: id, version: revision, intentKey: createRequestId() });
    } catch (error) {
      showWorkbenchFeedback(error instanceof Error ? error.message : "无法撤销复制，流水可能已变更。", "error");
    } finally {
      this.refresh();
    }
  }

  start(bookId: string, recordId: string, version: string) {
    if (this.current) return false;
    const target = { vaultId: this.engine.vaultId, bookId, recordId, version, intentKey: createRequestId() };
    this.unregister = registerExitParticipant(this.leave);
    this.resume(target, 5000);
    showWorkbenchFeedback("待删除 1 笔流水", "info", {
      id: target.intentKey,
      duration: Infinity,
      dismissible: false,
      closeButton: false,
      description: <DeleteNotice owner={this} target={target} />,
    });
    return true;
  }

  private resume(target: Target, remaining: number) {
    this.deadline = Date.now() + remaining;
    const tick = () => {
      const left = this.deadline - Date.now();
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
      if (Date.now() >= this.deadline) void this.commit(target);
      else this.finish(target);
    }
  }

  private finish(target: Target) {
    clearTimeout(this.timer);
    this.unregister?.();
    this.committing = undefined;
    this.publish(null);
    dismissWorkbenchFeedback(target.intentKey);
  }

  private commit(target: Target) {
    clearTimeout(this.timer);
    this.publish({ target, seconds: 0, phase: "deleting" });
    this.committing = remove(this.engine, target)
      .then(
        () => true,
        (error: unknown) => {
          const conflict = error instanceof CapabilityError && error.code === "VERSION_CONFLICT";
          showWorkbenchFeedback(conflict ? "流水或账本版本已变化，已拒绝删除并保留最新版本。" : error instanceof Error ? error.message : "无法删除流水，请核对原记录。", "error");
          return false;
        },
      )
      .finally(() => {
        this.finish(target);
        this.refresh();
      });
    return this.committing;
  }

  private leave = async (request: ExitRequest) => {
    const notice = this.current;
    if (!notice || request.reason === "navigation") return true;
    if (this.committing) return this.committing;
    if (notice.phase !== "waiting" || request.signal.aborted) return false;
    const remaining = this.deadline - Date.now();
    if (remaining <= 0) return this.commit(notice.target);
    clearTimeout(this.timer);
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
      this.decide = undefined;
      if (request.signal.aborted || choice === "cancel") this.resume(notice.target, remaining);
    }
    if (request.signal.aborted || choice === "cancel") return false;
    if (choice === "delete") return this.commit(notice.target);
    this.finish(notice.target);
    return true;
  };
}

function DeleteNotice({ owner, target }: { owner: RecordDeletion; target: Target }) {
  const notice = useSyncExternalStore(owner.subscribe, owner.snapshot);
  const cancel = useRef<HTMLButtonElement>(null);
  if (notice?.target !== target) return null;
  if (notice.phase === "deleting") return <>正在删除流水…</>;
  const stay = () => owner.choose(target, "cancel");
  return (
    <>
      <span>{notice.seconds} 秒后删除</span>{" "}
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
    owner = new RecordDeletion(engine, () => {
      void queries.invalidateQueries({ predicate: ({ queryKey: [vault, name] }) => vault === engine.vaultId && typeof name === "string" && name.startsWith("ledger.") });
    });
    owners.set(engine, owner);
  }
  const pending = useSyncExternalStore(owner.subscribe, owner.target);
  return { owner, pending };
}
