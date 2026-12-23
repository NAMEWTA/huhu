import { lstatSync, readdirSync } from "node:fs";
import path from "node:path/posix";
import {
  KNOWLEDGE_CAPABILITY_CONTRACTS,
  KnowledgeCollectionVersion,
  KnowledgeHash,
  KnowledgeId,
  KnowledgeRef,
  KnowledgeScope,
  encodeKnowledgeRef,
  errors,
  type KnowledgeSource,
} from "@huhu/contracts";
import type { HuhuApi } from "@huhu/kernel";
import { parseFrontmatter, patchFrontmatter, versionOf, type OpStep } from "@huhu/vault";
import { z } from "zod";
import { knowledgeAccessResourceStep, localDocumentReader } from "../knowledge/access.js";
import { navigationProjection } from "../knowledge/core-navigation.js";
import { collectionId, documentResource, type DocumentEdit } from "../knowledge/documents.js";
import { deniesAdmission } from "../knowledge/tombstones.js";
import {
  DEFAULT_MANAGED_ROOTS,
  knowledgeRecordStep,
  readKnowledgeRecord,
  type KnowledgeCatalog,
} from "../knowledge/catalog.js";
import type { LexicalFields } from "../knowledge/lexical.js";
import { directoryMemories, scopeMatches, type MemoryRecord } from "../knowledge/memory.js";
import { hashKnowledgeBytes } from "../knowledge/normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "../knowledge/publication.js";
import {
  PAGE_TYPES,
  WIKI_STAGE_VERSION,
  evidenceRef,
  wikiCategories,
  wikiExtraction,
  wikiFact,
  wikiQuestion,
  type WikiFact,
  type WikiQuestion,
} from "./pipeline.js";
import { GeneratedEnd, GeneratedStart, generatedBlocks } from "../../shared/wiki.js";
import { wikiSchema, wikiUsage } from "./prompts/huhu.js";

const root = `${KNOWLEDGE_DIR}/wiki`;
export const PREFIX = {
  pages: root + "/pages/",
  builds: root + "/builds/",
  extracts: root + "/extracts/",
  revisions: root + "/revisions/",
  attempts: root + "/attempts/",
  shadow: root + "/shadow/",
  roots: root + "/roots/",
  evidence: root + "/evidence/",
};
export const wikiBuildSummary = KNOWLEDGE_CAPABILITY_CONTRACTS["wiki.status"].output.shape.latestAttempt.unwrap();
export type WikiBuildSummary = z.infer<typeof wikiBuildSummary>;
const category = z.union([wikiCategories, z.enum(["index", "schema", "usage"])]);
const timeline = z.strictObject({ at: z.iso.datetime(), revision: z.string(), reason: z.string() });
const compiledSource = wikiExtraction.extend({ topics: z.array(z.string()) });
export const wikiShadow = z.strictObject({
  signature: KnowledgeHash,
  id: KnowledgeId.nullable(),
  scope: KnowledgeScope,
  sourceIds: z.array(KnowledgeId).optional(),
  mode: z.enum(["incremental", "rebuild"]),
  continueAutomatically: z.boolean(),
});
const rootOwner = z.strictObject({ sourceId: KnowledgeId });
const override = z.strictObject({ base: z.string(), local: z.string(), generated: z.string() });
export const wikiPage = z.strictObject({
  id: KnowledgeId,
  key: z.string(),
  title: z.string(),
  path: z.string(),
  category,
  revision: z.string(),
  collection: KnowledgeCollectionVersion,
  scope: KnowledgeScope,
  inputManifestHash: KnowledgeHash,
  generatedAt: z.iso.datetime(),
  generated: z.string(),
  retained: z.string(),
  renderedHash: KnowledgeHash,
  facts: z.array(wikiFact),
  questions: z.array(wikiQuestion),
  rootEvidenceIds: z.array(KnowledgeId),
  sourceRefs: z.array(KnowledgeRef),
  sourceIds: z.array(KnowledgeId),
  links: z.array(KnowledgeId),
  history: z.array(timeline),
  coverage: KNOWLEDGE_CAPABILITY_CONTRACTS["wiki.status"].output.shape.latestAttempt.unwrap().shape.coverage,
  override: override.optional(),
  authoredScope: z.array(z.strictObject({ id: KnowledgeId, scope: KnowledgeScope })).optional(),
  authoredEpoch: z.int().nonnegative().optional(),
});
export type WikiPage = z.infer<typeof wikiPage>;
export const evidenceAuthority = z.strictObject({ scope: KnowledgeScope, deletionEpoch: z.int().nonnegative() });
export const wikiPublication = z.strictObject({
  collection: KnowledgeCollectionVersion,
  scope: KnowledgeScope,
  signature: KnowledgeHash,
  rules: KnowledgeHash,
  inputFingerprint: KnowledgeHash,
  sourceIds: z.array(KnowledgeId).optional(),
  inputs: z.record(z.string(), z.string()),
  extractionGeneration: KnowledgeId.nullable(),
  processor: KnowledgeHash,
  build: wikiBuildSummary,
  lastSuccessful: wikiBuildSummary.nullable(),
  pageIds: z.array(KnowledgeId),
  policyEpoch: z.int(),
  deletionEpoch: z.int(),
  checks: z.array(z.strictObject({ pageId: KnowledgeId, reason: z.string() })),
});
export type WikiPublication = z.infer<typeof wikiPublication>;
type Write = Extract<OpStep, { action: "write" }>;
type PageDraft = Pick<WikiPage, "key" | "title" | "category" | "facts" | "questions" | "links"> & { generated: string };
export const pageRef = (row: WikiPage) => encodeKnowledgeRef({ kind: "wiki", id: row.id, revision: row.revision });
export const currentPicture = <T>(entries: T[]) => entries.slice(0, 5);

