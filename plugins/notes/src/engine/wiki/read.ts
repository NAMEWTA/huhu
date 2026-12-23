import {
  HuhuError,
  KnowledgeEvidence,
  encodeKnowledgeRef,
  managedKnowledgePropertyKeys,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRefParts,
  type KnowledgeScope,
} from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import { knowledgeTerms, parseFrontmatter, tokenize } from "@huhu/vault";
import { permitsArchive } from "../knowledge/access.js";
import { knownAt, validAt } from "../knowledge/bitemporal.js";
import { readKnowledgeRecord } from "../knowledge/catalog.js";
import { documentFields, evidenceLines } from "../knowledge/documents.js";
import { safeKnowledgeText, scopeMatches } from "../knowledge/memory.js";
import { hashKnowledgeBytes } from "../knowledge/normalize-source.js";
import { evidencePrefix, type KnowledgeSnapshot } from "../knowledge/publication.js";
import { markdownHeadings, readMarkdownSection } from "../knowledge/read-section.js";
import type { LexicalFields } from "../knowledge/lexical.js";
import type { SearchDocument } from "../knowledge/search.js";
import { GeneratedEnd, GeneratedStart, generatedBlocks, type WikiPages } from "../../shared/wiki.js";
import { deniesFragment, knowledgeIsolated, tombstones } from "../knowledge/tombstones.js";
import { evidenceRef } from "./pipeline.js";
import {
  currentPicture,
  evidenceAuthority,
  pageRef,
  PREFIX,
  renderFacts,
  type WikiPage,
  type WikiPublication,
  type WikiStore,
} from "./store.js";

const absent = () => errors.notFound("资料不存在或不可访问");
const missing = {
  state: "missing",
  checkedAt: null,
  manifestRevision: null,
  processedThrough: null,
  reason: "never_built",
} as const;
const unknown = { state: "partial", reason: "no_manifest", gaps: [] } as const;
type Freshness = KnowledgeReadItem["freshness"];
type Selector = KnowledgeCapabilityInput<"wiki.status">;
type Purpose = KnowledgeCapabilityInput<"knowledge.context.get">["purpose"];
type Target = Omit<KnowledgeRefParts, "revision"> & { revision?: string | undefined };
const historical = (state: Freshness): Freshness => ({ ...state, state: "stale", reason: "source_changed" });

function eligibleFacts(page: WikiPage, instant: string, automatic: boolean) {
  return page.facts.filter(
    (fact) =>
      validAt(fact, instant) &&
      (!automatic || (fact.check !== "disputed" && !fact.evidence.some((edge) => edge.relation === "contradicts"))),
  );
}

// Pin the eligible subset as well as the revision. A time boundary can change
// this set between search and read without changing any Markdown bytes.
function automaticFragment(facts: WikiPage["facts"]) {
  return "auto-" + hashKnowledgeBytes(JSON.stringify(facts.map(({ id }) => id)));
}

export class WikiReader {
  constructor(readonly store: WikiStore) {}

  view() {
    return this.store.catalog.writer.snapshot();
  }

  private visibleScope(ctx: CapabilityContext, scope: KnowledgeScope, purpose: Purpose = "recall") {
    return ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(scope, purpose) === true;
  }

  private visible(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    page: WikiPage,
    build: WikiPublication,
    purpose: Purpose = "recall",
  ) {
    if (!this.available(ctx, view, page, build, purpose)) return false;
    const gate = ctx.currentKnowledge?.();
    return gate?.allowId(page.id, purpose) !== false && gate?.allowPath(page.path, purpose) !== false;
  }

