import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  isHuhuError,
  type ActionDefinition,
  type AutomationPromptSessions,
  type AutomationPlanHost,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import type { ReminderDeliveries } from "./reminder-deliveries.js";

const reminderInput = z.strictObject({
  text: z.string().trim().min(1).max(1000),
  mode: z.enum(["notification", "task", "both"]).default("notification"),
  task: z.strictObject({ kind: z.literal("task"), id: z.string().min(1) }).optional(),
});
const skip = { kind: "skip" } as const;
const reminder: ActionDefinition = {
  actionId: DOMAIN_AUTOMATION_ACTIONS.reminder,
  version: "1",
  title: "通用提醒",
  description: "在当前资料库发送通知或创建任务",
  triggers: ["once", "interval", "calendar", "cron"],
  fields: [
    { path: "params.task", label: "关联任务", kind: "object", required: false, nullable: false, selectorId: "task" },
    { path: "params.text", label: "提醒文本", kind: "text", required: true, nullable: false },
    {
      path: "params.mode",
      label: "提醒方式",
      kind: "enum",
      required: false,
      nullable: false,
      defaultValue: "notification",
      choices: [
        { value: "notification", label: "通知" },
        { value: "task", label: "创建任务" },
        { value: "both", label: "通知并创建任务" },
      ],
    },
  ],
  selectors: [
    { selectorId: "vault", kind: "vault", label: "当前资料库" },
    { selectorId: "task", kind: "task", label: "关联任务" },
  ],
  targetSelectorId: "vault",
  missed: { allowed: [skip], default: skip },
  overlap: "skip",
  redeliver: "idempotent",
  runWhenPaused: true,
  externalUse: "write",
  workbenchUse: "desktop-and-web",
  operations: ["update", "pause", "resume", "runNow", "delete"],
};

const promptInput = z.strictObject({
  prompt: z.string().trim().min(1).max(16_384),
  provider: z.enum(["claude", "codex", "pi", "agy"]),
  model: z.string().min(1).max(128).optional(),
  effort: z.string().min(1).max(32).optional(),
  fast: z.boolean().optional(),
});
const grace = { kind: "latest-within-grace", graceMinutes: 30 } as const;
const prompt: ActionDefinition = {
  ...reminder,
  actionId: DOMAIN_AUTOMATION_ACTIONS.prompt,
  title: "固定提示词",
  description: "在选择的工作区启动 Agent 会话",
  targetSelectorId: "space",
  selectors: [{ selectorId: "space", kind: "space", label: "工作区" }],
  fields: [
    { path: "params.prompt", label: "提示词", kind: "text", required: true, nullable: false, sensitive: true },
    {
      path: "params.provider",
      label: "Agent",
      kind: "enum",
      required: true,
      nullable: false,
      choices: promptInput.shape.provider.options.map((value) => ({ value, label: value })),
    },
    { path: "params.model", label: "模型", kind: "text", required: false, nullable: false },
    { path: "params.effort", label: "推理强度", kind: "text", required: false, nullable: false },
    { path: "params.fast", label: "快速模式", kind: "boolean", required: false, nullable: false },
  ],
  missed: { allowed: [grace], default: grace },
  overlap: "coalesce",
  redeliver: "never",
  runWhenPaused: false,
  workbenchUse: "desktop",
  externalUse: "none",
};

export function registerWorkbenchPlans(api: HuhuApi, deliveries: ReminderDeliveries) {
  let sessions: AutomationPromptSessions | undefined;
  api.useService<AutomationPromptSessions>("homecli.promptSessions", (service) => {
    sessions = service;
    return () => {
      if (sessions === service) sessions = undefined;
    };
  });
  const promptAvailable = (spaceId: string, provider: unknown) =>
    sessions?.hasSpace(spaceId) && typeof provider === "string" && sessions.hasProvider(provider);
  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) => {
    host.registerAction(prompt, {
      verifyObject: (_selector, target) => (sessions?.hasSpace(target.id) ? "allowed" : "not-owned"),
      validatePlan: ({ params }) =>
        promptInput.safeParse(params).success
          ? []
          : [{ path: "params.prompt", reason: "invalid", message: "请核对提示词、Agent 和模型设置" }],
      availability: ({ target, params }) =>
        promptAvailable(target.id, params["provider"])
          ? { state: "ready" }
          : { state: "blocked", reason: "target-unavailable" },
      preflight: async ({ target, params }) =>
        promptAvailable(target.id, params["provider"])
          ? { kind: "ready", safeSummary: "在已选工作区启动 Agent" }
          : { kind: "skipped", reason: "target-unavailable" },
      async execute({ target, params }, { occurrence, signal, assertAdmissible }) {
        const source = sessions;
        if (!source) throw new Error("工作区不可用");
        assertAdmissible();
        let rejected: string | undefined;
        try {
          await source.launch(target.id, promptInput.parse(params), occurrence.operationRef, signal);
        } catch (error) {
          if (
            !isHuhuError(error) ||
            !["INVALID_INPUT", "SPACE_INVALID", "AGENT_DISABLED", "AGENT_NOT_FOUND"].includes(error.code)
          )
            throw error;
          rejected = error.code;
        }
        const result = await source.inspect(occurrence.operationRef, signal);
        if (result.kind === "accepted") return result.effect;
        if (rejected && result.kind === "confirmed-not-accepted")
          return {
            state: "failed",
            reason: rejected,
            operationRef: occurrence.operationRef,
            domainRef: null,
            safeSummary: "工作区未接受启动：" + rejected,
          };
        return { state: "unknown", operationRef: occurrence.operationRef, domainRef: null, safeSummary: result.reason };
      },
      inspect: async (ref, { signal }) =>
        sessions?.inspect(ref, signal) ?? { kind: "unknown", reason: "homecli-unavailable" },
    });
    host.registerAction(reminder, {
      verifyObject: (selector, target) =>
        selector.kind === "task"
          ? deliveries.hasOpenTask(target.id)
            ? "allowed"
            : "not-owned"
          : target.id === api.vault.vaultId
            ? "allowed"
            : "not-owned",
      validatePlan: ({ params }) =>
        reminderInput.safeParse(params).success
          ? []
          : [{ path: "params.text", reason: "invalid", message: "请输入 1–1000 字的提醒和有效的提醒方式" }],
      preflight: async ({ params }) => ({ kind: "ready", safeSummary: reminderInput.parse(params).text }),
      async execute({ params }, { occurrence, assertAdmissible }) {
        const input = reminderInput.parse(params);
        return deliveries.deliverReminder(occurrence, input.text, input.mode, assertAdmissible, {
          taskId: input.task?.id,
        });
      },
      inspect: async (ref) => deliveries.reconcileReminder(ref),
    });
  });
}
