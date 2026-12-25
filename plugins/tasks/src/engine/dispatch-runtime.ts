import { isHuhuError, type ExecutionBinding, type TaskDto, type TaskScheduleAdmission } from "@huhu/contracts";
import type { DeviceDispatchBudget } from "@huhu/vault";
import {
  eventIdOf,
  fingerprint,
  holdsTask,
  sameInput,
  type DispatchReceipt,
  type DispatchRecord,
  type DispatchLookup,
  type DispatchStore,
  type OwnedRecord,
} from "./dispatch-store.js";
import type { ReceiptSnapshot, TaskReceiptInbox } from "./receipt-inbox.js";
import type { ReplyAvailability, TaskNativeReplies } from "./native-replies.js";
import type { TasksService } from "./service.js";
import { responseCommentActor } from "./response-actor.js";
import {
  hasParent,
  maySend,
  type ContinuationSource,
  type NativeStopStatus,
  type StopRecord,
  type TaskDispatchExecutor,
  type TaskDispatchReadiness,
  type TaskDispatchResult,
  type TaskDispatchWork,
} from "./dispatch-types.js";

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
interface DispatchRuntimePorts {
  tasks: TasksService;
  store: DispatchStore;
  receipts: TaskReceiptInbox;
  replies: TaskNativeReplies;
  now(): Date;
  machineId: string;
  signal: AbortSignal;
  executor: TaskDispatchExecutor | undefined;
  onError: ((error: unknown) => void) | undefined;
  reportError(error: unknown): void;
  budget: DeviceDispatchBudget | undefined;
  scheduleAdmission: TaskScheduleAdmission | undefined;
  check(): Promise<void>;
  matchesExecution(execution: ExecutionBinding): boolean;
  replyAvailability(execution: ExecutionBinding): ReplyAvailability;
  lookup(input: DispatchLookup): NonNullable<ReturnType<DispatchStore["read"]>>;
  retryOriginal(record: OwnedRecord): DispatchRecord | undefined;
  retryTaskIssue(task: TaskDto, record: DispatchRecord, target?: TaskDispatchWork["agentTarget"]): string | undefined;
  retrySourceSafe(record: OwnedRecord, prior?: DispatchRecord): boolean;
  firstDispatchBlocker(task: TaskDto, target?: TaskDispatchWork["agentTarget"]): string | undefined;
  task(taskId: string, mode?: "read" | "verify"): TaskDto | null;
}

/** Owns native receipt wake/recovery timers, scheduling reservations, and the
 * durable claim/send/settle lifetime. The single coordinator's AbortSignal and
 * current admission decisions stay shared. No independent execution source. */
export class TaskDispatchRuntime {
  private checking = false;
  private receiptCheckQueued = false;
  private receiptCheckImmediate: NodeJS.Immediate | undefined;
  private recoveryTimer: NodeJS.Timeout | undefined;
  private recoveryDelay: number | undefined;
  private automationRecovery?: { hasPending(): boolean; resume(): Promise<void> };
  private resourceCounts = noBacklog();

  constructor(private readonly d: DispatchRuntimePorts) {}

  stopTimers(): void {
    clearImmediate(this.receiptCheckImmediate);
    clearTimeout(this.recoveryTimer);
  }