  private available(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    page: WikiPage,
    build: WikiPublication,
    purpose: Purpose = "recall",
  ) {
    if (
      knowledgeIsolated(view) ||
      tombstones(view).some(
        ({ entities, deletionEpoch }) => entities.includes(page.id) && build.deletionEpoch < deletionEpoch,
      ) ||
      !this.visibleScope(ctx, page.scope, purpose) ||
      build.deletionEpoch !== (view.publication?.deletionEpoch ?? 0) ||
      (page.authoredEpoch !== undefined && page.authoredEpoch !== (view.publication?.deletionEpoch ?? 0)) ||
      !build.pageIds.includes(page.id) ||
      page.links.some((id) => !build.pageIds.includes(id))
    )
      return false;
    const gate = ctx.currentKnowledge?.();
    if (
      page.authoredScope?.some(
        ({ id, scope }) =>
          !this.store.sourceAvailable(view, id, scope) || (ctx.caller !== "desktop" && !gate?.allowId(id, purpose)),
      )
    )
      return false;
    return page.sourceIds.every((sourceId) => {
      const source = this.store.sourceAvailable(view, sourceId, page.scope);
      return source && (ctx.caller === "desktop" || gate?.allowId(sourceId, purpose) === true);
    });
  }

  private select(ctx: CapabilityContext, view: KnowledgeSnapshot, input: Selector) {
    const page = input.pageId && this.store.page(view, input.pageId);
    const id = input.collectionId ?? (page ? page.collection.collectionId : this.store.collectionId(input.scope ?? {}));
    if (!/^wiki-[a-f0-9]{24}$/.test(id)) throw absent();
    const build = this.store.build(view, id);
    const scope = input.scope ?? build?.scope ?? {};
    if (
      id !== this.store.collectionId(scope) ||
      !this.visibleScope(ctx, scope) ||
      (input.pageId && (!page || !build || !this.visible(ctx, view, page, build)))
    )
      throw absent();
    return { id, build, page: page || undefined };
  }

  private visiblePages(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    build: WikiPublication,
    lexical?: LexicalFields,
    purpose: Purpose = "recall",
  ) {
    return build.pageIds.flatMap((id) => {
      const page = this.store.page(view, id, lexical);
      return page && this.visible(ctx, view, page, build, purpose) ? [page] : [];
    });
  }

  private buildVisible(ctx: CapabilityContext, view: KnowledgeSnapshot, build: WikiPublication) {
    return (
      this.visibleScope(ctx, build.scope) &&
      (ctx.caller === "desktop" ||
        build.pageIds.every((id) => {
          const page = this.store.page(view, id);
          return page && this.visible(ctx, view, page, build);
        }))
    );
  }

  freshness(view: KnowledgeSnapshot, build: WikiPublication, deadline = performance.now() + 500): Freshness {
    const since = build.build.freshness;
    if (this.store.catalog.reconcileFailed)
      return { ...since, state: "unknown", processedThrough: null, reason: "source_unreachable" };
    if (
      build.policyEpoch !== (view.publication?.policyEpoch ?? 0) ||
      build.deletionEpoch !== (view.publication?.deletionEpoch ?? 0)
    ) {
      return { ...since, state: "stale", reason: "source_changed" };
    }
    try {
      const corpus = this.store.corpus(view, build.scope, build.sourceIds, deadline);
      if (corpus.signature !== build.signature || corpus.rules !== build.rules)
        return { ...since, state: "stale", reason: "corpus_changed" };
      return since;
    } catch {
      return {
        ...since,
        state: "unknown",
        processedThrough: null,
        reason: performance.now() >= deadline ? "check_budget" : "source_unreachable",
      };
    }
  }

  /** A changed corpus affects coverage. A self-contained topic can still prove
   * its own dependencies against the successful build and the live files. */
  pageFreshness(view: KnowledgeSnapshot, build: WikiPublication, page: WikiPage, aggregate: Freshness): Freshness {
    if (
      aggregate.state !== "stale" ||
      build.build.freshness.state !== "current" ||
      !page.sourceIds.length ||
      page.links.length ||
      page.override ||
      build.deletionEpoch !== (view.publication?.deletionEpoch ?? 0)
    )
      return aggregate;
    try {
      const dependencies = new Set([...page.sourceIds, ...(page.authoredScope ?? []).map(({ id }) => id)]);
      for (const id of dependencies) {
        const source = this.store.sourceAvailable(view, id, page.scope);
        if (
          !source ||
          source.locator.kind !== "vault" ||
          build.inputs[id] !== source.sourceRevision ||
          source.admittedHash !== source.contentHash
        )
          return aggregate;
        const rel = this.store.catalog.registeredFilePath(id, source.locator.path);
        if (view.live(rel)?.sha256 !== source.contentHash) return aggregate;
      }
      if (
        page.facts.some((fact) =>
          fact.evidence.some(
            (edge) => !dependencies.has(edge.sourceId) || edge.sourceRevision !== build.inputs[edge.sourceId],
          ),
        )
      )
        return aggregate;
      return build.build.freshness;
    } catch {
      return aggregate;
    }
  }

