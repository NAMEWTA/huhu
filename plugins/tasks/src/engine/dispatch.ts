import { dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import {
  HuhuError,
  errors,
  isHuhuError,
  isTaskAvailable,
  newId,
  type ExecutionBinding,
  type ExecutionReceipt,
  type TaskActivity,
  type TaskDispatchKey,
  type TaskFinalDispatchAdmission,
  type TaskDispatchSummary,
  type TaskDto,
  type TaskExecution,
  type TaskRunReference,
  type TaskScheduleAdmission,
  type TaskTargetEligibility,
  type TaskTargetPreflight,
  type TaskTargetRequest,
} from "@huhu/contracts";
import {
  AgentDispatchInputSchema,
  type AgentNativeStopInputSchema,
  type AgentNativeStopStatusSchema,
} from "@huhu/plugin-homecli/engine";
import type { DeviceDispatchBudget } from "@huhu/vault";
import {
  DispatchInput,
  DispatchLookup,
  DispatchStore,
  FollowUpDispatch,
  FollowUpSource,
  ReplySource,
  RuleSource,
  SupplementSource,
  dispatchSnapshotText,
  eventIdOf,
  fingerprint,
  holdsTask,
  retryDispatchId,
  sameInput,
  type DispatchReceipt,
  type DispatchRecord,
  type DispatchSnapshot,
  type DispatchSource,
  type OwnedRecord,
  type RecentTaskRun,
  type RetryDispatch,
  type StopLookup,
  type StopReceipt,
  type TaskDispatchView,
  type TaskRunSummary,
} from "./dispatch-store.js";
import { agentDispatchBlocker, type TasksService } from "./service.js";
import type { ReceiptSnapshot, RunOutcome, TaskReceiptInbox } from "./receipt-inbox.js";
import {
  type AgentReplyInput,
  type AgentReplyResult,
  type ReplyAvailability,
  type TaskNativeReplies,
  type TaskReplyInput,
  type TaskReplyLookup,
  type TaskReplyView,
  type TaskSupplementInput,
  type TaskSupplementLookup,
  type TaskSupplementView,
} from "./native-replies.js";
import { WriteQueue } from "../shared/write-queue.js";
import { responseCommentActor, sameResponseActor, type ResponseActor } from "./response-actor.js";
import type { z } from "zod";

export type TaskDispatchWork = Readonly<{
  eventId: string;
  dispatchId: string;
  runId: string;
  attempt: number;
  snapshot: DispatchSnapshot;
  snapshotHash: string;
  agentTarget?: NonNullable<DispatchRecord["agentTarget"]>;
}>;

export type TaskDispatchReadiness =
  | { state: "unavailable" | "unsupported"; detail: string }
  | "ready"
  | "busy"
  | "unavailable"
  | "unsupported"
  | { state: "ready" | "busy"; target: NonNullable<DispatchRecord["agentTarget"]> };
export type TaskDispatchResult =
  | "busy"
  | "accepted"
  | "not_sent"
  | "unknown"
  | "unsupported"
  | { state: "accepted"; execution: ExecutionBinding }
  | { state: "blocked"; reason?: "target_unsupported"; detail: string };
type NativeStopInput = z.infer<typeof AgentNativeStopInputSchema>;
type NativeStopStatus = z.infer<typeof AgentNativeStopStatusSchema>;
type StopRecord = NonNullable<OwnedRecord["stop"]>;
type RuleSlots = Map<string, Set<string>>;
type Occupancy = "active" | "none" | { waitingSince: string };
const noBacklog = () => ({
  pending: 0,
  active: 0,
  waitingNative: 0,
  unknown: 0,
  oldestPendingAt: null as string | null,
  oldestNativeWaitAt: null as string | null,
  oldestUnknownAt: null as string | null,
});
const earlier = (previous: string | null, next: string) => (previous === null || next < previous ? next : previous);
type ReplyInput = z.infer<typeof TaskReplyInput>;
type ReplyLookup = z.infer<typeof TaskReplyLookup>;
type ReplyView = z.infer<typeof TaskReplyView>;
type SupplementInput = z.infer<typeof TaskSupplementInput>;
type SupplementLookup = z.infer<typeof TaskSupplementLookup>;
type SupplementView = z.infer<typeof TaskSupplementView>;
type ContinuationSource =
  | z.infer<typeof ReplySource>
  | z.infer<typeof SupplementSource>
  | (z.infer<typeof FollowUpSource> & { parent: ExecutionBinding });
type FollowUpInput = z.infer<typeof FollowUpDispatch>;

function hasParent(source: DispatchSource): source is ContinuationSource {
  return "parent" in source && source.parent !== undefined;
}

const normalDispatchId = ({ taskId, replyId }: ReplyLookup) => `reply-${fingerprint([taskId, replyId])}`;
const supplementDispatchId = ({ taskId, supplementId }: SupplementLookup) =>
  `supplement-${fingerprint([taskId, supplementId])}`;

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

function normalReplyView(record: DispatchRecord): ReplyView | undefined {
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

function supplementView(record: DispatchRecord): SupplementView | undefined {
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

function selectedInput(task: TaskDto, text: string | undefined, messageIds: readonly string[]): string {
  const selected = [...new Set(messageIds)].map((id) => task.comments.find((comment) => comment.id === id));
  if (selected.length !== messageIds.length || selected.some((comment) => !comment))
    throw errors.invalidInput("所选任务消息不存在或重复");
  const context = selected.map((comment) => comment!.body).join("\n\n");
  const body = text && context ? `${text}\n\n附带的任务消息\n\n${context}` : (text ?? context);
  if (!AgentDispatchInputSchema.shape.input.safeParse(body.replaceAll("\r\n", "\n")).success)
    throw errors.invalidInput("输入与所选消息不符合发送格式");
  return body;
}

export interface TaskDispatchExecutor {
  /** 只读目标/资源预检。实际输入所有权仍须由执行者在派遣时核验。 */
  ready(work: TaskDispatchWork, signal: AbortSignal): Promise<TaskDispatchReadiness>;
  targetEligibility?: (
    ...args: [...Parameters<TaskTargetPreflight>, taskId?: string]
  ) => ReturnType<TaskTargetPreflight>;
  prepareResume?(
    work: TaskDispatchWork,
    signal: AbortSignal,
  ): Promise<"ready" | "busy" | "unavailable" | "unsupported">;
  /** accepted 表示目标实例已接收本轮输入；仅保存启动意图仍须对账。 */
  dispatch(work: TaskDispatchWork, signal: AbortSignal): Promise<TaskDispatchResult>;
  /** not_sent 必须是可证明未送达；空列表或离线只能返回 unknown。 */
  inspect(work: TaskDispatchWork, signal: AbortSignal): Promise<Exclude<TaskDispatchResult, "unsupported">>;
  answer?(input: AgentReplyInput, signal: AbortSignal): Promise<AgentReplyResult>;
  inspectAnswer?(input: AgentReplyInput, signal: AbortSignal): Promise<AgentReplyResult>;
  stop?(input: NativeStopInput, signal: AbortSignal): Promise<NativeStopStatus>;
  inspectStop?(input: NativeStopInput, signal: AbortSignal): Promise<NativeStopStatus>;
}

type Rejection =
  | NonNullable<DispatchReceipt["reason"]>
  | "task_already_submitted"
  | "stale_input"
  | "not_due"
  | "expired"
  | ReturnType<DispatchStore["ownerIssue"]>;

function rejectDispatch(reason: Rejection, message: string, existing?: DispatchReceipt): never {
  const code = reason === "stale_input" ? "VERSION_CONFLICT" : "INVALID_INPUT";
  throw new HuhuError(code, message, {
    details: {
      reason,
      ...(existing ? { dispatchId: existing.dispatchId, eventId: existing.eventId, runId: existing.runId } : {}),
    },
  });
}

function maySend(task: TaskDto, receipt: DispatchReceipt, now: Date): boolean {
  return (
    (isTaskAvailable(task.availableAt, new Date(receipt.acceptedAt)) && isTaskAvailable(task.availableAt, now)) ||
    task.availableAt === receipt.overriddenAvailableAt
  );
}

function holdsRun(record: DispatchRecord, outcomes: ReadonlyMap<string, RunOutcome>): boolean {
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

function executionEnded(record: DispatchRecord, outcomes: ReadonlyMap<string, RunOutcome>): boolean {
  return (
    record.stop?.status === "stopped" ||
    record.stop?.status === "completed" ||
    !!outcomes.get(record.receipt.dispatchId)?.finishedAt
  );
}

// The workspace close action uses a generation-bound key. A concurrent desktop
// stop uses a UI request id. Only these two entrances may share the persisted stop.
export function sameStop(
  record: {
    stop?: Pick<StopRecord, "stopId" | "toolOwner"> | undefined;
    boundExecution?: DispatchRecord["boundExecution"];
  },
  requested: string,
  toolOwner?: string,
) {
  const stop = record.stop;
  if (!stop || (toolOwner !== undefined && stop.toolOwner !== toolOwner)) return false;
  if (stop.stopId === requested) return true;
  const execution = record.boundExecution;
  if (toolOwner !== undefined || stop.toolOwner !== undefined || !execution) return false;
  const key = fingerprint([execution.dispatchId, execution.runId, execution.sessionBinding.processGeneration]);
  return requested === key || stop.stopId === key;
}

function stopView({ receipt }: DispatchRecord, stop: StopRecord): StopReceipt {
  const { taskId, dispatchId, runId } = receipt;
  const { toolOwner: _, ...visible } = stop;
  return { taskId, dispatchId, runId, ...visible };
}

export class TaskDispatch {
  currentMcpAuthorization(
    key: { taskId: string; runId: string; attempt: number; dispatchId: string },
    authorization: NonNullable<DispatchSnapshot["mcpAuthorization"]>,
  ): boolean {
    const { revision } = authorization;
    if (this.abort.signal.aborted) return false;
    const record = this.store.read(eventIdOf(key.dispatchId))?.record;
    if (!record || !this.store.owns(record) || record.claim?.machineId !== this.machineId) return false;
    const { receipt, snapshot } = record;
    // The native helper may still be starting while Tasks returns the same attempt to claimed.
    if (
      receipt.taskId !== key.taskId ||
      receipt.runId !== key.runId ||
      receipt.attempt !== key.attempt ||
      !["claimed", "sending", "running", "unknown"].includes(receipt.state) ||
      snapshot.mcpAuthorization?.revision !== revision
    )
      return false;
    let task: TaskDto;
    try {
      task = this.tasks.readCurrent(key.taskId);
    } catch {
      return false;
    }
    return (
      task.type === "agent" &&
      !task.readOnly &&
      !task.recoveryProblem &&
      !task.problems.length &&
      task.mcpAuthorization?.revision === revision &&
      fingerprint(task.mcpAuthorization) === fingerprint(snapshot.mcpAuthorization) &&
      fingerprint(authorization) === fingerprint(snapshot.mcpAuthorization)
    );
  }

  private readonly acceptance = new WriteQueue();
  private readonly abort = new AbortController();
  private checking = false;
  private receiptCheckQueued = false;
  private receiptCheckImmediate: NodeJS.Immediate | undefined;
  private recoveryTimer: NodeJS.Timeout | undefined;
  private recoveryDelay: number | undefined;
  private automationRecovery?: { hasPending(): boolean; resume(): Promise<void> };
  private resourceCounts = noBacklog();

  constructor(
    private readonly tasks: TasksService,
    private readonly store: DispatchStore,
    private readonly receipts: TaskReceiptInbox,
    private readonly replies: TaskNativeReplies,
    private readonly now: () => Date,
    private readonly machineId: string,
    private readonly executor?: TaskDispatchExecutor,
    private readonly onError?: (error: unknown) => void,
    private readonly readArtifact?: (path: string) => { version: string; text: string } | null,
    private readonly budget?: DeviceDispatchBudget,
    private readonly scheduleAdmission?: TaskScheduleAdmission,
    private readonly configurationIssue?: (
      execution: TaskExecution,
      target: TaskDispatchWork["agentTarget"],
      taskId: string,
    ) => string | undefined,
    private readonly workspaceRevision?: (spaceId: string) => number | undefined,
  ) {
    this.store.watch(() => this.wakeAfterReceipt());
    this.receipts.watch(() => this.wakeAfterReceipt());
    this.replies.watch(() => this.wakeAfterReceipt());
  }

  resources(retained: number | null) {
    const unconfigured = { limit: null, occupied: null };
    return {
      vault: { ...this.resourceCounts, retained },
      device: {
        active: this.budget?.status("active") ?? unconfigured,
        retained: this.budget?.status("retained") ?? unconfigured,
      },
    };
  }

  async close(): Promise<void> {
    this.abort.abort();
    clearImmediate(this.receiptCheckImmediate);
    clearTimeout(this.recoveryTimer);
    this.store.close();
    this.receipts.close();
    this.replies.close();
    await this.tasks.drainWrites();
  }

  consumeReceipt(receipt: ExecutionReceipt, signal: AbortSignal) {
    const stopped = AbortSignal.any([signal, this.abort.signal]);
    return this.tasks.withTaskWrite(receipt.execution.taskId, () => {
      stopped.throwIfAborted();
      const expected = this.boundExecution(receipt.execution);
      if (!expected) throw new HuhuError("RUN_UNKNOWN", "任务仍在等待已确认的执行绑定", { retryable: true });
      const retry = this.store.read(eventIdOf(retryDispatchId(expected.dispatchId)))?.record;
      return this.receipts.consume(
        receipt,
        expected,
        stopped,
        retry?.retryOf?.intent.dispatchId === expected.dispatchId,
      );
    });
  }

  committedResult(taskId: string, receiptId: string) {
    this.tasks.read(taskId);
    const { outcomes } = this.receipts.history(taskId, this.matchesExecution, this.onError);
    return this.receipts.committedResult(taskId, receiptId, (execution) => {
      const outcome = outcomes.get(execution.dispatchId);
      return (
        outcome?.state === "succeeded" &&
        outcome.result.kind === "result" &&
        outcome.result.receiptId === receiptId &&
        this.matchesExecution(execution) &&
        !this.store.read(eventIdOf(retryDispatchId(execution.dispatchId)))
      );
    });
  }

  reply(input: ReplyInput, actor: ResponseActor, signal: AbortSignal, authorize: () => void): Promise<ReplyView> {
    const stopped = AbortSignal.any([signal, this.abort.signal]);
    const normalEvent = eventIdOf(normalDispatchId(input));
    const bound = (execution: ExecutionBinding) => this.readableExecution(execution, actor.owner);
    const prior = this.store.read(normalEvent);
    const question = this.receipts.question(input.taskId, input.runId, input.requestId, bound);
    if (prior || question?.receipt.payload.mode === "normal")
      return this.acceptNormalReply(input, actor, stopped, authorize);
    return this.replies.accept(input, actor, bound, this.replyAvailability, stopped, () => {
      authorize();
      if (this.store.read(normalEvent)) throw errors.idempotencyMismatch();
    });
  }

  readReply(input: ReplyLookup, readerOwner?: string): ReplyView {
    this.tasks.read(input.taskId);
    const record = this.store.read(eventIdOf(normalDispatchId(input)))?.record;
    const normal = record && normalReplyView(record);
    if (
      normal &&
      record &&
      record.snapshot.source.kind === "reply" &&
      (!readerOwner || !record.snapshot.source.actor || record.snapshot.source.actor.owner === readerOwner) &&
      this.readableExecution(record.snapshot.source.parent, readerOwner) &&
      this.store.owns(record) &&
      normal.runId === input.runId &&
      normal.sessionId === input.sessionId &&
      normal.requestId === input.requestId &&
      normal.requestVersion === input.requestVersion
    )
      return normal;
    return this.replies.readReply(input, (execution) => this.readableExecution(execution, readerOwner), readerOwner);
  }

  acceptSupplement(
    input: SupplementInput,
    actor: ResponseActor,
    outer: AbortSignal,
    authorize: () => void,
  ): Promise<SupplementView> {
    const toolOwner = actor.owner;
    return this.tasks.withTaskWrite(input.taskId, async () => {
      AbortSignal.any([outer, this.abort.signal]).throwIfAborted();
      authorize();
      const task = this.tasks.readCurrent(input.taskId);
      const dispatchId = supplementDispatchId(input);
      const prior = this.store.read(eventIdOf(dispatchId))?.record;
      if (prior) {
        const source = prior.snapshot.source;
        const view = supplementView(prior);
        if (!view || source.kind !== "supplement" || !this.store.owns(prior))
          throw new HuhuError("VERSION_CONFLICT", "补充轮次的归属不匹配");
        if (toolOwner !== undefined && source.toolOwner !== toolOwner) throw errors.notFound("没有这条任务补充记录");
        if (!sameResponseActor(source.actor, actor)) throw errors.idempotencyMismatch();
        if (
          view.runId !== input.runId ||
          view.sessionId !== input.sessionId ||
          source.text !== input.text ||
          fingerprint(source.messageIds) !== fingerprint(input.messageIds)
        )
          throw errors.idempotencyMismatch();
        return view;
      }
      this.store.assertNewDispatchSafe();
      if (task.type !== "agent" || task.status === "completed") throw errors.invalidInput("当前任务无法发送补充信息");
      const records = this.recordsFor(task.id);
      const parent = records
        .filter(({ receipt }) => receipt.runId === input.runId)
        .sort((a, b) => b.receipt.attempt - a.receipt.attempt)[0];
      if (parent && !this.visibleDispatch(parent, toolOwner)) throw errors.notFound("没有这条任务运行");
      const execution = parent?.boundExecution;
      if (
        !parent ||
        !execution ||
        execution.sessionBinding.sessionId !== input.sessionId ||
        !this.matchesExecution(execution)
      )
        throw new HuhuError("RUN_UNKNOWN", "无法确认补充信息的原会话");
      this.assertContinuationSlot(task, records, parent.receipt.dispatchId);
      const source = SupplementSource.parse({
        kind: "supplement",
        parent: execution,
        supplementId: input.supplementId,
        ...(toolOwner && { toolOwner }),
        actor,
        text: input.text,
        messageIds: input.messageIds,
      });
      const body = selectedInput(task, input.text, input.messageIds);
      return supplementView(await this.saveContinuation(task, parent, source, dispatchId, body))!;
    });
  }

  readSupplement(input: SupplementLookup, toolOwner?: string): SupplementView {
    this.tasks.read(input.taskId);
    const record = this.store.read(eventIdOf(supplementDispatchId(input)))?.record;
    const view =
      record && this.store.owns(record) && this.visibleDispatch(record, toolOwner) ? supplementView(record) : undefined;
    if (!view || view.runId !== input.runId || view.sessionId !== input.sessionId)
      throw errors.notFound("没有这条任务补充记录");
    return view;
  }

  private acceptNormalReply(
    input: ReplyInput,
    actor: ResponseActor,
    signal: AbortSignal,
    authorize: () => void,
  ): Promise<ReplyView> {
    return this.tasks.withTaskWrite(input.taskId, async () => {
      signal.throwIfAborted();
      authorize();
      const task = this.tasks.readCurrent(input.taskId);
      const dispatchId = normalDispatchId(input);
      const eventId = eventIdOf(dispatchId);
      const messageIds = input.messageIds ?? [];
      const prior = this.store.read(eventId)?.record;
      if (prior) {
        const source = prior.snapshot.source;
        if (source.kind !== "reply" || !this.store.owns(prior))
          throw new HuhuError("VERSION_CONFLICT", "后续任务轮次的归属不匹配");
        if (!this.readableExecution(source.parent, actor.owner)) throw errors.notFound("没有这条任务回答记录");
        const previous = normalReplyView(prior)!;
        if (
          previous.runId !== input.runId ||
          previous.sessionId !== input.sessionId ||
          previous.requestId !== input.requestId ||
          previous.requestVersion !== input.requestVersion ||
          !sameResponseActor(source.actor, actor) ||
          source.answer !== input.answer ||
          fingerprint(source.messageIds) !== fingerprint(messageIds)
        )
          throw errors.idempotencyMismatch();
        return previous;
      }
      this.store.assertNewDispatchSafe();
      if (this.replies.list(task.id, this.matchesExecution).some(({ replyId }) => replyId === input.replyId))
        throw errors.idempotencyMismatch();
      const question = this.receipts.question(task.id, input.runId, input.requestId, (execution) =>
        this.readableExecution(execution, actor.owner),
      );
      if (
        task.type !== "agent" ||
        task.status === "completed" ||
        question?.receipt.payload.mode !== "normal" ||
        this.replyAvailability(question.receipt.execution) === "closed" ||
        question.view.status !== "awaiting" ||
        question.view.requestVersion !== input.requestVersion ||
        question.view.sessionId !== input.sessionId
      ) {
        throw new HuhuError("VERSION_CONFLICT", "任务问题已变化，请重新读取");
      }
      const parent = this.store.read(eventIdOf(question.receipt.execution.dispatchId))?.record;
      if (!parent) throw new HuhuError("RUN_UNKNOWN", "缺少原会话的派遣记录");
      const records = this.recordsFor(task.id);
      if (
        records.some(
          ({ snapshot }) =>
            snapshot.source.kind === "reply" &&
            snapshot.source.parent.runId === input.runId &&
            snapshot.source.requestId === input.requestId &&
            snapshot.source.requestVersion === input.requestVersion,
        )
      ) {
        throw new HuhuError("VERSION_CONFLICT", "该任务问题已有一条回答");
      }
      this.assertContinuationSlot(task, records, parent.receipt.dispatchId);
      const body = selectedInput(task, input.answer, messageIds);
      const source = ReplySource.parse({
        kind: "reply",
        parent: question.receipt.execution,
        requestId: input.requestId,
        requestVersion: input.requestVersion,
        replyId: input.replyId,
        answer: input.answer,
        messageIds,
        actor,
      });
      return normalReplyView(await this.saveContinuation(task, parent, source, dispatchId, body))!;
    });
  }

  private assertContinuationSlot(task: TaskDto, records: DispatchRecord[], parentDispatchId: string): void {
    const { outcomes } = this.receipts.history(task.id, this.matchesExecution, this.onError);
    if (records.some((record) => record.receipt.dispatchId !== parentDispatchId && holdsRun(record, outcomes)))
      rejectDispatch("task_occupied", "该任务已有待派或活动运行");
  }

  private saveContinuation(
    task: TaskDto,
    parent: DispatchRecord,
    source: ContinuationSource,
    dispatchId: string,
    body: string,
    beforeCommit?: () => void,
  ) {
    const acceptedAt = this.now();
    const launch = parent.snapshot.execution;
    const spaceId = launch.spaceId;
    if (!spaceId) throw new HuhuError("RUN_UNKNOWN", "缺少原会话的工作区");
    const binding = source.parent.sessionBinding;
    const snapshot: DispatchSnapshot = {
      taskId: task.id,
      expectedVersion: task.version,
      taskVersion: task.version,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
      body,
      execution: { ...launch, target: { mode: "existing", sessionId: binding.sessionId } },
      references: [],
      source,
    };
    const intent: DispatchInput = {
      taskId: task.id,
      dispatchId,
      expectedVersion: task.version,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
    };
    const receipt: DispatchReceipt = {
      taskId: task.id,
      dispatchId,
      eventId: eventIdOf(dispatchId),
      runId: newId("run", acceptedAt.getTime()),
      attempt: 1,
      acceptedAt: acceptedAt.toISOString(),
      state: "pending",
      reason: null,
      cancelRequested: false,
      parentRunId: parent.receipt.runId,
    };
    const spaceRevision = parent.agentTarget?.spaceRevision;
    return this.store.create(
      {
        receipt,
        requestHash: fingerprint({ input: intent, source }),
        snapshot,
        snapshotHash: fingerprint(snapshot),
        agentTarget: { mode: "existing", spaceId, ...(spaceRevision !== undefined && { spaceRevision }), binding },
        claim: null,
        startedAt: null,
        finishedAt: null,
      },
      beforeCommit,
    );
  }

  async acceptStop(
    input: StopLookup,
    signal: AbortSignal,
    toolOwner?: string,
    authorize?: () => void,
  ): Promise<StopReceipt> {
    return this.tasks.withTaskWrite(input.taskId, async () => {
      AbortSignal.any([signal, this.abort.signal]).throwIfAborted();
      authorize?.();
      const { record, version } = this.lookup(input);
      if (toolOwner !== undefined) this.tasks.readCurrent(input.taskId);
      if (record.receipt.runId !== input.runId || !this.visibleDispatch(record, toolOwner))
        throw errors.notFound("没有这条任务运行");
      if (record.stop) {
        if (toolOwner !== undefined && record.stop.toolOwner !== toolOwner) throw errors.notFound("没有这条停止记录");
        if (!sameStop(record, input.stopId, toolOwner))
          throw new HuhuError("VERSION_CONFLICT", "该任务运行已有停止记录");
        return stopView(record, record.stop);
      }
      this.store.assertWritable();
      if (
        !this.store.owns(record) ||
        !record.boundExecution ||
        !this.matchesExecution(record.boundExecution) ||
        record.receipt.state !== "running"
      ) {
        throw new HuhuError("RUN_UNKNOWN", "现有记录无法确认原任务执行");
      }
      const now = this.now().toISOString();
      const { outcomes } = this.receipts.history(input.taskId, this.matchesExecution, this.onError);
      const stop: StopRecord = {
        stopId: input.stopId,
        status: outcomes.get(record.receipt.dispatchId)?.finishedAt ? "completed" : "pending",
        acceptedAt: now,
        updatedAt: now,
        ...(toolOwner && { toolOwner }),
      };
      const saved = await this.store.write({ ...record, stop }, version);
      return stopView(saved, stop);
    });
  }

  readStop(input: StopLookup, toolOwner?: string): StopReceipt {
    const { record } = this.lookup(input);
    if (toolOwner !== undefined) this.tasks.readCurrent(input.taskId);
    if (
      record.receipt.runId !== input.runId ||
      !record.stop ||
      !sameStop(record, input.stopId, toolOwner) ||
      !this.visibleDispatch(record, toolOwner) ||
      (toolOwner !== undefined && record.stop.toolOwner !== toolOwner)
    )
      throw errors.notFound("没有这条停止记录");
    return stopView(record, record.stop);
  }

  private boundExecution({ dispatchId, taskId }: ExecutionBinding): ExecutionBinding | undefined {
    const stored = this.store.read(eventIdOf(dispatchId));
    if (
      !stored ||
      stored.record.receipt.taskId !== taskId ||
      !this.store.owns(stored.record) ||
      stored.record.claim?.machineId !== this.machineId
    )
      return undefined;
    return stored.record.boundExecution;
  }

  private matchesExecution = (execution: ExecutionBinding): boolean => {
    const expected = this.boundExecution(execution);
    return expected !== undefined && fingerprint(expected) === fingerprint(execution);
  };

  private readableExecution(execution: ExecutionBinding, readerOwner?: string): boolean {
    if (!this.matchesExecution(execution)) return false;
    if (readerOwner === undefined) return true;
    const record = this.store.read(eventIdOf(execution.dispatchId))?.record;
    return !!record && this.visibleDispatch(record, readerOwner);
  }

  finalAnswerAdmission = (input: AgentReplyInput): boolean => {
    if (this.abort.signal.aborted) return false;
    return this.replies.canSubmit(
      input,
      (execution, owner) => this.readableExecution(execution, owner),
      this.replyAvailability,
    );
  };

  private replyAvailability = (execution: ExecutionBinding): ReplyAvailability => {
    if (this.store.read(eventIdOf(retryDispatchId(execution.dispatchId)))) return "closed";
    const status = this.store.read(eventIdOf(execution.dispatchId))?.record.stop?.status;
    if (status === "stopped" || status === "completed") return "closed";
    if (status === "pending" || status === "sending" || status === "unknown") return "stopping";
    return "open";
  };

  questions(taskId: string, readerOwner?: string) {
    this.tasks.read(taskId);
    const records = this.recordsFor(taskId).filter((record) => this.visibleDispatch(record, readerOwner));
    return this.history(taskId, records).questions;
  }

  private history(taskId: string, records = this.recordsFor(taskId)) {
    const normal = records
      .filter((record) => this.store.owns(record))
      .flatMap((record) => normalReplyView(record) ?? []);
    const visible = new Set(records.map(({ receipt }) => receipt.dispatchId));
    const bound = (execution: ExecutionBinding) =>
      visible.has(execution.dispatchId) && this.matchesExecution(execution);
    const replies = [...this.replies.list(taskId, bound), ...normal];
    const history = this.receipts.history(
      taskId,
      (execution) => bound(execution) && !this.store.read(eventIdOf(retryDispatchId(execution.dispatchId))),
      this.onError,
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
    for (const record of this.store.forTasks(new Set(inputs.map(({ taskId }) => taskId)))) {
      const { receipt, boundExecution, claim } = record;
      const group = byTask.get(receipt.taskId);
      if (group) group.push(record);
      else byTask.set(receipt.taskId, [record]);
      if (
        receipt.state === "running" &&
        boundExecution &&
        claim?.machineId === this.machineId &&
        this.store.owns(record)
      ) {
        bindings.set(receipt.dispatchId, fingerprint(boundExecution));
      }
    }
    const outcomes = this.receipts.outcomesFor(bindings, this.onError);
    return inputs.map((input) => this.summarize(input, byTask.get(input.taskId) ?? [], outcomes));
  }

  private summarize(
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
      const state = this.store.owns(record) ? summaryStateByReceipt[record.receipt.state] : "unknown";
      if (summaryPriority[state] < summaryPriority[summary.state]) continue;
      if (state === summary.state && summary.latest && record.receipt.acceptedAt <= summary.latest.acceptedAt) continue;
      summary.state = state;
      if (this.store.owns(record)) {
        const { dispatchId, runId, acceptedAt, reason, detail } = record.receipt;
        summary.latest = { dispatchId, runId, acceptedAt, reason, ...(detail && { detail }) };
      } else delete summary.latest;
    }
    return summary;
  }

  private recordsFor(taskId: string): DispatchRecord[] {
    return this.store.forTask(taskId, (error) => this.onError?.(error));
  }

  runs(taskId: string, records = this.recordsFor(taskId)): TaskRunSummary[] {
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
      const records = this.recordsFor(taskId).filter((record) => this.store.owns(record));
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
    const records = this.recordsFor(task.id).filter((record) => this.store.owns(record));
    const latest = records.toSorted(
      (a, b) =>
        b.receipt.acceptedAt.localeCompare(a.receipt.acceptedAt) || b.receipt.eventId.localeCompare(a.receipt.eventId),
    )[0];
    const binding = latest?.boundExecution;
    let execution: TaskActivity["execution"] = { state: "none" };
    if (latest && binding && this.matchesExecution(binding)) {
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
      observedAt: this.now().toISOString(),
      execution,
    };
  }

  acceptRule(
    input: DispatchInput,
    source: RuleSource,
    beforeCommit?: () => void,
    signal = this.abort.signal,
  ): Promise<DispatchReceipt> {
    return this.accept(DispatchInput.parse(input), RuleSource.parse(source), signal, beforeCommit);
  }

  readAcceptedRule(input: DispatchInput, source: RuleSource): DispatchReceipt | null {
    const record = this.store.read(eventIdOf(input.dispatchId))?.record;
    if (
      !record ||
      !this.store.owns(record) ||
      record.requestHash !== fingerprint({ input: DispatchInput.parse(input), source: RuleSource.parse(source) })
    )
      return null;
    return record.receipt;
  }

  readAcceptedAutomationSource(input: DispatchLookup, source: RuleSource): DispatchReceipt | null {
    const record = this.store.read(eventIdOf(input.dispatchId))?.record;
    if (!record) return null;
    if (
      !this.store.owns(record) ||
      record.receipt.taskId !== input.taskId ||
      fingerprint(record.snapshot.source) !== fingerprint(RuleSource.parse(source))
    )
      throw errors.idempotencyMismatch();
    return record.receipt;
  }

  readAcceptedFollowUp(raw: FollowUpInput): DispatchReceipt | null {
    const input = FollowUpDispatch.parse(raw);
    const { taskId, followUpId, scheduledFor } = input;
    const dispatchId = `follow-up-${fingerprint([taskId, followUpId])}`;
    const prior = this.store.read(eventIdOf(dispatchId))?.record;
    if (!prior) return null;
    const { source } = prior.snapshot;
    if (
      !this.store.owns(prior) ||
      source.kind !== "follow-up" ||
      source.scheduledFor !== scheduledFor ||
      prior.snapshot.inputRevision !== input.inputRevision ||
      prior.snapshot.inputHash !== input.inputHash
    )
      throw errors.idempotencyMismatch();
    return prior.receipt;
  }

  async acceptFollowUp(
    raw: FollowUpInput,
    beforeCommit?: () => void,
    callerSignal = this.abort.signal,
  ): Promise<DispatchReceipt> {
    const signal = AbortSignal.any([this.abort.signal, callerSignal]);
    signal.throwIfAborted();
    const input = FollowUpDispatch.parse(raw);
    const { taskId, followUpId, scheduledFor } = input;
    const dispatchId = `follow-up-${fingerprint([taskId, followUpId])}`;
    const prior = this.readAcceptedFollowUp(input);
    if (prior) return prior;
    if (Date.parse(scheduledFor) > this.now().getTime()) rejectDispatch("not_due", "尚未到达跟进时间");
    const task = this.tasks.readCurrent(taskId);
    const source = { kind: "follow-up", followUpId, scheduledFor } as const;
    const [summary] = this.summaries([{ taskId, inputRevision: task.inputRevision, inputHash: task.inputHash }]);
    if (summary?.state !== "dispatched") {
      return this.accept(
        {
          taskId,
          dispatchId,
          expectedVersion: task.version,
          inputHash: input.inputHash,
          inputRevision: input.inputRevision,
        },
        source,
        signal,
        beforeCommit,
      );
    }
    return this.tasks.withTaskWrite(taskId, async () => {
      signal.throwIfAborted();
      const replay = this.readAcceptedFollowUp(input);
      if (replay) return replay;
      this.store.assertNewDispatchSafe();
      const current = this.tasks.readCurrent(taskId);
      if (current.status !== "open" || current.type !== "agent") rejectDispatch("task_unavailable", "当前任务无法跟进");
      if (!sameInput(current, input)) rejectDispatch("stale_input", "任务输入已变化");
      if (!isTaskAvailable(current.availableAt, this.now())) rejectDispatch("not_due", "尚未到达最早派遣时间");
      const records = this.recordsFor(taskId);
      const parent = records
        .filter(
          ({ boundExecution, snapshot }) =>
            boundExecution && sameInput(current, snapshot) && this.matchesExecution(boundExecution),
        )
        .sort((a, b) => b.receipt.acceptedAt.localeCompare(a.receipt.acceptedAt))[0];
      if (!parent?.boundExecution) rejectDispatch("target_unavailable", "无法确认原任务的会话");
      this.assertContinuationSlot(current, records, parent.receipt.dispatchId);
      return (
        await this.saveContinuation(
          current,
          parent,
          { ...source, parent: parent.boundExecution },
          dispatchId,
          selectedInput(current, current.body, []),
          beforeCommit,
        )
      ).receipt;
    });
  }

  async accept(
    input: DispatchInput,
    source: DispatchSource,
    callerSignal = this.abort.signal,
    beforeCommit?: () => void,
  ): Promise<DispatchReceipt> {
    const eventId = eventIdOf(input.dispatchId);
    const requestHash = fingerprint({ input, source });
    const signal = AbortSignal.any([callerSignal, this.abort.signal]);
    return this.acceptance.run(eventId, () =>
      this.withTargetPreflight(input.taskId, signal, async (checkTargets) => {
        signal.throwIfAborted();
        const prior = this.store.read(eventId);
        if (prior) {
          const legacyToolIntent =
            source.kind === "tool" &&
            prior.record.snapshot.source.kind === "tool" &&
            prior.record.snapshot.source.owner === undefined &&
            prior.record.requestHash === fingerprint({ input, source: { kind: "tool" } });
          if (legacyToolIntent) throw new HuhuError("RUN_UNKNOWN", "旧派遣缺少可核实的外部会话归属");
          if (prior.record.requestHash !== requestHash) throw errors.idempotencyMismatch();
          return prior.record.receipt;
        }
        this.store.assertNewDispatchSafe();
        const task = this.tasks.readCurrent(input.taskId);
        const acceptedAt = this.now();
        if ((input.newRound || input.context) && source.kind !== "desktop")
          throw errors.permissionDenied("在工作台选取上下文或明确开始新轮次");
        const { outcomes } = this.receipts.history(task.id, this.matchesExecution, this.onError);
        const priorRuns = this.recordsFor(task.id);
        const existing = priorRuns.find((record) => holdsRun(record, outcomes));
        if (existing) rejectDispatch("task_occupied", "该任务已有待派或活动运行", existing.receipt);
        if (task.mcpAuthorization && source.kind === "desktop" && task.version !== input.expectedVersion)
          throw errors.versionConflict(task.version);
        if (!sameInput(task, input)) rejectDispatch("stale_input", "任务输入或执行配置已变化，请重新读取任务");
        const blocker = this.firstDispatchBlocker(task);
        if (blocker) rejectDispatch("task_unavailable", blocker);
        const execution = this.dispatchable(task);
        if (!execution) rejectDispatch("task_unavailable", "只有配置齐全且未完成的 Agent 任务可以派遣");
        const summary = this.summarize(input, priorRuns, outcomes);
        if (
          !input.newRound &&
          (summary.state === "dispatched" ||
            summary.state === "unknown" ||
            (summary.state === "not_delivered" && source.kind === "automation"))
        ) {
          rejectDispatch("task_already_submitted", "当前输入已有派遣记录，请从原记录重试或明确开始新轮次");
        }
        const early = !isTaskAvailable(task.availableAt, acceptedAt);
        if (early && (source.kind !== "desktop" || input.allowEarly !== true))
          rejectDispatch("not_due", "尚未到最早派遣时间");
        if (source.kind === "automation") {
          if (source.notBefore && Date.parse(source.notBefore) > acceptedAt.getTime())
            rejectDispatch("not_due", "派遣时刻尚未到达");
          if (source.expiresAt && Date.parse(source.expiresAt) <= acceptedAt.getTime())
            rejectDispatch("expired", "派遣窗口已结束");
        }
        const parent = input.newRound
          ? priorRuns
              .filter(
                (record) =>
                  this.store.owns(record) && record.receipt.state === "running" && executionEnded(record, outcomes),
              )
              .sort(
                (a, b) =>
                  b.receipt.acceptedAt.localeCompare(a.receipt.acceptedAt) ||
                  b.receipt.runId.localeCompare(a.receipt.runId),
              )[0]
          : undefined;
        if (input.newRound && (!parent || execution.target?.mode !== "new"))
          throw errors.invalidInput("新轮次需要已结束的执行和新会话目标");
        const snapshot: DispatchSnapshot = {
          taskId: task.id,
          expectedVersion: input.expectedVersion,
          taskVersion: task.version,
          inputRevision: task.inputRevision,
          inputHash: task.inputHash,
          body: task.body,
          execution,
          ...(source.kind !== "tool" && task.mcpAuthorization && { mcpAuthorization: task.mcpAuthorization }),
          references: task.references.filter((ref) => ref.from === "task").map((ref) => ref.path),
          source,
          ...(input.allowEarly !== undefined && { allowEarly: input.allowEarly }),
          ...(input.newRound && { newRound: input.newRound }),
          ...(parent && { previousRunId: parent.receipt.runId }),
          ...(input.context && { context: this.freezeContext(task, input.context) }),
        };
        const text = dispatchSnapshotText(snapshot);
        if (snapshot.context && !AgentDispatchInputSchema.shape.input.safeParse(text).success)
          throw errors.invalidInput("任务与所选上下文超出可派遣输入范围");
        const targets = execution.target?.mode === "existing" ? [{ execution, body: text }] : [];
        if (!checkTargets(task, targets)) return targets;
        const receipt: DispatchReceipt = {
          taskId: task.id,
          dispatchId: input.dispatchId,
          eventId,
          runId: newId("run", acceptedAt.getTime()),
          attempt: 1,
          acceptedAt: acceptedAt.toISOString(),
          state: "pending",
          reason: null,
          cancelRequested: false,
          ...(parent && { parentRunId: parent.receipt.runId }),
          ...(early && task.availableAt && { overriddenAvailableAt: task.availableAt }),
        };
        // 只要求旧版本的执行输入仍一致。评论或不参与执行的字段可在新文件版本上受理。
        return (
          await this.store.create(
            {
              receipt,
              requestHash,
              snapshot,
              snapshotHash: fingerprint(snapshot),
              claim: null,
              startedAt: null,
              finishedAt: null,
            },
            () => {
              signal.throwIfAborted();
              beforeCommit?.();
              const current = this.tasks.readCurrent(input.taskId);
              const issue = this.firstDispatchBlocker(current);
              if (issue) rejectDispatch("task_unavailable", issue);
              if (!sameInput(current, input)) rejectDispatch("stale_input", "任务输入或执行配置已变化，请重新读取任务");
              checkTargets(current, targets);
              const now = this.now();
              if (!maySend(current, receipt, now)) rejectDispatch("not_due", "尚未到最早派遣时间");
              if (source.kind === "automation" && source.expiresAt && Date.parse(source.expiresAt) <= now.getTime())
                rejectDispatch("expired", "派遣窗口已结束");
            },
          )
        ).receipt;
      }),
    );
  }

  private async withTargetPreflight(
    taskId: string,
    signal: AbortSignal,
    admit: (
      checkTargets: (task: TaskDto, targets: TaskTargetRequest[]) => boolean,
    ) => Promise<DispatchReceipt | TaskTargetRequest[]>,
  ): Promise<DispatchReceipt> {
    let identity: string | undefined;
    let evidence: TaskTargetEligibility[] | undefined;
    const attempt = () =>
      this.tasks.dependencies.withWrite(() =>
        this.tasks.withTaskWrite(taskId, () =>
          admit((task, targets) => {
            if (!targets.length && identity === undefined) return true;
            const workspaceRevisions = targets.map(({ execution }) =>
              execution.spaceId ? this.workspaceRevision?.(execution.spaceId) : undefined,
            );
            const current = fingerprint([task.inputRevision, task.inputHash, targets, workspaceRevisions]);
            if (!evidence) {
              identity = current;
              return false;
            }
            if (current !== identity) rejectDispatch("stale_input", "任务输入或执行目标已变化，请重新读取任务");
            for (const [index] of targets.entries()) {
              const result = evidence[index] ?? { state: "unsupported" };
              if (result.state === "unavailable")
                rejectDispatch("target_unavailable", dispatchTargetReason(result.reason));
              if (result.state === "unsupported")
                rejectDispatch("target_unsupported", dispatchTargetReason(result.reason));
            }
            return true;
          }),
        ),
      );
    const first = await attempt();
    if (!Array.isArray(first)) return first;
    // Both graph and task write queues are released during target discovery.
    evidence = (await this.executor?.targetEligibility?.(first, signal, taskId)) ?? [];
    signal.throwIfAborted();
    const second = await attempt();
    if (Array.isArray(second)) throw new Error("会话预检未完成");
    return second;
  }

  private freezeContext(
    task: TaskDto,
    selection: NonNullable<DispatchInput["context"]>,
  ): NonNullable<DispatchSnapshot["context"]> {
    const { messageIds, artifacts } = selection;
    const selectedIds = new Set(messageIds);
    if (selectedIds.size !== messageIds.length || new Set(artifacts.map(({ path }) => path)).size !== artifacts.length)
      throw errors.invalidInput("上下文中有重复的消息或产物");
    const messages = messageIds.map((id) => {
      const comment = task.comments.find((item) => item.id === id);
      if (!comment || comment.body.length > 8_000) throw errors.invalidInput("所选消息不存在或超过 8000 字符");
      return { id, body: comment.body };
    });
    const referenced = new Set(
      task.references
        .filter((ref) => ref.kind === "file" && (ref.from === "task" || selectedIds.has(ref.from)))
        .map(({ path }) => path),
    );
    return {
      messages,
      artifacts: artifacts.map(({ path, expectedVersion }) => {
        if (!referenced.has(path) || !/\.(md|markdown|txt)$/i.test(path))
          throw errors.invalidInput("只能选取任务正文或所选消息关联的文本产物");
        const current = this.readArtifact?.(path);
        if (!current) throw errors.invalidInput("所选产物不存在或超出读取范围");
        if (expectedVersion !== undefined && expectedVersion !== current.version)
          throw errors.versionConflict(current.version);
        return { path, ...current, ...(expectedVersion !== undefined && { expectedVersion }) };
      }),
    };
  }

  async retry(input: RetryDispatch, signal: AbortSignal): Promise<DispatchReceipt> {
    const activeSignal = AbortSignal.any([signal, this.abort.signal]);
    return this.withTargetPreflight(input.taskId, activeSignal, async (checkTargets) => {
      activeSignal.throwIfAborted();
      const dispatchId = retryDispatchId(input.dispatchId);
      const eventId = eventIdOf(dispatchId);
      const requestHash = fingerprint(input);
      const replay = () => {
        const retry = this.store.read(eventId)?.record;
        if (!retry) return undefined;
        if (!this.store.owns(retry)) rejectDispatch(this.store.ownerIssue(retry), "只能查询异机重试记录");
        if (retry.requestHash !== requestHash) throw errors.idempotencyMismatch();
        return retry.receipt;
      };
      const previous = replay();
      if (previous) return previous;

      this.store.assertNewDispatchSafe();
      const task = this.tasks.readCurrent(input.taskId);
      const { record } = this.lookup(input);
      const { receipt, snapshot, snapshotHash, agentTarget, boundExecution } = record;
      if (
        !this.retryEvidence(
          record,
          () =>
            !!boundExecution && this.matchesExecution(boundExecution) && this.receipts.confirmedFailure(boundExecution),
        )
      ) {
        throw new HuhuError("RUN_UNKNOWN", "尚未证实原执行失败并结束");
      }
      const issue = this.retryTaskIssue(task, record, agentTarget);
      if (issue) rejectDispatch("task_unavailable", issue);
      const { outcomes } = this.receipts.history(task.id, this.matchesExecution, this.onError);
      if (this.recordsFor(task.id).some((item) => holdsRun(item, outcomes)))
        rejectDispatch("task_occupied", "该任务已有待派或活动运行");
      if (
        this.replies
          .list(task.id, this.matchesExecution)
          .some((reply) => reply.runId === receipt.runId && ["pending", "sending", "unknown"].includes(reply.status))
      ) {
        rejectDispatch("task_occupied", "原执行还有未决的回答意图");
      }
      const targets: TaskTargetRequest[] = [];
      if (this.definitelyUnsent(record)) {
        if (snapshot.execution.target?.mode === "existing")
          targets.push({ execution: snapshot.execution, body: dispatchSnapshotText(snapshot) });
        if (
          task.execution?.target?.mode === "existing" &&
          fingerprint(task.execution) !== fingerprint(snapshot.execution)
        )
          targets.push({ execution: task.execution, body: task.body });
      }
      if (!checkTargets(task, targets)) return targets;
      const now = this.now();
      if (!isTaskAvailable(task.availableAt, now)) rejectDispatch("not_due", "尚未到最早派遣时间");
      const next: DispatchReceipt = {
        taskId: task.id,
        dispatchId,
        eventId,
        runId: receipt.runId,
        attempt: receipt.attempt + 1,
        acceptedAt: now.toISOString(),
        state: "pending",
        reason: null,
        cancelRequested: false,
        ...(receipt.parentRunId && { parentRunId: receipt.parentRunId }),
      };
      try {
        const retryOf = { intent: input, taskInput: { inputHash: task.inputHash, inputRevision: task.inputRevision } };
        return (
          await this.store.create(
            {
              receipt: next,
              retryOf,
              requestHash,
              snapshot,
              snapshotHash,
              ...(agentTarget && { agentTarget }),
              claim: null,
              startedAt: null,
              finishedAt: null,
            },
            () => {
              activeSignal.throwIfAborted();
              const current = this.tasks.readCurrent(task.id);
              const blocker = this.retryTaskIssue(current, record, agentTarget);
              if (blocker) rejectDispatch("task_unavailable", blocker);
              if (!sameInput(current, retryOf.taskInput))
                rejectDispatch("stale_input", "任务输入或执行配置已变化，请重新读取任务");
              checkTargets(current, targets);
              if (!maySend(current, next, this.now())) rejectDispatch("not_due", "尚未到最早派遣时间");
            },
          )
        ).receipt;
      } catch (error) {
        if (!isHuhuError(error) || error.code !== "NAME_CONFLICT") throw error;
        const concurrent = replay();
        if (!concurrent) throw error;
        return concurrent;
      }
    });
  }

  private retryTaskOpen(task: TaskDto): boolean {
    return !task.readOnly && task.type === "agent" && task.status !== "completed" && task.problems.length === 0;
  }

  private definitelyUnsent(record: DispatchRecord): boolean {
    const { receipt, boundExecution } = record;
    return (
      !boundExecution &&
      receipt.state === "blocked" &&
      (receipt.reason === "target_unavailable" || receipt.reason === "target_unsupported")
    );
  }

  private retryTaskIssue(
    task: TaskDto,
    original: DispatchRecord,
    target?: TaskDispatchWork["agentTarget"],
  ): string | undefined {
    if (task.recoveryProblem) return task.recoveryProblem;
    if (original.snapshot.execution.spaceId?.startsWith("space-task")) {
      if (task.execution?.spaceId !== original.snapshot.execution.spaceId) return "原任务临时目录授权已解除";
      const issue = this.configurationIssue?.(original.snapshot.execution, target, task.id);
      if (issue) return issue;
    }
    if (this.definitelyUnsent(original))
      return this.firstDispatchBlocker(task) ?? this.configurationIssue?.(original.snapshot.execution, target, task.id);
    if (!this.retryTaskOpen(task)) return "当前任务无法重试";
  }

  private retryEvidence(record: DispatchRecord, confirmedFailure: () => boolean): boolean {
    if (!this.store.owns(record) || (record.claim !== null && record.claim.machineId !== this.machineId)) return false;
    const { receipt, boundExecution, stop } = record;
    if (this.definitelyUnsent(record)) return true;
    if (
      receipt.state !== "running" ||
      !boundExecution ||
      (stop && ["pending", "sending", "unknown"].includes(stop.status))
    )
      return false;
    return confirmedFailure();
  }

  private retryOriginal(record: OwnedRecord): DispatchRecord | undefined {
    return record.retryOf && this.lookup(record.retryOf.intent).record;
  }

  private retrySourceSafe(record: OwnedRecord, prior = this.retryOriginal(record)): boolean {
    if (!prior) return true;
    const { receipt, boundExecution } = prior;
    if (
      receipt.runId !== record.receipt.runId ||
      receipt.attempt + 1 !== record.receipt.attempt ||
      prior.snapshotHash !== record.snapshotHash
    )
      return false;
    return this.retryEvidence(
      prior,
      () => !!boundExecution && this.matchesExecution(boundExecution) && this.receipts.confirmedFailure(boundExecution),
    );
  }

  read(input: DispatchLookup, toolOwner?: string): DispatchReceipt {
    const { record } = this.lookup(input);
    if (toolOwner !== undefined) this.tasks.readCurrent(input.taskId);
    if (!this.visibleDispatch(record, toolOwner)) throw errors.notFound("没有这条任务派遣记录");
    return this.dispatchView(record);
  }

  list(taskId: string, toolOwner?: string): TaskDispatchView[] {
    const task = this.tasks.read(taskId);
    const records = this.recordsFor(taskId);
    const { outcomes } = this.receipts.history(taskId, this.matchesExecution, this.onError);
    const retryTask = this.retryTaskOpen(task) && !records.some((record) => holdsRun(record, outcomes));
    const superseded = new Set(records.flatMap(({ retryOf }) => (retryOf ? [retryOf.intent.dispatchId] : [])));
    return records
      .filter((record) => this.visibleDispatch(record, toolOwner))
      .map((record) => {
        const view = this.viewWithSession(record, toolOwner);
        if (superseded.has(record.receipt.dispatchId)) return { ...view, superseded: true as const };
        if (
          toolOwner === undefined &&
          retryTask &&
          this.retryEvidence(record, () => outcomes.get(view.dispatchId)?.state === "failed") &&
          !this.retryTaskIssue(task, record, record.agentTarget)
        ) {
          return { ...view, canRetry: true as const };
        }
        return view;
      })
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt) || b.runId.localeCompare(a.runId));
  }

  recent(limit: number, toolOwner?: string): RecentTaskRun[] {
    const records = this.store
      .list()
      .filter(
        (record) =>
          this.visibleDispatch(record, toolOwner) &&
          (toolOwner === undefined || this.task(record.receipt.taskId) !== null),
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
        task = { title: this.task(taskId)?.title ?? taskId, runs: new Map(runs.map((run) => [run.id, run])) };
        tasks.set(taskId, task);
      }
      return {
        dispatch: this.viewWithSession(record, toolOwner),
        run: task.runs.get(runId) ?? null,
        title: task.title,
      };
    });
  }

  private visibleDispatch(record: DispatchRecord, toolOwner?: string): boolean {
    if (toolOwner === undefined) return true;
    if (!this.store.owns(record)) return false;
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
      boundExecution && spaceId && this.matchesExecution(boundExecution)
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

  private dispatchView(record: DispatchRecord): DispatchReceipt {
    if (holdsTask(record.receipt) && record.claim && record.claim.machineId !== this.machineId)
      return { ...record.receipt, reason: "foreign_machine" };
    return record.receipt;
  }

  resumeAbandoned(key: { taskId: string; runId: string; attempt: number; dispatchId: string }): boolean {
    const record = this.store.read(eventIdOf(key.dispatchId))?.record;
    if (
      !record ||
      !this.store.owns(record) ||
      record.claim?.machineId !== this.machineId ||
      record.agentTarget?.mode !== "resume" ||
      record.boundExecution
    )
      return false;
    const { receipt } = record;
    return (
      receipt.taskId === key.taskId &&
      receipt.runId === key.runId &&
      receipt.attempt === key.attempt &&
      receipt.dispatchId === key.dispatchId &&
      !holdsTask(receipt)
    );
  }

  async cancel(input: DispatchLookup, toolOwner?: string): Promise<DispatchReceipt> {
    return this.tasks.withTaskWrite(input.taskId, async () => {
      this.abort.signal.throwIfAborted();
      const { record, version } = this.lookup(input);
      if (toolOwner !== undefined) this.tasks.readCurrent(input.taskId);
      if (!this.visibleDispatch(record, toolOwner)) throw errors.notFound("没有这条任务派遣记录");
      const { receipt } = record;
      if (receipt.cancelRequested || !holdsTask(receipt)) return receipt;
      if (!this.store.owns(record)) rejectDispatch(this.store.ownerIssue(record), "该派遣记录只能作为历史查看");
      const canCancel =
        receipt.state === "pending" || (receipt.state === "claimed" && record.claim?.machineId === this.machineId);
      const next = { ...receipt, cancelRequested: true };
      if (canCancel) {
        next.state = "cancelled";
        next.reason = null;
      }
      return (
        await this.store.write(
          { ...record, receipt: next, finishedAt: canCancel ? this.now().toISOString() : null },
          version,
        )
      ).receipt;
    });
  }

  wakeAfterReceipt(): void {
    this.receiptCheckQueued = true;
    this.scheduleReceiptCheck();
  }

  startRecovery(delay: number, automationRecovery?: { hasPending(): boolean; resume(): Promise<void> }): void {
    this.recoveryDelay = delay;
    if (automationRecovery) this.automationRecovery = automationRecovery;
    this.wakeAfterReceipt();
  }

  private scheduleRecovery(): void {
    if (
      this.recoveryDelay === undefined ||
      this.recoveryTimer ||
      this.abort.signal.aborted ||
      !(
        this.store.hasActive() ||
        this.receipts.hasPending() ||
        this.replies.hasPending() ||
        this.automationRecovery?.hasPending()
      )
    )
      return;
    // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 仅在原派遣或回执尚待核对时重试，随恢复服务关闭。
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = undefined;
      void this.check();
    }, this.recoveryDelay);
    this.recoveryTimer.unref();
  }

  private scheduleReceiptCheck(): void {
    if (
      this.recoveryDelay === undefined ||
      !this.receiptCheckQueued ||
      this.receiptCheckImmediate ||
      this.checking ||
      this.abort.signal.aborted
    )
      return;
    // The receipt ACK can return before replay reads the inbox synchronously.
    this.receiptCheckImmediate = setImmediate(() => {
      this.receiptCheckImmediate = undefined;
      if (this.receiptCheckQueued) void this.check();
    });
  }

  /** 受理成功后与重开都走相同的领取路径。 */
  async check(): Promise<void> {
    if (this.store.readOnly || this.checking || this.abort.signal.aborted) return;
    clearTimeout(this.recoveryTimer);
    this.recoveryTimer = undefined;
    this.checking = true;
    this.receiptCheckQueued = false;
    try {
      const onError = (error: unknown) => this.onError?.(error);
      await this.automationRecovery?.resume().catch(onError);
      const snapshot: ReceiptSnapshot = new Map();
      for (const dispatchId of this.receipts.changedDispatches(onError)) {
        try {
          this.store.reactivate(dispatchId);
        } catch (error) {
          onError(error);
        }
      }
      await this.receipts.replay(this.tasks, this.matchesExecution, this.abort.signal, onError, snapshot);
      const records = this.store.active(onError);
      const owned = records.filter((record): record is OwnedRecord => this.store.owns(record));
      const events = records
        .filter(({ receipt }) => holdsTask(receipt))
        .sort(
          (a, b) =>
            a.receipt.acceptedAt.localeCompare(b.receipt.acceptedAt) ||
            a.receipt.eventId.localeCompare(b.receipt.eventId),
        );
      const { occupancy, refreshReplies } = this.schedulingOccupancy(owned, snapshot);
      const budgetReady = this.refreshResources(owned, occupancy);
      const takeActive = ({ receipt }: DispatchRecord) =>
        !this.budget || (budgetReady && this.budget.claim("active", receipt.eventId));
      const slots: RuleSlots = new Map();
      for (const event of owned) this.updateRuleSlots(slots, event, occupancy);
      const replayed = new Set<string>();
      await this.replies.replay(
        this.matchesExecution,
        this.replyAvailability,
        (execution) => {
          const stored = this.store.read(eventIdOf(execution.dispatchId));
          if (!stored || !this.takeRuleSlot(slots, stored.record) || !takeActive(stored.record)) return false;
          replayed.add(execution.taskId);
          return true;
        },
        this.abort.signal,
        this.onError,
      );
      for (const taskId of replayed) refreshReplies(taskId);
      for (const event of events) {
        if (this.abort.signal.aborted) break;
        try {
          await this.advance(event, slots, takeActive);
          if (
            this.store.owns(event) &&
            event.receipt.state === "running" &&
            !["pending", "sending", "unknown"].includes(event.stop?.status ?? "") &&
            occupancy(event) === "none"
          ) {
            this.store.retire(event.receipt.eventId);
          }
        } catch (error) {
          if (!this.abort.signal.aborted) this.onError?.(error);
        } finally {
          if (event.snapshot.source.kind === "automation") {
            const latest = this.store.read(event.receipt.eventId);
            if (latest && this.store.owns(latest.record)) this.updateRuleSlots(slots, latest.record, occupancy);
          }
        }
      }
    } catch (error) {
      this.onError?.(error);
    } finally {
      this.checking = false;
      this.scheduleReceiptCheck();
      this.scheduleRecovery();
    }
  }

  private refreshResources(records: OwnedRecord[], occupancy: (record: OwnedRecord) => Occupancy): boolean {
    const counts = noBacklog();
    const held = new Set<string>();
    const released = new Set(this.store.releasedReservations());
    for (const record of records) {
      const { receipt, stop } = record;
      if (receipt.state === "pending" || receipt.state === "claimed") {
        counts.pending++;
        counts.oldestPendingAt = earlier(counts.oldestPendingAt, receipt.acceptedAt);
      }
      if (receipt.state === "unknown" || (receipt.state === "running" && stop?.status === "unknown")) {
        counts.unknown++;
        counts.oldestUnknownAt = earlier(
          counts.oldestUnknownAt,
          stop?.status === "unknown" ? stop.updatedAt : receipt.acceptedAt,
        );
      }
      const occupied = occupancy(record);
      if (occupied === "active" && receipt.state !== "claimed") held.add(receipt.eventId);
      else released.add(receipt.eventId);
      if (typeof occupied === "object") {
        counts.waitingNative++;
        counts.oldestNativeWaitAt = earlier(counts.oldestNativeWaitAt, occupied.waitingSince);
      }
    }
    counts.active = held.size;
    this.resourceCounts = counts;
    const synced = this.budget?.sync("active", held, released) ?? true;
    if (synced) this.store.acknowledgeReleased();
    return synced;
  }

  private updateRuleSlots(slots: RuleSlots, record: OwnedRecord, occupancy: (record: OwnedRecord) => Occupancy): void {
    const { source } = record.snapshot;
    if (source.kind !== "automation") return;
    const active = slots.get(source.ruleId) ?? new Set<string>();
    const { eventId } = record.receipt;
    if (occupancy(record) === "active") active.add(eventId);
    else active.delete(eventId);
    slots.set(source.ruleId, active);
  }

  private schedulingOccupancy(records: OwnedRecord[], snapshot: ReceiptSnapshot) {
    const bindings = new Map<string, string>();
    for (const { receipt, claim, boundExecution } of records) {
      if (receipt.state === "running" && claim?.machineId === this.machineId && boundExecution)
        bindings.set(receipt.dispatchId, fingerprint(boundExecution));
    }
    const matches = (execution: ExecutionBinding) => bindings.get(execution.dispatchId) === fingerprint(execution);
    const { outcomes, nativeWaits } = this.receipts.schedulingHistory(
      bindings,
      (error) => this.onError?.(error),
      snapshot,
    );
    const repliesByTask = new Map<string, ReturnType<TaskNativeReplies["list"]>>();
    const occupancy = ({ receipt, stop }: OwnedRecord): Occupancy => {
      const { state, taskId, runId, dispatchId } = receipt;
      if (state === "claimed" || state === "sending" || state === "unknown") return "active";
      if (
        state !== "running" ||
        stop?.status === "stopped" ||
        stop?.status === "completed" ||
        outcomes.get(dispatchId)?.finishedAt
      )
        return "none";
      const waits = nativeWaits.get(dispatchId);
      if (stop?.status === "unknown" || !waits?.length) return "active";
      try {
        let replies = repliesByTask.get(taskId);
        if (!replies) {
          replies = this.replies.list(taskId, matches);
          repliesByTask.set(taskId, replies);
        }
        if (
          waits.some((question) =>
            replies.some(
              (reply) =>
                reply.runId === runId &&
                reply.requestId === question.requestId &&
                reply.requestVersion === question.requestVersion &&
                ["sending", "unknown", "accepted"].includes(reply.status),
            ),
          )
        )
          return "active";
        return { waitingSince: waits.reduce((oldest, question) => earlier(oldest, question.at), waits[0]!.at) };
      } catch (error) {
        this.onError?.(error);
        return "active";
      }
    };
    return { occupancy, refreshReplies: (taskId: string) => repliesByTask.delete(taskId) };
  }

  private takeRuleSlot(slots: RuleSlots, record: DispatchRecord): boolean {
    const { source } = record.snapshot;
    if (source.kind !== "automation") return true;
    const active = slots.get(source.ruleId) ?? new Set<string>();
    const { eventId } = record.receipt;
    if (source.maxConcurrent !== undefined && !active.has(eventId) && active.size >= source.maxConcurrent) return false;
    active.add(eventId);
    slots.set(source.ruleId, active);
    return true;
  }

  private lookup(input: DispatchLookup) {
    const stored = this.store.read(eventIdOf(input.dispatchId));
    if (!stored || stored.record.receipt.taskId !== input.taskId) throw errors.notFound("没有这条任务派遣记录");
    return stored;
  }

  private current(event: OwnedRecord) {
    const { record, version } = this.lookup(event.receipt);
    if (
      !this.store.owns(record) ||
      record.identityHash !== event.identityHash ||
      (record.claim && record.claim.machineId !== this.machineId)
    )
      return null;
    return { record, version };
  }

  private dispatchable(task: TaskDto): DispatchSnapshot["execution"] | null {
    const config = task.execution;
    if (!config || this.firstDispatchBlocker(task)) return null;
    return { ...config, target: config.target ?? { mode: "new" } };
  }

  private firstDispatchBlocker(task: TaskDto, target?: TaskDispatchWork["agentTarget"]): string | undefined {
    return (
      agentDispatchBlocker(task) ??
      (task.execution ? this.configurationIssue?.(task.execution, target, task.id) : undefined)
    );
  }

  private task(taskId: string, mode: "read" | "verify" = "read"): TaskDto | null {
    try {
      return mode === "verify" ? this.tasks.readCurrent(taskId) : this.tasks.read(taskId);
    } catch (error) {
      if (isHuhuError(error) && error.code === "NOT_FOUND") return null;
      throw error;
    }
  }

  private continuation(source: ContinuationSource): "ready" | "waiting" | "stale" {
    const { parent } = source;
    if (!this.matchesExecution(parent)) return "stale";
    const route = this.replyAvailability(parent);
    if (route === "closed") return "stale";
    if (route === "stopping") return "waiting";
    if (source.kind === "reply") {
      const question = this.receipts.question(parent.taskId, parent.runId, source.requestId, this.matchesExecution);
      if (
        question?.receipt.payload.mode !== "normal" ||
        question.view.status !== "awaiting" ||
        question.view.requestVersion !== source.requestVersion ||
        fingerprint(question.receipt.execution) !== fingerprint(parent)
      )
        return "stale";
    }
    const { outcomes } = this.receipts.history(parent.taskId, this.matchesExecution, this.onError);
    return outcomes.get(parent.dispatchId)?.finishedAt ? "ready" : "waiting";
  }

  private async projectContinuation(record: OwnedRecord, source: ContinuationSource): Promise<void> {
    const { receipt } = record;
    try {
      await this.tasks.addComment(receipt.taskId, {
        id: receipt.dispatchId,
        at: receipt.acceptedAt,
        ...(source.kind === "follow-up"
          ? { source: "system" as const }
          : responseCommentActor(source.actor, source.kind === "supplement" && source.toolOwner !== undefined)),
        run: source.parent.runId,
        session: source.parent.sessionBinding.sessionId,
        ...(source.kind === "reply"
          ? { ask: source.requestId, event: "answer", body: source.answer }
          : source.kind === "supplement"
            ? { event: "supplement", body: record.snapshot.body }
            : { event: "follow-up", body: "按计划跟进" }),
      });
    } catch (error) {
      if (!isHuhuError(error) || error.code !== "NOT_FOUND") throw error;
    }
  }

  private async advance(
    event: DispatchRecord,
    slots: RuleSlots,
    takeActive: (record: DispatchRecord) => boolean,
  ): Promise<void> {
    if (!this.store.owns(event)) return;
    const current = this.current(event);
    if (!current) return;
    const { record } = current;
    const { receipt, snapshot, snapshotHash, agentTarget } = record;
    const signal = this.abort.signal;
    const executor = this.executor;
    if (receipt.state === "running") {
      await this.linkTask(record);
      await this.advanceStop(record);
      return;
    }
    const work: TaskDispatchWork = {
      eventId: receipt.eventId,
      dispatchId: receipt.dispatchId,
      runId: receipt.runId,
      attempt: receipt.attempt,
      snapshot,
      snapshotHash,
      ...(agentTarget && { agentTarget }),
    };
    if (receipt.state === "pending" || receipt.state === "claimed") {
      if (!record.retryOf && hasParent(snapshot.source)) await this.projectContinuation(record, snapshot.source);
      // 重开后先检查原快照有效性，过期或已关闭的任务不做目标预检。
      if (!(await this.prepare(record, "check")) || !executor) return;
      const next = this.current(record)?.record.receipt.state;
      if (signal.aborted || (next !== "pending" && next !== "claimed")) return;
      if (!this.takeRuleSlot(slots, record)) {
        await this.prepare(record, "busy");
        return;
      }
      const ready = await executor.ready(work, signal);
      if (!(await this.prepare(record, ready))) return;
      const prepared =
        !work.agentTarget && typeof ready === "object" && "target" in ready
          ? { ...work, agentTarget: ready.target }
          : work;
      if (!takeActive(record)) {
        await this.prepare(record, "busy");
        return;
      }
      if (prepared.agentTarget?.mode === "resume" && executor.prepareResume) {
        const nativeReady = await executor.prepareResume(prepared, signal);
        if (!(await this.prepare(record, nativeReady))) return;
      }
      // claimed 独立落盘。进程在此中断时，可以证明尚未开始派遣。
      const delivery = await this.beginSending(record, () => executor.dispatch(prepared, signal));
      if (delivery) await this.finishSending(record, () => delivery.result);
      return;
    }
    if (executor && (receipt.state === "sending" || receipt.state === "unknown"))
      await this.finishSending(record, () => executor.inspect(work, signal));
  }

  private async advanceStop(record: OwnedRecord): Promise<void> {
    const { stop, boundExecution: execution, receipt } = record;
    const signal = this.abort.signal;
    if (!stop || !execution || signal.aborted) return;
    const send = stop.status === "pending";
    if (!send && stop.status !== "sending" && stop.status !== "unknown") return;
    const executor = this.executor;
    const started = send
      ? await this.writeStop(record, stop.status, () => {
          const { outcomes } = this.receipts.history(receipt.taskId, this.matchesExecution, this.onError);
          if (outcomes.get(receipt.dispatchId)?.finishedAt) return "completed";
          return executor?.stop ? "sending" : "unsupported";
        })
      : stop.status;
    if (signal.aborted || (started !== "sending" && started !== "unknown")) return;
    let status: NativeStopStatus = "unknown";
    try {
      const request = { execution, stopId: stop.stopId };
      const operation = send ? executor?.stop : executor?.inspectStop;
      if (operation) status = await operation(request, signal);
    } catch {
      // Reopen and inspect the original intent when the transport cannot prove its result.
    }
    await this.writeStop(record, started, () => status);
  }

  private writeStop(
    record: OwnedRecord,
    previous: StopRecord["status"],
    decide: () => StopRecord["status"],
  ): Promise<StopRecord["status"] | undefined> {
    return this.tasks.withTaskWrite(record.receipt.taskId, async () => {
      if (this.abort.signal.aborted) return;
      const current = this.current(record);
      const stop = current?.record.stop;
      if (!current || !stop || stop.stopId !== record.stop?.stopId || stop.status !== previous) return;
      const status = decide();
      if (status !== stop.status)
        await this.store.write(
          { ...current.record, stop: { ...stop, status, updatedAt: this.now().toISOString() } },
          current.version,
        );
      return status;
    });
  }

  private async prepare(event: OwnedRecord, readiness: "check" | TaskDispatchReadiness): Promise<boolean> {
    const { taskId } = event.receipt;
    return this.tasks.dependencies.withWrite(() =>
      this.tasks.withTaskWrite(taskId, async () => {
        if (this.abort.signal.aborted) return false;
        const current = this.current(event);
        if (!current) return false;
        const { record, version } = current;
        const { receipt, snapshot } = record;
        if (receipt.state !== "pending" && receipt.state !== "claimed") return false;
        const task = this.task(taskId, "verify");
        const now = this.now();
        const source = snapshot.source;
        const continuation = !record.retryOf && hasParent(source) ? this.continuation(source) : null;
        const validateInput = continuation === null || source.kind === "follow-up";
        const next = { ...receipt };
        let claim = record.claim;
        let agentTarget = record.agentTarget;
        const state = typeof readiness === "object" ? readiness.state : readiness;
        if (receipt.cancelRequested) Object.assign(next, { state: "cancelled", reason: null });
        else if (!this.scheduleAllows(record))
          Object.assign(next, { state: "stale_input", reason: "waiting_schedule" });
        else if (
          !record.retryOf &&
          source.kind === "automation" &&
          source.expiresAt &&
          Date.parse(source.expiresAt) <= now.getTime()
        )
          Object.assign(next, { state: "expired", reason: null });
        else if (task?.status === "completed") Object.assign(next, { state: "cancelled", reason: "task_closed" });
        else if (
          continuation === "stale" ||
          (validateInput && task && !sameInput(task, record.retryOf?.taskInput ?? snapshot))
        )
          Object.assign(next, { state: "stale_input", reason: null, detail: "任务输入或执行配置已变化" });
        else if (!task)
          Object.assign(next, { state: "blocked", reason: "task_unavailable", detail: "任务已删除或无法读取" });
        else {
          const original = this.retryOriginal(record);
          const blocker = original
            ? this.retryTaskIssue(task, original, record.agentTarget)
            : continuation === null
              ? this.firstDispatchBlocker(task, record.agentTarget)
              : task.type !== "agent"
                ? "此任务无法继续 Agent 执行"
                : undefined;
          if (blocker) Object.assign(next, { state: "blocked", reason: "task_unavailable", detail: blocker });
          else if (!this.retrySourceSafe(record, original)) next.reason = "awaiting_confirmation";
          else if (continuation === "waiting") next.reason = "waiting_resource";
          else if (receipt.reason === "waiting_schedule" || (validateInput && !maySend(task, receipt, now)))
            Object.assign(next, { state: "stale_input", reason: "waiting_schedule" });
          else if (state === "unavailable" || state === "unsupported")
            Object.assign(next, {
              state: "blocked",
              reason: state === "unsupported" ? "target_unsupported" : "target_unavailable",
              ...(typeof readiness === "object" && "detail" in readiness && { detail: readiness.detail }),
            });
          else if (state === "busy" || state === "ready") {
            if (typeof readiness === "object" && "target" in readiness) agentTarget ??= readiness.target;
            if (state === "busy") next.reason = "waiting_resource";
            else {
              next.state = "claimed";
              next.reason = null;
              claim ??= { machineId: this.machineId, at: now.toISOString() };
            }
          } else return true;
        }
        const changed =
          next.reason !== receipt.reason || next.state !== receipt.state || agentTarget !== record.agentTarget;
        if (changed)
          await this.store.write(
            {
              ...record,
              receipt: next,
              claim,
              ...(agentTarget && { agentTarget }),
              finishedAt: holdsTask(next) ? null : now.toISOString(),
            },
            version,
          );
        return next.state === "claimed" && next.reason === null;
      }),
    );
  }

  private sendingIssue(record: OwnedRecord): Partial<DispatchReceipt> | null {
    const { source } = record.snapshot;
    const { taskId } = record.receipt;
    const validateInput = record.retryOf !== undefined || !hasParent(source) || source.kind === "follow-up";
    const task = this.task(taskId, "verify");
    const now = this.now();
    if (!this.scheduleAllows(record)) return { state: "stale_input", reason: "waiting_schedule" };
    if (
      !record.retryOf &&
      source.kind === "automation" &&
      source.expiresAt &&
      Date.parse(source.expiresAt) <= now.getTime()
    )
      return { state: "expired", reason: null };
    if (!task) return { state: "blocked", reason: "task_unavailable", detail: "任务已删除或无法读取" };
    if (task.status === "completed") return { state: "cancelled", reason: "task_closed" };
    if (task.recoveryProblem) return { state: "blocked", reason: "task_unavailable", detail: task.recoveryProblem };
    const original = this.retryOriginal(record);
    const blocker = original
      ? this.retryTaskIssue(task, original, record.agentTarget)
      : hasParent(source)
        ? task.type === "agent" && this.continuation(source) === "ready"
          ? undefined
          : "原执行目标已失效"
        : this.firstDispatchBlocker(task, record.agentTarget);
    if (blocker) return { state: "blocked", reason: "task_unavailable", detail: blocker };
    if (validateInput && !sameInput(task, record.retryOf?.taskInput ?? record.snapshot))
      return { state: "stale_input", reason: null, detail: "任务输入或执行配置已变化" };
    if (validateInput && !maySend(task, record.receipt, now))
      return { state: "stale_input", reason: "waiting_schedule", detail: "尚未到最早派遣时间" };
    return null;
  }

  finalAdmission: TaskFinalDispatchAdmission = (key) => {
    try {
      const record = this.store.read(eventIdOf(key.dispatchId))?.record;
      if (
        this.abort.signal.aborted ||
        !record ||
        !this.store.owns(record) ||
        record.claim?.machineId !== this.machineId ||
        record.receipt.state !== "sending" ||
        record.receipt.cancelRequested ||
        record.receipt.taskId !== key.taskId ||
        record.receipt.runId !== key.runId ||
        record.receipt.attempt !== key.attempt
      )
        return "原任务发送身份已失效";
      const issue = this.sendingIssue(record);
      if (issue) return issue.detail ?? (issue.reason === "task_closed" ? "任务已完成" : "原派遣计划已失效或过期");
      if (!this.retrySourceSafe(record)) return "原派遣还需核实";
    } catch (error) {
      this.onError?.(error);
      return "无法核对任务的当前派遣资格";
    }
  };

  private async beginSending(
    event: OwnedRecord,
    start: () => Promise<TaskDispatchResult>,
  ): Promise<{ result: Promise<TaskDispatchResult> } | null> {
    const { taskId } = event.receipt;
    return this.tasks.dependencies.withWrite(() =>
      this.tasks.withTaskWrite(taskId, async () => {
        if (this.abort.signal.aborted) return null;
        const current = this.current(event);
        if (!current) return null;
        const { record, version } = current;
        if (record.receipt.state !== "claimed" || record.receipt.cancelRequested) return null;
        const settle = (receipt: Partial<DispatchReceipt>, expected: string) =>
          this.store.write(
            { ...record, receipt: { ...record.receipt, ...receipt }, finishedAt: this.now().toISOString() },
            expected,
          );
        const blocked = this.sendingIssue(record);
        if (blocked) {
          await settle(blocked, version);
          return null;
        }
        if (!this.retrySourceSafe(record)) return null;
        await this.store.write({ ...record, receipt: { ...record.receipt, state: "sending" } }, version, () => {
          this.abort.signal.throwIfAborted();
        });
        if (this.abort.signal.aborted) return null;
        const finalIssue = this.sendingIssue(record);
        if (finalIssue) {
          const sending = this.current(event);
          if (sending) await settle(finalIssue, sending.version);
          return null;
        }
        // Invoke synchronously under the same graph reservation as the last read. Native I/O finishes
        // outside the reservation so an active execution cannot hold the graph queue.
        try {
          return { result: start().catch(() => "unknown" as const) };
        } catch {
          return { result: Promise.resolve("unknown") };
        }
      }),
    );
  }

  private scheduleAllows(record: OwnedRecord): boolean {
    const { source } = record.snapshot;
    if (record.retryOf || (source.kind !== "follow-up" && source.kind !== "automation")) return true;
    return this.scheduleAdmission?.(source, record.receipt.taskId) ?? false;
  }

  private async finishSending(event: OwnedRecord, send: () => Promise<TaskDispatchResult>): Promise<void> {
    if (this.abort.signal.aborted) return;
    const state = this.current(event)?.record.receipt.state;
    if (state !== "sending" && state !== "unknown") return;
    let result: TaskDispatchResult;
    try {
      result = await send();
    } catch {
      result = "unknown";
    }
    const record = await this.tasks.withTaskWrite(event.receipt.taskId, async () => {
      if (this.abort.signal.aborted) return null;
      const current = this.current(event);
      if (!current) return null;
      const { record, version } = current;
      const receipt = { ...record.receipt };
      if (receipt.state !== "sending" && receipt.state !== "unknown") return null;
      if (typeof result === "object" && result.state === "blocked") {
        return this.store.write(
          {
            ...record,
            receipt: {
              ...receipt,
              state: "blocked",
              reason: result.reason ?? "task_unavailable",
              detail: result.detail,
            },
            finishedAt: this.now().toISOString(),
          },
          version,
        );
      }
      const source = record.snapshot.source;
      if (
        hasParent(source) &&
        (result === "accepted" ||
          (typeof result === "object" &&
            fingerprint(result.execution.sessionBinding) !== fingerprint(source.parent.sessionBinding)))
      )
        result = "unknown";
      const now = this.now().toISOString();
      if (result === "accepted" || typeof result === "object") {
        receipt.state = "running";
        receipt.reason = null;
        return this.store.write(
          {
            ...record,
            receipt,
            startedAt: now,
            ...(typeof result === "object" && { boundExecution: result.execution }),
          },
          version,
        );
      }
      // A known owner is different from an uncertain write. Only an explicit no-write result can return to admission.
      if (result === "busy" && receipt.state === "sending" && !receipt.cancelRequested) {
        return this.store.write(
          { ...record, receipt: { ...receipt, state: "claimed", reason: "waiting_resource" } },
          version,
        );
      }
      if (
        result === "unsupported" ||
        ((result === "not_sent" || (result === "busy" && receipt.state === "sending")) && receipt.cancelRequested)
      ) {
        receipt.state = receipt.cancelRequested ? "cancelled" : "blocked";
        receipt.reason = receipt.cancelRequested ? null : "target_unsupported";
        return this.store.write({ ...record, receipt, finishedAt: now }, version);
      }
      if (result === "not_sent" && !this.scheduleAllows(record)) {
        return this.store.write(
          { ...record, receipt: { ...receipt, state: "stale_input", reason: "waiting_schedule" }, finishedAt: now },
          version,
        );
      }
      receipt.state = result === "not_sent" ? "claimed" : "unknown";
      receipt.reason = result === "not_sent" ? "waiting_resource" : "awaiting_confirmation";
      if (receipt.state === record.receipt.state && receipt.reason === record.receipt.reason) return null;
      return this.store.write({ ...record, receipt }, version);
    });
    if (record?.receipt.state === "running") await this.linkTask(record);
  }

  private async linkTask(event: OwnedRecord): Promise<void> {
    if (this.abort.signal.aborted) return;
    const record = this.current(event)?.record;
    if (!record || record.receipt.state !== "running") return;
    const { receipt, startedAt } = record;
    const task = this.task(receipt.taskId);
    const id = `sys-${receipt.runId}-dispatched`;
    if (!task || task.readOnly || task.comments.some((comment) => comment.id === id)) return;
    try {
      await this.tasks.addComment(
        task.id,
        {
          id,
          at: startedAt ?? receipt.acceptedAt,
          source: "system",
          run: receipt.runId,
          event: "dispatched",
          body: "已派发",
        },
        () => this.abort.signal.throwIfAborted(),
      );
    } catch (error) {
      if (!isHuhuError(error) || error.code !== "NOT_FOUND") throw error;
    }
  }
}
