import type {
  ExecutionBinding,
  TaskActivity,
  TaskDispatchKey,
  TaskDispatchSummary,
  TaskDto,
  TaskRunReference,
} from "@huhu/contracts";
import {
  eventIdOf,
  fingerprint,
  holdsTask,
  retryDispatchId,
  sameInput,
  type DispatchReceipt,
  type DispatchRecord,
  type DispatchStore,
  type RecentTaskRun,
  type TaskDispatchView,
  type TaskRunSummary,
} from "./dispatch-store.js";
import type { TaskReceiptInbox, RunOutcome } from "./receipt-inbox.js";
import type { TaskNativeReplies, TaskReplyView, TaskSupplementView } from "./native-replies.js";
import type { TasksService } from "./service.js";
import type { z } from "zod";

type ReplyView = z.infer<typeof TaskReplyView>;
type SupplementView = z.infer<typeof TaskSupplementView>;

function continuationStatus(receipt: DispatchReceipt): ReplyView["status"] {
  const statusByState: Record<DispatchReceipt["state"], ReplyView["status"]> = {
    pending: "pending",
    claimed: "pending",
    sending: "sending",
    running: "accepted",
    unknown: "unknown",
    cancelled: "expired",
    stale_input: "expired",
    expired: "expired",
    blocked: receipt.reason === "target_unsupported" ? "unsupported" : "not_sent",
  };
  return statusByState[receipt.state];
}

export function normalReplyView(record: DispatchRecord): ReplyView | undefined {
  const {
    receipt,
    snapshot: { source },
  } = record;
  if (source.kind !== "reply" || record.retryOf) return undefined;
  return {
    taskId: receipt.taskId,
    runId: source.parent.runId,
    sessionId: source.parent.sessionBinding.sessionId,
    requestId: source.requestId,
    requestVersion: source.requestVersion,
    replyId: source.replyId,
    acceptedAt: receipt.acceptedAt,
    status: continuationStatus(receipt),
    followUpRunId: receipt.runId,
  };
}

export function supplementView(record: DispatchRecord): SupplementView | undefined {
  const {
    receipt,
    snapshot: { source },
  } = record;
  if (source.kind !== "supplement" || record.retryOf) return undefined;
  return {
    taskId: receipt.taskId,
    runId: source.parent.runId,
    sessionId: source.parent.sessionBinding.sessionId,
    supplementId: source.supplementId,
    acceptedAt: receipt.acceptedAt,
    status: continuationStatus(receipt),
    followUpRunId: receipt.runId,
    messageIds: source.messageIds,
  };
}

export function holdsRun(record: DispatchRecord, outcomes: ReadonlyMap<string, RunOutcome>): boolean {
  return holdsTask(record.receipt) && (record.receipt.state !== "running" || !executionEnded(record, outcomes));
}

const summaryStateByReceipt: Record<DispatchReceipt["state"], TaskDispatchSummary["state"]> = {
  pending: "queued",
  claimed: "queued",
  sending: "sending",
  unknown: "unknown",
  running: "dispatched",
  cancelled: "not_delivered",
  stale_input: "not_delivered",
  expired: "not_delivered",
  blocked: "not_delivered",
};

const summaryPriority: Record<TaskDispatchSummary["state"], number> = {
  unsubmitted: 0,
  not_delivered: 1,
  dispatched: 2,
  queued: 3,
  sending: 4,
  unknown: 5,
};

export function executionEnded(record: DispatchRecord, outcomes: ReadonlyMap<string, RunOutcome>): boolean {
  return (
    record.stop?.status === "stopped" ||
    record.stop?.status === "completed" ||
    !!outcomes.get(record.receipt.dispatchId)?.finishedAt
  );
}

/** Read-only ports. In particular, retry eligibility and binding/owner checks
 * are exactly the coordinator's existing shared decisions, not reconstructed
 * from a visible view. This projection owns no queue and cannot commit work. */
