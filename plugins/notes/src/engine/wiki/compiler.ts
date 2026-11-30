import { randomUUID } from "node:crypto";
import { lstatSync, mkdirSync } from "node:fs";
import path from "node:path/posix";
import {
  HuhuError, KnowledgeClaim, KnowledgeRef, errors,
  type KnowledgeCapabilityInput, type KnowledgeScope, type KnowledgeSource, type PeriodicRunContext,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { versionOf, type OpStep } from "@huhu/vault";
import { assertUnlinkedPath } from "../vault-path.js";
import { knowledgeAccessResourceStep } from "../knowledge/access.js";
import { knowledgeRecordStep, type KnowledgeCatalog } from "../knowledge/catalog.js";
import type { registerKnowledgeModel } from "../knowledge/model-settings.js";
import { KnowledgeModelError, type KnowledgeModelBudget } from "../knowledge/model.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "../knowledge/normalize-source.js";
import { deniesAdmission, knowledgeIsolated } from "../knowledge/tombstones.js";
import { KNOWLEDGE_DIR } from "../knowledge/publication.js";
import { PAGE_TYPES, WIKI_STAGE_VERSION, asEvidence, evidenceRef, extractWikiSource, mergeFacts, organizeWiki, WikiStageError, type WikiExtraction } from "./pipeline.js";
import { PREFIX, WikiStore, pageId, wikiBuildSummary, type WikiBuildSummary, type WikiPage, type WikiPublication } from "./store.js";

export type WikiInput = Pick<KnowledgeCapabilityInput<"wiki.compile">, "scope" | "sourceIds" | "collectionId" | "mode" | "budget">;
type Model = Pick<ReturnType<typeof registerKnowledgeModel>, "configured" | "stamp" | "run">;
type Write = Extract<OpStep, { action: "write" }>;
const buildId = () => "build-" + randomUUID().replaceAll("-", "");
const missing = { state: "unknown" as const, reason: "no_manifest" as const, gaps: [] };
const now = () => new Date().toISOString();
const authoritativelyLive = (source: KnowledgeSource) => source.admittedHash === source.contentHash && source.permissions.wiki === true && source.permissions.model === true;
const editsBlocked = "资料不存在或不可访问";

function bounded(budget: WikiInput["budget"]): KnowledgeModelBudget {
  const total = Math.min(120_000, budget?.maxTokens ?? 95_000);
  return { maxInputTokens: Math.min(total, 29_000), maxOutputTokens: 2400, maxTotalTokens: total, maxCalls: 24, maxRetries: 1,
    maxMs: Math.min(50_000, budget?.maxMs ?? 36_000), timeoutMs: 10_000, maxResponseBytes: Math.min(256 * 1024, budget?.maxBytes ?? 256 * 1024) };
}

export class WikiCompiler {
  readonly store: WikiStore;
  private readonly running = new Set<string>();

  constructor(private readonly api: HuhuApi, private readonly catalog: KnowledgeCatalog, readonly model: Model) {
    this.store = new WikiStore(api, catalog);
  }

  collection(scope: KnowledgeScope, key?: string) {
    const current = this.store.collectionId(scope);
    if (key && key !== current) throw errors.notFound(editsBlocked);
    return current;
  }

  private control(ctx: PeriodicRunContext) {
    ctx.signal.throwIfAborted();
    if (!ctx.isCurrent()) throw errors.permissionDenied("Wiki 构建已取消");
  }

  async run(input: WikiInput, ctx: PeriodicRunContext): Promise<"skipped" | "failed" | void> {
    const scope = input.scope ?? {};
    const collectionId = this.collection(scope, input.collectionId);
    if (this.running.has(collectionId)) return "skipped";
    this.running.add(collectionId);
    const version = buildId();
    try {
      return await this.build(input, scope, collectionId, version, ctx);
    } finally {
      this.running.delete(collectionId);
    }
  }

  async markBlocked(scope: KnowledgeScope, collectionId?: string) {
    const collection = this.collection(scope, collectionId);
    if (this.running.has(collection)) return;
    await this.store.recordAttempt(collection, wikiBuildSummary.parse({
      buildId: buildId(), occurrenceId: "unadmitted", state: "blocked", freshness: {
        state: "missing", checkedAt: now(), manifestRevision: null, processedThrough: null, reason: "model_unavailable",
      }, coverage: missing, manifest: { expected: 0, processed: 0, failed: 0, skipped: 0 }, reason: "MODEL_UNAVAILABLE",
    }));
  }

  private async build(input: WikiInput, scope: KnowledgeScope, collectionId: string, id: string, ctx: PeriodicRunContext): Promise<"skipped" | "failed" | void> {
    const manifest = { expected: 0, processed: 0, failed: 0, skipped: 0 };
    const gaps: Array<{ ref?: KnowledgeRef; reason: string }> = [];
    const checkedAt = now();
    let freshness: WikiBuildSummary["freshness"] = { state: "pending", checkedAt, manifestRevision: null, processedThrough: null, reason: "pending_build" };
    const update = (state: WikiBuildSummary["state"], reason?: WikiBuildSummary["reason"]): WikiBuildSummary => ({
      buildId: id, occurrenceId: ctx.occurrenceId, state, freshness,
      coverage: manifest.failed || manifest.skipped || state === "partial"
        ? { state: "partial", reason: "pending_sources", gaps: [...gaps] }
        : state === "success" || state === "no-op" ? { state: "complete" } : { ...missing, gaps: [...gaps] },
      manifest: { ...manifest }, ...(reason && { reason }),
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
        await this.catalog.acceptRoot(preview, preview.exists && preview.entries.length === 0);
        wikiRoot = preview.root;
        view = this.catalog.writer.snapshot();
      }
      if (this.catalog.reconcileFailed) throw errors.versionConflict(String(view.commitSeq));
      const previous = this.store.build(view, collectionId);
      const selected = input.sourceIds ?? previous?.sourceIds;
      const corpus = this.store.corpus(view, scope, selected);
      const membershipRulesRevision = (previous?.collection.membershipRulesRevision ?? 0) + Number(!previous || previous.rules !== corpus.rules);
      const corpusEpoch = (previous?.collection.corpusEpoch ?? 0) + Number(!previous || previous.signature !== corpus.signature || previous.rules !== corpus.rules);
      const collection = { collectionId, membershipRulesRevision, corpusEpoch };
      const config = this.model.stamp();
      const signature = hashKnowledgeBytes(JSON.stringify([corpus.signature, corpus.rules, config, WIKI_STAGE_VERSION]));
      const policyEpoch = view.publication?.policyEpoch ?? 0;
      const deletionEpoch = view.publication?.deletionEpoch ?? 0;
      const pagesBefore = new Map(this.store.pages(view).filter((page) => page.collection.collectionId === collectionId).map((page) => [page.id, page]));
      const versionsBefore = new Map([...pagesBefore.values()].map((page) => [page.path, this.api.vault.files.currentVersion(page.path)]));
      manifest.expected = selected ? new Set(selected).size : corpus.members.length;
      if (manifest.expected > 60) throw errors.invalidInput("一次构建最多处理 60 份来源");
      freshness = { ...freshness, ...collection };
      await this.store.recordAttempt(collectionId, update("running"));
      if (!this.model.configured()) {
        await this.store.recordAttempt(collectionId, update("blocked", "MODEL_UNAVAILABLE"));
        return "failed";
      }
      const skipped = manifest.expected - corpus.members.length;
      manifest.skipped += Math.max(0, skipped);
      if (skipped > 0) gaps.push({ reason: "部分选定来源当前未获准或无法取得" });
      if (previous?.inputFingerprint === signature && previous.build.coverage.state === "complete" && previous.policyEpoch === policyEpoch && previous.deletionEpoch === deletionEpoch && input.mode !== "rebuild"
        && [...pagesBefore.values()].every((page) => this.currentHash(page.path) === page.renderedHash)) {
        freshness = { ...collection, state: "current", checkedAt, manifestRevision: previous.build.freshness.manifestRevision, processedThrough: view.commitSeq };
        manifest.processed = corpus.members.length;
        await this.store.recordAttempt(collectionId, update("no-op"));
        return;
      }

      const cache: Write[] = [];
      const roots = new Map<string, string>();
      const sourcesByAge = this.catalog.sources(view).filter((source) => source.locator.kind === "vault"
        && JSON.stringify(source.scope) === JSON.stringify(scope))
        .sort((left, right) => left.observedAt.localeCompare(right.observedAt) || left.sourceId.localeCompare(right.sourceId));
      for (const source of sourcesByAge) {
        const root = vaultEvidenceRoot(source.contentHash);
        if (roots.has(root)) continue;
        const owner = this.store.evidenceRootOwner(view, collectionId, root);
        roots.set(root, owner ?? source.sourceId);
      }
      const extracts: WikiExtraction[] = [];
      const result = await this.model.run(bounded(input.budget), ctx.signal, async (provider) => {
        // Two workers return independent values. Neither receives a write port.
        for (let offset = 0; offset < corpus.members.length; offset += 2) {
          this.control(ctx);
          const batch = await Promise.all(corpus.members.slice(offset, offset + 2).map(async (source) => {
            const { sourceId, sourceRevision } = source;
            const ref = KnowledgeRef.parse(`huhu://knowledge/source/${sourceId}?revision=${sourceRevision}`);
            const cacheKey = hashKnowledgeBytes(JSON.stringify([sourceId, sourceRevision, source.scope, source.parserVersion, deletionEpoch, config, WIKI_STAGE_VERSION]));
            try {
              if (corpus.pending.has(sourceId) || !authoritativelyLive(source)) return { gap: { ref, reason: "来源修订待重新接纳" }, skipped: true as const };
              if (roots.get(vaultEvidenceRoot(source.contentHash)) !== sourceId) return { retained: { facts: [], questions: [] } as WikiExtraction };
              const retained = input.mode !== "rebuild" && this.store.cache(view, cacheKey);
              if (retained) return { sourceId, retained };
              const body = await this.catalog.readRevision(sourceId, sourceRevision, view);
              if (/<!--\s*(?:huhu:wiki:generated|knowledge:)|huhu:\/\/knowledge\/(?:wiki|memory)\//u.test(body)) {
                return { gap: { ref, reason: "派生材料等待独立来源核对" }, skipped: true as const };
              }
              const parsed = await extractWikiSource(provider, { source, body }, ctx.signal);
              parsed.facts = parsed.facts.filter((fact) => !deniesAdmission(view, fact.statement, fact.evidence.map(evidenceRef)));
              parsed.questions = parsed.questions.filter((question) => !deniesAdmission(view, question.question, []));
              return { parsed, cacheKey };
            } catch (error) {
              this.control(ctx);
              return { gap: { ref, reason: error instanceof WikiStageError ? error.reason : error instanceof KnowledgeModelError ? error.reason : "revision-unavailable" }, skipped: false as const };
            }
          }));
          for (const result of batch) {
            if (result.gap) {
              gaps.push(result.gap);
              if (result.skipped) manifest.skipped++;
              else manifest.failed++;
            } else {
              manifest.processed++;
              if (result.parsed) {
                extracts.push(result.parsed);
                if (!this.store.cache(view, result.cacheKey)) cache.push(this.store.cacheStep(result.cacheKey, result.parsed));
              } else {
                if (result.retained) extracts.push(result.retained);
              }
            }
          }
          await this.store.recordAttempt(collectionId, update("running"));
        }
        if (!manifest.processed && manifest.expected || previous && (manifest.failed || manifest.skipped)) return;
        const facts = mergeFacts(extracts);
        const questions = extracts.flatMap((item) => item.questions);
        // Resolver only sees summaries supported by the exact frozen, presently authorized source revisions.
        const inBuild = new Map(corpus.members.map((row) => [row.sourceId, row]));
        const summaries = [...pagesBefore.values()].filter((page) => page.facts.length && page.facts.every((fact) => fact.evidence.every((edge) => {
          const source = inBuild.get(edge.sourceId);
          return source?.sourceRevision === edge.sourceRevision && authoritativelyLive(source);
        }))).map((page) => page.facts.slice(0, 3).map((fact) => fact.statement).join("\n"));
        const texts = new Map<string, Buffer>();
        for (const source of corpus.members) {
          if (!facts.some(({ evidence }) => evidence.some(({ sourceId }) => sourceId === source.sourceId))) continue;
          this.control(ctx);
          texts.set(source.sourceId, Buffer.from(await this.catalog.readRevision(source.sourceId, source.sourceRevision, view)));
        }
        return organizeWiki(provider, facts, questions, summaries, (edge) => {
          const quote = texts.get(edge.sourceId)?.subarray(edge.start, edge.end);
          if (!quote || hashKnowledgeBytes(quote) !== edge.quoteHash) throw new WikiStageError("invalid-evidence");
          return quote.toString("utf8");
        }, ctx.signal);
      });
      this.control(ctx);
      if (!result) {
        await this.store.recordAttempt(collectionId, update(manifest.processed ? "partial" : "failed", "COVERAGE_INCOMPLETE"));
        return "failed";
      }

      const rootPath = path.join(wikiRoot, this.store.scopeFolder(scope));
      assertUnlinkedPath(this.api.vault.files, rootPath);
      const sources = new Map(corpus.members.map((row) => [row.sourceId, row]));
      const complete = !manifest.failed && !manifest.skipped;
      freshness = {
        ...collection, state: complete ? "current" : "unknown", checkedAt, manifestRevision: `r${view.commitSeq + 1}`,
        processedThrough: view.commitSeq + 1, ...(!complete && { reason: "source_unreachable" as const }),
      };
      const summary = update(complete ? "success" : "partial", complete ? undefined : "COVERAGE_INCOMPLETE");
      const drafts = this.store.drafts(collectionId, rootPath, result.facts, result.questions, result.order, scope);
      const pages = drafts.map((draft) => {
        const prior = pagesBefore.get(pageId(collectionId, draft.key));
        const allBefore = prior?.category === "index" ? [...pagesBefore.values()] : prior ? [prior] : [];
        const bindings = new Map(allBefore.flatMap((page) => page.facts.flatMap((fact) => fact.evidence)
          .map((edge) => [edge.sourceId, { id: edge.sourceId, scope: edge.scope }] as const)));
        for (const page of allBefore) for (const sourceId of page.sourceIds) {
          if (!bindings.has(sourceId)) bindings.set(sourceId, { id: sourceId, scope: this.catalog.source(sourceId, view)?.scope ?? page.scope });
        }
        return this.store.prepare(draft, rootPath, collection, scope, {
          inputManifestHash: signature, coverage: summary.coverage, generatedAt: checkedAt,
        }, prior, { bindings: [...bindings.values()], deletionEpoch: previous?.deletionEpoch ?? deletionEpoch });
      });
      const allSourceIds = [...new Set(pages.flatMap(({ page }) => page.sourceIds))];
      const pageIds = pages.map(({ page }) => page.id);
      const writes: Write[] = [...cache];
      const nextVersions = new Map<string, string>();
      const audit: WikiPublication["checks"] = [];
      const storedFacts = new Set<string>();
      const storedEvidence = new Set<string>();
      const storedRoots = new Set<string>();
      for (const prepared of pages) {
        const page = prepared.page;
        const previousPage = pagesBefore.get(page.id);
        if (versionsBefore.has(prepared.path) && versionsBefore.get(prepared.path) !== prepared.version) throw errors.versionConflict(prepared.version ?? "");
        const copied = prepared.steps[0];
        if (!versionsBefore.has(prepared.path)) versionsBefore.set(prepared.path, prepared.version);
        if (copied) nextVersions.set(prepared.path, versionOf(copied.bytes));
        writes.push(...prepared.steps, ...this.store.pageSteps(view, page));
        const sourceIds = page.category === "index" ? allSourceIds : page.sourceIds;
        const bindings = sourceIds.map((sourceId) => {
          const source = sources.get(sourceId);
          if (!source) throw errors.notFound(editsBlocked);
          return { id: sourceId, scope: source.scope };
        });
        const dependencies = new Map([...bindings, ...page.authoredScope ?? []].map((binding) => [binding.id, binding]));
        writes.push(knowledgeAccessResourceStep({
          id: page.id, path: page.path, scope, revision: page.revision, contentHash: page.renderedHash,
          purposes: ["recall", "evidence", "export"], state: "admitted",
          wiki: { deletionEpoch: page.authoredEpoch ?? deletionEpoch, sources: [...dependencies.values()], editable: page.category !== "schema" && page.category !== "usage" },
        }, view));
        const unchanged = previousPage && JSON.stringify(previousPage.facts) === JSON.stringify(page.facts) && JSON.stringify(previousPage.questions) === JSON.stringify(page.questions);
        audit.push({ pageId: page.id, reason: unchanged ? "完整语料核对后结论与证据未变" : "依据冻结语料重新整理" });
        for (const fact of page.facts) {
          if (!storedFacts.has(fact.id)) {
            storedFacts.add(fact.id);
            const revision = "r-" + hashKnowledgeBytes(JSON.stringify(fact)).slice(0, 24);
            const claim = KnowledgeClaim.parse({
              claimId: fact.id, revision, subjectId: page.id, predicate: fact.predicate, value: fact.statement,
              ...(fact.qualifier && { qualifier: fact.qualifier }), scope,
              time: { validFrom: fact.validFrom, validTo: fact.validTo, recordedAt: checkedAt },
              evidenceRefs: fact.evidence.map((edge) => ({ ref: evidenceRef(edge), relation: edge.relation })),
              rootEvidenceIds: [...new Set(fact.evidence.map((edge) => edge.root))], epistemic: fact.check === "disputed" ? "disputed" : "observed", status: "active",
            });
            const rel = `${KNOWLEDGE_DIR}/records/claims/${fact.id}/${revision}.json`;
            if (!view.read(rel)) writes.push(knowledgeRecordStep(rel, claim, null));
          }
          for (const edge of fact.evidence) {
            const rel = `${KNOWLEDGE_DIR}/records/evidence/${edge.evidenceId}.json`;
            if (storedEvidence.has(rel)) continue;
            storedEvidence.add(rel);
            if (!view.read(rel)) writes.push(knowledgeRecordStep(rel, asEvidence(edge, checkedAt), null));
            const root = PREFIX.roots + collectionId + "/" + edge.root + ".json";
            if (!storedRoots.has(root) && !view.read(root)) {
              storedRoots.add(root);
              writes.push(knowledgeRecordStep(root, { sourceId: edge.sourceId }, null));
            }
            const access = PREFIX.evidence + edge.evidenceId + ".json";
            writes.push(knowledgeRecordStep(access, { scope: edge.scope, deletionEpoch }, view.read(access)?.version ?? null));
          }
        }
      }
      for (const prior of pagesBefore.values()) {
        if (pageIds.includes(prior.id)) continue;
        writes.push(knowledgeAccessResourceStep({
          id: prior.id, path: prior.path, scope: prior.scope, revision: prior.revision, contentHash: prior.renderedHash, purposes: [], state: "withdrawn",
        }, view));
        audit.push({ pageId: prior.id, reason: "当前集合已无受支持的结论或待答问题" });
      }
      const rel = PREFIX.builds + collectionId + ".json";
      const published: WikiPublication = {
        collection, scope, signature: corpus.signature, rules: corpus.rules, inputFingerprint: signature, build: summary, pageIds,
        policyEpoch, deletionEpoch, checks: audit, ...(selected && { sourceIds: [...selected].sort() }),
      };
      writes.push(knowledgeRecordStep(rel, published, view.read(rel)?.version ?? null));
      const checkInputs = () => {
        this.control(ctx);
        const current = this.store.corpus(view, scope, selected);
        if (this.catalog.reconcileFailed || this.model.stamp() !== config || current.signature !== corpus.signature || current.rules !== corpus.rules) throw errors.versionConflict(String(corpusEpoch));
        for (const [location, before] of versionsBefore) {
          const actual = this.api.vault.files.currentVersion(location);
          if (actual !== before && actual !== nextVersions.get(location)) throw errors.versionConflict(actual ?? "");
        }
      };
      await this.catalog.writer.commit({ expectedCommitSeq: view.commitSeq, expectedEpochs: { policyEpoch, deletionEpoch },
        intentKey: `wiki:${ctx.occurrenceId}`, fingerprint: signature, collections: [collection], writes, fence: checkInputs });
      for (const directory of Object.values(PAGE_TYPES)) {
        const location = path.join(rootPath, directory);
        assertUnlinkedPath(this.api.vault.files, location);
        mkdirSync(this.api.vault.files.abs(location), { recursive: true });
      }
      for (const prepared of pages) if (prepared.steps.length) this.api.events.publish("vault.fileChanged", {
        path: prepared.path, change: prepared.version ? "modified" : "created",
      });
      await this.store.recordAttempt(collectionId, summary);
      if (!complete) return "failed";
    } catch (error) {
      const cancelled = !ctx.isCurrent() || ctx.signal.aborted;
      if (manifest.expected > manifest.processed + manifest.failed + manifest.skipped) {
        manifest.skipped = manifest.expected - manifest.processed - manifest.failed;
      }
      const reason = cancelled ? "构建已取消" : error instanceof WikiStageError || error instanceof KnowledgeModelError
        ? error.reason : error instanceof HuhuError && error.code === "VERSION_CONFLICT" ? "构建期间的来源、授权或目标版本已改变" : "构建未能发布";
      gaps.push({ reason });
      freshness = { ...freshness, state: "unknown", reason: "pending_build" };
      await this.store.recordAttempt(collectionId, update(cancelled ? "cancelled" : "failed", cancelled ? undefined : "COVERAGE_INCOMPLETE")).catch(() => undefined);
      return cancelled ? "skipped" : "failed";
    }
  }

  private currentHash(rel: string) {
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    const file = stat?.isFile() && stat.size <= 10 * 1024 * 1024 && this.api.vault.files.read(rel);
    return file && hashKnowledgeBytes(file.bytes);
  }
}
