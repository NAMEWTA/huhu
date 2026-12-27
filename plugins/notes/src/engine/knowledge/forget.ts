import { randomUUID } from "node:crypto";
import { readdirSync, unlinkSync } from "node:fs";
import {
  KnowledgeAccessResource,
  KnowledgeEvidence,
  KnowledgeHash,
  KnowledgeRevision,
  KnowledgeId,
  KnowledgeScope,
  KnowledgeVaultPath,
  decodeKnowledgeRef,
  errors,
  type KnowledgeRef,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { parseFrontmatter, patchFrontmatter, replaceBody, type OpStep } from "@huhu/vault";
import { z } from "zod";
import { GeneratedEnd, GeneratedStart, generatedBlocks } from "../../shared/wiki.js";
import { assertUnlinkedPath } from "../vault-path.js";
import { archivedPages, wikiPage, wikiPageSteps, PREFIX as WIKI } from "../wiki/store.js";
import { knowledgeAccessResourceStep } from "./access.js";
import { DEFAULT_MANAGED_ROOTS, knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { isCoreIndex, pruneCoreReferences } from "./core-navigation.js";
import { fragmentAt } from "./ingestion-store.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { evidencePrefix, KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";
import {
  TOMBSTONES,
  MemoryTombstone,
  containsFingerprint,
  contentFingerprint,
  deniesFragment,
  deniesRef,
  tombstones,
} from "./tombstones.js";

type Write = Extract<OpStep, { action: "write" }>;
type Version = {
  id: string;
  path: string;
  statement: string;
  scope: KnowledgeScope;
  sourceRefs: KnowledgeRef[];
  passages?: readonly { exact: string }[] | undefined;
};
const kind = z.enum([
  "source",
  "revision",
  "evidence",
  "claim",
  "index",
  "wiki",
  "memory",
  "skill",
  "shadow-history",
  "sync",
  "snapshot",
  "backup",
]);
const step = z.strictObject({
  kind,
  state: z.enum(["pending", "cleared", "failed", "outside-control"]),
  count: z.int().nonnegative(),
  reason: z.string().optional(),
});
export const cleanupReport = z.strictObject({
  cleanupId: KnowledgeId,
  deletionEpoch: z.int().nonnegative(),
  cleanup: z.array(step),
});
type Step = z.infer<typeof step>;
const cleanupIntent = cleanupReport.extend({
  scope: KnowledgeScope,
  logical: z.array(KnowledgeVaultPath),
  drafts: z.array(
    z.strictObject({ path: KnowledgeVaultPath.regex(/^\.huhu\/drafts\/[^/]+\.json$/u), hash: KnowledgeHash }),
  ),
  paths: z.array(KnowledgeVaultPath),
  entities: z.array(KnowledgeId),
  content: MemoryTombstone.shape.content,
  sources: z.array(KnowledgeVaultPath),
});
type CleanupIntent = z.infer<typeof cleanupIntent>;
const prefix = KNOWLEDGE_DIR + "/governance/cleanup/";
const resources = KNOWLEDGE_DIR + "/governance/resources/";
const sourceRevisions = KNOWLEDGE_DIR + "/revisions/";
const memoryPrefix = KNOWLEDGE_DIR + "/records/memory/";
const rawFragmentPrefix = KNOWLEDGE_DIR + "/ingestion/fragments/";
const absent = () => errors.notFound("资料不存在或不可访问");

export type HistoryCleanup = (selection: {
  ids: ReadonlySet<string>;
  paths: ReadonlySet<string>;
  sources: ReadonlySet<string>;
  sensitive(text: string): boolean;
}) => Promise<void>;
export type ForgetPlan = { intent: CleanupIntent; tombstone: MemoryTombstone; writes: Write[]; removes: string[] };

function recordMatches(value: unknown, ids: ReadonlySet<string>, tombstone: MemoryTombstone): boolean {
  if (typeof value === "string")
    return ids.has(value) || deniesRef(tombstone, value) || containsFingerprint(value, tombstone.content);
  if (Array.isArray(value)) return value.some((item) => recordMatches(item, ids, tombstone));
  return (
    value !== null &&
    typeof value === "object" &&
    Object.values(value).some((item) => recordMatches(item, ids, tombstone))
  );
}

function publicPath(view: KnowledgeSnapshot, rel: string) {
  return view.manifest.files.some(({ logicalPath }) => logicalPath === rel);
}

function secretPath(rel: string): Step["kind"] | undefined {
  if (rel.startsWith(memoryPrefix) || rel.startsWith(KNOWLEDGE_DIR + "/records/memory-versions/")) return "memory";
  if (rel.startsWith(evidencePrefix) || rel.startsWith(rawFragmentPrefix)) return "evidence";
  if (rel.startsWith(sourceRevisions)) return "revision";
  if (rel.startsWith(KNOWLEDGE_DIR + "/records/skills/")) return "skill";
  if (rel.startsWith(WIKI.extracts) || rel.startsWith(WIKI.pages) || rel.startsWith(WIKI.revisions)) return "wiki";
  if (rel.startsWith(KNOWLEDGE_DIR + "/jobs/") || rel.startsWith(KNOWLEDGE_DIR + "/records/use-receipts/"))
    return "snapshot";
  return;
}

export class KnowledgeForget {
  private tail: Promise<unknown> = Promise.resolve();
  private scheduled = new Set<string>();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly invalidateRecall: () => void,
    private readonly history: HistoryCleanup,
    private readonly signal: AbortSignal,
  ) {}

  plan(view: KnowledgeSnapshot, target: Version, revisions: readonly Version[]): ForgetPlan {
    const deletionEpoch = (view.publication?.deletionEpoch ?? 0) + 1;
    const fingerprints = new Map<string, MemoryTombstone["content"][number]>();
    const suppressText = (text: string) => {
      const digest = contentFingerprint(text);
      if (digest) fingerprints.set(digest.digest, digest);
    };
    for (const { statement, passages } of revisions) {
      suppressText(statement);
      for (const { exact } of passages ?? []) suppressText(exact);
    }
    const refs = [...new Set(revisions.flatMap(({ sourceRefs }) => sourceRefs))];
    const evidence = view.entries(evidencePrefix).flatMap((rel) => {
      const row = readKnowledgeRecord(view, rel, KnowledgeEvidence)?.data;
      return row ? [[rel, row] as const] : [];
    });
    const byEvidence = new Map(evidence.map(([, row]) => [row.evidenceId, row]));
    const sourceIds = new Set<string>();
    const fragments = new Map<string, MemoryTombstone["fragments"][number]>();
    for (const ref of refs) {
      const { id, fragmentId } = decodeKnowledgeRef(ref);
      const indexed = byEvidence.get(id);
      const sourceId = indexed?.sourceId ?? id;
      const fragment = indexed?.fragmentId ?? fragmentId;
      sourceIds.add(sourceId);
      if (!fragment) continue;
      fragments.set(sourceId + ":" + fragment, {
        sourceId,
        fragmentId: fragment,
        ...(indexed && { quoteHash: indexed.quoteHash }),
      });
      if (indexed?.anchor.kind !== "bytes") continue;
      const source = this.catalog.source(sourceId, view);
      const retained = view.read(`${sourceRevisions}${sourceId}/${indexed.sourceRevision}.txt`);
      const raw =
        retained ??
        (source?.locator.kind === "vault" && source.sourceRevision === indexed.sourceRevision
          ? this.api.vault.files.read(this.catalog.registeredFilePath(sourceId, source.locator.path))
          : null);
      if (!raw) continue;
      const { start, end } = indexed.anchor.range;
      const quote = raw.bytes.subarray(start, end);
      if (hashKnowledgeBytes(quote) === indexed.quoteHash) suppressText(quote.toString("utf8"));
    }
    const sources = this.catalog
      .sources(view)
      .flatMap((source) =>
        sourceIds.has(source.sourceId) && source.locator.kind === "vault"
          ? [source.locator.path, this.catalog.registeredFilePath(source.sourceId, source.locator.path)]
          : [],
      );
    for (const entry of this.api.vault.index.entries()) {
      if (entry.type === "file" && sourceIds.has("note-" + hashKnowledgeBytes(entry.path))) sources.push(entry.path);
    }
    for (const id of sourceIds) {
      const path = this.catalog.registeredFilePath(id, "");
      if (path) sources.push(path);
    }
    for (const rel of view.entries(rawFragmentPrefix)) {
      const fragment = fragmentAt(view, rel);
      if (fragment && fragments.has(fragment.sourceId + ":" + fragment.fragmentId)) suppressText(fragment.text);
    }
    const content = [...fingerprints.values()];
    const matches: MemoryTombstone = MemoryTombstone.parse({
      id: target.id,
      scope: target.scope,
      at: new Date().toISOString(),
      deletionEpoch,
      entities: [target.id],
      paths: [target.path],
      sourceIds: [...sourceIds],
      sourcePaths: [...new Set(sources)],
      content,
      refs,
      fragments: [...fragments.values()],
    });

    const affectedIds = new Set([target.id]);
    const affectedPaths = new Set([target.path]);
    const logical = new Map<string, Step["kind"]>();
    const affected = (value: unknown) => recordMatches(value, affectedIds, matches);
    // A matching Markdown revision invalidates its whole identity, including the
    // current pointer and other revisions that need not contain the same words.
    const memoryVersions = KNOWLEDGE_DIR + "/records/memory-versions/";
    for (const rel of view.entries(memoryVersions)) {
      if (!rel.endsWith(".md")) continue;
      const id = rel.slice(memoryVersions.length).split("/")[0]!;
      if (affectedIds.has(id) || !KnowledgeId.safeParse(id).success) continue;
      const text = view.read(rel)!.bytes.toString("utf8");
      if (affected(parseFrontmatter(text).doc.body)) affectedIds.add(id);
    }
    const pages = archivedPages(view);
    for (const page of pages) {
      if (
        page.facts.some(
          (fact) =>
            affected(fact.statement) ||
            fact.evidence.some((edge) => deniesFragment(matches, edge.sourceId, edge.fragmentId, edge.quoteHash)),
        ) ||
        containsFingerprint(page.generated, content) ||
        (page.override && affected(page.override))
      ) {
        affectedIds.add(page.id);
        affectedPaths.add(page.path);
      }
    }
    for (const page of pages)
      if (page.links.some((id) => affectedIds.has(id))) {
        affectedIds.add(page.id);
        affectedPaths.add(page.path);
      }

    for (const [rel, row] of evidence) {
      if (
        refs.some((ref) => decodeKnowledgeRef(ref).id === row.evidenceId) ||
        deniesFragment(matches, row.sourceId, row.fragmentId, row.quoteHash)
      ) {
        affectedIds.add(row.evidenceId);
        logical.set(rel, "evidence");
        logical.set(WIKI.evidence + row.evidenceId + ".json", "evidence");
      }
    }
    for (const entry of view.manifest.files) {
      const { logicalPath: rel } = entry;
      const category = secretPath(rel);
      if (!category) continue;
      if (rel.startsWith(sourceRevisions) && ![...sourceIds].some((id) => rel.startsWith(sourceRevisions + id + "/")))
        continue;
      const file = view.read(rel);
      if (!file) continue;
      const text = file.bytes.toString("utf8");
      if (rel.startsWith(rawFragmentPrefix)) {
        const fragment = fragmentAt(view, rel);
        if (
          fragment &&
          (deniesFragment(matches, fragment.sourceId, fragment.fragmentId, fragment.quoteHash) ||
            (containsFingerprint(fragment.text, content) && sourceIds.has(fragment.sourceId)))
        ) {
          logical.set(rel, "evidence");
          affectedIds.add(fragment.evidenceId);
        }
        continue;
      }
      const key = rel.split("/").find((part) => affectedIds.has(part.replace(/\.json$/, "")));
      const data: unknown = rel.endsWith(".json") ? JSON.parse(text) : text;
      if (!key && !affected(data)) continue;
      logical.set(rel, category);
      if (category === "memory" || category === "skill") {
        const row = data as { id?: string; skillId?: string; path?: string };
        const id = row.id ?? row.skillId;
        if (id && KnowledgeId.safeParse(id).success) affectedIds.add(id);
        if (row.path && publicPath(view, row.path)) affectedPaths.add(row.path);
      }
    }
    // Retained originals are removed only when their revision contains a forgotten fragment.
    for (const rel of logical.keys())
      if (rel.startsWith(sourceRevisions) && rel.endsWith(".txt")) {
        const metadata = rel.slice(0, -4) + ".json";
        if (view.read(metadata)) logical.set(metadata, "revision");
      }
    const writes: Write[] = [];
    const removes = new Set([...logical.keys(), target.path]);
    for (const rel of removes)
      if (rel.startsWith(sourceRevisions) && rel.endsWith(".json")) {
        const prior = readKnowledgeRecord(view, rel, KnowledgeRevision);
        if (prior && this.catalog.source(prior.data.sourceId, view)?.locator.kind === "vault") {
          writes.push(knowledgeRecordStep(rel, { ...prior.data, retained: false }, prior.version));
          removes.delete(rel);
        }
      }
    const sanitizedPages = new Map<string, { revision: string; contentHash: string }>();
    for (const page of pages.filter(({ id }) => affectedIds.has(id))) {
      const file = this.api.vault.files.read(page.path);
      if (!file) continue;
      const text = file.bytes.toString("utf8");
      const blocks = generatedBlocks(text);
      if (!blocks) continue;
      const generated = "本页源证据已撤回，等待重新编译。";
      const body = blocks.before + GeneratedStart + "\n" + generated + "\n" + GeneratedEnd + blocks.after;
      const original = parseFrontmatter(text).data.wiki;
      const metadata = original && typeof original === "object" ? original : {};
      const title = containsFingerprint(page.title, content) ? "待重新编译" : page.title;
      const revision = "r-redacted-" + deletionEpoch;
      const retained = patchFrontmatter(replaceBody(text, body), {
        title,
        wiki: { ...metadata, sourceRefs: [], claimIds: [], rootEvidenceIds: [] },
      });
      const bytes = Buffer.from(retained);
      const renderedHash = hashKnowledgeBytes(bytes);
      sanitizedPages.set(page.id, { revision, contentHash: renderedHash });
      writes.push({ action: "write", path: page.path, bytes, expectedVersion: file.version });
      const location = WIKI.pages + page.id + ".json";
      const { override: _override, ...safe } = page;
      writes.push(
        ...wikiPageSteps(
          view,
          wikiPage.parse({
            ...safe,
            title,
            revision,
            generated,
            retained,
            renderedHash,
            facts: [],
            questions: [],
            sourceIds: [],
            sourceRefs: [],
            rootEvidenceIds: [],
            links: [],
            history: [],
          }),
        ),
      );
      removes.delete(location);
      removes.delete(page.path);
    }
    for (const rel of view.entries(resources)) {
      const authority = readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data;
      if (!affectedIds.has(authority.id) && !affectedPaths.has(authority.path)) continue;
      if (authority.id !== target.id) {
        affectedIds.add(authority.id);
        affectedPaths.add(authority.path);
        const sanitized = sanitizedPages.get(authority.id);
        writes.push(
          knowledgeAccessResourceStep(
            {
              ...authority,
              ...(sanitized &&
                authority.wiki && { ...sanitized, wiki: { ...authority.wiki, deletionEpoch, sources: [] } }),
              state: "withdrawn",
              purposes: [],
            },
            view,
          ),
        );
      }
    }
    const roots = this.catalog.managedRoots(view);
    const wikiRoot = roots.wiki ?? DEFAULT_MANAGED_ROOTS.wiki;
    for (const rel of affectedPaths) {
      if (
        (rel.startsWith((roots.skill ?? DEFAULT_MANAGED_ROOTS.skill) + "/") ||
          (rel.startsWith(wikiRoot + "/") && rel.includes("/memories/"))) &&
        !writes.some(({ path }) => path === rel)
      )
        removes.add(rel);
    }
    const deniedCoreIds = new Set([...affectedIds, ...tombstones(view).flatMap(({ entities }) => entities)]);
    const sharedIndexes: string[] = [];
    for (const rel of view.entries(wikiRoot + "/")) {
      if (!isCoreIndex(rel, wikiRoot)) continue;
      const file = this.api.vault.files.read(rel);
      if (!file) continue;
      const text = file.bytes.toString("utf8");
      const kept = pruneCoreReferences(text, deniedCoreIds);
      if (kept === text) continue;
      writes.push({ action: "write", path: rel, bytes: Buffer.from(kept), expectedVersion: file.version });
      sharedIndexes.push(rel);
      logical.set(rel, "snapshot");
    }
    const draftsDir = ".huhu/drafts";
    assertUnlinkedPath(this.api.vault.files, draftsDir);
    const pendingDrafts: CleanupIntent["drafts"] = [];
    const drafts = this.api.vault.files.exists(draftsDir)
      ? readdirSync(this.api.vault.files.abs(draftsDir), { withFileTypes: true })
      : [];
    for (const draft of drafts) {
      if (!draft.isFile() || !draft.name.endsWith(".json")) continue;
      const rel = draftsDir + "/" + draft.name;
      const file = view.live(rel);
      if (!file) continue;
      let content: unknown;
      try {
        content = JSON.parse(file.bytes.toString("utf8"));
      } catch {
        continue;
      }
      const parsed = z.looseObject({ path: KnowledgeVaultPath, text: z.string() }).safeParse(content);
      if (!parsed.success || !affectedPaths.has(parsed.data.path)) continue;
      const block = pages.some((page) => page.path === parsed.data.path) && generatedBlocks(parsed.data.text);
      if (!block) {
        // The editor saves ordinary drafts outside the publication manifest.
        // Bind cleanup to the inspected bytes so a replacement is never deleted.
        pendingDrafts.push({ path: rel, hash: file.sha256 });
        if (view.has(rel)) removes.add(rel);
      } else {
        // A restored draft also carries the publication used for three-way
        // comparison. Retract the generated passage from both copies in this write.
        const scrub = (text: string, parts: NonNullable<ReturnType<typeof generatedBlocks>>) =>
          replaceBody(text, parts.before + GeneratedStart + "\n本页等待重新编译。\n" + GeneratedEnd + parts.after);
        const safe = scrub(parsed.data.text, block);
        const base = parsed.data.wikiBaseText;
        let wikiBaseText: string | undefined;
        if (typeof base === "string") {
          const original = generatedBlocks(base);
          if (original) wikiBaseText = scrub(base, original);
        }
        writes.push({
          action: "write",
          path: rel,
          bytes: Buffer.from(JSON.stringify({ ...parsed.data, text: safe, wikiBaseText })),
          expectedVersion: file.version,
        });
      }
      logical.set(rel, "snapshot");
    }
    const counts = new Map<Step["kind"], number>([
      ["index", affectedIds.size + sourceIds.size],
      ["shadow-history", affectedPaths.size],
      ["backup", 1],
    ]);
    for (const [, category] of logical) counts.set(category, (counts.get(category) ?? 0) + 1);
    const intent = cleanupIntent.parse({
      cleanupId: `cleanup-${randomUUID().replaceAll("-", "")}`,
      deletionEpoch,
      scope: target.scope,
      logical: [...new Set([...logical.keys(), ...removes, ...affectedPaths])],
      drafts: pendingDrafts,
      paths: [...affectedPaths],
      sources: [...new Set([...sources, ...sharedIndexes])],
      entities: [...new Set([...affectedIds, ...sourceIds])],
      content,
      cleanup: [
        ...[...counts].map(([kind, count]) => ({ kind, state: "pending", count })),
        {
          kind: "source",
          state: "outside-control",
          count: sources.length,
          reason: "用户原件及 Agent 原生历史保留在原处",
        },
        {
          kind: "sync",
          state: "outside-control",
          count: 0,
          reason: "远端 Git、外部备份、已发送内容与第三方日志无法从本机撤回",
        },
      ],
    });
    const tombstone = MemoryTombstone.parse({ ...matches, entities: [...affectedIds], paths: [...affectedPaths] });
    removes.delete(memoryPrefix + target.id + ".json");
    writes.push(
      knowledgeRecordStep(TOMBSTONES + target.id + ".json", tombstone, null),
      knowledgeRecordStep(prefix + intent.cleanupId + ".json", intent, null),
    );
    return { intent, tombstone, writes, removes: [...removes] };
  }

  list(ctx: CapabilityContext) {
    const view = this.catalog.writer.snapshot();
    return view.entries(prefix).flatMap((rel) => {
      const intent = readKnowledgeRecord(view, rel, cleanupIntent)!.data;
      return this.mayRead(ctx, intent) ? [this.summary(intent)] : [];
    });
  }

  status(ctx: CapabilityContext, cleanupId: string) {
    const intent = readKnowledgeRecord(
      this.catalog.writer.snapshot(),
      prefix + KnowledgeId.parse(cleanupId) + ".json",
      cleanupIntent,
    )?.data;
    if (!intent || !this.mayRead(ctx, intent)) throw absent();
    return this.summary(intent);
  }

  retry(ctx: CapabilityContext, cleanupId: string) {
    if (ctx.caller !== "desktop") throw absent();
    const status = this.status(ctx, cleanupId);
    if (this.scheduled.has(cleanupId) && status.cleanup.some(({ state }) => state === "failed")) {
      void this.tail.then(() => this.schedule(cleanupId));
    } else this.schedule(cleanupId);
    return status;
  }

  resume() {
    if (this.api.vault.files.readOnly) return;
    for (const rel of this.catalog.writer.snapshot().entries(prefix)) {
      const intent = readKnowledgeRecord(this.catalog.writer.snapshot(), rel, cleanupIntent)?.data;
      if (intent?.cleanup.some(({ state }) => state === "pending")) this.schedule(intent.cleanupId);
    }
  }

  schedule(cleanupId: string) {
    if (this.signal.aborted || this.scheduled.has(cleanupId)) return;
    this.scheduled.add(cleanupId);
    const work = this.tail.then(() => this.run(cleanupId)).finally(() => this.scheduled.delete(cleanupId));
    this.tail = work.catch(() => undefined);
  }

  private mayRead(ctx: CapabilityContext, intent: CleanupIntent) {
    return ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(intent.scope) === true;
  }

  private summary(intent: CleanupIntent) {
    return { cleanupId: intent.cleanupId, deletionEpoch: intent.deletionEpoch, cleanup: intent.cleanup };
  }

  private async run(cleanupId: string) {
    const path = prefix + cleanupId + ".json";
    let view = this.catalog.writer.snapshot();
    const intent = readKnowledgeRecord(view, path, cleanupIntent)?.data;
    if (!intent || !intent.cleanup.some(({ state }) => state === "pending" || state === "failed")) return;
    const failed = new Set<Step["kind"]>();
    const entities = new Set(intent.entities);
    const paths = new Set(intent.paths);
    const sources = new Set(intent.sources);
    const projections = new Set([...paths, ...intent.logical.filter((rel) => sources.has(rel))]);
    this.signal.throwIfAborted();
    try {
      this.invalidateRecall();
      // Refresh changed or removed projections, including shared core indexes.
      if (this.api.vault.index.refreshPaths([...projections]).size) failed.add("index");
    } catch {
      failed.add("index");
    }
    try {
      await this.history({
        ids: entities,
        paths,
        sources,
        sensitive: (text) => containsFingerprint(text, intent.content) || pruneCoreReferences(text, entities) !== text,
      });
    } catch {
      failed.add("shadow-history");
    }
    this.signal.throwIfAborted();
    try {
      const retained = new Set([
        ...projections,
        ...intent.logical.filter((rel) => rel.startsWith(".huhu/drafts/") || rel.startsWith(evidencePrefix)),
      ]);
      await this.catalog.writer.purgeVersions(new Set(intent.logical), retained);
    } catch {
      for (const { kind } of intent.cleanup)
        if (kind !== "index" && kind !== "shadow-history" && kind !== "sync") failed.add(kind);
    }
    for (const draft of intent.drafts) {
      try {
        const files = this.api.vault.files;
        files.guardSynchronousCommit([draft.path]);
        const current = view.live(draft.path);
        if (!current) continue;
        if (current.sha256 !== draft.hash) {
          failed.add("snapshot");
          continue;
        }
        unlinkSync(files.abs(draft.path));
      } catch {
        failed.add("snapshot");
      }
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      view = this.catalog.writer.snapshot();
      const record = readKnowledgeRecord(view, path, cleanupIntent);
      if (!record) return;
      const next = {
        ...record.data,
        cleanup: record.data.cleanup.map((step) =>
          step.state === "outside-control"
            ? step
            : {
                ...step,
                state: failed.has(step.kind) ? "failed" : "cleared",
                ...(failed.has(step.kind) ? { reason: "仍有纳管副本待核对，可重试" } : { reason: undefined }),
              },
        ),
      };
      const fingerprint = hashKnowledgeBytes(JSON.stringify(next));
      try {
        await this.catalog.writer.commit({
          expectedCommitSeq: view.commitSeq,
          intentKey: `cleanup:${cleanupId}:${view.commitSeq}`,
          fingerprint,
          writes: [knowledgeRecordStep(path, cleanupIntent.parse(next), record.version)],
        });
        this.api.events.publish("entity.changed", { kind: "knowledge-cleanup", id: cleanupId, op: "updated" });
        return;
      } catch {
        this.signal.throwIfAborted();
        if (this.catalog.writer.snapshot().commitSeq === view.commitSeq)
          throw errors.versionConflict(String(view.commitSeq));
      }
    }
  }
}