interface DispatchReadPorts {
  tasks: Pick<TasksService, "read">;
  store: Pick<DispatchStore, "read" | "owns" | "forTasks" | "list">;
  receipts: Pick<TaskReceiptInbox, "history" | "outcomesFor">;
  replies: Pick<TaskNativeReplies, "list">;
  now(): Date;
  machineId: string;
  onError: ((error: unknown) => void) | undefined;
  matchesExecution(execution: ExecutionBinding): boolean;
  recordsFor(taskId: string): DispatchRecord[];
  task(taskId: string): TaskDto | null;
  retryTaskOpen(task: TaskDto): boolean;
  retryEvidence(record: DispatchRecord, confirmedFailure: () => boolean): boolean;
  retryTaskIssue(task: TaskDto, record: DispatchRecord, target?: DispatchRecord["agentTarget"]): string | undefined;
}

export class TaskDispatchReadModel {
  constructor(private readonly d: DispatchReadPorts) {}

  questions(taskId: string, readerOwner?: string) {
    this.d.tasks.read(taskId);
    const records = this.d.recordsFor(taskId).filter((record) => this.visibleDispatch(record, readerOwner));
    return this.history(taskId, records).questions;
  }

  private history(taskId: string, records = this.d.recordsFor(taskId)) {
    const normal = records
      .filter((record) => this.d.store.owns(record))
      .flatMap((record) => normalReplyView(record) ?? []);
    const visible = new Set(records.map(({ receipt }) => receipt.dispatchId));
    const bound = (execution: ExecutionBinding) =>
      visible.has(execution.dispatchId) && this.d.matchesExecution(execution);
    const replies = [...this.d.replies.list(taskId, bound), ...normal];
    const history = this.d.receipts.history(
      taskId,
      (execution) => bound(execution) && !this.d.store.read(eventIdOf(retryDispatchId(execution.dispatchId))),
      this.d.onError,
    );
    const superseded = new Set(records.flatMap(({ retryOf }) => (retryOf ? [retryOf.intent.dispatchId] : [])));
    const closed = new Set(
      records
        .filter(
          ({ receipt, stop }) =>
            !superseded.has(receipt.dispatchId) && (stop?.status === "stopped" || stop?.status === "completed"),
        )
        .map(({ receipt }) => receipt.runId),
    );
    const questions = history.questions.map((question) => {
      const reply = replies.find(
        (reply) =>
          reply.runId === question.runId &&
          reply.requestId === question.requestId &&
          reply.requestVersion === question.requestVersion,
      );
      const status = question.mode === "native_deferred" && closed.has(question.runId) ? "closed" : question.status;
      return { ...question, status, ...(reply && { reply }) };
    });
    return { ...history, questions };
  }

  summaries(inputs: readonly TaskDispatchKey[]): TaskDispatchSummary[] {
    if (inputs.length === 0) return [];
    const byTask = new Map<string, DispatchRecord[]>();
    const bindings = new Map<string, string>();
    for (const record of this.d.store.forTasks(new Set(inputs.map(({ taskId }) => taskId)))) {
      const { receipt, boundExecution, claim } = record;
      const group = byTask.get(receipt.taskId);
      if (group) group.push(record);
      else byTask.set(receipt.taskId, [record]);
      if (
        receipt.state === "running" &&
        boundExecution &&
        claim?.machineId === this.d.machineId &&
        this.d.store.owns(record)
      ) {
        bindings.set(receipt.dispatchId, fingerprint(boundExecution));
      }
    }
    const outcomes = this.d.receipts.outcomesFor(bindings, this.d.onError);
    return inputs.map((input) => this.summarize(input, byTask.get(input.taskId) ?? [], outcomes));
  }

  summarize(
    input: TaskDispatchKey,
    records: DispatchRecord[],
    outcomes: ReadonlyMap<string, RunOutcome>,
  ): TaskDispatchSummary {
    const summary: TaskDispatchSummary = {
      taskId: input.taskId,
      inputRevision: input.inputRevision,
      inputHash: input.inputHash,
      state: "unsubmitted",
      occupied: false,
      occupiedByOtherInput: false,
    };
    for (const record of records) {
      const occupied = holdsRun(record, outcomes);
      summary.occupied ||= occupied;
      if (!sameInput(input, record.snapshot)) {
        summary.occupiedByOtherInput ||= occupied;
        continue;
      }
      // An unverified receipt can block a second send but cannot prove that the Agent received input.
      const state = this.d.store.owns(record) ? summaryStateByReceipt[record.receipt.state] : "unknown";
      if (summaryPriority[state] < summaryPriority[summary.state]) continue;
      if (state === summary.state && summary.latest && record.receipt.acceptedAt <= summary.latest.acceptedAt) continue;
      summary.state = state;
      if (this.d.store.owns(record)) {
        const { dispatchId, runId, acceptedAt, reason, detail } = record.receipt;
        summary.latest = { dispatchId, runId, acceptedAt, reason, ...(detail && { detail }) };
      } else delete summary.latest;
    }
    return summary;
  }

