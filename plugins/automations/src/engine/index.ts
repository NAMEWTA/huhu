import type { HcObservationTarget } from "@huhu/contracts";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import path from "node:path";
import type { Context } from "@huhu/cordis";
import { bindCapability, defineCapabilityDescriptor, ExposureStore, toolSelection, type CapabilityContext, type CapabilityDefinition, type CapabilityDescriptor, type FocusDeadlinePort, type HuhuApi } from "@huhu/kernel";
import { filesystemIdentity, machineId, VaultFiles } from "@huhu/vault";
import {
  TASK_AUTOMATION_ACTIONS,
  DOMAIN_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_ADMISSION_SERVICE,
  TASK_AUTOMATION_NOTIFICATION_SERVICE,
  TASK_AUTOMATION_SELECTION_SERVICE,
  type PlanPrincipal,
  type TaskAutomationAdmission,
  type TaskAutomationSelectionService,
} from "@huhu/contracts";
import { AutomationActionSchema, errors, isWorkbenchCaller, PERIODIC_PLANS_SERVICE, periodicPlanSourceService, type PeriodicPlanSource, type TaskActivityQuery } from "@huhu/contracts";
import { z } from "zod";
import { automationReceipts, automationToolOwner } from "./external-intents.js";
import { FocusDeadlinePlans } from "./focus-deadline.js";
import { HoldStore } from "./holds.js";
import { ObservationPlans, type ObservationStatus } from "./observations.js";
import { PeriodicPlans } from "./periodic-plans.js";
import { planManagementDescriptors } from "./plan-management.js";
import { applyPlanRuntime, type PlanRuntimeOptions } from "./plan-runtime.js";
import { planDescriptors, registerPlanCatalogue } from "./plans.js";
import { ReminderDeliveries, type ReminderNotifications } from "./reminder-deliveries.js";
import { MissedRunGraceMinutes, Rule, RuleVersion, Trigger } from "./rule-schemas.js";
import { Scheduler } from "./scheduler.js";
import { ScheduleGate } from "./schedule-gate.js";
import { AutomationsService, hasLegacyTerminalEnvironment, TASK_SCAN_INSTRUCTIONS_LIMIT, type ActivationRecord, type AutomationsDeps, type TaskQueryLike } from "./service.js";
import { ruleToolDescriptors, type GatewayPrincipalCheck } from "./rule-tools.js";
import { registerTerminalEnvironments, type AutomationCredentialHost } from "./terminal-environment.js";

export { AutomationsService } from "./service.js";
export { ActionRegistry, AUTOMATIONS_HOST_SERVICE, type AutomationRegistration, type RegisteredAutomationAction } from "./action-registry.js";
export { Scheduler } from "./scheduler.js";
export { ruleToolDescriptors, type GatewayPrincipalCheck } from "./rule-tools.js";
export { terminalEnvironmentDescriptors } from "./terminal-environment.js";

const Action = z.discriminatedUnion("kind", [AutomationActionSchema.options[1].strict(), AutomationActionSchema.options[2].extend({ taskId: z.null().default(null) }).strict()]);
const hashOwner = (vault: string, subject: string) =>
  createHash("sha256")
    .update(JSON.stringify([vault, subject]))
    .digest("hex");
function publicRule(value: ReturnType<AutomationsService["rule"]>): z.output<typeof Rule> {
  if (value.data.action.kind !== "terminal") return value;
  const { envRefs: _, ...action } = value.data.action;
  return { ...value, data: { ...value.data, action, legacyEnvironment: hasLegacyTerminalEnvironment(value.data.action) } };
}

