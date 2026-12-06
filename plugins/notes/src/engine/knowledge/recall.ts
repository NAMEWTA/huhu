import type { KnowledgeRunContext } from "./run-context.js";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setImmediate as yieldNow } from "node:timers/promises";
import {
  HuhuError,
  KNOWLEDGE_BUDGET_STATE_DIR,
  KNOWLEDGE_INITIAL_TEXT_FORMATS,
  KNOWLEDGE_LIMITS,
  decodeKnowledgeRef,
  encodeKnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRef,
  type KnowledgeRefParts,
  type KnowledgeScope,
  type KnowledgeSource,
} from "@huhu/contracts";
import { KnowledgeAccessGate, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { parseFrontmatter } from "@huhu/vault";
import { z } from "zod";
import { assertUnlinkedPath } from "../vault-path.js";
import { knowledgeAccessState } from "./access.js";
import type { KnowledgeCatalog } from "./catalog.js";
import { memoryUseWrites } from "./memory-use.js";
import { KnowledgeMemory, memoryRef, safeKnowledgeText, scopeMatches, type MemoryRecord } from "./memory.js";
import { configAt, fragmentRef, retainedFragment } from "./ingestion-store.js";
import { vaultPurposeRules, withinVaultPurposePath } from "./vault-purpose.js";
import { hashKnowledgeBytes, knowledgeSourceTags, vaultEvidenceRoot } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import { rankKnowledge, vectorKeys, type SearchDocument } from "./search.js";
import { KnowledgeSearchIndex } from "./search-index.js";
import { type KnowledgeForget } from "./forget.js";
import { deniesFragment, deniesRef, redactSource, tombstones, vaultSourceFragment } from "./tombstones.js";
import { readMarkdownSection } from "./read-section.js";
import { locatePassage, rememberPassage } from "./source-passages.js";
import type { WikiReader } from "../wiki/read.js";

type Purpose = KnowledgeCapabilityInput<"knowledge.context.get">["purpose"];
type Budget = KnowledgeCapabilityInput<"knowledge.search">["budget"];
type Target = KnowledgeCapabilityInput<"knowledge.read">["ref"];
type SnapshotEntry = { owner: string; version: string; expires: number; refs: KnowledgeRef[] };
type Charge = { chars: number; bytes: number; tokens: number };
const SESSION = { chars: KNOWLEDGE_LIMITS.sessionChars, bytes: KNOWLEDGE_LIMITS.sessionChars * 3, tokens: KNOWLEDGE_LIMITS.sessionChars };
const EMPTY = { chars: 0, bytes: 0, tokens: 0 };
const usage = z.strictObject({ start: z.int().nonnegative(), used: z.strictObject({ chars: z.int().nonnegative(), bytes: z.int().nonnegative(), tokens: z.int().nonnegative() }) });
const known = () => errors.notFound("资料不存在或不可访问");
const unavailable = () => new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });

function weight(text: string): Charge {
  return { chars: text.length, bytes: Buffer.byteLength(text), tokens: Buffer.byteLength(text) };
}
function add(a: Charge, b: Charge): Charge {
  return { chars: a.chars + b.chars, bytes: a.bytes + b.bytes, tokens: a.tokens + b.tokens };
}
function fits(total: Charge, limit: Charge) {
  return total.chars <= limit.chars && total.bytes <= limit.bytes && total.tokens <= limit.tokens;
}
function refParts(ref: Target): Omit<KnowledgeRefParts, "revision"> & { revision?: string | undefined } {
  return typeof ref === "string" ? decodeKnowledgeRef(ref) : ref;
}