  resources(retained: number | null) {
    const unconfigured = { limit: null, occupied: null };
    return {
      vault: { ...this.resourceCounts, retained },
      device: {
        active: this.d.budget?.status("active") ?? unconfigured,
        retained: this.d.budget?.status("retained") ?? unconfigured,
      },
    };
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
      this.d.signal.aborted ||
      !(
        this.d.store.hasActive() ||
        this.d.receipts.hasPending() ||
        this.d.replies.hasPending() ||
        this.automationRecovery?.hasPending()
      )
    )
      return;
    // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 仅在原派遣或回执尚待核对时重试，随恢复服务关闭。
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = undefined;
      void this.d.check();
    }, this.recoveryDelay);
    this.recoveryTimer.unref();
  }

  private scheduleReceiptCheck(): void {
    if (
      this.recoveryDelay === undefined ||
      !this.receiptCheckQueued ||
      this.receiptCheckImmediate ||
      this.checking ||
      this.d.signal.aborted
    )
      return;
    // The receipt ACK can return before replay reads the inbox synchronously.
    this.receiptCheckImmediate = setImmediate(() => {
      this.receiptCheckImmediate = undefined;
      if (this.receiptCheckQueued) void this.d.check();
    });
  }

  /** 受理成功后与重开都走相同的领取路径。 */
  async check(): Promise<void> {
    if (this.d.store.readOnly || this.checking || this.d.signal.aborted) return;
    clearTimeout(this.recoveryTimer);
    this.recoveryTimer = undefined;
    this.checking = true;
    this.receiptCheckQueued = false;
    try {
      const onError = (error: unknown) => this.d.reportError(error);
      await this.automationRecovery?.resume().catch(onError);
      const snapshot: ReceiptSnapshot = new Map();
      for (const dispatchId of this.d.receipts.changedDispatches(onError)) {
        try {
          this.d.store.reactivate(dispatchId);
        } catch (error) {
          onError(error);
        }
      }
      await this.d.receipts.replay(this.d.tasks, this.d.matchesExecution, this.d.signal, onError, snapshot);
      const records = this.d.store.active(onError);
      const owned = records.filter((record): record is OwnedRecord => this.d.store.owns(record));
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
        !this.d.budget || (budgetReady && this.d.budget.claim("active", receipt.eventId));
      const slots: RuleSlots = new Map();
      for (const event of owned) this.updateRuleSlots(slots, event, occupancy);
      const replayed = new Set<string>();
      await this.d.replies.replay(
        this.d.matchesExecution,
        this.d.replyAvailability,
        (execution) => {
          const stored = this.d.store.read(eventIdOf(execution.dispatchId));
          if (!stored || !this.takeRuleSlot(slots, stored.record) || !takeActive(stored.record)) return false;
          replayed.add(execution.taskId);
          return true;
        },
        this.d.signal,
        this.d.onError,
      );
      for (const taskId of replayed) refreshReplies(taskId);
      for (const event of events) {
        if (this.d.signal.aborted) break;
        try {
          await this.advance(event, slots, takeActive);
          if (
            this.d.store.owns(event) &&
            event.receipt.state === "running" &&
            !["pending", "sending", "unknown"].includes(event.stop?.status ?? "") &&
            occupancy(event) === "none"
          ) {
            this.d.store.retire(event.receipt.eventId);
          }
        } catch (error) {
          if (!this.d.signal.aborted) this.d.reportError(error);
        } finally {
          if (event.snapshot.source.kind === "automation") {
            const latest = this.d.store.read(event.receipt.eventId);
            if (latest && this.d.store.owns(latest.record)) this.updateRuleSlots(slots, latest.record, occupancy);
          }
        }
      }
    } catch (error) {
      this.d.reportError(error);
    } finally {
      this.checking = false;
      this.scheduleReceiptCheck();
      this.scheduleRecovery();
    }
  }

  private refreshResources(records: OwnedRecord[], occupancy: (record: OwnedRecord) => Occupancy): boolean {
    const counts = noBacklog();
    const held = new Set<string>();
    const released = new Set(this.d.store.releasedReservations());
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
    const synced = this.d.budget?.sync("active", held, released) ?? true;
    if (synced) this.d.store.acknowledgeReleased();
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
      if (receipt.state === "running" && claim?.machineId === this.d.machineId && boundExecution)
        bindings.set(receipt.dispatchId, fingerprint(boundExecution));
    }
    const matches = (execution: ExecutionBinding) => bindings.get(execution.dispatchId) === fingerprint(execution);
    const { outcomes, nativeWaits } = this.d.receipts.schedulingHistory(
      bindings,
      (error) => this.d.reportError(error),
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
          replies = this.d.replies.list(taskId, matches);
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
        this.d.reportError(error);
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

  private current(event: OwnedRecord) {
    const { record, version } = this.d.lookup(event.receipt);
    if (
      !this.d.store.owns(record) ||
      record.identityHash !== event.identityHash ||
      (record.claim && record.claim.machineId !== this.d.machineId)
    )
      return null;
    return { record, version };
  }

  private continuation(source: ContinuationSource): "ready" | "waiting" | "stale" {
    const { parent } = source;
    if (!this.d.matchesExecution(parent)) return "stale";
    const route = this.d.replyAvailability(parent);
    if (route === "closed") return "stale";
    if (route === "stopping") return "waiting";
    if (source.kind === "reply") {
      const question = this.d.receipts.question(parent.taskId, parent.runId, source.requestId, this.d.matchesExecution);
      if (
        question?.receipt.payload.mode !== "normal" ||
        question.view.status !== "awaiting" ||
        question.view.requestVersion !== source.requestVersion ||
        fingerprint(question.receipt.execution) !== fingerprint(parent)
      )
        return "stale";
    }
    const { outcomes } = this.d.receipts.history(parent.taskId, this.d.matchesExecution, this.d.onError);
    return outcomes.get(parent.dispatchId)?.finishedAt ? "ready" : "waiting";
  }

  private async projectContinuation(record: OwnedRecord, source: ContinuationSource): Promise<void> {
    const { receipt } = record;
    try {
      await this.d.tasks.addComment(receipt.taskId, {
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
    if (!this.d.store.owns(event)) return;
    const current = this.current(event);
    if (!current) return;
    const { record } = current;
    const { receipt, snapshot, snapshotHash, agentTarget } = record;
    const signal = this.d.signal;
    const executor = this.d.executor;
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
    const signal = this.d.signal;
    if (!stop || !execution || signal.aborted) return;
    const send = stop.status === "pending";
    if (!send && stop.status !== "sending" && stop.status !== "unknown") return;
    const executor = this.d.executor;
    const started = send
      ? await this.writeStop(record, stop.status, () => {
          const { outcomes } = this.d.receipts.history(receipt.taskId, this.d.matchesExecution, this.d.onError);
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
    return this.d.tasks.withTaskWrite(record.receipt.taskId, async () => {
      if (this.d.signal.aborted) return;
      const current = this.current(record);
      const stop = current?.record.stop;
      if (!current || !stop || stop.stopId !== record.stop?.stopId || stop.status !== previous) return;
      const status = decide();
      if (status !== stop.status)
        await this.d.store.write(
          { ...current.record, stop: { ...stop, status, updatedAt: this.d.now().toISOString() } },
          current.version,
        );
      return status;
    });
  }

  private async prepare(event: OwnedRecord, readiness: "check" | TaskDispatchReadiness): Promise<boolean> {
    const { taskId } = event.receipt;
    return this.d.tasks.dependencies.withWrite(() =>
      this.d.tasks.withTaskWrite(taskId, async () => {
        if (this.d.signal.aborted) return false;
        const current = this.current(event);
        if (!current) return false;
        const { record, version } = current;
        const { receipt, snapshot } = record;
        if (receipt.state !== "pending" && receipt.state !== "claimed") return false;
        const task = this.d.task(taskId, "verify");
        const now = this.d.now();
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
          const original = this.d.retryOriginal(record);
          const blocker = original
            ? this.d.retryTaskIssue(task, original, record.agentTarget)
            : continuation === null
              ? this.d.firstDispatchBlocker(task, record.agentTarget)
              : task.type !== "agent"
                ? "此任务无法继续 Agent 执行"
                : undefined;
          if (blocker) Object.assign(next, { state: "blocked", reason: "task_unavailable", detail: blocker });
          else if (!this.d.retrySourceSafe(record, original)) next.reason = "awaiting_confirmation";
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
              claim ??= { machineId: this.d.machineId, at: now.toISOString() };
            }
          } else return true;
        }
        const changed =
          next.reason !== receipt.reason || next.state !== receipt.state || agentTarget !== record.agentTarget;
        if (changed)
          await this.d.store.write(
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

  sendingIssue(record: OwnedRecord): Partial<DispatchReceipt> | null {
    const { source } = record.snapshot;
    const { taskId } = record.receipt;
    const validateInput = record.retryOf !== undefined || !hasParent(source) || source.kind === "follow-up";
    const task = this.d.task(taskId, "verify");
    const now = this.d.now();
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
    const original = this.d.retryOriginal(record);
    const blocker = original
      ? this.d.retryTaskIssue(task, original, record.agentTarget)
      : hasParent(source)
        ? task.type === "agent" && this.continuation(source) === "ready"
          ? undefined
          : "原执行目标已失效"
        : this.d.firstDispatchBlocker(task, record.agentTarget);
    if (blocker) return { state: "blocked", reason: "task_unavailable", detail: blocker };
    if (validateInput && !sameInput(task, record.retryOf?.taskInput ?? record.snapshot))
      return { state: "stale_input", reason: null, detail: "任务输入或执行配置已变化" };
    if (validateInput && !maySend(task, record.receipt, now))
      return { state: "stale_input", reason: "waiting_schedule", detail: "尚未到最早派遣时间" };
    return null;
  }

  private async beginSending(
    event: OwnedRecord,
    start: () => Promise<TaskDispatchResult>,
  ): Promise<{ result: Promise<TaskDispatchResult> } | null> {
    const { taskId } = event.receipt;
    return this.d.tasks.dependencies.withWrite(() =>
      this.d.tasks.withTaskWrite(taskId, async () => {
        if (this.d.signal.aborted) return null;
        const current = this.current(event);
        if (!current) return null;
        const { record, version } = current;
        if (record.receipt.state !== "claimed" || record.receipt.cancelRequested) return null;
        const settle = (receipt: Partial<DispatchReceipt>, expected: string) =>
          this.d.store.write(
            { ...record, receipt: { ...record.receipt, ...receipt }, finishedAt: this.d.now().toISOString() },
            expected,
          );
        const blocked = this.sendingIssue(record);
        if (blocked) {
          await settle(blocked, version);
          return null;
        }
        if (!this.d.retrySourceSafe(record)) return null;
        await this.d.store.write({ ...record, receipt: { ...record.receipt, state: "sending" } }, version, () => {
          this.d.signal.throwIfAborted();
        });
        if (this.d.signal.aborted) return null;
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
    return this.d.scheduleAdmission?.(source, record.receipt.taskId) ?? false;
  }

  private async finishSending(event: OwnedRecord, send: () => Promise<TaskDispatchResult>): Promise<void> {
    if (this.d.signal.aborted) return;
    const state = this.current(event)?.record.receipt.state;
    if (state !== "sending" && state !== "unknown") return;
    let result: TaskDispatchResult;
    try {
      result = await send();
    } catch {
      result = "unknown";
    }
    const record = await this.d.tasks.withTaskWrite(event.receipt.taskId, async () => {
      if (this.d.signal.aborted) return null;
      const current = this.current(event);
      if (!current) return null;
      const { record, version } = current;
      const receipt = { ...record.receipt };
      if (receipt.state !== "sending" && receipt.state !== "unknown") return null;
      if (typeof result === "object" && result.state === "blocked") {
        return this.d.store.write(
          {
            ...record,
            receipt: {
              ...receipt,
              state: "blocked",
              reason: result.reason ?? "task_unavailable",
              detail: result.detail,
            },
            finishedAt: this.d.now().toISOString(),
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
      const now = this.d.now().toISOString();
      if (result === "accepted" || typeof result === "object") {
        receipt.state = "running";
        receipt.reason = null;
        return this.d.store.write(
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
        return this.d.store.write(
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
        return this.d.store.write({ ...record, receipt, finishedAt: now }, version);
      }
      if (result === "not_sent" && !this.scheduleAllows(record)) {
        return this.d.store.write(
          { ...record, receipt: { ...receipt, state: "stale_input", reason: "waiting_schedule" }, finishedAt: now },
          version,
        );
      }
      receipt.state = result === "not_sent" ? "claimed" : "unknown";
      receipt.reason = result === "not_sent" ? "waiting_resource" : "awaiting_confirmation";
      if (receipt.state === record.receipt.state && receipt.reason === record.receipt.reason) return null;
      return this.d.store.write({ ...record, receipt }, version);
    });
    if (record?.receipt.state === "running") await this.linkTask(record);
  }

  private async linkTask(event: OwnedRecord): Promise<void> {
    if (this.d.signal.aborted) return;
    const record = this.current(event)?.record;
    if (!record || record.receipt.state !== "running") return;
    const { receipt, startedAt } = record;
    const task = this.d.task(receipt.taskId);
    const id = `sys-${receipt.runId}-dispatched`;
    if (!task || task.readOnly || task.comments.some((comment) => comment.id === id)) return;
    try {
      await this.d.tasks.addComment(
        task.id,
        {
          id,
          at: startedAt ?? receipt.acceptedAt,
          source: "system",
          run: receipt.runId,
          event: "dispatched",
          body: "已派发",
        },
        () => this.d.signal.throwIfAborted(),
      );
    } catch (error) {
      if (!isHuhuError(error) || error.code !== "NOT_FOUND") throw error;
    }
  }
}