const RuleDraftPreview = defineCapabilityDescriptor({
  plugin: "automations",
  name: "automations.plans.previewRuleDraft",
  scope: "read",
  risk: "normal",
  exposable: false,
  defaultExposed: false,
  title: "预览规则草稿",
  description: "使用当前条件读取未来时刻和候选，不执行动作。",
  input: z.union([z.strictObject({ trigger: Trigger }), z.strictObject({ trigger: Trigger, action: Action, body: z.string().max(TASK_SCAN_INSTRUCTIONS_LIMIT) })]),
  output: z.strictObject({ at: z.iso.datetime(), next: z.array(z.string()), tasksDisabled: z.boolean(), candidates: z.array(z.unknown()), skipped: z.array(z.unknown()) }),
});
const Id = z.object({ id: z.string() });
const CancelRuleRun = Id.extend({ runId: z.string().min(1).optional(), activationId: z.string().min(1).optional(), intentId: z.uuidv4().optional() }).strict();
const Cancelled = z.strictObject({ cancelled: z.boolean() });

const RunRow = z.object({
  id: z.string(),
  kind: z.literal("automation-run"),
  state: z.string(),
  title: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  live: z.boolean(),
});

export const automationToolDescriptors = {
  automationState: planDescriptors.automationState,
  setAutomationState: planDescriptors.setAutomationState,
  plansActions: planManagementDescriptors.actions,
  plansList: planManagementDescriptors.list,
  plansRead: planManagementDescriptors.detail,
  plansReadOccurrence: planManagementDescriptors.occurrence,
  plansHistory: planManagementDescriptors.history,
  plansPreview: planManagementDescriptors.preview,
  plansCreateUser: planManagementDescriptors.createUser,
  plansUpdate: planManagementDescriptors.update,
  plansPause: planManagementDescriptors.pause,
  plansResume: planManagementDescriptors.resume,
  plansDelete: planManagementDescriptors.delete,
  plansRestoreDefaults: planManagementDescriptors.restoreDefaults,
  plansRunNow: planManagementDescriptors.runNow,
  plansSummary: planDescriptors.summary,
  plansPreviewRuleDraft: RuleDraftPreview,
  recoverEffect: planDescriptors.recoverEffect,
  plansSubmit: planDescriptors.submit,
  plansCreateObservation: planDescriptors.observationCreate,
  plansReadObservation: planDescriptors.observationRead,
  plansUpdateObservation: planDescriptors.observationUpdate,
  list: defineCapabilityDescriptor({
    name: "automations.list",
    plugin: "automations",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.object({}),
    output: z.array(Rule),
    title: "列出自动化规则",
    description: "读取当前 Vault 的自动化规则。",
    risk: "normal",
  }),
  read: defineCapabilityDescriptor({
    name: "automations.read",
    plugin: "automations",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: Id,
    output: Rule,
    title: "读取自动化规则",
    description: "读取指定规则的当前内容与版本。",
    risk: "normal",
  }),
  create: defineCapabilityDescriptor({
    name: "automations.create",
    plugin: "automations",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    input: z.object({ title: z.string(), trigger: Trigger, action: Action, body: z.string().optional(), missedRunGraceMinutes: MissedRunGraceMinutes.optional() }),
    output: Rule,
    title: "新建自动化规则",
    description: "保存一条停用的自动化规则草稿。",
    risk: "high",
  }),
  update: defineCapabilityDescriptor({
    name: "automations.update",
    plugin: "automations",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    input: Id.extend({
      expectedVersion: z.string(),
      patch: z.object({ title: z.string().optional(), trigger: Trigger.optional(), action: Action.optional(), missedRunGraceMinutes: MissedRunGraceMinutes.optional() }),
      body: z.string().max(TASK_SCAN_INSTRUCTIONS_LIMIT).optional(),
    }),
    output: Rule,
    title: "更新自动化规则",
    description: "按版本更新指定规则。",
    risk: "high",
  }),
  runNow: defineCapabilityDescriptor({
    name: "automations.runNow",
    plugin: "automations",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    timeoutMs: 30 * 60_000,
    input: Id.extend({ expectedVersion: RuleVersion.optional(), intentId: z.uuidv4().optional() }),
    output: z.object({ activationId: z.string(), summary: z.unknown() }),
    title: "立即运行规则",
    description: "按规则版本受理一次手动运行。",
    risk: "high",
  }),
  cancel: defineCapabilityDescriptor({
    name: "automations.cancel",
    plugin: "automations",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: CancelRuleRun,
    output: Cancelled,
    title: "取消规则运行",
    description: "取消所选规则的一次具体运行。",
    risk: "high",
  }),
  activations: defineCapabilityDescriptor({
    name: "automations.activations",
    plugin: "automations",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.object({}),
    output: z.array(z.object({ activationId: z.string(), ruleId: z.string(), trigger: z.string(), scheduledFor: z.string().nullable(), startedAt: z.string(), finishedAt: z.string().optional(), summary: z.unknown().optional() })),
    title: "查看规则发生记录",
    description: "读取当前 Vault 的自动化发生记录。",
    risk: "normal",
  }),
  runsList: defineCapabilityDescriptor({
    name: "automations.runs.list",
    plugin: "automations",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.object({ limit: z.number().int().min(1).max(500).optional() }),
    output: z.array(RunRow),
    title: "列出规则运行",
    description: "读取终端规则的最近运行。",
    risk: "normal",
  }),
  runsRead: defineCapabilityDescriptor({
    name: "automations.runs.read",
    plugin: "automations",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.object({ runId: z.string() }),
    output: z.object({ id: z.string(), kind: z.literal("automation-run"), version: z.string(), body: z.string(), data: z.record(z.string(), z.unknown()), title: z.string(), live: z.boolean() }),
    title: "读取规则运行",
    description: "按运行标识查询终端规则运行。",
    risk: "normal",
  }),
  runsCancel: defineCapabilityDescriptor({
    name: "automations.runs.cancel",
    plugin: "automations",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    input: z.object({ runId: z.string() }),
    output: z.object({ cancelled: z.boolean(), state: z.string() }),
    title: "取消终端规则运行",
    description: "对指定运行发出取消请求。",
    risk: "high",
  }),
};