export class KnowledgeRecall {
  readonly memory: KnowledgeMemory;
  private readonly recent = new Map<string, SnapshotEntry>();
  private readonly cursorKey = randomUUID();
  private readonly volatile = new Map<string, { start: number; used: Charge }>();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly noteId: (path: string) => string | undefined | null,
    private readonly now: () => Date,
    private readonly modelConfigured: () => boolean,
    readonly hybrid: KnowledgeSearchIndex,
    private readonly wiki: WikiReader,
    forgetter: KnowledgeForget,
    private readonly ensureNoteId: (path: string) => Promise<string>,
  ) {
    this.memory = new KnowledgeMemory(
      api,
      catalog,
      now,
      (ctx, refs, view = this.catalog.writer.snapshot()) => {
        for (const ref of refs) {
          const target = refParts(ref);
          if (target.kind !== "source" && target.kind !== "evidence") throw errors.invalidInput("记忆来源必须指向原文或证据");
          if (tombstones(view).some((item) => deniesRef(item, ref))) throw known();
          // Wiki evidence has an immutable, authorized record behind its typed URI.
          if (target.kind === "evidence" && target.id.startsWith("evd-")) {
            this.wiki.assertEvidence(ctx, view, target);
          } else {
            this.raw(ctx, view, target);
          }
        }
      },
      forgetter,
    );
  }

  async remember(ctx: CapabilityContext, { sourceSelection, ...input }: KnowledgeCapabilityInput<"memory.remember">) {
    if (!sourceSelection) return this.memory.remember(ctx, input, false);
    if (ctx.caller !== "desktop" || !input.sourceRefs.includes(sourceSelection.ref)) throw known();
    const target = refParts(sourceSelection.ref);
    if (target.kind !== "source") throw errors.invalidInput("请选择原文的准确修订");
    const view = this.catalog.writer.snapshot();
    const original = this.raw(ctx, view, target);
    const rel = original.item.path;
    if (original.item.ref !== sourceSelection.ref || !rel || !this.sourcePathAllowed(ctx, view, rel, this.byPath(view))) throw known();
    // Offsets belong to the original document. A redacted projection may shift them.
    if (!("redacted" in original) || original.redacted) throw errors.invalidInput("当前来源含已隔离内容，无法记录正文选区");
    const passage = rememberPassage(original.content, sourceSelection);
    if (!this.noteId(rel)) {
      await this.ensureNoteId(rel);
      const current = this.catalog.writer.snapshot();
      const sources = this.byPath(current);
      const updated = this.rawFile(current, rel, sources.get(rel));
      if (!updated || updated.item.revision !== original.item.revision || updated.redacted || !this.sourcePathAllowed(ctx, current, rel, sources)) throw unavailable();
      input.sourceRefs = input.sourceRefs.map((ref) => (ref === passage.ref ? updated.item.ref : ref));
      passage.ref = updated.item.ref;
    }
    return this.memory.remember(ctx, input, false, passage);
  }

  invalidateForgotten(entities: ReadonlySet<string>) {
    this.recent.clear();
    this.hybrid.purgeEntities(entities);
  }

  private owner(ctx: CapabilityContext) {
    return ctx.subject ?? ctx.caller;
  }
  private version(view: KnowledgeSnapshot, ctx: CapabilityContext) {
    return `${this.authorityVersion(view, ctx)}:${this.hybrid.status().generation}:${this.hybrid.space()?.id ?? ""}`;
  }
  private authorityVersion(view: KnowledgeSnapshot, ctx: CapabilityContext) {
    return `${view.commitSeq}:${this.api.vault.index.treeRevision}:${Number(this.catalog.reconcileFailed)}:${ctx.currentKnowledge?.().stamp ?? ""}`;
  }
  private epochs(view: KnowledgeSnapshot) {
    return { policyEpoch: view.publication?.policyEpoch ?? 0, deletionEpoch: view.publication?.deletionEpoch ?? 0 };
  }
  private permitted(ctx: CapabilityContext, scope: KnowledgeScope, purpose: Purpose = "recall") {
    return ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(scope, purpose) === true;
  }

  private budget(ctx: CapabilityContext, request?: Budget) {
    const holder = hashKnowledgeBytes(this.owner(ctx));
    const rel = `${KNOWLEDGE_BUDGET_STATE_DIR}/${holder}.json`;
    const key = this.api.vault.files.abs(rel);
    const moment = this.now().getTime();
    let prior = this.volatile.get(holder);
    if (!this.api.vault.files.readOnly) {
      assertUnlinkedPath(this.api.vault.files, rel);
      try {
        prior = usage.parse(JSON.parse(readFileSync(key, "utf8")));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    const state = prior && moment - prior.start < KNOWLEDGE_LIMITS.sessionWindowMs ? prior : { start: moment, used: EMPTY };
    const limit = { chars: KNOWLEDGE_LIMITS.responseChars, bytes: request?.maxBytes ?? SESSION.bytes, tokens: request?.maxTokens ?? SESSION.tokens };
    let used = EMPTY;
    let dropped = false;
    const available = (text: string) => {
      const next = add(used, weight(text));
      return fits(next, limit) && fits(add(state.used, next), SESSION);
    };
    const accept = (text: string) => {
      if (!available(text)) {
        dropped = true;
        return false;
      }
      used = add(used, weight(text));
      return true;
    };
    const finish = () => {
      const next = { ...state, used: add(state.used, used) };
      if (used.chars) {
        if (this.api.vault.files.readOnly) this.volatile.set(holder, next);
        else {
          mkdirSync(path.dirname(key), { recursive: true, mode: 0o700 });
          const temp = key + "." + randomUUID() + ".next";
          writeFileSync(temp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
          renameSync(temp, key);
        }
      }
      return { returnedChars: used.chars, sessionChars: next.used.chars, sessionLimit: SESSION.chars, budgetExceeded: dropped };
    };
    return {
      accept,
      available,
      finish,
      truncated: () => {
        dropped = true;
      },
    };
  }

  private cursor(ctx: CapabilityContext, view: KnowledgeSnapshot, key: unknown, offset: number): string {
    const sig = createHmac("sha256", this.cursorKey)
      .update(JSON.stringify([this.owner(ctx), this.version(view, ctx), key, offset]))
      .digest("hex");
    return `${offset}.${sig}`;
  }

  private offset(ctx: CapabilityContext, view: KnowledgeSnapshot, key: unknown, cursor: string | undefined): number {
    if (!cursor) return 0;
    const match = /^(\d{1,8})\.([a-f0-9]{64})$/.exec(cursor);
    if (!match) throw errors.invalidInput("无效的分页游标");
    const offset = Number(match[1]);
    const expected = this.cursor(ctx, view, key, offset);
    if (cursor.length !== expected.length || !timingSafeEqual(Buffer.from(cursor), Buffer.from(expected))) {
      throw errors.invalidInput("分页游标已失效，请重新查询");
    }
    return offset;
  }

  private metadata(view: KnowledgeSnapshot) {
    const indexing = this.api.vault.index.indexing;
    const uncertain = this.catalog.reconcileFailed;
    return {
      index: { commitSeq: view.commitSeq, indexedSeq: indexing || uncertain ? 0 : view.commitSeq, indexing, partial: indexing || uncertain, vector: "off" as const, relaxed: false },
      indexLag: indexing || uncertain ? view.commitSeq : 0,
      coverage: indexing || uncertain ? { state: "partial" as const, reason: "index_lag" as const, gaps: [] } : { state: "complete" as const },
      freshness: {
        state: uncertain ? ("unknown" as const) : indexing ? ("pending" as const) : ("current" as const),
        checkedAt: this.now().toISOString(),
        manifestRevision: `r${view.commitSeq}`,
        processedThrough: uncertain ? null : view.commitSeq,
        ...(uncertain && { reason: "source_unreachable" as const }),
      },
      ...this.epochs(view),
    };
  }

  private rememberUse(prefix: "query" | "snap", ctx: CapabilityContext, view: KnowledgeSnapshot, refs: KnowledgeRef[]) {
    const now = this.now().getTime();
    for (const [id, value] of this.recent) if (value.expires <= now) this.recent.delete(id);
    if (this.recent.size >= 1024) this.recent.delete(this.recent.keys().next().value!);
    const id = `${prefix}-${randomUUID().replaceAll("-", "")}`;
    const expires = now + KNOWLEDGE_LIMITS.sessionWindowMs;
    this.recent.set(id, { owner: this.owner(ctx), version: this.version(view, ctx), expires, refs });
    return { id, expiresAt: new Date(expires).toISOString() };
  }

  private fileId(rel: string) {
    return this.noteId(rel) ?? `note-${hashKnowledgeBytes(rel)}`;
  }
  private rawFilter(ctx: CapabilityContext, view: KnowledgeSnapshot, sources: Map<string, KnowledgeSource>, scope?: KnowledgeScope, purpose: Purpose = "recall") {
    const roots = Object.values(this.catalog.managedRoots(view));
    const directories = vaultPurposeRules(view);
    const gate = ctx.currentKnowledge?.();
    return (rel: string) => {
      if (!/\.(?:md|txt)$/i.test(rel) || rel.split("/").some((part) => part.startsWith(".")) || roots.some((root) => rel === root || rel.startsWith(root + "/"))) return false;
      if (gate?.allowPath(rel, purpose) === false) return false;
      const source = sources.get(rel);
      const governed = directories.some(({ path }) => withinVaultPurposePath(rel, path));
      if (governed && (!source || source.admittedHash !== source.contentHash || source.permissions[purpose] !== true)) return false;
      if (source)
        return (
          scopeMatches(source.scope, scope) &&
          (ctx.caller === "desktop" || gate?.allowScope(source.scope, purpose) === true) &&
          (ctx.caller === "desktop" || (source.admittedHash === source.contentHash && source.permissions[purpose] === true))
        );
      return !scope || scopeMatches({}, scope);
    };
  }

  private byPath(view: KnowledgeSnapshot) {
    return new Map(this.catalog.sources(view).flatMap((source) => (source.locator.kind === "vault" ? [[source.locator.path, source] as const] : [])));
  }

  private rawFile(view: KnowledgeSnapshot, rel: string, source: KnowledgeSource | undefined, title?: string) {
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > 10 * 1024 * 1024 || stat.nlink !== 1) return;
    const file = this.api.vault.files.read(rel);
    if (!file || file.bytes.length > 10 * 1024 * 1024) return;
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(file.bytes);
    } catch {
      return;
    }
    const hash = hashKnowledgeBytes(file.bytes);
    if (source && source.contentHash !== hash) return;
    const id = source?.sourceId ?? this.fileId(rel);
    const projection = redactSource(view, id, text, rel);
    if (!projection.trim()) return;
    const revision = source?.sourceRevision ?? `r-${hash}`;
    const fragmentId = vaultSourceFragment(view, id, revision, rel, projection !== text);
    const ref = encodeKnowledgeRef({ kind: "source", id, revision, fragmentId });
    const root = vaultEvidenceRoot(hash);
    const item: KnowledgeReadItem = {
      id,
      revision,
      corpus: "raw",
      contentKind: "source",
      title: title ?? (Buffer.byteLength(rel) < 1024 ? rel : path.basename(rel)),
      path: rel,
      ref,
      sourceRefs: [ref],
      claimIds: [],
      rootEvidenceIds: [root],
      evidence: [{ relation: "supports", ref }],
      evidenceStatus: "verified",
      trust: { origin: "observed", status: "active", epistemic: "observed", confirmed: false, independentRoots: 1 },
      time: { recordedAt: source?.observedAt ?? "1970-01-01T00:00:00Z", validFrom: null, validTo: null },
      applicability: { scope: source?.scope ?? {} },
      ...this.itemMeta(view),
    };
    return { item, content: projection, redacted: projection !== text };
  }

  private sourcePathAllowed(ctx: CapabilityContext, view: KnowledgeSnapshot, rel: string, paths: Map<string, KnowledgeSource>) {
    const source = paths.get(rel);
    const allowed = this.rawFilter(ctx, view, paths, undefined, "recall")(rel) && this.rawFilter(ctx, view, paths, undefined, "evidence")(rel) && (!source || (source.permissions.recall === true && source.permissions.evidence === true));
    if (!allowed) return false;
    try {
      assertUnlinkedPath(this.api.vault.files, rel);
      return true;
    } catch (failure) {
      if (failure instanceof HuhuError) return false;
      throw failure;
    }
  }

  private raw(ctx: CapabilityContext, view: KnowledgeSnapshot, ref: ReturnType<typeof refParts>) {
    if (ref.revision && tombstones(view).some((item) => deniesRef(item, encodeKnowledgeRef({ ...ref, revision: ref.revision! })))) throw known();
    if (ref.kind === "evidence" && ref.fragmentId) {
      const source = this.catalog.source(ref.id, view);
      if (source && (source.locator.kind !== "vault" || configAt(view, source.sourceId))) {
        if (
          !source.permissions.evidence ||
          source.admittedHash !== source.contentHash ||
          !this.permitted(ctx, source.scope, "evidence") ||
          (source.locator.kind === "vault" && ctx.currentKnowledge?.().allowPath(source.locator.path, "evidence") === false)
        )
          throw known();
        const fragment = retainedFragment(view, source, ref.fragmentId);
        if (!fragment && source.locator.kind === "vault") return this.rawVault(ctx, view, ref);
        if (!fragment || (ref.revision && source.sourceRevision !== ref.revision)) throw unavailable();
        if (tombstones(view).some((item) => deniesFragment(item, source.sourceId, fragment.fragmentId, fragment.quoteHash))) throw known();
        const evidenceRef = fragmentRef(fragment);
        const item: KnowledgeReadItem = {
          id: source.sourceId,
          revision: source.sourceRevision,
          corpus: "raw",
          contentKind: "evidence",
          title: "来源原句",
          ref: evidenceRef,
          sourceRefs: [evidenceRef],
          claimIds: [],
          rootEvidenceIds: fragment.rootEvidenceIds,
          evidence: [{ ref: evidenceRef, relation: "supports" }],
          evidenceStatus: "verified",
          trust: { origin: "third-party", status: "active", epistemic: "observed", confirmed: false, independentRoots: fragment.rootEvidenceIds.length },
          time: { recordedAt: fragment.at, validFrom: null, validTo: null },
          applicability: { scope: source.scope },
          ...this.itemMeta(view),
        };
        return { item, content: fragment.text };
      }
    }
    return this.rawVault(ctx, view, ref);
  }

  private rawVault(ctx: CapabilityContext, view: KnowledgeSnapshot, ref: ReturnType<typeof refParts>) {
    const sources = this.byPath(view);
    const allow = this.rawFilter(ctx, view, sources, undefined, ref.kind === "evidence" ? "evidence" : "recall");
    const rel = [...sources].find(([, source]) => source.sourceId === ref.id)?.[0] ?? this.api.vault.index.entries().find((entry) => entry.type === "file" && this.fileId(entry.path) === ref.id)?.path;
    if (!rel || !allow(rel)) throw known();
    const value = this.rawFile(view, rel, sources.get(rel));
    if (!value) throw unavailable();
    if ((ref.revision && value.item.revision !== ref.revision) || (ref.fragmentId && decodeKnowledgeRef(value.item.ref).fragmentId !== ref.fragmentId)) throw unavailable();
    return value;
  }

  private itemMeta(view: KnowledgeSnapshot) {
    const { freshness, coverage } = this.metadata(view);
    return { freshness, coverage };
  }

  private memoryItem(ctx: CapabilityContext, view: KnowledgeSnapshot, row: MemoryRecord): KnowledgeReadItem {
    const sources = row.sourceRefs.flatMap((ref) => {
      try {
        const target = refParts(ref);
        const evidence = target.kind === "evidence" ? this.wiki.evidenceItem(ctx, view, target) : undefined;
        return [evidence ?? this.raw(ctx, view, target).item];
      } catch (error) {
        if (error instanceof HuhuError) return [];
        throw error;
      }
    });
    const roots = [...new Set(sources.flatMap((source) => source.rootEvidenceIds))];
    const proposed = row.replaces && decodeKnowledgeRef(row.replaces);
    const prior = proposed ? this.memory.get(view, proposed.id) : undefined;
    const replacement = prior && proposed && prior.revision === proposed.revision && prior.status === "active" && this.visibleMemory(ctx, prior) ? { ref: memoryRef(prior), relation: "contradicts" as const } : undefined;
    return {
      id: row.id,
      revision: row.revision,
      corpus: "memory",
      contentKind: "memory",
      memoryType: row.type,
      path: row.path,
      title: row.statement.split("\n")[0]!.slice(0, 120),
      ref: memoryRef(row),
      sourceRefs: sources.map((source) => source.ref),
      claimIds: [],
      rootEvidenceIds: roots,
      evidence: [...sources.map((source) => ({ ref: source.ref, relation: "supports" as const })), ...(replacement ? [replacement] : [])],
      evidenceStatus: !row.sourceRefs.length ? "none" : sources.length === row.sourceRefs.length ? "verified" : "partial",
      trust: {
        origin: row.origin,
        status: row.status,
        epistemic: row.disputed || replacement ? "disputed" : row.confirmed ? "explicit" : row.status === "candidate" ? "inferred" : "observed",
        confirmed: row.confirmed,
        independentRoots: roots.length,
      },
      time: { recordedAt: row.recordedAt, validFrom: row.validFrom, validTo: row.validTo, ...(row.supersededAt !== undefined && { supersededAt: row.supersededAt }) },
      applicability: { scope: row.scope, ...(row.condition && { condition: row.condition }) },
      ...this.itemMeta(view),
    };
  }

  private visibleMemory(ctx: CapabilityContext, row: MemoryRecord, purpose: Purpose = "recall") {
    return (row.status === "active" || row.status === "superseded" || (row.status === "candidate" && ctx.caller === "desktop")) && this.permitted(ctx, row.scope, purpose) && ctx.currentKnowledge?.().allowPath(row.path, purpose) !== false;
  }

  private modelSources(view: KnowledgeSnapshot) {
    const rules = new Map(knowledgeAccessState(this.api.vault.files, this.catalog.writer, true).paths.map((rule) => [rule.path, rule]));
    return new Map(
      this.catalog.sources(view).flatMap((source) => {
        if (source.locator.kind !== "vault" || source.admittedHash !== source.contentHash || source.permissions.model !== true) return [];
        const rule = rules.get(source.locator.path);
        if (rule?.id !== source.sourceId || rule.state !== "admitted" || !rule.purposes.includes("model")) return [];
        return [[source.sourceId, source] as const];
      }),
    );
  }

  private async searchDocuments(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: Pick<KnowledgeCapabilityInput<"knowledge.search">, "scope" | "validAt" | "knownAt" | "collectionId" | "view" | "sourcePath">,
    deadline: number,
    signal = ctx.signal,
    onlyModel = false,
  ) {
    const { scope, validAt, knownAt, collectionId, view: requested } = input;
    const documents: SearchDocument[] = [];
    if ((collectionId && collectionId !== "vault") || requested === "wiki") return { documents, partial: false };
    const paths = this.byPath(view);
    const sourcePath = input.sourcePath;
    const source = sourcePath === undefined ? undefined : paths.get(sourcePath);
    const original = sourcePath !== undefined && this.sourcePathAllowed(ctx, view, sourcePath, paths) ? this.rawFile(view, sourcePath, source) : undefined;
    if (sourcePath !== undefined && !original) return { documents, partial: false };
    const fallbackSourceId = sourcePath ? "note-" + hashKnowledgeBytes(sourcePath) : undefined;
    const sourceTombstones = original ? tombstones(view) : [];
    const space = this.hybrid.space();
    if (onlyModel && !space) return { documents, partial: false };
    const modelSources = space ? this.modelSources(view) : new Map<string, KnowledgeSource>();
    const allow = this.rawFilter(ctx, view, paths, scope);
    const gate = ctx.currentKnowledge?.();
    const queryModel = (scope: KnowledgeScope) => this.permitted(ctx, scope, "model");
    const at = validAt ?? knownAt ?? this.now().toISOString();
    let bytes = 0;
    let checked = 0;
    const yieldBatch = async () => {
      await yieldNow(undefined, { signal });
      ctx.assertCapabilityCurrent?.();
    };
    const add = (doc: SearchDocument) => {
      bytes += Buffer.byteLength(doc.body);
      documents.push(doc);
    };
    const complete = () => performance.now() < deadline && bytes < 32 * 1024 * 1024;
    if (requested !== "raw") {
      for (const current of this.memory.iterate(view)) {
        if (++checked % 24 === 0) await yieldBatch();
        if (!complete()) return { documents, partial: true };
        const row = this.memory.select(view, current, at, knownAt);
        if (!row || !this.memory.historicalAllowed(ctx, view, current, row) || !this.visibleMemory(ctx, row) || !scopeMatches(row.scope, scope) || (row.status === "candidate" && requested !== "memory") || !safeKnowledgeText(row.statement))
          continue;
        const canEmbed =
          row.status === "active" &&
          row.sourceRefs.length > 0 &&
          row.sourceRefs.every((ref) => {
            const target = decodeKnowledgeRef(ref);
            const approved = modelSources.get(target.id);
            return !!approved && target.revision === approved.sourceRevision;
          });
        const canQueryModel =
          canEmbed &&
          queryModel(row.scope) &&
          row.sourceRefs.every((ref) => {
            const source = modelSources.get(decodeKnowledgeRef(ref).id);
            return source?.locator.kind === "vault" && gate?.allowPath(source.locator.path, "model") !== false;
          });
        if (onlyModel && (!canEmbed || !canQueryModel)) continue;
        let sourcePassages: KnowledgeCapabilityOutput<"knowledge.search">["hits"][number]["sourcePassages"];
        if (original && sourcePath) {
          const id = original.item.id;
          const related = new Set(
            row.sourceRefs.filter((ref) => {
              if (sourceTombstones.some((tombstone) => deniesRef(tombstone, ref))) return false;
              const target = refParts(ref);
              if (target.id === id || (target.kind === "source" && target.id === fallbackSourceId && target.revision === original.item.revision)) return true;
              if (target.kind !== "evidence" || !target.id.startsWith("evd-")) return false;
              try {
                return this.wiki.assertEvidence(ctx, view, target).sourcePath === sourcePath;
              } catch (failure) {
                if (failure instanceof HuhuError) return false;
                throw failure;
              }
            }),
          );
          if (!related.size) continue;
          sourcePassages = (row.passages ?? []).filter(({ ref }) => related.has(ref)).map((anchor) => (original.redacted ? { state: "unavailable" as const } : locatePassage(original.content, anchor, anchor.ref === original.item.ref)));
        }
        const item = this.memoryItem(ctx, view, row);
        if ((canEmbed || ctx.caller !== "desktop") && item.evidenceStatus === "partial") continue;
        add({ item: sourcePassages ? { ...item, sourcePassages } : item, body: row.statement, tags: Object.values(row.scope).join(" "), canEmbed, canQueryModel });
      }
    }
    if (requested !== "memory") {
      const files = onlyModel
        ? [...modelSources.values()].flatMap((source) => (source.locator.kind === "vault" ? [source.locator.path] : []))
        : new Set([...this.api.vault.index.entries().flatMap((entry) => (entry.type === "file" ? [entry.path] : [])), ...paths.keys()]);
      for (const rel of files) {
        if (++checked % 24 === 0) await yieldBatch();
        if (!complete()) return { documents, partial: true };
        if (!allow(rel)) continue;
        const source = paths.get(rel);
        if (knownAt && (!source || Date.parse(source.observedAt) > Date.parse(knownAt))) continue;
        const raw = this.rawFile(view, rel, source);
        if (!raw) continue;
        const { doc, data } = parseFrontmatter(raw.content);
        const heading = typeof data["title"] === "string" ? data["title"] : /^#\s+(.+)$/m.exec(doc.body)?.[1];
        if (heading) raw.item.title = heading;
        // Decline the whole unsafe revision before forming the ranking or sending any chunk.
        if (!safeKnowledgeText(raw.content) || !safeKnowledgeText(raw.item.title)) continue;
        const canEmbed = !!source && modelSources.has(source.sourceId);
        const canQueryModel = canEmbed && queryModel(raw.item.applicability.scope) && gate?.allowPath(rel, "model") !== false;
        if (onlyModel && (!canEmbed || !canQueryModel)) continue;
        add({ item: raw.item, body: doc.body, tags: knowledgeSourceTags(raw.content).join(" "), canEmbed, canQueryModel });
      }
    }
    return { documents, partial: false };
  }

  private async buildSnapshot(ctx: CapabilityContext, scope: KnowledgeScope | undefined, signal: AbortSignal, entityIds?: ReadonlySet<string>) {
    const view = this.catalog.writer.snapshot();
    const stamp = this.authorityVersion(view, ctx);
    const { documents, partial } = await this.searchDocuments(ctx, view, { view: "auto", scope }, Infinity, signal, true);
    const approved = this.modelSources(view);
    return {
      stamp,
      seq: view.commitSeq,
      partial,
      documents: documents
        .filter(({ item }) => !entityIds || entityIds.has(item.id))
        .map(({ item, body }) => ({
          key: item.ref,
          entity: item.id,
          scope: item.applicability.scope,
          body,
          current: () => {
            if (!item.path || ctx.currentKnowledge?.().allowPath(item.path) === false) return false;
            if (item.corpus === "raw") {
              const source = approved.get(item.id);
              return !!source && ctx.currentKnowledge?.().allowPath(item.path, "model") !== false && this.rawFile(view, item.path, source)?.item.ref === item.ref;
            }
            const memory = this.memory.get(view, item.id);
            return (
              !!memory &&
              memoryRef(memory) === item.ref &&
              memory.sourceRefs.every((ref) => {
                const source = approved.get(decodeKnowledgeRef(ref).id);
                return source?.locator.kind === "vault" && ctx.currentKnowledge?.().allowPath(source.locator.path, "model") !== false && this.rawFile(view, source.locator.path, source)?.item.ref === ref;
              })
            );
          },
        })),
    };
  }

  async indexStatus(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.index.status">) {
    const view = this.catalog.writer.snapshot();
    if (!this.permitted(ctx, input.scope ?? {}) && input.scope) throw known();
    const { documents, partial } = await this.searchDocuments(ctx, view, { view: "auto", scope: input.scope }, performance.now() + 1500, ctx.signal, true);
    return { ...this.searchMetadata(view, documents, ctx.caller === "desktop", partial).index };
  }

  rebuildIndex(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.index.rebuild">) {
    if ("cancelOperationId" in input) return this.hybrid.cancel(input.cancelOperationId);
    return this.replaceIndex(ctx, input);
  }

  private replaceIndex(ctx: CapabilityContext, input: { scope?: KnowledgeScope | undefined; budget?: Budget; targetSpace?: string | undefined; entityIds?: ReadonlySet<string> }) {
    return this.hybrid.rebuild(
      input,
      (signal) => this.buildSnapshot(ctx, input.scope, signal, input.entityIds),
      (stamp) => {
        ctx.assertCapabilityCurrent?.();
        return this.authorityVersion(this.catalog.writer.snapshot(), ctx) === stamp;
      },
      ctx.signal,
    );
  }

  async rebuildScheduledIndex(input: KnowledgeCapabilityInput<"knowledge.jobs.run">, occurrence: KnowledgeRunContext) {
    const actor = { caller: "desktop", subject: "desktop" };
    const gate = new KnowledgeAccessGate(
      this.api.vault.files.root,
      () => knowledgeAccessState(this.api.vault.files, this.catalog.writer, true),
      () => [],
    );
    const ctx: CapabilityContext = {
      ...actor,
      requestId: occurrence.occurrenceId,
      signal: occurrence.signal,
      assertCapabilityCurrent: () => {
        occurrence.signal.throwIfAborted();
        if (!occurrence.isCurrent()) throw errors.permissionDenied("索引发生已失效");
      },
      currentKnowledge: () => gate.guard(actor),
    };
    return (await this.replaceIndex(ctx, { scope: input.scope, budget: input.budget, ...(input.sourceIds && { entityIds: new Set(input.sourceIds) }) })).state;
  }

  private searchMetadata(view: KnowledgeSnapshot, documents: SearchDocument[], owner: boolean, scanPartial: boolean) {
    const meta = this.metadata(view);
    const state = this.hybrid.status(vectorKeys(documents), owner);
    const { indexedSeq: vectorSeq, ...index } = state;
    const needsVectors = !!state.space && !!state.backlog;
    const indexedSeq = needsVectors ? Math.min(view.commitSeq, vectorSeq) : meta.index.indexedSeq;
    return {
      ...meta,
      index: { ...meta.index, ...index, indexedSeq, indexing: meta.index.indexing || state.indexing, partial: meta.index.partial || scanPartial || needsVectors },
      indexLag: Math.max(0, view.commitSeq - indexedSeq),
      ...(scanPartial && {
        freshness: { ...meta.freshness, state: "unknown" as const, reason: "check_budget" as const, processedThrough: null },
        coverage: { state: "partial" as const, reason: "check_budget" as const, gaps: [] },
      }),
    };
  }

  describe(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.describe">): KnowledgeCapabilityOutput<"knowledge.describe"> {
    const view = this.catalog.writer.snapshot();
    const { index, coverage, policyEpoch, deletionEpoch } = this.searchMetadata(view, [], ctx.caller === "desktop", false);
    const scope = input.scope ?? {};
    const budget = this.budget(ctx, input.budget);
    const title = "Vault";
    const active = !input.scope || this.permitted(ctx, scope);
    const collections: KnowledgeCapabilityOutput<"knowledge.describe">["collections"] =
      active && budget.accept(title)
        ? [
            {
              collectionId: "vault",
              membershipRulesRevision: 0,
              corpusEpoch: view.commitSeq,
              scope,
              title,
              views: ["raw", "memory", "auto"],
              coverage,
            },
          ]
        : [];
    for (const collection of this.wiki.collections(ctx, view, input.scope)) {
      if (budget.accept(JSON.stringify(collection))) collections.push({ ...collection, views: [...collection.views] });
    }
    budget.finish();
    return {
      contractVersion: 1,
      collections,
      textFormats: [...KNOWLEDGE_INITIAL_TEXT_FORMATS],
      index,
      model: this.modelConfigured() ? "configured" : "unconfigured",
      readOrder: ["describe", "context", "search", "read", "evidence"],
      policyEpoch,
      deletionEpoch,
    };
  }

  async search(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.search">): Promise<KnowledgeCapabilityOutput<"knowledge.search">> {
    let view = this.catalog.writer.snapshot();
    const { view: requested, query, limit } = input;
    const { cursor, budget: _requestedBudget, ...cursorKey } = input;
    const offset = this.offset(ctx, view, cursorKey, cursor);
    const deadline = performance.now() + Math.min(3000, input.budget?.maxMs ?? 3000);
    const allMemories = requested === "memory" && query === "*";
    const exactSource = /\.(?:md|txt)$/i.test(query);
    const routeWiki = requested === "wiki" || (requested === "auto" && !exactSource && !input.validAt && !input.knownAt && input.collectionId !== "vault");
    const select = async () => {
      if (routeWiki) {
        const wiki = this.wiki.search(ctx, view, input, deadline);
        const preRanked = rankKnowledge(wiki.documents, query, query === "*", [], deadline);
        if (requested === "wiki" || preRanked.hits.length) {
          return { ...wiki, wiki, preRanked };
        }
        const fallback = wiki.scope && input.collectionId && input.collectionId !== "vault" ? { ...input, scope: wiki.scope, collectionId: undefined } : input;
        return { ...(await this.searchDocuments(ctx, view, fallback, deadline)), wiki };
      }
      return this.searchDocuments(ctx, view, input, deadline);
    };
    let authority = this.authorityVersion(view, ctx);
    let selection = await select();
    if (this.authorityVersion(this.catalog.writer.snapshot(), ctx) !== authority) {
      if (cursor) throw errors.invalidInput("分页游标已失效，请重新查询");
      view = this.catalog.writer.snapshot();
      authority = this.authorityVersion(view, ctx);
      selection = await select();
      if (this.authorityVersion(this.catalog.writer.snapshot(), ctx) !== authority) throw known();
    }
    const keys = vectorKeys(selection.documents);
    const modelBudget = Math.floor(deadline - performance.now());
    const mayEmbed = !allMemories && keys.size && safeKnowledgeText(query) && modelBudget > 0 && Buffer.byteLength(query) + 1 <= Math.min(input.budget?.maxBytes ?? Infinity, input.budget?.maxTokens ?? Infinity);
    const vector = mayEmbed ? await this.hybrid.search(query, keys, ctx.signal, () => this.authorityVersion(this.catalog.writer.snapshot(), ctx) === authority, modelBudget) : undefined;
    ctx.assertCapabilityCurrent?.();
    const changed = vector?.reason === "snapshot-changed" || this.authorityVersion(this.catalog.writer.snapshot(), ctx) !== authority;
    if (changed) {
      if (cursor) throw errors.invalidInput("分页游标已失效，请重新查询");
      view = this.catalog.writer.snapshot();
      authority = this.authorityVersion(view, ctx);
      selection = await select();
      if (this.authorityVersion(this.catalog.writer.snapshot(), ctx) !== authority) throw known();
    } else if (vector?.hits.length) {
      // The watcher can lag disk writes. Confirm each vector revision against the live original.
      const current = await select();
      const keysNow = vectorKeys(current.documents);
      if (keysNow.size !== keys.size || [...keys].some((key) => !keysNow.has(key))) {
        if (cursor) throw errors.invalidInput("分页游标已失效，请重新查询");
        vector.hits.length = 0;
      }
      if (this.authorityVersion(this.catalog.writer.snapshot(), ctx) !== authority) throw known();
      selection = current;
    }
    const selectedWiki = "preRanked" in selection && !!selection.preRanked;
    const ranked = ("preRanked" in selection && selection.preRanked) || rankKnowledge(selection.documents, query, allMemories, changed ? [] : (vector?.hits ?? []), deadline);
    const wikiMeta = "wiki" in selection ? selection.wiki : undefined;
    const wikiStale = wikiMeta && wikiMeta.freshness.state !== "current" && wikiMeta.freshness.state !== "missing";
    const meta = this.searchMetadata(view, selection.documents, ctx.caller === "desktop", selection.partial || ranked.partial);
    meta.index.relaxed = ranked.relaxed;
    const modelDenied = !keys.size && selection.documents.some((doc) => doc.canEmbed && !doc.canQueryModel);
    const reason: KnowledgeCapabilityOutput<"knowledge.search">["index"]["reason"] = changed
      ? "snapshot-changed"
      : (vector?.reason ?? (keys.size && !mayEmbed && !allMemories ? "budget-exhausted" : modelDenied ? "model-not-authorized" : undefined));
    const index = { ...meta.index, ...(reason && { reason }), ...(vector && "backend" in vector && !changed && { vector: vector.backend }) };
    const budget = this.budget(ctx, input.budget);
    const found = ranked.hits;
    const groups = new Set<string>();
    const hits: KnowledgeCapabilityOutput<"knowledge.search">["hits"] = [];
    const used = [...new Set(found.map(({ item }) => item.corpus))];
    let nextOffset = offset;
    let considered = 0;
    let more = false;
    for (const { item: original, snippet, lanes } of found) {
      const item = this.catalog.reconcileFailed || selection.partial || ranked.partial ? { ...original, freshness: meta.freshness, coverage: meta.coverage } : original;
      const key = item.rootEvidenceIds.length ? [...item.rootEvidenceIds].sort().join(",") : item.ref;
      if (requested === "auto" && groups.has(key)) continue;
      groups.add(key);
      if (considered++ < offset) continue;
      if (hits.length >= limit || !budget.accept(JSON.stringify([item, snippet]))) {
        more = hits.length > 0;
        break;
      }
      nextOffset++;
      hits.push({ ...item, snippet, relevance: { rank: nextOffset, lanes } });
    }
    const { id: queryId } = this.rememberUse(
      "query",
      ctx,
      view,
      hits.flatMap((hit) => [hit.ref, ...hit.sourceRefs]),
    );
    return {
      ...meta,
      index,
      queryId,
      hits,
      budget: budget.finish(),
      dropped: found.length - hits.length,
      evidenceStatus: hits.some((hit) => hit.evidenceStatus === "partial") ? "partial" : hits.length ? "verified" : "none",
      route: {
        requested,
        used,
        reason: requested !== "auto" ? "explicit_view" : selectedWiki ? "wiki_match" : wikiStale ? "wiki_stale" : exactSource && used.includes("raw") ? "exact_source" : "no_wiki",
        ...(wikiMeta?.freshness.processedThrough != null && { wikiProcessedThrough: wikiMeta.freshness.processedThrough }),
      },
      ...(more && { nextCursor: this.cursor(ctx, view, cursorKey, nextOffset) }),
      ...(selectedWiki && wikiMeta && !ranked.partial && !selection.partial && { freshness: wikiMeta.freshness, coverage: wikiMeta.coverage }),
      ...(requested === "auto" && !selectedWiki && wikiStale && !ranked.partial && !selection.partial && { coverage: { state: "partial" as const, reason: "pending_sources" as const, gaps: [] } }),
    };
  }

  async read(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.read">): Promise<KnowledgeCapabilityOutput<"knowledge.read">> {
    const view = this.catalog.writer.snapshot();
    const ref = refParts(input.ref);
    const value =
      ref.kind === "memory"
        ? (() => {
            const current = this.memory.get(view, ref.id);
            if (!current || !this.visibleMemory(ctx, current)) throw known();
            const row = ref.revision ? this.memory.versions(view, ref.id).find(({ revision }) => ref.revision === revision) : current;
            if (!row) throw unavailable();
            if (!this.memory.historicalAllowed(ctx, view, current, row)) throw known();
            const item = this.memoryItem(ctx, view, row);
            if (ctx.caller !== "desktop" && item.evidenceStatus === "partial") throw known();
            return { item, content: row.statement };
          })()
        : ref.kind === "wiki"
          ? this.wiki.read(ctx, view, ref, input.freshness)
          : ref.kind === "evidence"
            ? ((await this.wiki.evidence(ctx, view, ref)) ?? this.raw(ctx, view, ref))
            : this.raw(ctx, view, ref);
    ctx.assertCapabilityCurrent?.();
    const budget = this.budget(ctx, input.budget);
    const { item } = value;
    const content = input.section ? readMarkdownSection(value.content, input.section) : value.content;
    const key = [item.ref, input.section ?? null];
    const offset = this.offset(ctx, view, key, input.cursor);
    const eligible = safeKnowledgeText(content);
    let end = offset;
    let upper = Math.min(content.length, offset + KNOWLEDGE_LIMITS.responseChars);
    while (eligible && end < upper) {
      const middle = Math.ceil((end + upper) / 2);
      if (budget.available(JSON.stringify([item, content.slice(offset, middle)]))) end = middle;
      else upper = middle - 1;
    }
    if (end > offset && /[\ud800-\udbff]/u.test(content[end - 1]!)) end--;
    const part = end > offset ? content.slice(offset, end) : undefined;
    if (!budget.accept(JSON.stringify([item, part]))) throw errors.invalidInput("本次可读预算不足");
    const truncated = !eligible || end < content.length;
    if (truncated) budget.truncated();
    return {
      ...item,
      ...(part !== undefined && { content: part }),
      truncated,
      ...(eligible && truncated && part && { nextCursor: this.cursor(ctx, view, key, end) }),
      budget: budget.finish(),
      indexLag: this.metadata(view).indexLag,
      ...this.epochs(view),
    };
  }

  context(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.context.get">): KnowledgeCapabilityOutput<"knowledge.context.get"> {
    const view = this.catalog.writer.snapshot();
    const budget = this.budget(ctx, input);
    const rows = this.memory.rows(view).filter((row) => row.core && row.confirmed && row.status === "active" && scopeMatches(row.scope, input.scope) && this.visibleMemory(ctx, row, input.purpose));
    const items: KnowledgeCapabilityOutput<"knowledge.context.get">["items"] = [];
    let estimatedTokens = 0;
    for (const row of rows) {
      if (!safeKnowledgeText(row.statement)) continue;
      const item = this.memoryItem(ctx, view, row);
      if (item.evidenceStatus === "partial") continue;
      const { contentKind, id, revision, ref, title, sourceRefs, claimIds, rootEvidenceIds } = item;
      const summary = row.statement;
      const entry = { contentKind, id, revision, ref, title, sourceRefs, claimIds, rootEvidenceIds, summary };
      const serialized = JSON.stringify(entry);
      if (!budget.accept(serialized)) continue;
      estimatedTokens += weight(serialized).tokens;
      items.push(entry);
    }
    const use = this.rememberUse(
      "snap",
      ctx,
      view,
      items.flatMap((item) => [item.ref, ...item.sourceRefs]),
    );
    const { indexLag, freshness, coverage } = this.metadata(view);
    return {
      snapshotId: use.id,
      expiresAt: use.expiresAt,
      vaultInstance: this.api.vault.vaultId,
      knowledgeRevision: `r${view.commitSeq}`,
      contentHash: hashKnowledgeBytes(JSON.stringify(items)),
      items,
      ...this.epochs(view),
      indexLag,
      freshness,
      coverage,
      evidenceStatus: items.length ? "verified" : "none",
      tokens: { estimatedTokens },
      omittedCount: rows.length - items.length,
      truncated: rows.length !== items.length,
      budget: budget.finish(),
    };
  }

  check(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.context.check">): KnowledgeCapabilityOutput<"knowledge.context.check"> {
    const view = this.catalog.writer.snapshot();
    const epochs = this.epochs(view);
    const snapshot = this.recent.get(input.snapshotId);
    const valid =
      snapshot?.owner === this.owner(ctx) &&
      snapshot.expires > this.now().getTime() &&
      snapshot.version === this.version(view, ctx) &&
      (input.policyEpoch === undefined || input.policyEpoch === epochs.policyEpoch) &&
      (input.deletionEpoch === undefined || input.deletionEpoch === epochs.deletionEpoch);
    return valid ? { ...epochs, valid: true } : { ...epochs, valid: false, reason: "SNAPSHOT_INVALIDATED", rebuildRequired: true, invalidatedRefs: [] };
  }

  async cite(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.cite">): Promise<KnowledgeCapabilityOutput<"knowledge.cite">> {
    const view = this.catalog.writer.snapshot();
    const proof = this.recent.get("queryId" in input ? input.queryId : input.snapshotId);
    if (proof?.owner !== this.owner(ctx) || proof.version !== this.version(view, ctx) || proof.expires <= this.now().getTime() || input.refs.some((ref) => !proof.refs.includes(ref))) throw known();
    const writes = memoryUseWrites(view, this.memory, ctx, input.refs, this.now().toISOString());
    if (!writes.length) return { operationId: ctx.parentOperationId ?? ctx.requestId, state: "committed", commitSeq: view.commitSeq };
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: this.epochs(view),
      intentKey: "cite:" + (ctx.parentOperationId ?? ctx.requestId),
      fingerprint: hashKnowledgeBytes(JSON.stringify(writes.map(({ path }) => path))),
      writes,
      ...(ctx.assertCapabilityCurrent && { fence: ctx.assertCapabilityCurrent }),
    });
    const next = this.catalog.writer.snapshot();
    if (next.commitSeq === receipt.commitSeq) proof.version = this.version(next, ctx);
    this.api.events.publish("entity.changed", { kind: "knowledge-use", id: receipt.opId, op: "updated" });
    return { operationId: ctx.parentOperationId ?? receipt.opId, state: "committed", commitSeq: receipt.commitSeq };
  }
}
