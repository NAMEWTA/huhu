import {
  HuhuError,
  errors,
  isTaskAvailable,
  newId,
  type ExecutionBinding,
  type TaskDispatchKey,
  type TaskDispatchSummary,
  type TaskDto,
} from "@huhu/contracts";
import { AgentDispatchInputSchema } from "@huhu/plugin-homecli/engine";
import {
  type DispatchInput,
  type DispatchLookup,
  FollowUpDispatch,
  ReplySource,
  SupplementSource,
  eventIdOf,
  fingerprint,
  sameInput,
  type DispatchReceipt,
  type DispatchRecord,
  type DispatchSnapshot,
  type DispatchSource,
  type DispatchStore,
  type StopLookup,
  type StopReceipt,
} from "./dispatch-store.js";
import { holdsRun, normalReplyView, supplementView } from "./dispatch-read-model.js";
import { rejectDispatch, type ContinuationSource, type StopRecord } from "./dispatch-types.js";
import type {
  ReplyAvailability,
  TaskNativeReplies,
  TaskReplyInput,
  TaskReplyLookup,
  TaskReplyView,
  TaskSupplementInput,
  TaskSupplementLookup,
  TaskSupplementView,
} from "./native-replies.js";
import type { TaskReceiptInbox } from "./receipt-inbox.js";
import type { TasksService } from "./service.js";
import { sameResponseActor, type ResponseActor } from "./response-actor.js";
import type { z } from "zod";

type ReplyInput = z.infer<typeof TaskReplyInput>;
type ReplyLookup = z.infer<typeof TaskReplyLookup>;
type ReplyView = z.infer<typeof TaskReplyView>;
type SupplementInput = z.infer<typeof TaskSupplementInput>;
type SupplementLookup = z.infer<typeof TaskSupplementLookup>;
type SupplementView = z.infer<typeof TaskSupplementView>;
type FollowUpInput = z.infer<typeof FollowUpDispatch>;

const normalDispatchId = ({ taskId, replyId }: ReplyLookup) => `reply-${fingerprint([taskId, replyId])}`;
const supplementDispatchId = ({ taskId, supplementId }: SupplementLookup) =>
  `supplement-${fingerprint([taskId, supplementId])}`;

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

interface ContinuationPorts {
  tasks: TasksService;
  store: DispatchStore;
  receipts: TaskReceiptInbox;
  replies: TaskNativeReplies;
  signal: AbortSignal;
  now(): Date;
  onError: ((error: unknown) => void) | undefined;
  matchesExecution(execution: ExecutionBinding): boolean;
  readableExecution(execution: ExecutionBinding, owner?: string): boolean;
  replyAvailability(execution: ExecutionBinding): ReplyAvailability;
  recordsFor(taskId: string): DispatchRecord[];
  visibleDispatch(record: DispatchRecord, owner?: string): boolean;
  lookup(input: DispatchLookup): NonNullable<ReturnType<DispatchStore["read"]>>;
  summaries(inputs: readonly TaskDispatchKey[]): TaskDispatchSummary[];
  accept(
    input: DispatchInput,
    source: DispatchSource,
    signal?: AbortSignal,
    beforeCommit?: () => void,
  ): Promise<DispatchReceipt>;
}

/** Conversation commands share the coordinator's live target binding, task
 * reservations and authority. Durable continuation/stop intents are written by
 * their existing single source of truth, never by a projection or scheduler. */
export class TaskDispatchContinuations {
  constructor(private readonly d: ContinuationPorts) {}

  reply(input: ReplyInput, actor: ResponseActor, signal: AbortSignal, authorize: () => void): Promise<ReplyView> {
    const stopped = AbortSignal.any([signal, this.d.signal]);
    const normalEvent = eventIdOf(normalDispatchId(input));
    const bound = (execution: ExecutionBinding) => this.d.readableExecution(execution, actor.owner);
    const prior = this.d.store.read(normalEvent);
    const question = this.d.receipts.question(input.taskId, input.runId, input.requestId, bound);
    if (prior || question?.receipt.payload.mode === "normal")
      return this.acceptNormalReply(input, actor, stopped, authorize);
    return this.d.replies.accept(input, actor, bound, this.d.replyAvailability, stopped, () => {
      authorize();
      if (this.d.store.read(normalEvent)) throw errors.idempotencyMismatch();
    });
  }

