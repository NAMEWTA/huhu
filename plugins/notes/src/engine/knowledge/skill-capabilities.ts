import { KNOWLEDGE_CAPABILITY_CONTRACTS as contracts } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor as describe, durableExternal, type HuhuApi } from "@huhu/kernel";
import type { KnowledgeSkills } from "./skills.js";

const exposed = { plugin: "notes", exposable: true, defaultExposed: false } as const;
const read = { ...exposed, scope: "read", risk: "normal" } as const;
const write = { ...exposed, ...durableExternal, scope: "write", risk: "high", individualExposure: true } as const;
const owner = { ...write, exposable: false, desktopOnly: true } as const;

const definitions = {
  propose: describe({
    ...write,
    ...contracts["memory.skills.propose"],
    name: "memory.skills.propose",
    title: "提交技能草案",
    description: "从有证据的经验建立私有待审草案。使用稳定意图键。需要人工审核才能生效。",
  }),
  update: describe({
    ...owner,
    ...contracts["memory.skills.update"],
    name: "memory.skills.update",
    title: "编辑技能草案",
    description: "按草案当前 hash 和修订保存，保持已批准版本。",
  }),
  review: describe({
    ...owner,
    ...contracts["memory.skills.review"],
    name: "memory.skills.review",
    title: "审核技能版本",
    description: "批准或拒绝准确草案 hash，或启用、停用、撤销已批准版本。",
  }),
  list: describe({
    ...read,
    ...contracts["memory.skills.list"],
    name: "memory.skills.list",
    title: "发现可用技能",
    description: "外部主体只发现当前授权的生效版本。使用版本化能力读取；由外部 Harness 决定是否加载。",
  }),
  read: describe({
    ...read,
    ...contracts["memory.skills.read"],
    name: "memory.skills.read",
    title: "读取技能版本",
    description: "读取获准的固定版本及其 hash。桌面所有者可单独查看待审草案。",
  }),
  export: describe({
    ...read,
    ...contracts["memory.skills.export"],
    name: "memory.skills.export",
    title: "导出获准技能",
    description: "按固定版本和 hash 返回 Agent Skills 文件。要求来源的导出许可，并检查私人原句、引用和凭据。",
    risk: "high",
    individualExposure: true,
  }),
};
export const knowledgeSkillDescriptors = Object.values(definitions);

export function registerKnowledgeSkills(api: HuhuApi, skills: KnowledgeSkills) {
  api.defineCapability(bindCapability(definitions.propose, (ctx, input) => skills.propose(ctx, input)));
  api.defineCapability(bindCapability(definitions.update, (ctx, input) => skills.update(ctx, input)));
  api.defineCapability(bindCapability(definitions.review, (ctx, input) => skills.review(ctx, input)));
  api.defineCapability(bindCapability(definitions.list, (ctx, input) => skills.list(ctx, input)));
  api.defineCapability(bindCapability(definitions.read, (ctx, input) => skills.read(ctx, input)));
  api.defineCapability(bindCapability(definitions.export, (ctx, input) => skills.export(ctx, input)));
}
