import { KNOWLEDGE_CAPABILITY_CONTRACTS as contracts } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor as describe, durableExternal, type HuhuApi } from "@huhu/kernel";
import type { KnowledgeIngestion } from "./ingestion.js";
import { KnowledgeSessions } from "./sessions.js";

const read = { plugin: "notes", scope: "read", risk: "normal", exposable: true, defaultExposed: false } as const;
const write = { ...read, ...durableExternal, scope: "write", risk: "high", individualExposure: true } as const;
const list = describe({
  ...read,
  ...contracts["knowledge.sources.list"],
  name: "knowledge.sources.list",
  title: "列出获准知识来源",
  description: "按范围列出来源、用途和摄入断点。结果不含来源正文。",
});
const configure = describe({
  ...write,
  ...contracts["knowledge.sources.configure"],
  name: "knowledge.sources.configure",
  title: "配置知识来源",
  description: "桌面所有者选定来源，按配置修订设置用途、留存和提取方式。",
  exposable: false,
  desktopOnly: true,
});
const ingest = describe({
  ...write,
  ...contracts["knowledge.sources.ingest"],
  name: "knowledge.sources.ingest",
  title: "摄入知识证据",
  description: "从登记端读取一页或提交规范化外部片段，返回准入计数和断点。需要稳定意图键。",
});
const search = describe({
  ...read,
  ...contracts["knowledge.sessions.search"],
  name: "knowledge.sessions.search",
  title: "查找获准历史会话",
  description: "浏览已登记来源，或在获准历史中查找文本。可按来源、会话和游标缩小范围，不请求模型。",
});
const readSession = describe({
  ...read,
  ...contracts["knowledge.sessions.read"],
  name: "knowledge.sessions.read",
  title: "读取获准历史片段",
  description: "按来源、会话及事件锚点读取有限窗口。返回准确修订、缺源状态和续读游标，不请求模型。",
});

export const knowledgeIngestionDescriptors = [list, configure, ingest, search, readSession];

export function registerKnowledgeIngestion(api: HuhuApi, ingestion: KnowledgeIngestion) {
  const sessions = new KnowledgeSessions(ingestion);
  api.defineCapability(bindCapability(list, (ctx, input) => sessions.list(ctx, input)));
  api.defineCapability(bindCapability(configure, (ctx, input) => ingestion.configure(ctx, input)));
  api.defineCapability(bindCapability(ingest, (ctx, input) => ingestion.ingest(ctx, input)));
  api.defineCapability(bindCapability(search, (ctx, input) => sessions.search(ctx, input)));
  api.defineCapability(bindCapability(readSession, (ctx, input) => sessions.read(ctx, input)));
}
