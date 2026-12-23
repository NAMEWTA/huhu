import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  errors,
  PlanDetailSchema,
  type ActionDefinition,
  type AutomationPlanHost,
} from "@huhu/contracts";
import {
  AutomationCheckpoints,
  automationIntentId,
  bindCapability,
  defineCapabilityDescriptor,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { z } from "zod";
import { ForwardRevision } from "../shared/forwarding.js";
import type { ForwardRules } from "./forward-rules.js";
import type { ForwardRuns } from "./forward-runs.js";

const actionId = DOMAIN_AUTOMATION_ACTIONS.forward;
const targetKind = "ssh-forward-recovery";
const action: ActionDefinition = {
  actionId,
  version: "1",
  title: "恢复 SSH 隧道",
  description: "仅按已批准的原规则和路由恢复中断的 SSH 隧道",
  triggers: ["interval"],
  fields: [
    {
      path: "trigger.every",
      kind: "number",
      label: "重连间隔",
      required: true,
      nullable: false,
      min: 30,
      max: 3600,
      step: 1,
    },
  ],
  selectors: [{ selectorId: "rule", kind: targetKind, label: "已批准的断线恢复规则" }],
  targetSelectorId: "rule",
  missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
  operations: ["update", "pause", "resume", "delete"],
  workbenchUse: "desktop",
  externalUse: "none",
  overlap: "skip",
  redeliver: "never",
};

export const forwardPlanDescriptor = defineCapabilityDescriptor({
  plugin: "ssh",
  name: "ssh.forwarding.plan.configure",
  title: "安排 SSH 隧道的断线恢复",
  description: "按原批准和固定规则版本恢复已中断的隧道。",
  scope: "write",
  risk: "normal",
  exposable: false,
  defaultExposed: false,
  desktopOnly: true,
  input: ForwardRevision.extend({ everySeconds: z.int().min(30).max(3600).optional() }),
  output: PlanDetailSchema,
});

function targetFor(id: string, expectedRevision: string) {
  return { kind: targetKind, id: JSON.stringify([id, expectedRevision]) };
}
function binding(id: string): z.infer<typeof ForwardRevision> {
  try {
    const [ruleId, expectedRevision] = z.tuple([z.string(), z.string()]).parse(JSON.parse(id));
    return ForwardRevision.parse({ id: ruleId, expectedRevision });
  } catch {
    throw errors.notFound("SSH 隧道规则");
  }
}

export class ForwardPlans {
  private host?: AutomationPlanHost;

  constructor(
    api: HuhuApi,
    private readonly rules: ForwardRules,
    private readonly runs: ForwardRuns,
  ) {
    const checkpoints = new AutomationCheckpoints(api.vault, "ssh-forward");
    api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) => {
      host.registerAction(action, {
        verifyObject: (_, target) => {
          try {
            return this.rules.require(binding(target.id)).resume ? "allowed" : "not-owned";
          } catch {
            return "not-owned";
          }
        },
        validatePlan: ({ trigger }) =>
          trigger.kind === "interval" && trigger.unit === "seconds"
            ? []
            : [{ path: "trigger.unit", reason: "fixed", message: "恢复间隔按秒计算" }],
        availability: ({ target }) => {
          try {
            const rule = this.rules.require(binding(target.id));
            return rule.resume ? { state: "ready" } : { state: "blocked", reason: "domain-conflict" };
          } catch {
            return { state: "blocked", reason: "target-unavailable" };
          }
        },
        preflight: async ({ target }) => {
          const { id } = binding(target.id);
          const current = this.runs.list().find(({ ruleId }) => ruleId === id);
          return current?.state === "interrupted"
            ? { kind: "ready", safeSummary: "原 SSH 隧道已中断" }
            : { kind: "skipped", reason: "forward-not-interrupted" };
        },
        execute: async ({ target }, context) =>
          checkpoints.run(context, async () => {
            context.assertAdmissible();
            const rule = binding(target.id);
            const resumed = await this.runs.resumeScheduled(rule, context.signal);
            return {
              state: resumed ? "completed" : "failed",
              operationRef: context.occurrence.operationRef,
              domainRef: { kind: "ssh-forward", id: rule.id },
              safeSummary: resumed ? "已恢复原 SSH 隧道" : "原 SSH 隧道仍未恢复",
            };
          }),
        inspect: async (ref) => checkpoints.inspect(ref),
      });
      this.host = host;
      return () => {
        if (this.host === host) delete this.host;
      };
    });
    api.defineCapability(bindCapability(forwardPlanDescriptor, (context, input) => this.configure(input, context)));
  }

  private async configure(
    { everySeconds, ...input }: z.output<typeof forwardPlanDescriptor.input>,
    context: CapabilityContext,
  ) {
    if (context.caller !== "desktop") throw errors.permissionDenied("SSH 隧道自动恢复计划");
    const rule = this.rules.require(input);
    if (!rule.resume) throw errors.invalidInput("请先启用规则的断线恢复");
    const host = this.host;
    if (!host) throw errors.pluginDisabled("automations");
    const target = targetFor(rule.id, rule.revision);
    const current = host.userPlan(actionId, target)?.detail;
    if (current && everySeconds === undefined) return current;
    const intentId = automationIntentId(context.intentKey ?? context.idempotencyKey ?? context.requestId);
    const result = current
      ? await host.updateUser(
          {
            planId: current.planId,
            expectedRevision: current.revision,
            intentId,
            patch: { "trigger.every": everySeconds! },
          },
          context,
          { expectedTarget: target },
        )
      : await host.createUser(
          {
            actionId,
            target,
            trigger: { kind: "interval", unit: "seconds", every: everySeconds ?? 60 },
            params: {},
            intent: "enabled",
            intentId,
          },
          context,
        );
    if (result.outcome !== "completed") throw errors.invalidInput("SSH 隧道恢复计划未保存", result);
    const saved = host.userPlan(actionId, target)?.detail;
    if (!saved) throw errors.notFound("SSH 隧道恢复计划");
    return saved;
  }
}
