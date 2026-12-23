import {
  TaskAutomationScanInputSchema,
  AUTOMATIONS_HOST_SERVICE,
  DEFAULT_TASK_AUTOMATION_DEFINITION,
  TASK_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_NOTIFICATION_SERVICE,
  TASK_AUTOMATION_SELECTION_SERVICE,
  errors,
  isHuhuError,
  type ActionDefinition,
  type AutomationPlanHost,
  type BuiltinPlanDefinition,
  type PlanField,
  type PlanMissedPolicy,
  type PlanParams,
  type ScopedAutomationHandlers,
  type TaskAutomationNotificationService,
  type TaskAutomationSelectionService,
  type TaskDto,
  type VerifyAutomationObject,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { TaskAutomationRuns } from "./automation-runs.js";
import type { TasksService } from "./service.js";

const actionIds = TASK_AUTOMATION_ACTIONS;
const allTriggers = ["once", "interval", "calendar", "cron"] as const;
const taskSelector = { selectorId: "task", kind: "task", label: "任务" };
const vaultSelector = { selectorId: "vault", kind: "vault", label: "当前资料库" };
const skip = { kind: "skip" } as const satisfies PlanMissedPolicy;
const catchUp = { kind: "latest-within-grace", graceMinutes: 30 } as const satisfies PlanMissedPolicy;
const optional = { required: false, nullable: false };
const text = (path: string, label: string, defaultValue?: string): PlanField => ({
  path: `params.${path}`,
  kind: "text",
  label,
  ...optional,
  ...(defaultValue !== undefined && { defaultValue }),
});
const toggle = (path: string, label: string): PlanField => ({
  path: `params.${path}`,
  kind: "boolean",
  label,
  ...optional,
  defaultValue: true,
});
const windowKinds = ["today", "week", "month", "next-seven-days", "custom"] as const;
const scanFields: PlanField[] = [
  text("tags", "全部匹配的标签（用逗号分隔）", ""),
  text("instructions", "补充指令", ""),
  {
    path: "params.maxConcurrent",
    kind: "number",
    label: "同时派遣上限",
    ...optional,
    min: 1,
    max: 4,
    step: 1,
    defaultValue: 1,
  },
  {
    path: "params.window.kind",
    kind: "enum",
    label: "任务派遣窗口",
    ...optional,
    choices: windowKinds.map((value, index) => ({
      value,
      label: ["今天", "本周", "本月", "未来七天", "自定义"][index]!,
    })),
  },
  { path: "params.window.start", kind: "instant", label: "窗口开始", ...optional },
  { path: "params.window.end", kind: "instant", label: "窗口结束", ...optional },
  toggle("includeOverdue", "包括已到期任务"),
  toggle("includeUnscheduled", "包括未设派遣时间的任务"),
];

const action = (
  id: string,
  title: string,
  target: typeof taskSelector,
  options: Partial<ActionDefinition> = {},
): ActionDefinition => ({
  actionId: id,
  version: "1",
  title,
  description: title,
  triggers: ["once"],
  fields: [],
  selectors: [target],
  targetSelectorId: target.selectorId,
  missed: { allowed: [skip], default: skip },
  overlap: "skip",
  redeliver: "idempotent",
  externalUse: "write",
  operations: ["update", "pause", "resume", "delete"],
  ...options,
});

const scan = action(actionIds.scan, "扫描可派遣的 Agent 任务", vaultSelector, {
  triggers: [...allTriggers],
  fields: scanFields,
  missed: { allowed: [catchUp], default: catchUp },
  overlap: "coalesce",
  operations: ["update", "pause", "resume", "runNow", "delete"],
});
const template = action(actionIds.template, "从任务模板派遣", vaultSelector, {
  triggers: [...allTriggers],
  selectors: [vaultSelector, taskSelector],
  fields: [
    {
      path: "params.template",
      kind: "object",
      label: "Agent 任务模板",
      selectorId: taskSelector.selectorId,
      required: true,
      nullable: false,
    },
  ],
  missed: { allowed: [catchUp], default: catchUp },
  overlap: "coalesce",
  operations: ["update", "pause", "resume", "runNow", "delete"],
});
const remind = action(actionIds.reminder, "任务提醒", taskSelector, { triggers: ["once", "calendar"] });
const followUp = action(actionIds.followUp, "任务跟进派遣", taskSelector);

const defaultScan: BuiltinPlanDefinition = {
  definitionId: DEFAULT_TASK_AUTOMATION_DEFINITION,
  actionId: scan.actionId,
  version: "1",
  instanceScope: "vault",
  deviceOwner: true,
  defaults: {
    trigger: { kind: "interval", every: 15, unit: "minutes" },
    params: { tags: "", instructions: "", maxConcurrent: 1, includeOverdue: true, includeUnscheduled: true },
  },
  fixed: { "trigger.unit": { reason: "默认扫描以分钟计算", value: "minutes" } },
  overridable: ["trigger.every"],
  overrideChoices: { "trigger.every": [15, 30, 60].map((value) => ({ value, label: `${value} 分钟` })) },
  operations: ["update", "pause", "resume", "runNow", "restoreDefaults"],
};

const windowParams = z.strictObject({
  kind: z.enum(windowKinds),
  start: z.iso.datetime().optional(),
  end: z.iso.datetime().optional(),
});
const scanParams = z.strictObject({
  tags: z.string().max(4096).default(""),
  instructions: z.string().max(20_000).default(""),
  maxConcurrent: z.int().min(1).max(4).default(1),
  includeOverdue: z.boolean().default(true),
  includeUnscheduled: z.boolean().default(true),
  window: windowParams.optional(),
});
const templateRef = z.strictObject({ template: z.strictObject({ kind: z.literal("task"), id: z.string().min(1) }) });
function scanInput(raw: PlanParams) {
  const { window, tags, instructions, ...settings } = scanParams.parse(raw);
  const filter = TaskAutomationScanInputSchema.parse({
    ...settings,
    source: "tasks",
    tags: tags
      .split(/[,，]/u)
      .map((tag) => tag.trim())
      .filter(Boolean),
    ...(window && { window: window.kind === "custom" ? window : { kind: window.kind } }),
  });
  return { filter, instructions };
}

const skipped = (reason: string) => ({ kind: "skipped", reason }) as const;
const ready = (safeSummary: string) => ({ kind: "ready", safeSummary }) as const;
const unknownReceipt = (reason: string) => ({ kind: "unknown", reason }) as const;

export function registerTaskAutomationPlans(api: HuhuApi, tasks: TasksService, runs: TaskAutomationRuns): void {
  const getTask = (id: string): TaskDto | null => {
    try {
      return tasks.read(id);
    } catch (error) {
      if (isHuhuError(error) && error.code === "NOT_FOUND") return null;
      throw error;
    }
  };
  const scanner = () => api.service<TaskAutomationSelectionService>(TASK_AUTOMATION_SELECTION_SERVICE);
  const notifications = () => api.service<TaskAutomationNotificationService>(TASK_AUTOMATION_NOTIFICATION_SERVICE);
  const verify: VerifyAutomationObject = (selector, reference, principal) => {
    if (principal.vaultId !== api.vault.vaultId) return "not-owned";
    if (selector.kind === "vault") return reference.id === api.vault.vaultId ? "allowed" : "not-owned";
    // A previously verified local task may have been deleted. Preflight gives that state its own result.
    if (!reference.id.startsWith("task-")) return "invalid";
    if (
      principal.permissions.some(
        (permission) => permission === "createUser" || permission === "preview" || permission === "update",
      ) &&
      !getTask(reference.id)
    )
      return "not-owned";
    return "allowed";
  };

  const eligibleTask = (taskId: string, agentOnly = false) => {
    const task = getTask(taskId);
    if (!task) return skipped("task-deleted");
    if (task.status === "completed") return skipped("task-completed");
    if (task.readOnly || task.status !== "open" || (agentOnly && task.type !== "agent"))
      return skipped("task-unavailable");
    return ready(task.title);
  };

  const registration: Record<keyof typeof actionIds, ScopedAutomationHandlers> = {
    scan: {
      async preflight({ params }, { signal, workbenchPreview }) {
        const source = scanner();
        if (!source) return skipped("scan-unavailable");
        const { filter, instructions } = scanInput(params);
        return source.preview(filter, instructions, signal, workbenchPreview);
      },
      async execute({ params }, context) {
        const source = scanner();
        if (!source) throw errors.pluginDisabled("automations");
        return runs.submit(context, async () => {
          const { filter, instructions } = scanInput(params);
          await source.refresh();
          const selected = await source.scan(filter, instructions, context.signal);
          if (!selected.available) throw errors.pluginDisabled("tasks");
          return {
            kind: "scan",
            candidates: selected.candidates,
            skipped: selected.skipped,
            instructions,
            maxConcurrent: filter.maxConcurrent,
          };
        });
      },
      inspect: async (reference) => runs.inspect(reference),
    },
    template: {
      async preflight({ params }) {
        const {
          template: { id },
        } = templateRef.parse(params);
        const task = getTask(id);
        if (!task || task.type !== "agent" || !task.execution) return skipped("template-unavailable");
        const { spaceId, provider } = task.execution;
        const issue =
          spaceId && provider ? scanner()?.templateIssue(spaceId, provider, task.body) : "template-target-unavailable";
        return issue ? skipped(issue) : ready(task.title);
      },
      async execute({ params }, context) {
        return runs.submit(context, async () => {
          const {
            template: { id },
          } = templateRef.parse(params);
          const task = getTask(id);
          if (!task?.execution || task.type !== "agent") throw errors.notFound("任务模板");
          const { spaceId, provider } = task.execution;
          if (!spaceId || !provider || scanner()?.templateIssue(spaceId, provider, task.body))
            throw errors.invalidInput("任务模板执行配置不可用");
          return {
            kind: "template",
            task: {
              id,
              title: task.title,
              body: task.body,
              version: task.version,
              inputRevision: task.inputRevision,
              inputHash: task.inputHash,
              execution: task.execution,
            },
          };
        });
      },
      inspect: async (reference) => runs.inspect(reference),
    },
    reminder: {
      async preflight({ target }) {
        return notifications() ? eligibleTask(target.id) : skipped("notifications-unavailable");
      },
      async execute({ target }, { occurrence, assertAdmissible }) {
        const source = notifications();
        const task = getTask(target.id);
        if (!source) throw errors.pluginDisabled("automations");
        if (!task || task.status !== "open")
          return {
            state: "failed",
            operationRef: occurrence.operationRef,
            domainRef: null,
            safeSummary: "任务已完成或删除",
          };
        return source.send(occurrence, { id: task.id, title: `任务提醒：${task.title}` }, assertAdmissible);
      },
      async inspect(reference) {
        return notifications()?.inspect(reference) ?? unknownReceipt("通知状态不可用");
      },
    },
    followUp: {
      async preflight({ target }) {
        return eligibleTask(target.id, true);
      },
      async execute({ target }, context) {
        return runs.submit(context, async () => {
          const task = getTask(target.id);
          if (!task || task.status !== "open" || task.type !== "agent") throw errors.notFound("可跟进任务");
          const scheduledFor =
            context.occurrence.timing.trigger === "scheduled"
              ? context.occurrence.timing.scheduledFor
              : context.occurrence.actualAt;
          if (!scheduledFor) throw errors.invalidInput("跟进时间无效");
          return {
            kind: "follow-up",
            input: {
              taskId: task.id,
              inputRevision: task.inputRevision,
              inputHash: task.inputHash,
              scheduledFor,
              followUpId: context.occurrence.occurrenceId,
            },
          };
        });
      },
      inspect: async (reference) => runs.inspect(reference),
    },
  };

  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, async (host, binding) => {
    host.registerAction(scan, { ...registration.scan, verifyObject: verify });
    host.registerAction(template, { ...registration.template, verifyObject: verify });
    host.registerAction(remind, {
      ...registration.reminder,
      verifyObject: verify,
      validatePlan({ trigger }) {
        if (trigger.kind !== "calendar") return [];
        if (trigger.frequency === "monthly")
          return [{ path: "trigger.frequency", reason: "out-of-range", message: "任务提醒仅支持一次性、每日和每周。" }];
        if (
          trigger.frequency === "weekly" &&
          (trigger.weekdays?.length !== 1 || trigger.weekdays[0] !== new Date(trigger.startOn).getUTCDay())
        )
          return [{ path: "trigger.weekdays", reason: "out-of-range", message: "每周提醒按开始日期的星期重复。" }];
        return [];
      },
    });
    host.registerAction(followUp, { ...registration.followUp, verifyObject: verify });
    host.registerBuiltin(defaultScan);
    if (!api.vault.files.readOnly)
      await host.ensureBuiltin(defaultScan.definitionId, { kind: "vault", id: api.vault.vaultId });
    if (!binding.signal.aborted) runs.enable(binding.signal);
  });
}
