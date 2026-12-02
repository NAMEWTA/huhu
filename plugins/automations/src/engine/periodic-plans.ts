import { createHash, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import {
  errors,
  PeriodicEnabledWindowSchema,
  PeriodicPlanSpecSchema,
  PlanOccurrenceSchema,
  PlanRefSchema,
  type PeriodicPlanChange,
  type PeriodicPlanControl,
  type PeriodicPlanSource,
  type PlanOccurrence,
  type PlanRef,
  type PlanSummary,
  type PlanWrite,
} from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { PeriodicOccurrences } from "./periodic-occurrences.js";
import type { AutomationsService } from "./service.js";
import type { ScheduleGate } from "./schedule-gate.js";

const file = "automations/periodic-plans.json";
const journal = "automations/periodic-occurrences";
const StoredPlan = PeriodicPlanSpecSchema.extend({
  revision: PlanRefSchema.shape.revision,
  owner: z.string(),
  machineId: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  lastOccurrence: z.string().nullable(),
  enabledWindows: z.array(PeriodicEnabledWindowSchema).optional(),
});
const Store = z.strictObject({ plans: z.array(StoredPlan), imported: z.array(z.string()) });
type StoredPlan = z.infer<typeof StoredPlan>;
type Store = z.infer<typeof Store>;
type Job = {
  revision: string;
  source: PeriodicPlanSource;
  controller: AbortController;
  signal: AbortSignal;
  next: number;
  running?: Promise<void>;
  occurrenceId?: string;
  wakeAt?: number;
  manual?: true;
  admission?: { digest: string; receipt: Promise<PlanOccurrence> };
};
type ManualRequest = { input: Parameters<PeriodicPlanControl["runManual"]>[2]; signal: AbortSignal; digest: string; admitted(row: PlanOccurrence): void };
type Clock = { now(): number };
const occurrenceId = (planId: string, revision: string, scheduledFor: string) =>
  `periodic-${createHash("sha256")
    .update(JSON.stringify([planId, revision, scheduledFor]))
    .digest("hex")}`;

/** One configuration and admission boundary for all source-provided periodic actions. */
export class PeriodicPlans implements PeriodicPlanControl {
  private readonly jobs = new Map<string, Job>();
  private readonly wakeups = new Map<string, { revision: string; at: number }>();
  private closed = false;
  private sweeping: Promise<void> | undefined;
  private readonly occurrences: PeriodicOccurrences;

  constructor(
    private readonly files: VaultFiles,
    private readonly owner: { vaultId: string; machineId: string; instance: string | null },
    private readonly rules: Pick<AutomationsService, "withRuleConfiguration">,
    private readonly sourceIds: readonly string[],
    private readonly findSource: (plugin: string) => PeriodicPlanSource | undefined,
    private readonly clock: Clock,
    private readonly changed: (planId: string, plugin: string, kind: "periodic-plan" | "periodic-occurrence") => void,
    private readonly gate?: ScheduleGate,
  ) {
    this.occurrences = new PeriodicOccurrences(files);
  }

  private load() {
    const row = this.files.read(file);
    const store = row ? Store.parse(JSON.parse(row.bytes.toString("utf8"))) : { plans: [], imported: [] };
    return { store, revision: row?.version ?? null };
  }

  private save(store: Store, revision: string | null, signal?: AbortSignal, validate?: () => void) {
    signal?.throwIfAborted();
    return this.files.write(file, Buffer.from(JSON.stringify(store) + "\n"), {
      expectedVersion: revision,
      beforeCommit: () => {
        signal?.throwIfAborted();
        validate?.();
      },
    });
  }

  private availability(plan: StoredPlan): PlanSummary["availability"] {
    if (this.files.readOnly) return { state: "blocked", reason: "read-only" };
    if (plan.owner !== this.owner.instance) return { state: "blocked", reason: "foreign-owner" };
    const source = this.findSource(plan.source.plugin);
    if (!source || source.signal.aborted) return { state: "blocked", reason: "plugin-disabled" };
    return source.availability?.(plan) ?? { state: "ready" };
  }

  private summary(plan: StoredPlan): PlanSummary {
    const { planId, revision, source, title, action, everySeconds, intent, createdAt, updatedAt, machineId } = plan;
    const availability = this.availability(plan);
    const port = this.findSource(source.plugin);
    const calendar = plan.calendar ?? (availability.state === "ready" ? port?.calendar?.(plan) : undefined);
    const actions: PlanSummary["actions"] =
      this.files.readOnly || plan.owner !== this.owner.instance || intent === "deleted"
        ? []
        : [...(!plan.catchUp || (calendar && availability.state === "ready" && port?.rescheduleCalendar) ? ["reschedule" as const] : []), "delete", intent === "enabled" ? "pause" : "resume", ...(plan.manual ? ["run-now" as const] : [])];
    const unit = everySeconds % 60 === 0 ? "minutes" : "seconds";
    const latest = this.occurrences.latest(planId) ?? plan.lastOccurrence;
    const occurrence = latest ? this.readOccurrence(latest) : null;
    const job = this.jobs.get(planId);
    const now = this.clock.now();
    const first = Date.parse(updatedAt) + everySeconds * 1_000;
    const wake = this.wakeups.get(planId);
    const next = Math.min(job?.revision === revision && !job.manual ? this.dueAt(job) : first >= now ? first : now + everySeconds * 1_000, wake?.revision === revision ? wake.at : Infinity);
    return {
      planId,
      revision,
      title,
      source,
      owner: { scope: "device", vaultId: this.owner.vaultId, machineId },
      trigger: calendar ?? { kind: "interval", every: unit === "minutes" ? everySeconds / 60 : everySeconds, unit },
      ...(plan.businessSchedule && { businessSchedule: plan.businessSchedule }),
      ...(plan.bounds && { intervalBounds: plan.bounds }),
      action,
      intent,
      availability,
      actions,
      createdAt,
      updatedAt,
      nextAt: intent === "enabled" && availability.state === "ready" && !this.gate?.view().paused ? (plan.catchUp ? (this.findSource(source.plugin)?.nextDue?.(plan, this.windows(plan)) ?? null) : new Date(next).toISOString()) : null,
      lastOccurrence: occurrence ? { occurrenceId: occurrence.occurrenceId, state: occurrence.state, at: occurrence.acceptedAt ?? updatedAt } : null,
    };
  }

  private windows(plan: StoredPlan) {
    const windows = plan.enabledWindows ?? [];
    return this.gate?.calendarWindows(windows) ?? windows;
  }

  scheduleChanged(): void {
    this.wakeups.clear();
    for (const [id, job] of this.jobs) {
      if (job.running) {
        void job.running.finally(() => {
          if (this.jobs.get(id) === job) this.jobs.delete(id);
        });
      } else this.jobs.delete(id);
    }
  }

  private zoneRevision = 0;

  timeZoneChanged(): void {
    this.zoneRevision++;
    for (const plan of this.load().store.plans) {
      if (!plan.catchUp) continue;
      const job = this.jobs.get(plan.planId);
      if (!job || job.manual) continue;
      job.next = NaN;
      delete job.wakeAt;
      this.wakeups.delete(plan.planId);
    }
    void this.tick().catch(() => undefined);
  }

  private dueAt(job: Job): number {
    return Math.min(job.next, job.wakeAt ?? Infinity);
  }

  list(): PlanSummary[] {
    return this.load()
      .store.plans.filter(({ intent }) => intent !== "deleted")
      .map((plan) => this.summary(plan));
  }

  read(planId: string): PlanSummary | null {
    const plan = this.load().store.plans.find((entry) => entry.planId === planId);
    return plan ? this.summary(plan) : null;
  }

  inspect(planId: string) {
    const row = this.load().store.plans.find((entry) => entry.planId === planId);
    if (!row) return null;
    const { owner: _owner, machineId: _machine, createdAt: _created, updatedAt: _updated, lastOccurrence: _last, enabledWindows: _windows, ...plan } = row;
    return plan;
  }

  enabledWindows(planId: string) {
    const plan = this.load().store.plans.find((row) => row.planId === planId);
    return plan ? this.windows(plan) : [];
  }

  importSource(plugin: string): Promise<void> {
    return this.importSources([plugin], true);
  }

  importReady(): Promise<void> {
    return this.importSources();
  }

  wake(plan: { planId: string; revision: string }, delayMs: number): void {
    if (this.closed || this.files.readOnly || this.gate?.view().paused || !Number.isFinite(delayMs)) return;
    const current = this.load().store.plans.find(({ planId }) => planId === plan.planId);
    if (!current || current.intent !== "enabled" || current.owner !== this.owner.instance || current.revision !== plan.revision) return;
    const at = this.clock.now() + Math.max(0, Math.min(86_400_000, delayMs));
    const previous = this.wakeups.get(plan.planId);
    this.wakeups.set(plan.planId, { revision: plan.revision, at: previous?.revision === plan.revision ? Math.min(previous.at, at) : at });
  }

  readOccurrence(id: string): PlanOccurrence | null {
    if (!/^periodic-[a-f0-9]{64}$/.test(id)) return null;
    const occurrence = this.occurrences.read(id) ?? this.readLegacyOccurrence(id);
    return occurrence ? this.publicOccurrence(this.historyState(occurrence)) : null;
  }

  sourceOccurrences(plugin: string): PlanOccurrence[] {
    const plans = new Set(
      this.load()
        .store.plans.filter((row) => row.source.plugin === plugin)
        .map((row) => row.planId),
    );
    return [...this.occurrences.list()].filter((row) => plans.has(row.plan.planId)).map((row) => this.historyState(row));
  }

  private publicOccurrence(row: PlanOccurrence): PlanOccurrence {
    if (!row.frozenInput) return row;
    const { input: _input, ...frozenInput } = row.frozenInput;
    return { ...row, frozenInput };
  }

  cancelOccurrence(id: string, plugin: string): boolean {
    const row = this.occurrences.read(id);
    if (!row || this.inspect(row.plan.planId)?.source.plugin !== plugin) return false;
    const job = this.jobs.get(row.plan.planId);
    if (job?.occurrenceId === id) this.cancel(row.plan.planId);
    return true;
  }

  async runManual(ref: PlanRef, intentKey: string, input: Parameters<PeriodicPlanControl["runManual"]>[2], signal: AbortSignal): Promise<PlanOccurrence> {
    signal.throwIfAborted();
    this.files.assertWritable();
    if (this.closed) throw errors.pluginDisabled("automations");
    const plan = this.load().store.plans.find((row) => row.planId === ref.planId);
    if (!plan?.manual || plan.intent === "deleted") throw errors.notFound("手动周期计划");
    if (plan.owner !== this.owner.instance) throw errors.permissionDenied("手动周期计划属于其他设备");
    const id = occurrenceId(plan.planId, "manual", intentKey);
    const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const prior = this.readOccurrence(id);
    if (prior) {
      if (prior.frozenInput?.digest !== digest) throw errors.idempotencyMismatch();
      return prior;
    }
    if (plan.revision !== ref.revision) throw errors.versionConflict(plan.revision);
    const source = this.findSource(plan.source.plugin);
    const availability = this.availability(plan);
    if (!source || availability.state !== "ready") throw errors.invalidInput("该计划当前无法执行", availability);
    const running = this.jobs.get(plan.planId);
    if (running?.occurrenceId === id && running.admission) {
      if (running.admission.digest !== digest) throw errors.idempotencyMismatch();
      return running.admission.receipt;
    }
    if (running?.running) throw errors.invalidInput("该计划已有正在运行的发生");
    this.cancel(plan.planId);
    const controller = new AbortController();
    const job: Job = { revision: plan.revision, source, controller, signal: AbortSignal.any([controller.signal, source.signal]), next: Infinity, manual: true, occurrenceId: id };
    let accept!: (row: PlanOccurrence) => void;
    let reject!: (reason: unknown) => void;
    const admitted = new Promise<PlanOccurrence>((resolve, fail) => {
      accept = resolve;
      reject = fail;
    });
    job.admission = { digest, receipt: admitted };
    this.jobs.set(plan.planId, job);
    const scheduledFor = new Date(this.clock.now()).toISOString();
    job.running = this.run(plan, job, scheduledFor, id, { input, digest, signal, admitted: accept })
      .then(() => reject(errors.invalidInput("手动发生未能受理")), reject)
      .finally(() => {
        if (this.jobs.get(plan.planId) === job) this.jobs.delete(plan.planId);
      });
    return admitted;
  }

  private historyState(occurrence: PlanOccurrence): PlanOccurrence {
    const id = occurrence.occurrenceId;
    if (occurrence.state !== "running" || this.jobs.get(occurrence.plan.planId)?.occurrenceId === id) return occurrence;
    return { ...occurrence, state: "unknown", effects: occurrence.effects.map((effect) => ({ ...effect, state: "unknown" })) };
  }

  listHistory() {
    const plans = new Map(this.load().store.plans.map((plan) => [plan.planId, plan]));
    const rows = new Map([...this.occurrences.list()].map((row) => [row.occurrenceId, row]));
    if (this.files.exists(journal)) {
      for (const name of readdirSync(this.files.abs(journal))) {
        if (!/^periodic-[a-f0-9]{64}\.json$/u.test(name)) continue;
        const id = name.slice(0, -5);
        if (rows.has(id)) continue;
        const old = this.readLegacyOccurrence(id);
        if (old) rows.set(id, old);
      }
    }
    return [...rows.values()].map((row) => {
      const plan = plans.get(row.plan.planId);
      return { occurrence: this.publicOccurrence(this.historyState(row)), source: plan?.source.plugin ?? "unknown", title: plan?.title ?? "历史计划" };
    });
  }

  private readLegacyOccurrence(id: string): PlanOccurrence | null {
    const row = this.files.read(`${journal}/${id}.json`);
    return row ? PlanOccurrenceSchema.parse(JSON.parse(row.bytes.toString("utf8"))) : null;
  }

  private record(spec: PeriodicPlanChange | z.infer<typeof PeriodicPlanSpecSchema>, previous?: StoredPlan): StoredPlan {
    if (!this.owner.instance) throw errors.permissionDenied("无法确认周期计划所属设备");
    const stamp = new Date(this.clock.now()).toISOString();
    const parsed = PeriodicPlanSpecSchema.parse(Object.fromEntries(Object.entries(spec).filter(([key]) => key !== "expectedRevision")));
    const { bounds, everySeconds } = parsed;
    if (bounds && (everySeconds < bounds.min || everySeconds > bounds.max || everySeconds % bounds.step !== 0 || (bounds.allowed && !bounds.allowed.includes(everySeconds)))) {
      throw errors.invalidInput("周期不符合来源允许的范围");
    }
    const windows = previous?.enabledWindows?.slice() ?? [];
    if (parsed.catchUp && parsed.intent !== previous?.intent) {
      if (parsed.intent === "enabled") windows.push({ from: stamp, until: null });
      else if (previous?.intent === "enabled" && windows.length) windows[windows.length - 1] = { ...windows.at(-1)!, until: stamp };
    }
    return {
      ...parsed,
      revision: randomUUID(),
      owner: this.owner.instance,
      machineId: this.owner.machineId,
      createdAt: previous?.createdAt ?? stamp,
      updatedAt: stamp,
      lastOccurrence: previous?.lastOccurrence ?? null,
      ...(parsed.catchUp && { enabledWindows: windows }),
    };
  }

  async configure(changes: readonly PeriodicPlanChange[], signal: AbortSignal, validate?: () => void): Promise<PlanSummary[]> {
    return this.rules.withRuleConfiguration(async () => {
      signal.throwIfAborted();
      if (this.closed) throw errors.pluginDisabled("automations");
      const { store, revision } = this.load();
      const updated = [];
      for (const change of changes) {
        if (!this.sourceIds.includes(change.source.plugin)) throw errors.invalidInput("未知周期计划来源");
        const previous = store.plans.find(({ planId }) => planId === change.planId);
        if ((previous?.revision ?? null) !== change.expectedRevision) throw errors.versionConflict(previous?.revision ?? "");
        if (previous && (previous.owner !== this.owner.instance || JSON.stringify(previous.source) !== JSON.stringify(change.source))) throw errors.permissionDenied("周期计划来源或设备不匹配");
        const next = this.record(change, previous);
        store.plans = store.plans.filter(({ planId }) => planId !== change.planId);
        store.plans.push(next);
        updated.push(next);
      }
      await this.save(store, revision, signal, validate);
      for (const entry of updated) {
        this.cancel(entry.planId);
        this.wakeups.delete(entry.planId);
        this.changed(entry.planId, entry.source.plugin, "periodic-plan");
      }
      return updated.map((entry) => this.summary(entry));
    });
  }

  async change(write: PlanWrite, signal: AbortSignal): Promise<PlanSummary> {
    if (write.change === "run-now") {
      await this.runManual({ planId: write.planId, revision: write.expectedRevision }, write.intentId, null, signal);
      return this.read(write.planId)!;
    }
    const row = this.load().store.plans.find((entry) => entry.planId === write.planId);
    if (!row || row.intent === "deleted") throw errors.notFound("周期计划");
    if (write.expectedRevision !== row.revision) throw errors.versionConflict(row.revision);
    const { planId, source, title, action } = row;
    const base = {
      planId,
      source,
      title,
      action,
      ...(row.manual && { manual: row.manual }),
      expectedRevision: write.expectedRevision,
      everySeconds: row.everySeconds,
      intent: row.intent,
      ...(row.bounds && { bounds: row.bounds }),
      ...(row.catchUp && { catchUp: row.catchUp }),
      ...(row.calendar && { calendar: row.calendar }),
      ...(row.calendarHistory && { calendarHistory: row.calendarHistory }),
      ...(row.businessSchedule && { businessSchedule: row.businessSchedule }),
    };
    let change: PeriodicPlanChange;
    let validate: (() => void) | undefined;
    if (write.change === "delete") change = { ...base, intent: "deleted" };
    else if (write.change === "set-intent") change = { ...base, intent: write.intent };
    else if (write.change === "reschedule" && write.trigger.kind === "interval" && !row.catchUp) {
      change = { ...base, everySeconds: write.trigger.every * (write.trigger.unit === "minutes" ? 60 : 1) };
    } else if (write.change === "reschedule" && write.trigger.kind === "calendar" && row.catchUp) {
      const port = this.findSource(source.plugin);
      if (!port || port.signal.aborted) throw errors.pluginDisabled(source.plugin);
      const previous = row.calendar ?? port.calendar?.(row);
      if (!previous || !port.rescheduleCalendar) throw errors.invalidInput("来源不支持编辑日历排期");
      const calendar = write.trigger;
      const businessSchedule = port.rescheduleCalendar(row, calendar);
      const calendarHistory = [...(row.calendarHistory ?? [])];
      if (previous.frequency !== calendar.frequency || previous.startOn !== calendar.startOn) {
        calendarHistory.push({ trigger: previous, until: new Date(this.clock.now()).toISOString() });
      }
      validate = () => {
        if (port.signal.aborted || this.findSource(source.plugin) !== port) throw errors.pluginDisabled(source.plugin);
        port.rescheduleCalendar?.(row, calendar);
      };
      change = { ...base, calendar, calendarHistory, businessSchedule, action: { ...action, summary: businessSchedule.label } };
    } else throw errors.invalidInput("排期类型不符合周期计划的来源");
    if (!PeriodicPlanSpecSchema.shape.everySeconds.safeParse(change.everySeconds).success) throw errors.invalidInput("周期需要在 1 秒至 24 小时之间");
    const [plan] = await this.configure([change], signal, validate);
    return plan!;
  }

  private cancel(planId: string): void {
    const job = this.jobs.get(planId);
    if (!job) return;
    job.controller.abort();
    if (!job.running) this.jobs.delete(planId);
  }

  private async importSources(plugins: readonly string[] = this.sourceIds, explicit = false): Promise<void> {
    if (this.closed || this.files.readOnly || !this.owner.instance) return;
    const ready = plugins.filter((plugin) => {
      const source = this.findSource(plugin);
      return this.sourceIds.includes(plugin) && (source?.legacy || (explicit && source?.defaults));
    });
    if (!ready.length) return;
    const imported = this.load().store.imported;
    if (ready.every((plugin) => imported.includes(plugin))) return;
    await this.rules.withRuleConfiguration(async () => {
      if (this.closed) return;
      const { store, revision } = this.load();
      const changed: StoredPlan[] = [];
      const importedCount = store.imported.length;
      for (const plugin of ready) {
        const port = this.findSource(plugin);
        if (!port || port.signal.aborted || store.imported.includes(plugin)) continue;
        const definitions = (explicit && port.defaults?.()) || port.legacy?.() || [];
        if (!definitions.length) continue;
        for (const spec of definitions) {
          if (spec.source.plugin !== plugin || store.plans.some(({ planId }) => planId === spec.planId)) continue;
          const plan = this.record(spec);
          store.plans.push(plan);
          changed.push(plan);
        }
        store.imported.push(plugin);
      }
      if (store.imported.length !== importedCount) await this.save(store, revision);
      for (const plan of changed) this.changed(plan.planId, plan.source.plugin, "periodic-plan");
    });
  }

  tick(): Promise<void> {
    if (this.closed || this.files.readOnly) return Promise.resolve();
    this.sweeping ??= this.sweep().finally(() => {
      this.sweeping = undefined;
    });
    return this.sweeping;
  }

  private async sweep(): Promise<void> {
    await this.importSources();
    if (this.closed || this.gate?.view().paused) return;
    const rows = this.load().store.plans;
    const eligible = new Set<string>();
    const now = this.clock.now();
    for (const plan of rows) {
      const source = this.findSource(plan.source.plugin);
      if (plan.intent !== "enabled" || !source || source.signal.aborted || plan.owner !== this.owner.instance) continue;
      eligible.add(plan.planId);
      let job = this.jobs.get(plan.planId);
      if (job?.manual) continue;
      if (job && (job.revision !== plan.revision || job.source !== source || job.signal.aborted)) {
        this.cancel(plan.planId);
        if (job.running) continue;
        job = undefined;
      }
      if (!job) {
        const controller = new AbortController();
        const interval = plan.everySeconds * 1_000;
        const first = Date.parse(plan.updatedAt) + interval;
        job = { revision: plan.revision, source, controller, signal: AbortSignal.any([controller.signal, source.signal]), next: plan.catchUp ? NaN : first >= now ? first : now + interval };
        this.jobs.set(plan.planId, job);
      }
      const wake = this.wakeups.get(plan.planId);
      if (plan.catchUp && !job.running && Number.isNaN(job.next)) {
        if (this.availability(plan).state !== "ready") continue;
        const next = source.nextDue?.(plan, this.windows(plan));
        job.next = next ? Date.parse(next) : Infinity;
      }
      if (wake?.revision === plan.revision && !job.running) {
        job.wakeAt = Math.min(job.wakeAt ?? Infinity, wake.at);
        this.wakeups.delete(plan.planId);
      }
      if (!job.running && this.dueAt(job) <= now && this.availability(plan).state === "ready") {
        const scheduledFor = new Date(this.dueAt(job)).toISOString();
        job.next = plan.catchUp ? NaN : now + plan.everySeconds * 1_000;
        delete job.wakeAt;
        const running = job;
        const id = occurrenceId(plan.planId, plan.revision, scheduledFor);
        running.occurrenceId = id;
        running.running = this.run(plan, running, scheduledFor, id)
          .catch(() => undefined)
          .finally(() => {
            delete running.occurrenceId;
            delete running.running;
            if (running.signal.aborted && this.jobs.get(plan.planId) === running) this.jobs.delete(plan.planId);
          });
      }
    }
    for (const [id, job] of this.jobs) if (!eligible.has(id) && !job.manual) this.cancel(id);
  }

  private async run(plan: StoredPlan, job: Job, scheduledFor: string, id: string, manual?: ManualRequest): Promise<void> {
    const { planId, revision, action } = plan;
    const scheduleRevision = this.gate?.view().revision;
    const zoneRevision = this.zoneRevision;
    const life = () => !this.closed && !job.signal.aborted && this.findSource(plan.source.plugin) === job.source;
    const current = () => {
      if (!life()) return false;
      if (!manual && this.gate && (this.gate.view().paused || this.gate.view().revision !== scheduleRevision || (!plan.catchUp && !this.gate.allows(scheduledFor)))) return false;
      const actual = this.load().store.plans.find((entry) => entry.planId === planId);
      return actual && (manual ? actual.intent !== "deleted" : actual.intent === "enabled") && actual.revision === revision && this.availability(actual).state === "ready";
    };
    const receipt = await this.rules.withRuleConfiguration(() => {
      manual?.signal.throwIfAborted();
      if (!manual && plan.catchUp && zoneRevision !== this.zoneRevision) return;
      if (!current() || (plan.lastOccurrence && this.files.currentVersion(`${journal}/${id}.json`))) return;
      const acceptedAt = new Date(this.clock.now()).toISOString();
      let row: PlanOccurrence = {
        occurrenceId: id,
        plan: { planId, revision },
        timing: manual ? { trigger: "manual" } : { trigger: "scheduled", scheduledFor },
        state: "running",
        acceptedAt,
        frozenInput: { revision, digest: manual?.digest ?? id, ...(manual && { input: manual.input }) },
        execution: null,
        effects: [{ effectId: id, kind: action.capability, target: action.object, operationId: null, state: "accepted", receiptId: null }],
      };
      if (!this.occurrences.claim(row)) {
        const existing = this.occurrences.read(id);
        if (!plan.catchUp || !existing || !["running", "failed", "unknown"].includes(existing.state)) return;
        row = existing;
      }
      if (!current()) {
        this.occurrences.settle({ ...row, state: "cancelled", effects: row.effects.map((effect) => ({ ...effect, state: "not-accepted" })) });
        return;
      }
      const now = this.clock.now.bind(this.clock);
      const execute = async () =>
        job.source.run(plan, {
          planId,
          revision,
          occurrenceId: id,
          signal: job.signal,
          scheduledFor,
          observedAt: acceptedAt,
          ...(manual && { manualInput: manual.input }),
          enabledWindows: this.windows(plan),
          isCurrent: () => current() === true,
          wake(delay) {
            if (manual || !current() || !Number.isFinite(delay)) return;
            const date = now() + Math.max(1_000, Math.min(86_400_000, delay));
            job.wakeAt = Math.min(job.wakeAt ?? Infinity, date);
          },
        });
      return { row, actionResult: execute() };
    });
    if (!receipt) return;
    this.changed(planId, plan.source.plugin, "periodic-occurrence");
    manual?.admitted(receipt.row);
    const state = await receipt.actionResult.then(
      (outcome) => {
        if (outcome === "skipped") return "cancelled";
        if (job.signal.aborted) return manual ? "cancelled" : "unknown";
        return outcome === "failed" ? "failed" : "completed";
      },
      () => (job.signal.aborted ? (manual ? ("cancelled" as const) : ("unknown" as const)) : ("failed" as const)),
    );
    this.occurrences.settle({
      ...receipt.row,
      state,
      effects: receipt.row.effects.map((effect) => ({
        ...effect,
        state: state === "cancelled" ? "not-accepted" : state,
        receiptId: state === "completed" ? id : null,
      })),
    });
    if (manual) {
      if (this.jobs.get(planId) === job) this.jobs.delete(planId);
    } else {
      delete job.occurrenceId;
      delete job.running;
      if (job.signal.aborted && this.jobs.get(planId) === job) this.jobs.delete(planId);
    }
    this.changed(planId, plan.source.plugin, "periodic-occurrence");
  }

  async close(): Promise<void> {
    this.closed = true;
    this.wakeups.clear();
    for (const id of this.jobs.keys()) this.cancel(id);
    for (const plugin of this.sourceIds) this.findSource(plugin)?.suspend?.();
    await this.sweeping?.catch(() => undefined);
    await Promise.allSettled([...this.jobs.values()].flatMap(({ running }) => (running ? [running] : [])));
    this.occurrences.close();
  }
}
