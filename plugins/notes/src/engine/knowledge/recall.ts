import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  HuhuError, KNOWLEDGE_BUDGET_STATE_DIR, KNOWLEDGE_INITIAL_TEXT_FORMATS, KNOWLEDGE_LIMITS, decodeKnowledgeRef,
  encodeKnowledgeRef, errors, type KnowledgeCapabilityInput, type KnowledgeCapabilityOutput,
  type KnowledgeReadItem, type KnowledgeRef, type KnowledgeRefParts, type KnowledgeScope, type KnowledgeSource,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { parseFrontmatter } from "@huhu/vault";
import { z } from "zod";
import { assertUnlinkedPath } from "../vault-path.js";
import type { KnowledgeCatalog } from "./catalog.js";
import { KnowledgeMemory, memoryRef, safeKnowledgeText, scopeMatches, type MemoryRecord } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";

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

  constructor(private readonly api: HuhuApi, private readonly catalog: KnowledgeCatalog, private readonly noteId: (path: string) => string | undefined | null, private readonly now: () => Date, private readonly modelConfigured: () => boolean) {
    this.memory = new KnowledgeMemory(api, catalog, now, (ctx, refs, view = this.catalog.writer.snapshot()) => {
      for (const ref of refs) {
        const target = refParts(ref);
        if (target.kind !== "source" && target.kind !== "evidence") throw errors.invalidInput("记忆来源必须指向原文或证据");
        this.raw(ctx, view, target);
      }
    });
  }

  private owner(ctx: CapabilityContext) { return ctx.subject ?? ctx.caller; }
  private version(view: KnowledgeSnapshot, ctx: CapabilityContext) { return `${view.commitSeq}:${this.api.vault.index.treeRevision}:${ctx.currentKnowledge?.().policyStamp ?? ""}`; }
  private epochs(view: KnowledgeSnapshot) { return { policyEpoch: view.publication?.policyEpoch ?? 0, deletionEpoch: view.publication?.deletionEpoch ?? 0 }; }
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
    return { accept, available, finish, truncated: () => { dropped = true; } };
  }

  private cursor(ctx: CapabilityContext, view: KnowledgeSnapshot, key: unknown, offset: number): string {
    const sig = createHmac("sha256", this.cursorKey).update(JSON.stringify([this.owner(ctx), this.version(view, ctx), key, offset])).digest("hex");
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
    return {
      index: { commitSeq: view.commitSeq, indexedSeq: indexing ? 0 : view.commitSeq, indexing, partial: indexing || this.catalog.reconcileFailed, vector: "off" as const, relaxed: false },
      indexLag: indexing ? view.commitSeq : 0,
      coverage: indexing || this.catalog.reconcileFailed
        ? { state: "partial" as const, reason: "index_lag" as const, gaps: [] }
        : { state: "complete" as const },
      freshness: { state: indexing ? "pending" as const : "current" as const, checkedAt: this.now().toISOString(), manifestRevision: `r${view.commitSeq}`, processedThrough: view.commitSeq },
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

  private fileId(rel: string) { return this.noteId(rel) ?? `note-${hashKnowledgeBytes(rel)}`; }
  private rawFilter(ctx: CapabilityContext, view: KnowledgeSnapshot, sources: Map<string, KnowledgeSource>, scope?: KnowledgeScope, purpose: Purpose = "recall") {
    const roots = Object.values(this.catalog.managedRoots(view));
    const gate = ctx.currentKnowledge?.();
    return (rel: string) => {
      if (!/\.(?:md|txt)$/i.test(rel) || rel.split("/").some((part) => part.startsWith(".")) || roots.some((root) => rel === root || rel.startsWith(root + "/"))) return false;
      if (gate?.allowPath(rel, purpose) === false) return false;
      const source = sources.get(rel);
      if (source) return scopeMatches(source.scope, scope) && (ctx.caller === "desktop" || gate?.allowScope(source.scope, purpose) === true)
        && (ctx.caller === "desktop" || source.admittedHash === source.contentHash && source.permissions[purpose] === true);
      return !scope || scopeMatches({}, scope);
    };
  }

  private byPath(view: KnowledgeSnapshot) {
    return new Map(this.catalog.sources(view).flatMap((source) => source.locator.kind === "vault" ? [[source.locator.path, source] as const] : []));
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
    const revision = source?.sourceRevision ?? `r-${hash}`;
    const fragmentId = `frag-${hashKnowledgeBytes(JSON.stringify([id, revision]))}`;
    const ref = encodeKnowledgeRef({ kind: "source", id, revision, fragmentId });
    const root = `evd-${hashKnowledgeBytes(ref)}`;
    const item: KnowledgeReadItem = {
      id, revision, corpus: "raw", contentKind: "source", title: title ?? (Buffer.byteLength(rel) < 1024 ? rel : path.basename(rel)), path: rel, ref,
      sourceRefs: [ref], claimIds: [], rootEvidenceIds: [root], evidence: [{ relation: "supports", ref }], evidenceStatus: "verified",
      trust: { origin: "observed", status: "active", epistemic: "observed", confirmed: false, independentRoots: 1 },
      time: { recordedAt: source?.observedAt ?? "1970-01-01T00:00:00Z", validFrom: null, validTo: null },
      applicability: { scope: source?.scope ?? {} }, ...this.itemMeta(view),
    };
    return { item, content: text };
  }

  private raw(ctx: CapabilityContext, view: KnowledgeSnapshot, ref: ReturnType<typeof refParts>) {
    const sources = this.byPath(view);
    const allow = this.rawFilter(ctx, view, sources, undefined, ref.kind === "evidence" ? "evidence" : "recall");
    const rel = [...sources].find(([, source]) => source.sourceId === ref.id)?.[0] ?? this.api.vault.index.entries()
      .find((entry) => entry.type === "file" && this.fileId(entry.path) === ref.id)?.path;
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
        return [this.raw(ctx, view, refParts(ref)).item];
      } catch (error) {
        if (error instanceof HuhuError) return [];
        throw error;
      }
    });
    const roots = [...new Set(sources.flatMap((source) => source.rootEvidenceIds))];
    return {
      id: row.id, revision: row.revision, corpus: "memory", contentKind: "memory", memoryType: row.type, path: row.path,
      title: row.statement.split("\n")[0]!.slice(0, 120), ref: memoryRef(row),
      sourceRefs: sources.map((source) => source.ref), claimIds: [], rootEvidenceIds: roots,
      evidence: sources.map((source) => ({ ref: source.ref, relation: "supports" })),
      evidenceStatus: !row.sourceRefs.length ? "none" : sources.length === row.sourceRefs.length ? "verified" : "partial",
      trust: { origin: row.origin, status: row.status, epistemic: row.confirmed ? "explicit" : row.status === "candidate" ? "inferred" : "observed", confirmed: row.confirmed, independentRoots: roots.length },
      time: { recordedAt: row.recordedAt, validFrom: row.validFrom, validTo: row.validTo },
      applicability: { scope: row.scope, ...(row.condition && { condition: row.condition }) }, ...this.itemMeta(view),
    };
  }

  private visibleMemory(ctx: CapabilityContext, row: MemoryRecord, purpose: Purpose = "recall") {
    return (row.status === "active" || (row.status === "candidate" && ctx.caller === "desktop"))
      && this.permitted(ctx, row.scope, purpose) && ctx.currentKnowledge?.().allowPath(row.path, purpose) !== false;
  }

  describe(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.describe">): KnowledgeCapabilityOutput<"knowledge.describe"> {
    const view = this.catalog.writer.snapshot();
    const { index, coverage, policyEpoch, deletionEpoch } = this.metadata(view);
    const scope = input.scope ?? {};
    const budget = this.budget(ctx, input.budget);
    const title = "Vault";
    const active = !input.scope || this.permitted(ctx, scope);
    const collections = active && budget.accept(title) ? [{
      collectionId: "vault", membershipRulesRevision: 0, corpusEpoch: view.commitSeq, scope, title,
      views: ["raw", "memory", "auto"] as const, coverage,
    }] : [];
    budget.finish();
    return { contractVersion: 1, collections: collections.map(({ views, ...row }) => ({ ...row, views: [...views] })), textFormats: [...KNOWLEDGE_INITIAL_TEXT_FORMATS], index,
      model: this.modelConfigured() ? "configured" : "unconfigured", readOrder: ["describe", "context", "search", "read", "evidence"], policyEpoch, deletionEpoch };
  }

  search(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.search">): KnowledgeCapabilityOutput<"knowledge.search"> {
    const view = this.catalog.writer.snapshot();
    const { view: requested, scope, query, limit, validAt, knownAt } = input;
    const { cursor, budget: _requestedBudget, ...cursorKey } = input;
    const offset = this.offset(ctx, view, cursorKey, cursor);
    const meta = this.metadata(view);
    const budget = this.budget(ctx, input.budget);
    const sources = this.byPath(view);
    const term = query.normalize("NFKC").toLowerCase();
    const at = validAt ?? this.now().toISOString();
    const found: { item: KnowledgeReadItem; snippet: string; lane: "exact" | "fts" }[] = [];
    if ((!input.collectionId || input.collectionId === "vault") && requested !== "wiki") {
      if (requested !== "raw") {
        for (const row of this.memory.rows(view)) {
          if (!this.visibleMemory(ctx, row) || !scopeMatches(row.scope, scope) || (knownAt && row.recordedAt > knownAt)
            || (row.validFrom && row.validFrom > at) || (row.validTo && row.validTo <= at)) continue;
          if (row.status === "candidate" && requested !== "memory") continue;
          if (!(requested === "memory" && term === "*") && !row.statement.normalize("NFKC").toLowerCase().includes(term)
            && !Object.values(row.scope).some((value) => value?.toLowerCase().includes(term))) continue;
          found.push({ item: this.memoryItem(ctx, view, row), snippet: row.statement.slice(0, 320), lane: "exact" });
        }
      }
      if (requested !== "memory") {
        const allow = this.rawFilter(ctx, view, sources, scope);
        const exact = this.api.vault.index.entries().find((entry) => entry.type === "file" && entry.path === query && allow(entry.path));
        const hits = exact ? [{ path: exact.path, title: exact.path }] : this.api.vault.index.query(query, { limit: Math.min(500, offset + limit + 1), allow }).hits;
        for (const hit of hits) {
          const raw = this.rawFile(view, hit.path, sources.get(hit.path), hit.title);
          if (!raw) continue;
          const body = parseFrontmatter(raw.content).doc.body;
          const pos = Math.max(0, body.toLowerCase().indexOf(query.toLowerCase()) - 80);
          const snippet = body.slice(pos, pos + 240);
          if (safeKnowledgeText(snippet) && safeKnowledgeText(raw.item.title)) found.push({ item: raw.item, snippet, lane: exact ? "exact" : "fts" });
        }
      }
    }
    if (ctx.caller !== "desktop") {
      for (let i = found.length - 1; i >= 0; i--) {
        const { item } = found[i]!;
        if (item.corpus === "memory" && item.evidenceStatus === "partial") found.splice(i, 1);
      }
    }
    const groups = new Set<string>();
    const hits: KnowledgeCapabilityOutput<"knowledge.search">["hits"] = [];
    const used = [...new Set(found.map(({ item }) => item.corpus))];
    let nextOffset = offset;
    let considered = 0;
    let more = false;
    for (const { item, snippet, lane } of found) {
      const key = item.rootEvidenceIds.length ? [...item.rootEvidenceIds].sort().join(",") : item.ref;
      if (requested === "auto" && groups.has(key)) continue;
      groups.add(key);
      if (considered++ < offset) continue;
      if (hits.length >= limit || !budget.accept(JSON.stringify([item, snippet]))) {
        more = hits.length > 0;
        break;
      }
      nextOffset++;
      hits.push({ ...item, snippet, relevance: { rank: nextOffset, lanes: [lane] } });
    }
    const { id: queryId } = this.rememberUse("query", ctx, view, hits.flatMap((hit) => [hit.ref, ...hit.sourceRefs]));
    return {
      ...meta, queryId, hits, budget: budget.finish(), dropped: found.length - hits.length,
      evidenceStatus: hits.some((hit) => hit.evidenceStatus === "partial") ? "partial" : hits.length ? "verified" : "none",
      route: { requested, used, reason: requested === "auto" ? "no_wiki" : "explicit_view" },
      ...(more && { nextCursor: this.cursor(ctx, view, cursorKey, nextOffset) }),
      ...(requested === "wiki" && {
        freshness: { ...meta.freshness, state: "missing", reason: "never_built" },
        coverage: { state: "unknown", reason: "no_manifest", gaps: [] },
      }),
    };
  }

  read(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.read">): KnowledgeCapabilityOutput<"knowledge.read"> {
    const view = this.catalog.writer.snapshot();
    const ref = refParts(input.ref);
    const value = ref.kind === "memory" ? (() => {
      const row = this.memory.get(view, ref.id);
      if (!row || !this.visibleMemory(ctx, row)) throw known();
      if (ref.revision && ref.revision !== row.revision) throw unavailable();
      const item = this.memoryItem(ctx, view, row);
      if (ctx.caller !== "desktop" && item.evidenceStatus === "partial") throw known();
      return { item, content: row.statement };
    })() : ref.kind === "wiki" ? (() => { throw known(); })() : this.raw(ctx, view, ref);
    const budget = this.budget(ctx, input.budget);
    const { item, content } = value;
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
    return { ...item, ...(part !== undefined && { content: part }), truncated,
      ...(eligible && truncated && part && { nextCursor: this.cursor(ctx, view, key, end) }),
      budget: budget.finish(), indexLag: this.metadata(view).indexLag, ...this.epochs(view) };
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
    const use = this.rememberUse("snap", ctx, view, items.flatMap((item) => [item.ref, ...item.sourceRefs]));
    const { indexLag, freshness, coverage } = this.metadata(view);
    return {
      snapshotId: use.id, expiresAt: use.expiresAt, vaultInstance: this.api.vault.vaultId,
      knowledgeRevision: `r${view.commitSeq}`, contentHash: hashKnowledgeBytes(JSON.stringify(items)), items, ...this.epochs(view),
      indexLag, freshness, coverage, evidenceStatus: items.length ? "verified" : "none",
      tokens: { estimatedTokens }, omittedCount: rows.length - items.length, truncated: rows.length !== items.length, budget: budget.finish(),
    };
  }

  check(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.context.check">): KnowledgeCapabilityOutput<"knowledge.context.check"> {
    const view = this.catalog.writer.snapshot();
    const epochs = this.epochs(view);
    const snapshot = this.recent.get(input.snapshotId);
    const valid = snapshot?.owner === this.owner(ctx) && snapshot.expires > this.now().getTime() && snapshot.version === this.version(view, ctx)
      && (input.policyEpoch === undefined || input.policyEpoch === epochs.policyEpoch)
      && (input.deletionEpoch === undefined || input.deletionEpoch === epochs.deletionEpoch);
    return valid ? { ...epochs, valid: true } : { ...epochs, valid: false, reason: "SNAPSHOT_INVALIDATED", rebuildRequired: true, invalidatedRefs: [] };
  }

  cite(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.cite">): KnowledgeCapabilityOutput<"knowledge.cite"> {
    const view = this.catalog.writer.snapshot();
    const proof = this.recent.get("queryId" in input ? input.queryId : input.snapshotId);
    if (proof?.owner !== this.owner(ctx) || proof.version !== this.version(view, ctx) || proof.expires <= this.now().getTime() || input.refs.some((ref) => !proof.refs.includes(ref))) throw known();
    return { operationId: ctx.parentOperationId ?? ctx.requestId, state: "committed", commitSeq: view.commitSeq };
  }
}
