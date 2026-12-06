import { errors, isHuhuError, isWorkbenchCaller, PlanOccurrenceLinkSchema, PlanOccurrenceSchema, PlanRefSchema, PlanSummarySchema, PlanWriteResultSchema, PlanWriteSchema, type PlanSummary, type PlanWrite } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { PlanHomeSummary, summarizePlans } from "../shared/plan-directory.js";
import { nextRuns, validateSchedule } from "../shared/cron.js";
import type { FocusDeadlinePlans } from "./focus-deadline.js";
import type { PeriodicPlans } from "./periodic-plans.js";
import { hasLegacyTerminalEnvironment, type ActivationRecord, type AutomationsService } from "./service.js";
import { ObservationEditView, ObservationInput, ObservationUpdateInput, type ObservationPlans } from "./observations.js";
import { ScheduleGateView, type ScheduleGate } from "./schedule-gate.js";
import type { ReminderDeliveries } from "./reminder-deliveries.js";

const identifier = PlanRefSchema.shape.planId;
const workbench = { plugin: "automations", exposable: false, defaultExposed: false } as const;
export const planDescriptors = {
  automationState: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.automationState",
    scope: "read",
    input: z.strictObject({}),
    output: ScheduleGateView,
    title: "查看自动运行状态",
    description: "读取当前 Vault 的自动运行开关与修订。",
    risk: "normal",
  }),
  setAutomationState: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.setAutomationState",
    scope: "write",
    idempotency: "durable",
    input: z.strictObject({ paused: z.boolean(), expectedRevision: identifier }),
    output: ScheduleGateView,
    title: "暂停或恢复自动运行",
    description: "更新当前 Vault 的自动触发开关。",
    risk: "high",
  }),
  summary: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.summary",
    scope: "read",
    input: z.strictObject({}),
    output: PlanHomeSummary,
    title: "计划摘要",
    description: "读取各来源的启用、受阻和最近安排。",
    risk: "normal",
  }),
  recoverEffect: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.recoverEffect",
    scope: "write",
    input: PlanOccurrenceLinkSchema.extend({ effectId: identifier }),
    output: PlanOccurrenceSchema,
    title: "核实或重试原效果",
    description: "按原发生和效果身份处理一项可恢复的效果。",
    risk: "high",
  }),
  submit: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.submit",
    scope: "write",
    idempotency: "durable",
    input: PlanWriteSchema,
    output: PlanWriteResultSchema,
    title: "修改计划",
    description: "以同一个意图 ID 和意图键提交计划修订。",
    risk: "high",
  }),
  observationCreate: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.createObservation",
    scope: "write",
    idempotency: "durable",
    input: ObservationInput,
    output: PlanSummarySchema,
    title: "建立状态观察",
    description: "按间隔核对任务或会话，在条件满足时递送结果。",
    risk: "high",
  }),
  observationRead: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.readObservation",
    scope: "read",
    input: PlanRefSchema.pick({ planId: true }),
    output: ObservationEditView.nullable(),
    title: "查看观察配置",
    description: "返回当前的观察对象、触发条件和递送方式。",
    risk: "normal",
  }),
  observationUpdate: defineCapabilityDescriptor({
    ...workbench,
    name: "automations.plans.updateObservation",
    scope: "write",
    idempotency: "durable",
    input: ObservationUpdateInput,
    output: PlanSummarySchema,
    title: "修改状态观察",
    description: "使用原观察计划及其修订更新配置。",
    risk: "high",
  }),
};

type Rule = ReturnType<AutomationsService["rule"]>;
type CatalogueDeps = {
  rules: AutomationsService;
  activeRules(): Rule[];
  observations: ObservationPlans;
  periodic: PeriodicPlans;
  focus?: FocusDeadlinePlans;
  now(): Date;
  zone(): string;
  activations(): ActivationRecord[];
  reminders: ReminderDeliveries | undefined;
  gate: ScheduleGate;
  scheduleChanged(): void;
  deleteRule(ruleId: string, expectedVersion: string, assertCurrent: () => void): Promise<void>;
};

function asInstant(value: string): string {
  return new Date(value).toISOString();
}

