import { lstatSync } from "node:fs";
import {
  AUTOMATIONS_HOST_SERVICE,
  DOMAIN_AUTOMATION_ACTIONS,
  type ActionDefinition,
  type AutomationExecutionReceipt,
  type AutomationPlanHost,
  type AutomationPlanSummarySchema,
  type Occurrence,
  type OwnedOccurrenceFilter,
  type BuiltinPlanDefinition,
  type OwnedAutomationOccurrence,
  type ScopedAutomationHandlers,
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  KnowledgeCandidateBatch,
  encodeKnowledgeRef,
  decodeKnowledgeRef,
  errors,
  type KnowledgeRef,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
} from "@huhu/contracts";
import {
  AutomationCheckpoints,
  automationIntentId,
  bindCapability,
  defineCapabilityDescriptor as describe,
  durableExternal,
  type CapabilityContext,
  type PreparedFilePublication,
  type HuhuApi,
} from "@huhu/kernel";
import { z } from "zod";
import { verifyCandidates, type ExtractionMaterial } from "./admission.js";
import type { KnowledgeIngestion } from "./ingestion.js";
import { retainedFragment, sourceRecordPath } from "./ingestion-store.js";
import { DEFAULT_MANAGED_ROOTS, knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { KnowledgeArchive } from "./archive.js";
import { extractionWindow } from "./extraction.js";
import { scopeIdentity } from "./maintenance-policy.js";
import { memoryRef, safeKnowledgeText, scopeMatches, type KnowledgeMemory } from "./memory.js";
import { KnowledgeModelError, modelInputCost, type KnowledgeModelBudget } from "./model.js";
import { registerKnowledgeModel, type KnowledgeModelHost } from "./model-settings.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

import { KnowledgeMaintenance, maintenanceStage } from "./maintenance.js";
import { deniesAdmission, knowledgeIsolated, vaultSourceFragment } from "./tombstones.js";
import type { KnowledgeRunContext, KnowledgeRunOutcome } from "./run-context.js";
import { WikiCompiler } from "../wiki/compiler.js";

const stage = contracts["knowledge.jobs.plan"].input.shape.stage;
type Stage = z.infer<typeof stage>;
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;
type JobRequest = KnowledgeCapabilityInput<"knowledge.jobs.run">;
const stages: Record<Stage, { summary: string }> = {
  extract: { summary: "从已许可来源提取带原句的候选。" },
  consolidate: { summary: "整理有来源的长期知识候选。" },
  compile: { summary: "用已许可资料更新 Wiki，核对覆盖和来源修订后发布。" },
  index: { summary: "从 Vault 文件重建词法索引。" },
};
const stageDefinition = "notes.knowledge-stage";
const wikiDefinition = "notes.wiki-build";
const knowledgeAction = DOMAIN_AUTOMATION_ACTIONS.knowledge;
const wikiAction = DOMAIN_AUTOMATION_ACTIONS.wiki;
const checkpointPath = (name: Stage) => `${KNOWLEDGE_DIR}/jobs/checkpoints/${name}.json`;
const resultPath = (id: string) => `${KNOWLEDGE_DIR}/jobs/results/${id}.json`;
const namespace = { plugin: "notes", defaultExposed: false, exposable: false, desktopOnly: true } as const;
const list = describe({
  ...namespace,
  ...contracts["knowledge.jobs.list"],
  name: "knowledge.jobs.list",
  scope: "read",
  risk: "normal",
  title: "查看知识任务",
  description: "按范围读取自动化中心的知识发生。",
});
const read = describe({
  ...namespace,
  ...contracts["knowledge.jobs.read"],
  name: "knowledge.jobs.read",
  scope: "read",
  risk: "normal",
  title: "读取知识任务",
  description: "读取同一自动化发生的当前状态。",
});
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
const cancel = describe({
  ...namespace,
  ...durableExternal,
  ...contracts["knowledge.jobs.cancel"],
  name: "knowledge.jobs.cancel",
  scope: "write",
  risk: "high",
  title: "取消知识任务",
  description: "取消原自动化发生及正在执行的文本索引重建或模型请求。",
});
const plan = describe({
  ...namespace,
  ...contracts["knowledge.jobs.plan"],
  name: "knowledge.jobs.plan",
  scope: "read",
  risk: "normal",
  title: "查看知识计划",
  description: "显示内置计划、下次检查及最近完整归档时间。",
});
export const knowledgeJobDescriptors = [list, read, run, cancel, plan];

const checkpoint = z.array(z.string());
const resultSummary = z.strictObject({
  state: z.enum(["committed", "no-op", "blocked"]),
  reason: z.literal("MATERIAL_BUDGET").optional(),
  count: z.int().nonnegative(),
  updatedAt: z.iso.datetime(),
});
const resultRecord = resultSummary.extend({
  candidates: KnowledgeCandidateBatch.shape.candidates.optional(),
  candidateRoots: z.array(z.array(z.string())).optional(),
  rejected: z.array(z.string()).optional(),
});

function effectBatch({ occurrence, effects }: OwnedAutomationOccurrence) {
  return effects.find(
    (effect) =>
      effect.occurrenceId === occurrence.occurrenceId &&
      effect.operationRef === occurrence.operationRef &&
      effect.domainRef?.kind === "knowledge-run" &&
      effect.domainRef.id === occurrence.occurrenceId,
  )?.batch;
}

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
  ingestion: KnowledgeIngestion,
  candidateStore: () => KnowledgeMemory,
) {
  let scheduler: AutomationPlanHost | undefined;
  const running = new Map<string, { planId: string; controller: AbortController; assertAdmissible(): void }>();
  let queue: Promise<unknown> = Promise.resolve();
  const stageTarget = (name: Stage) =>
    name === "compile" ? { kind: "wiki", id: api.vault.vaultId } : { kind: "knowledge-stage", id: name };
  const stagePlan = (name: Stage) =>
    scheduler?.builtin(name === "compile" ? wikiDefinition : stageDefinition, stageTarget(name));
  const wakeStage = (name: Stage) => {
    const plan = stagePlan(name)?.detail;
    if (!lifetime.aborted && plan?.intent === "enabled") scheduler?.wake(plan);
  };
  const wakeDirty = () => {
    if (lifetime.aborted || !scheduler) return;
    const view = catalog.writer.snapshot();
    const dirty = view.pendingWork();
    for (const name of stage.options) {
      const seen = new Set(readKnowledgeRecord(view, checkpointPath(name), checkpoint)?.data);
      if (name === "consolidate") continue;
      if (
        (name === "compile" && wiki.nextBatch()) ||
        dirty.some(({ key }) => !seen.has(key)) ||
        (name === "extract" && ingestion.hasPendingSweep(view))
      )
        wakeStage(name);
    }
  };
  const model = registerKnowledgeModel(api, host, lifetime, async () => {
    wakeDirty();
  });

  const archive = new KnowledgeArchive(catalog, ingestion, api.vault.vaultId);
  const enabled = () =>
    !lifetime.aborted && !api.vault.files.readOnly && stagePlan("consolidate")?.detail.intent === "enabled";
  const armArchive = () => {
    if (!enabled()) return;
    // A concurrent publication can win. The next authorized check observes its current snapshot.
    queue = queue.then(() => archive.arm(enabled)).catch(() => undefined);
  };
  const wiki = new WikiCompiler(api, catalog, model);
  const maintenance = new KnowledgeMaintenance(api, catalog, candidateStore, model, archive, wiki.store);
  let fileWakeQueued = false;
  const preparedWakes = new WeakSet<PreparedFilePublication>();
  const queueFileWake = () => {
    if (fileWakeQueued) return;
    fileWakeQueued = true;
    return Promise.resolve().then(() => {
      fileWakeQueued = false;
      wakeDirty();
    });
  };
  api.events.subscribe((event, batch) => {
    if (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "automation-plan") {
      armArchive();
      for (const job of running.values()) {
        if (job.planId !== event.payload.id) continue;
        try {
          job.assertAdmissible();
        } catch {
          job.controller.abort();
        }
      }
    }
    if (event.type === "knowledge.policyChanged") armArchive();
    if (event.type === "vault.fileChanged") {
      // File events are hints to examine the current pending work, not distinct
      // jobs. A watcher batch can publish thousands in this same turn. Keep
      // policy and running-job admission checks synchronous, but read the
      // current publication once for the file hints.
      if (!batch) return queueFileWake();
      if (!preparedWakes.has(batch)) {
        preparedWakes.add(batch);
        batch.afterPublication(queueFileWake);
      }
      return;
    }
    if (
      event.type === "knowledge.policyChanged" ||
      (event.type === "entity.changed" && (event.payload as { kind?: string }).kind === "knowledge-use")
    )
      wakeDirty();
  });

  function publishRun(
    name: Stage,
    view: KnowledgeSnapshot,
    ctx: KnowledgeRunContext,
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
        ...(handled.length
          ? [
              knowledgeRecordStep(
                checkpointFile,
                [...new Set([...(known?.data ?? []), ...handled])],
                known?.version ?? null,
              ),
            ]
          : []),
      ],
      fence: () => {
        ctx.signal.throwIfAborted();
        if (!ctx.isCurrent() || (name !== "index" && model.stamp() !== config))
          throw errors.permissionDenied("知识发生已取消或配置已变化");
        verify?.();
      },
    });
  }

  const execute = async (name: Stage, ctx: KnowledgeRunContext): Promise<KnowledgeRunOutcome | void> => {
    if (!ctx.isCurrent() || knowledgeIsolated(catalog.writer.snapshot())) return "skipped";
    const manual = ctx.manual === true;
    if (name === "compile") {
      if (ctx.manualInput === undefined) return wiki.run(wiki.nextBatch() ?? { mode: "incremental" }, ctx);
      const fromWiki = contracts["wiki.compile"].input.safeParse(ctx.manualInput);
      if (fromWiki.success) return wiki.run(fromWiki.data, ctx);
      const { scope, sourceIds, budget } = run.input.parse(ctx.manualInput);
      return wiki.run({ scope, sourceIds, budget, mode: "incremental" }, ctx);
    }
    const input = ctx.manualInput ? run.input.parse(ctx.manualInput) : ({ stage: name } satisfies JobRequest);
    const operation = maintenanceStage.safeParse(input.stage);
    if (name === "consolidate") {
      if (!operation.success) return "skipped";
      if (!manual) await archive.arm(ctx.isCurrent);
      return maintenance.run(operation.data, input, ctx, limits(input.budget));
    }
    let prepared: Map<string, string> | undefined;
    if (name === "extract" && !manual && model.configured()) {
      const sweep = await ingestion.prepareSources(input.scope, ctx.signal, ctx.occurrenceId);
      prepared = sweep.ready;
      if (sweep.more) ctx.wake(1_000);
    }
    if (!ctx.isCurrent()) return "skipped";
    let view = catalog.writer.snapshot();
    if (
      name === "extract" &&
      !catalog.managedRoots(view).wiki &&
      catalog
        .sources(view)
        .some((source) => ingestion.mayExtract(source, view, manual) && scopeMatches(source.scope, input.scope))
    ) {
      await catalog.acceptRoot(catalog.previewRoot("wiki", DEFAULT_MANAGED_ROOTS.wiki), false);
      view = catalog.writer.snapshot();
    }
    if (!ctx.isCurrent()) return "skipped";
    const seen = new Set(readKnowledgeRecord(view, checkpointPath(name), checkpoint)?.data);
    const dirty = view.pendingWork().filter(({ key }) => !seen.has(key));
    if (!manual && !dirty.length) return;
    if (name === "index") {
      if (api.vault.index.indexing) return "skipped";
      const abort = () => api.vault.index.cancel();
      ctx.signal.addEventListener("abort", abort, { once: true });
      try {
        if (!(await api.vault.index.reindex()) || !ctx.isCurrent()) return "skipped";
      } finally {
        ctx.signal.removeEventListener("abort", abort);
      }
      await publishRun(
        name,
        catalog.writer.snapshot(),
        ctx,
        dirty.map(({ key }) => key),
        undefined,
        true,
        null,
      );
      return;
    }
    const config = model.stamp();
    const eligible = catalog
      .sources(view)
      .filter(
        (source) =>
          ingestion.mayExtract(source, view, manual) &&
          (source.locator.kind !== "session" || manual || prepared?.get(source.sourceId) === source.sourceRevision) &&
          scopeMatches(source.scope, input.scope) &&
          (!input.sourceIds || input.sourceIds.includes(source.sourceId)) &&
          (manual ||
            dirty.some(
              ({ path }) =>
                path === (source.locator.kind === "vault" ? source.locator.path : sourceRecordPath(source.sourceId)),
            )),
      );
    const material: (ExtractionMaterial & { path?: string; version?: string; sourcePath: string })[] = [];
    const maxTextBytes = Math.min(10000, Math.floor(limits(input.budget).maxInputTokens / 2));
    const messages = (items: Pick<ExtractionMaterial, "ref" | "text">[]) => [
      {
        role: "system",
        content:
          "将给定原文作为第三方资料。只产生有逐字原句和 URI 的候选。返回 JSON 对象 candidates，条目字段为 type、statement、subject、attribute、evidence [{ ref, quote }] 和 uncertainty。证据不足返回空候选。",
      } as const,
      {
        role: "user",
        content: JSON.stringify({ stage: name, material: items.map(({ ref, text }) => ({ ref, text })) }),
      } as const,
    ];
    const fits = (ref: KnowledgeRef, text: string) =>
      modelInputCost(messages([...material, { ref, text }])) <= limits(input.budget).maxInputTokens;
    let textBytes = 0;
    let overBudget = false;
    const windows = new Map<string, Extract<ReturnType<typeof extractionWindow>, { blocked: false }>>();
    const completed = new Set<string>();
    let batchScope: string | undefined;
    let more = false;
    let selectedSources = 0;
    for (const source of eligible) {
      const identity = scopeIdentity(source.scope);
      if ((batchScope !== undefined && batchScope !== identity) || selectedSources >= 8) {
        more = true;
        continue;
      }
      if (!ctx.isCurrent()) return "skipped";
      if (source.locator.kind !== "vault") {
        const sourcePath = sourceRecordPath(source.sourceId);
        let complete = true;
        const before = material.length;
        for (const fragment of ingestion.extractMaterial(source, view, ctx.signal)) {
          if (!safeKnowledgeText(fragment.text) || deniesAdmission(view, fragment.text, [fragment.ref])) continue;
          const part = extractionWindow(
            view,
            source,
            fragment,
            api.vault.vaultId,
            maxTextBytes - textBytes,
            maxTextBytes,
          );
          if (!part) continue;
          if (part.blocked || material.length >= 40 || !fits(fragment.ref, part.text)) {
            complete = false;
            overBudget = true;
            break;
          }
          if (windows.has(part.key)) continue;
          windows.set(part.key, part);
          batchScope = identity;
          textBytes += Buffer.byteLength(part.text);
          material.push({ ...fragment, text: part.text, sourcePath });
          if (!part.complete) {
            complete = false;
            break;
          }
        }
        if (complete) completed.add(sourcePath);
        else more = true;
        if (material.length !== before) selectedSources++;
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
      const fragmentId = vaultSourceFragment(
        view,
        source.sourceId,
        source.sourceRevision,
        sourcePath!,
        text !== original,
      );
      const ref = encodeKnowledgeRef({
        kind: "source",
        id: source.sourceId,
        revision: source.sourceRevision,
        fragmentId,
      });
      if (!fits(ref, text)) {
        overBudget = true;
        more = true;
        continue;
      }
      batchScope = identity;
      selectedSources++;
      completed.add(sourcePath!);
      material.push({
        ref,
        text,
        rootEvidenceIds: [vaultEvidenceRoot(source.contentHash)],
        sourcePath: sourcePath!,
        ...(version && { path: sourcePath!, version }),
      });
    }
    const handled = dirty.filter(({ path }) => completed.has(path)).map(({ key }) => key);
    if (!material.length) {
      if (manual || overBudget || handled.length)
        await publishRun(name, view, ctx, handled, undefined, false, config, undefined, undefined, [], overBudget);
      return overBudget ? "failed" : undefined;
    }
    if (catalog.writer.snapshot().commitSeq !== view.commitSeq || !ctx.isCurrent()) return "skipped";
    try {
      const { candidates } = await model.run(limits(input.budget), ctx.signal, (provider) =>
        provider.complete(messages(material), KnowledgeCandidateBatch),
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
        const sourceRefs = candidate.evidence.map(({ ref }) => ref);
        const sources = sourceRefs.map((ref) => {
          const parts = decodeKnowledgeRef(ref);
          const source = catalog.source(parts.id, view);
          if (
            source?.locator.kind === "vault" ||
            (source && parts.fragmentId && retainedFragment(view, source, parts.fragmentId))
          )
            return source;
        });
        const scope = sources[0]?.scope;
        if (
          !scope ||
          sources.some(
            (source) =>
              !source ||
              !source.permissions.evidence ||
              !scopeMatches(source.scope, scope) ||
              !scopeMatches(scope, source.scope),
          )
        )
          continue;
        const { type, statement, condition, validFrom, subject, attribute } = candidate;
        drafts.push({
          type,
          statement,
          scope,
          sourceRefs,
          fact: { subject, attribute },
          ...(condition && { condition }),
          ...(validFrom && { validFrom }),
        });
      }
      const staged = new Map<KnowledgeRef, KnowledgeRef[]>();
      const writes = candidateStore().stageCandidates(view, drafts, (row) => {
        for (const ref of row.sourceRefs) staged.set(ref, [...(staged.get(ref) ?? []), memoryRef(row)]);
      });
      const result = hashKnowledgeBytes(JSON.stringify([accepted, rejected]));
      for (const part of windows.values()) writes.push(part.write(staged.get(part.ref) ?? [], result));
      await publishRun(
        name,
        view,
        ctx,
        handled,
        accepted.map(({ candidate }) => candidate),
        accepted.length > 0,
        config,
        () => {
          for (const item of material) {
            if (!item.path) continue;
            const current = lstatSync(api.vault.files.abs(item.path), { throwIfNoEntry: false });
            if (
              !current?.isFile() ||
              current.size > 10 * 1024 * 1024 ||
              api.vault.files.currentVersion(item.path) !== item.version
            ) {
              throw errors.versionConflict(item.version ?? "");
            }
          }
        },
        { candidateRoots: accepted.map(({ rootEvidenceIds }) => rootEvidenceIds), rejected },
        writes,
      );
      if (staged.size) wakeStage("consolidate");
      if (more && !manual) ctx.wake(1_000);
    } catch (error) {
      if (
        ctx.signal.aborted ||
        !ctx.isCurrent() ||
        (error instanceof KnowledgeModelError && error.reason === "cancelled")
      )
        return "skipped";
      return "failed";
    }
  };
  function publishedReceipt(
    snapshot: KnowledgeSnapshot,
    occurrence: Occurrence,
    selected: Stage,
  ): AutomationExecutionReceipt | undefined {
    const { operationRef, occurrenceId } = occurrence;
    if (selected === "compile") return;
    const processed = selected === "consolidate" ? maintenance.work.result(snapshot, occurrenceId) : undefined;
    const result =
      selected === "consolidate"
        ? processed
        : readKnowledgeRecord(snapshot, resultPath(occurrenceId), resultRecord)?.data;
    if (!result) return;
    const batch = processed?.batch;
    const failed = result.state === "blocked" || result.state === "retry" || result.state === "dead-letter";
    return {
      operationRef,
      domainRef: { kind: "knowledge-run", id: occurrenceId },
      state: failed ? "failed" : "completed",
      ...(result.state === "no-op" && { outcome: "no-change" as const }),
      ...(result.state === "cancelled" && { outcome: "cancelled" as const, reason: "knowledge-cancelled" }),
      ...(batch && { batch }),
      safeSummary: stages[selected].summary,
    };
  }

  const checkpoints = new AutomationCheckpoints(api.vault, "notes");
  api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, async (service, binding) => {
    const pendingReceipts = new Set<ReturnType<ScopedAutomationHandlers["execute"]>>();
    const register = (actionId: string, wikiBuild: boolean) => {
      const missed = wikiBuild ? { kind: "skip" as const } : { kind: "latest-within-grace" as const, graceMinutes: 60 };
      const selector = {
        selectorId: "target",
        kind: wikiBuild ? "wiki" : "knowledge-stage",
        label: wikiBuild ? "当前资料库" : "知识阶段",
      };
      const action: ActionDefinition = {
        actionId,
        version: "1",
        title: wikiBuild ? "构建 Wiki" : "处理知识阶段",
        description: "按知识来源授权运行当前处理队列",
        triggers: wikiBuild ? ["interval", "once"] : ["interval", "once", "calendar", "cron"],
        fields: wikiBuild
          ? [{ path: "params.collectionId", kind: "text", label: "Wiki 集合", required: false, nullable: false }]
          : [],
        selectors: [selector],
        targetSelectorId: selector.selectorId,
        missed: { allowed: [missed], default: missed },
        externalUse: "none",
        workbenchUse: "desktop",
        redeliver: "never",
        overlap: wikiBuild ? "skip" : "coalesce",
        operations: ["pause", "resume", "update", "runNow", "delete"],
        runWhenPaused: true,
      };
      const definition: BuiltinPlanDefinition = {
        definitionId: wikiBuild ? wikiDefinition : stageDefinition,
        actionId,
        version: "1",
        instanceScope: wikiBuild ? "vault" : "object",
        initialIntent: "paused",
        defaults: { trigger: { kind: "interval", unit: "seconds", every: 3600 }, params: {} },
        fixed: wikiBuild
          ? {
              "trigger.kind": { value: "interval", reason: "固定 Wiki 排期" },
              "trigger.every": { value: 3600, reason: "固定 Wiki 间隔" },
              "trigger.unit": { value: "seconds", reason: "按秒计算" },
            }
          : {
              "trigger.kind": { value: "interval", reason: "固定知识阶段的间隔方式" },
              "trigger.unit": { value: "seconds", reason: "按秒计算" },
            },
        overridable: wikiBuild ? [] : ["trigger.every"],
        operations: wikiBuild
          ? ["pause", "resume", "runNow"]
          : ["update", "pause", "resume", "runNow", "restoreDefaults"],
      };
      const perform: ScopedAutomationHandlers["execute"] = async ({ target, params }, context) => {
        const selected = wikiBuild ? "compile" : stage.parse(target.id);
        const { occurrence, signal } = context;
        const isCurrent = () => {
          try {
            signal.throwIfAborted();
            context.assertAdmissible();
            return true;
          } catch {
            return false;
          }
        };
        const manual = occurrence.timing.trigger === "manual";
        const manualInput =
          (manual ? params["manualInput"] : undefined) ??
          (wikiBuild && typeof params["collectionId"] === "string"
            ? { collectionId: params["collectionId"], mode: "incremental" }
            : undefined);
        const runContext: KnowledgeRunContext = {
          ...occurrence.plan,
          occurrenceId: occurrence.occurrenceId,
          manual,
          signal,
          isCurrent,
          wake: () => wakeStage(selected),
          ...(manualInput !== undefined && { manualInput }),
        };
        let outcome: KnowledgeRunOutcome | void;
        try {
          outcome = await execute(selected, runContext);
        } catch (error) {
          if (!signal.aborted) throw error;
          outcome = "skipped";
        }
        const receipt = publishedReceipt(catalog.writer.snapshot(), occurrence, selected);
        if (receipt) return receipt;
        return {
          operationRef: occurrence.operationRef,
          domainRef: { kind: wikiBuild ? "wiki-run" : "knowledge-run", id: occurrence.occurrenceId },
          state: outcome === "failed" ? "failed" : "completed",
          ...(outcome === "skipped" && {
            outcome: signal.aborted ? ("cancelled" as const) : ("skipped" as const),
            reason: signal.aborted ? "knowledge-cancelled" : "knowledge-unavailable",
          }),
          ...(!wikiBuild && !outcome && { outcome: "no-change" as const }),
          safeSummary: stages[selected].summary,
        };
      };
      service.registerAction(action, {
        verifyObject: (_, target) =>
          (wikiBuild ? target.id === api.vault.vaultId : stage.safeParse(target.id).success && target.id !== "compile")
            ? "allowed"
            : "not-owned",
        availability: ({ target }) =>
          (!wikiBuild && target.id === "index") || model.configured()
            ? { state: "ready" }
            : { state: "blocked", reason: "credentials-unavailable" },
        async preflight({ target, params }) {
          if (wikiBuild && typeof params["collectionId"] === "string") wiki.collection({}, params["collectionId"]);
          return { kind: "ready", safeSummary: stages[wikiBuild ? "compile" : stage.parse(target.id)].summary };
        },
        execute(input, context) {
          const id = context.occurrence.occurrenceId;
          const controller = new AbortController();
          running.set(id, {
            planId: context.occurrence.plan.planId,
            controller,
            assertAdmissible: context.assertAdmissible,
          });
          const signal = AbortSignal.any([context.signal, lifetime, controller.signal]);
          const receipt = checkpoints.run(context, () => {
            const turn = queue.then(() => perform(input, { ...context, signal }));
            queue = turn.catch(() => undefined);
            return turn;
          });
          pendingReceipts.add(receipt);
          return receipt.finally(() => {
            pendingReceipts.delete(receipt);
            running.delete(id);
          });
        },
        async inspect(ref, { signal }) {
          const inspected = checkpoints.inspect(ref);
          if (wikiBuild || inspected.kind === "accepted") return inspected;
          signal.throwIfAborted();
          const rows = service.occurrences([actionId], { operationRef: ref });
          const row = rows[0];
          if (rows.length !== 1 || !row || row.actionId !== knowledgeAction || row.target.kind !== "knowledge-stage")
            return inspected;
          const { occurrence } = row;
          if (
            occurrence.operationRef !== ref ||
            occurrence.phase !== "dispatched" ||
            !["unknown", "running"].includes(occurrence.state)
          )
            return inspected;
          const effect = publishedReceipt(catalog.writer.snapshot(), occurrence, stage.parse(row.target.id));
          return effect ? { kind: "accepted", effect } : inspected;
        },
      });
      service.registerBuiltin(definition);
    };
    register(knowledgeAction, false);
    register(wikiAction, true);
    if (!api.vault.files.readOnly) {
      for (const name of stage.options)
        await service.ensureBuiltin(name === "compile" ? wikiDefinition : stageDefinition, stageTarget(name));
    }
    binding.assertActive();
    scheduler = service;
    armArchive();
    wakeDirty();
    return async () => {
      if (scheduler === service) scheduler = undefined;
      // The binding signal has stopped execution. Finish writing its receipts before closing the Vault.
      await Promise.allSettled(pendingReceipts);
    };
  });

  const history = (filter?: OwnedOccurrenceFilter) =>
    scheduler?.occurrences([knowledgeAction, wikiAction], filter) ?? [];
  const lastSuccess = (planId: string, snapshot: KnowledgeSnapshot) => {
    const latest = scheduler?.occurrences([knowledgeAction], { planId, latestCompletedBatch: true })[0];
    if (!latest || latest.occurrence.plan.planId !== planId || latest.target.id !== "consolidate") return null;
    const result = maintenance.work.result(snapshot, latest.occurrence.occurrenceId);
    if (!result || (result.state !== "committed" && result.state !== "no-op")) return null;
    return effectBatch(latest)?.completedAt ?? null;
  };

  function project(
    row: OwnedAutomationOccurrence,
    snapshot: KnowledgeSnapshot,
    successes: Map<string, string | null>,
  ): Job {
    const name = row.actionId === wikiAction ? "compile" : stage.parse(row.target.id);
    const { occurrence } = row;
    const { planId, revision } = occurrence.plan;
    const saved =
      name === "extract" || name === "index"
        ? readKnowledgeRecord(snapshot, resultPath(occurrence.occurrenceId), resultRecord)?.data
        : undefined;
    const processed = name === "consolidate" ? maintenance.work.result(snapshot, occurrence.occurrenceId) : undefined;
    const acknowledged = effectBatch(row);
    const batch = processed && (acknowledged ?? (occurrence.state === "unknown" ? processed.batch : undefined));
    if (name === "consolidate" && !successes.has(planId)) successes.set(planId, lastSuccess(planId, snapshot));
    const unconfirmed =
      name === "consolidate" &&
      !processed &&
      (occurrence.state === "unknown" || occurrence.state === "completed" || !!acknowledged);
    const input = run.input.safeParse(occurrence.timing.trigger === "manual" ? row.params["manualInput"] : undefined);
    let state: Job["state"];
    if (unconfirmed) state = "retry";
    else if (occurrence.state === "waiting") state = "pending";
    else if (occurrence.state === "running") state = "running";
    else
      state =
        processed?.state ??
        saved?.state ??
        (
          {
            completed: "committed",
            "no-change": "no-op",
            skipped: "no-op",
            missed: "no-op",
            cancelled: "cancelled",
            failed: "dead-letter",
            unknown: "retry",
          } as const
        )[occurrence.state];
    const reason: Job["reason"] = unconfirmed
      ? "SOURCE_PENDING_RECONCILIATION"
      : (saved?.reason ??
        (!processed && occurrence.state === "failed" && name !== "index" ? "MODEL_UNAVAILABLE" : undefined));
    const sourceId = input.success && input.data.sourceIds?.length === 1 ? input.data.sourceIds[0] : undefined;
    return {
      jobId: occurrence.occurrenceId,
      occurrenceId: occurrence.occurrenceId,
      planId,
      planRevision: revision,
      trigger: occurrence.timing.trigger,
      scheduledFor: occurrence.timing.trigger === "scheduled" ? occurrence.timing.scheduledFor : null,
      actualAt: occurrence.actualAt,
      batchId: batch?.id ?? null,
      completedAt: batch?.completedAt ?? null,
      lastSuccessfulAt:
        (occurrence.phase === "dispatched" && batch?.completedAt ? batch.completedAt : successes.get(planId)) ?? null,
      stage: name === "consolidate" && input.success ? input.data.stage : name,
      state,
      ...(processed && { maintenance: processed.maintenance }),
      ...(reason && { reason }),
      ...(sourceId && { sourceId }),
      updatedAt:
        processed?.updatedAt ??
        saved?.updatedAt ??
        occurrence.actualAt ??
        (occurrence.timing.trigger === "scheduled" ? occurrence.timing.scheduledFor : "1970-01-01T00:00:00Z"),
    };
  }

  const runStage = (
    ctx: CapabilityContext,
    name: Stage,
    input: JobRequest | KnowledgeCapabilityInput<"wiki.compile">,
  ) => {
    const known = stagePlan(name)?.detail;
    if (!known || !scheduler) return null;
    ctx.assertCapabilityCurrent?.();
    const admitted = scheduler.runNow(
      {
        planId: known.planId,
        expectedRevision: known.revision,
        intentId: automationIntentId(ctx.intentKey ?? ctx.idempotencyKey ?? ctx.requestId),
      },
      { manualInput: JSON.parse(JSON.stringify(input)) },
    );
    return admitted.outcome === "admitted" ? admitted.occurrence : null;
  };

  api.defineCapability(
    bindCapability(plan, (_ctx, { stage }) => {
      const known = stagePlan(stage);
      return {
        schedulerAvailable: !!scheduler,
        plan: known
          ? planProjection(
              known.detail,
              stage === "consolidate" ? lastSuccess(known.detail.planId, catalog.writer.snapshot()) : null,
            )
          : null,
      };
    }),
  );
  api.defineCapability(
    bindCapability(list, (_ctx, input) => {
      const rows = history(input.planId ? { planId: input.planId } : undefined).filter((row) => {
        const name = row.actionId === wikiAction ? "compile" : row.target.id;
        const requested = run.input.safeParse(row.params["manualInput"]);
        const wikiRequest =
          name === "compile" ? contracts["wiki.compile"].input.safeParse(row.params["manualInput"]) : undefined;
        const filter = requested.success ? requested.data : wikiRequest?.success ? wikiRequest.data : undefined;
        return (
          (!input.stage || (requested.success ? requested.data.stage : name) === input.stage) &&
          (!input.sourceId || filter?.sourceIds?.includes(input.sourceId)) &&
          (!input.scope || (!!filter?.scope && scopeMatches(filter.scope, input.scope)))
        );
      });
      const previous = input.cursor ? rows.findIndex(({ occurrence }) => occurrence.occurrenceId === input.cursor) : -1;
      if (input.cursor && previous < 0) throw errors.invalidInput("任务分页游标已失效");
      const snapshot = catalog.writer.snapshot();
      const successes = new Map<string, string | null>();
      const jobs = rows.slice(previous + 1, previous + 1 + input.limit).map((row) => project(row, snapshot, successes));
      return { jobs, ...(previous + 1 + jobs.length < rows.length && { nextCursor: jobs.at(-1)!.jobId }) };
    }),
  );
  api.defineCapability(
    bindCapability(read, (_ctx, input) => {
      const [row] = history({ occurrenceId: input.jobId });
      if (
        !row ||
        row.occurrence.occurrenceId !== input.jobId ||
        (input.planId && row.occurrence.plan.planId !== input.planId)
      )
        throw errors.notFound("知识任务");
      return project(row, catalog.writer.snapshot(), new Map());
    }),
  );
  api.defineCapability(
    bindCapability(run, (ctx, input): KnowledgeCapabilityOutput<"knowledge.jobs.run"> => {
      const receipt = receiptId(ctx);
      if (!scheduler) return { ...receipt, state: "blocked", reason: "scheduler-unavailable" };
      const selected = stage.safeParse(input.stage);
      const name = selected.success
        ? selected.data
        : maintenanceStage.safeParse(input.stage).success
          ? "consolidate"
          : undefined;
      if (!name) return { ...receipt, state: "blocked", reason: "stage-unavailable" };
      if (name !== "index" && !model.configured())
        return { ...receipt, state: "blocked", reason: "model-unconfigured" };
      const occurrence = runStage(ctx, name, input);
      return occurrence
        ? { ...receipt, state: "pending", runId: occurrence.occurrenceId, occurrenceId: occurrence.occurrenceId }
        : { ...receipt, state: "blocked", reason: "plan-unavailable" };
    }),
  );
  api.defineCapability(
    bindCapability(cancel, (ctx, input) => {
      ctx.assertCapabilityCurrent?.();
      const active = running.get(input.jobId);
      if (active) active.controller.abort();
      else if (!scheduler?.cancelOccurrence(input.jobId)) throw errors.notFound("知识任务");
      return { ...receiptId(ctx), state: "committed" as const };
    }),
  );
  return {
    wakeDirty,
    wiki,
    runWiki: (ctx: CapabilityContext, input: KnowledgeCapabilityInput<"wiki.compile">) =>
      runStage(ctx, "compile", input),
  };
}

function receiptId(ctx: CapabilityContext) {
  return { operationId: ctx.parentOperationId ?? ctx.requestId };
}

function planProjection(plan: z.infer<typeof AutomationPlanSummarySchema>, lastSuccessfulAt: string | null) {
  const { planId, revision, title, intent, availability, nextAt } = plan;
  return { planId, revision, title, intent, availability, nextAt, lastSuccessfulAt };
}
