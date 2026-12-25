import { lstatSync } from "node:fs";
import path from "node:path";
import { HuhuError, decodeKnowledgeRef, encodeKnowledgeRef, type KnowledgeReadItem, type KnowledgeScope, type KnowledgeSource } from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { assertUnlinkedPath } from "../vault-path.js";
import type { KnowledgeCatalog } from "./catalog.js";
import { memoryTitle } from "./core-navigation.js";
import { memoryRef, safeKnowledgeText, scopeMatches, type KnowledgeMemory, type MemoryRecord } from "./memory.js";
import { configAt, fragmentRef, retainedFragment } from "./ingestion-store.js";
import { eligibleVaultPurposePath, vaultPurposeRules, withinVaultPurposePath } from "./vault-purpose.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import { deniesFragment, deniesRef, redactSource, tombstones, vaultSourceFragment } from "./tombstones.js";
import type { WikiReader } from "../wiki/read.js";
import { desktopOwner, known, permitted, refParts, unavailable, type Purpose } from "./recall-policy.js";

export class RecallProjection {
  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly noteId: (path: string) => string | undefined | null,
    private readonly wiki: WikiReader,
    private readonly memory: KnowledgeMemory,
    private readonly itemMeta: (view: KnowledgeSnapshot) => Pick<KnowledgeReadItem, "freshness" | "coverage">,
  ) {}

  private fileId(rel: string) {
    return this.noteId(rel) ?? `note-${hashKnowledgeBytes(rel)}`;
  }

  rawFilter(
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

  byPath(view: KnowledgeSnapshot) {
    return new Map(
      this.catalog
        .sources(view)
        .flatMap((source) => (source.locator.kind === "vault" ? [[source.locator.path, source] as const] : [])),
    );
  }

  rawBytes(rel: string) {
    const stat = lstatSync(this.api.vault.files.abs(rel), { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > 10 * 1024 * 1024 || stat.nlink !== 1) return;
    const file = this.api.vault.files.read(rel, "sha256");
    if (file && file.bytes.length <= 10 * 1024 * 1024) return file;
  }

  rawFile(view: KnowledgeSnapshot, rel: string, source: KnowledgeSource | undefined) {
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

  sourcePathAllowed(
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

  raw(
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
          !permitted(ctx, source.scope, "evidence") ||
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

  memoryItem(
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

  visibleMemory(ctx: CapabilityContext, row: MemoryRecord, purpose: Purpose = "recall") {
    return (
      (row.status === "active" || row.status === "superseded" || (row.status === "candidate" && desktopOwner(ctx))) &&
      permitted(ctx, row.scope, purpose) &&
      ctx.currentKnowledge?.().allowPath(row.path, purpose) !== false
    );
  }

  eligibleMemory(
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
}