  readReply(input: ReplyLookup, readerOwner?: string): ReplyView {
    this.d.tasks.read(input.taskId);
    const record = this.d.store.read(eventIdOf(normalDispatchId(input)))?.record;
    const normal = record && normalReplyView(record);
    if (
      normal &&
      record &&
      record.snapshot.source.kind === "reply" &&
      (!readerOwner || !record.snapshot.source.actor || record.snapshot.source.actor.owner === readerOwner) &&
      this.d.readableExecution(record.snapshot.source.parent, readerOwner) &&
      this.d.store.owns(record) &&
      normal.runId === input.runId &&
      normal.sessionId === input.sessionId &&
      normal.requestId === input.requestId &&
      normal.requestVersion === input.requestVersion
    )
      return normal;
    return this.d.replies.readReply(
      input,
      (execution) => this.d.readableExecution(execution, readerOwner),
      readerOwner,
    );
  }

  acceptSupplement(
    input: SupplementInput,
    actor: ResponseActor,
    outer: AbortSignal,
    authorize: () => void,
  ): Promise<SupplementView> {
    const toolOwner = actor.owner;
    return this.d.tasks.withTaskWrite(input.taskId, async () => {
      AbortSignal.any([outer, this.d.signal]).throwIfAborted();
      authorize();
      const task = this.d.tasks.readCurrent(input.taskId);
      const dispatchId = supplementDispatchId(input);
      const prior = this.d.store.read(eventIdOf(dispatchId))?.record;
      if (prior) {
        const source = prior.snapshot.source;
        const view = supplementView(prior);
        if (!view || source.kind !== "supplement" || !this.d.store.owns(prior))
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
      this.d.store.assertNewDispatchSafe();
      if (task.type !== "agent" || task.status === "completed") throw errors.invalidInput("当前任务无法发送补充信息");
      const records = this.d.recordsFor(task.id);
      const parent = records
        .filter(({ receipt }) => receipt.runId === input.runId)
        .sort((a, b) => b.receipt.attempt - a.receipt.attempt)[0];
      if (parent && !this.d.visibleDispatch(parent, toolOwner)) throw errors.notFound("没有这条任务运行");
      const execution = parent?.boundExecution;
      if (
        !parent ||
        !execution ||
        execution.sessionBinding.sessionId !== input.sessionId ||
        !this.d.matchesExecution(execution)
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
    this.d.tasks.read(input.taskId);
    const record = this.d.store.read(eventIdOf(supplementDispatchId(input)))?.record;
    const view =
      record && this.d.store.owns(record) && this.d.visibleDispatch(record, toolOwner)
        ? supplementView(record)
        : undefined;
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
    return this.d.tasks.withTaskWrite(input.taskId, async () => {
      signal.throwIfAborted();
      authorize();
      const task = this.d.tasks.readCurrent(input.taskId);
      const dispatchId = normalDispatchId(input);
      const eventId = eventIdOf(dispatchId);
      const messageIds = input.messageIds ?? [];
      const prior = this.d.store.read(eventId)?.record;
      if (prior) {
        const source = prior.snapshot.source;
        if (source.kind !== "reply" || !this.d.store.owns(prior))
          throw new HuhuError("VERSION_CONFLICT", "后续任务轮次的归属不匹配");
        if (!this.d.readableExecution(source.parent, actor.owner)) throw errors.notFound("没有这条任务回答记录");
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
      this.d.store.assertNewDispatchSafe();
      if (this.d.replies.list(task.id, this.d.matchesExecution).some(({ replyId }) => replyId === input.replyId))
        throw errors.idempotencyMismatch();
      const question = this.d.receipts.question(task.id, input.runId, input.requestId, (execution) =>
        this.d.readableExecution(execution, actor.owner),
      );
      if (
        task.type !== "agent" ||
        task.status === "completed" ||
        question?.receipt.payload.mode !== "normal" ||
        this.d.replyAvailability(question.receipt.execution) === "closed" ||
        question.view.status !== "awaiting" ||
        question.view.requestVersion !== input.requestVersion ||
        question.view.sessionId !== input.sessionId
      ) {
        throw new HuhuError("VERSION_CONFLICT", "任务问题已变化，请重新读取");
      }
      const parent = this.d.store.read(eventIdOf(question.receipt.execution.dispatchId))?.record;
      if (!parent) throw new HuhuError("RUN_UNKNOWN", "缺少原会话的派遣记录");
      const records = this.d.recordsFor(task.id);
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
    const { outcomes } = this.d.receipts.history(task.id, this.d.matchesExecution, this.d.onError);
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
    const acceptedAt = this.d.now();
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
    return this.d.store.create(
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
    return this.d.tasks.withTaskWrite(input.taskId, async () => {
      AbortSignal.any([signal, this.d.signal]).throwIfAborted();
      authorize?.();
      const { record, version } = this.d.lookup(input);
      if (toolOwner !== undefined) this.d.tasks.readCurrent(input.taskId);
      if (record.receipt.runId !== input.runId || !this.d.visibleDispatch(record, toolOwner))
        throw errors.notFound("没有这条任务运行");
      if (record.stop) {
        if (toolOwner !== undefined && record.stop.toolOwner !== toolOwner) throw errors.notFound("没有这条停止记录");
        if (!sameStop(record, input.stopId, toolOwner))
          throw new HuhuError("VERSION_CONFLICT", "该任务运行已有停止记录");
        return stopView(record, record.stop);
      }
      this.d.store.assertWritable();
      if (
        !this.d.store.owns(record) ||
        !record.boundExecution ||
        !this.d.matchesExecution(record.boundExecution) ||
        record.receipt.state !== "running"
      ) {
        throw new HuhuError("RUN_UNKNOWN", "现有记录无法确认原任务执行");
      }
      const now = this.d.now().toISOString();
      const { outcomes } = this.d.receipts.history(input.taskId, this.d.matchesExecution, this.d.onError);
      const stop: StopRecord = {
        stopId: input.stopId,
        status: outcomes.get(record.receipt.dispatchId)?.finishedAt ? "completed" : "pending",
        acceptedAt: now,
        updatedAt: now,
        ...(toolOwner && { toolOwner }),
      };
      const saved = await this.d.store.write({ ...record, stop }, version);
      return stopView(saved, stop);
    });
  }

  readStop(input: StopLookup, toolOwner?: string): StopReceipt {
    const { record } = this.d.lookup(input);
    if (toolOwner !== undefined) this.d.tasks.readCurrent(input.taskId);
    if (
      record.receipt.runId !== input.runId ||
      !record.stop ||
      !sameStop(record, input.stopId, toolOwner) ||
      !this.d.visibleDispatch(record, toolOwner) ||
      (toolOwner !== undefined && record.stop.toolOwner !== toolOwner)
    )
      throw errors.notFound("没有这条停止记录");
    return stopView(record, record.stop);
  }

  readAcceptedFollowUp(raw: FollowUpInput): DispatchReceipt | null {
    const input = FollowUpDispatch.parse(raw);
    const { taskId, followUpId, scheduledFor } = input;
    const dispatchId = `follow-up-${fingerprint([taskId, followUpId])}`;
    const prior = this.d.store.read(eventIdOf(dispatchId))?.record;
    if (!prior) return null;
    const { source } = prior.snapshot;
    if (
      !this.d.store.owns(prior) ||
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
    callerSignal = this.d.signal,
  ): Promise<DispatchReceipt> {
    const signal = AbortSignal.any([this.d.signal, callerSignal]);
    signal.throwIfAborted();
    const input = FollowUpDispatch.parse(raw);
    const { taskId, followUpId, scheduledFor } = input;
    const dispatchId = `follow-up-${fingerprint([taskId, followUpId])}`;
    const prior = this.readAcceptedFollowUp(input);
    if (prior) return prior;
    if (Date.parse(scheduledFor) > this.d.now().getTime()) rejectDispatch("not_due", "尚未到达跟进时间");
    const task = this.d.tasks.readCurrent(taskId);
    const source = { kind: "follow-up", followUpId, scheduledFor } as const;
    const [summary] = this.d.summaries([{ taskId, inputRevision: task.inputRevision, inputHash: task.inputHash }]);
    if (summary?.state !== "dispatched") {
      return this.d.accept(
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
    return this.d.tasks.withTaskWrite(taskId, async () => {
      signal.throwIfAborted();
      const replay = this.readAcceptedFollowUp(input);
      if (replay) return replay;
      this.d.store.assertNewDispatchSafe();
      const current = this.d.tasks.readCurrent(taskId);
      if (current.status !== "open" || current.type !== "agent") rejectDispatch("task_unavailable", "当前任务无法跟进");
      if (!sameInput(current, input)) rejectDispatch("stale_input", "任务输入已变化");
      if (!isTaskAvailable(current.availableAt, this.d.now())) rejectDispatch("not_due", "尚未到达最早派遣时间");
      const records = this.d.recordsFor(taskId);
      const parent = records
        .filter(
          ({ boundExecution, snapshot }) =>
            boundExecution && sameInput(current, snapshot) && this.d.matchesExecution(boundExecution),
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
}
