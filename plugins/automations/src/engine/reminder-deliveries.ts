import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import {
  errors,
  HuhuError,
  isHuhuError,
  AutomationActionReceiptSchema,
  type AutomationActionReceipt,
  type AutomationExecutionReceipt,
  type AutomationInspectResult,
  type Occurrence,
  type PlanOccurrence,
  type PlanOccurrenceLink,
  type TaskAutomationAdmission,
  type TaskAutomationNotificationService,
} from "@huhu/contracts";
import { filesystemIdentity, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import type { TaskRuleDispatch } from "@huhu/contracts";
import type { PlanDatabase } from "./plan-database.js";
import { readPlanOccurrence } from "./plan-records.js";
import { acknowledgeOccurrence } from "./plan-journal.js";
import type { FocusDeadlinePort } from "@huhu/kernel";
import type { ScheduleGate } from "./schedule-gate.js";

const directory = "automations/reminder-deliveries";
const digest = (fields: string[]) => createHash("sha256").update(JSON.stringify(fields)).digest("hex");
const Id = z.string().regex(/^rem-(?:[a-f0-9]{64}|[a-f0-9-]{36})$/);
const Instant = z.iso.datetime();
const RecordSchema = z.strictObject({
  format: z.literal(1),
  id: Id,
  vaultId: z.string().min(1),
  owner: z.string().regex(/^[a-f0-9]{64}$/),
  ruleId: z.string().min(1),
  ruleVersion: z.string().min(1),
  scheduledFor: Instant.nullable(),
  startedAt: Instant,
  finishedAt: Instant.nullable(),
  text: z.string().min(1),
  taskBody: z.string(),
  notificationModule: z.enum(["tasks", "automations", "home"]),
  notification: z.enum(["disabled", "pending", "sending", "sent", "unknown"]),
  task: z.enum(["disabled", "pending", "created", "unavailable"]),
  source: z.enum(["task-reminder", "focus-deadline", "generic-reminder"]),
  targetTask: z.string().optional(),
  observation: AutomationActionReceiptSchema.optional(),
  journalOccurrenceId: z.string(),
  journalOperationRef: z.string(),
  comment: z.enum(["pending", "writing", "written", "unavailable"]).optional(),
  focusSettled: z.literal(true).optional(),
  cancelled: z.boolean().optional(),
});
type ReminderRecord = z.infer<typeof RecordSchema>;
type Stored = { data: ReminderRecord; version: string };
type PlanReminder = {
  planId: string;
  revision: string;
  scheduledFor: string;
  source: NonNullable<ReminderRecord["source"]>;
  title: string;
  taskId?: string | undefined;
  observation?: AutomationActionReceipt;
  effect: "notification" | "task" | "both" | "comment";
  journalOccurrenceId: string;
  journalOperationRef: string;
};
type ReminderTrigger = {
  ruleId: string;
  at: string;
  assertCurrent?: () => void;
  plan: PlanReminder;
};
type Notification = { id: string; title: string; module: string; body?: string; occurrence: PlanOccurrenceLink };
export type ReminderNotifications = { send(notification: Notification): void; has(id: string): boolean };
const reminderTaskId = (id: string) => `task-${digest(["reminder", id]).slice(0, 32)}`;
const notificationId = (id: string) => `ntf-${digest(["reminder", id])}`;
const taskPlanDeliveryId = (operationRef: string) => `rem-${digest(["task-plan", operationRef])}`;
const commentId = (id: string) => `c-${digest(["observation", id])}`;

/** A reminder occurrence checkpoints each effect independently. */
export class ReminderDeliveries {
  private readonly owner: string | null;
  private readonly active = new Map<string, Promise<ReminderRecord | null>>();
  private readonly lifetime = new AbortController();

  constructor(
    private readonly files: VaultFiles,
    private readonly vaultId: string,
    machine: string,
    private readonly gate: ScheduleGate,
    private readonly tasks: () => TaskRuleDispatch | undefined,
    private readonly taskPath: (taskId: string) => string | undefined,
    private readonly notifications: ReminderNotifications,
    private readonly now: () => Date,
    private readonly taskAvailable: (taskId: string) => boolean = () => true,
    private readonly writeComment?: (taskId: string, commentId: string, body: string) => Promise<unknown>,
    private readonly focus?: FocusDeadlinePort,
    private readonly readComment?: (taskId: string, id: string, body: string) => boolean | undefined,
    private readonly taskPlanCurrent?: TaskAutomationAdmission,
  ) {
    const stat = statSync(files.root, { bigint: true });
    const identity = filesystemIdentity(stat);
    this.owner =
      identity && stat.birthtimeNs > 0n ? digest([vaultId, machine, identity, String(stat.birthtimeNs)]) : null;
  }

  async close(): Promise<void> {
    this.lifetime.abort();
    await Promise.allSettled(this.active.values());
  }

  readonly taskPlanNotifications: TaskAutomationNotificationService = {
    send: async (occurrence: Occurrence, task, assertAdmissible) => {
      const at =
        occurrence.timing.trigger === "scheduled"
          ? occurrence.timing.scheduledFor
          : (occurrence.actualAt ?? this.now().toISOString());
      const id = taskPlanDeliveryId(occurrence.operationRef);
      assertAdmissible();
      const row = await this.run(id, {
        ruleId: occurrence.plan.planId,
        at,
        assertCurrent: assertAdmissible,
        plan: {
          planId: occurrence.plan.planId,
          revision: occurrence.plan.revision,
          taskId: task.id,
          title: task.title,
          scheduledFor: at,
          source: "task-reminder",
          effect: "notification",
          journalOccurrenceId: occurrence.occurrenceId,
          journalOperationRef: occurrence.operationRef,
        },
      });
      if (row?.cancelled)
        return {
          state: "failed",
          operationRef: notificationId(id),
          domainRef: null,
          safeSummary: "原计划或任务已变化",
        };
      const inspected = this.taskPlanNotifications.inspect(occurrence.operationRef);
      return inspected.kind === "accepted"
        ? inspected.effect
        : { state: "unknown", operationRef: notificationId(id), domainRef: null, safeSummary: inspected.reason };
    },
    inspect: (operationRef) => {
      const id = taskPlanDeliveryId(operationRef);
      const notice = notificationId(id);
      const row = this.load(id)?.data;
      if (row && !this.owns(row)) return { kind: "unknown", reason: "提醒归属已变化" };
      if (row?.notification === "sent" || this.notifications.has(notice)) {
        return {
          kind: "accepted",
          effect: {
            state: "completed",
            operationRef: notice,
            domainRef: { kind: "notification", id: notice },
            safeSummary: "任务提醒已发送",
          },
        };
      }
      return row?.notification === "sending" || row?.notification === "unknown"
        ? { kind: "unknown", reason: "通知送达待核实" }
        : { kind: "confirmed-not-accepted", reason: "尚未开始发送通知" };
    },
  };

  hasOpenTask(id: string) {
    return this.taskAvailable(id);
  }

  async deliverReminder(
    occurrence: Occurrence,
    title: string,
    effect: PlanReminder["effect"],
    assertCurrent: () => void,
    options: { taskId?: string | undefined; observation?: AutomationActionReceipt; source?: "focus-deadline" } = {},
  ): Promise<AutomationExecutionReceipt> {
    const at = occurrence.timing.trigger === "scheduled" ? occurrence.timing.scheduledFor : occurrence.actualAt!;
    const { planId, revision } = occurrence.plan;
    const plan: PlanReminder = {
      planId,
      revision,
      scheduledFor: at,
      source: "generic-reminder",
      title,
      effect,
      ...options,
      journalOccurrenceId: occurrence.occurrenceId,
      journalOperationRef: occurrence.operationRef,
    };
    const row = await this.run(taskPlanDeliveryId(occurrence.operationRef), {
      ruleId: planId,
      at,
      plan,
      assertCurrent,
    });
    if (!row)
      return {
        state: "completed",
        outcome: "skipped",
        reason: "plan-unavailable",
        operationRef: occurrence.operationRef,
        domainRef: null,
        safeSummary: "发生已失去执行资格",
      };
    const result = this.inspectReminder(occurrence.operationRef);
    if (result.kind === "accepted") return result.effect;
    return { state: "unknown", operationRef: occurrence.operationRef, domainRef: null, safeSummary: result.reason };
  }

  async reconcileReminder(operationRef: string): Promise<AutomationInspectResult> {
    const id = taskPlanDeliveryId(operationRef);
    const row = this.load(id);
    if (row && this.owns(row.data) && row.data.journalOccurrenceId && this.current(row.data) && !row.data.finishedAt)
      await this.run(id);
    return this.inspectReminder(operationRef);
  }

  inspectReminder(operationRef: string): AutomationInspectResult {
    const id = taskPlanDeliveryId(operationRef);
    const row = this.load(id)?.data;
    if (!row) return { kind: "confirmed-not-accepted", reason: "reminder-not-recorded" };
    if (!this.owns(row) || !row.journalOccurrenceId || row.source === "task-reminder")
      return { kind: "unknown", reason: "reminder-owner-unavailable" };
    const receipt = this.readPlanOccurrence(id)!;
    const effects = receipt.effects.map((item) => ({
      state:
        item.state === "completed"
          ? ("completed" as const)
          : item.state === "unknown"
            ? ("unknown" as const)
            : ("failed" as const),
      operationRef: item.effectId,
      domainRef: item.target,
      safeSummary:
        item.kind === "focus-settlement"
          ? "专注结算"
          : item.kind === "notification"
            ? "提醒通知"
            : item.kind === "task-comment"
              ? "任务评论"
              : "提醒任务",
    }));
    const state = !row.finishedAt
      ? "accepted"
      : effects.some((e) => e.state === "unknown")
        ? "unknown"
        : effects.every((e) => e.state === "completed")
          ? "completed"
          : effects.some((e) => e.state === "completed")
            ? "partial"
            : "failed";
    return {
      kind: "accepted",
      effect: {
        state,
        ...(state === "partial" && { reason: "partial-delivery" }),
        operationRef,
        domainRef: { kind: "reminder-delivery", id },
        safeSummary: `已完成 ${effects.filter((e) => e.state === "completed").length}/${effects.length} 项提醒效果`,
        effects: row.observation ? [row.observation, ...effects] : effects,
      },
    };
  }

  readPlanOccurrence(id: string): PlanOccurrence | null {
    if (!Id.safeParse(id).success) return null;
    const row = this.load(id)?.data;
    if (!row) return null;
    const canRecover = !this.files.readOnly && this.owns(row);
    const canRetry = canRecover && row.finishedAt && !row.cancelled;
    const effects: PlanOccurrence["effects"] = [];
    if (row.source === "focus-deadline") {
      effects.push({
        effectId: `focus-${id}`,
        kind: "focus-settlement",
        target: { kind: "focus-session", id: row.ruleId },
        operationId: null,
        state: row.focusSettled ? "completed" : "not-accepted",
        receiptId: row.focusSettled ? id : null,
      });
    }
    if (row.notification !== "disabled") {
      const effectId = notificationId(id);
      const state =
        row.notification === "sent" ? "completed" : row.notification === "pending" ? "not-accepted" : "unknown";
      effects.push({
        effectId,
        kind: "notification",
        target: { kind: "notification", id: effectId },
        operationId: null,
        state,
        receiptId: state === "completed" ? effectId : null,
        ...(canRecover && state === "unknown" && { recovery: "verify" as const }),
      });
    }
    if (row.task !== "disabled") {
      const taskId = reminderTaskId(id);
      const state = row.task === "created" ? "completed" : row.task === "pending" ? "not-accepted" : "failed";
      effects.push({
        effectId: taskId,
        kind: "task-create",
        target: { kind: "task", id: taskId },
        operationId: null,
        state,
        receiptId: state === "completed" ? taskId : null,
        ...(canRetry && state === "failed" && this.tasks() && { recovery: "retry" as const }),
      });
    }
    if (row.comment && row.targetTask) {
      const effectId = commentId(id);
      const state =
        row.comment === "written"
          ? "completed"
          : row.comment === "pending"
            ? "not-accepted"
            : row.comment === "writing"
              ? "unknown"
              : "failed";
      effects.push({
        effectId,
        kind: "task-comment",
        target: { kind: "task", id: row.targetTask },
        operationId: null,
        state,
        receiptId: state === "completed" ? effectId : null,
        ...(canRecover && state === "unknown" && this.readComment && { recovery: "verify" as const }),
        ...(canRetry && state === "failed" && this.writeComment && { recovery: "retry" as const }),
      });
    }
    return {
      occurrenceId: id,
      plan: { planId: row.ruleId, revision: row.ruleVersion },
      timing: row.scheduledFor ? { trigger: "scheduled", scheduledFor: row.scheduledFor } : { trigger: "manual" },
      state: effects.some(({ state }) => state === "unknown")
        ? "unknown"
        : row.cancelled
          ? "cancelled"
          : row.finishedAt
            ? effects.some(({ state }) => state === "failed")
              ? "failed"
              : "completed"
            : "accepted",
      acceptedAt: row.startedAt,
      frozenInput: {
        revision: row.ruleVersion,
        digest: digest([row.text, row.taskBody, row.notificationModule, ...effects.map(({ effectId }) => effectId)]),
      },
      execution: null,
      effects,
    };
  }

  async recoverJournalEffect(
    database: PlanDatabase,
    link: PlanOccurrenceLink,
    effectId: string,
    signal: AbortSignal,
    canRecover: (id: string) => boolean,
  ) {
    const detail = database.read((db) => readPlanOccurrence(db, link.occurrenceId));
    const effect = detail?.effects.find((item) => item.effectId === effectId);
    if (!detail || detail.occurrence.plan.planId !== link.planId || !effect) throw errors.notFound("原发生效果");
    const ref = detail.occurrence.operationRef;
    const id = taskPlanDeliveryId(ref);
    if (this.load(id)?.data.journalOccurrenceId !== link.occurrenceId) throw errors.notFound("原提醒递送");
    await this.recoverEffect({ planId: link.planId, occurrenceId: id }, effect.operationRef, signal, () => {
      if (!canRecover(link.occurrenceId)) throw errors.permissionDenied("重试原提醒效果");
    });
    const result = this.inspectReminder(ref);
    if (result.kind !== "accepted") throw errors.invalidInput("原提醒递送暂不可核实");
    return database.write((db) => {
      const current = readPlanOccurrence(db, link.occurrenceId)!;
      acknowledgeOccurrence(db, current.occurrence, result.effect, this.now().getTime());
      return readPlanOccurrence(db, link.occurrenceId)!;
    });
  }

  async recoverEffect(
    link: PlanOccurrenceLink,
    effectId: string,
    signal: AbortSignal,
    assertCurrent?: () => void,
  ): Promise<PlanOccurrence> {
    const { planId, occurrenceId } = link;
    if (!Id.safeParse(occurrenceId).success) throw errors.notFound("可恢复的原发生");
    return this.gate.serialize(async () => {
      signal.throwIfAborted();
      this.lifetime.signal.throwIfAborted();
      this.files.assertWritable();
      let row = this.load(occurrenceId);
      if (!row || row.data.ruleId !== planId || !this.owns(row.data)) throw errors.notFound("可恢复的原发生");
      const occurrence = this.readPlanOccurrence(occurrenceId)!;
      const effect = occurrence.effects.find((entry) => entry.effectId === effectId);
      if (!effect) throw errors.notFound("原发生效果");
      if (effect.state === "completed") return occurrence;
      const { data } = row;
      let updated: ReminderRecord;
      if (effect.recovery === "verify" && effect.kind === "notification") {
        if (!this.notifications.has(effectId)) return occurrence;
        updated = { ...data, notification: "sent" };
      } else if (effect.recovery === "verify" && effect.kind === "task-comment" && data.targetTask) {
        const written = this.readComment?.(data.targetTask, effectId, data.text);
        if (written === undefined) return occurrence;
        const canContinue = !written && this.current(data);
        updated = {
          ...data,
          comment: written ? "written" : "pending",
          finishedAt: canContinue ? null : (data.finishedAt ?? this.now().toISOString()),
          ...(!written && !canContinue && { cancelled: true }),
        };
      } else if (effect.recovery === "retry") {
        assertCurrent?.();
        if (effect.kind === "task-create") updated = { ...data, task: await this.createTask(data, assertCurrent) };
        else if (effect.kind === "task-comment" && data.targetTask) {
          row = await this.save({ ...data, comment: "writing" }, row.version);
          signal.throwIfAborted();
          this.lifetime.signal.throwIfAborted();
          updated = { ...row.data, comment: await this.commentTask(row.data, data.targetTask) };
        } else throw errors.invalidInput("原效果不可重试");
      } else throw errors.invalidInput("原效果当前不可重试");
      await this.save(updated, row.version);
      return this.readPlanOccurrence(occurrenceId)!;
    });
  }

  private owns(row: ReminderRecord): boolean {
    return this.owner !== null && row.owner === this.owner && row.vaultId === this.vaultId;
  }

  private load(id: string): Stored | null {
    const stored = this.files.read(`${directory}/${id}.json`);
    if (!stored) return null;
    try {
      const data = RecordSchema.parse(JSON.parse(stored.bytes.toString("utf8")));
      if (data.id !== id || taskPlanDeliveryId(data.journalOperationRef) !== id)
        throw new Error("Reminder identity mismatch");
      return { data, version: stored.version };
    } catch {
      throw new HuhuError("WRITE_PARTIAL", "自动化提醒记录损坏", { details: { id } });
    }
  }

  private async save(data: ReminderRecord, expectedVersion: string | null, beforeCommit?: () => void): Promise<Stored> {
    this.lifetime.signal.throwIfAborted();
    const { version } = await this.files.write(
      `${directory}/${data.id}.json`,
      Buffer.from(JSON.stringify(data) + "\n"),
      { expectedVersion, ...(beforeCommit && { beforeCommit }) },
    );
    return { data, version };
  }

  private run(id: string, trigger?: ReminderTrigger): Promise<ReminderRecord | null> {
    const existing = this.active.get(id);
    if (existing) return existing;
    const pending = this.advance(id, trigger).finally(() => this.active.delete(id));
    this.active.set(id, pending);
    return pending;
  }

  private current(data: ReminderRecord): boolean {
    return Boolean(
      this.taskPlanCurrent?.(data.journalOccurrenceId) &&
      (data.source !== "task-reminder" || (data.targetTask && this.taskAvailable(data.targetTask))),
    );
  }

  private async createTask(
    data: ReminderRecord,
    beforeCommit = () => {
      if (!this.current(data)) throw errors.permissionDenied("原计划已变化");
    },
  ): Promise<"created" | "unavailable"> {
    const tasks = this.tasks();
    if (!tasks) throw errors.pluginDisabled("tasks");
    try {
      await tasks.createFromRule(
        {
          taskId: reminderTaskId(data.id),
          ruleId: data.ruleId,
          occurrenceId: data.journalOccurrenceId,
          title: data.text.slice(0, 200),
          body: data.taskBody,
          execution: null,
        },
        beforeCommit,
      );
      return "created";
    } catch (error) {
      if (!isHuhuError(error) || !["NOT_FOUND", "VERSION_CONFLICT"].includes(error.code)) throw error;
      return "unavailable";
    }
  }

  private async commentTask(data: ReminderRecord, taskId: string): Promise<"written" | "unavailable"> {
    if (!this.writeComment) throw errors.pluginDisabled("tasks");
    try {
      await this.writeComment(taskId, commentId(data.id), data.text);
      return "written";
    } catch (error) {
      if (!isHuhuError(error) || !["NOT_FOUND", "READ_ONLY_VAULT"].includes(error.code)) throw error;
      return "unavailable";
    }
  }

  private async advanceEffects(row: Stored): Promise<ReminderRecord> {
    const { id } = row.data;
    const stableNotification = notificationId(id);
    if (row.data.notification === "pending" && this.current(row.data)) {
      const source = row.data;
      if (
        source.source === "focus-deadline" &&
        source.scheduledFor &&
        !this.focus?.settle(
          { planId: source.ruleId, revision: source.ruleVersion, scheduledFor: source.scheduledFor },
          source.journalOccurrenceId,
        )
      )
        return source;
      row = await this.save(
        { ...row.data, notification: "sending", ...(source.source === "focus-deadline" && { focusSettled: true }) },
        row.version,
      );
      this.lifetime.signal.throwIfAborted();
      if (this.current(row.data)) {
        try {
          // oxlint-disable-next-line huhu-scheduling/no-direct-notification-fallback -- 计划递送端口在持久化副作用检查点后发送。
          this.notifications.send({
            id: stableNotification,
            title: row.data.text,
            module: row.data.notificationModule,
            occurrence: { planId: row.data.ruleId, occurrenceId: row.data.journalOccurrenceId },
            ...(row.data.source === "task-reminder" && { body: `提醒时间 ${row.data.scheduledFor}` }),
          });
        } catch {
          // Check the same identity even if its acknowledgement was lost.
        }
      } else {
        row = await this.save({ ...row.data, notification: "pending", cancelled: true }, row.version);
      }
    }
    if (row.data.notification === "sending") {
      row = await this.save(
        { ...row.data, notification: this.notifications.has(stableNotification) ? "sent" : "unknown" },
        row.version,
      );
    }
    if (row.data.task === "pending" && this.current(row.data)) {
      if (!this.tasks()) return row.data;
      this.lifetime.signal.throwIfAborted();
      row = await this.save({ ...row.data, task: await this.createTask(row.data) }, row.version);
    }
    if (row.data.comment === "pending" && row.data.targetTask && this.current(row.data)) {
      if (!this.writeComment) return row.data;
      const taskId = row.data.targetTask;
      row = await this.save({ ...row.data, comment: "writing" }, row.version);
      this.lifetime.signal.throwIfAborted();
      if (this.current(row.data)) {
        row = await this.save({ ...row.data, comment: await this.commentTask(row.data, taskId) }, row.version);
      } else {
        row = await this.save({ ...row.data, comment: "pending", cancelled: true }, row.version);
      }
    } else if (row.data.comment === "writing" && row.data.targetTask && this.writeComment) {
      // A write whose checkpoint was lost: confirm the original comment, or rewrite it under the same ID.
      const taskId = row.data.targetTask;
      const written = this.readComment ? this.readComment(taskId, commentId(id), row.data.text) : false;
      if (written) row = await this.save({ ...row.data, comment: "written" }, row.version);
      else if (written === false && this.current(row.data)) {
        this.lifetime.signal.throwIfAborted();
        row = await this.save({ ...row.data, comment: await this.commentTask(row.data, taskId) }, row.version);
      }
    } else if (
      row.data.comment === "pending" &&
      row.data.targetTask &&
      this.readComment?.(row.data.targetTask, commentId(id), row.data.text)
    ) {
      // Older interrupted attempts recorded only "pending", even after a successful comment write.
      row = await this.save({ ...row.data, comment: "written" }, row.version);
    }
    const cancelled =
      row.data.cancelled ||
      ((row.data.notification === "pending" || row.data.task === "pending" || row.data.comment === "pending") &&
        !this.current(row.data));
    const completed = (
      await this.save(
        { ...row.data, ...(cancelled && { cancelled }), finishedAt: this.now().toISOString() },
        row.version,
      )
    ).data;
    return completed;
  }

  private async advance(id: string, trigger?: ReminderTrigger): Promise<ReminderRecord | null> {
    this.lifetime.signal.throwIfAborted();
    let row = this.load(id);
    if (!row && trigger) {
      row = await this.gate.serialize(async () => {
        this.lifetime.signal.throwIfAborted();
        trigger.assertCurrent?.();
        const { revision, title, taskId, source, effect } = trigger.plan;
        const { journalOccurrenceId, journalOperationRef } = trigger.plan;
        const current =
          this.taskPlanCurrent?.(journalOccurrenceId) &&
          (source !== "task-reminder" || (taskId && this.taskAvailable(taskId)));
        if (!this.owner || !current) return null;
        return this.save(
          {
            format: 1,
            id,
            vaultId: this.vaultId,
            owner: this.owner,
            ruleId: trigger.ruleId,
            ruleVersion: revision,
            scheduledFor: trigger.at,
            startedAt: this.now().toISOString(),
            finishedAt: null,
            text: title,
            taskBody: taskId ? `${title}\n\n相关任务：[[${this.taskPath(taskId) ?? taskId}]]` : title,
            notificationModule:
              source === "task-reminder" ? "tasks" : source === "focus-deadline" ? "home" : "automations",
            notification: effect === "notification" || effect === "both" ? "pending" : "disabled",
            task: effect === "task" || effect === "both" ? "pending" : "disabled",
            ...(effect === "comment" && { comment: "pending" }),
            source,
            journalOccurrenceId,
            journalOperationRef,
            ...(trigger.plan.observation && { observation: trigger.plan.observation }),
            ...(taskId && { targetTask: taskId }),
          },
          null,
          trigger.assertCurrent,
        );
      });
      if (!row) return null;
    }
    if (!row || row.data.finishedAt || !this.owns(row.data)) return row?.data ?? null;
    this.files.assertWritable();
    return this.gate.serialize(() => this.advanceEffects(row!));
  }
}
