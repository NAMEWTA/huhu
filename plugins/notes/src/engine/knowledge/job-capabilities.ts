import { KNOWLEDGE_CAPABILITY_CONTRACTS as contracts } from "@huhu/contracts";
import { defineCapabilityDescriptor as describe, durableExternal } from "@huhu/kernel";

const namespace = { plugin: "notes", defaultExposed: false, exposable: false, desktopOnly: true } as const;
export const list = describe({
  ...namespace,
  ...contracts["knowledge.jobs.list"],
  name: "knowledge.jobs.list",
  scope: "read",
  risk: "normal",
  title: "查看知识任务",
  description: "按范围读取自动化中心的知识发生。",
});
export const read = describe({
  ...namespace,
  ...contracts["knowledge.jobs.read"],
  name: "knowledge.jobs.read",
  scope: "read",
  risk: "normal",
  title: "读取知识任务",
  description: "读取同一自动化发生的当前状态。",
});
export const run = describe({
  ...namespace,
  ...durableExternal,
  ...contracts["knowledge.jobs.run"],
  name: "knowledge.jobs.run",
  scope: "execute",
  risk: "high",
  title: "立即处理知识",
  description: "创建一次有预算的手动发生，可在当前计划暂停时执行。",
});
export const cancel = describe({
  ...namespace,
  ...durableExternal,
  ...contracts["knowledge.jobs.cancel"],
  name: "knowledge.jobs.cancel",
  scope: "write",
  risk: "high",
  title: "取消知识任务",
  description: "取消原自动化发生及正在执行的文本索引重建或模型请求。",
});
export const plan = describe({
  ...namespace,
  ...contracts["knowledge.jobs.plan"],
  name: "knowledge.jobs.plan",
  scope: "read",
  risk: "normal",
  title: "查看知识计划",
  description: "显示内置计划、下次检查及最近完整归档时间。",
});
export const knowledgeJobDescriptors = [list, read, run, cancel, plan];
