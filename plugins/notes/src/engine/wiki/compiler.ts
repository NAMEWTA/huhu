import type { KnowledgeRunContext } from "../knowledge/run-context.js";
import { randomUUID } from "node:crypto";
import { lstatSync, mkdirSync } from "node:fs";
import path from "node:path/posix";
import {
  HuhuError,
  KnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeScope,
  type KnowledgeSource,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { versionOf, type OpStep } from "@huhu/vault";
import type { WikiActivity } from "../../shared/wiki.js";
import { assertUnlinkedPath } from "../vault-path.js";
import { knowledgeAccessResourceStep } from "../knowledge/access.js";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "../knowledge/catalog.js";
import type { registerKnowledgeModel } from "../knowledge/model-settings.js";
import { KnowledgeModelError, type KnowledgeModel, type KnowledgeModelBudget } from "../knowledge/model.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "../knowledge/normalize-source.js";
import { deniesAdmission, knowledgeIsolated } from "../knowledge/tombstones.js";
import { evidencePrefix } from "../knowledge/publication.js";
import {
  PAGE_TYPES,
  WIKI_STAGE_VERSION,
  asEvidence,
  evidenceRef,
  extractWikiSource,
  mergeFacts,
  organizeWiki,
  WikiStageError,
  type WikiExtraction,
} from "./pipeline.js";
import { mentionedTopics, reviewTopics, topicBatches } from "./incremental.js";
import {
  PREFIX,
  WikiStore,
  pageId,
  wikiBuildSummary,
  wikiShadow,
  type WikiBuildSummary,
  type WikiPublication,
} from "./store.js";

export type WikiInput = Pick<
  KnowledgeCapabilityInput<"wiki.compile">,
  "scope" | "sourceIds" | "collectionId" | "mode" | "budget"
>;
type Model = Pick<ReturnType<typeof registerKnowledgeModel>, "configured" | "stamp" | "run">;
type Write = Extract<OpStep, { action: "write" }>;
const buildId = () => "build-" + randomUUID().replaceAll("-", "");
const missing = { state: "unknown" as const, reason: "no_manifest" as const, gaps: [] };
const now = () => new Date().toISOString();
const authoritativelyLive = (source: KnowledgeSource) =>
  source.admittedHash === source.contentHash && source.permissions.wiki === true && source.permissions.model === true;
const sourcesPerBatch = 12;
const editsBlocked = "资料不存在或不可访问";

function bounded(budget: WikiInput["budget"]): KnowledgeModelBudget {
  const total = Math.min(120_000, budget?.maxTokens ?? 95_000);
  return {
    maxInputTokens: Math.min(total, 29_000),
    maxOutputTokens: 2400,
    maxTotalTokens: total,
    maxCalls: 24,
    maxRetries: 1,
    maxMs: Math.min(50_000, budget?.maxMs ?? 36_000),
    timeoutMs: 10_000,
    maxResponseBytes: Math.min(256 * 1024, budget?.maxBytes ?? 256 * 1024),
  };
}

export class WikiCompiler {
  readonly store: WikiStore;
  private readonly active = new Map<
    string,
    { occurrenceId: string; stage: NonNullable<WikiActivity>["stage"]; model?: KnowledgeModel }
  >();
  private readonly recent = new Map<string, NonNullable<WikiActivity>>();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    readonly model: Model,
  ) {
    this.store = new WikiStore(api, catalog);
  }

  collection(scope: KnowledgeScope, key?: string) {
    const current = this.store.collectionId(scope);
    if (key && key !== current) throw errors.notFound(editsBlocked);
    return current;
  }

  activity(scope: KnowledgeScope): WikiActivity {
    const id = this.collection(scope);
    const active = this.active.get(id);
    if (!active) return this.recent.get(id) ?? null;
    const usage = active.model?.usage();
    return {
      occurrenceId: active.occurrenceId,
      stage: active.stage,
      modelCalls: usage?.calls ?? 0,
      chargedTokens: usage?.chargedTokens ?? 0,
    };
  }

  nextBatch(): WikiInput | undefined {
    const view = this.catalog.writer.snapshot();
    for (const rel of view.entries(PREFIX.shadow)) {
      const row = readKnowledgeRecord(view, rel, wikiShadow)?.data;
      if (row?.continueAutomatically) return { scope: row.scope, sourceIds: row.sourceIds, mode: row.mode };
    }
  }

  private control(ctx: KnowledgeRunContext) {
    ctx.signal.throwIfAborted();
    if (!ctx.isCurrent()) throw errors.permissionDenied("Wiki 构建已取消");
  }

  async run(input: WikiInput, ctx: KnowledgeRunContext): Promise<"skipped" | "failed" | void> {
    const scope = input.scope ?? {};
    const collectionId = this.collection(scope, input.collectionId);
    if (this.active.has(collectionId)) return "skipped";
    const progress: NonNullable<ReturnType<typeof this.active.get>> = { occurrenceId: ctx.occurrenceId, stage: "plan" };
    this.active.set(collectionId, progress);
    const setStage = (stage: typeof progress.stage, model?: KnowledgeModel) => {
      progress.stage = stage;
      if (model) progress.model = model;
      this.api.events.publish("entity.changed", { kind: "wiki-activity", id: collectionId, op: "updated" });
    };
    try {
      return await this.build(input, scope, collectionId, buildId(), ctx, setStage);
    } finally {
      const final = this.activity(scope);
      if (final) {
        this.recent.delete(collectionId);
        this.recent.set(collectionId, final);
        if (this.recent.size > 64) this.recent.delete(this.recent.keys().next().value!);
      }
      this.active.delete(collectionId);
      this.api.events.publish("entity.changed", { kind: "wiki-activity", id: collectionId, op: "updated" });
    }
  }

  async markBlocked(scope: KnowledgeScope, collectionId?: string) {
    const collection = this.collection(scope, collectionId);
    if (this.active.has(collection)) return;
    await this.store.recordAttempt(
      collection,
      wikiBuildSummary.parse({
        buildId: buildId(),
        occurrenceId: "unadmitted",
        state: "blocked",
        freshness: {
          state: "missing",
          checkedAt: now(),
          manifestRevision: null,
          processedThrough: null,
          reason: "model_unavailable",
        },
        coverage: missing,
        manifest: { expected: 0, processed: 0, failed: 0, skipped: 0 },
        reason: "MODEL_UNAVAILABLE",
      }),
    );
  }

  private async build(
    input: WikiInput,
    scope: KnowledgeScope,
    collectionId: string,
    id: string,
    ctx: KnowledgeRunContext,
    report: (stage: NonNullable<WikiActivity>["stage"], model?: KnowledgeModel) => void,
  ): Promise<"skipped" | "failed" | void> {
    const manifest = { expected: 0, processed: 0, failed: 0, skipped: 0 };
    const work = { extracted: 0, reused: 0, backlog: 0, pendingTopics: 0, reviewedTopics: 0 };
    const gaps: Array<{ ref?: KnowledgeRef; reason: string }> = [];
    const checkedAt = now();
    let freshness: WikiBuildSummary["freshness"] = {
      state: "pending",
      checkedAt,
      manifestRevision: null,
      processedThrough: null,
      reason: "pending_build",
    };
    const update = (state: WikiBuildSummary["state"], reason?: WikiBuildSummary["reason"]): WikiBuildSummary => ({
      buildId: id,
      occurrenceId: ctx.occurrenceId,
      state,
      freshness,
      coverage:
        manifest.failed || manifest.skipped || state === "partial"
          ? { state: "partial", reason: "pending_sources", gaps: [...gaps] }
          : state === "success" || state === "no-op"
            ? { state: "complete" }
            : { ...missing, gaps: [...gaps] },
      manifest: { ...manifest },
      work: { ...work },
      ...(reason && { reason }),
    });
    try {
      this.control(ctx);
      await this.catalog.waitForReconciliation();
      this.control(ctx);
      let view = this.catalog.writer.snapshot();
      if (knowledgeIsolated(view)) return "skipped";
      if (!this.model.configured()) {
        await this.store.recordAttempt(collectionId, update("blocked", "MODEL_UNAVAILABLE"));
        return "failed";
      }
      let wikiRoot = this.catalog.managedRoots(view).wiki;
      if (!wikiRoot) {
        const preview = this.catalog.previewRoot("wiki");
        await this.catalog.acceptRoot(preview, false);
        wikiRoot = preview.root;
        view = this.catalog.writer.snapshot();
      }
      if (this.catalog.reconcileFailed) throw errors.versionConflict(String(view.commitSeq));
      const previous = this.store.build(view, collectionId);
      const shadowPath = PREFIX.shadow + collectionId + ".json";
      const staged = readKnowledgeRecord(view, shadowPath, wikiShadow);
      const selected = input.sourceIds ?? staged?.data.sourceIds ?? previous?.sourceIds;
      const corpus = this.store.corpus(view, scope, selected);
      const membershipRulesRevision =
        (previous?.collection.membershipRulesRevision ?? 0) + Number(!previous || previous.rules !== corpus.rules);
      const corpusEpoch =
        (previous?.collection.corpusEpoch ?? 0) +
        Number(!previous || previous.signature !== corpus.signature || previous.rules !== corpus.rules);
      const collection = { collectionId, membershipRulesRevision, corpusEpoch };
      const config = this.model.stamp();
      const processor = hashKnowledgeBytes(JSON.stringify([config, WIKI_STAGE_VERSION]));
      const signature = hashKnowledgeBytes(JSON.stringify([corpus.signature, corpus.rules, processor]));
      const policyEpoch = view.publication?.policyEpoch ?? 0;
      const deletionEpoch = view.publication?.deletionEpoch ?? 0;
      const pagesBefore = new Map(
        this.store
          .pages(view)
          .filter((page) => page.collection.collectionId === collectionId)
          .map((page) => [page.id, page]),
      );
      const versionsBefore = new Map(
        [...pagesBefore.values()].map((page) => [page.path, this.api.vault.files.currentVersion(page.path)]),
      );
      const shadow = staged?.data.signature === signature ? staged.data : undefined;
      const rebuilding = input.mode === "rebuild" || staged?.data.mode === "rebuild";
      const extractionGeneration = rebuilding ? (shadow?.id ?? id) : (previous?.extractionGeneration ?? null);
      const inputs = Object.fromEntries(
        corpus.members.map(({ sourceId, sourceRevision }) => [sourceId, sourceRevision]),
      );
      manifest.expected = selected ? new Set(selected).size : corpus.members.length + corpus.unsupported.length;
      freshness = { ...freshness, ...collection };
      await this.store.recordAttempt(collectionId, update("running"));
      if (!this.model.configured()) {
        await this.store.recordAttempt(collectionId, update("blocked", "MODEL_UNAVAILABLE"));
        return "failed";
      }
      const skipped = manifest.expected - corpus.members.length;
      manifest.skipped += Math.max(0, skipped);
      for (const source of corpus.unsupported)
        gaps.push({
          ref: KnowledgeRef.parse(`huhu://knowledge/source/${source.sourceId}?revision=${source.sourceRevision}`),
          reason: "当前 Wiki 解析器不支持此格式",
        });
      if (skipped > corpus.unsupported.length) gaps.push({ reason: "部分选定来源当前未获准或无法取得" });
      if (
        previous?.inputFingerprint === signature &&
        previous.build.coverage.state === "complete" &&
        previous.policyEpoch === policyEpoch &&
        previous.deletionEpoch === deletionEpoch &&
        !staged &&
        !rebuilding &&
        [...pagesBefore.values()].every((page) => this.currentHash(page.path) === page.renderedHash)
      ) {
        freshness = {
          ...collection,
          state: "current",
          checkedAt,
          manifestRevision: previous.build.freshness.manifestRevision,
          processedThrough: view.commitSeq,
        };
        manifest.processed = corpus.members.length;
        work.reused = corpus.members.length;
        await this.store.recordAttempt(collectionId, update("no-op"));
        return;
      }

      const cache: Write[] = [];
      const roots = new Map<string, string>();
      const sourcesByAge = this.catalog
        .sources(view)
        .filter((source) => source.locator.kind === "vault" && JSON.stringify(source.scope) === JSON.stringify(scope))
        .sort(
          (left, right) =>
            left.observedAt.localeCompare(right.observedAt) || left.sourceId.localeCompare(right.sourceId),
        );
      for (const source of sourcesByAge) {
        const root = vaultEvidenceRoot(source.contentHash);
        if (roots.has(root)) continue;
        const owner = this.store.evidenceRootOwner(view, collectionId, root);
        roots.set(root, owner ?? source.sourceId);
      }
      const extracts: WikiExtraction[] = [];
      const mentioned = new Set<string>();
      let assigned = 0;
      let retryAutomatically = false;
      const validateCorpus = () => {
        this.control(ctx);
        const current = this.store.corpus(view, scope, selected);
        if (
          this.catalog.reconcileFailed ||
          this.model.stamp() !== config ||
          current.signature !== corpus.signature ||
          current.rules !== corpus.rules
        ) {
          throw errors.versionConflict(String(corpusEpoch));
        }
      };
      const result = await this.model.run(bounded(input.budget), ctx.signal, async (provider) => {
        report("extractor", provider);
        for (let offset = 0; offset < corpus.members.length; offset += 2) {
          this.control(ctx);
          const batch = await Promise.all(
            corpus.members.slice(offset, offset + 2).map(async (source) => {
              const { sourceId, sourceRevision } = source;
              const ref = KnowledgeRef.parse(`huhu://knowledge/source/${sourceId}?revision=${sourceRevision}`);
              const cacheKey = hashKnowledgeBytes(
                JSON.stringify([
                  sourceId,
                  sourceRevision,
                  source.scope,
                  source.parserVersion,
                  deletionEpoch,
                  config,
                  WIKI_STAGE_VERSION,
                  extractionGeneration,
                ]),
              );
              try {
                if (corpus.pending.has(sourceId) || !authoritativelyLive(source))
                  return { gap: { ref, reason: "来源修订待重新接纳" }, skipped: true as const };
                if (roots.get(vaultEvidenceRoot(source.contentHash)) !== sourceId)
                  return { retained: { facts: [], questions: [], topics: [] } };
                const retained = this.store.cache(view, cacheKey);
                if (retained) return { retained, source };
                if (assigned >= sourcesPerBatch) return { deferred: true as const };
                assigned++;
                const body = await this.catalog.readRevision(sourceId, sourceRevision, view);
                if (/<!--\s*(?:huhu:wiki:generated|knowledge:)|huhu:\/\/knowledge\/(?:wiki|memory)\//u.test(body)) {
                  return { gap: { ref, reason: "派生材料等待独立来源核对" }, skipped: true as const };
                }
                const parsed = await extractWikiSource(provider, { source, body }, ctx.signal);
                return {
                  source,
                  cacheKey,
                  parsed: {
                    facts: parsed.facts.filter(
                      (fact) => !deniesAdmission(view, fact.statement, fact.evidence.map(evidenceRef)),
                    ),
                    questions: parsed.questions.filter((question) => !deniesAdmission(view, question.question, [])),
                    topics: mentionedTopics(body, pagesBefore.values()),
                  },
                };
              } catch (error) {
                this.control(ctx);
                return {
                  gap: {
                    ref,
                    reason:
                      error instanceof WikiStageError
                        ? error.reason
                        : error instanceof KnowledgeModelError
                          ? error.reason
                          : "revision-unavailable",
                  },
                  skipped: false as const,
                };
              }
            }),
          );
          for (const row of batch) {
            if (row.deferred) work.backlog++;
            else if (row.gap) {
              gaps.push(row.gap);
              if (row.skipped) manifest.skipped++;
              else manifest.failed++;
            } else {
              const extract = row.parsed ?? row.retained;
              if (!extract) continue;
              manifest.processed++;
              extracts.push(extract);
              if (row.source && previous?.inputs[row.source.sourceId] !== row.source.sourceRevision) {
                for (const key of extract.topics) mentioned.add(key);
              }
              if (row.parsed) {
                work.extracted++;
                cache.push(this.store.cacheStep(row.cacheKey, row.parsed));
              } else work.reused++;
            }
          }
          if (offset % 12 === 0) await this.store.recordAttempt(collectionId, update("running"));
        }
        if (
          work.backlog ||
          (!manifest.processed && manifest.expected) ||
          ((previous || rebuilding) && (manifest.failed || manifest.skipped > corpus.unsupported.length))
        )
          return;

        const facts = mergeFacts(extracts);
        const questions = [
          ...new Map(extracts.flatMap((item) => item.questions.map((row) => [row.id, row] as const))).values(),
        ];
        const previousPages =
          previous?.pageIds.flatMap((pageId) => {
            const page = pagesBefore.get(pageId);
            return page ? [page] : [];
          }) ?? [];
        const review = reviewTopics(
          facts,
          questions,
          previousPages,
          mentioned,
          !previous || previous.signature !== corpus.signature,
          rebuilding || (!!previous && previous.processor !== processor),
        );
        work.reviewedTopics = review.changed.size;
        const oldOrder = previousPages.flatMap(({ facts }) => facts.map(({ key }) => key));
        const ordered = [...new Set([...oldOrder, ...facts.map(({ key }) => key), ...questions.map(({ key }) => key)])];
        if (!review.facts.length && !review.questions.length) {
          return { facts: review.stableFacts, questions: review.stableQuestions, order: ordered };
        }
        const inBuild = new Map(corpus.members.map((row) => [row.sourceId, row]));
        const summaries = previousPages
          .filter(
            (page) =>
              page.facts.length &&
              page.facts.every((fact) =>
                fact.evidence.every((edge) => {
                  const source = inBuild.get(edge.sourceId);
                  return source?.sourceRevision === edge.sourceRevision && authoritativelyLive(source);
                }),
              ),
          )
          .map((page) =>
            page.facts
              .slice(0, 3)
              .map((fact) => fact.statement)
              .join("\n"),
          );
        const texts = new Map<string, Buffer>();
        const reviewed = {
          facts: [...review.stableFacts],
          questions: [...review.stableQuestions],
          topics: [] as string[],
        };
        const tasks = topicBatches(review.facts, review.questions);
        let finalizedNow = 0;
        const limit = Math.max(1, Math.floor((21 - assigned) / 3));
        for (const batch of tasks) {
          const cacheKey = hashKnowledgeBytes(
            JSON.stringify(["wiki-review", signature, extractionGeneration, policyEpoch, deletionEpoch, batch]),
          );
          let computed = this.store.cache(view, cacheKey);
          if (!computed && finalizedNow >= limit) {
            retryAutomatically = true;
            work.pendingTopics++;
            continue;
          }
          if (!computed) {
            finalizedNow++;
            for (const sourceId of new Set(
              batch.facts.flatMap(({ evidence }) => evidence.map(({ sourceId }) => sourceId)),
            )) {
              if (texts.has(sourceId)) continue;
              this.control(ctx);
              const source = inBuild.get(sourceId)!;
              texts.set(sourceId, Buffer.from(await this.catalog.readRevision(sourceId, source.sourceRevision, view)));
            }
            try {
              const result = await organizeWiki(
                provider,
                batch.facts,
                batch.questions,
                summaries,
                (edge) => {
                  const quote = texts.get(edge.sourceId)?.subarray(edge.start, edge.end);
                  if (!quote || hashKnowledgeBytes(quote) !== edge.quoteHash)
                    throw new WikiStageError("invalid-evidence");
                  return quote.toString("utf8");
                },
                ctx.signal,
                report,
              );
              computed = { facts: result.facts, questions: result.questions, topics: result.order };
              cache.push(this.store.cacheStep(cacheKey, computed));
            } catch (error) {
              this.control(ctx);
              if (!(error instanceof WikiStageError) && !(error instanceof KnowledgeModelError)) throw error;
              gaps.push({ reason: error.reason });
              return;
            }
          }
          reviewed.facts.push(...computed.facts);
          reviewed.questions.push(...computed.questions);
          reviewed.topics.push(...computed.topics);
        }
        if (work.pendingTopics) return;
        return {
          facts: reviewed.facts,
          questions: reviewed.questions,
          order: [...new Set(previous ? [...ordered, ...reviewed.topics] : [...reviewed.topics, ...ordered])],
        };
      });
      this.control(ctx);
      if (!result) {
        const wakeNext = retryAutomatically || (work.backlog > 0 && cache.length > 0);
        if (cache.length || staged)
          await this.catalog.writer.commit({
            expectedCommitSeq: view.commitSeq,
            expectedEpochs: { policyEpoch, deletionEpoch },
            intentKey: "wiki-source-batch:" + ctx.occurrenceId,
            fingerprint: signature,
            writes: [
              ...cache,
              knowledgeRecordStep(
                shadowPath,
                wikiShadow.parse({
                  signature,
                  id: extractionGeneration,
                  scope,
                  sourceIds: selected,
                  mode: rebuilding ? "rebuild" : "incremental",
                  continueAutomatically: wakeNext,
                }),
                staged?.version ?? null,
              ),
            ],
            fence: validateCorpus,
          });
        if (work.backlog) gaps.push({ reason: `还有 ${work.backlog} 份来源等待下一批` });
        if (work.pendingTopics) gaps.push({ reason: `还有 ${work.pendingTopics} 批主题检查待完成` });
        if (wakeNext) ctx.wake(1000);
        await this.store.recordAttempt(
          collectionId,
          update(manifest.processed ? "partial" : "failed", "COVERAGE_INCOMPLETE"),
        );
        return wakeNext ? "skipped" : "failed";
      }

      report("publish");
      const rootPath = path.join(wikiRoot, this.store.scopeFolder(scope));
      assertUnlinkedPath(this.api.vault.files, rootPath);
      const sources = new Map(corpus.members.map((row) => [row.sourceId, row]));
      const complete = !manifest.failed && !manifest.skipped;
      freshness = {
        ...collection,
        state: complete ? "current" : "unknown",
        checkedAt,
        manifestRevision: `r${view.commitSeq + 1}`,
        processedThrough: complete ? view.commitSeq + 1 : null,
        ...(!complete && { reason: "source_unreachable" as const }),
      };
      const summary = update(complete ? "success" : "partial", complete ? undefined : "COVERAGE_INCOMPLETE");
      const drafts = this.store.drafts(
        view,
        collectionId,
        rootPath,
        result.facts,
        result.questions,
        result.order,
        scope,
        pagesBefore,
      );
      const generatedAt = now();
      const pages = drafts.map((draft) => {
        const prior = pagesBefore.get(pageId(collectionId, draft.key));
        const allBefore = prior?.category === "index" ? [...pagesBefore.values()] : prior ? [prior] : [];
        const bindings = new Map(
          allBefore.flatMap((page) =>
            page.facts
              .flatMap((fact) => fact.evidence)
              .map((edge) => [edge.sourceId, { id: edge.sourceId, scope: edge.scope }] as const),
          ),
        );
        for (const page of allBefore)
          for (const sourceId of page.sourceIds) {
            if (!bindings.has(sourceId))
              bindings.set(sourceId, { id: sourceId, scope: this.catalog.source(sourceId, view)?.scope ?? page.scope });
          }
        return this.store.prepare(
          draft,
          rootPath,
          collection,
          scope,
          {
            inputManifestHash: signature,
            coverage: summary.coverage,
            generatedAt,
          },
          prior,
          { bindings: [...bindings.values()], deletionEpoch: previous?.deletionEpoch ?? deletionEpoch },
          undefined,
          view,
        );
      });
      const allSourceIds = [...new Set(pages.flatMap(({ page }) => page.sourceIds))];
      const pageIds = pages.map(({ page }) => page.id);
      const writes: Write[] = [...cache];
      const nextVersions = new Map<string, string>();
      const audit: WikiPublication["checks"] = [];
      const storedEvidence = new Set<string>();
      const storedRoots = new Set<string>();
      for (const prepared of pages) {
        const page = prepared.page;
        const previousPage = pagesBefore.get(page.id);
        if (versionsBefore.has(prepared.path) && versionsBefore.get(prepared.path) !== prepared.version)
          throw errors.versionConflict(prepared.version ?? "");
        const copied = prepared.steps[0];
        if (!versionsBefore.has(prepared.path)) versionsBefore.set(prepared.path, prepared.version);
        if (copied) nextVersions.set(prepared.path, versionOf(copied.bytes));
        if (prepared.steps.length || !previousPage) writes.push(...prepared.steps, ...this.store.pageSteps(view, page));
        const sourceIds = page.category === "index" ? allSourceIds : page.sourceIds;
        const bindings = sourceIds.map((sourceId) => {
          const source = sources.get(sourceId);
          if (!source) throw errors.notFound(editsBlocked);
          return { id: sourceId, scope: source.scope };
        });
        const dependencies = new Map(
          [...bindings, ...(page.authoredScope ?? [])].map((binding) => [binding.id, binding]),
        );
        const authority = knowledgeAccessResourceStep(
          {
            id: page.id,
            path: page.path,
            scope,
            revision: page.revision,
            contentHash: page.renderedHash,
            purposes: page.override ? [] : ["recall", "evidence", "export"],
            state: "admitted",
            wiki: {
              deletionEpoch: page.authoredEpoch ?? deletionEpoch,
              sources: [...dependencies.values()],
              editable: page.category !== "schema" && page.category !== "usage",
            },
          },
          view,
        );
        if (!view.read(authority.path)?.bytes.equals(Buffer.from(authority.bytes))) writes.push(authority);
        const unchanged =
          previousPage &&
          JSON.stringify(previousPage.facts) === JSON.stringify(page.facts) &&
          JSON.stringify(previousPage.questions) === JSON.stringify(page.questions);
        audit.push({ pageId: page.id, reason: unchanged ? "完整语料核对后结论与证据未变" : "依据冻结语料重新整理" });
        for (const fact of page.facts) {
          for (const edge of fact.evidence) {
            const rel = `${evidencePrefix}${edge.evidenceId}.json`;
            if (storedEvidence.has(rel)) continue;
            storedEvidence.add(rel);
            if (!view.read(rel)) writes.push(knowledgeRecordStep(rel, asEvidence(edge, checkedAt), null));
            const root = PREFIX.roots + collectionId + "/" + edge.root + ".json";
            if (!storedRoots.has(root) && !view.read(root)) {
              storedRoots.add(root);
              writes.push(knowledgeRecordStep(root, { sourceId: edge.sourceId }, null));
            }
            const access = PREFIX.evidence + edge.evidenceId + ".json";
            writes.push(
              knowledgeRecordStep(access, { scope: edge.scope, deletionEpoch }, view.read(access)?.version ?? null),
            );
          }
        }
      }
      for (const prior of pagesBefore.values()) {
        if (pageIds.includes(prior.id)) continue;
        writes.push(
          knowledgeAccessResourceStep(
            {
              id: prior.id,
              path: prior.path,
              scope: prior.scope,
              revision: prior.revision,
              contentHash: prior.renderedHash,
              purposes: [],
              state: "withdrawn",
            },
            view,
          ),
        );
        audit.push({ pageId: prior.id, reason: "当前集合已无受支持的结论或待答问题" });
      }
      const rel = PREFIX.builds + collectionId + ".json";
      const published: WikiPublication = {
        collection,
        scope,
        signature: corpus.signature,
        rules: corpus.rules,
        inputFingerprint: signature,
        extractionGeneration,
        processor,
        inputs,
        build: summary,
        lastSuccessful: complete ? summary : (previous?.lastSuccessful ?? null),
        pageIds,
        policyEpoch,
        deletionEpoch,
        checks: audit,
        ...(selected && { sourceIds: [...selected].sort() }),
      };
      writes.push(knowledgeRecordStep(rel, published, view.read(rel)?.version ?? null));
      const checkInputs = () => {
        validateCorpus();
        for (const [location, before] of versionsBefore) {
          const actual = this.api.vault.files.currentVersion(location);
          if (actual !== before && actual !== nextVersions.get(location)) throw errors.versionConflict(actual ?? "");
        }
      };
      await this.catalog.writer.commit({
        expectedCommitSeq: view.commitSeq,
        expectedEpochs: { policyEpoch, deletionEpoch },
        intentKey: `wiki:${ctx.occurrenceId}`,
        fingerprint: signature,
        collections: [collection],
        writes,
        ...(staged && { removes: [shadowPath] }),
        fence: checkInputs,
      });
      for (const directory of Object.values(PAGE_TYPES)) {
        const location = path.join(rootPath, directory);
        assertUnlinkedPath(this.api.vault.files, location);
        mkdirSync(this.api.vault.files.abs(location), { recursive: true });
      }
      for (const prepared of pages)
        if (prepared.steps.length)
          this.api.events.publish("vault.fileChanged", {
            path: prepared.path,
            change: prepared.version ? "modified" : "created",
          });
      await this.store.recordAttempt(collectionId, summary);
      if (!complete) return "failed";
    } catch (error) {
      const cancelled = !ctx.isCurrent() || ctx.signal.aborted;
      if (manifest.expected > manifest.processed + manifest.failed + manifest.skipped) {
        manifest.skipped = manifest.expected - manifest.processed - manifest.failed;
      }
      const reason = cancelled
        ? "构建已取消"
        : error instanceof WikiStageError || error instanceof KnowledgeModelError
          ? error.reason
          : error instanceof HuhuError && error.code === "VERSION_CONFLICT"
            ? "构建期间的来源、授权或目标版本已改变"
            : "构建未能发布";
      gaps.push({ reason });
      freshness = { ...freshness, state: "unknown", reason: "pending_build" };
      await this.store
        .recordAttempt(
          collectionId,
          update(cancelled ? "cancelled" : "failed", cancelled ? undefined : "COVERAGE_INCOMPLETE"),
        )
        .catch(() => undefined);
      return cancelled ? "skipped" : "failed";
    }
  }

  private currentHash(rel: string) {
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    const file = stat?.isFile() && stat.size <= 10 * 1024 * 1024 && this.api.vault.files.read(rel);
    return file && hashKnowledgeBytes(file.bytes);
  }
}