function latestActivation(rows: ActivationRecord[]): Map<string, ActivationRecord> {
  const result = new Map<string, ActivationRecord>();
  for (const row of rows) {
    const current = result.get(row.ruleId);
    if (!current || row.startedAt > current.startedAt || (row.startedAt === current.startedAt && row.activationId > current.activationId)) result.set(row.ruleId, row);
  }
  return result;
}

function occurrenceSummary(row: ActivationRecord): PlanSummary["lastOccurrence"] {
  const status = row.summary && "state" in row.summary ? row.summary.state : undefined;
  let state: NonNullable<PlanSummary["lastOccurrence"]>["state"];
  switch (status) {
    case "unknown":
      state = "unknown";
      break;
    case "cancelled":
      state = "cancelled";
      break;
    case "failed":
      state = "failed";
      break;
    case "succeeded":
    case "completed":
      state = "completed";
      break;
    case "running":
      state = "running";
      break;
    default:
      state = row.summary && "processed" in row.summary ? "completed" : "accepted";
  }
  return { occurrenceId: row.activationId, at: asInstant(row.startedAt), state };
}

function rulePlan(rule: Rule, api: HuhuApi, deps: CatalogueDeps, now: Date, recent?: ActivationRecord): PlanSummary {
  const { data, id: planId, version: revision } = rule;
  const object = { kind: "automation-rule", id: planId };
  let availability: PlanSummary["availability"] =
    api.vault.files.readOnly || rule.readOnly ? { state: "blocked", reason: "read-only" } : hasLegacyTerminalEnvironment(data.action) ? { state: "blocked", reason: "credentials-unavailable" } : { state: "ready" };
  const readOnly = api.vault.files.readOnly || rule.readOnly;
  const { cron: expression } = data.trigger;
  let nextAt: string | null = null;
  if (data.enabled && availability.state === "ready") {
    try {
      nextAt = nextRuns(expression, deps.zone(), 1, now)[0] ?? null;
    } catch {
      availability = { state: "blocked", reason: "domain-conflict", detail: "定时设置无效" };
    }
  }
  const actions: PlanSummary["actions"] = [];
  if (!readOnly) {
    actions.push("reschedule", "delete");
    if (data.enabled) actions.push("pause");
    else if (availability.state === "ready") actions.push("resume");
  }
  const action = data.action;
  return {
    planId,
    revision,
    title: data.title,
    source: { plugin: "automations", object },
    owner: { scope: "vault", vaultId: api.vault.vaultId },
    action: { capability: "automations.runNow", object, summary: action.kind === "terminal" ? "运行终端命令" : "递送提醒" },
    intent: data.enabled ? "enabled" : "paused",
    availability,
    trigger: { kind: "cron", expression },
    nextAt,
    createdAt: asInstant(data.createdAt),
    updatedAt: asInstant(data.updatedAt),
    lastOccurrence: recent ? occurrenceSummary(recent) : null,
    actions,
  };
}

async function changeRule(rule: Rule, change: PlanWrite, deps: CatalogueDeps, api: HuhuApi, assertCurrent: () => void): Promise<PlanSummary> {
  const { planId, expectedRevision } = change;
  if (rule.readOnly) throw errors.invalidInput("该规则由较新版本的 Huhu 创建，只读");
  if (rule.version !== expectedRevision) throw errors.versionConflict(rule.version);
  const summary = (value: Rule) => rulePlan(value, api, deps, deps.now(), latestActivation(deps.activations()).get(planId));
  switch (change.change) {
    case "reschedule": {
      if (change.trigger.kind !== "cron") throw errors.invalidInput("自动化规则需要 Cron 触发设置");
      const { expression: cron } = change.trigger;
      try {
        validateSchedule(cron, deps.zone());
      } catch (error) {
        throw errors.invalidInput(error instanceof Error ? error.message : "定时设置无效");
      }
      const trigger = { preset: "custom", cron };
      return summary(await deps.rules.update(planId, expectedRevision, { trigger }, undefined, assertCurrent));
    }
    case "set-intent":
      return summary(await deps.rules.setEnabled(planId, change.intent === "enabled", undefined, expectedRevision, assertCurrent));
    case "delete": {
      const deleted = summary(rule);
      await deps.deleteRule(planId, expectedRevision, assertCurrent);
      return { ...deleted, intent: "deleted", nextAt: null, actions: [] };
    }
    case "run-now":
      throw errors.invalidInput("请使用规则的手动运行入口");
  }
}