  collections(ctx: CapabilityContext, view: KnowledgeSnapshot, scope?: KnowledgeScope) {
    return this.store
      .builds(view)
      .filter(
        (build) =>
          scopeMatches(build.scope, scope) &&
          this.visibleScope(ctx, build.scope) &&
          (ctx.caller === "desktop" || this.visiblePages(ctx, view, build).length > 0),
      )
      .map((build) => ({
        ...build.collection,
        scope: build.scope,
        title: this.store.scopeFolder(build.scope) + " Wiki",
        views: ["wiki", "auto"] as const,
        coverage:
          this.buildVisible(ctx, view, build) && this.freshness(view, build).state === "current"
            ? build.build.coverage
            : { state: "partial" as const, reason: "pending_sources" as const, gaps: [] },
      }));
  }

  status(ctx: CapabilityContext, input: Selector): KnowledgeCapabilityOutput<"wiki.status"> {
    const view = this.view();
    const { id, build } = this.select(ctx, view, input);
    // Aggregate receipts can contain counts and details about every source.
    if (build && !this.buildVisible(ctx, view, build)) throw absent();
    const latestAttempt = ctx.caller === "desktop" ? this.store.latest(id) : (build?.build ?? null);
    const last = build?.lastSuccessful;
    return {
      latestAttempt,
      lastSuccessful:
        last && build
          ? {
              ...last,
              freshness:
                build.build.state === "success"
                  ? this.freshness(view, build)
                  : { ...last.freshness, state: "stale", reason: "corpus_changed" },
            }
          : null,
    };
  }

  pages(ctx: CapabilityContext, input: Selector & { sourceId?: string | undefined }): WikiPages {
    const view = this.view();
    const { build } = this.select(ctx, view, input);
    if (!build) return { pages: [] };
    const freshness = this.freshness(view, build);
    const checks = new Map(build.checks.map(({ pageId, reason }) => [pageId, reason]));
    return {
      pages: this.visiblePages(ctx, view, build).flatMap((page) => {
        const { id } = page;
        if (input.sourceId && !page.sourceIds.includes(input.sourceId)) return [];
        return [
          {
            id,
            ref: pageRef(page),
            title: page.title,
            path: page.path,
            category: page.category,
            freshness: this.pageFreshness(view, build, page, freshness),
            revision: page.revision,
            sourceRefs: page.sourceRefs,
            generatedAt: page.generatedAt,
            ...(checks.get(id) && { checkedReason: checks.get(id) }),
            ...(page.history.at(-2) && { previousRevision: page.history.at(-2)!.revision }),
            ...(page.override && { override: true as const }),
            conflictCount:
              page.facts.filter(
                ({ check, evidence }) =>
                  check === "disputed" || evidence.some(({ relation }) => relation === "contradicts"),
              ).length + Number(!!page.override),
            gapCount:
              page.category === "open-question" ? page.questions.filter(({ state }) => state !== "resolved").length : 0,
          },
        ];
      }),
    };
  }

