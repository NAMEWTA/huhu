import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import {
  AutomationInspectResultSchema,
  AutomationPreflightResultSchema,
  HuhuError,
  type Occurrence,
  type Plan,
  type PlanMissedPolicy,
  type PlanPrincipal,
  type PlanSchedule,
  type TaskScheduleAdmission,
} from "@huhu/contracts";
import type { RegisteredAutomationAction } from "./action-registry.js";
import { currentIntervalSlot, nextPlanSlot, planSlotsAfter, slotDueAt, type PlanSlot } from "./clock.js";
import {
  acknowledgeOccurrence,
  decodeJournalEntry,
  actionReceiptSchema,
  insertOccurrence,
  journalEntry,
  occupiedPlan,
  pendingOccurrences,
  skipCoalesced,
  updateOccurrence,
  type JournalEntry,
} from "./plan-journal.js";
import { advanceSchedule, getPlan, type PlanRecord } from "./plan-records.js";
import type { PlanService } from "./plan-service.js";
import type { ScheduleGate } from "./schedule-gate.js";

type MissedSelection = { slots: PlanSlot[]; missed: boolean };
type RetryRequest = {
  pluginId: string;
  actionId: string;
  commandRevision: string;
  occurrence: Occurrence;
  input: Pick<JournalEntry["frozen"], "target" | "params">;
  signal: AbortSignal;
};

export interface PlanSchedulerOptions {
  /** A consumer takes execution ownership only after its old execution entry is removed. */
  actionIds(): readonly string[];
  gate: Pick<ScheduleGate, "view" | "allows">;
  heartbeatMs?: number;
  reconciliationMs?: number;
  actionTimeoutMs?: number;
  concurrency?: number;
  /** Check the original authenticated web or tool principal before a queued manual send. */
  principalCurrent?: (
    principal: PlanPrincipal,
    plan: Plan,
    signal: AbortSignal,
    operation: "createUser" | "runNow",
  ) => boolean;
  /** The concrete external command adapter must also enforce this on its durable dispatch entry. */
  authorizeExternalRetry?: (request: RetryRequest) => Promise<"first-claim" | "resume-paused" | "blocked">;
  onError?: (error: unknown) => void;
}

function windowMs(policy: PlanMissedPolicy, heartbeatMs: number): number {
  if (policy.kind === "skip") return heartbeatMs;
  return (policy.kind === "latest-within-grace" ? policy.graceMinutes : policy.windowMinutes) * 60_000;
}

function selectSlots(
  schedule: PlanSchedule,
  cursor: PlanSlot,
  zone: string,
  now: number,
  policy: PlanMissedPolicy,
  heartbeatMs: number,
  allowedAfter: number,
): MissedSelection {
  const first = slotDueAt(cursor.scheduledFor);
  const floor = Math.max(first, now - windowMs(policy, heartbeatMs), allowedAfter + 1);
  if (floor > now) return { slots: [], missed: first > allowedAfter };
  const inWindow = function* (from: number) {
    for (const slot of planSlotsAfter(schedule, zone, new Date(from - 1))) {
      if (slotDueAt(slot.scheduledFor) > now) break;
      yield slot;
    }
  };
  if (policy.kind === "bounded-window") {
    const slots: PlanSlot[] = [];
    for (const slot of inWindow(floor)) {
      if (slots.length === policy.limit) break;
      slots.push(slot);
    }
    return { slots, missed: first < floor && first > allowedAfter };
  }
  // Search the newest window first so a long offline interval does not enumerate old slots.
  for (let width = 1_000; ; width *= 2) {
    const from = Math.max(floor, now - width);
    let latest: PlanSlot | undefined;
    for (const slot of inWindow(from)) latest = slot;
    if (latest) return { slots: [latest], missed: first > allowedAfter && latest.slotKey !== cursor.slotKey };
    if (from === floor) return { slots: [], missed: first > allowedAfter };
  }
}

function untilAbort<T>(signal: AbortSignal, work: () => T | Promise<T>): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    void Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return work();
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", stop));
  });
}

const pending = (occurrence: Occurrence) => ["waiting", "running", "unknown"].includes(occurrence.state);
const timingOf = (slot: PlanSlot) => ({ trigger: "scheduled", ...slot }) as const;
const wallClock = (trigger: PlanSchedule) => trigger.kind === "cron" || trigger.kind === "calendar";
const batchSize = 64;

