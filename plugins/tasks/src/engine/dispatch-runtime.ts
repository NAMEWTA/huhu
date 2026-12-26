import { type ExecutionBinding, type TaskDto, type TaskScheduleAdmission } from "@huhu/contracts";
import type { DeviceDispatchBudget } from "@huhu/vault";
import {
  eventIdOf,
  fingerprint,
  holdsTask,
  type DispatchRecord,
  type DispatchLookup,
  type DispatchStore,
  type OwnedRecord,
} from "./dispatch-store.js";
import type { ReceiptSnapshot, TaskReceiptInbox } from "./receipt-inbox.js";
import type { ReplyAvailability, TaskNativeReplies } from "./native-replies.js";
import type { TasksService } from "./service.js";
import { type TaskDispatchExecutor, type TaskDispatchWork } from "./dispatch-types.js";
import { type RuleSlots, takeRuleSlot, TaskDispatchAttempt } from "./dispatch-attempt.js";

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
export interface DispatchRuntimePorts {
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

/** Owns native receipt wake/recovery timers, scheduling reservations, and advancement of
 * each durable attempt. The single coordinator's AbortSignal and
 * current admission decisions stay shared. No independent execution source. */
export class TaskDispatchRuntime {
  private checking = false;
  private receiptCheckQueued = false;
  private receiptCheckImmediate: NodeJS.Immediate | undefined;
  private recoveryTimer: NodeJS.Timeout | undefined;
  private recoveryDelay: number | undefined;
  private automationRecovery?: { hasPending(): boolean; resume(): Promise<void> };
  private resourceCounts = noBacklog();

  readonly attempt: TaskDispatchAttempt;

  constructor(private readonly d: DispatchRuntimePorts) {
    this.attempt = new TaskDispatchAttempt(d);
  }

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
          if (!stored || !takeRuleSlot(slots, stored.record) || !takeActive(stored.record)) return false;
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
          await this.attempt.advance(event, slots, takeActive);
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
}