  private item(page: WikiPage, freshness: Freshness, facts = page.facts): KnowledgeReadItem {
    const edges = facts.flatMap((fact) => fact.evidence);
    const sourceRefs = [...new Set(edges.map(evidenceRef))];
    const rootEvidenceIds = [...new Set(edges.map((edge) => edge.root))];
    return {
      id: page.id,
      revision: page.revision,
      path: page.path,
      ref: pageRef(page),
      corpus: "wiki",
      contentKind: "wiki",
      title: page.title,
      sourceRefs,
      claimIds: facts.map(({ id }) => id),
      rootEvidenceIds,
      evidence: edges.map((edge) => ({ relation: edge.relation, ref: evidenceRef(edge) })),
      evidenceStatus: sourceRefs.length ? "verified" : "none",
      freshness,
      coverage: page.coverage,
      trust: {
        origin: "system",
        status: "active",
        epistemic:
          facts.some(({ check }) => check === "disputed") || edges.some(({ relation }) => relation === "contradicts")
            ? "disputed"
            : "observed",
        confirmed: false,
        independentRoots: rootEvidenceIds.length,
      },
      time: { validFrom: null, validTo: null, recordedAt: page.history.at(-1)!.at },
      applicability: { scope: page.scope },
    };
  }

  private priorRevision(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    build: WikiPublication,
    current: WikiPage,
    revision: string,
  ) {
    let row: WikiPage | undefined;
    try {
      row = this.store.revision(view, current.id, revision);
    } catch {
      // An absent or damaged archive cannot be replaced by the current Markdown.
      return;
    }
    if (!row || row.history.at(-1)?.revision !== revision || row.override || !this.visible(ctx, view, row, build))
      return;
    if (!permitsArchive(ctx, this.store.catalog, view, row.id, Buffer.from(row.retained))) return;
    return row;
  }

  search(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: KnowledgeCapabilityInput<"knowledge.search">,
    deadline: number,
    now: string,
    lexical?: LexicalFields,
  ) {
    const documents: SearchDocument[] = [];
    let freshness: Freshness = missing;
    let coverage = unknownCoverage();
    let historyGap = false;
    const collections = new Set<string>();
    const { collectionId } = input;
    const purpose = input.supplement?.purpose ?? "recall";
    const query = knowledgeTerms(input.query);
    const words = tokenize(query);
    const matches = (text: string) => {
      const normalized = knowledgeTerms(text);
      return normalized.includes(query) || (words.length > 0 && words.every((word) => normalized.includes(word)));
    };
    for (const build of this.store.builds(view)) {
      if (
        (collectionId && collectionId !== build.collection.collectionId) ||
        !scopeMatches(build.scope, input.scope) ||
        !this.visibleScope(ctx, build.scope, purpose)
      )
        continue;
      // Filter before ranking. A missing or restricted sibling cannot suppress
      // an independent page or expose collection-wide coverage details.
      const pages = this.visiblePages(ctx, view, build, lexical, purpose);
      if (!pages.length && ctx.caller !== "desktop") continue;
      const complete = pages.length === build.pageIds.length;
      collections.add(build.collection.collectionId);
      if (performance.now() >= deadline)
        return {
          documents,
          collections,
          freshness: { ...freshness, state: "unknown", processedThrough: null, reason: "check_budget" } as Freshness,
          coverage,
          partial: true,
        };
      const checked = this.freshness(view, build, deadline);
      if (freshness.state === "missing" || checked.state !== "current") {
        freshness = checked;
      }
      if (checked.state !== "current" || !complete)
        coverage = { state: "partial", reason: "pending_sources", gaps: [] };
      else if (collections.size === 1 || (coverage.state === "complete" && build.build.coverage.state !== "complete"))
        coverage = build.build.coverage;
      for (const current of pages) {
        if (current.override || ["index", "schema", "usage"].includes(current.category)) continue;
        if (performance.now() >= deadline) return { documents, collections, freshness, coverage, partial: true };
        const state = this.pageFreshness(view, build, current, checked);
        if (state.state !== "current" && (input.view === "auto" || input.freshness !== "allow_stale")) continue;
        let page = current;
        const instant = input.knownAt;
        if (instant) {
          const entry = current.history.findLast(({ at }) => knownAt({ recordedAt: at }, instant));
          const row =
            entry &&
            (entry.revision === current.revision
              ? current
              : this.priorRevision(ctx, view, build, current, entry.revision));
          if (!row) {
            historyGap = true;
            continue;
          }
          page = row;
        }
        const effective = input.validAt ?? input.knownAt ?? now;
        if (!input.validAt && !input.knownAt) for (const fact of page.facts) lexical?.boundary(fact, now);
        const selected = eligibleFacts(page, effective, input.view === "auto");
        const fields = lexical
          ? lexical.read(page.id, page.renderedHash, page.retained)
          : documentFields(page.retained);
        const blocks = generatedBlocks(page.retained);
        const authored = blocks ? blocks.before + "\n" + blocks.after : "";
        const filtered = selected.length !== page.facts.length;
        // Authored text remains in the visible corpus independently of the
        // query. A title alone must not surface a fully excluded set of facts.
        if (filtered && !selected.length && !authored.trim()) continue;
        const body = filtered ? [authored, ...selected.map(({ statement }) => statement)].join("\n") : fields.body;
        if (!safeKnowledgeText(page.retained) || !safeKnowledgeText(page.path)) continue;
        const matching =
          input.query === "*"
            ? selected
            : matches(authored)
              ? []
              : selected.filter(({ statement }) => matches(statement));
        const item = this.item(page, page === current ? state : historical(state), matching);
        if (page !== current || input.knownAt || input.validAt || state.state !== "current") item.historical = true;
        if (input.view === "auto" && !item.historical && (filtered || selected.some((fact) => fact.validTo))) {
          item.ref = encodeKnowledgeRef({
            kind: "wiki",
            id: page.id,
            revision: page.revision,
            fragmentId: automaticFragment(selected),
          });
        }
        documents.push({
          item:
            complete && checked.state === "current"
              ? item
              : { ...item, coverage: { state: "partial", reason: "pending_sources", gaps: [] } },
          body,
          excludeHit: filtered && !selected.length && !matches(authored),
          aliases: fields.aliases,
          links: filtered ? [] : fields.links,
          tags: [page.category, ...fields.aliases, ...fields.tags].join(" "),
        });
      }
    }
    if (historyGap)
      coverage = {
        state: "partial",
        reason: "source_unreachable",
        gaps: [...(coverage.state === "complete" ? [] : coverage.gaps), { reason: "指定时点缺少可用的 Wiki 修订" }],
      };
    return { documents, collections, freshness, coverage, partial: false };
  }

