import { setImmediate as yieldNow } from "node:timers/promises";
import {
  HuhuError,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeSource,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { parseFrontmatter } from "@huhu/vault";
import { safeKnowledgeText, scopeMatches, type KnowledgeMemory, type MemoryRecord } from "./memory.js";
import { hashKnowledgeBytes, knowledgeSourceTags } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import type { LexicalFields } from "./lexical.js";
import type { SearchDocument } from "./search.js";
import { deniesRef, tombstones } from "./tombstones.js";
import { locatePassage } from "./source-passages.js";
import type { WikiReader } from "../wiki/read.js";
import type { RecallProjection } from "./recall-projection.js";
import { desktopOwner, permitted, refParts } from "./recall-policy.js";

export class RecallCorpus {
  constructor(
    private readonly api: HuhuApi,
    private readonly wiki: WikiReader,
    private readonly memory: KnowledgeMemory,
    private readonly projection: RecallProjection,
  ) {}

  async searchDocuments(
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
    const paths = requested === "raw" || sourcePath ? this.projection.byPath(view) : new Map<string, KnowledgeSource>();
    const source = sourcePath === undefined ? undefined : paths.get(sourcePath);
    const original =
      sourcePath !== undefined && this.projection.sourcePathAllowed(ctx, view, sourcePath, paths)
        ? this.projection.rawFile(view, sourcePath, source)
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
        permitted(ctx, row.scope, purpose) &&
        (!collectionId || this.wiki.store.collectionId(row.scope) === collectionId) &&
        (desktopOwner(ctx) || ctx.currentKnowledge?.().allowPath(row.path, purpose) === true);
      for (const current of this.memory.iterate(view, lexical, lexical ? include : undefined)) {
        if (++checked % 24 === 0) await yieldBatch();
        if (!complete()) return { documents, collections, historyGap, partial: true };
        if (!scopeMatches(current.scope, scope) || !this.projection.visibleMemory(ctx, current, purpose)) continue;
        const id = this.wiki.store.collectionId(current.scope);
        if (collectionId && id !== collectionId) continue;
        if (
          collectionId &&
          current.status === "active" &&
          this.projection.eligibleMemory(ctx, view, current) &&
          (ctx.caller === "desktop" ||
            this.projection.memoryItem(ctx, view, current, this.memory.fields(view, current, lexical).title)
              .evidenceStatus !== "partial")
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
          !this.projection.visibleMemory(ctx, row, purpose) ||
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
        const item = this.projection.memoryItem(ctx, view, row, fields.title, purpose);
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
      const allow = this.projection.rawFilter(ctx, view, paths, scope);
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
        const raw = this.projection.rawFile(view, rel, source);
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
}
