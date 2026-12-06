import type { Caller } from "@huhu/contracts";
import { defineCapabilityDescriptor } from "@huhu/kernel";
import { z } from "zod";
import { Rule, RuleVersion } from "./rule-schemas.js";

type ExternalCaller = Extract<Caller, "cli" | "mcp" | "http">;
export type GatewayPrincipalCheck = (caller: ExternalCaller, subject: string) => boolean;

const base = { plugin: "automations", exposable: true, defaultExposed: false, risk: "high" } as const;
const ruleLookup = z.object({ id: z.string(), expectedVersion: RuleVersion.optional() });

export const ruleToolDescriptors = {
  preview: defineCapabilityDescriptor({
    ...base,
    name: "automations.preview",
    scope: "read",
    risk: "normal",
    title: "预览规则",
    description: "读取所用规则版本、下次时间和当前候选。可指定必须使用的版本。",
    input: ruleLookup,
    output: z.object({ ruleVersion: z.string(), next: z.array(z.string()), tasksDisabled: z.boolean(), candidates: z.array(z.unknown()), skipped: z.array(z.unknown()) }),
  }),
  setEnabled: defineCapabilityDescriptor({
    ...base,
    name: "automations.setEnabled",
    scope: "write",
    title: "启用或停用规则",
    description: "工作台可启停规则。外部可启用提醒，或按版本停用规则并保留已受理派遣。",
    input: ruleLookup.extend({ enabled: z.boolean() }),
    output: Rule,
  }),
  delete: defineCapabilityDescriptor({
    ...base,
    name: "automations.delete",
    scope: "write",
    title: "删除规则",
    description: "外部按版本删除规则并保留已受理派遣。",
    input: ruleLookup,
    output: z.object({ ok: z.literal(true) }),
  }),
};