export interface AutomationsOptions {
  zone?: () => string;
  zoneChangedAt?: () => string | undefined;
  notify?: AutomationsDeps["notify"];
  reminderNotifications?: ReminderNotifications;
  focusDeadline?: FocusDeadlinePort;
  credentialHost?: AutomationCredentialHost;
  spaceState?: (spaceId: string) => { state: "ok" | "missing" | "inaccessible"; root?: string };
  /** CLI 是否已检测到（来自智能体目录的检测结果）。 */
  cliAvailable?: (provider: string) => boolean;
  /** 扫描前刷新 CLI 可用性（见 AutomationsDeps.refreshClis）。 */
  refreshClis?: () => Promise<void>;
  /** 复查已认证的网关身份是否仍可用。 */
  taskScanPrincipalCurrent?: GatewayPrincipalCheck;
  planPrincipalCurrent?: (principal: PlanPrincipal) => boolean;
  planSourceReason?: PlanRuntimeOptions["sourceReason"];
  planCallerGrants?: PlanRuntimeOptions["callerGrants"];
  planExternalRetry?: PlanRuntimeOptions["authorizeExternalRetry"];
  externalPlanActions?: () => readonly string[];
  isClosing?: () => boolean;
  schedule?: boolean;
  schedulingReady?: Promise<void>;
  periodicClock?: { now(): number };
  now?: () => Date;
}