  runs(taskId: string, records = this.d.recordsFor(taskId)): TaskRunSummary[] {
    const { questions, outcomes } = this.history(taskId, records);
    const superseded = new Set(records.flatMap(({ retryOf }) => (retryOf ? [retryOf.intent.dispatchId] : [])));
    return records.flatMap(({ receipt, claim, snapshot, startedAt, finishedAt, stop }) => {
      if (superseded.has(receipt.dispatchId) || (!claim && !receipt.parentRunId && receipt.attempt === 1)) return [];
      const open = questions.filter(({ runId, status }) => runId === receipt.runId && status === "awaiting");
      const outcome = outcomes.get(receipt.dispatchId);
      let state = "queued";
      if (stop?.status === "stopped" && !outcome) state = "cancelled";
      else if (outcome) state = outcome.state;
      else if (stop?.status === "unknown" || stop?.status === "completed") state = "unknown";
      else if (receipt.state === "running")
        state = open.some(({ reply }) => reply?.status !== "accepted") ? "waiting_input" : "running";
      else if (receipt.state === "unknown") state = "unknown";
      else if (["cancelled", "stale_input", "expired", "blocked"].includes(receipt.state)) state = "cancelled";
      return [
        {
          id: receipt.runId,
          state,
          startedAt,
          finishedAt: outcome ? outcome.finishedAt : stop?.status === "stopped" ? stop.updatedAt : finishedAt,
          model: snapshot.execution.model,
          questions: open.filter(({ reply }) => !reply).length,
          executionInput: {
            dispatchId: receipt.dispatchId,
            attempt: receipt.attempt,
            inputRevision: snapshot.inputRevision,
            inputHash: snapshot.inputHash,
          },
          ...(receipt.parentRunId && { parentRunId: receipt.parentRunId }),
          ...(outcome && "result" in outcome && { result: outcome.result }),
        },
      ];
    });
  }

  runAttention(refs: readonly TaskRunReference[]): ReadonlySet<TaskRunReference> {
    const result = new Set<TaskRunReference>();
    const byTask = new Map<string, TaskRunReference[]>();
    for (const ref of refs) {
      const group = byTask.get(ref.taskId);
      if (group) group.push(ref);
      else byTask.set(ref.taskId, [ref]);
    }
    for (const [taskId, requested] of byTask) {
      const records = this.d.recordsFor(taskId).filter((record) => this.d.store.owns(record));
      if (!records.length) continue;
      const runs = new Map(this.runs(taskId, records).map((run) => [run.id, run]));
      const byDispatch = new Map(records.map(({ receipt }) => [receipt.dispatchId, receipt]));
      const byRun = new Map(records.map(({ receipt }) => [receipt.runId, receipt]));
      for (const ref of requested) {
        const receipt = (ref.kind === "task-dispatch" ? byDispatch : byRun).get(ref.id);
        if (!receipt) continue;
        const state = runs.get(receipt.runId)?.state;
        if (state === "waiting_input" || state === "failed" || state === "unknown" || receipt.state === "blocked")
          result.add(ref);
      }
    }
    return result;
  }

  activity(task: TaskDto): TaskActivity {
    const records = this.d.recordsFor(task.id).filter((record) => this.d.store.owns(record));
    const latest = records.toSorted(
      (a, b) =>
        b.receipt.acceptedAt.localeCompare(a.receipt.acceptedAt) || b.receipt.eventId.localeCompare(a.receipt.eventId),
    )[0];
    const binding = latest?.boundExecution;
    let execution: TaskActivity["execution"] = { state: "none" };
    if (latest && binding && this.d.matchesExecution(binding)) {
      const state = this.runs(task.id, records).find(({ id }) => id === latest.receipt.runId)?.state;
      const { coreAddress: _, ...sessionBinding } = binding.sessionBinding;
      execution = {
        state:
          state === "succeeded"
            ? "completed"
            : state === "waiting_input"
              ? "waiting-input"
              : state === "running" || state === "failed"
                ? state
                : "unknown",
        identity: { ...binding, sessionBinding },
      };
    }
    return {
      taskId: task.id,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
      status: task.status,
      observedAt: this.d.now().toISOString(),
      execution,
    };
  }