export function registerPlanCatalogue(api: HuhuApi, deps: CatalogueDeps): void {
  function withAvailableSchedule(plan: PlanSummary | null): PlanSummary | null {
    if (plan?.nextAt && (deps.gate.view().paused || (plan.trigger.kind === "once" && !deps.gate.allows(plan.nextAt)))) {
      return { ...plan, nextAt: null };
    }
    return plan;
  }

  api.defineCapability(
    bindCapability(planDescriptors.automationState, ({ caller, signal }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("查看自动运行状态");
      signal.throwIfAborted();
      return deps.gate.view();
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.setAutomationState, ({ caller, signal }, { paused, expectedRevision }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("修改自动运行状态");
      return deps.rules.withRuleConfiguration(async () => {
        const before = deps.gate.view().revision;
        const state = await deps.gate.set(paused, expectedRevision, signal);
        if (before !== state.revision) deps.scheduleChanged();
        return state;
      });
    }),
  );

  api.defineCapability(
    bindCapability(planDescriptors.summary, ({ caller, signal }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("查看工作台计划摘要");
      signal.throwIfAborted();
      return summarizePlans([...deps.activeRules().map((rule) => rulePlan(rule, api, deps, deps.now())), ...deps.observations.list(), ...deps.periodic.list(), ...(deps.focus?.list() ?? [])].map((plan) => withAvailableSchedule(plan)!));
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.recoverEffect, ({ caller, signal }, { effectId, ...link }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("处理工作台发生效果");
      if (!deps.reminders) throw errors.pluginDisabled("automations");
      return deps.reminders.recoverEffect(link, effectId, signal);
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.observationCreate, (context, input) => {
      if (!context.parentOperationId || context.intentKey !== input.intentId) throw errors.invalidInput("建立观察需要与意图 ID 相同的持久意图键");
      return deps.observations.create(input, context.signal);
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.observationRead, (context, { planId }) => {
      context.signal.throwIfAborted();
      return deps.observations.configuration(planId);
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.observationUpdate, (context, input) => {
      if (!context.parentOperationId || context.intentKey !== input.intentId) throw errors.invalidInput("修改观察需要与意图 ID 相同的持久意图键");
      return deps.observations.update(input, context.signal);
    }),
  );
  api.defineCapability(
    bindCapability(planDescriptors.submit, async (context, change) => {
      const { intentId, planId } = change;
      const operationId = context.parentOperationId;
      const assertCurrent = () => context.signal.throwIfAborted();
      try {
        if (!operationId || context.intentKey !== intentId) throw errors.invalidInput("计划写入需要与意图 ID 相同的持久意图键");
        assertCurrent();
        api.vault.files.assertWritable();
        const rule = deps.activeRules().find(({ id }) => id === planId);
        const periodic = deps.periodic.read(planId);
        if (periodic?.source.plugin === "notes" && context.caller !== "desktop") throw errors.permissionDenied("管理知识计划");
        const plan = rule
          ? await changeRule(rule, change, deps, api, assertCurrent)
          : periodic
            ? await deps.periodic.change(change, context.signal)
            : deps.observations.read(planId)
              ? await deps.observations.change(change, context.signal)
              : deps.focus?.read(planId)
                ? await deps.focus.change(change, context.signal)
                : null;
        if (!plan) throw errors.notFound("原计划不可用");
        return { outcome: "completed", intentId, operationId, plan } as const;
      } catch (error) {
        if (isHuhuError(error) && (error.code === "INVALID_INPUT" || error.code === "NOT_FOUND" || error.code === "VERSION_CONFLICT" || error.code === "READ_ONLY_VAULT" || error.code === "PERMISSION_DENIED"))
          return { outcome: "not-accepted", error: error.toJSON() } as const;
        if (operationId && isHuhuError(error) && error.code === "WRITE_PARTIAL" && error.details?.["state"] === "needs_attention") {
          return { outcome: "unknown", intentId, operationId, occurrence: null } as const;
        }
        throw error;
      }
    }),
  );
}
