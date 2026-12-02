import { lstatSync } from "node:fs";
import {
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  KnowledgeCandidateBatch,
  PERIODIC_PLANS_SERVICE,
  encodeKnowledgeRef,
  decodeKnowledgeRef,
  errors,
  periodicPlanSourceService,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type PeriodicPlanControl,
  type PeriodicPlanSource,
  type PeriodicRunContext,
  type PlanOccurrence,
  type PlanSummary,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor as describe, durableExternal, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { verifyCandidates, type ExtractionMaterial } from "./admission.js";
import type { KnowledgeIngestion } from "./ingestion.js";
import { retainedFragment, sourceRecordPath } from "./ingestion-store.js";
import { DEFAULT_MANAGED_ROOTS, knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { safeKnowledgeText, scopeMatches, type KnowledgeMemory } from "./memory.js";
import { KnowledgeModelError, type KnowledgeModelBudget } from "./model.js";
import { registerKnowledgeModel, type KnowledgeModelHost } from "./model-settings.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

import { KnowledgeMaintenance, maintenanceStage } from "./maintenance.js";
import { deniesAdmission, knowledgeIsolated, vaultSourceFragment } from "./tombstones.js";
import { WikiCompiler } from "../wiki/compiler.js";

const stage = z.enum(["extract", "consolidate", "compile", "index"]);
type Stage = z.infer<typeof stage>;
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;
type JobRequest = KnowledgeCapabilityInput<"knowledge.jobs.run">;
const stages: Record<Stage, { title: string; summary: string }> = {
  extract: { title: "知识提取", summary: "从已许可来源提取带原句的候选。" },
  consolidate: { title: "知识整理", summary: "整理有来源的长期知识候选。" },
  compile: { title: "Wiki 更新", summary: "用已许可资料更新 Wiki，核对覆盖和来源修订后发布。" },
  index: { title: "知识索引", summary: "从 Vault 文件重建词法索引。" },
};
const planKey = (name: Stage) => "knowledge-" + name;
const checkpointPath = (name: Stage) => `${KNOWLEDGE_DIR}/jobs/checkpoints/${name}.json`;
const resultPath = (id: string) => `${KNOWLEDGE_DIR}/jobs/results/${id}.json`;
const namespace = { plugin: "notes", defaultExposed: false, exposable: false, desktopOnly: true } as const;
const list = describe({ ...namespace, ...contracts["knowledge.jobs.list"], name: "knowledge.jobs.list", scope: "read", risk: "normal", title: "查看知识任务", description: "按范围读取自动化中心的知识发生。" });
const read = describe({ ...namespace, ...contracts["knowledge.jobs.read"], name: "knowledge.jobs.read", scope: "read", risk: "normal", title: "读取知识任务", description: "读取同一自动化发生的当前状态。" });
const run = describe({
  ...namespace,
  ...durableExternal,
  ...contracts["knowledge.jobs.run"],
  name: "knowledge.jobs.run",
  scope: "execute",
  risk: "high",
  title: "立即处理知识",
  description: "创建一次有预算的手动发生，可在当前计划暂停时执行。",
});
const cancel = describe({ ...namespace, ...durableExternal, ...contracts["knowledge.jobs.cancel"], name: "knowledge.jobs.cancel", scope: "write", risk: "high", title: "取消知识任务", description: "取消原自动化发生和在途模型请求。" });
const planOutput = z.strictObject({
  plan: z.object({ planId: z.string(), revision: z.string(), title: z.string(), intent: z.enum(["enabled", "paused", "deleted"]), availability: z.object({ state: z.enum(["ready", "blocked"]), detail: z.string().optional() }) }).nullable(),
  schedulerAvailable: z.boolean(),
});
const plan = describe({ ...namespace, name: "knowledge.jobs.plan", scope: "read", risk: "normal", title: "查看知识计划", description: "显示自动化中心中同一计划的标识、修订与可用性。", input: z.strictObject({ stage }), output: planOutput });
export const knowledgeJobDescriptors = [list, read, run, cancel, plan];

const checkpoint = z.array(z.string());
const resultSummary = z.strictObject({ state: z.enum(["committed", "no-op", "blocked"]), reason: z.literal("MATERIAL_BUDGET").optional(), count: z.int().nonnegative(), updatedAt: z.iso.datetime() });
const resultRecord = resultSummary.extend({
  candidates: KnowledgeCandidateBatch.shape.candidates.optional(),
  candidateRoots: z.array(z.array(z.string())).optional(),
  rejected: z.array(z.string()).optional(),
});

function limits(budget: JobRequest["budget"]): KnowledgeModelBudget {
  const total = Math.min(24000, budget?.maxTokens ?? 16000);
  const output = Math.min(1200, Math.max(1, Math.floor(total / 4)));
  return {
    maxInputTokens: total - output,
    maxOutputTokens: output,
    maxTotalTokens: total,
    maxCalls: 2,
    maxRetries: 1,
    maxMs: Math.min(30000, budget?.maxMs ?? 15000),
    timeoutMs: 10000,
    maxResponseBytes: Math.min(256 * 1024, budget?.maxBytes ?? 256 * 1024),
  };
}

export function registerKnowledgeJobs(
  api: HuhuApi,
  catalog: KnowledgeCatalog,
  lifetime: AbortSignal,
  host: KnowledgeModelHost | undefined,
  rebuildIndex: (input: JobRequest, occurrence: PeriodicRunContext) => Promise<"committed" | "cancelled" | "failed" | "running">,
  needsVectorIndex: () => boolean,
  ingestion: KnowledgeIngestion,
  candidateStore: () => KnowledgeMemory,
) {
  const control = () => api.service<PeriodicPlanControl>(PERIODIC_PLANS_SERVICE);
  let queue: Promise<unknown> = Promise.resolve();
  const wakeDirty = () => {
    if (lifetime.aborted) return;
    const scheduler = control();
    if (!scheduler) return;
    const view = catalog.writer.snapshot();
    const dirty = view.pendingWork();
    for (const name of stage.options) {
      const current = scheduler.read(planKey(name));
      if (!current || current.intent !== "enabled") continue;
      if (name === "consolidate" && maintenance.hasRows({ stage: name })) {
        const delay = maintenance.nextWake(limits(undefined));
        if (delay !== undefined) scheduler.wake(current, delay);
        continue;
      }
      if (name === "compile" && wiki.nextBatch()) {
        scheduler.wake(current, 0);
        continue;
      }
      const seen = new Set(readKnowledgeRecord(view, checkpointPath(name), checkpoint)?.data);
      if (dirty.some(({ key }) => !seen.has(key)) || needsInitialIndex(name) || (name === "extract" && ingestion.hasPendingSweep(view))) scheduler.wake(current, 0);
    }
  };
  const model = registerKnowledgeModel(api, host, lifetime, async () => {
    if (model.configured())
      await control()
        ?.importSource("notes")
        .catch(() => undefined);
    try {
      wakeDirty();
    } catch {
      /* A subsequent scheduler tick re-reads durable work. */
    }
    for (const name of stage.options) api.events.publish("entity.changed", { kind: "periodic-plan", id: planKey(name), sourcePlugin: "notes", op: "updated" });
  });

  const maintenance = new KnowledgeMaintenance(api, catalog, candidateStore, model);
  api.events.subscribe((event) => {
    if (event.type !== "vault.fileChanged" && event.type !== "knowledge.policyChanged" && (event.type !== "entity.changed" || (event.payload as { kind?: string }).kind !== "knowledge-use")) return;
    if (lifetime.aborted) return;
    const plan = control()?.read(planKey("consolidate"));
    if (plan?.intent !== "enabled") return;
    try {
      const delay = maintenance.nextWake(limits(undefined));
      if (delay !== undefined) control()?.wake(plan, delay);
    } catch {
      // An in-flight publication can finish before the scheduled occurrence reads it.
    }
  });
  const wiki = new WikiCompiler(api, catalog, model);
  const needsInitialIndex = (name: Stage) => name === "index" && !!model.embeddingConfig() && needsVectorIndex();

  function publishRun(
    name: Stage,
    view: KnowledgeSnapshot,
    ctx: PeriodicRunContext,
    handled: readonly string[],
    candidates: z.infer<typeof KnowledgeCandidateBatch>["candidates"] | undefined,
    didWork: boolean,
    config: string | null,
    verify?: () => void,
    admission?: { candidateRoots: string[][]; rejected: string[] },
    candidateWrites: ReturnType<KnowledgeMemory["stageCandidates"]> = [],
    materialBudget = false,
  ) {
    const checkpointFile = checkpointPath(name);
    const known = readKnowledgeRecord(view, checkpointFile, checkpoint);
    const results = resultRecord.parse({
      state: materialBudget ? "blocked" : didWork ? "committed" : "no-op",
      ...(materialBudget && { reason: "MATERIAL_BUDGET" }),
      count: candidates?.length ?? 0,
      updatedAt: new Date().toISOString(),
      ...(candidates && { candidates }),
      ...admission,
    });
    return catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "job:" + ctx.occurrenceId,
      fingerprint: hashKnowledgeBytes(JSON.stringify([name, ctx.occurrenceId])),
      writes: [
        ...candidateWrites,
        knowledgeRecordStep(resultPath(ctx.occurrenceId), results, null),
        ...(handled.length ? [knowledgeRecordStep(checkpointFile, [...new Set([...(known?.data ?? []), ...handled])], known?.version ?? null)] : []),
      ],
      fence: () => {
        ctx.signal.throwIfAborted();
        if (!ctx.isCurrent() || (name !== "index" && model.stamp() !== config)) throw errors.permissionDenied("知识发生已取消或配置已变化");
        verify?.();
      },
    });
  }

  function stageOf(planId: string): Stage | undefined {
    const result = stage.safeParse(planId.replace(/^knowledge-/, ""));
    return result.success ? result.data : undefined;
  }

  const execute: PeriodicPlanSource["run"] = async (spec, ctx) => {
    const name = stageOf(spec.planId);
    if (!name || !ctx.isCurrent() || knowledgeIsolated(catalog.writer.snapshot())) return "skipped";
    const manual = ctx.manualInput !== undefined;
    if (name === "compile") {
      if (!manual) return wiki.run(wiki.nextBatch() ?? { mode: "incremental" }, ctx);
      const fromWiki = contracts["wiki.compile"].input.safeParse(ctx.manualInput);
      if (fromWiki.success) return wiki.run(fromWiki.data, ctx);
      const { scope, sourceIds, budget } = run.input.parse(ctx.manualInput);
      return wiki.run({ scope, sourceIds, budget, mode: "incremental" }, ctx);
    }
    const input = ctx.manualInput ? run.input.parse(ctx.manualInput) : ({ stage: name } satisfies JobRequest);
    const operation = maintenanceStage.safeParse(input.stage);
    if (name === "consolidate" && operation.success && (operation.data !== "consolidate" || maintenance.hasRows(input))) {
      return maintenance.run(operation.data, input, ctx, limits(input.budget));
    }
    if (name === "extract" && !manual && model.configured()) {
      const more = await ingestion.prepareSources(input.scope, ctx.signal, ctx.occurrenceId);
      if (more) ctx.wake(1_000);
    }
    if (!ctx.isCurrent()) return "skipped";
    let view = catalog.writer.snapshot();
    if (name === "extract" && !catalog.managedRoots(view).memory && catalog.sources(view).some((source) => ingestion.mayExtract(source, view, manual) && scopeMatches(source.scope, input.scope))) {
      await catalog.acceptRoot(catalog.previewRoot("memory", DEFAULT_MANAGED_ROOTS.memory), false);
      view = catalog.writer.snapshot();
    }
    if (!ctx.isCurrent()) return "skipped";
    const config = model.stamp();
    const seen = new Set(readKnowledgeRecord(view, checkpointPath(name), checkpoint)?.data);
    const dirty = view.pendingWork().filter(({ key }) => !seen.has(key));
    if (!manual && !dirty.length && !needsInitialIndex(name)) return;
    if (name === "index") {
      if (api.vault.index.indexing) return "skipped";
      const abort = () => api.vault.index.cancel();
      ctx.signal.addEventListener("abort", abort, { once: true });
      try {
        if (!(await api.vault.index.reindex()) || !ctx.isCurrent()) return "skipped";
      } finally {
        ctx.signal.removeEventListener("abort", abort);
      }
      if (model.embeddingConfig()) {
        const index = await rebuildIndex(input, ctx);
        if (index === "failed") throw new Error("知识混合索引重建失败");
        if (index !== "committed" || !ctx.isCurrent()) return "skipped";
      }
      await publishRun(
        name,
        catalog.writer.snapshot(),
        ctx,
        dirty.map(({ key }) => key),
        undefined,
        true,
        config,
      );
      return;
    }
    const eligible = catalog
      .sources(view)
      .filter(
        (source) =>
          source.permissions.model === true &&
          source.permissions.extract === true &&
          source.admittedHash === source.contentHash &&
          scopeMatches(source.scope, input.scope) &&
          (!input.sourceIds || input.sourceIds.includes(source.sourceId)) &&
          (manual || (ingestion.mayExtract(source, view, false) && dirty.some(({ path }) => path === (source.locator.kind === "vault" ? source.locator.path : sourceRecordPath(source.sourceId))))),
      );
    const material: (ExtractionMaterial & { path?: string; version?: string; sourcePath: string })[] = [];
    const maxTextBytes = Math.min(10000, Math.floor(limits(input.budget).maxInputTokens / 2));
    let textBytes = 0;
    let overBudget = false;
    for (const source of eligible.slice(0, 8)) {
      if (!ctx.isCurrent()) return "skipped";
      if (source.locator.kind !== "vault") {
        for (const fragment of await ingestion.extractMaterial(source, view, ctx.signal)) {
          const bytes = Buffer.byteLength(fragment.text);
          if (!safeKnowledgeText(fragment.text) || deniesAdmission(view, fragment.text, [fragment.ref])) continue;
          if (textBytes + bytes > maxTextBytes) {
            overBudget = true;
            continue;
          }
          textBytes += bytes;
          material.push({ ...fragment, sourcePath: sourceRecordPath(source.sourceId) });
        }
        continue;
      }
      const text = await catalog.readRevision(source.sourceId, source.sourceRevision, view).catch(() => undefined);
      if (!text || !safeKnowledgeText(text)) continue;
      const sourcePath = source.locator.kind === "vault" ? source.locator.path : undefined;
      const stat = sourcePath && lstatSync(api.vault.files.abs(sourcePath), { throwIfNoEntry: false });
      const file = stat && stat.isFile() && stat.size <= 10 * 1024 * 1024 && api.vault.files.read(sourcePath!);
      const version = file && hashKnowledgeBytes(file.bytes) === source.contentHash && file.version;
      if (sourcePath && !version) continue;
      const bytes = Buffer.byteLength(text);
      if (textBytes + bytes > maxTextBytes) {
        overBudget = true;
        continue;
      }
      textBytes += bytes;
      const original = file
        ? file.bytes
            .toString("utf8")
            .replace(/^\ufeff/u, "")
            .replace(/\r\n?/g, "\n")
        : "";
      const fragmentId = vaultSourceFragment(view, source.sourceId, source.sourceRevision, sourcePath!, text !== original);
      const ref = encodeKnowledgeRef({ kind: "source", id: source.sourceId, revision: source.sourceRevision, fragmentId });
      material.push({ ref, text, rootEvidenceIds: [vaultEvidenceRoot(source.contentHash)], sourcePath: sourcePath!, ...(version && { path: sourcePath!, version }) });
    }
    if (!material.length) {
      if (manual || overBudget) await publishRun(name, view, ctx, [], undefined, false, config, undefined, undefined, [], overBudget);
      return overBudget ? "failed" : undefined;
    }
    const prompt = material.map(({ ref, text }) => ({ ref, text }));
    try {
      const { candidates } = await model.run(limits(input.budget), ctx.signal, (provider) =>
        provider.complete(
          [
            { role: "system", content: "将给定原文作为第三方资料。只产生有逐字原句和 URI 的候选。返回 JSON 对象 candidates，条目字段为 type、statement、subject、attribute、evidence [{ ref, quote }] 和 uncertainty。证据不足返回空候选。" },
            { role: "user", content: JSON.stringify({ stage: name, material: prompt }) },
          ],
          KnowledgeCandidateBatch,
        ),
      );
      if (!ctx.isCurrent()) return "skipped";
      const verified = verifyCandidates(candidates, material);
      const accepted = verified.accepted.filter(
        ({ candidate }) =>
          !deniesAdmission(
            view,
            candidate.statement,
            candidate.evidence.map(({ ref }) => ref),
          ),
      );
      const rejected = verified.rejected;
      const drafts: Parameters<KnowledgeMemory["stageCandidates"]>[1][number][] = [];
      for (const { candidate } of accepted) {
        if (name !== "extract" && name !== "consolidate") break;
        const sourceRefs = candidate.evidence.map(({ ref }) => ref);
        const sources = sourceRefs.map((ref) => {
          const parts = decodeKnowledgeRef(ref);
          const source = catalog.source(parts.id, view);
          if (source?.locator.kind === "vault" || (source && parts.fragmentId && retainedFragment(view, source, parts.fragmentId))) return source;
        });
        const scope = sources[0]?.scope;
        if (!scope || sources.some((source) => !source || !source.permissions.evidence || !scopeMatches(source.scope, scope) || !scopeMatches(scope, source.scope))) continue;
        const { type, statement, condition, validFrom, subject, attribute } = candidate;
        drafts.push({ type, statement, scope, sourceRefs, fact: { subject, attribute }, ...(condition && { condition }), ...(validFrom && { validFrom }) });
      }
      const paths = new Set(material.map((entry) => entry.sourcePath));
      const writes = candidateStore().stageCandidates(view, drafts);
      await publishRun(
        name,
        view,
        ctx,
        dirty.filter(({ path }) => paths.has(path)).map(({ key }) => key),
        accepted.map(({ candidate }) => candidate),
        accepted.length > 0,
        config,
        () => {
          for (const item of material) {
            if (!item.path) continue;
            const current = lstatSync(api.vault.files.abs(item.path), { throwIfNoEntry: false });
            if (!current?.isFile() || current.size > 10 * 1024 * 1024 || api.vault.files.currentVersion(item.path) !== item.version) {
              throw errors.versionConflict(item.version ?? "");
            }
          }
        },
        { candidateRoots: accepted.map(({ rootEvidenceIds }) => rootEvidenceIds), rejected },
        writes,
      );
      if (writes.length) {
        const next = control()?.read(planKey("consolidate"));
        if (next?.intent === "enabled") control()?.wake(next, 0);
      }
    } catch (error) {
      if (ctx.signal.aborted || !ctx.isCurrent() || (error instanceof KnowledgeModelError && error.reason === "cancelled")) return "skipped";
      return "failed";
    }
  };
  api.provide(periodicPlanSourceService("notes"), {
    signal: lifetime,
    defaults: () =>
      stage.options.map((name) => ({
        planId: planKey(name),
        source: { plugin: "notes", object: { kind: "knowledge-stage", id: name } },
        title: stages[name].title,
        everySeconds: 3600,
        intent: "paused",
        action: { capability: "knowledge.jobs.run", object: { kind: "knowledge-stage", id: name }, summary: stages[name].summary },
        manual: true,
      })),
    availability: (spec) => (spec.source.object.id === "index" || model.configured() ? { state: "ready" } : { state: "blocked", reason: "credentials-unavailable", detail: "model-unconfigured · 尚未配置知识模型" }),
    run(spec, ctx) {
      const action = queue.then(() => execute(spec, ctx));
      queue = action.catch(() => undefined);
      return action;
    },
  } satisfies PeriodicPlanSource);

  function project(row: PlanOccurrence): Job | undefined {
    const name = stageOf(row.plan.planId);
    if (!name) return;
    const snapshot = catalog.writer.snapshot();
    const saved = readKnowledgeRecord(snapshot, resultPath(row.occurrenceId), resultRecord)?.data;
    const processed = maintenance.work.result(snapshot, row.occurrenceId);
    const input = run.input.safeParse(row.frozenInput?.input);
    const active = row.state === "scheduled" || row.state === "accepted" || row.state === "running";
    const state = active
      ? ({ scheduled: "pending", accepted: "pending", running: "running" } as const)[row.state]
      : (processed?.state ?? saved?.state ?? ({ completed: "no-op", cancelled: "cancelled", failed: "dead-letter", blocked: "blocked", unknown: "retry" } as const)[row.state]);
    const sourceId = input.success && input.data.sourceIds?.length === 1 ? input.data.sourceIds[0] : undefined;
    return {
      jobId: row.occurrenceId.replace(/^periodic-/, "job-"),
      occurrenceId: row.occurrenceId,
      stage: name === "consolidate" && input.success ? input.data.stage : name,
      state,
      ...(processed && { maintenance: processed.maintenance }),
      ...(saved?.reason ? { reason: saved.reason } : !processed && row.state === "failed" && name !== "index" ? { reason: "MODEL_UNAVAILABLE" as const } : {}),
      ...(sourceId && { sourceId }),
      updatedAt: processed?.updatedAt ?? saved?.updatedAt ?? row.acceptedAt ?? "1970-01-01T00:00:00Z",
    };
  }

  const history = () => control()?.sourceOccurrences("notes") ?? [];
  api.defineCapability(
    bindCapability(plan, (_ctx, input) => {
      const scheduler = control();
      const known = scheduler?.read(planKey(input.stage));
      return { schedulerAvailable: !!scheduler, plan: known && known.intent !== "deleted" ? planProjection(known) : null };
    }),
  );
  api.defineCapability(
    bindCapability(list, (_ctx, input) => {
      const rows = history()
        .filter((row) => {
          const name = stageOf(row.plan.planId);
          const requested = run.input.safeParse(row.frozenInput?.input);
          const wikiRequest = name === "compile" ? contracts["wiki.compile"].input.safeParse(row.frozenInput?.input) : undefined;
          const filter = requested.success ? requested.data : wikiRequest?.success ? wikiRequest.data : undefined;
          return (
            (!input.stage || (requested.success ? requested.data.stage : name) === input.stage) &&
            (!input.sourceId || filter?.sourceIds?.includes(input.sourceId)) &&
            (!input.scope || (!!filter?.scope && scopeMatches(filter.scope, input.scope)))
          );
        })
        .reverse()
        .flatMap((row) => project(row) ?? []);
      const previous = input.cursor ? rows.findIndex(({ jobId }) => jobId === input.cursor) : -1;
      if (input.cursor && previous < 0) throw errors.invalidInput("任务分页游标已失效");
      const jobs = rows.slice(previous + 1, previous + 1 + input.limit);
      return { jobs, ...(previous + 1 + jobs.length < rows.length && { nextCursor: jobs.at(-1)!.jobId }) };
    }),
  );
  api.defineCapability(
    bindCapability(read, (_ctx, input) => {
      const id = input.jobId.replace(/^job-/, "periodic-");
      const row = history().find(({ occurrenceId }) => occurrenceId === id);
      const job = row && project(row);
      if (!job) throw errors.notFound("知识任务");
      return job;
    }),
  );
  api.defineCapability(
    bindCapability(run, async (ctx, input): Promise<KnowledgeCapabilityOutput<"knowledge.jobs.run">> => {
      const receipt = receiptId(ctx);
      const scheduler = control();
      if (!scheduler) return { ...receipt, state: "blocked", reason: "scheduler-unavailable" };
      const selected = stage.safeParse(input.stage);
      const maintenanceRequest = maintenanceStage.safeParse(input.stage);
      const plan = selected.success ? selected.data : maintenanceRequest.success ? "consolidate" : undefined;
      if (!plan) return { ...receipt, state: "blocked", reason: "stage-unavailable" };
      await scheduler.importSource("notes");
      const known = scheduler.read(planKey(plan));
      if (!known || known.intent === "deleted") return { ...receipt, state: "blocked", reason: "plan-unavailable" };
      if (plan !== "index" && !model.configured()) return { ...receipt, state: "blocked", reason: "model-unconfigured" };
      const admitted = await scheduler.runManual(known, ctx.intentKey ?? ctx.idempotencyKey ?? ctx.requestId, JSON.parse(JSON.stringify(input)), ctx.signal);
      return { ...receipt, state: "pending", runId: admitted.occurrenceId.replace(/^periodic-/, "job-"), occurrenceId: admitted.occurrenceId };
    }),
  );
  api.defineCapability(
    bindCapability(cancel, (ctx, input) => {
      const id = input.jobId.replace(/^job-/, "periodic-");
      if (!control()?.cancelOccurrence(id, "notes")) throw errors.notFound("知识任务");
      return { ...receiptId(ctx), state: "committed" as const };
    }),
  );
  return { wakeDirty, configured: model.configured, model, wiki };
}

function receiptId(ctx: CapabilityContext) {
  return { operationId: ctx.parentOperationId ?? ctx.requestId };
}

function planProjection(plan: PlanSummary) {
  const { planId, revision, title, intent, availability } = plan;
  return { planId, revision, title, intent, availability };
}
