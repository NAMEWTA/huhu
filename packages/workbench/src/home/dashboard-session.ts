import {
  DashboardViewSchema,
  DashboardRecoveryResultSchema,
  type DashboardBoard,
  type DashboardUpdate,
} from "@huhu/contracts";
import type { QueryClient } from "@tanstack/react-query";
import { CapabilityError, verifySession, type EngineClient, type EventCursor } from "../engine-client/client.js";
import { queryKey } from "../engine-client/query.js";

export const capability = "home.dashboard.get";
export const updateCapability = "home.dashboard.update";
export const recoveryCapability = "home.dashboard.recovery.commit";
export const editable = (board: DashboardBoard) => ({ instances: board.instances, layout: board.layout });
export const matchLayout = (a: DashboardBoard, b: DashboardBoard) =>
  JSON.stringify(editable(a)) === JSON.stringify(editable(b));

interface Draft {
  base: DashboardBoard;
  board: DashboardBoard;
  requestId: string;
}

export type WriteCheck = {
  idempotencyKey: string;
  operationId?: string;
} & (
  | { capability: typeof updateCapability; input: DashboardUpdate; intentKey?: string }
  | { capability: typeof recoveryCapability }
);

type Edit = {
  draft?: Draft;
  write?: WriteCheck;
  phase?: "saving" | "verify" | "retry" | "conflict";
};
type Snapshot = Edit & { generation: number; checking: boolean };

export type ModeProvider = () => "ordinary" | "durable" | undefined;

// Both a new save and a retry must have a current grant. A retry also keeps
// the original transport, including the intent key, across rediscovery.
export function saveMode(provider: ModeProvider | undefined, write?: WriteCheck) {
  const mode = provider ? provider() : "ordinary";
  if (write && (write.capability !== updateCapability || !!write.intentKey !== (mode === "durable"))) return;
  return mode;
}

export function dashboardAccess(edit: Snapshot, busy: boolean, writable: boolean, mode?: ModeProvider) {
  const { phase, draft, write, checking } = edit;
  const dirty = !!draft && !matchLayout(draft.base, draft.board);
  const retry = phase === "retry" && !busy;
  const locked = busy || checking || !!write;
  const editLocked = locked || (!!draft && !writable);
  const unauthorized = !!draft && (!locked || retry) && (!writable || !saveMode(mode, write));
  const canSave = dirty && (!locked || retry) && !unauthorized && phase !== "conflict";
  return { dirty, retry, locked, editLocked, unauthorized, canSave };
}

export function retainDraft(draft: Draft | undefined, conflict: boolean): Edit {
  return draft ? { draft, ...(conflict && { phase: "conflict" as const }) } : {};
}

export function uncertain(error: unknown) {
  return (
    !(error instanceof CapabilityError) ||
    error.details?.["outcome"] === "unknown" ||
    (error.code === "INTERNAL" && error.details?.["outcome"] !== "rejected")
  );
}
export function withOperation(write: WriteCheck, error: unknown): WriteCheck {
  const id = error instanceof CapabilityError && error.details?.["operationId"];
  return typeof id === "string" && id ? { ...write, operationId: id } : write;
}

type Receipt = { capability: string; operationId: string; state: string; result?: { ok: boolean; data?: unknown } };
export async function readReceipt(engine: EngineClient, write: WriteCheck, remember: (id: string) => void) {
  const lookup =
    write.capability === updateCapability && write.intentKey
      ? { capability: write.capability, intentKey: write.intentKey }
      : write.operationId
        ? { operationId: write.operationId }
        : undefined;
  if (!lookup) return;
  let receipt: Receipt;
  try {
    receipt = await engine.readOperation<Receipt>(lookup);
  } catch (error) {
    if (error instanceof CapabilityError && error.code === "NOT_FOUND" && !write.operationId) return;
    throw error;
  }
  if (
    receipt?.capability !== write.capability ||
    typeof receipt.operationId !== "string" ||
    !receipt.operationId ||
    (write.operationId && write.operationId !== receipt.operationId)
  )
    throw new Error("操作标识不匹配");
  remember(receipt.operationId);
  if (receipt.state === "failed" && receipt.result?.ok === false) return null;
  if (receipt.state !== "completed" || receipt.result?.ok !== true) throw new Error("操作尚未确认");
  const result = receipt.result.data;
  const view =
    write.capability === updateCapability
      ? DashboardViewSchema.parse(result)
      : DashboardRecoveryResultSchema.parse(result).view;
  if (view.vaultId !== engine.vaultId || view.source !== "stored") throw new Error("回执与当前布局不匹配");
  return view;
}