  list(taskId: string, toolOwner?: string): TaskDispatchView[] {
    const task = this.d.tasks.read(taskId);
    const records = this.d.recordsFor(taskId);
    const { outcomes } = this.d.receipts.history(taskId, this.d.matchesExecution, this.d.onError);
    const retryTask = this.d.retryTaskOpen(task) && !records.some((record) => holdsRun(record, outcomes));
    const superseded = new Set(records.flatMap(({ retryOf }) => (retryOf ? [retryOf.intent.dispatchId] : [])));
    return records
      .filter((record) => this.visibleDispatch(record, toolOwner))
      .map((record) => {
        const view = this.viewWithSession(record, toolOwner);
        if (superseded.has(record.receipt.dispatchId)) return { ...view, superseded: true as const };
        if (
          toolOwner === undefined &&
          retryTask &&
          this.d.retryEvidence(record, () => outcomes.get(view.dispatchId)?.state === "failed") &&
          !this.d.retryTaskIssue(task, record, record.agentTarget)
        ) {
          return { ...view, canRetry: true as const };
        }
        return view;
      })
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt) || b.runId.localeCompare(a.runId));
  }

  recent(limit: number, toolOwner?: string): RecentTaskRun[] {
    const records = this.d.store
      .list()
      .filter(
        (record) =>
          this.visibleDispatch(record, toolOwner) &&
          (toolOwner === undefined || this.d.task(record.receipt.taskId) !== null),
      );
    const superseded = new Set(records.flatMap(({ retryOf }) => (retryOf ? [retryOf.intent.dispatchId] : [])));
    const recent = records
      .filter(({ receipt }) => !superseded.has(receipt.dispatchId))
      .sort(
        (a, b) =>
          b.receipt.acceptedAt.localeCompare(a.receipt.acceptedAt) || b.receipt.runId.localeCompare(a.receipt.runId),
      )
      .slice(0, limit);
    const tasks = new Map<string, { title: string; runs: Map<string, TaskRunSummary> }>();
    return recent.map((record) => {
      const { taskId, runId } = record.receipt;
      let task = tasks.get(taskId);
      if (!task) {
        const runs = this.runs(
          taskId,
          records.filter(({ receipt }) => receipt.taskId === taskId),
        );
        task = { title: this.d.task(taskId)?.title ?? taskId, runs: new Map(runs.map((run) => [run.id, run])) };
        tasks.set(taskId, task);
      }
      return {
        dispatch: this.viewWithSession(record, toolOwner),
        run: task.runs.get(runId) ?? null,
        title: task.title,
      };
    });
  }

  visibleDispatch(record: DispatchRecord, toolOwner?: string): boolean {
    if (toolOwner === undefined) return true;
    if (!this.d.store.owns(record)) return false;
    const { source } = record.snapshot;
    if (source.kind === "tool") return source.owner === toolOwner;
    if (source.kind === "supplement") return source.toolOwner === toolOwner;
    if (source.kind === "reply" && source.actor) return source.actor.owner === toolOwner;
    return true;
  }

  private viewWithSession(record: DispatchRecord, toolOwner?: string): TaskDispatchView {
    const { boundExecution, snapshot, stop } = record;
    const spaceId = snapshot.execution.spaceId;
    const session =
      boundExecution && spaceId && this.d.matchesExecution(boundExecution)
        ? {
            id: boundExecution.sessionBinding.sessionId,
            spaceId,
            ...(toolOwner === undefined && { processGeneration: boundExecution.sessionBinding.processGeneration }),
          }
        : null;
    const view = { ...this.dispatchView(record), session };
    if (!stop || (toolOwner !== undefined && stop.toolOwner !== toolOwner)) return view;
    const { toolOwner: _, ...stopStatus } = stop;
    return { ...view, stop: stopStatus };
  }

  dispatchView(record: DispatchRecord): DispatchReceipt {
    if (holdsTask(record.receipt) && record.claim && record.claim.machineId !== this.d.machineId)
      return { ...record.receipt, reason: "foreign_machine" };
    return record.receipt;
  }
}
