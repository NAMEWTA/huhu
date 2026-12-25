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
  type TaskTargetRequest,
} from "@huhu/contracts";
import { AgentDispatchInputSchema } from "@huhu/plugin-homecli/engine";
import type { DeviceDispatchBudget } from "@huhu/vault";
import {
  DispatchInput,
  type DispatchLookup,
  DispatchStore,
  type FollowUpDispatch,
  RuleSource,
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
import type { TasksService } from "./service.js";
import { TaskDispatchReadModel, holdsRun, executionEnded } from "./dispatch-read-model.js";
import type { RunOutcome, TaskReceiptInbox } from "./receipt-inbox.js";
import {
  type AgentReplyInput,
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
import type { ResponseActor } from "./response-actor.js";
import { TaskDispatchRuntime } from "./dispatch-runtime.js";
import { TaskDispatchContinuations } from "./dispatch-continuations.js";
import { TaskDispatchTargetPolicy } from "./dispatch-target-policy.js";
export { sameStop } from "./dispatch-continuations.js";
import { maySend, rejectDispatch, type TaskDispatchExecutor, type TaskDispatchWork } from "./dispatch-types.js";
export type {
  TaskDispatchWork,
  TaskDispatchReadiness,
  TaskDispatchResult,
  TaskDispatchExecutor,
} from "./dispatch-types.js";
import type { z } from "zod";

type ReplyInput = z.infer<typeof TaskReplyInput>;
type ReplyLookup = z.infer<typeof TaskReplyLookup>;
type ReplyView = z.infer<typeof TaskReplyView>;
type SupplementInput = z.infer<typeof TaskSupplementInput>;
type SupplementLookup = z.infer<typeof TaskSupplementLookup>;
type SupplementView = z.infer<typeof TaskSupplementView>;
type FollowUpInput = z.infer<typeof FollowUpDispatch>;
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

  private readonly readModel: TaskDispatchReadModel;
  private readonly runtime: TaskDispatchRuntime;
  private readonly continuations: TaskDispatchContinuations;
  private readonly targetPolicy: TaskDispatchTargetPolicy;
  private readonly acceptance = new WriteQueue();
  private readonly abort = new AbortController();
  constructor(
    private readonly tasks: TasksService,
    private readonly store: DispatchStore,
    private readonly receipts: TaskReceiptInbox,
    private readonly replies: TaskNativeReplies,
    private readonly now: () => Date,
    private readonly machineId: string,
    executor?: TaskDispatchExecutor,
    private readonly onError?: (error: unknown) => void,
    readArtifact?: (path: string) => { version: string; text: string } | null,
    budget?: DeviceDispatchBudget,
    scheduleAdmission?: TaskScheduleAdmission,
    configurationIssue?: (
      execution: TaskExecution,
      target: TaskDispatchWork["agentTarget"],
      taskId: string,
    ) => string | undefined,
    workspaceRevision?: (spaceId: string) => number | undefined,
  ) {
    this.targetPolicy = new TaskDispatchTargetPolicy({
      tasks,
      store,
      machineId,
      executor,
      readArtifact: readArtifact && ((relative) => readArtifact.call(this, relative)),
      configurationIssue:
        configurationIssue && ((execution, target, taskId) => configurationIssue.call(this, execution, target, taskId)),
      workspaceRevision: workspaceRevision && ((spaceId) => workspaceRevision.call(this, spaceId)),
    });
    this.readModel = new TaskDispatchReadModel({
      tasks,
      store,
      receipts,
      replies,
      now: () => this.now(),
      machineId,
      onError,
      matchesExecution: this.matchesExecution,
      recordsFor: (taskId) => this.recordsFor(taskId),
      task: (taskId) => this.task(taskId),
      retryTaskOpen: (task) => this.retryTaskOpen(task),
      retryEvidence: (record, confirmedFailure) => this.retryEvidence(record, confirmedFailure),
      retryTaskIssue: (task, record, target) => this.retryTaskIssue(task, record, target),
    });
    this.runtime = new TaskDispatchRuntime({
      tasks,
      store,
      receipts,
      replies,
      now: () => this.now(),
      machineId,
      signal: this.abort.signal,
      executor,
      onError,
      reportError: (error) => this.onError?.(error),
      budget,
      scheduleAdmission: scheduleAdmission && ((source, taskId) => scheduleAdmission.call(this, source, taskId)),
      check: () => this.check(),
      matchesExecution: this.matchesExecution,
      replyAvailability: this.replyAvailability,
      lookup: (input) => this.lookup(input),
      retryOriginal: (record) => this.retryOriginal(record),
      retryTaskIssue: (task, record, target) => this.retryTaskIssue(task, record, target),
      retrySourceSafe: (record, prior) => this.retrySourceSafe(record, prior),
      firstDispatchBlocker: (task, target) => this.firstDispatchBlocker(task, target),
      task: (taskId, mode) => this.task(taskId, mode),
    });
    this.continuations = new TaskDispatchContinuations({
      tasks,
      store,
      receipts,
      replies,
      signal: this.abort.signal,
      now: () => this.now(),
      onError,
      matchesExecution: this.matchesExecution,
      readableExecution: (execution, owner) => this.readableExecution(execution, owner),
      replyAvailability: this.replyAvailability,
      recordsFor: (taskId) => this.recordsFor(taskId),
      visibleDispatch: (record, owner) => this.visibleDispatch(record, owner),
      lookup: (input) => this.lookup(input),
      summaries: (inputs) => this.summaries(inputs),
      accept: (input, source, signal, beforeCommit) => this.accept(input, source, signal, beforeCommit),
    });
    this.store.watch(() => this.wakeAfterReceipt());
    this.receipts.watch(() => this.wakeAfterReceipt());
    this.replies.watch(() => this.wakeAfterReceipt());
  }

  resources(retained: number | null) {
    return this.runtime.resources(retained);
  }

  async close(): Promise<void> {
    this.abort.abort();
    this.runtime.stopTimers();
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
    return this.continuations.reply(input, actor, signal, authorize);
  }

  readReply(input: ReplyLookup, readerOwner?: string): ReplyView {
    return this.continuations.readReply(input, readerOwner);
  }

  acceptSupplement(
    input: SupplementInput,
    actor: ResponseActor,
    outer: AbortSignal,
    authorize: () => void,
  ): Promise<SupplementView> {
    return this.continuations.acceptSupplement(input, actor, outer, authorize);
  }

  readSupplement(input: SupplementLookup, toolOwner?: string): SupplementView {
    return this.continuations.readSupplement(input, toolOwner);
  }

  acceptStop(input: StopLookup, signal: AbortSignal, toolOwner?: string, authorize?: () => void): Promise<StopReceipt> {
    return this.continuations.acceptStop(input, signal, toolOwner, authorize);
  }

  readStop(input: StopLookup, toolOwner?: string): StopReceipt {
    return this.continuations.readStop(input, toolOwner);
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
    return this.readModel.questions(taskId, readerOwner);
  }

  summaries(inputs: readonly TaskDispatchKey[]): TaskDispatchSummary[] {
    return this.readModel.summaries(inputs);
  }

  private summarize(
    input: TaskDispatchKey,
    records: DispatchRecord[],
    outcomes: ReadonlyMap<string, RunOutcome>,
  ): TaskDispatchSummary {
    return this.readModel.summarize(input, records, outcomes);
  }

  private recordsFor(taskId: string): DispatchRecord[] {
    return this.store.forTask(taskId, (error) => this.onError?.(error));
  }

  runs(taskId: string, records = this.recordsFor(taskId)): TaskRunSummary[] {
    return this.readModel.runs(taskId, records);
  }

  runAttention(refs: readonly TaskRunReference[]): ReadonlySet<TaskRunReference> {
    return this.readModel.runAttention(refs);
  }

  activity(task: TaskDto): TaskActivity {
    return this.readModel.activity(task);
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
    return this.continuations.readAcceptedFollowUp(raw);
  }

  acceptFollowUp(
    raw: FollowUpInput,
    beforeCommit?: () => void,
    callerSignal = this.abort.signal,
  ): Promise<DispatchReceipt> {
    return this.continuations.acceptFollowUp(raw, beforeCommit, callerSignal);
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

  private withTargetPreflight(
    taskId: string,
    signal: AbortSignal,
    admit: (
      checkTargets: (task: TaskDto, targets: TaskTargetRequest[]) => boolean,
    ) => Promise<DispatchReceipt | TaskTargetRequest[]>,
  ): Promise<DispatchReceipt> {
    return this.targetPolicy.withTargetPreflight(taskId, signal, admit);
  }

  private freezeContext(
    task: TaskDto,
    selection: NonNullable<DispatchInput["context"]>,
  ): NonNullable<DispatchSnapshot["context"]> {
    return this.targetPolicy.freezeContext(task, selection);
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
    return this.targetPolicy.retryTaskOpen(task);
  }

  private definitelyUnsent(record: DispatchRecord): boolean {
    return this.targetPolicy.definitelyUnsent(record);
  }

  private retryTaskIssue(
    task: TaskDto,
    original: DispatchRecord,
    target?: TaskDispatchWork["agentTarget"],
  ): string | undefined {
    return this.targetPolicy.retryTaskIssue(task, original, target);
  }

  private retryEvidence(record: DispatchRecord, confirmedFailure: () => boolean): boolean {
    return this.targetPolicy.retryEvidence(record, confirmedFailure);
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
    return this.readModel.list(taskId, toolOwner);
  }

  recent(limit: number, toolOwner?: string): RecentTaskRun[] {
    return this.readModel.recent(limit, toolOwner);
  }

  private visibleDispatch(record: DispatchRecord, toolOwner?: string): boolean {
    return this.readModel.visibleDispatch(record, toolOwner);
  }

  private dispatchView(record: DispatchRecord): DispatchReceipt {
    return this.readModel.dispatchView(record);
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
    this.runtime.wakeAfterReceipt();
  }

  startRecovery(delay: number, automationRecovery?: { hasPending(): boolean; resume(): Promise<void> }): void {
    this.runtime.startRecovery(delay, automationRecovery);
  }

  check(): Promise<void> {
    return this.runtime.check();
  }

  private lookup(input: DispatchLookup) {
    const stored = this.store.read(eventIdOf(input.dispatchId));
    if (!stored || stored.record.receipt.taskId !== input.taskId) throw errors.notFound("没有这条任务派遣记录");
    return stored;
  }

  private dispatchable(task: TaskDto): DispatchSnapshot["execution"] | null {
    return this.targetPolicy.dispatchable(task);
  }

  private firstDispatchBlocker(task: TaskDto, target?: TaskDispatchWork["agentTarget"]): string | undefined {
    return this.targetPolicy.firstDispatchBlocker(task, target);
  }

  private task(taskId: string, mode: "read" | "verify" = "read"): TaskDto | null {
    try {
      return mode === "verify" ? this.tasks.readCurrent(taskId) : this.tasks.read(taskId);
    } catch (error) {
      if (isHuhuError(error) && error.code === "NOT_FOUND") return null;
      throw error;
    }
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
      const issue = this.runtime.sendingIssue(record);
      if (issue) return issue.detail ?? (issue.reason === "task_closed" ? "任务已完成" : "原派遣计划已失效或过期");
      if (!this.retrySourceSafe(record)) return "原派遣还需核实";
    } catch (error) {
      this.onError?.(error);
      return "无法核对任务的当前派遣资格";
    }
  };
}
