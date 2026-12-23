import type { Context } from "@huhu/cordis";
import {
  ActionDirectorySchema,
  AutomationHomeSummarySchema,
  OccurrenceDetailSchema,
  PlanCreateInputSchema,
  PlanDetailSchema,
  PlanDraftSchema,
  PlanHistoryInputSchema,
  PlanHistoryPageSchema,
  PlanListInputSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  PlanOperationInputSchema,
  PlanPreviewSchema,
  PlanRefSchema,
  PlanRestoreDefaultsInputSchema,
  PlanUpdateInputSchema,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { PlanService, type PlanServiceOptions } from "./plan-service.js";

const read = { plugin: "automations", scope: "read", exposable: true, defaultExposed: false, risk: "normal" } as const;
const write = { ...read, scope: "write", idempotency: "handler", output: PlanMutationResultSchema } as const;

export const planManagementDescriptors = {
  summary: defineCapabilityDescriptor({
    ...read,
    exposable: false,
    name: "automations.plans.summary",
    title: "计划摘要",
    description: "读取当前工作台启用和受阻的计划数及下次安排。",
    input: z.strictObject({}),
    output: AutomationHomeSummarySchema,
  }),
  actions: defineCapabilityDescriptor({
    ...read,
    exposable: false,
    name: "automations.plans.actions",
    title: "查看动作目录",
    description: "读取当前工作台可见的已登记动作与创建权限。",
    input: z.strictObject({}),
    output: ActionDirectorySchema,
  }),
  list: defineCapabilityDescriptor({
    ...read,
    name: "automations.plans.list",
    title: "列出计划",
    description: "按来源、动作或状态分页查询计划。",
    input: PlanListInputSchema,
    output: PlanListPageSchema,
  }),
  detail: defineCapabilityDescriptor({
    ...read,
    name: "automations.plans.read",
    title: "查看计划",
    description: "读取计划、字段策略及来源状态。",
    input: PlanRefSchema.pick({ planId: true }),
    output: PlanDetailSchema.nullable(),
  }),
  occurrence: defineCapabilityDescriptor({
    ...read,
    name: "automations.plans.readOccurrence",
    title: "查看计划发生",
    description: "读取一次发生及领域回执。",
    input: z.strictObject({ occurrenceId: z.string().min(1).max(256) }),
    output: OccurrenceDetailSchema.nullable(),
  }),
  history: defineCapabilityDescriptor({
    ...read,
    name: "automations.plans.history",
    title: "查看计划历史",
    description: "按时间分页查询计划发生。",
    input: PlanHistoryInputSchema,
    output: PlanHistoryPageSchema,
  }),
  preview: defineCapabilityDescriptor({
    ...read,
    name: "automations.plans.preview",
    title: "预览计划",
    description: "核对目标并查看未来时刻。",
    input: PlanDraftSchema,
    output: PlanPreviewSchema,
  }),
  createUser: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.createUser",
    title: "创建用户计划",
    description: "保存已确认的计划和执行目标。",
    input: PlanCreateInputSchema,
  }),
  update: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.update",
    title: "修改计划",
    description: "按当前修订原子提交可编辑字段。",
    input: PlanUpdateInputSchema,
  }),
  pause: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.pause",
    title: "暂停计划",
    description: "暂停当前计划的未来排期。",
    input: PlanOperationInputSchema,
  }),
  resume: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.resume",
    title: "恢复计划",
    description: "从当前时间恢复排期。",
    input: PlanOperationInputSchema,
  }),
  delete: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.delete",
    title: "删除用户计划",
    description: "结束未来排期并保留历史。",
    input: PlanOperationInputSchema,
  }),
  restoreDefaults: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.restoreDefaults",
    title: "恢复内置默认值",
    description: "清除内置计划覆盖并保留暂停状态。",
    input: PlanRestoreDefaultsInputSchema,
  }),
  runNow: defineCapabilityDescriptor({
    ...write,
    name: "automations.plans.runNow",
    scope: "execute",
    risk: "high",
    title: "立即运行计划",
    description: "按当前修订受理一次独立的手动发生。",
    input: PlanOperationInputSchema,
  }),
};

/** Core assembly used by the isolated integration fixture and the consumer cutover. */
export function applyPlanManagement(
  ctx: Context,
  api: HuhuApi,
  options?: PlanServiceOptions,
  wake?: Parameters<PlanService["provide"]>[1],
): PlanService {
  const plans = new PlanService(api.vault, options, (change) =>
    api.events.publish("entity.changed", { ...change, op: "updated" }),
  );
  ctx.effect(() => () => plans.close());
  plans.provide(api, wake);
  const descriptors = planManagementDescriptors;
  api.defineCapability(bindCapability(descriptors.summary, (caller) => plans.summary(caller)));
  api.defineCapability(bindCapability(descriptors.actions, (caller) => plans.actions(caller)));
  api.defineCapability(bindCapability(descriptors.list, (caller, input) => plans.list(caller, input)));
  api.defineCapability(bindCapability(descriptors.detail, (caller, input) => plans.read(caller, input.planId)));
  api.defineCapability(
    bindCapability(descriptors.occurrence, (caller, input) => plans.readOccurrence(caller, input.occurrenceId)),
  );
  api.defineCapability(bindCapability(descriptors.history, (caller, input) => plans.history(caller, input)));
  api.defineCapability(bindCapability(descriptors.preview, (caller, input) => plans.preview(caller, input)));
  api.defineCapability(bindCapability(descriptors.createUser, (caller, input) => plans.createUser(caller, input)));
  api.defineCapability(bindCapability(descriptors.update, (caller, input) => plans.mutate(caller, "update", input)));
  api.defineCapability(bindCapability(descriptors.pause, (caller, input) => plans.mutate(caller, "pause", input)));
  api.defineCapability(bindCapability(descriptors.resume, (caller, input) => plans.mutate(caller, "resume", input)));
  api.defineCapability(bindCapability(descriptors.delete, (caller, input) => plans.mutate(caller, "delete", input)));
  api.defineCapability(
    bindCapability(descriptors.restoreDefaults, (caller, input) => plans.mutate(caller, "restoreDefaults", input)),
  );
  api.defineCapability(bindCapability(descriptors.runNow, (caller, input) => plans.runNow(caller, input)));
  return plans;
}
