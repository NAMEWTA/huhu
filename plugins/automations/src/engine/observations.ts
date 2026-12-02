import { randomUUID } from "node:crypto";
import { errors, HcObservationTarget, PlanRefSchema, type PlanSummary, type PlanWrite, type TaskActivity } from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { planReminderOccurrenceId, type ReminderDeliveries } from "./reminder-deliveries.js";
import type { AutomationsService } from "./service.js";

const file = "automations/observation-plans.json";
const Target = z.union([z.strictObject({ kind: z.enum(["task", "homecli-session"]), id: z.string().min(1).max(256) }), HcObservationTarget]);
const Status = z.enum(["open", "not_started", "running", "waiting_input", "completed", "succeeded", "failed", "unknown"]);
const Cadence = z.int().positive().max(86_400);
const Condition = z.discriminatedUnion("kind", [z.strictObject({ kind: z.literal("change") }), z.strictObject({ kind: z.literal("threshold"), status: Status.exclude(["unknown"]), seconds: Cadence })]);
const Settings = z.strictObject({
  title: z.string().trim().min(1).max(200),
  target: Target,
  everySeconds: Cadence,
  condition: Condition,
  repeat: z.boolean().default(false),
  stopAtTerminal: z.boolean().default(true),
  effect: z.enum(["notification", "task", "both", "comment"]).default("notification"),
});
export const ObservationInput = Settings.extend({ intentId: z.uuidv4(), startPaused: z.boolean().optional() });
export const ObservationUpdateInput = ObservationInput.omit({ startPaused: true }).extend({
  planId: PlanRefSchema.shape.planId,
  expectedRevision: PlanRefSchema.shape.revision,
});
export const ObservationEditView = Settings.extend(PlanRefSchema.shape);
export type ObservationConfiguration = z.output<typeof ObservationEditView>;
const Store = z.array(
  Settings.extend({
    // Keep the recorded target when its provider or target kind has been removed.
    target: z.looseObject({ kind: z.string().min(1), id: z.string().min(1) }),
    planId: z.string(),
    revision: z.string(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    nextAt: z.iso.datetime(),
    intent: z.enum(["enabled", "paused", "deleted"]),
    stopped: z.boolean(),
    machineId: z.string().nullable(),
    status: Status.nullable(),
    since: z.iso.datetime().nullable(),
    alerted: z.boolean(),
    lastOccurrenceId: z.string().nullable(),
    lastEditIntent: z.uuidv4().optional(),
  }),
);
type Observation = z.infer<typeof Store>[number];
export type ObservationStatus = z.infer<typeof Status>;
type ObservationTarget = z.infer<typeof Target>;
type ObservationFact = ObservationStatus | TaskActivity;
type ReadStatus = (target: ObservationTarget, signal: AbortSignal) => Promise<ObservationFact>;

function observationStatus(condition: ObservationConfiguration["condition"], fact: ObservationFact): ObservationStatus {
  if (typeof fact === "string") return fact;
  if (condition.kind === "change" || condition.status === "open" || condition.status === "completed") return fact.status;
  const state = fact.execution.state;
  if (state === "none") return "unknown";
  if (state === "completed") return "succeeded";
  return state === "waiting-input" ? "waiting_input" : state;
}

function validateSettings(input: z.output<typeof Settings>): void {
  if (input.effect === "comment" && input.target.kind !== "task") throw errors.invalidInput("只有任务观察能向原任务追加评论");
  if (input.condition.kind !== "threshold") return;
  const { status } = input.condition;
  if (input.target.kind === "task" ? status === "not_started" : status === "open" || status === "succeeded") throw errors.invalidInput("观察状态与目标类型不匹配");
}

export class ObservationPlans {
  private sweeping: Promise<void> | undefined;
  private stopped = false;
  private readonly lifetime = new AbortController();

  constructor(
    private readonly files: VaultFiles,
    private readonly owner: { vaultId: string; machineId: string },
    private readonly rules: Pick<AutomationsService, "withRuleConfiguration">,
    private readonly deliveries: () => ReminderDeliveries | undefined,
    private readonly observe: ReadStatus,
    private readonly now: () => Date,
    private readonly changed: (id: string) => void,
    private readonly sourceAvailable: (target: ObservationTarget) => boolean = () => true,
    private readonly allowsSchedule: (slot: string) => boolean = () => true,
  ) {}

  private load() {
    const fileEntry = this.files.read(file);
    return { plans: fileEntry ? Store.parse(JSON.parse(fileEntry.bytes.toString("utf8"))) : [], version: fileEntry?.version ?? null };
  }

  private async save(plans: Observation[], version: string | null, signal?: AbortSignal): Promise<void> {
    await this.files.write(file, Buffer.from(JSON.stringify(plans) + "\n"), { expectedVersion: version, ...(signal && { beforeCommit: () => signal.throwIfAborted() }) });
  }

  private instant(after = 0): string {
    return new Date(this.now().getTime() + after * 1_000).toISOString();
  }

  private eligible(plan: Observation): boolean {
    const target = Target.safeParse(plan.target);
    return target.success && !this.stopped && !plan.stopped && plan.intent === "enabled" && (!plan.machineId || plan.machineId === this.owner.machineId) && this.sourceAvailable(target.data);
  }

  current(planId: string, revision: string, scheduledFor: string): boolean {
    const plan = this.load().plans.find((entry) => entry.planId === planId);
    return Boolean(plan && this.eligible(plan) && plan.revision === revision && plan.nextAt === scheduledFor);
  }

  private summary(plan: Observation): PlanSummary {
    const { planId, revision, machineId, target, title, createdAt, updatedAt, intent } = plan;
    const foreign = !!machineId && machineId !== this.owner.machineId;
    const supported = Target.safeParse(target);
    const availability: PlanSummary["availability"] = this.files.readOnly
      ? { state: "blocked", reason: "read-only" }
      : foreign
        ? { state: "blocked", reason: "foreign-owner" }
        : !supported.success
          ? { state: "blocked", reason: "target-unavailable", detail: "原观察目标已失效，请重新创建观察计划。" }
          : !this.deliveries() || !this.sourceAvailable(supported.data)
            ? { state: "blocked", reason: "plugin-disabled" }
            : { state: "ready" };
    const actions: PlanSummary["actions"] = this.files.readOnly || foreign || intent === "deleted" ? [] : supported.success ? ["delete", "reschedule"] : ["delete"];
    if (actions.length && intent === "enabled" && !plan.stopped) actions.push("pause");
    else if (actions.length && availability.state === "ready") actions.push("resume");
    const object = { kind: supported.success ? target.kind : "unavailable", id: target.id };
    const recent = plan.lastOccurrenceId ? this.deliveries()?.readPlanOccurrence(plan.lastOccurrenceId) : null;
    return {
      planId,
      revision,
      title,
      createdAt,
      updatedAt,
      intent: plan.stopped && intent === "enabled" ? "paused" : intent,
      availability,
      actions,
      owner: machineId ? { scope: "device", vaultId: this.owner.vaultId, machineId } : { scope: "vault", vaultId: this.owner.vaultId },
      source: { plugin: target.kind === "task" ? "tasks" : "homecli", object },
      action: { capability: "automations.plans.createObservation", object, summary: effectLabel[plan.effect] },
      trigger: {
        kind: "observe",
        query: !supported.success ? "unavailable" : target.kind === "task" ? "task.status" : target.kind === "homecli-session" ? "homecli.sessions.state" : "homecli.sessions.hcState",
        object,
        everySeconds: plan.everySeconds,
      },
      nextAt: availability.state === "ready" && this.eligible(plan) ? plan.nextAt : null,
      lastOccurrence: recent ? { occurrenceId: recent.occurrenceId, at: recent.acceptedAt ?? plan.updatedAt, state: recent.state } : null,
    };
  }

  list(): PlanSummary[] {
    return this.load()
      .plans.filter((plan) => plan.intent !== "deleted")
      .map((plan) => this.summary(plan));
  }

  read(planId: string): PlanSummary | null {
    const plan = this.load().plans.find((entry) => entry.planId === planId);
    return plan ? this.summary(plan) : null;
  }

  configuration(planId: string): ObservationConfiguration | null {
    const plan = this.load().plans.find((entry) => entry.planId === planId && entry.intent !== "deleted");
    if (!plan) return null;
    const { title, target, everySeconds, condition, repeat, stopAtTerminal, effect, revision } = plan;
    const supported = Target.safeParse(target);
    if (!supported.success) return null;
    return { planId, revision, title, target: supported.data, everySeconds, condition, repeat, stopAtTerminal, effect };
  }

  async create({ intentId, startPaused, ...input }: z.output<typeof ObservationInput>, signal: AbortSignal): Promise<PlanSummary> {
    return this.rules.withRuleConfiguration(async () => {
      const { plans, version } = this.load();
      const planId = `observation-${intentId}`;
      const existing = plans.find((plan) => plan.planId === planId);
      if (existing) return this.summary(existing);
      if (!this.deliveries()) throw errors.invalidInput("当前无法递送观察结果");
      validateSettings(input);
      const stamp = this.instant();
      const plan: Observation = {
        ...input,
        planId,
        revision: randomUUID(),
        createdAt: stamp,
        updatedAt: stamp,
        nextAt: stamp,
        intent: startPaused ? "paused" : "enabled",
        stopped: false,
        machineId: input.target.kind === "task" ? null : this.owner.machineId,
        status: null,
        since: null,
        alerted: false,
        lastOccurrenceId: null,
      };
      await this.save([...plans, plan], version, signal);
      this.changed(planId);
      return this.summary(plan);
    });
  }

  async update({ planId, expectedRevision, intentId, ...input }: z.output<typeof ObservationUpdateInput>, signal: AbortSignal): Promise<PlanSummary> {
    return this.rules.withRuleConfiguration(async () => {
      const { plans, version } = this.load();
      const plan = plans.find((entry) => entry.planId === planId && entry.intent !== "deleted");
      if (!plan) throw errors.notFound("观察计划");
      if (plan.machineId && plan.machineId !== this.owner.machineId) throw errors.permissionDenied("只能在来源设备修改会话观察");
      if (plan.lastEditIntent === intentId) return this.summary(plan);
      if (plan.revision !== expectedRevision) throw errors.versionConflict(plan.revision);
      validateSettings(input);
      const stamp = this.instant();
      const next: Observation = {
        ...plan,
        ...input,
        revision: randomUUID(),
        updatedAt: stamp,
        nextAt: stamp,
        machineId: input.target.kind === "task" ? null : this.owner.machineId,
        lastEditIntent: intentId,
        status: null,
        since: null,
        alerted: false,
      };
      await this.save(
        plans.map((entry) => (entry === plan ? next : entry)),
        version,
        signal,
      );
      this.changed(planId);
      return this.summary(next);
    });
  }

  async change(write: PlanWrite, signal: AbortSignal): Promise<PlanSummary> {
    return this.rules.withRuleConfiguration(async () => {
      const { plans, version } = this.load();
      const plan = plans.find((entry) => entry.planId === write.planId && entry.intent !== "deleted");
      if (!plan) throw errors.notFound("观察计划");
      if (plan.machineId && plan.machineId !== this.owner.machineId) throw errors.permissionDenied("只能在来源设备修改会话观察");
      if (plan.revision !== write.expectedRevision) throw errors.versionConflict(plan.revision);
      const next = { ...plan, revision: randomUUID(), updatedAt: this.instant() };
      if (write.change === "delete") next.intent = "deleted";
      else if (write.change === "set-intent") {
        next.intent = write.intent;
        if (write.intent === "enabled") {
          const target = Target.safeParse(plan.target);
          if (!target.success || !this.deliveries() || !this.sourceAvailable(target.data)) throw errors.invalidInput("原观察来源暂不可用");
          next.stopped = false;
          next.nextAt = this.instant();
          next.since = null;
          next.alerted = false;
        }
      } else if (write.change === "reschedule" && write.trigger.kind === "observe") {
        if (!Target.safeParse(plan.target).success) throw errors.invalidInput("请重新创建观察计划");
        const seconds = Cadence.safeParse(write.trigger.everySeconds);
        if (!seconds.success || write.trigger.object.id !== plan.target.id || write.trigger.object.kind !== plan.target.kind) throw errors.invalidInput("观察间隔或来源无效");
        next.everySeconds = seconds.data;
        next.nextAt = this.instant(seconds.data);
      } else throw errors.invalidInput("观察计划需要间隔与原观察对象");
      await this.save(
        plans.map((entry) => (entry === plan ? next : entry)),
        version,
        signal,
      );
      this.changed(plan.planId);
      return this.summary(next);
    });
  }

  tick(): Promise<void> {
    if (this.stopped || this.files.readOnly) return Promise.resolve();
    this.sweeping ??= this.sweep()
      .catch(() => undefined)
      .finally(() => {
        this.sweeping = undefined;
      });
    return this.sweeping;
  }

  async close(): Promise<void> {
    this.stopped = true;
    this.lifetime.abort();
    await this.sweeping;
  }

  private async sweep(): Promise<void> {
    const deliveries = this.deliveries();
    if (!deliveries) return;
    const stamp = this.instant();
    const facts = new Map<string, Promise<ObservationFact>>();
    for (const plan of this.load().plans) {
      if (!this.eligible(plan) || plan.nextAt > stamp) continue;
      const target = Target.parse(plan.target);
      try {
        if (!this.allowsSchedule(plan.nextAt)) {
          await this.rules.withRuleConfiguration(async () => {
            if (!this.current(plan.planId, plan.revision, plan.nextAt)) return;
            const { plans, version } = this.load();
            await this.save(
              plans.map((entry) =>
                entry.planId === plan.planId
                  ? {
                      ...entry,
                      status: null,
                      since: null,
                      alerted: false,
                      nextAt: this.instant(plan.everySeconds),
                    }
                  : entry,
              ),
              version,
            );
            this.changed(plan.planId);
          });
          continue;
        }
        const key = JSON.stringify(target);
        const fact = facts.get(key) ?? this.observe(target, this.lifetime.signal);
        facts.set(key, fact);
        await this.check(plan, deliveries, observationStatus(plan.condition, await fact));
      } catch {
        // A problem with one target leaves that observation available for the next tick.
      }
    }
  }

  private async check(plan: Observation, deliveries: ReminderDeliveries, status: ObservationStatus): Promise<void> {
    const slot = { planId: plan.planId, revision: plan.revision, scheduledFor: plan.nextAt };
    const id = planReminderOccurrenceId(slot);
    let occurrence = deliveries.readPlanOccurrence(id);
    const now = this.instant();
    const changed = plan.status !== status;
    const since = changed || !plan.since ? now : plan.since;
    const notify =
      status !== "unknown" &&
      (plan.condition.kind === "change"
        ? (changed && plan.status !== null && plan.status !== "unknown") || (plan.repeat && plan.alerted)
        : status === plan.condition.status && Date.parse(now) - Date.parse(since) >= plan.condition.seconds * 1_000 && (plan.repeat || changed || !plan.alerted));
    if (occurrence || notify) {
      await deliveries.activatePlanReminder({
        ...slot,
        source: "observation",
        title: `${plan.title}：${statusLabel[status]}`,
        ...(plan.target.kind === "task" && { taskId: plan.target.id }),
        effect: plan.effect,
      });
      occurrence = deliveries.readPlanOccurrence(id);
      if (!occurrence || occurrence.state === "accepted") return;
    }
    await this.rules.withRuleConfiguration(async () => {
      if (!this.allowsSchedule(slot.scheduledFor) || !this.current(slot.planId, slot.revision, slot.scheduledFor)) return;
      const { plans, version } = this.load();
      const stopped = plan.stopAtTerminal && (status === "completed" || status === "succeeded" || status === "failed");
      const next: Observation = {
        ...plan,
        status: status === "unknown" ? plan.status : status,
        since: status === "unknown" ? null : since,
        stopped,
        alerted: status === "unknown" ? plan.alerted : notify || (!changed && plan.alerted),
        nextAt: this.instant(plan.everySeconds),
        lastOccurrenceId: occurrence?.occurrenceId ?? plan.lastOccurrenceId,
      };
      await this.save(
        plans.map((entry) => (entry.planId === plan.planId ? next : entry)),
        version,
      );
      this.changed(plan.planId);
    });
  }
}

const statusLabel: Record<ObservationStatus, string> = {
  open: "未完成",
  not_started: "未开始",
  running: "运行中",
  waiting_input: "等待输入",
  completed: "已完成",
  succeeded: "Agent 已返回",
  failed: "失败",
  unknown: "待核实",
};
const effectLabel: Record<Observation["effect"], string> = {
  notification: "观察状态并提醒",
  task: "观察状态并创建任务",
  both: "观察状态、提醒并创建任务",
  comment: "观察状态并追加任务评论",
};