  read(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    target: Target,
    requirement: "required" | "allow_stale",
    now: string,
    section?: string,
    purpose: Purpose = "recall",
  ) {
    const current = this.store.page(view, target.id);
    const build = current && this.store.build(view, current.collection.collectionId);
    if (!current || current.override || !build || !this.visible(ctx, view, current, build, purpose)) throw absent();
    const aggregate = this.freshness(view, build);
    const state = this.pageFreshness(view, build, current, aggregate);
    if (state.state !== "current" && (requirement === "required" || !target.revision)) {
      throw new HuhuError("VERSION_CONFLICT", "Wiki 需要按当前语料重新核对", { details: { reason: "WIKI_STALE" } });
    }
    const row =
      target.revision && target.revision !== current.revision
        ? this.priorRevision(ctx, view, build, current, target.revision)
        : current;
    if (!row) {
      throw new HuhuError("NOT_FOUND", "找不到指定的 Wiki 修订", { details: { reason: "REVISION_UNAVAILABLE" } });
    }
    const freshness = row === current ? state : historical(state);
    if (freshness.state !== "current" && requirement === "required")
      throw new HuhuError("VERSION_CONFLICT", "该修订已过期", { details: { reason: "WIKI_STALE" } });
    let retained = row.retained;
    let facts = row.facts;
    let ref = pageRef(row);
    if (target.fragmentId) {
      const blocks = generatedBlocks(retained);
      facts = eligibleFacts(row, now, true);
      if (
        !blocks ||
        target.revision !== current.revision ||
        freshness.state !== "current" ||
        target.fragmentId !== automaticFragment(facts)
      )
        throw absent();
      ref = encodeKnowledgeRef({ kind: "wiki", id: row.id, revision: row.revision, fragmentId: target.fragmentId });
      // The original YAML and summary also contain references to omitted facts.
      retained = blocks.before + GeneratedStart + "\n" + renderFacts(facts) + "\n" + GeneratedEnd + blocks.after;
    }
    const content = section ? readMarkdownSection(retained, section) : retained;
    const { body } = parseFrontmatter(retained).doc;
    const start = section
      ? markdownHeadings(retained).find(({ start }) => body.startsWith(content, start))!.start
      : body.length - retained.length;
    // A quote can support several claims. Match the compiler's line order, including the repeated summary.
    const occurrences = [...currentPicture(facts), ...facts];
    const lines = evidenceLines(retained, row.sourceRefs).flatMap((line, index) => {
      const fact = occurrences[index];
      if (
        !fact ||
        line.start < start ||
        line.end > start + content.length ||
        !fact.evidence.every((edge) => line.sourceRefs.includes(evidenceRef(edge)))
      )
        return [];
      return [{ start: line.start - start, end: line.end - start, fact }];
    });
    const projectItem = (included: WikiPage["facts"]): KnowledgeReadItem => ({
      ...this.item(row, freshness, included),
      ref,
      ...(aggregate.state !== "current" && {
        coverage: { state: "partial" as const, reason: "pending_sources" as const, gaps: [] },
      }),
      ...(freshness.state !== "current" && { historical: true as const }),
    });
    const item = projectItem([]);
    return {
      item,
      content,
      project: (offset: number, end: number) => {
        const facts = new Set(lines.filter((line) => line.start >= offset && line.end <= end).map((line) => line.fact));
        const split = lines.find((line) => line.start > offset && line.start < end && end < line.end);
        return { item: facts.size ? projectItem([...facts]) : item, end: split?.start ?? end };
      },
    };
  }