// A client owns only the editable board and its write identity. The hidden copy
// never includes widget data, recovery files, UI callbacks or errors.
class DashboardSession {
  private state: Snapshot = { generation: 0, checking: false };
  private sealed?: { edit: Edit; gap: EventCursor } | undefined;
  private proof: AbortController | undefined;
  private listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnapshot = () => this.state;
  private publish(value: Snapshot) {
    this.state = value;
    for (const fn of this.listeners) fn();
  }
  pending() {
    const { draft, write, checking } = this.state;
    return checking || !!write || !!(draft && !matchLayout(draft.board, draft.base));
  }
  set(generation: number, edit: Edit) {
    if (this.state.generation !== generation || this.state.checking) return false;
    // Returning to an idle Home still resets the visit, but there is no
    // change for subscribers. An open, unmodified draft must still close.
    const { draft, write, phase } = this.state;
    if (!draft && !write && !phase && !edit.draft && !edit.write && !edit.phase) return true;
    this.publish({ ...edit, generation, checking: false });
    return true;
  }
  boundary(gap?: EventCursor) {
    this.proof?.abort();
    this.proof = undefined;
    const { generation, checking, ...edit } = this.state;
    if (gap && this.pending() && (!this.sealed || this.sealed.gap.epoch === gap.epoch)) {
      const previous = checking ? this.sealed!.edit : edit;
      this.sealed = { gap, edit: previous.write ? { ...previous, phase: "verify" } : previous };
    } else this.sealed = undefined;
    this.publish({ generation: generation + 1, checking: !!this.sealed });
  }
  async resume(engine: EngineClient, qc: QueryClient) {
    const sealed = this.sealed;
    if (!sealed || this.proof) return;
    const { generation } = this.state;
    const proof = (this.proof = new AbortController());
    const { signal } = proof;
    const current = () => !signal.aborted && this.sealed === sealed;
    try {
      const identity = await verifySession(engine.endpoint);
      if (!current() || identity === "offline") return;
      if (identity === "changed") return this.boundary();
      const reads: EventCursor[] = [];
      const observeCursor = (cursor?: EventCursor) => {
        if (!cursor || !current()) return;
        if (cursor.epoch !== sealed.gap.epoch) return this.boundary();
        reads.push(cursor);
      };
      const names = await engine.capabilities(signal, observeCursor);
      if (!current()) return;
      if (![capability, updateCapability].every((name) => names.some((def) => def.name === name)))
        return this.boundary();
      const view = DashboardViewSchema.parse(await engine.call(capability, {}, { signal, observeCursor }));
      if (!current()) return;
      if (view.vaultId !== engine.vaultId) return this.boundary();
      // A fallback board is always non-writable. It says nothing about authority
      // over the missing original, so keep the sealed edit until an explicit retry.
      if (
        reads.length !== 2 ||
        reads.some((cursor) => cursor.seq < sealed.gap.seq) ||
        (view.source !== "stored" && view.source !== "default")
      )
        return;
      if (!view.writable) return this.boundary();
      const key = queryKey(engine.vaultId, capability);
      await qc.cancelQueries({ queryKey: key, exact: true });
      if (!current()) return;
      qc.setQueryData(key, view);
      if (!current()) return;
      this.sealed = undefined;
      const { edit } = sealed;
      this.publish({
        ...edit,
        ...(!edit.write && edit.draft && edit.draft.base.revision !== view.board.revision
          ? { phase: "conflict" as const }
          : {}),
        generation,
        checking: false,
      });
    } catch (error) {
      if (
        current() &&
        error instanceof CapabilityError &&
        ["UNAUTHENTICATED", "PERMISSION_DENIED"].includes(error.code)
      )
        this.boundary();
    } finally {
      if (this.proof === proof) this.proof = undefined;
    }
  }
}
const sessions = new WeakMap<EngineClient, DashboardSession>();
export function dashboardSession(engine: EngineClient) {
  let session = sessions.get(engine);
  if (!session) sessions.set(engine, (session = new DashboardSession()));
  return session;
}