export class PlanScheduler {
  private readonly lifetime = new AbortController();
  private selecting = false;
  private readonly active = new Set<string>();
  private readonly heartbeatMs: number;
  private readonly reconciliationMs: number;
  private readonly timeoutMs: number;
  private readonly concurrency: number;
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    readonly plans: PlanService,
    private readonly options: PlanSchedulerOptions,
  ) {
    this.heartbeatMs = options.heartbeatMs ?? 1_000;
    this.reconciliationMs = options.reconciliationMs ?? 5_000;
    this.timeoutMs = options.actionTimeoutMs ?? 30_000;
    this.concurrency = options.concurrency ?? 4;
  }

  start(): void {
    if (this.timer || this.plans.database.readOnly || this.lifetime.signal.aborted) return;
    // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- Automations 计划端口。业务排期、领取与恢复均由此心跳驱动。
    this.timer = setInterval(
      () => void this.tick().catch((error: unknown) => this.options.onError?.(error)),
      this.heartbeatMs,
    );
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    delete this.timer;
    this.lifetime.abort();
  }

  allowsSourceWork(occurrenceId: string, retryFailedEffect = false): boolean {
    if (this.lifetime.signal.aborted || this.plans.database.readOnly) return false;
    return (
      this.plans.database.read((db) => {
        const entry = journalEntry(db, occurrenceId);
        if (
          !entry ||
          entry.occurrence.phase === "claimed" ||
          !(
            ["running", "completed", "unknown"].includes(entry.occurrence.state) ||
            (retryFailedEffect && entry.occurrence.state === "failed")
          )
        )
          return false;
        const eligible = this.eligible(db, entry, undefined, true);
        return (
          typeof eligible !== "string" &&
          this.principalAllowed(entry.occurrence, eligible, this.lifetime.signal) === true
        );
      }) ?? false
    );
  }

  allowsTaskDispatch: TaskScheduleAdmission = (source, taskId) => {
    const occurrenceId = source.kind === "follow-up" ? source.followUpId : source.occurrenceId;
    if (!this.allowsSourceWork(occurrenceId)) return false;
    return (
      this.plans.database.read((db) => {
        const entry = journalEntry(db, occurrenceId);
        const record = entry && getPlan(db, entry.occurrence.plan.planId);
        if (!entry || record?.plan.source.plugin !== "tasks") return false;
        if (source.kind === "automation")
          return (
            entry.occurrence.plan.planId === source.ruleId && entry.occurrence.plan.revision === source.ruleVersion
          );
        return (
          entry.frozen.target.id === taskId &&
          entry.occurrence.timing.trigger === "scheduled" &&
          entry.occurrence.timing.scheduledFor === source.scheduledFor
        );
      }) ?? false
    );
  };

  /** Called by the host on explicit deactivation. Normal shutdown only stops the heartbeat. */
  suspendSource(pluginId: string): void {
    const { instance } = this.plans.executionScope();
    if (
      this.plans.database.readOnly ||
      this.lifetime.signal.aborted ||
      !this.plans.database.read((db) =>
        db
          .prepare("SELECT 1 FROM plans WHERE vault_instance = ? AND source_plugin = ? LIMIT 1")
          .get(instance, pluginId),
      )
    )
      return;
    const actionIds = JSON.stringify(this.options.actionIds());
    this.plans.database.write((db) => {
      db.prepare(`
        UPDATE plans SET suspended = 1 WHERE vault_instance = ? AND source_plugin = ? AND next_at_ms IS NOT NULL
          AND action_id IN (SELECT value FROM json_each(?))
      `).run(instance, pluginId, actionIds);
      db.prepare(`
        UPDATE occurrences SET state = 'cancelled',
          payload = json_set(payload, '$.state', 'cancelled', '$.reason', 'plugin-disabled')
        WHERE phase = 'claimed' AND state = 'waiting'
          AND plan_id IN (SELECT plan_id FROM plans WHERE vault_instance = ? AND source_plugin = ? AND action_id IN (SELECT value FROM json_each(?)))
      `).run(instance, pluginId, actionIds);
    });
  }

  wake(ref: { planId: string; revision: string }): void {
    if (this.lifetime.signal.aborted || this.plans.database.readOnly || this.options.gate.view().paused) return;
    this.plans.database.write((db) => {
      const record = getPlan(db, ref.planId);
      if (
        !record ||
        record.plan.revision !== ref.revision ||
        record.plan.intent !== "enabled" ||
        record.plan.retiredAt ||
        !this.options.actionIds().includes(record.plan.actionId) ||
        occupiedPlan(db, ref.planId)
      )
        return;
      const { action, configuration } = this.plans.executionPlan(db, record);
      if (!configuration || !action || configuration.trigger.kind !== "interval") return;
      const now = this.plans.now().getTime();
      const zone = this.plans.timeZone();
      const slot = currentIntervalSlot(configuration.trigger, now);
      if (!this.automaticAllowed(slot.scheduledFor)) return;
      const operationRef = action.operationRef?.({ target: record.plan.target, params: configuration.params });
      insertOccurrence(
        db,
        record.plan,
        configuration,
        action.commandRevision,
        this.plans.schedulerPrincipal(),
        timingOf(slot),
        zone,
        now,
        undefined,
        false,
        true,
        operationRef,
      );
    });
  }

  async tick(): Promise<void> {
    if (this.selecting || this.plans.database.readOnly || this.lifetime.signal.aborted) return;
    // 只防止同步领取重入。一个慢动作不能阻塞其他计划的下一次心跳。
    this.selecting = true;
    let work: Promise<void>[];
    try {
      work = this.select();
    } finally {
      this.selecting = false;
    }
    await Promise.all(work);
  }

  private select(): Promise<void>[] {
    const actionIds = [...new Set(this.options.actionIds())];
    if (!actionIds.length) return [];
    const scope = { ...this.plans.executionScope(), actionIds };
    const now = this.plans.now().getTime();
    const selected = JSON.stringify(actionIds);
    const gate = this.options.gate.view();
    const zone = this.plans.timeZone();
    if (!gate.paused) {
      const activeActions = JSON.stringify(actionIds.filter((id) => this.plans.registry.getAction(id)));
      const connections = JSON.stringify(scope.connections);
      const due = this.plans.database.read((db) =>
        db
          .prepare(`
        SELECT plan_id FROM (
          SELECT plan_id, next_at_ms FROM plans
          WHERE next_at_ms <= :now AND suspended = 0 AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:selected))
          UNION
          SELECT plan_id, next_at_ms FROM plans
          WHERE suspended = 1 AND next_at_ms IS NOT NULL AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
            AND (owner_connection IS NULL OR owner_connection IN (SELECT value FROM json_each(:connections)))
          UNION
          SELECT plan_id, next_at_ms FROM plans INDEXED BY plans_wall_clock
          WHERE schedule_zone < :zone AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
          UNION
          SELECT plan_id, next_at_ms FROM plans INDEXED BY plans_wall_clock
          WHERE schedule_zone > :zone AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
        ) ORDER BY next_at_ms, plan_id LIMIT :limit
      `)
          .all({
            now,
            instance: scope.instance,
            machine: scope.machine,
            selected,
            activeActions,
            connections,
            zone,
            limit: batchSize,
          }),
      );
      for (const row of due ?? []) {
        try {
          this.plans.database.write((db) => {
            const record = getPlan(db, String(row["plan_id"]));
            if (record) this.claimScheduled(db, record, now, zone, gate.changedAt);
          });
        } catch (error) {
          this.options.onError?.(error);
        }
      }
    }
    const free = this.concurrency - this.active.size;
    if (free <= 0) return [];
    const entries: JournalEntry[] = [];
    const excluded = [...this.active];
    // 连接错误在派发前整批上抛。只隔离本轮解码失败的计划，不改变其原始状态或重新发送。
    while (entries.length < free) {
      const remaining = free - entries.length;
      const rows = this.plans.database.read((db) => pendingOccurrences(db, scope, excluded, now, remaining)) ?? [];
      for (const row of rows) {
        const planId = String(row.plan_id);
        const occurrenceId = String(row.occurrence_id);
        excluded.push(planId);
        try {
          const entry = decodeJournalEntry(row);
          if (entry.occurrence.occurrenceId !== occurrenceId || entry.occurrence.plan.planId !== planId)
            throw new Error("计划执行记录标识不一致");
          entries.push(entry);
        } catch (cause) {
          this.options.onError?.(
            Object.assign(new Error("无法核验计划执行记录 " + occurrenceId, { cause }), { occurrenceId }),
          );
        }
      }
      if (rows.length < remaining) break;
    }
    const work: Promise<void>[] = [];
    for (const entry of entries) {
      if (this.active.has(entry.occurrence.plan.planId)) continue;
      const planId = entry.occurrence.plan.planId;
      this.active.add(planId);
      work.push(
        this.process(entry)
          .catch((error: unknown) => {
            if (!this.lifetime.signal.aborted) this.options.onError?.(error);
          })
          .finally(() => this.active.delete(planId)),
      );
    }
    return work;
  }

  private automaticAllowed(slot: string): boolean {
    return this.options.gate.allows(new Date(slotDueAt(slot)).toISOString());
  }

  private claimScheduled(
    db: DatabaseSync,
    record: PlanRecord,
    now: number,
    zone: string,
    changedAt: string | null,
  ): void {
    const { plan } = record;
    if (plan.retiredAt || plan.intent !== "enabled" || !this.options.actionIds().includes(plan.actionId)) return;
    const { action, availability, configuration } = this.plans.executionPlan(db, record);
    if (!configuration || !action) {
      if (record.nextAt && !record.suspended && availability.state === "blocked") {
        db.prepare("UPDATE plans SET suspended = 1 WHERE plan_id = ? AND revision = ?").run(plan.planId, plan.revision);
      }
      return;
    }
    const { trigger } = configuration;
    const scheduleZone = wallClock(trigger) ? zone : null;
    const next = () => nextPlanSlot(trigger, zone, new Date(now));
    if (record.suspended || record.scheduleZone !== scheduleZone) {
      advanceSchedule(db, plan, next(), scheduleZone);
      return;
    }
    if (!record.nextAt || !record.slotKey || slotDueAt(record.nextAt) > now) return;
    const cursor = { scheduledFor: record.nextAt, slotKey: record.slotKey };
    const principal = this.plans.schedulerPrincipal();
    const allowedAfter = changedAt ? Date.parse(changedAt) : -Infinity;
    const input = { target: plan.target, params: configuration.params };
    const policy = action.missedPolicy(input);
    const operationRef = action.operationRef?.(input);
    const { slots, missed } = selectSlots(trigger, cursor, zone, now, policy, this.heartbeatMs, allowedAfter);
    if (missed && this.automaticAllowed(cursor.scheduledFor)) {
      const reason =
        slotDueAt(cursor.scheduledFor) < now - windowMs(policy, this.heartbeatMs)
          ? "outside-schedule-window"
          : "catch-up-coalesced";
      insertOccurrence(
        db,
        plan,
        configuration,
        action.commandRevision,
        principal,
        timingOf(cursor),
        zone,
        now,
        { state: "missed", reason },
        false,
        false,
        operationRef,
      );
    }
    const occupied = occupiedPlan(db, plan.planId);
    const latest = slots[slots.length - 1];
    for (const slot of slots) {
      if (!this.automaticAllowed(slot.scheduledFor)) continue;
      if (occupied && action.definition.overlap === "coalesce" && slot === latest) {
        skipCoalesced(db, plan.planId);
        insertOccurrence(
          db,
          plan,
          configuration,
          action.commandRevision,
          principal,
          timingOf(slot),
          zone,
          now,
          undefined,
          true,
          false,
          operationRef,
        );
      } else {
        insertOccurrence(
          db,
          plan,
          configuration,
          action.commandRevision,
          principal,
          timingOf(slot),
          zone,
          now,
          occupied ? { state: "skipped", reason: "overlap" } : undefined,
          false,
          false,
          operationRef,
        );
      }
    }
    advanceSchedule(db, plan, next(), scheduleZone);
  }

  private eligible(
    db: DatabaseSync,
    entry: JournalEntry,
    action?: RegisteredAutomationAction,
    alreadyDispatched = false,
  ): { record: PlanRecord; action: RegisteredAutomationAction } | string {
    const { occurrence, frozen } = entry;
    const record = getPlan(db, occurrence.plan.planId);
    if (
      !record ||
      record.plan.revision !== occurrence.plan.revision ||
      record.plan.retiredAt ||
      !isDeepStrictEqual(record.plan.owner, frozen.owner)
    )
      return "plan-revision-changed";
    if (!this.options.actionIds().includes(record.plan.actionId)) return "execution-owner-changed";
    const current = this.plans.executionPlan(db, record);
    if (current.availability.state === "blocked") return current.availability.reason;
    if (
      !current.action ||
      !current.configuration ||
      current.action.definition.version !== occurrence.actionVersion ||
      (action && action.signal !== current.action.signal)
    )
      return "action-version-changed";
    if (current.action.commandRevision !== frozen.commandRevision) return "command-revision-changed";
    if (occurrence.timing.trigger === "scheduled") {
      if (
        record.plan.intent !== "enabled" ||
        !this.automaticAllowed(occurrence.timing.scheduledFor) ||
        (record.suspended && !frozen.wake)
      )
        return "schedule-paused";
      if (wallClock(current.configuration.trigger) && occurrence.effectiveZone !== this.plans.timeZone())
        return "time-zone-changed";
      if (!alreadyDispatched) {
        const now = this.plans.now().getTime();
        const activeWake =
          frozen.wake &&
          current.configuration.trigger.kind === "interval" &&
          currentIntervalSlot(current.configuration.trigger, now).slotKey === occurrence.timing.slotKey;
        if (
          !activeWake &&
          now - slotDueAt(occurrence.timing.scheduledFor) >
            windowMs(current.action.missedPolicy({ target: frozen.target, params: frozen.params }), this.heartbeatMs)
        )
          return "outside-schedule-window";
      }
    } else if (record.plan.intent === "paused" && !current.action.definition.runWhenPaused) return "plan-paused";
    current.action.assertCurrent();
    return { record, action: current.action };
  }

  private defer(entry: JournalEntry, reason: string): void {
    if (this.lifetime.signal.aborted) return;
    this.plans.database.write((db) => {
      updateOccurrence(
        db,
        entry.occurrence,
        { ...entry.occurrence, state: "unknown", reason },
        this.plans.now().getTime() + this.reconciliationMs,
      );
    });
  }

  private decline(
    entry: JournalEntry,
    reason: string,
    state: "cancelled" | "missed" | "skipped" | "failed" = "cancelled",
  ): void {
    if (entry.occurrence.phase !== "claimed") return this.defer(entry, reason);
    if (this.lifetime.signal.aborted) return;
    this.plans.database.write((db) => {
      updateOccurrence(db, entry.occurrence, { ...entry.occurrence, state, reason });
    });
  }

  private async process(entry: JournalEntry): Promise<void> {
    if (!pending(entry.occurrence) || this.lifetime.signal.aborted) return;
    if (entry.occurrence.phase !== "claimed") return this.reconcile(entry);
    await this.deliver(entry);
  }

  private principalAllowed(
    occurrence: Occurrence,
    eligible: { record: PlanRecord; action: RegisteredAutomationAction },
    signal: AbortSignal,
  ): boolean {
    const { action, record } = eligible;
    const manual = occurrence.timing.trigger === "manual";
    const principal = manual ? occurrence.createdBy : record.plan.createdBy;
    if (
      manual &&
      action.origin === "builtin" &&
      record.plan.managementKind === "builtin" &&
      principal[1] === `plugin:${action.pluginId}`
    )
      return true;
    if (!manual && !["cli", "http", "mcp"].includes(principal[1])) return true;
    return (
      this.options.principalCurrent?.(principal, record.plan, signal, manual ? "runNow" : "createUser") ??
      principal[1] === "desktop"
    );
  }

  private async deliver(entry: JournalEntry, expectedAction?: RegisteredAutomationAction): Promise<void> {
    const eligible = this.plans.database.read((db) => this.eligible(db, entry, expectedAction));
    if (!eligible || typeof eligible === "string") {
      const reason = eligible ?? "plan-unavailable";
      return this.decline(entry, reason, reason === "outside-schedule-window" ? "missed" : "cancelled");
    }
    const { occurrence, frozen } = entry;
    const { action } = eligible;
    const ruleSignal = AbortSignal.any([action.signal, this.lifetime.signal]);
    const signal = AbortSignal.any([ruleSignal, AbortSignal.timeout(this.timeoutMs)]);
    const context = { principal: occurrence.createdBy, signal };
    const input = { target: frozen.target, params: frozen.params };
    try {
      const principal = occurrence.createdBy;
      if (!this.principalAllowed(occurrence, eligible, signal)) {
        return this.decline(entry, "principal-unavailable");
      }
      if (!(await untilAbort(signal, () => this.plans.verifyExecutionObjects(action, input, principal))))
        return this.decline(entry, "target-unavailable", "skipped");
      const preflight = AutomationPreflightResultSchema.parse(
        await untilAbort(signal, () => action.handlers.preflight(input, context)),
      );
      if (preflight.kind === "skipped") return this.decline(entry, preflight.reason, "skipped");
      if (expectedAction && action.origin === "external") {
        const commandRevision = frozen.commandRevision;
        if (!commandRevision) return this.defer(entry, "command-revision-unavailable");
        const decision = await untilAbort(signal, () =>
          this.options.authorizeExternalRetry?.({
            pluginId: action.pluginId,
            actionId: action.definition.actionId,
            commandRevision,
            occurrence: structuredClone(occurrence),
            input: structuredClone(input),
            signal,
          }),
        );
        if (decision !== "first-claim" && decision !== "resume-paused")
          return this.defer(entry, "parent-receipt-not-retryable");
      }
    } catch {
      if (ruleSignal.aborted) return;
      return this.decline(entry, "preflight-unavailable", "failed");
    }

    if (ruleSignal.aborted) return;
    const admitted = this.plans.database.write((db) => {
      const current = this.eligible(db, entry, action);
      if (typeof current === "string") return current;
      ruleSignal.throwIfAborted();
      const dispatched: Occurrence = {
        ...occurrence,
        actualAt: occurrence.actualAt ?? this.plans.now().toISOString(),
        phase: "dispatched",
        state: "running",
        reason: null,
      };
      return updateOccurrence(db, occurrence, dispatched, this.plans.now().getTime() + this.reconciliationMs)
        ? dispatched
        : undefined;
    });
    if (typeof admitted === "string") return this.decline(entry, admitted);
    if (!admitted) return;
    const sent = { ...entry, occurrence: admitted };
    try {
      // No await separates this scope check from entry into the registered execute adapter.
      ruleSignal.throwIfAborted();
      const execution = AbortSignal.any([ruleSignal, AbortSignal.timeout(this.timeoutMs)]);
      const assertAdmissible = () => {
        execution.throwIfAborted();
        const current = this.plans.database.read((db) => this.eligible(db, sent, action, true));
        if (!current || typeof current === "string" || this.principalAllowed(admitted, current, execution) !== true)
          throw new HuhuError("VERSION_CONFLICT", "计划执行资格已变化", { details: { reason: "schedule-revoked" } });
      };
      const command = action.handlers.execute(input, {
        occurrence: admitted,
        principal: occurrence.createdBy,
        signal: execution,
        assertAdmissible,
      });
      const receipt = actionReceiptSchema.parse(await untilAbort(execution, () => command));
      if (!this.lifetime.signal.aborted) this.acknowledge(sent, receipt);
    } catch {
      this.defer(sent, "delivery-unconfirmed");
    }
  }

  private acknowledge(entry: JournalEntry, receipt: ReturnType<typeof actionReceiptSchema.parse>): void {
    const saved = this.plans.database.write((db) =>
      acknowledgeOccurrence(db, entry.occurrence, receipt, this.plans.now().getTime() + this.reconciliationMs),
    );
    if (!saved) this.defer(entry, "receipt-conflict");
  }

  private async reconcile(entry: JournalEntry): Promise<void> {
    const { occurrence, frozen } = entry;
    const record = this.plans.database.read((db) => getPlan(db, occurrence.plan.planId));
    const action = record && this.plans.recoveryAction(record.plan, occurrence, frozen.owner);
    const inspect = action?.handlers.inspect;
    if (!action || !inspect) return this.defer(entry, action ? "inspection-unavailable" : "action-unavailable");
    if (action.commandRevision !== frozen.commandRevision || (action.origin === "external" && !frozen.commandRevision))
      return this.defer(entry, "command-revision-changed");
    const signal = AbortSignal.any([action.signal, this.lifetime.signal, AbortSignal.timeout(this.timeoutMs)]);
    try {
      const result = AutomationInspectResultSchema.parse(
        await untilAbort(signal, () => inspect(occurrence.operationRef, { principal: occurrence.createdBy, signal })),
      );
      if (this.lifetime.signal.aborted) return;
      if (result.kind === "accepted") return this.acknowledge(entry, result.effect);
      if (
        result.kind === "confirmed-not-accepted" &&
        occurrence.phase === "dispatched" &&
        action.definition.redeliver === "idempotent"
      ) {
        await this.deliver(entry, action);
        return;
      }
      this.defer(entry, result.reason);
    } catch {
      this.defer(entry, "inspection-unconfirmed");
    }
  }
}