export function apply(ctx: Context, api: HuhuApi, opts: AutomationsOptions = {}): { service: AutomationsService; scheduler: Scheduler; periodic: PeriodicPlans; runtime: ReturnType<typeof applyPlanRuntime> } {
  const mid = machineId();
  const now = opts.now ?? (() => new Date());
  const zone = opts.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const cliAvailable = opts.cliAvailable ?? (() => false);
  const stateFiles = new VaultFiles(api.vault.stateDir, undefined, api.vault.files.readOnly);
  const gate = new ScheduleGate(stateFiles, now);
  const stateStat = statSync(stateFiles.root, { bigint: true });
  const rootIdentity = filesystemIdentity(stateStat);
  const terminalOwner =
    rootIdentity && stateStat.birthtimeNs > 0n
      ? createHash("sha256")
          .update(JSON.stringify([api.vault.vaultId, mid, rootIdentity, String(stateStat.birthtimeNs)]))
          .digest("hex")
      : null;
  const holdStore = new HoldStore(path.join(api.vault.stateDir, "automations", "holds.json"));
  const svc = new AutomationsService({
    repo: api.vault.repo,
    activationsDir: path.join(api.vault.stateDir, "automations", "activations"),
    taskQuery: () => api.service<TaskQueryLike>("taskQuery"),
    spaceState: opts.spaceState ?? (() => ({ state: "missing" })),
    cliAvailable,
    ...(opts.refreshClis ? { refreshClis: opts.refreshClis } : {}),
    holds: (t, h) => holdStore.isHeld(t, h),
    vaultRoot: api.vault.files.root,
    terminalOwner,
    call: (capability, input, idempotencyKey) => api.call(capability, input, idempotencyKey ? { idempotencyKey } : undefined),
    launchTerminal: (ruleId, action, input, signal, expectedEnvironmentRevision) =>
      terminalEnvironments.use(ruleId, action, input, expectedEnvironmentRevision, async (env) => {
        if (!env) return (await api.call("homecli.sessions.launch", input, { idempotencyKey: input.requestId, signal })) as { id: string };
        const agent = api.service<{ launch(request: typeof input & { env: Record<string, string> }, signal: AbortSignal): Promise<{ id: string }> }>("homecliProtectedTerminal");
        if (!agent) throw errors.invalidInput("homecli 的受保护启动服务不可用");
        return agent.launch({ ...input, env }, signal);
      }),
    notify: opts.notify ?? (() => undefined),
    publish: (t, p) => api.events.publish(t, p),
    now,
    allowsSchedule: gate.allows,
    zone,
  });
  const terminalEnvironments = registerTerminalEnvironments(api, svc, opts.credentialHost, opts.taskScanPrincipalCurrent);

  const publishActivation = ({ ruleId, activationId, trigger, finishedAt }: ActivationRecord) => {
    if (finishedAt) api.events.publish("entity.changed", { kind: "automation-activation", id: activationId, op: "updated" });
    else api.events.publish("automation.activated", { ruleId, activationId, trigger });
  };
  const exposure = new ExposureStore(api.vault.files);
  const assertStillExposed = (c: CapabilityContext, capability: string) => {
    c.signal.throwIfAborted();
    if (!isWorkbenchCaller(c.caller) && toolSelection(exposure.snapshot(), capability) !== true) throw errors.capabilityNotExposed(capability);
  };
  const assertRuleAction = (c: Pick<CapabilityContext, "caller">, action: { kind: string } | undefined): void => {
    if (action?.kind === "terminal" && !isWorkbenchCaller(c.caller)) throw errors.permissionDenied("终端规则的外部手动使用需要固定目标批准");
  };
  const isLegacyRule = ({ data: { action } }: Pick<ReturnType<AutomationsService["rule"]>, "data">): boolean => action.kind === "terminal" || (action.kind === "reminder" && !action.taskId);
  const legacyRules = () => svc.rules().filter(isLegacyRule);
  const legacyRule = (id: string) => {
    const rule = svc.rule(id);
    if (!isLegacyRule(rule)) throw errors.notFound("原普通规则不可用");
    return rule;
  };
  const runtime = applyPlanRuntime(ctx, api, {
    gate,
    now,
    timeZone: zone,
    actionIds: () => [...Object.values(TASK_AUTOMATION_ACTIONS), ...Object.values(DOMAIN_AUTOMATION_ACTIONS), "mail.sync.refresh", "mail.draft.send", ...(opts.externalPlanActions?.() ?? [])],
    autostart: false,
    ...(opts.planSourceReason && { sourceReason: opts.planSourceReason }),
    ...(opts.planCallerGrants && { callerGrants: opts.planCallerGrants }),
    ...(opts.planExternalRetry && { authorizeExternalRetry: opts.planExternalRetry }),
    principalCurrent: (principal, _plan, _signal, operation) => {
      const [, caller, subject] = principal;
      if (caller === "desktop") return true;
      if (caller === "cli" || caller === "http" || caller === "mcp") {
        return opts.taskScanPrincipalCurrent?.(caller, subject) === true && toolSelection(exposure.snapshot(), planManagementDescriptors[operation].name) === true;
      }
      return opts.planPrincipalCurrent?.(principal) === true;
    },
  });
  api.provide(TASK_AUTOMATION_ADMISSION_SERVICE, ((occurrenceId) => runtime.allowsSourceWork(occurrenceId)) satisfies TaskAutomationAdmission);
  api.provide("taskScheduleAdmission", runtime.allowsTaskDispatch);
  const selection: TaskAutomationSelectionService = {
    refresh: () => svc.refreshTaskScanTargets(),
    scan: (input, instructions, signal) =>
      svc.withTaskScanSelection(
        { body: instructions, data: { action: { kind: "agent", input } } },
        ({ tasksDisabled, candidates, skipped }) => ({
          available: !tasksDisabled,
          candidates: candidates.map(({ task }) => ({ taskId: task.id, expectedVersion: task.version, inputRevision: task.inputRevision, inputHash: task.inputHash })),
          skipped: skipped.map(({ task, reason }) => ({ taskId: task.id, reason })),
        }),
        { signal },
      ),
    templateIssue: (spaceId, provider, body) => svc.templateIssue(spaceId, provider, body),
  };
  api.provide(TASK_AUTOMATION_SELECTION_SERVICE, selection);
  const cancelReceipt = automationReceipts(stateFiles.abs("automations/cancel-receipts.ndjson"));
  const currentTask = (id: string) => {
    try {
      return api.service<TaskQueryLike>("taskQuery")?.snapshot(id);
    } catch {
      return undefined;
    }
  };
  const periodic = new PeriodicPlans(
    stateFiles,
    { vaultId: api.vault.vaultId, machineId: mid, instance: terminalOwner },
    svc,
    [],
    (plugin) => api.service<PeriodicPlanSource>(periodicPlanSourceService(plugin)),
    opts.periodicClock ?? { now: Date.now },
    (id, sourcePlugin, kind) => api.events.publish("entity.changed", { kind, id, sourcePlugin, op: "updated" }),
    gate,
  );
  api.provide(PERIODIC_PLANS_SERVICE, periodic);
  type TaskObservation = { comment(taskId: string, id: string, body: string): Promise<unknown> };
  type AgentObservation = { status(id: string): Promise<ObservationStatus>; hcStatus(target: HcObservationTarget, signal: AbortSignal): Promise<ObservationStatus> };
  const observations = new ObservationPlans(
    stateFiles,
    { vaultId: api.vault.vaultId, machineId: mid },
    svc,
    () => reminders,
    async (target, signal) => {
      const { kind, id } = target;
      if (kind === "hc-machine" || kind === "hc-session") return (await api.service<AgentObservation>("homecliObservation")?.hcStatus(target, signal)) ?? "unknown";
      if (kind === "homecli-session") return (await api.service<AgentObservation>("homecliObservation")?.status(id)) ?? "unknown";
      return (await api.service<TaskActivityQuery>("taskActivity")?.readTaskActivity(id, signal)) ?? "unknown";
    },
    now,
    (id) => api.events.publish("entity.changed", { kind: "automation-activation", id, op: "updated" }),
    ({ kind }) => (kind === "task" ? !!api.service<TaskActivityQuery>("taskActivity") : !!api.service<AgentObservation>("homecliObservation")),
    gate.allows,
  );
  const focus = opts.focusDeadline ? new FocusDeadlinePlans(opts.focusDeadline, svc, () => reminders, api.vault.vaultId, stateFiles.readOnly, now, gate.allows) : undefined;
  const reminders: ReminderDeliveries | undefined = opts.reminderNotifications
    ? new ReminderDeliveries(
        stateFiles,
        api.vault.vaultId,
        mid,
        svc,
        () => api.service("taskDispatch"),
        (taskId) => currentTask(taskId)?.path,
        opts.reminderNotifications,
        now,
        publishActivation,
        (id) => {
          const task = currentTask(id);
          return task?.status === "open" && !task.readOnly;
        },
        (id, revision, at) => observations.current(id, revision, at),
        async (taskId, id, body) => {
          const tasks = api.service<TaskObservation>("taskObservation");
          if (!tasks) throw errors.pluginDisabled("tasks");
          return tasks.comment(taskId, id, body);
        },
        focus,
        gate.allows,
        (taskId, id, body) => currentTask(taskId)?.comments.some((comment) => comment.id === id && comment.event === "observation" && comment.source === "system" && comment.body === body),
        (id) => runtime.allowsSourceWork(id),
      )
    : undefined;
  if (reminders) {
    api.provide("automationReminderDeliveries", reminders);
    api.provide(TASK_AUTOMATION_NOTIFICATION_SERVICE, reminders.taskPlanNotifications);
  }
  if (focus && reminders && opts.schedule !== false) api.provide("focusDeadlines", true);
  ctx.effect(() => {
    let beats = 0;
    const heartbeat = () => {
      void runtime.tick().catch((error: unknown) => ctx.logger.error(error));
      if (!gate.view().paused) {
        focus?.tick();
        void observations.tick();
        void periodic.tick().catch(() => undefined);
      }
      if (beats++ % 5 === 0) {
        void reminders?.recover().catch(() => undefined);
        void svc.reconcileTerminals().catch(() => undefined);
      }
    };
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const start = () => {
      if (stopped || opts.schedule === false || stateFiles.readOnly) return;
      // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 计划调度与逐步切换中的来源共用发生时钟。
      timer = setInterval(heartbeat, 1_000);
      timer.unref();
      heartbeat();
    };
    if (opts.schedulingReady) void opts.schedulingReady.then(start);
    else start();
    return () => {
      stopped = true;
      clearInterval(timer);
      runtime.stop();
      return Promise.all([observations.close(), periodic.close(), focus?.close(), reminders?.close()]).then(() => undefined);
    };
  });

  const activate = async (ruleId: string, at: Date | null, assertCurrent?: () => void): Promise<ActivationRecord | null> => {
    const { action } = legacyRule(ruleId).data;
    if (action.kind === "reminder") {
      if (!reminders) throw errors.invalidInput("当前提醒执行服务不可用");
      return reminders.activate(ruleId, at, assertCurrent);
    }
    return svc.activateTerminal(ruleId, at ? "schedule" : "manual", at, undefined, assertCurrent);
  };
  const scheduler = new Scheduler({
    activate: async (ruleId, at, _trigger, isCurrent) => {
      if (!gate.allows(at.toISOString())) return;
      await activate(ruleId, at, () => {
        if (!isCurrent()) throw errors.invalidInput("原排期已更新");
      });
    },
    lastActivatedFor: (id) => {
      const last = svc.lastActivatedFor(id);
      const kind = legacyRule(id).data.action.kind;
      const current = kind === "reminder" ? reminders?.lastScheduledFor(id) : null;
      const latest = current && (!last || current > last) ? current : last;
      const { changedAt } = gate.view();
      if (changedAt && latest && latest.getTime() < Date.parse(changedAt)) return new Date(changedAt);
      return latest;
    },
    now,
  });
  const scheduleLifetime = new AbortController();
  const resync = () => {
    if (opts.schedule === false || stateFiles.readOnly || scheduleLifetime.signal.aborted) return;
    if (gate.view().paused) {
      scheduler.stop();
      return;
    }
    const currentZone = zone();
    scheduler.sync(
      legacyRules().map((r) => ({
        id: r.id,
        version: r.version,
        enabled: r.data.enabled && !hasLegacyTerminalEnvironment(r.data.action),
        cron: r.data.trigger.cron,
        zone: currentZone,
        missedRunGraceMinutes: r.data.missedRunGraceMinutes,
        updatedAt: r.data.updatedAt,
      })),
      opts.zoneChangedAt?.(),
    );
  };
  // 能力在启动对账完成后才开始服务；对账失败（例如 Vault 已关闭）只记录，不产生未处理拒绝
  const ready = svc
    .reconcileTerminals()
    .catch(() => 0)
    .then(resync)
    .catch(() => undefined);
  ctx.effect(() => () => {
    scheduleLifetime.abort();
    scheduler.stop();
    svc.abortAll();
  }); // 停用 → 作业全部释放，运行中的脚本/Agent 被终止
  // 普通规则文件发生变化时，增量更新 Cron。
  api.events.subscribe((e) => {
    if (e.type === "plugin.stateChanged" && "state" in e.payload && "id" in e.payload && e.payload.state !== "active" && !opts.isClosing?.()) {
      runtime.suspendSource(e.payload.id);
    }
    const p = e.payload as { path?: string; kind?: string; id?: string };
    if (e.type === "entity.changed" && p.kind === "settings" && p.id === "date-time-zone") {
      resync();
      periodic.timeZoneChanged();
    }
    if ((e.type === "vault.fileChanged" && p.path?.startsWith("Automations/")) || (e.type === "entity.changed" && p.kind === "automation-rule")) resync();
  });
  api.provide("automations", { holdRestoredInput: (taskId: string, inputHash: string) => holdStore.hold(taskId, inputHash), releaseHold: (taskId: string) => holdStore.release(taskId) });
  api.defineCapability(bindCapability(automationToolDescriptors.list, () => legacyRules().map(publicRule)));
  api.defineCapability(bindCapability(automationToolDescriptors.read, (_c, i) => publicRule(legacyRule(i.id))));
  api.defineCapability(
    bindCapability(automationToolDescriptors.create, async (c, i) => {
      const r = await svc.withRuleConfiguration(() => {
        assertRuleAction(c, i.action);
        return svc.create(i);
      });
      resync();
      return publicRule(r);
    }),
  );
  api.defineCapability(
    bindCapability(automationToolDescriptors.update, async (c, i) => {
      const r = await svc.update(i.id, i.expectedVersion, i.patch, i.body, (current) => {
        if (!isLegacyRule(current)) throw errors.notFound("原普通规则不可用");
        assertRuleAction(c, current.data.action);
        assertRuleAction(c, i.patch.action);
      });
      resync();
      return publicRule(r);
    }),
  );
  const deleteRule = (id: string, expectedVersion?: string, assertCurrent?: () => void) =>
    svc.delete(id, expectedVersion, () => {
      assertCurrent?.();
      legacyRule(id);
    });
  const activations = () => [...svc.activations(), ...(reminders?.list() ?? [])];
  const scheduleChanged = () => {
    periodic.scheduleChanged();
    resync();
    api.events.publish("entity.changed", { kind: "automation-rule", id: "automation-state", op: "updated" });
  };
  registerPlanCatalogue(api, { rules: svc, activeRules: legacyRules, observations, periodic, ...(focus && { focus }), now, zone, activations, deleteRule, gate, scheduleChanged, reminders });
  const defineRuleTool = <I, O>(descriptor: CapabilityDescriptor<I, O>, handler: CapabilityDefinition<NoInfer<I>, NoInfer<O>>["handler"]) =>
    api.defineCapability(opts.taskScanPrincipalCurrent ? bindCapability(descriptor, handler) : { ...descriptor, handler });
  defineRuleTool(ruleToolDescriptors.delete, async (c, i) => {
    if (!isWorkbenchCaller(c.caller) && !i.expectedVersion) throw errors.invalidInput("外部删除规则需要规则版本");
    await deleteRule(i.id, i.expectedVersion, () => c.signal.throwIfAborted());
    resync();
    return { ok: true as const };
  });
  defineRuleTool(ruleToolDescriptors.setEnabled, async (c, i) => {
    if (!isWorkbenchCaller(c.caller) && !i.enabled && !i.expectedVersion) throw errors.invalidInput("外部停用规则需要规则版本");
    const r = await svc.setEnabled(
      i.id,
      i.enabled,
      (action) => {
        legacyRule(i.id);
        assertRuleAction(c, action);
      },
      i.expectedVersion,
      () => c.signal.throwIfAborted(),
    );
    resync();
    return publicRule(r);
  });
  defineRuleTool(ruleToolDescriptors.preview, (c, i) => {
    legacyRule(i.id);
    return svc.preview(i.id, i.expectedVersion, c.signal);
  });
  api.defineCapability(bindCapability(automationToolDescriptors.plansPreviewRuleDraft, (context, input) => svc.previewDraft(input.trigger, "action" in input ? input.action : undefined, "body" in input ? input.body : "", context.signal)));
  api.defineCapability(
    bindCapability(automationToolDescriptors.runNow, async ({ caller, signal }, { id, expectedVersion, intentId }) => {
      signal.throwIfAborted();
      const { action } = legacyRule(id).data;
      assertRuleAction({ caller }, action);
      let a: ActivationRecord | null;
      if (isWorkbenchCaller(caller) && intentId === undefined && expectedVersion === undefined) {
        a = await activate(id, null);
      } else {
        if (!intentId || !expectedVersion) throw errors.invalidInput("手动运行须提供规则版本和固定的执行意图");
        if (action.kind === "terminal") {
          a = await svc.activateTerminal(id, "manual", null, expectedVersion);
        } else {
          if (!reminders) throw errors.invalidInput("当前提醒执行服务不可用");
          a = await reminders.activateManual(id, expectedVersion, caller, intentId);
        }
      }
      if (!a) throw errors.notFound("规则未产生发生记录");
      return { activationId: a.activationId, summary: a.summary };
    }),
  );
  api.defineCapability(
    bindCapability(automationToolDescriptors.cancel, (c, i) => {
      const { id, runId, activationId, intentId } = i;
      if (runId === undefined || activationId === undefined || intentId === undefined) {
        if (!isWorkbenchCaller(c.caller) || runId !== undefined || activationId !== undefined || intentId !== undefined) {
          throw errors.invalidInput("取消规则运行需要原运行、发生和操作意图");
        }
        return { cancelled: svc.cancel(id) };
      }
      return svc.withRuleConfiguration(() => {
        assertStillExposed(c, automationToolDescriptors.cancel.name);
        svc.assertRuleRun(id, runId, activationId);
        const cancelled = () => ({ cancelled: svc.cancelRun(runId) });
        if (isWorkbenchCaller(c.caller)) return cancelled();
        stateFiles.assertWritable();
        if (!terminalOwner) throw errors.permissionDenied("无法确认运行的本机 Vault");
        const owner = hashOwner(terminalOwner, automationToolOwner(c));
        return cancelReceipt(owner, automationToolDescriptors.cancel.name, intentId, i, Cancelled, cancelled);
      });
    }),
  );
  api.defineCapability(bindCapability(automationToolDescriptors.activations, () => activations().sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.activationId.localeCompare(a.activationId))));
  api.defineCapability(bindCapability(automationToolDescriptors.runsList, (_c, i) => svc.runs(i.limit)));
  api.defineCapability(
    bindCapability(automationToolDescriptors.runsRead, ({ caller }, i) => {
      const run = svc.runDetail(i.runId);
      if (isWorkbenchCaller(caller)) return run;
      const { ruleId, actionKind, state, startedAt, finishedAt, exitCode } = run.data as Record<string, unknown>;
      return { ...run, body: "", data: { ruleId, actionKind, state, startedAt, finishedAt, exitCode } };
    }),
  );
  api.defineCapability(
    bindCapability(automationToolDescriptors.runsCancel, async (_c, i) => {
      await ready;
      const { live, data } = svc.runDetail(i.runId);
      const cancelled = live && svc.cancelRun(i.runId);
      return { cancelled, state: cancelled ? "cancelling" : typeof data.state === "string" ? data.state : "unknown" };
    }),
  );
  return { service: svc, scheduler, periodic, runtime };
}
