import { errors, PERIODIC_PLANS_SERVICE, PlanSummarySchema, type PeriodicPlanControl, type PeriodicPlanSpec, type PeriodicRunContext, type PeriodicRunOutcome, type PlanSummary } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { ForwardRevision } from "../shared/forwarding.js";
import type { ForwardRules } from "./forward-rules.js";
import type { ForwardRuns } from "./forward-runs.js";

export const forwardPlanObject = "ssh-forward-recovery";
const planPrefix = "periodic-ssh-forward-";

export const forwardPlanDescriptor = defineCapabilityDescriptor({
  plugin: "ssh",
  name: "ssh.forwarding.plan.configure",
  title: "安排 SSH 隧道的断线恢复",
  description: "让 Automations 检查已中断的隧道。规则、原路由和停止状态仍受约束。",
  scope: "write",
  risk: "normal",
  exposable: false,
  defaultExposed: false,
  desktopOnly: true,
  input: ForwardRevision.extend({ everySeconds: z.int().min(30).max(3600).optional() }),
  output: PlanSummarySchema,
});

function binding(spec: PeriodicPlanSpec) {
  const id = spec.source.object.id;
  const expectedRevision = spec.action.object.id;
  return ForwardRevision.parse({ id, expectedRevision });
}

export class ForwardPlans {
  constructor(
    private readonly api: HuhuApi,
    private readonly rules: ForwardRules,
    private readonly runs: ForwardRuns,
  ) {
    api.defineCapability(
      bindCapability(forwardPlanDescriptor, (context, input) => {
        if (context.caller !== "desktop") throw errors.permissionDenied("SSH 隧道自动恢复计划");
        return this.configure(input, context.signal);
      }),
    );
  }

  wake(id: string) {
    const control = this.api.service<PeriodicPlanControl>(PERIODIC_PLANS_SERVICE);
    const plan = control?.inspect(planPrefix + id);
    if (plan?.intent === "enabled" && this.availability(plan).state === "ready") control?.wake(plan, plan.everySeconds * 1000);
  }

  private async configure({ everySeconds, ...binding }: z.output<typeof forwardPlanDescriptor.input>, signal: AbortSignal) {
    const rule = this.rules.require(binding);
    if (!rule.resume) throw errors.invalidInput("请先启用规则的断线恢复");
    const planId = planPrefix + rule.id;
    const control = this.api.service<PeriodicPlanControl>(PERIODIC_PLANS_SERVICE);
    if (!control) throw errors.pluginDisabled("automations");
    const earlier = control.inspect(planId);
    const object = { kind: forwardPlanObject, id: rule.id };
    const [result] = await control.configure(
      [
        {
          planId,
          expectedRevision: earlier?.revision ?? null,
          title: `SSH 隧道恢复 · ${rule.name}`,
          source: { plugin: "ssh", object },
          action: { capability: "ssh.forwarding.runs.resume", object: { ...object, id: rule.revision }, summary: "只恢复已中断且路由版本仍一致的 SSH 隧道" },
          everySeconds: everySeconds ?? earlier?.everySeconds ?? 60,
          bounds: { min: 30, max: 3600, step: 1 },
          intent: earlier?.intent === "paused" ? "paused" : "enabled",
        },
      ],
      signal,
    );
    if (!result) throw errors.notFound("SSH 隧道恢复计划");
    return result;
  }

  availability(spec: PeriodicPlanSpec): PlanSummary["availability"] {
    try {
      const rule = this.rules.require(binding(spec));
      if (!rule.resume) return { state: "blocked", reason: "domain-conflict", detail: "该规则已关闭断线恢复" };
      const run = this.runs.list().find((candidate) => candidate.ruleId === rule.id);
      return run?.state === "interrupted" ? { state: "ready" } : { state: "blocked", reason: "connection-unavailable", detail: "等待该隧道的运行连接中断，主动停止的规则保持停止" };
    } catch {
      return { state: "blocked", reason: "target-unavailable", detail: "SSH 隧道规则已修改或删除" };
    }
  }

  async run(spec: PeriodicPlanSpec, context: PeriodicRunContext): Promise<PeriodicRunOutcome | void> {
    if (!context.isCurrent() || this.availability(spec).state !== "ready") return "skipped";
    if (!(await this.runs.resumeScheduled(binding(spec), context.signal))) return "failed";
  }
}
