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
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { parseFrontmatter } from "@huhu/vault";
import { z } from "zod";
import { assertUnlinkedPath } from "../vault-path.js";
import type { KnowledgeCatalog } from "./catalog.js";
import { knownAt as isKnown, validAt as isValid } from "./bitemporal.js";
import { memoryNavigation, memoryTitle, navigationPriority, navigationProjection } from "./core-navigation.js";
import { memoryUse, memoryUseWrites } from "./memory-use.js";
import { KnowledgeMemory, memoryRef, safeKnowledgeText, scopeMatches, type MemoryRecord } from "./memory.js";
import { configAt, fragmentRef, retainedFragment } from "./ingestion-store.js";
import { eligibleVaultPurposePath, vaultPurposeRules, withinVaultPurposePath } from "./vault-purpose.js";
import { hashKnowledgeBytes, knowledgeSourceTags, vaultEvidenceRoot } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import { KnowledgeTables, type LexicalFields } from "./lexical.js";
import { rankKnowledge, type SearchDocument } from "./search.js";
import { type KnowledgeForget } from "./forget.js";
import { deniesFragment, deniesRef, redactSource, tombstones, vaultSourceFragment } from "./tombstones.js";
import { readMarkdownSection } from "./read-section.js";
import { locatePassage, rememberPassage } from "./source-passages.js";
import type { WikiReader } from "../wiki/read.js";
import type { WikiPublication } from "../wiki/store.js";