  assertEvidence(ctx: CapabilityContext, view: KnowledgeSnapshot, target: Target) {
    const record = readKnowledgeRecord(view, evidencePrefix + target.id + ".json", KnowledgeEvidence)?.data;
    if (!record || record.anchor.kind !== "bytes") throw absent();
    const authority = readKnowledgeRecord(view, PREFIX.evidence + target.id + ".json", evidenceAuthority)?.data;
    if (
      !authority ||
      knowledgeIsolated(view) ||
      tombstones(view).some((row) => deniesFragment(row, record.sourceId, record.fragmentId, record.quoteHash))
    )
      throw absent();
    if (authority.deletionEpoch > (view.publication?.deletionEpoch ?? 0)) throw absent();
    const source = this.store.sourceAvailable(view, record.sourceId, authority.scope);
    const gate = ctx.currentKnowledge?.();
    if (
      !source ||
      source.locator.kind !== "vault" ||
      !source.permissions.evidence ||
      (ctx.caller !== "desktop" && gate?.allowId(record.sourceId, "evidence") !== true) ||
      (target.revision && record.sourceRevision !== target.revision) ||
      (target.fragmentId && record.fragmentId !== target.fragmentId)
    )
      throw absent();
    return { record, range: record.anchor.range, source, sourcePath: source.locator.path };
  }

  evidenceItem(ctx: CapabilityContext, view: KnowledgeSnapshot, target: Target) {
    if (!view.read(PREFIX.evidence + target.id + ".json")) return;
    return this.projectEvidence(view, this.assertEvidence(ctx, view, target));
  }

  private projectEvidence(
    view: KnowledgeSnapshot,
    { record, source, sourcePath }: ReturnType<WikiReader["assertEvidence"]>,
  ) {
    const ref = encodeKnowledgeRef({
      kind: "evidence",
      id: record.evidenceId,
      revision: record.sourceRevision,
      fragmentId: record.fragmentId,
    });
    const sourceRef = encodeKnowledgeRef({ kind: "source", id: record.sourceId, revision: record.sourceRevision });
    const item: KnowledgeReadItem = {
      id: record.evidenceId,
      corpus: "wiki",
      contentKind: "evidence",
      revision: record.sourceRevision,
      ref,
      title: sourcePath.split("/").at(-1)!,
      sourceRefs: [sourceRef],
      claimIds: [],
      rootEvidenceIds: record.rootEvidenceIds,
      evidence: [{ ref: sourceRef, relation: "supports" }],
      evidenceStatus: "verified",
      freshness: {
        state: source.sourceRevision === record.sourceRevision ? "current" : "stale",
        checkedAt: record.observedAt,
        manifestRevision: null,
        processedThrough: view.commitSeq,
      },
      coverage: { state: "complete" },
      trust: {
        origin: "observed",
        status: "active",
        epistemic: "observed",
        confirmed: false,
        independentRoots: record.rootEvidenceIds.length,
      },
      time: { validFrom: null, validTo: null, recordedAt: record.observedAt },
      applicability: { scope: source.scope },
    };
    return item;
  }