function scopeKey(scope: KnowledgeScope) {
  return JSON.stringify(Object.entries(scope).sort(([left], [right]) => left.localeCompare(right)));
}
const markdownText = (value: string) => value.replace(/[\n\r]+/gu, " ").replace(/[\\<>&[\]()*_`]/gu, "\\$&");

export function renderFacts(entries: WikiFact[]) {
  const examples = entries.map((item) => {
    const times =
      item.validFrom || item.validTo ? `（${item.validFrom ?? "起点未知"} 至 ${item.validTo ?? "有效"}）` : "";
    const cited = item.evidence.map((edge) => `[原句](${evidenceRef(edge)})`).join(" ");
    return `- ${item.check === "disputed" || item.evidence.some((edge) => edge.relation === "contradicts") ? "【争议】" : ""}${markdownText(item.statement)}${times} ${cited}`;
  });
  return `## Current picture\n\n${currentPicture(examples).join("\n")}\n\n## 关键结论\n\n${examples.join("\n")}`;
}

const span = z.tuple([z.int().nonnegative(), z.int().nonnegative()]);
const storedPage = wikiPage
  .omit({ title: true, retained: true, generated: true, override: true, facts: true, questions: true })
  .extend({
    override: z.boolean(),
    facts: z.array(wikiFact.omit({ statement: true }).extend({ span })),
    questions: z.array(wikiQuestion.omit({ question: true }).extend({ span })),
  });
const pointer = z.object({ id: KnowledgeId, revision: z.string() });

export function wikiPageSteps(view: KnowledgeSnapshot, page: WikiPage): Write[] {
  const current = PREFIX.pages + page.id + ".json";
  const base = PREFIX.revisions + page.id + "/" + page.revision;
  const { title: _title, generated, retained, override, facts, questions, ...meta } = page;
  const machine = override?.generated ?? generated;
  const locate = (value: string) => {
    const encoded = markdownText(value);
    const start = machine.indexOf(encoded);
    if (start < 0) throw errors.invalidInput("Wiki 修订缺少对应段落");
    return [start, start + encoded.length];
  };
  const stored = storedPage.parse({
    ...meta,
    override: !!override,
    facts: facts.map(({ statement, ...item }) => ({ ...item, span: locate(statement) })),
    questions: questions.map(({ question, ...item }) => ({ ...item, span: locate(question) })),
  });
  const archive = (suffix: string, text: string): Write => ({
    action: "write",
    path: base + suffix,
    bytes: Buffer.from(text),
    expectedVersion: null,
  });
  return [
    knowledgeRecordStep(current, pointer.parse(page), view.read(current)?.version ?? null),
    knowledgeRecordStep(base + ".json", stored, null),
    archive(".md", retained),
    ...(override ? [archive(".base.md", override.base), archive(".incoming.md", override.generated)] : []),
  ];
}

export function readWikiRevision(
  view: KnowledgeSnapshot,
  id: string,
  revision: string,
  live = false,
  lexical?: LexicalFields,
) {
  const base = PREFIX.revisions + id + "/" + revision;
  const stored = readKnowledgeRecord(view, base + ".json", storedPage)?.data;
  if (!stored || stored.id !== id || stored.revision !== revision) return;
  const file = view.read(live ? stored.path : base + ".md");
  if (!file || hashKnowledgeBytes(file.bytes) !== stored.renderedHash) return;
  const retained = file.bytes.toString("utf8");
  const blocks = generatedBlocks(retained);
  if (!blocks) return;
  const { generated } = blocks;
  const { override, questions, facts, ...meta } = stored;
  const incoming = override ? view.read(base + ".incoming.md")?.bytes.toString("utf8") : generated;
  if (incoming === undefined) return;
  const extract = ([start, end]: [number, number]) => incoming.slice(start, end).replace(/\\(.)/gu, "$1");
  return wikiPage.parse({
    ...meta,
    retained,
    generated,
    title: lexical?.title(id, stored.renderedHash) ?? parseFrontmatter(retained).data.title,
    facts: facts.map(({ span, ...item }) => ({ ...item, statement: extract(span) })),
    questions: questions.map(({ span, ...item }) => ({ ...item, question: extract(span) })),
    ...(override && {
      override: { base: view.read(base + ".base.md")?.bytes.toString("utf8"), local: generated, generated: incoming },
    }),
  });
}

export function archivedPages(view: KnowledgeSnapshot) {
  return view.entries(PREFIX.pages).map((rel) => {
    const { id, revision } = readKnowledgeRecord(view, rel, pointer)!.data;
    const page = readWikiRevision(view, id, revision);
    if (!page) throw errors.versionConflict(revision);
    return page;
  });
}

export function pageId(collection: string, key: string) {
  return "wiki-" + hashKnowledgeBytes(JSON.stringify([collection, key])).slice(0, 40);
}

function navigation(
  pages: Pick<WikiPage, "id" | "category" | "path" | "title">[],
  memories: ReturnType<typeof directoryMemories>,
) {
  const { index, links } = navigationProjection([...pages, ...memories]);
  // The build owns Wiki IDs only. The document policy checks every Markdown link.
  const built = new Set(pages.map(({ id }) => id));
  return { links: links.filter((id) => built.has(id)), generated: index };
}

export class WikiStore {
  constructor(
    readonly api: HuhuApi,
    readonly catalog: KnowledgeCatalog,
  ) {
    catalog.documents.register("wiki", (edit) => this.publishEdit(edit));
  }

  scopeFolder(scope: KnowledgeScope) {
    return this.collectionId(scope);
  }

  collectionId(scope: KnowledgeScope) {
    return collectionId(this.api.vault.vaultId, scope);
  }

  build(view: KnowledgeSnapshot, collectionId: string) {
    return readKnowledgeRecord(view, PREFIX.builds + collectionId + ".json", wikiPublication)?.data;
  }
  builds(view: KnowledgeSnapshot) {
    return view.entries(PREFIX.builds).map((rel) => readKnowledgeRecord(view, rel, wikiPublication)!.data);
  }
  page(view: KnowledgeSnapshot, id: string, lexical?: LexicalFields) {
    if (!this.catalog.documents.available(id)) return;
    const current = readKnowledgeRecord(view, PREFIX.pages + id + ".json", pointer)?.data;
    const resource = documentResource(view, id);
    if (!current || !resource?.wiki || resource.state !== "admitted" || resource.revision !== current.revision) return;
    try {
      const page = readWikiRevision(view, id, current.revision, true, lexical);
      if (page?.renderedHash === resource.contentHash && page.path === resource.path) return page;
    } catch {
      // Never serve an archived copy when the published file is missing or edited.
      if (view.has(resource.path)) this.catalog.observeMissingDocument(resource.path);
    }
  }
  revision(view: KnowledgeSnapshot, id: string, rev: string) {
    return readWikiRevision(view, id, rev);
  }
  pages(view: KnowledgeSnapshot) {
    return archivedPages(view);
  }
  evidenceRootOwner(view: KnowledgeSnapshot, collection: string, rootId: string) {
    return readKnowledgeRecord(view, PREFIX.roots + collection + "/" + rootId + ".json", rootOwner)?.data.sourceId;
  }
  cache(view: KnowledgeSnapshot, key: string) {
    return readKnowledgeRecord(view, PREFIX.extracts + key + ".json", compiledSource)?.data;
  }
  cacheStep(key: string, result: z.infer<typeof compiledSource>) {
    return knowledgeRecordStep(PREFIX.extracts + key + ".json", result, null);
  }

  members(view: KnowledgeSnapshot, scope: KnowledgeScope, selected?: readonly string[]) {
    return this.catalog
      .sources(view)
      .filter(
        (source) =>
          scopeMatches(source.scope, scope) &&
          scopeMatches(scope, source.scope) &&
          (!selected || selected.includes(source.sourceId)) &&
          source.locator.kind === "vault" &&
          (source.format === "markdown" || source.format === "text") &&
          source.permissions.wiki &&
          source.permissions.model &&
          source.admittedHash !== null,
      );
  }

  corpus(view: KnowledgeSnapshot, scope: KnowledgeScope, selected?: readonly string[], deadline = Infinity) {
    if (selected && selected.length > 2000) throw errors.invalidInput("单个 Wiki 集合最多明确选择 2000 份来源");
    const members = this.members(view, scope, selected).sort((left, right) =>
      left.sourceId.localeCompare(right.sourceId),
    );
    const roots = Object.values(this.catalog.managedRoots(view)).map((item) => item.toLowerCase());
    roots.push(...Object.values(DEFAULT_MANAGED_ROOTS).map((value) => value.toLowerCase()));
    const currentById = this.currentPaths();
    const sources = this.catalog.sources(view);
    const unsupported = sources.filter(
      (source) =>
        source.locator.kind === "vault" &&
        scopeMatches(source.scope, scope) &&
        scopeMatches(scope, source.scope) &&
        source.permissions.wiki &&
        source.permissions.model &&
        source.admittedHash &&
        source.format !== "markdown" &&
        source.format !== "text" &&
        (!selected || selected.includes(source.sourceId)),
    );
    const registered = new Set(
      sources.flatMap((source) =>
        source.locator.kind === "vault"
          ? [currentById.get(source.sourceId) ?? source.locator.path, source.locator.path]
          : [],
      ),
    );
    const unknown: string[] = [];
    let scanned = 0;
    const withinBudget = () => {
      if (scanned > 20_000 || performance.now() >= deadline) throw errors.invalidInput("语料目录超过本次核对上限");
    };
    const directory = this.api.vault.files.root;
    const visit = (rel: string, depth: number) => {
      if (depth > 32) throw errors.invalidInput("语料目录超过本次核对上限");
      for (const file of readdirSync(rel ? this.api.vault.files.abs(rel) : directory, { withFileTypes: true })) {
        scanned++;
        withinBudget();
        if (file.name.startsWith(".")) continue;
        const next = path.join(rel, file.name);
        const normalized = next.toLowerCase();
        if (roots.some((item) => normalized === item || normalized.startsWith(item + "/"))) continue;
        if (file.isDirectory()) visit(next, depth + 1);
        else if (file.isFile() && /\.md$|\.txt$/i.test(next) && !registered.has(next)) unknown.push(next);
      }
    };
    visit("", 0);
    const pending = new Set<string>();
    const inputs = members.map((source) => {
      withinBudget();
      if (source.locator.kind !== "vault") throw errors.invalidInput("当前 Wiki 只处理 Vault 文本");
      const rel = currentById.get(source.sourceId) ?? source.locator.path;
      const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
      const file = stat?.isFile() && stat.size <= 10 * 1024 * 1024 ? this.api.vault.files.read(rel) : null;
      const live = file && hashKnowledgeBytes(file.bytes);
      if (live !== source.contentHash || source.admittedHash !== live) pending.add(source.sourceId);
      return [
        source.sourceId,
        source.sourceRevision,
        source.contentHash,
        source.admittedHash,
        source.scope,
        source.permissions,
        live,
      ];
    });
    const membership = [...new Set(selected ?? [])].sort();
    return {
      members,
      pending,
      unsupported,
      rules: hashKnowledgeBytes(JSON.stringify([scopeKey(scope), membership])),
      signature: hashKnowledgeBytes(
        JSON.stringify([
          inputs,
          unsupported.map(({ sourceId, sourceRevision }) => [sourceId, sourceRevision]).sort(),
          unknown.sort(),
        ]),
      ),
    };
  }

  sourceAvailable(view: KnowledgeSnapshot, sourceId: string, scope?: KnowledgeScope): KnowledgeSource | undefined {
    const source = this.catalog.source(sourceId, view);
    if (
      !source?.admittedHash ||
      !source.permissions.wiki ||
      !source.permissions.model ||
      source.locator.kind !== "vault" ||
      (scope && (!scopeMatches(source.scope, scope) || !scopeMatches(scope, source.scope)))
    )
      return;
    const rel = this.currentPaths().get(sourceId) ?? source.locator.path;
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    if (stat?.isFile() && stat.nlink === 1) return source;
  }

  private currentPaths() {
    const file = this.api.vault.files.read(".huhu/notes/identities.json");
    const identities = file ? z.record(z.string(), z.string()).parse(JSON.parse(file.bytes.toString("utf8"))) : {};
    return new Map(Object.entries(identities).map(([rel, id]) => [id, rel]));
  }

  latest(collection: string): WikiBuildSummary | null {
    const file = this.api.vault.files.read(PREFIX.attempts + collection + ".json");
    return file ? wikiBuildSummary.parse(JSON.parse(file.bytes.toString("utf8"))) : null;
  }

  async recordAttempt(collection: string, attempt: WikiBuildSummary) {
    const rel = PREFIX.attempts + collection + ".json";
    await this.api.vault.files.write(rel, Buffer.from(JSON.stringify(attempt)), {
      expectedVersion: this.api.vault.files.currentVersion(rel),
    });
    this.api.events.publish("entity.changed", { kind: "wiki-build", id: collection, op: "updated" });
  }

  drafts(
    view: KnowledgeSnapshot,
    collection: string,
    rootPath: string,
    facts: WikiFact[],
    questions: WikiQuestion[],
    order: string[],
    scope: KnowledgeScope,
    prior: ReadonlyMap<string, WikiPage>,
  ): PageDraft[] {
    // External deletion retires the pointer but keeps the withdrawn resource, even on a full rebuild.
    const deleted = (key: string) => {
      const id = pageId(collection, key);
      return !prior.has(id) && documentResource(view, id)?.state === "withdrawn";
    };
    const result: (PageDraft & { category: keyof typeof PAGE_TYPES })[] = [];
    const groups = new Map<string, Map<string, WikiFact[]>>();
    const byTopic = new Map<string, WikiQuestion[]>();
    for (const question of questions) {
      const list = byTopic.get(question.key) ?? [];
      list.push(question);
      byTopic.set(question.key, list);
    }
    for (const fact of facts) {
      const id = fact.key + ":" + fact.category;
      const topic = groups.get(fact.key) ?? new Map<string, WikiFact[]>();
      const prior = topic.get(id) ?? [];
      prior.push(fact);
      topic.set(id, prior);
      groups.set(fact.key, topic);
    }
    for (const key of order) {
      for (const [group, entries] of groups.get(key) ?? []) {
        if (deleted(group)) continue;
        const first = entries[0]!;
        const related = byTopic.get(key) ?? [];
        result.push({
          key: group,
          title: first.title,
          category: first.category,
          facts: entries,
          questions: related,
          links: [],
          generated:
            renderFacts(entries) +
            (related.length
              ? "\n\n## 相关问题\n\n" + related.map((item) => "- " + markdownText(item.question)).join("\n")
              : ""),
        });
      }
    }
    if (questions.length && !deleted("questions")) {
      result.push({
        key: "questions",
        title: "未解问题",
        category: "open-question",
        facts: [],
        questions,
        links: [],
        generated: `## 未解问题\n\n${questions.map((item) => `- ${markdownText(item.question)}（${item.state}）`).join("\n")}`,
      });
    }
    const entries = result.map(({ key, category, title }) => {
      const id = pageId(collection, key);
      return prior.get(id) ?? { id, category, title, path: `${rootPath}/${PAGE_TYPES[category]}/${id}.md` };
    });
    const guides: PageDraft[] = [
      {
        key: "schema",
        title: "Wiki 页面规范",
        category: "schema",
        facts: [],
        questions: [],
        links: [],
        generated: wikiSchema,
      },
      {
        key: "usage",
        title: "Wiki 阅读指南",
        category: "usage",
        facts: [],
        questions: [],
        links: [],
        generated: wikiUsage,
      },
      {
        key: "index",
        title: scope.projectId ? scope.projectId + " Wiki" : "Wiki 首页",
        category: "index",
        facts: [],
        questions: [],
        ...navigation(entries, directoryMemories(this.catalog, view, scope, new Date().toISOString())),
      },
    ];
    return [...guides.filter(({ key }) => !deleted(key)), ...result];
  }

  prepare(
    draft: PageDraft,
    rootPath: string,
    collection: WikiPage["collection"],
    scope: KnowledgeScope,
    metadata: Pick<WikiPage, "inputManifestHash" | "coverage" | "generatedAt">,
    previous: WikiPage | undefined,
    authoredProvenance: { bindings: NonNullable<WikiPage["authoredScope"]>; deletionEpoch: number },
    restoreReason?: string,
    view = this.catalog.writer.snapshot(),
  ) {
    const id = pageId(collection.collectionId, draft.key);
    const filename =
      draft.category === "index"
        ? "_index.md"
        : draft.category === "schema"
          ? "_schema.md"
          : draft.category === "usage"
            ? "USAGE.md"
            : `${PAGE_TYPES[draft.category]}/${id}.md`;
    const rel = previous?.path ?? path.join(rootPath, filename);
    const file = view.live(rel);
    if (previous && !view.has(rel)) throw errors.versionConflict(previous.revision);
    if (previous && (!file || !this.catalog.documents.available(id))) throw errors.versionConflict(previous.revision);
    if (file && previous) this.catalog.documents.validate(rel, file.bytes.toString("utf8"), "wiki", previous.retained);
    if (file && !previous) throw errors.nameConflict(rel);
    if (
      (draft.category === "schema" || draft.category === "usage") &&
      previous &&
      file &&
      hashKnowledgeBytes(file.bytes) !== previous.renderedHash
    ) {
      throw errors.versionConflict(file.version);
    }
    const text = file?.bytes.toString("utf8");
    const blocks = text === undefined ? undefined : generatedBlocks(text);
    if (text && !blocks) throw errors.invalidInput("Wiki 生成区标记被修改，请先保全人工稿");
    const oldBlocks = previous && generatedBlocks(previous.retained);
    const overridden =
      blocks &&
      previous &&
      (blocks.generated !== previous.generated || (previous.override && blocks.generated !== draft.generated));
    const machine =
      overridden && blocks && previous
        ? { base: previous.override?.base ?? previous.generated, local: blocks.generated, generated: draft.generated }
        : undefined;
    const authored = blocks?.before ?? "\n";
    const trailing = blocks?.after ?? "\n\n## 人工记录\n";
    const generated = machine?.local ?? draft.generated;
    const sourceRefs = [...new Set(draft.facts.flatMap((fact) => fact.evidence.map(evidenceRef)))];
    const rootEvidenceIds = [...new Set(draft.facts.flatMap((fact) => fact.evidence.map((edge) => edge.root)))];
    const sourceIds = [
      ...new Set([
        ...draft.facts.flatMap((fact) => fact.evidence.map((edge) => edge.sourceId)),
        ...draft.questions.map((item) => item.sourceId),
      ]),
    ];
    const body = authored + GeneratedStart + "\n" + generated + "\n" + GeneratedEnd + trailing;
    const properties = text ? parseFrontmatter(text) : undefined;
    const baseText = text && properties ? text.slice(0, text.length - properties.doc.body.length) + body : body;
    const hasAuthored = !!(machine || (oldBlocks && (authored !== oldBlocks.before || trailing !== oldBlocks.after)));
    const authoredScope = previous?.authoredScope ?? (hasAuthored ? authoredProvenance.bindings : undefined);
    const authoredEpoch = previous?.authoredEpoch ?? (hasAuthored ? authoredProvenance.deletionEpoch : undefined);
    const stable =
      !restoreReason &&
      previous &&
      file &&
      previous.renderedHash === hashKnowledgeBytes(file.bytes) &&
      previous.generated === generated &&
      JSON.stringify([
        previous.sourceRefs,
        previous.facts,
        previous.questions,
        previous.override,
        previous.coverage,
      ]) === JSON.stringify([sourceRefs, draft.facts, draft.questions, machine, metadata.coverage]);
    if (stable) return { page: { ...previous, collection }, steps: [] as Write[], version: file.version, path: rel };
    const revision =
      "r-" +
      hashKnowledgeBytes(
        JSON.stringify([previous?.revision, metadata.inputManifestHash, baseText, sourceRefs, machine]),
      ).slice(0, 24);
    const history = [
      ...(previous?.history ?? []),
      {
        at: metadata.generatedAt,
        revision,
        reason: restoreReason ?? (machine ? "人工覆盖保留" : previous ? "语料重核" : "首版发布"),
      },
    ].slice(-30);
    const bytes = Buffer.from(
      patchFrontmatter(baseText, {
        huhu: { kind: "wiki", id, schema: 1 },
        title: properties?.data.title ?? draft.title,
        wiki: {
          category: draft.category === "usage" ? "schema" : draft.category,
          pageId: id,
          pageType: draft.category,
          scopeId: scope.scopeId ?? collection.collectionId,
          scope,
          generatorVersion: WIKI_STAGE_VERSION,
          inputManifestHash: metadata.inputManifestHash,
          sourceRefs,
          claimIds: draft.facts.map(({ id: claim }) => claim),
          rootEvidenceIds,
          checkedScopeEpoch: collection.corpusEpoch,
          coverage: metadata.coverage,
          generatedAt: metadata.generatedAt,
        },
      }),
    );
    this.catalog.documents.validate(rel, bytes.toString("utf8"), "wiki");
    const page = wikiPage.parse({
      ...draft,
      title: properties?.data.title ?? draft.title,
      id,
      path: rel,
      revision,
      collection,
      scope,
      ...metadata,
      generated,
      retained: bytes.toString("utf8"),
      renderedHash: hashKnowledgeBytes(bytes),
      sourceRefs,
      sourceIds,
      rootEvidenceIds,
      history,
      ...(machine && { override: machine }),
      ...(authoredScope && { authoredScope, authoredEpoch }),
    });
    const steps: Write[] = [{ action: "write", path: rel, bytes, expectedVersion: file?.version ?? null }];
    return { page, steps, version: file?.version ?? null, path: rel };
  }

  pageSteps(view: KnowledgeSnapshot, page: WikiPage) {
    return wikiPageSteps(view, page);
  }

  /** Prepare a directory revision without compiling topics or touching authored blocks. */
  archiveDirectory(
    view: KnowledgeSnapshot,
    root: string,
    scope: KnowledgeScope,
    edits: ReadonlyMap<string, MemoryRecord>,
    at: string,
  ) {
    const collectionId = this.collectionId(scope);
    const id = pageId(collectionId, "index");
    const build = this.build(view, collectionId);
    const prior = this.page(view, id);
    const resource = documentResource(view, id);
    const permitted = localDocumentReader(this.catalog, view);
    const pages = (build?.pageIds ?? []).flatMap((pageId) => {
      if (pageId === id) return [];
      const page = this.page(view, pageId);
      return page && page.category !== "schema" && page.category !== "usage" && permitted(page.id) ? [page] : [];
    });
    const memories = directoryMemories(this.catalog, view, scope, at, edits);
    if (!prior && !memories.length) return [];
    const links = navigation(pages, memories);
    if (prior && prior.generated === links.generated) return [];
    const folder = path.join(root, collectionId);
    if (
      prior?.override ||
      (!prior && (resource || build || this.api.vault.files.exists(path.join(folder, "_index.md"))))
    )
      throw errors.versionConflict(prior?.revision ?? id);
    const collection = build?.collection ??
      prior?.collection ?? { collectionId, corpusEpoch: 0, membershipRulesRevision: 0 };
    const deletionEpoch = view.publication?.deletionEpoch ?? 0;
    const next = this.prepare(
      {
        key: "index",
        category: "index",
        title: prior?.title ?? (scope.projectId ? scope.projectId + " Wiki" : "Wiki 首页"),
        facts: [],
        questions: [],
        ...links,
      },
      folder,
      collection,
      scope,
      {
        generatedAt: at,
        inputManifestHash: prior?.inputManifestHash ?? hashKnowledgeBytes(links.generated),
        coverage: prior?.coverage ?? { state: "unknown", reason: "no_manifest", gaps: [] },
      },
      prior,
      { bindings: resource?.wiki?.sources ?? [], deletionEpoch },
      "核对已发布页面与记忆",
      view,
    );
    if (prior && next.version !== versionOf(Buffer.from(prior.retained))) throw errors.versionConflict(prior.revision);
    const { page } = next;
    return [
      ...next.steps,
      ...wikiPageSteps(view, page),
      knowledgeAccessResourceStep(
        {
          id,
          path: page.path,
          scope,
          revision: page.revision,
          contentHash: page.renderedHash,
          state: "admitted",
          purposes: resource?.purposes ?? ["recall", "evidence", "export"],
          wiki: resource?.wiki ?? { deletionEpoch, sources: [], editable: true },
        },
        view,
      ),
    ];
  }

  private pruneIndex(
    view: KnowledgeSnapshot,
    build: WikiPublication,
    indexId: string,
    removed: string,
    missingFromScan: DocumentEdit["missingFromScan"],
  ) {
    const index = this.page(view, indexId);
    if (!index || index.override) return;
    if (!index.links.includes(removed)) return [];
    const resource = documentResource(view, indexId);
    if (!resource?.wiki) return;
    const remaining: WikiPage[] = [];
    for (const id of index.links) {
      if (id === removed) continue;
      if (!build.pageIds.includes(id)) return;
      // Withdraw siblings lost in the same scan, but never treat a move or draft as a deletion.
      if (missingFromScan?.(id)) {
        const sibling = documentResource(view, id);
        if (sibling?.wiki && sibling.state === "admitted" && view.has(sibling.path) && !view.live(sibling.path))
          continue;
      }
      const page = this.page(view, id);
      if (!page) return;
      remaining.push(page);
    }
    const next = this.prepare(
      {
        ...index,
        ...navigation(remaining, directoryMemories(this.catalog, view, build.scope, new Date().toISOString())),
      },
      path.dirname(index.path),
      build.collection,
      build.scope,
      { inputManifestHash: index.inputManifestHash, coverage: index.coverage, generatedAt: new Date().toISOString() },
      index,
      { bindings: resource.wiki.sources, deletionEpoch: resource.wiki.deletionEpoch },
      "移除已删除页面的链接",
      view,
    );
    if (next.version !== versionOf(Buffer.from(index.retained))) return;
    return [
      ...next.steps,
      ...wikiPageSteps(view, next.page),
      knowledgeAccessResourceStep(
        { ...resource, revision: next.page.revision, contentHash: next.page.renderedHash },
        view,
      ),
    ];
  }

  private async publishEdit(edit: DocumentEdit) {
    const { view, resource, path, text, expectedVersion } = edit;
    const old = readWikiRevision(view, resource.id, resource.revision);
    if (!old || !resource.wiki || old.renderedHash !== resource.contentHash || old.path !== resource.path)
      throw errors.versionConflict(resource.revision);
    const contentHash = text === null ? null : hashKnowledgeBytes(text);
    const fingerprint = hashKnowledgeBytes(JSON.stringify([old.id, old.revision, path, contentHash]));
    const revision = "r-" + fingerprint.slice(0, 24);
    const writes: Write[] = [];
    const removes: string[] = [];
    const fence = () => {
      if (text === null) return;
      if (resource.wiki!.deletionEpoch !== (view.publication?.deletionEpoch ?? 0))
        throw errors.versionConflict(old.revision);
      for (const { id, scope } of resource.wiki!.sources) {
        const source = this.sourceAvailable(view, id, scope);
        if (
          !source ||
          source.locator.kind !== "vault" ||
          view.live(this.currentPaths().get(id) ?? source.locator.path)?.sha256 !== source.admittedHash ||
          old.facts.some((fact) =>
            fact.evidence.some((edge) => edge.sourceId === id && edge.sourceRevision !== source.sourceRevision),
          )
        )
          throw errors.versionConflict(old.revision);
      }
    };
    if (text !== null) {
      const parsed = this.catalog.documents.validate(path, text, "wiki", old.retained);
      const blocks = generatedBlocks(text);
      if (!resource.wiki.editable || !blocks || deniesAdmission(view, text, old.sourceRefs))
        throw errors.versionConflict(old.revision);
      edit.beforeCommit?.();
      fence();
      if (blocks.generated !== old.generated || old.override) {
        // Leave the draft outside the publication. The compiler preserves the three versions for review.
        if (expectedVersion !== undefined)
          await this.api.vault.files.write(path, Buffer.from(text), {
            expectedVersion,
            beforeCommit: () => {
              edit.beforeCommit?.();
              fence();
            },
          });
        return;
      }
      const at = new Date().toISOString();
      const page = wikiPage.parse({
        ...old,
        path,
        revision,
        title: parsed.data.title,
        retained: text,
        renderedHash: contentHash,
        authoredScope: resource.wiki.sources,
        authoredEpoch: resource.wiki.deletionEpoch,
        history: [...old.history, { at, revision, reason: old.path === path ? "人工编辑" : "页面更名" }].slice(-30),
      });
      writes.push(...wikiPageSteps(view, page));
      if (expectedVersion !== undefined)
        writes.push({ action: "write", path, bytes: Buffer.from(text), expectedVersion });
    } else {
      removes.push(PREFIX.pages + old.id + ".json");
      const collection = old.collection.collectionId;
      const rel = PREFIX.builds + collection + ".json";
      const publication = readKnowledgeRecord(view, rel, wikiPublication);
      if (publication?.data.pageIds.includes(old.id)) {
        const build = publication.data;
        const retired = new Set([old.id]);
        const indexId = pageId(collection, "index");
        if (old.id !== indexId && build.pageIds.includes(indexId)) {
          const steps = this.pruneIndex(view, build, indexId, old.id, edit.missingFromScan);
          if (steps) writes.push(...steps);
          // Keep a concurrent index draft intact and out of circulation until the next compilation.
          else retired.add(indexId);
        }
        writes.push(
          knowledgeRecordStep(
            rel,
            {
              ...build,
              inputFingerprint: fingerprint,
              pageIds: build.pageIds.filter((id) => !retired.has(id)),
              checks: build.checks.filter(({ pageId }) => !retired.has(pageId)),
            },
            publication.version,
          ),
        );
      }
    }
    writes.push(
      knowledgeAccessResourceStep(
        {
          ...resource,
          path,
          revision,
          ...(contentHash === null ? { state: "withdrawn" as const, purposes: [] } : { contentHash }),
        },
        view,
      ),
    );
    await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "wiki-edit:" + fingerprint,
      fingerprint,
      writes,
      removes,
      fence,
      ...(edit.beforeCommit && { authorizeEdit: edit.beforeCommit }),
      observed:
        expectedVersion !== undefined
          ? []
          : [{ path, contentHash }, ...(old.path === path ? [] : [{ path: old.path, contentHash: null }])],
    });
    for (const write of writes) {
      if (write.path !== path && !write.path.startsWith(KNOWLEDGE_DIR + "/"))
        this.api.events.publish("vault.fileChanged", { path: write.path, change: "modified" });
    }
  }
}
