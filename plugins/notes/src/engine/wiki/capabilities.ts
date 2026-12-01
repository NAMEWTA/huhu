import { HuhuError, KNOWLEDGE_CAPABILITY_CONTRACTS as contracts, PERIODIC_PLANS_SERVICE, errors, type PeriodicPlanControl } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor as descriptor, durableExternal, type HuhuApi } from "@huhu/kernel";
import { wikiActivity, wikiPages } from "../../shared/wiki.js";
import type { WikiCompiler } from "./compiler.js";
import type { WikiReader } from "./read.js";
import { restoreWiki } from "./restore.js";

export const wikiPlanId = "knowledge-compile";
const tool = { plugin: "notes", exposable: true, defaultExposed: false, scope: "read", risk: "normal" } as const;
const compile = descriptor({
  ...tool,
  ...contracts["wiki.compile"],
  ...durableExternal,
  name: "wiki.compile",
  desktopOnly: true,
  exposable: false,
  scope: "execute",
  risk: "high",
  title: "编译 Wiki",
  description: "以当前获准的 Vault 文本创建一次有预算的 Wiki 构建。需要知识模型；通过自动化中心取消。",
});
const status = descriptor({
  ...tool,
  ...contracts["wiki.status"],
  name: "wiki.status",
  title: "查看 Wiki 构建",
  description: "读取当前集合的最近尝试、最后成功构建和覆盖范围。",
});
const pages = descriptor({
  ...tool,
  ...wikiPages,
  name: "wiki.pages",
  title: "查看 Wiki 目录",
  description: "列出当前授权集合发布的页面，返回精确修订和新鲜度。",
});
const lint = descriptor({
  ...tool,
  ...contracts["wiki.lint"],
  name: "wiki.lint",
  title: "检查 Wiki",
  description: "检查已发布页面的结构、链接和精确证据修订。",
});
const diff = descriptor({
  ...tool,
  ...contracts["wiki.diff"],
  name: "wiki.diff",
  title: "比较 Wiki 修订",
  description: "比较两个获准的页面修订；所有者可查看人工覆盖的三方差异。",
});

const history = descriptor({
  ...tool,
  ...contracts["wiki.history"],
  name: "wiki.history",
  title: "查看 Wiki 版本",
  description: "列出当前有权读取的页面版本与发布原因。",
});
const restore = descriptor({
  ...tool,
  ...contracts["wiki.restore"],
  ...durableExternal,
  name: "wiki.restore",
  desktopOnly: true,
  exposable: false,
  scope: "write",
  risk: "high",
  title: "恢复 Wiki 版本",
  description: "重新核对历史生成区的来源与授权，并保留现有人工区，发布新修订。",
});
const activity = descriptor({
  ...tool,
  ...wikiActivity,
  name: "wiki.activity",
  desktopOnly: true,
  exposable: false,
  title: "查看 Wiki 构建阶段",
  description: "读取当前进程的 Wiki 构建阶段、模型调用次数及已计费 token。",
});
export const wikiDescriptors = [compile, status, pages, lint, diff, history, restore, activity];

export function registerWiki(api: HuhuApi, compiler: WikiCompiler, reader: WikiReader) {
  api.defineCapability(
    bindCapability(compile, async (ctx, input) => {
      compiler.collection(input.scope ?? {}, input.collectionId);
      if (!compiler.model.configured()) {
        await compiler.markBlocked(input.scope ?? {}, input.collectionId);
        throw new HuhuError("PROVIDER_UNAUTHENTICATED", "尚未配置知识模型", { details: { reason: "MODEL_UNAVAILABLE" } });
      }
      const scheduler = api.service<PeriodicPlanControl>(PERIODIC_PLANS_SERVICE);
      if (!scheduler) throw errors.pluginDisabled("automations");
      await scheduler.importSource("notes");
      const plan = scheduler.read(wikiPlanId);
      if (!plan || plan.intent === "deleted") throw errors.notFound("Wiki 构建计划");
      const run = await scheduler.runManual(plan, ctx.intentKey ?? ctx.idempotencyKey ?? ctx.requestId, JSON.parse(JSON.stringify(input)), ctx.signal);
      return { operationId: ctx.parentOperationId ?? ctx.requestId, state: "pending" as const, runId: run.occurrenceId.replace(/^periodic-/, "job-"), occurrenceId: run.occurrenceId };
    }),
  );
  api.defineCapability(
    bindCapability(activity, (ctx, input) => {
      if (ctx.caller !== "desktop") throw errors.notFound("资料不存在或不可访问");
      return compiler.activity(input.scope ?? {});
    }),
  );
  api.defineCapability(bindCapability(status, (ctx, input) => reader.status(ctx, input)));
  api.defineCapability(bindCapability(pages, (ctx, input) => reader.pages(ctx, input)));
  api.defineCapability(bindCapability(lint, (ctx, input) => reader.lint(ctx, input)));
  api.defineCapability(bindCapability(diff, (ctx, input) => reader.diff(ctx, input)));
  api.defineCapability(bindCapability(history, (ctx, input) => reader.history(ctx, input)));
  api.defineCapability(bindCapability(restore, (ctx, input) => restoreWiki(reader.store, ctx, input)));
}
