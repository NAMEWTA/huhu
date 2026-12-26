import {
  KNOWLEDGE_INITIAL_TEXT_FORMATS,
  KNOWLEDGE_LIMITS,
  decodeKnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeRef,
  type KnowledgeReadItem,
  type KnowledgeScope,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import type { KnowledgeCatalog } from "./catalog.js";
import { knownAt as isKnown, validAt as isValid } from "./bitemporal.js";
import { memoryNavigation, navigationPriority, navigationProjection } from "./core-navigation.js";
import { memoryUse, memoryUseWrites } from "./memory-use.js";
import { KnowledgeMemory, safeKnowledgeText, scopeMatches } from "./memory.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import { KnowledgeTables } from "./lexical.js";
import { rankKnowledge } from "./search.js";
import type { KnowledgeForget } from "./forget.js";
import { deniesRef, tombstones } from "./tombstones.js";
import { readMarkdownSection } from "./read-section.js";
import { rememberPassage } from "./source-passages.js";
import type { WikiReader } from "../wiki/read.js";
import type { WikiPublication } from "../wiki/store.js";
import { RecallCorpus } from "./recall-corpus.js";
import {
  desktopOwner,
  epochs,
  known,
  owner,
  permitted,
  refParts,
  requestScope,
  unavailable,
  type ContextRequest,
  type Purpose,
} from "./recall-policy.js";
import { RecallProjection } from "./recall-projection.js";
import { RecallSession, weight, type SnapshotEntry } from "./recall-session.js";

export class KnowledgeRecall {
  readonly memory: KnowledgeMemory;
  private readonly tables = new KnowledgeTables();
  private readonly session: RecallSession;
  private readonly projection: RecallProjection;
  private readonly corpus: RecallCorpus;

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly noteId: (path: string) => string | undefined | null,
    private readonly now: () => Date,
    private readonly wiki: WikiReader,
    forgetter: KnowledgeForget,
    private readonly ensureNoteId: (path: string) => Promise<string>,
  ) {
    this.session = new RecallSession(
      api,
      now,
      (view, ctx) => this.version(view, ctx),
      (ctx, view, request) => this.navigation(ctx, view, request).stamp,
    );
    this.memory = new KnowledgeMemory(
      api,
      catalog,
      now,
      (ctx, refs, view = this.catalog.writer.snapshot()) => {
        for (const ref of refs) {
          const target = refParts(ref);
          if (target.kind !== "source" && target.kind !== "evidence")
            throw errors.invalidInput("记忆来源必须指向原文或证据");
          if (tombstones(view).some((item) => deniesRef(item, ref))) throw known();
          // Wiki evidence has an immutable, authorized record behind its typed URI.
          if (target.kind === "evidence" && target.id.startsWith("evd-")) {
            this.wiki.assertEvidence(ctx, view, target);
          } else {
            this.projection.raw(ctx, view, target);
          }
        }
      },
      forgetter,
    );
    this.projection = new RecallProjection(api, catalog, noteId, wiki, this.memory, (view) => this.itemMeta(view));
    this.corpus = new RecallCorpus(api, wiki, this.memory, this.projection);
  }

  async remember(ctx: CapabilityContext, { sourceSelection, ...input }: KnowledgeCapabilityInput<"memory.remember">) {
    if (!sourceSelection) return this.memory.remember(ctx, input, false);
    if (ctx.caller !== "desktop" || !input.sourceRefs.includes(sourceSelection.ref)) throw known();
    const target = refParts(sourceSelection.ref);
    if (target.kind !== "source") throw errors.invalidInput("请选择原文的准确修订");
    const view = this.catalog.writer.snapshot();
    const original = this.projection.raw(ctx, view, target);
    const rel = original.item.path;
    if (
      original.item.ref !== sourceSelection.ref ||
      !rel ||
      !this.projection.sourcePathAllowed(ctx, view, rel, this.projection.byPath(view))
    )
      throw known();
    // Offsets belong to the original document. A redacted projection may shift them.
    if (!("redacted" in original) || original.redacted)
      throw errors.invalidInput("当前来源含已隔离内容，无法记录正文选区");
    const passage = rememberPassage(original.content, sourceSelection);
    if (!this.noteId(rel)) {
      await this.ensureNoteId(rel);
      const current = this.catalog.writer.snapshot();
      const sources = this.projection.byPath(current);
      const updated = this.projection.rawFile(current, rel, sources.get(rel));
      if (
        !updated ||
        updated.item.revision !== original.item.revision ||
        updated.redacted ||
        !this.projection.sourcePathAllowed(ctx, current, rel, sources)
      )
        throw unavailable();
      input.sourceRefs = input.sourceRefs.map((ref) => (ref === passage.ref ? updated.item.ref : ref));
      passage.ref = updated.item.ref;
    }
    return this.memory.remember(ctx, input, false, passage);
  }

  watch(lifetime: AbortSignal) {
    this.tables.attach(this.api.vault.files, lifetime);
    const unsubscribe = this.catalog.writer.subscribe(({ previous, current, commitSeq }) => {
      const before = epochs(previous);
      const after = epochs(current);
      this.tables.published(
        commitSeq,
        before.policyEpoch !== after.policyEpoch || before.deletionEpoch !== after.deletionEpoch,
      );
    });
    lifetime.addEventListener(
      "abort",
      () => {
        unsubscribe();
        this.tables.close();
        this.session.clear();
      },
      { once: true },
    );
  }

  invalidateForgotten() {
    this.tables.clear();
    this.session.clear();
  }

  private tableKey(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    request: Pick<KnowledgeCapabilityInput<"knowledge.search">, "scope" | "collectionId" | "view">,
    purpose: Purpose = "recall",
  ) {
    // The guard stamp includes ordinary document revisions. Bind the policy
    // separately so a single publication can still reuse unchanged postings.
    return hashKnowledgeBytes(
      JSON.stringify([
        "lexical-v1",
        this.api.vault.vaultId,
        ctx.caller,
        owner(ctx),
        purpose,
        ctx.currentKnowledge?.().policyStamp,
        epochs(view),
        request.view,
        request.collectionId,
        Object.entries(request.scope ?? {}).sort(([a], [b]) => a.localeCompare(b)),
      ]),
    );
  }

  private version(view: KnowledgeSnapshot, ctx: CapabilityContext) {
    return `${view.commitSeq}:${this.api.vault.index.treeRevision}:${Number(this.catalog.reconcileFailed)}:${ctx.currentKnowledge?.().stamp ?? ""}`;
  }

  private autoProgress(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    scope?: KnowledgeScope,
    purpose: Purpose = "recall",
  ) {
    return this.tables.progress(
      this.tableKey(ctx, view, { scope: scope ?? {}, view: "auto" }, purpose),
      this.now().getTime(),
    );
  }

  private metadata(view: KnowledgeSnapshot, residentSeq?: number, scanPartial = false, failed = false) {
    const indexing = this.api.vault.index.indexing;
    const uncertain = this.catalog.reconcileFailed || scanPartial || failed;
    const incomplete = indexing || this.api.vault.index.searchIncomplete || uncertain;
    // A completed scan can still be transient, e.g. when it exceeds the table
    // budget. Only Vault-only operations use the ordinary index as progress.
    const indexedSeq = incomplete ? 0 : Math.min(view.commitSeq, residentSeq ?? view.commitSeq);
    const partial = incomplete || indexedSeq < view.commitSeq;
    return {
      index: { commitSeq: view.commitSeq, indexedSeq, indexing, partial, relaxed: false },
      indexLag: view.commitSeq - indexedSeq,
      coverage: partial
        ? {
            state: "partial" as const,
            reason: scanPartial ? ("check_budget" as const) : ("index_lag" as const),
            gaps: [],
          }
        : { state: "complete" as const },
      freshness: {
        state: uncertain ? ("unknown" as const) : indexing ? ("pending" as const) : ("current" as const),
        checkedAt: this.now().toISOString(),
        manifestRevision: `r${view.commitSeq}`,
        processedThrough: uncertain ? null : view.commitSeq,
        ...(uncertain && { reason: scanPartial ? ("check_budget" as const) : ("source_unreachable" as const) }),
      },
      ...epochs(view),
    };
  }

  private itemMeta(view: KnowledgeSnapshot) {
    const { freshness, coverage } = this.metadata(view);
    return { freshness, coverage };
  }

  describe(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.describe">,
  ): KnowledgeCapabilityOutput<"knowledge.describe"> {
    const view = this.catalog.writer.snapshot();
    const { coverage, policyEpoch, deletionEpoch } = this.metadata(view);
    const scope = input.scope ?? {};
    const budget = this.session.budget(ctx, input.budget);
    const vault: KnowledgeCapabilityOutput<"knowledge.describe">["collections"][number] = {
      collectionId: "vault",
      membershipRulesRevision: 0,
      corpusEpoch: view.commitSeq,
      scope,
      title: "Vault",
      views: ["raw"],
      coverage,
    };
    const active = !input.scope || permitted(ctx, scope);
    const collections = active && budget.accept(JSON.stringify(vault)) ? [vault] : [];
    const visible = requestScope(ctx);
    const groups = new Map<string, typeof vault>();
    for (const collection of this.wiki.collections(visible, view, input.scope)) {
      groups.set(collection.collectionId, { ...collection, views: [...collection.views] });
    }
    const now = this.now().toISOString();
    for (const row of this.memory.iterate(view)) {
      if (row.status !== "active" || !scopeMatches(row.scope, input.scope) || !isValid(row, now) || !isKnown(row, now))
        continue;
      const id = this.wiki.store.collectionId(row.scope);
      if (groups.get(id)?.views.includes("memory") || !this.projection.eligibleMemory(visible, view, row)) continue;
      if (ctx.caller !== "desktop" && this.projection.memoryItem(visible, view, row).evidenceStatus === "partial") continue;
      const group = groups.get(id);
      if (group) group.views = ["wiki", "memory", "auto"];
      else
        groups.set(id, {
          collectionId: id,
          membershipRulesRevision: 0,
          corpusEpoch: view.commitSeq,
          scope: row.scope,
          title: id + " 记忆",
          views: ["memory", "auto"],
          coverage: { state: "partial", reason: "no_manifest", gaps: [] },
        });
    }
    for (const collection of [...groups.values()].sort((a, b) => a.collectionId.localeCompare(b.collectionId))) {
      if (budget.accept(JSON.stringify(collection))) collections.push(collection);
    }
    const { index } = this.metadata(view, groups.size ? this.autoProgress(visible, view, scope) : undefined);
    return {
      contractVersion: 2,
      budget: budget.finish(),
      collections,
      textFormats: [...KNOWLEDGE_INITIAL_TEXT_FORMATS],
      index,
      readOrder: ["describe", "context", "search", "read", "evidence"],
      policyEpoch,
      deletionEpoch,
    };
  }

  async search(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.search">,
  ): Promise<KnowledgeCapabilityOutput<"knowledge.search">> {
    let view = this.catalog.writer.snapshot();
    const { view: requested, query, limit, supplement } = input;
    const purpose = supplement?.purpose ?? "recall";
    const { cursor, budget: _requestedBudget, ...parameters } = input;
    const deadline = performance.now() + Math.min(3000, input.budget?.maxMs ?? 3000);
    if (input.reviewOnly && !desktopOwner(ctx)) throw known();
    const enumerate = query === "*";
    const rank = async () => {
      if (supplement) {
        const scope = this.session.requireSnapshot(ctx, view, supplement).scope;
        if (!scopeMatches(scope ?? {}, input.scope) || !scopeMatches(input.scope ?? {}, scope)) throw known();
      }
      const authority = this.version(view, ctx);
      const scoped = requestScope(ctx);
      const instant = this.now().toISOString();
      const reusable =
        !enumerate &&
        requested !== "raw" &&
        !input.reviewOnly &&
        !input.sourcePath &&
        !input.validAt &&
        !input.knownAt &&
        input.freshness === "required" &&
        !this.catalog.reconcileFailed;
      const scan = reusable
        ? this.tables.scan(this.tableKey(scoped, view, input, purpose), view.commitSeq, ctx.signal)
        : undefined;
      const selection = await this.corpus.searchDocuments(scoped, view, input, deadline, instant, scan?.fields);
      const wiki =
        requested === "auto" || requested === "wiki"
          ? this.wiki.search(scoped, view, input, deadline, instant, scan?.fields)
          : undefined;
      if (wiki) {
        selection.partial ||= wiki.partial;
        selection.documents.push(...wiki.documents);
      }
      ctx.signal.throwIfAborted();
      ctx.assertCapabilityCurrent?.();
      if (this.version(this.catalog.writer.snapshot(), ctx) !== authority) return;
      const id = input.collectionId;
      if (id && id !== "vault" && !selection.partial && !wiki?.collections.has(id) && !selection.collections.has(id)) {
        // Only distinguish an unsupported view after proving that the collection is visible.
        if (
          requested === "memory" &&
          this.wiki.collections(scoped, view, input.scope).some((group) => group.collectionId === id)
        ) {
          throw errors.invalidInput("集合与视图不匹配");
        }
        if (requested === "wiki") {
          for (const row of this.memory.iterate(view)) {
            if (
              row.status === "active" &&
              this.wiki.store.collectionId(row.scope) === id &&
              scopeMatches(row.scope, input.scope) &&
              isKnown(row, instant) &&
              isValid(row, instant) &&
              this.projection.eligibleMemory(scoped, view, row) &&
              (desktopOwner(ctx) || this.projection.memoryItem(scoped, view, row).evidenceStatus !== "partial")
            )
              throw errors.invalidInput("集合与视图不匹配");
          }
        }
        throw known();
      }
      const transient =
        selection.partial || scan?.fields.unavailable || selection.documents.some(({ item }) => item.historical);
      const ranked = rankKnowledge(
        selection.documents,
        query,
        enumerate,
        deadline,
        requested === "auto",
        transient ? undefined : scan,
      );
      if (scan?.fields.unavailable) {
        ranked.partial = true;
        ranked.failed = true;
      }
      // Every authorized document contributes to BM25, including off-page and deduplicated rows.
      let verified = false;
      try {
        const gate = ctx.currentKnowledge?.();
        const checked = new Map<string, { build: WikiPublication; aggregate: KnowledgeReadItem["freshness"] }>();
        const timeout = () => ({ selection, wiki, ranked: { ...ranked, hits: [], relaxed: false, partial: true } });
        for (const { item } of selection.documents) {
          if (performance.now() >= deadline) return timeout();
          if (!item.path || gate?.allowPath(item.path, purpose) === false) return;
          if (item.corpus === "raw") {
            const file = this.projection.rawBytes(item.path);
            if (!file || vaultEvidenceRoot(file.sha256) !== item.rootEvidenceIds[0]) return;
          } else if (item.corpus === "memory") {
            const current = this.memory.get(view, item.id, scan?.fields);
            if (
              !current ||
              (!item.historical &&
                !input.reviewOnly &&
                (current.revision !== item.revision || !isValid(current, this.now().toISOString())))
            )
              return;
            if (!item.historical && current.sourceRefs.length) {
              const live = this.projection.memoryItem(scoped, view, current, item.title, purpose);
              if (JSON.stringify(live.sourceRefs) !== JSON.stringify(item.sourceRefs)) return;
            }
          } else {
            const current = this.wiki.store.page(view, item.id, scan?.fields);
            if (!current || (!item.historical && item.revision !== current.revision)) return;
            const collection = current.collection.collectionId;
            if (!item.historical) {
              let check = checked.get(collection);
              if (!check) {
                const build = this.wiki.store.build(view, collection);
                if (!build) return;
                check = { build, aggregate: this.wiki.freshness(view, build, deadline) };
                checked.set(collection, check);
              }
              if (this.wiki.pageFreshness(view, check.build, current, check.aggregate).state !== "current") {
                if (performance.now() >= deadline) return timeout();
                return;
              }
              if (check.aggregate.state !== "current" && item.coverage.state === "complete") return;
            }
          }
        }
        ctx.signal.throwIfAborted();
        ctx.assertCapabilityCurrent?.();
        if (this.version(this.catalog.writer.snapshot(), ctx) !== authority) return;
        if (scan && this.now().getTime() >= scan.fields.expires) return;
        if (performance.now() >= deadline) return timeout();
        verified = !selection.partial && !ranked.partial;
        return { selection, wiki, ranked };
      } finally {
        if (!verified && scan) this.tables.drop(scan.key);
      }
    };
    let page = await rank();
    if (!page) {
      if (cursor) throw errors.invalidInput("分页游标已失效，请重新查询");
      view = this.catalog.writer.snapshot();
      page = await rank();
      if (!page) throw known();
    }
    if (supplement) this.session.requireSnapshot(ctx, this.catalog.writer.snapshot(), supplement);
    const { selection, ranked, wiki } = page;
    const cursorKey = [
      parameters,
      wiki?.freshness.state,
      selection.documents.map(({ item }) => [item.ref, item.claimIds, item.sourceRefs]),
      ranked.hits.map(({ item }) => item.ref),
    ];
    const offset = this.session.offset(ctx, view, cursorKey, cursor);
    const progress =
      requested !== "raw"
        ? this.tables.progress(this.tableKey(ctx, view, input, purpose), this.now().getTime())
        : undefined;
    const meta = this.metadata(view, progress, selection.partial || (ranked.partial && !ranked.failed), ranked.failed);
    meta.index.relaxed = ranked.relaxed;
    const missing = wiki && [...selection.collections].some((id) => !wiki.collections.has(id));
    let coverage: KnowledgeReadItem["coverage"] = wiki?.coverage ?? meta.coverage;
    if (missing && coverage.state === "complete") coverage = { state: "partial", reason: "no_manifest", gaps: [] };
    if (selection.historyGap)
      coverage = { state: "partial", reason: "source_unreachable", gaps: [{ reason: "指定时点没有可用的记忆修订" }] };
    if (
      meta.index.partial &&
      (coverage.state === "complete" || selection.partial || ranked.partial || this.catalog.reconcileFailed)
    )
      coverage = meta.coverage;
    const budget = this.session.budget(ctx, input.budget);
    const found = ranked.hits;
    const hits: KnowledgeCapabilityOutput<"knowledge.search">["hits"] = [];
    const used = (["wiki", "memory", "raw"] as const).filter((corpus) =>
      found.some(({ item }) => item.corpus === corpus),
    );
    let nextOffset = offset;
    let more = false;
    for (const { item: original, snippet, lanes } of found.slice(offset)) {
      const item =
        this.catalog.reconcileFailed || selection.partial || ranked.partial
          ? { ...original, freshness: meta.freshness, coverage: meta.coverage }
          : original;
      const hit = { ...item, snippet, relevance: { rank: nextOffset + 1, lanes } };
      if (hits.length >= limit || !budget.accept(JSON.stringify(hit))) {
        // A review item that cannot fit even on an empty page must not hide
        // subsequent candidates. A partially filled page can retry it next time.
        if (input.reviewOnly && !hits.length) {
          nextOffset++;
          continue;
        }
        more = hits.length > 0;
        break;
      }
      nextOffset++;
      hits.push(hit);
    }
    const { id: queryId } = this.session.rememberUse(
      "query",
      ctx,
      view,
      hits.flatMap((hit) => (hit.historical || hit.trust.status !== "active" ? [] : [hit.ref, ...hit.sourceRefs])),
      undefined,
      supplement && { snapshotId: supplement.snapshotId, sources: new Set() },
    );
    return {
      ...meta,
      queryId,
      hits,
      budget: budget.finish(),
      dropped: found.length - hits.length,
      evidenceStatus: hits.some((hit) => hit.evidenceStatus === "partial")
        ? "partial"
        : hits.length
          ? "verified"
          : "none",
      route: {
        requested,
        used,
        reason:
          requested !== "auto"
            ? "explicit_view"
            : used.length > 1
              ? "mixed_match"
              : used.includes("wiki")
                ? "wiki_match"
                : used.includes("memory")
                  ? "memory_match"
                  : "no_match",
        ...(wiki?.freshness.processedThrough != null && { wikiProcessedThrough: wiki.freshness.processedThrough }),
      },
      ...(!supplement && more && { nextCursor: this.session.cursor(ctx, view, cursorKey, nextOffset) }),
      ...(wiki && meta.freshness.state === "current" && { freshness: wiki.freshness }),
      coverage,
    };
  }

  async read(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.read">,
  ): Promise<KnowledgeCapabilityOutput<"knowledge.read">> {
    const view = this.catalog.writer.snapshot();
    const ref = refParts(input.ref);
    if (ref.fragmentId && ref.kind === "memory") throw known();
    const { supplement } = input;
    const purpose = supplement?.purpose ?? "recall";
    const proof = ref.kind === "evidence" || ref.kind === "source";
    const selection = supplement && this.session.requireSelection(ctx, view, supplement, input.ref, proof);
    if (selection && proof) this.assertProofSource(ctx, view, ref, purpose, selection.scope);
    const authority = this.version(view, ctx);
    const value: { item: KnowledgeReadItem; content: string; project?: ReturnType<WikiReader["read"]>["project"] } =
      ref.kind === "memory"
        ? (() => {
            const current = this.memory.get(view, ref.id);
            if (!current || !this.projection.visibleMemory(ctx, current, purpose)) throw known();
            const row =
              ref.revision && ref.revision !== current.revision
                ? this.memory.versions(view, ref.id).find(({ revision }) => ref.revision === revision)
                : current;
            if (!row) throw unavailable();
            if (
              !this.memory.historicalAllowed(ctx, view, current, row, purpose) ||
              !this.projection.visibleMemory(ctx, row, purpose) ||
              !safeKnowledgeText(row.statement)
            )
              throw known();
            const historical =
              row !== current ||
              row.status === "superseded" ||
              (row.status !== "candidate" && !isValid(row, this.now().toISOString()));
            if (historical && (!ref.revision || input.freshness !== "allow_stale"))
              throw errors.versionConflict(current.revision);
            const item = this.projection.memoryItem(ctx, view, row, undefined, purpose);
            if (historical) {
              item.historical = true;
              item.freshness = { ...item.freshness, state: "stale" };
            }
            if (ctx.caller !== "desktop" && item.evidenceStatus === "partial") throw known();
            return { item, content: row.statement };
          })()
        : ref.kind === "wiki"
          ? this.wiki.read(ctx, view, ref, input.freshness, this.now().toISOString(), input.section, purpose)
          : ref.kind === "evidence"
            ? ((await this.wiki.evidence(ctx, view, ref)) ?? this.projection.raw(ctx, view, ref))
            : this.projection.raw(ctx, view, ref, supplement ? "evidence" : "recall");
    ctx.assertCapabilityCurrent?.();
    if (authority !== this.version(this.catalog.writer.snapshot(), ctx)) throw known();
    if (supplement) {
      const { scope } = this.session.requireSelection(ctx, view, supplement, input.ref, proof);
      if (value.item.ref !== input.ref || value.item.historical || !scopeMatches(value.item.applicability.scope, scope))
        throw known();
      if (proof) this.assertProofSource(ctx, view, ref, purpose, scope);
    }
    const budget = this.session.budget(ctx, input.budget);
    const content =
      input.section && ref.kind !== "wiki" ? readMarkdownSection(value.content, input.section) : value.content;
    const key = [value.item.ref, input.section ?? null, input.freshness, hashKnowledgeBytes(content)];
    const offset = this.session.offset(ctx, view, key, input.cursor);
    const { project } = value;
    const eligible = safeKnowledgeText(content);
    let end = offset;
    let upper = Math.min(content.length, offset + KNOWLEDGE_LIMITS.responseChars);
    while (eligible && end < upper) {
      const middle = Math.ceil((end + upper) / 2);
      const candidate = project?.(offset, middle).item ?? value.item;
      if (budget.available(JSON.stringify([candidate, content.slice(offset, middle)]))) end = middle;
      else upper = middle - 1;
    }
    if (end > offset && /[\ud800-\udbff]/u.test(content[end - 1]!)) end--;
    const page = project?.(offset, end);
    const item = page?.item ?? value.item;
    end = page?.end ?? end;
    const part = end > offset ? content.slice(offset, end) : undefined;
    if (!budget.accept(JSON.stringify([item, part]))) throw errors.invalidInput("本次可读预算不足");
    const truncated = !eligible || end < content.length;
    if (truncated) budget.truncated();
    if (selection && !proof && part) for (const source of item.sourceRefs) selection.sources.add(source);
    return {
      ...item,
      ...(part !== undefined && { content: part }),
      truncated,
      ...(!supplement && eligible && truncated && part && { nextCursor: this.session.cursor(ctx, view, key, end) }),
      budget: budget.finish(),
      indexLag: this.metadata(
        view,
        item.corpus === "raw" ? undefined : this.autoProgress(ctx, view, item.applicability.scope, purpose),
      ).indexLag,
      ...epochs(view),
    };
  }

  private navigation(ctx: CapabilityContext, view: KnowledgeSnapshot, request: ContextRequest) {
    const scoped = requestScope(ctx);
    const now = this.now();
    const instant = now.toISOString();
    const visible: string[] = [];
    const core = new Map<string, KnowledgeReadItem>();
    const groups = new Map<string, ReturnType<typeof memoryNavigation>[]>();
    for (const row of this.memory.iterate(view)) {
      if (
        row.status !== "active" ||
        row.disputed ||
        !scopeMatches(row.scope, request.scope) ||
        !isValid(row, instant) ||
        !isKnown(row, instant) ||
        !this.projection.eligibleMemory(scoped, view, row, request.purpose)
      )
        continue;
      const item = this.projection.memoryItem(scoped, view, row, undefined, request.purpose);
      if (item.evidenceStatus === "partial") continue;
      visible.push(item.ref);
      if (!row.core || (!row.confirmed && item.rootEvidenceIds.length < 2)) continue;
      core.set(row.id, item);
      const group = this.wiki.store.collectionId(row.scope);
      const pages = groups.get(group) ?? [];
      pages.push(memoryNavigation(row, memoryUse(view, row, now.getTime()).recentSessions, item.title));
      groups.set(group, pages);
    }
    // A snapshot also guards derived answers from later on-demand reads, including non-core pages.
    for (const build of this.wiki.store.builds(view)) {
      if (!scopeMatches(build.scope, request.scope) || !permitted(scoped, build.scope, request.purpose)) continue;
      const gate = scoped.currentKnowledge?.();
      let included = false;
      for (const id of build.pageIds) {
        const page = this.wiki.store.page(view, id);
        if (!page || page.override || gate?.allowPath(page.path, request.purpose) === false) continue;
        included = true;
        visible.push(
          page.id +
            ":" +
            page.revision +
            ":" +
            page.facts
              .filter((fact) => isValid(fact, instant))
              .map(({ id }) => id)
              .join(","),
        );
      }
      if (included) {
        const freshness = this.wiki.freshness(view, build);
        visible.push([build.collection.collectionId, freshness.state, freshness.reason].join(":"));
      }
    }
    const pages = [...groups.values()]
      .flatMap((group) => navigationProjection(group).included)
      .sort(navigationPriority);
    return {
      core,
      pages,
      hasDocuments: visible.length > 0,
      stamp: hashKnowledgeBytes(JSON.stringify([request, visible.sort()])),
    };
  }

  context(ctx: CapabilityContext, input: ContextRequest): KnowledgeCapabilityOutput<"knowledge.context.get"> {
    const view = this.catalog.writer.snapshot();
    const { core, pages, hasDocuments, stamp } = this.navigation(ctx, view, input);
    // An empty result must not certify a purpose the caller lacks for a
    // named scope. A partial filter can also match a permitted fuller scope.
    if (input.scope?.scopeId && !hasDocuments && !permitted(ctx, input.scope, input.purpose)) throw known();
    const budget = this.session.budget(ctx, input);
    const items: KnowledgeCapabilityOutput<"knowledge.context.get">["items"] = [];
    let estimatedTokens = 0;
    for (const page of pages) {
      const { contentKind, id, revision, ref, title, sourceRefs, claimIds, rootEvidenceIds } = core.get(page.id)!;
      const entry = {
        contentKind,
        id,
        revision,
        ref,
        title,
        sourceRefs,
        claimIds,
        rootEvidenceIds,
        summary: page.summary,
      };
      const serialized = JSON.stringify(entry);
      if (!budget.accept(serialized)) continue;
      estimatedTokens += weight(serialized).tokens;
      items.push(entry);
    }
    ctx.assertCapabilityCurrent?.();
    const use = this.session.rememberUse(
      "snap",
      ctx,
      view,
      items.flatMap((item) => [item.ref, ...item.sourceRefs]),
      { request: input, stamp },
    );
    if (core.size > pages.length) budget.truncated();
    const progress = hasDocuments ? this.autoProgress(ctx, view, input.scope, input.purpose) : undefined;
    const { indexLag, freshness, coverage } = this.metadata(view, progress);
    return {
      snapshotId: use.id,
      expiresAt: use.expiresAt,
      vaultInstance: this.api.vault.vaultId,
      knowledgeRevision: `r${view.commitSeq}`,
      contentHash: hashKnowledgeBytes(JSON.stringify(items)),
      items,
      ...epochs(view),
      indexLag,
      freshness,
      coverage,
      evidenceStatus: items.length ? "verified" : "none",
      tokens: { estimatedTokens },
      omittedCount: core.size - items.length,
      truncated: core.size !== items.length,
      budget: budget.finish(),
    };
  }

  // A source URI is normally a raw read. In a supplement it is proof and
  // needs both the snapshot purpose and independent permission to see evidence.
  private assertProofSource(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    target: ReturnType<typeof refParts>,
    purpose: Purpose,
    scope?: KnowledgeScope,
  ) {
    const source =
      target.kind === "evidence" && target.id.startsWith("evd-")
        ? this.wiki.assertEvidence(ctx, view, target).source
        : this.catalog.source(target.id, view);
    if (
      !source ||
      source.sourceRevision !== target.revision ||
      source.admittedHash !== source.contentHash ||
      !scopeMatches(source.scope, scope)
    )
      throw known();
    const gate = ctx.currentKnowledge?.();
    for (const use of [purpose, "evidence"] as const) {
      if (
        !source.permissions[use] ||
        !permitted(ctx, source.scope, use) ||
        (source.locator.kind === "vault" && gate?.allowPath(source.locator.path, use) === false)
      )
        throw known();
    }
  }

  check(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.context.check">,
  ): KnowledgeCapabilityOutput<"knowledge.context.check"> {
    const view = this.catalog.writer.snapshot();
    return this.session.check(ctx, view, input);
  }

  private assertCitable(ctx: CapabilityContext, view: KnowledgeSnapshot, proof: SnapshotEntry, refs: KnowledgeRef[]) {
    ctx.assertCapabilityCurrent?.();
    if (!this.session.currentUse(ctx, view, proof)) throw known();
    const scoped = requestScope(ctx);
    if (proof.context && this.navigation(scoped, view, proof.context.request).stamp !== proof.context.stamp)
      throw known();
    for (const ref of refs) {
      if (!proof.refs.includes(ref) || tombstones(view).some((tombstone) => deniesRef(tombstone, ref))) throw known();
      const target = decodeKnowledgeRef(ref);
      if (target.kind === "memory") {
        const row = this.memory.get(view, target.id);
        if (
          !row ||
          row.revision !== target.revision ||
          row.status !== "active" ||
          row.disputed ||
          !isValid(row, this.now().toISOString()) ||
          !this.projection.eligibleMemory(scoped, view, row) ||
          this.projection.memoryItem(scoped, view, row).evidenceStatus === "partial"
        )
          throw known();
      } else if (target.kind === "wiki") {
        this.wiki.read(scoped, view, target, "required", this.now().toISOString());
      } else if (target.kind === "evidence" && target.id.startsWith("evd-")) {
        const { record, source } = this.wiki.assertEvidence(scoped, view, target);
        if (source.sourceRevision !== record.sourceRevision) throw known();
      } else this.projection.raw(scoped, view, target);
    }
  }

  async cite(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.cite">,
  ): Promise<KnowledgeCapabilityOutput<"knowledge.cite">> {
    const view = this.catalog.writer.snapshot();
    const proof = this.session.get("queryId" in input ? input.queryId : input.snapshotId);
    if (!proof || "snapshotId" in input !== Boolean(proof.context)) throw known();
    this.assertCitable(ctx, view, proof, input.refs);
    const writes = memoryUseWrites(view, this.memory, ctx, input.refs, this.now().toISOString());
    if (!writes.length)
      return { operationId: ctx.parentOperationId ?? ctx.requestId, state: "committed", commitSeq: view.commitSeq };
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: epochs(view),
      intentKey: "cite:" + (ctx.parentOperationId ?? ctx.requestId),
      fingerprint: hashKnowledgeBytes(JSON.stringify(writes.map(({ path }) => path))),
      writes,
      fence: (phase) => {
        ctx.assertCapabilityCurrent?.();
        if (phase === "writing") this.assertCitable(ctx, view, proof, input.refs);
      },
    });
    const next = this.catalog.writer.snapshot();
    if (next.commitSeq === receipt.commitSeq) proof.version = this.version(next, ctx);
    this.api.events.publish("entity.changed", { kind: "knowledge-use", id: receipt.opId, op: "updated" });
    return { operationId: ctx.parentOperationId ?? receipt.opId, state: "committed", commitSeq: receipt.commitSeq };
  }
}