  async evidence(ctx: CapabilityContext, view: KnowledgeSnapshot, target: Target) {
    const known = view.read(PREFIX.evidence + target.id + ".json");
    if (!known) return;
    const { record, range, source, sourcePath } = this.assertEvidence(ctx, view, target);
    const raw = await this.store.catalog.readRevision(record.sourceId, record.sourceRevision, view);
    const quote = Buffer.from(raw).subarray(range.start, range.end);
    if (hashKnowledgeBytes(quote) !== record.quoteHash) {
      throw new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });
    }
    if (
      this.view().commitSeq !== view.commitSeq ||
      (ctx.caller !== "desktop" && ctx.currentKnowledge?.().allowId(record.sourceId, "evidence") !== true)
    )
      throw absent();
    const item = this.projectEvidence(view, { record, range, source, sourcePath });
    const parsed = parseFrontmatter(raw);
    const yaml = parsed.doc.yaml;
    const sourceProperties =
      yaml && Buffer.byteLength(yaml) <= 3500 && safeKnowledgeText(yaml)
        ? {
            text: "---\n" + yaml.trimEnd() + "\n---\n",
            managedKeys: [...managedKnowledgePropertyKeys(parsed.data)],
          }
        : undefined;
    return { item: { ...item, ...(sourceProperties && { sourceProperties }) }, content: quote.toString("utf8") };
  }

  async lint(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"wiki.lint">,
  ): Promise<KnowledgeCapabilityOutput<"wiki.lint">> {
    const view = this.view();
    const { build, page } = this.select(ctx, view, input);
    if (!build) return { diagnostics: [], coverage: unknownCoverage() };
    const diagnostics: KnowledgeCapabilityOutput<"wiki.lint">["diagnostics"] = [];
    const rows = page
      ? [input.revision ? this.store.revision(view, page.id, input.revision) : page]
      : build.pageIds.map((id) => this.store.page(view, id));
    const revisions = new Map<string, Promise<string>>();
    const readRevision = (id: string, revision: string) => {
      const key = id + ":" + revision;
      let text = revisions.get(key);
      if (!text) {
        text = this.store.catalog.readRevision(id, revision, view);
        revisions.set(key, text);
      }
      return text;
    };
    for (const row of rows) {
      if (!row) continue;
      const ref = pageRef(row);
      if (!this.visible(ctx, view, row, build)) {
        // An owner can diagnose an exact published file whose source changed.
        // Never return the hidden page's contents, links or other diagnostics.
        if (
          ctx.caller !== "desktop" ||
          ctx.subject !== "desktop" ||
          input.revision ||
          !this.available(ctx, view, row, build)
        )
          continue;
        if (view.live(row.path)?.sha256 !== row.renderedHash) continue;
        try {
          for (const edge of row.facts.flatMap((fact) => fact.evidence))
            await readRevision(edge.sourceId, edge.sourceRevision);
        } catch (error) {
          if (!(error instanceof HuhuError) || error.details?.["reason"] !== "REVISION_UNAVAILABLE") throw error;
          diagnostics.push({ code: "REVISION_UNAVAILABLE", severity: "error", message: "无法验证准确来源修订", ref });
        }
        continue;
      }
      const checkFile = !input.revision && ctx.caller === "desktop";
      const live = checkFile ? this.store.api.vault.files.read(row.path)?.bytes.toString("utf8") : undefined;
      if (checkFile && live === undefined)
        diagnostics.push({ code: "PAGE_MISSING", severity: "error", message: "已发布页面的物理文件缺失", ref });
      if (!generatedBlocks(live ?? row.retained))
        diagnostics.push({ code: "MARKERS", severity: "error", message: "生成区标记缺失或重复", ref });
      if (row.links.some((id) => !build.pageIds.includes(id)))
        diagnostics.push({ code: "LINK", severity: "error", message: "目录引用了未发布页面", ref });
      if (!["schema", "usage", "index"].includes(row.category) && !row.facts.length && !row.questions.length) {
        diagnostics.push({
          code: "UNSUPPORTED_PAGE",
          severity: "warning",
          message: "页面缺少可核对的结论或待答问题",
          ref,
        });
      }
      if (Buffer.byteLength(row.retained) > 20_000)
        diagnostics.push({ code: "PAGE_SIZE", severity: "warning", message: "页面较长，可按小节打开准确来源", ref });
      if (row.questions.some(({ state }) => state !== "resolved"))
        diagnostics.push({
          code: "OPEN_QUESTION",
          severity: "warning",
          message: "仍有待答问题，需要更多获准来源",
          ref,
        });
      if (
        row.facts.some(
          ({ check, evidence }) => check === "disputed" || evidence.some(({ relation }) => relation === "contradicts"),
        )
      ) {
        diagnostics.push({ code: "CONFLICT", severity: "warning", message: "来源存在分歧，保留两侧证据", ref });
      }
      if (row.override) diagnostics.push({ code: "OVERRIDE", severity: "warning", message: "人工覆盖待核对", ref });
      for (const edge of row.facts.flatMap((fact) => fact.evidence)) {
        const text = readRevision(edge.sourceId, edge.sourceRevision);
        const valid =
          this.store.sourceAvailable(view, edge.sourceId) &&
          (await text.then(
            (body) => hashKnowledgeBytes(Buffer.from(body).subarray(edge.start, edge.end)) === edge.quoteHash,
            () => false,
          ));
        if (!valid)
          diagnostics.push({ code: "REVISION_UNAVAILABLE", severity: "error", message: "无法验证准确来源修订", ref });
      }
    }
    return { diagnostics, coverage: this.buildVisible(ctx, view, build) ? build.build.coverage : unknownCoverage() };
  }

  history(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"wiki.history">,
  ): KnowledgeCapabilityOutput<"wiki.history"> {
    const view = this.view();
    const { page, build } = this.select(ctx, view, { pageId: input.pageId });
    if (!page || !build) throw absent();
    return [...page.history].reverse().flatMap(({ revision, at, reason }) => {
      const row = this.store.revision(view, page.id, revision);
      if (!row || !this.visible(ctx, view, row, build)) return [];
      return [{ ref: pageRef(row), revision, at, reason, current: revision === page.revision }];
    });
  }

  diff(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"wiki.diff">): KnowledgeCapabilityOutput<"wiki.diff"> {
    const view = this.view();
    const { page, build } = this.select(ctx, view, { pageId: input.pageId });
    if (!page || !build) throw absent();
    const from = this.store.revision(view, page.id, input.fromRevision);
    const to = this.store.revision(view, page.id, input.toRevision);
    if (!from || !to || ![from, to].every((rev) => this.visible(ctx, view, rev, build))) throw absent();
    const draft = ctx.caller === "desktop" ? to.override : undefined;
    const text = draft
      ? ["--- 共同底稿", draft.base, "--- 人工版本", draft.local, "+++ 最新生成", draft.generated].join("\n")
      : ["--- " + from.revision, from.retained, "+++ " + to.revision, to.retained].join("\n");
    const limit = Math.min(10000, input.budget?.maxBytes ?? 10000, input.budget?.maxTokens ?? 10000);
    const buffer = Buffer.from(text);
    let end = Math.min(limit, buffer.length);
    while (end < buffer.length && (buffer[end]! & 0xc0) === 0x80) end--;
    return {
      from: pageRef(from),
      to: pageRef(to),
      diff: buffer.subarray(0, end).toString("utf8"),
      truncated: end < buffer.length,
    };
  }
}

function unknownCoverage(): KnowledgeReadItem["coverage"] {
  return { ...unknown, gaps: [] };
}