type Purpose = KnowledgeCapabilityInput<"knowledge.context.get">["purpose"];
type Budget = KnowledgeCapabilityInput<"knowledge.search">["budget"];
type Target = KnowledgeCapabilityInput<"knowledge.read">["ref"];
type ContextRequest = KnowledgeCapabilityInput<"knowledge.context.get">;
type Supplement = NonNullable<KnowledgeCapabilityInput<"knowledge.search">["supplement"]>;
type SnapshotEntry = {
  context?: { request: ContextRequest; stamp: string } | undefined;
  selection?: { snapshotId: string; sources: Set<KnowledgeRef> } | undefined;
  caller: string;
  owner: string;
  version: string;
  expires: number;
  refs: KnowledgeRef[];
};
type Charge = { chars: number; bytes: number; tokens: number };
const SESSION = {
  chars: KNOWLEDGE_LIMITS.sessionChars,
  bytes: KNOWLEDGE_LIMITS.sessionChars * 3,
  tokens: KNOWLEDGE_LIMITS.sessionChars,
};
const EMPTY = { chars: 0, bytes: 0, tokens: 0 };
const usage = z.strictObject({
  start: z.int().nonnegative(),
  used: z.strictObject({ chars: z.int().nonnegative(), bytes: z.int().nonnegative(), tokens: z.int().nonnegative() }),
});
const desktopOwner = (ctx: CapabilityContext) => ctx.caller === "desktop" && (ctx.subject ?? ctx.caller) === "desktop";
const known = () => errors.notFound("资料不存在或不可访问");
const unavailable = () =>
  new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });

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
  private readonly tables = new KnowledgeTables();
  private readonly recent = new Map<string, SnapshotEntry>();
  private readonly cursorKey = randomUUID();
  private readonly volatile = new Map<string, { start: number; used: Charge }>();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly noteId: (path: string) => string | undefined | null,
    private readonly now: () => Date,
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
          if (target.kind !== "source" && target.kind !== "evidence")
            throw errors.invalidInput("记忆来源必须指向原文或证据");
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
    if (original.item.ref !== sourceSelection.ref || !rel || !this.sourcePathAllowed(ctx, view, rel, this.byPath(view)))
      throw known();
    // Offsets belong to the original document. A redacted projection may shift them.
    if (!("redacted" in original) || original.redacted)
      throw errors.invalidInput("当前来源含已隔离内容，无法记录正文选区");
    const passage = rememberPassage(original.content, sourceSelection);
    if (!this.noteId(rel)) {
      await this.ensureNoteId(rel);
      const current = this.catalog.writer.snapshot();
      const sources = this.byPath(current);
      const updated = this.rawFile(current, rel, sources.get(rel));
      if (
        !updated ||
        updated.item.revision !== original.item.revision ||
        updated.redacted ||
        !this.sourcePathAllowed(ctx, current, rel, sources)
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
      const before = this.epochs(previous);
      const after = this.epochs(current);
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
        this.recent.clear();
      },
      { once: true },
    );
  }

  invalidateForgotten() {
    this.tables.clear();
    this.recent.clear();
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
        this.owner(ctx),
        purpose,
        ctx.currentKnowledge?.().policyStamp,
        this.epochs(view),
        request.view,
        request.collectionId,
        Object.entries(request.scope ?? {}).sort(([a], [b]) => a.localeCompare(b)),
      ]),
    );
  }

  private owner(ctx: CapabilityContext) {
    return ctx.subject ?? ctx.caller;
  }
  private version(view: KnowledgeSnapshot, ctx: CapabilityContext) {
    return `${view.commitSeq}:${this.api.vault.index.treeRevision}:${Number(this.catalog.reconcileFailed)}:${ctx.currentKnowledge?.().stamp ?? ""}`;
  }
  private epochs(view: KnowledgeSnapshot) {
    return { policyEpoch: view.publication?.policyEpoch ?? 0, deletionEpoch: view.publication?.deletionEpoch ?? 0 };
  }
  // One authorization projection per scan. The live guard is fetched again before issuing a result.
  private requestScope(ctx: CapabilityContext): CapabilityContext {
    const gate = ctx.currentKnowledge?.();
    return gate ? { ...ctx, currentKnowledge: () => gate } : ctx;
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
    const state =
      prior && moment - prior.start < KNOWLEDGE_LIMITS.sessionWindowMs ? prior : { start: moment, used: EMPTY };
    const limit = {
      chars: KNOWLEDGE_LIMITS.responseChars,
      bytes: request?.maxBytes ?? SESSION.bytes,
      tokens: request?.maxTokens ?? SESSION.tokens,
    };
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
      return {
        returnedChars: used.chars,
        sessionChars: next.used.chars,
        sessionLimit: SESSION.chars,
        budgetExceeded: dropped,
      };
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
      ...this.epochs(view),
    };
  }

  private rememberUse(
    prefix: "query" | "snap",
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    refs: KnowledgeRef[],
    context?: SnapshotEntry["context"],
    selection?: SnapshotEntry["selection"],
  ) {
    const now = this.now().getTime();
    for (const [id, value] of this.recent) if (value.expires <= now) this.recent.delete(id);
    if (this.recent.size >= 1024) this.recent.delete(this.recent.keys().next().value!);
    const id = `${prefix}-${randomUUID().replaceAll("-", "")}`;
    const expires = now + KNOWLEDGE_LIMITS.sessionWindowMs;
    this.recent.set(id, {
      caller: ctx.caller,
      owner: this.owner(ctx),
      version: this.version(view, ctx),
      expires,
      refs,
      context,
      selection,
    });
    return { id, expiresAt: new Date(expires).toISOString() };
  }

  private fileId(rel: string) {
    return this.noteId(rel) ?? `note-${hashKnowledgeBytes(rel)}`;
  }
  private rawFilter(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    sources: Map<string, KnowledgeSource>,
    scope?: KnowledgeScope,
    purpose: Purpose = "recall",
  ) {
    const roots = Object.values(this.catalog.managedRoots(view));
    const directories = vaultPurposeRules(view);
    const gate = ctx.currentKnowledge?.();
    return (rel: string) => {
      if (
        !/\.(?:md|txt)$/i.test(rel) ||
        !eligibleVaultPurposePath(rel) ||
        roots.some((root) => rel === root || rel.startsWith(root + "/"))
      )
        return false;
      if (gate?.allowPath(rel, purpose) === false) return false;
      const source = sources.get(rel);
      const governed = directories.some(({ path }) => withinVaultPurposePath(rel, path));
      if (governed && (!source || source.admittedHash !== source.contentHash || source.permissions[purpose] !== true))
        return false;
      if (source)
        return (
          scopeMatches(source.scope, scope) &&
          (ctx.caller === "desktop" || gate?.allowScope(source.scope, purpose) === true) &&
          (ctx.caller === "desktop" ||
            (source.admittedHash === source.contentHash && source.permissions[purpose] === true))
        );
      return !scope || scopeMatches({}, scope);
    };
  }

  private byPath(view: KnowledgeSnapshot) {
    return new Map(
      this.catalog
        .sources(view)
        .flatMap((source) => (source.locator.kind === "vault" ? [[source.locator.path, source] as const] : [])),
    );
  }

  private rawBytes(rel: string) {
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > 10 * 1024 * 1024 || stat.nlink !== 1) return;
    const file = this.api.vault.files.read(rel, "sha256");
    if (file && file.bytes.length <= 10 * 1024 * 1024) return file;
  }

  private rawFile(view: KnowledgeSnapshot, rel: string, source: KnowledgeSource | undefined) {
    const file = this.rawBytes(rel);
    if (!file) return;
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(file.bytes);
    } catch {
      return;
    }
    const hash = file.sha256;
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
      title: Buffer.byteLength(rel) < 1024 ? rel : path.basename(rel),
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

  private sourcePathAllowed(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    rel: string,
    paths: Map<string, KnowledgeSource>,
  ) {
    const source = paths.get(rel);
    const allowed =
      this.rawFilter(ctx, view, paths, undefined, "recall")(rel) &&
      this.rawFilter(ctx, view, paths, undefined, "evidence")(rel) &&
      (!source || (source.permissions.recall === true && source.permissions.evidence === true));
    if (!allowed) return false;
    try {
      assertUnlinkedPath(this.api.vault.files, rel);
      return true;
    } catch (failure) {
      if (failure instanceof HuhuError) return false;
      throw failure;
    }
  }

  private raw(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    ref: ReturnType<typeof refParts>,
    purpose: Purpose = "recall",
  ) {
    if (
      ref.revision &&
      tombstones(view).some((item) => deniesRef(item, encodeKnowledgeRef({ ...ref, revision: ref.revision! })))
    )
      throw known();
    if (ref.kind === "evidence" && ref.fragmentId) {
      const source = this.catalog.source(ref.id, view);
      if (source && (source.locator.kind !== "vault" || configAt(view, source.sourceId))) {
        if (
          !source.permissions.evidence ||
          source.admittedHash !== source.contentHash ||
          !this.permitted(ctx, source.scope, "evidence") ||
          (source.locator.kind === "vault" &&
            ctx.currentKnowledge?.().allowPath(source.locator.path, "evidence") === false)
        )
          throw known();
        const fragment = retainedFragment(view, source, ref.fragmentId);
        if (!fragment && source.locator.kind === "vault") return this.rawVault(ctx, view, ref);
        if (!fragment || (ref.revision && source.sourceRevision !== ref.revision)) throw unavailable();
        if (
          tombstones(view).some((item) =>
            deniesFragment(item, source.sourceId, fragment.fragmentId, fragment.quoteHash),
          )
        )
          throw known();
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
          trust: {
            origin: "third-party",
            status: "active",
            epistemic: "observed",
            confirmed: false,
            independentRoots: fragment.rootEvidenceIds.length,
          },
          time: { recordedAt: fragment.at, validFrom: null, validTo: null },
          applicability: { scope: source.scope },
          ...this.itemMeta(view),
        };
        return { item, content: fragment.text };
      }
    }
    return this.rawVault(ctx, view, ref, purpose);
  }

  private rawVault(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    ref: ReturnType<typeof refParts>,
    purpose: Purpose = "recall",
  ) {
    const sources = this.byPath(view);
    const allow = this.rawFilter(ctx, view, sources, undefined, ref.kind === "evidence" ? "evidence" : purpose);
    const rel =
      [...sources].find(([, source]) => source.sourceId === ref.id)?.[0] ??
      this.api.vault.index.entries().find((entry) => entry.type === "file" && this.fileId(entry.path) === ref.id)?.path;
    if (!rel || !allow(rel)) throw known();
    const value = this.rawFile(view, rel, sources.get(rel));
    if (!value) throw unavailable();
    if (
      (ref.revision && value.item.revision !== ref.revision) ||
      (ref.fragmentId && decodeKnowledgeRef(value.item.ref).fragmentId !== ref.fragmentId)
    )
      throw unavailable();
    return value;
  }

  private itemMeta(view: KnowledgeSnapshot) {
    const { freshness, coverage } = this.metadata(view);
    return { freshness, coverage };
  }

  private memoryItem(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: MemoryRecord,
    title = this.memory.fields(view, row).title,
    purpose: Purpose = "recall",
  ): KnowledgeReadItem {
    const sources = row.sourceRefs.flatMap((ref) => {
      try {
        const target = refParts(ref);
        const evidence = target.kind === "evidence" ? this.wiki.evidenceItem(ctx, view, target) : undefined;
        return [evidence ?? this.raw(ctx, view, target, purpose).item];
      } catch (error) {
        if (error instanceof HuhuError) return [];
        throw error;
      }
    });
    const roots = [...new Set(sources.flatMap((source) => source.rootEvidenceIds))];
    const proposed = row.replaces && decodeKnowledgeRef(row.replaces);
    const prior = proposed ? this.memory.get(view, proposed.id) : undefined;
    const replacement =
      prior &&
      proposed &&
      prior.revision === proposed.revision &&
      prior.status === "active" &&
      this.visibleMemory(ctx, prior, purpose)
        ? { ref: memoryRef(prior), relation: "contradicts" as const }
        : undefined;
    return {
      id: row.id,
      revision: row.revision,
      corpus: "memory",
      contentKind: "memory",
      memoryType: row.type,
      path: row.path,
      title: memoryTitle(row, title),
      ref: memoryRef(row),
      sourceRefs: sources.map((source) => source.ref),
      claimIds: [],
      rootEvidenceIds: roots,
      evidence: [
        ...sources.map((source) => ({ ref: source.ref, relation: "supports" as const })),
        ...(replacement ? [replacement] : []),
      ],
      evidenceStatus: !row.sourceRefs.length
        ? "none"
        : sources.length === row.sourceRefs.length
          ? "verified"
          : "partial",
      trust: {
        origin: row.origin,
        status: row.status,
        epistemic:
          row.disputed || replacement
            ? "disputed"
            : row.confirmed
              ? "explicit"
              : row.status === "candidate"
                ? "inferred"
                : "observed",
        confirmed: row.confirmed,
        independentRoots: roots.length,
      },
      time: {
        recordedAt: row.recordedAt,
        validFrom: row.validFrom,
        validTo: row.validTo,
        ...(row.supersededAt !== undefined && { supersededAt: row.supersededAt }),
      },
      applicability: { scope: row.scope, ...(row.condition && { condition: row.condition }) },
      ...this.itemMeta(view),
    };
  }

  private visibleMemory(ctx: CapabilityContext, row: MemoryRecord, purpose: Purpose = "recall") {
    return (
      (row.status === "active" || row.status === "superseded" || (row.status === "candidate" && desktopOwner(ctx))) &&
      this.permitted(ctx, row.scope, purpose) &&
      ctx.currentKnowledge?.().allowPath(row.path, purpose) !== false
    );
  }

  private eligibleMemory(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: MemoryRecord,
    purpose: Purpose = "recall",
  ) {
    return (
      this.visibleMemory(ctx, row, purpose) &&
      this.memory.historicalAllowed(ctx, view, row, row, purpose) &&
      safeKnowledgeText(row.statement) &&
      (!row.condition || safeKnowledgeText(row.condition))
    );
  }

  private async searchDocuments(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: KnowledgeCapabilityInput<"knowledge.search">,
    deadline: number,
    now: string,
    lexical?: LexicalFields,
  ) {
    const { scope, validAt, knownAt, collectionId, view: requested, sourcePath } = input;
    const purpose = input.supplement?.purpose ?? "recall";
    const documents: SearchDocument[] = [];
    const collections = new Set<string>();
    let historyGap = false;
    const paths = requested === "raw" || sourcePath ? this.byPath(view) : new Map<string, KnowledgeSource>();
    const source = sourcePath === undefined ? undefined : paths.get(sourcePath);
    const original =
      sourcePath !== undefined && this.sourcePathAllowed(ctx, view, sourcePath, paths)
        ? this.rawFile(view, sourcePath, source)
        : undefined;
    if (sourcePath !== undefined && !original) return { documents, collections, historyGap, partial: false };
    const fallbackSourceId = sourcePath ? "note-" + hashKnowledgeBytes(sourcePath) : undefined;
    const sourceTombstones = original ? tombstones(view) : [];
    const at = validAt ?? knownAt ?? now;
    let bytes = 0;
    let checked = 0;
    const yieldBatch = async () => {
      await yieldNow(undefined, { signal: ctx.signal });
      ctx.assertCapabilityCurrent?.();
    };
    const add = (doc: SearchDocument) => {
      bytes += Buffer.byteLength(doc.body);
      documents.push(doc);
    };
    const complete = () => performance.now() < deadline && bytes < 32 * 1024 * 1024;
    if (requested === "memory" || requested === "auto") {
      const include = (row: Pick<MemoryRecord, "scope" | "status" | "path">) =>
        row.status === "active" &&
        scopeMatches(row.scope, scope) &&
        this.permitted(ctx, row.scope, purpose) &&
        (!collectionId || this.wiki.store.collectionId(row.scope) === collectionId) &&
        (desktopOwner(ctx) || ctx.currentKnowledge?.().allowPath(row.path, purpose) === true);
      for (const current of this.memory.iterate(view, lexical, lexical ? include : undefined)) {
        if (++checked % 24 === 0) await yieldBatch();
        if (!complete()) return { documents, collections, historyGap, partial: true };
        if (!scopeMatches(current.scope, scope) || !this.visibleMemory(ctx, current, purpose)) continue;
        const id = this.wiki.store.collectionId(current.scope);
        if (collectionId && id !== collectionId) continue;
        if (
          collectionId &&
          current.status === "active" &&
          this.eligibleMemory(ctx, view, current) &&
          (ctx.caller === "desktop" ||
            this.memoryItem(ctx, view, current, this.memory.fields(view, current, lexical).title).evidenceStatus !==
              "partial")
        )
          collections.add(id);
        if (input.reviewOnly ? current.status !== "candidate" : current.status === "candidate") continue;
        if (!input.reviewOnly && !knownAt && !validAt && current.status !== "active") continue;
        lexical?.boundary(current, now);
        const row = input.reviewOnly ? current : this.memory.select(view, current, at, knownAt ?? now);
        if (!row) {
          if (knownAt || validAt) historyGap = true;
          continue;
        }
        if (
          !this.memory.historicalAllowed(ctx, view, current, row, purpose) ||
          !this.visibleMemory(ctx, row, purpose) ||
          !safeKnowledgeText(row.statement) ||
          (row.condition && !safeKnowledgeText(row.condition))
        )
          continue;
        if (!input.reviewOnly && (row.status === "candidate" || (!knownAt && !validAt && row.status !== "active")))
          continue;
        if (requested === "auto" && (row.disputed || row.replaces)) continue;
        collections.add(id);
        let sourcePassages: KnowledgeCapabilityOutput<"knowledge.search">["hits"][number]["sourcePassages"];
        if (original && sourcePath) {
          const id = original.item.id;
          const related = new Set(
            row.sourceRefs.filter((ref) => {
              if (sourceTombstones.some((tombstone) => deniesRef(tombstone, ref))) return false;
              const target = refParts(ref);
              if (
                target.id === id ||
                (target.kind === "source" &&
                  target.id === fallbackSourceId &&
                  target.revision === original.item.revision)
              )
                return true;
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
          sourcePassages = (row.passages ?? [])
            .filter(({ ref }) => related.has(ref))
            .map((anchor) =>
              original.redacted
                ? { state: "unavailable" as const }
                : locatePassage(original.content, anchor, anchor.ref === original.item.ref),
            );
        }
        const fields = this.memory.fields(view, row, lexical);
        const item = this.memoryItem(ctx, view, row, fields.title, purpose);
        if (ctx.caller !== "desktop" && item.evidenceStatus === "partial") continue;
        if (validAt || knownAt || current.revision !== row.revision) item.historical = true;
        if (current.revision !== row.revision) item.freshness = { ...item.freshness, state: "stale" };
        add({
          item: sourcePassages ? { ...item, sourcePassages } : item,
          body: row.statement,
          aliases: fields.aliases,
          links: fields.links,
          tags: [...fields.tags, ...fields.aliases, ...Object.values(row.scope)].join(" "),
          preferred: row.confirmed && !row.disputed && (!!row.supersedes || row.origin === "owner"),
        });
      }
    }
    if (requested === "raw") {
      const allow = this.rawFilter(ctx, view, paths, scope);
      const files = new Set([
        ...this.api.vault.index.entries().flatMap((entry) => (entry.type === "file" ? [entry.path] : [])),
        ...paths.keys(),
      ]);
      for (const rel of files) {
        if (++checked % 24 === 0) await yieldBatch();
        if (!complete()) return { documents, collections, historyGap, partial: true };
        if (!allow(rel)) continue;
        const source = paths.get(rel);
        if (knownAt && (!source || Date.parse(source.observedAt) > Date.parse(knownAt))) continue;
        const raw = this.rawFile(view, rel, source);
        if (!raw) continue;
        const { doc, data } = parseFrontmatter(raw.content);
        const heading = typeof data["title"] === "string" ? data["title"] : /^#\s+(.+)$/m.exec(doc.body)?.[1];
        if (heading) raw.item.title = heading;
        if (!safeKnowledgeText(raw.content) || !safeKnowledgeText(raw.item.title)) continue;
        add({ item: raw.item, body: doc.body, tags: knowledgeSourceTags(raw.content).join(" ") });
      }
    }
    return { documents, collections, historyGap, partial: false };
  }

  describe(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.describe">,
  ): KnowledgeCapabilityOutput<"knowledge.describe"> {
    const view = this.catalog.writer.snapshot();
    const { coverage, policyEpoch, deletionEpoch } = this.metadata(view);
    const scope = input.scope ?? {};
    const budget = this.budget(ctx, input.budget);
    const vault: KnowledgeCapabilityOutput<"knowledge.describe">["collections"][number] = {
      collectionId: "vault",
      membershipRulesRevision: 0,
      corpusEpoch: view.commitSeq,
      scope,
      title: "Vault",
      views: ["raw"],
      coverage,
    };
    const active = !input.scope || this.permitted(ctx, scope);
    const collections = active && budget.accept(JSON.stringify(vault)) ? [vault] : [];
    const visible = this.requestScope(ctx);
    const groups = new Map<string, typeof vault>();
    for (const collection of this.wiki.collections(visible, view, input.scope)) {
      groups.set(collection.collectionId, { ...collection, views: [...collection.views] });
    }
    const now = this.now().toISOString();
    for (const row of this.memory.iterate(view)) {
      if (row.status !== "active" || !scopeMatches(row.scope, input.scope) || !isValid(row, now) || !isKnown(row, now))
        continue;
      const id = this.wiki.store.collectionId(row.scope);
      if (groups.get(id)?.views.includes("memory") || !this.eligibleMemory(visible, view, row)) continue;
      if (ctx.caller !== "desktop" && this.memoryItem(visible, view, row).evidenceStatus === "partial") continue;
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
        const scope = this.requireSnapshot(ctx, view, supplement).scope;
        if (!scopeMatches(scope ?? {}, input.scope) || !scopeMatches(input.scope ?? {}, scope)) throw known();
      }
      const authority = this.version(view, ctx);
      const scoped = this.requestScope(ctx);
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
      const selection = await this.searchDocuments(scoped, view, input, deadline, instant, scan?.fields);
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
              this.eligibleMemory(scoped, view, row) &&
              (desktopOwner(ctx) || this.memoryItem(scoped, view, row).evidenceStatus !== "partial")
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
            const file = this.rawBytes(item.path);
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
              const live = this.memoryItem(scoped, view, current, item.title, purpose);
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
    if (supplement) this.requireSnapshot(ctx, this.catalog.writer.snapshot(), supplement);
    const { selection, ranked, wiki } = page;
    const cursorKey = [
      parameters,
      wiki?.freshness.state,
      selection.documents.map(({ item }) => [item.ref, item.claimIds, item.sourceRefs]),
      ranked.hits.map(({ item }) => item.ref),
    ];
    const offset = this.offset(ctx, view, cursorKey, cursor);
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
    const budget = this.budget(ctx, input.budget);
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
    const { id: queryId } = this.rememberUse(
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
      ...(!supplement && more && { nextCursor: this.cursor(ctx, view, cursorKey, nextOffset) }),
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
    const selection = supplement && this.requireSelection(ctx, view, supplement, input.ref, proof);
    if (selection && proof) this.assertProofSource(ctx, view, ref, purpose, selection.scope);
    const authority = this.version(view, ctx);
    const value: { item: KnowledgeReadItem; content: string; project?: ReturnType<WikiReader["read"]>["project"] } =
      ref.kind === "memory"
        ? (() => {
            const current = this.memory.get(view, ref.id);
            if (!current || !this.visibleMemory(ctx, current, purpose)) throw known();
            const row =
              ref.revision && ref.revision !== current.revision
                ? this.memory.versions(view, ref.id).find(({ revision }) => ref.revision === revision)
                : current;
            if (!row) throw unavailable();
            if (
              !this.memory.historicalAllowed(ctx, view, current, row, purpose) ||
              !this.visibleMemory(ctx, row, purpose) ||
              !safeKnowledgeText(row.statement)
            )
              throw known();
            const historical =
              row !== current ||
              row.status === "superseded" ||
              (row.status !== "candidate" && !isValid(row, this.now().toISOString()));
            if (historical && (!ref.revision || input.freshness !== "allow_stale"))
              throw errors.versionConflict(current.revision);
            const item = this.memoryItem(ctx, view, row, undefined, purpose);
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
            ? ((await this.wiki.evidence(ctx, view, ref)) ?? this.raw(ctx, view, ref))
            : this.raw(ctx, view, ref, supplement ? "evidence" : "recall");
    ctx.assertCapabilityCurrent?.();
    if (authority !== this.version(this.catalog.writer.snapshot(), ctx)) throw known();
    if (supplement) {
      const { scope } = this.requireSelection(ctx, view, supplement, input.ref, proof);
      if (value.item.ref !== input.ref || value.item.historical || !scopeMatches(value.item.applicability.scope, scope))
        throw known();
      if (proof) this.assertProofSource(ctx, view, ref, purpose, scope);
    }
    const budget = this.budget(ctx, input.budget);
    const content =
      input.section && ref.kind !== "wiki" ? readMarkdownSection(value.content, input.section) : value.content;
    const key = [value.item.ref, input.section ?? null, input.freshness, hashKnowledgeBytes(content)];
    const offset = this.offset(ctx, view, key, input.cursor);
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
      ...(!supplement && eligible && truncated && part && { nextCursor: this.cursor(ctx, view, key, end) }),
      budget: budget.finish(),
      indexLag: this.metadata(
        view,
        item.corpus === "raw" ? undefined : this.autoProgress(ctx, view, item.applicability.scope, purpose),
      ).indexLag,
      ...this.epochs(view),
    };
  }

  private navigation(ctx: CapabilityContext, view: KnowledgeSnapshot, request: ContextRequest) {
    const scoped = this.requestScope(ctx);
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
        !this.eligibleMemory(scoped, view, row, request.purpose)
      )
        continue;
      const item = this.memoryItem(scoped, view, row, undefined, request.purpose);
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
      if (!scopeMatches(build.scope, request.scope) || !this.permitted(scoped, build.scope, request.purpose)) continue;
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
    if (input.scope?.scopeId && !hasDocuments && !this.permitted(ctx, input.scope, input.purpose)) throw known();
    const budget = this.budget(ctx, input);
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
    const use = this.rememberUse(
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
      ...this.epochs(view),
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

  private currentUse(ctx: CapabilityContext, view: KnowledgeSnapshot, entry: SnapshotEntry) {
    return (
      entry.caller === ctx.caller &&
      entry.owner === this.owner(ctx) &&
      entry.expires > this.now().getTime() &&
      entry.version === this.version(view, ctx)
    );
  }

  private currentSnapshot(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: KnowledgeCapabilityInput<"knowledge.context.check">,
  ) {
    const epochs = this.epochs(view);
    const snapshot = this.recent.get(input.snapshotId);
    if (
      snapshot?.context &&
      this.currentUse(ctx, view, snapshot) &&
      (!input.purpose || input.purpose === snapshot.context.request.purpose) &&
      (!input.scope ||
        (scopeMatches(input.scope, snapshot.context.request.scope) &&
          scopeMatches(snapshot.context.request.scope ?? {}, input.scope))) &&
      (input.policyEpoch === undefined || input.policyEpoch === epochs.policyEpoch) &&
      (input.deletionEpoch === undefined || input.deletionEpoch === epochs.deletionEpoch) &&
      snapshot.context.stamp === this.navigation(ctx, view, snapshot.context.request).stamp
    )
      return snapshot.context.request;
  }

  private requireSnapshot(ctx: CapabilityContext, view: KnowledgeSnapshot, input: Supplement) {
    const request = this.currentSnapshot(ctx, view, input);
    if (!request) throw known();
    return request;
  }

  private requireSelection(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: Supplement & { queryId: string },
    ref: Target,
    proof: boolean,
  ) {
    const { scope } = this.requireSnapshot(ctx, view, input);
    const query = this.recent.get(input.queryId);
    if (
      typeof ref !== "string" ||
      !query?.selection ||
      query.selection.snapshotId !== input.snapshotId ||
      !this.currentUse(ctx, view, query) ||
      !(proof ? query.selection.sources.has(ref) : query.refs.includes(ref))
    )
      throw known();
    return { scope, sources: query.selection.sources };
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
        !this.permitted(ctx, source.scope, use) ||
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
    const epochs = this.epochs(view);
    const valid = !!this.currentSnapshot(ctx, view, input);
    const snapshot = this.recent.get(input.snapshotId);
    if (!valid && snapshot?.context && snapshot.caller === ctx.caller && snapshot.owner === this.owner(ctx))
      this.recent.delete(input.snapshotId);
    return valid
      ? { ...epochs, valid: true }
      : { ...epochs, valid: false, reason: "SNAPSHOT_INVALIDATED", rebuildRequired: true, invalidatedRefs: [] };
  }

  private assertCitable(ctx: CapabilityContext, view: KnowledgeSnapshot, proof: SnapshotEntry, refs: KnowledgeRef[]) {
    ctx.assertCapabilityCurrent?.();
    if (!this.currentUse(ctx, view, proof)) throw known();
    const scoped = this.requestScope(ctx);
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
          !this.eligibleMemory(scoped, view, row) ||
          this.memoryItem(scoped, view, row).evidenceStatus === "partial"
        )
          throw known();
      } else if (target.kind === "wiki") {
        this.wiki.read(scoped, view, target, "required", this.now().toISOString());
      } else if (target.kind === "evidence" && target.id.startsWith("evd-")) {
        const { record, source } = this.wiki.assertEvidence(scoped, view, target);
        if (source.sourceRevision !== record.sourceRevision) throw known();
      } else this.raw(scoped, view, target);
    }
  }

  async cite(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.cite">,
  ): Promise<KnowledgeCapabilityOutput<"knowledge.cite">> {
    const view = this.catalog.writer.snapshot();
    const proof = this.recent.get("queryId" in input ? input.queryId : input.snapshotId);
    if (!proof || "snapshotId" in input !== Boolean(proof.context)) throw known();
    this.assertCitable(ctx, view, proof, input.refs);
    const writes = memoryUseWrites(view, this.memory, ctx, input.refs, this.now().toISOString());
    if (!writes.length)
      return { operationId: ctx.parentOperationId ?? ctx.requestId, state: "committed", commitSeq: view.commitSeq };
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: this.epochs(view),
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
