import type { KnowledgeCapabilityInput, KnowledgeScope, KnowledgeSource } from "@huhu/contracts";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { ExtractionReceipt, extractionIdentity } from "./extraction.js";
import type { KnowledgeIngestion } from "./ingestion.js";
import { configAt } from "./ingestion-store.js";
import { sameScope, scopeIdentity } from "./maintenance-policy.js";
import { maintenanceFingerprint } from "./maintenance-work.js";
import { safeKnowledgeText, scopeMatches, type MemoryRecord } from "./memory.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";
import { deniesAdmission } from "./tombstones.js";

type Input = KnowledgeCapabilityInput<"knowledge.jobs.run">;
const progress = z.strictObject({
  since: z.iso.datetime().optional(),
  completed: z.iso.datetime().optional(),
});
const prefix = KNOWLEDGE_DIR + "/jobs/archive/";
const folder = (scope: KnowledgeScope) => prefix + maintenanceFingerprint(scopeIdentity(scope)) + "/";
const progressPath = (scope: KnowledgeScope) => folder(scope) + "clock.json";
const consumedPath = (scope: KnowledgeScope, key: string) => folder(scope) + "consumed/" + key + ".json";
const iso = (now: number) => new Date(now).toISOString();
const day = 86_400_000;

export function archiveDelay(clock: z.infer<typeof progress>, now: number) {
  const from = clock.completed ?? clock.since;
  return from ? Math.max(0, Date.parse(from) + day - now) : day;
}

type Item = { key: string; receipt: ExtractionReceipt };
export function archiveSessions(items: readonly Item[]) {
  const seen = new Set<string>();
  const sessions = new Set<string>();
  for (const { receipt } of items) {
    if (!receipt.session || !receipt.complete || receipt.roots.some((root) => seen.has(root))) continue;
    for (const root of receipt.roots) seen.add(root);
    sessions.add(receipt.session);
  }
  return sessions.size;
}

export class KnowledgeArchive {
  constructor(
    private readonly catalog: KnowledgeCatalog,
    private readonly ingestion: KnowledgeIngestion,
    private readonly vault: string,
    private readonly now = Date.now,
  ) {}

  private scopes(view: KnowledgeSnapshot, input: Input, manual: boolean) {
    const groups = new Map<string, { scope: KnowledgeScope; sources: KnowledgeSource[] }>();
    for (const source of this.catalog.sources(view)) {
      if (!scopeMatches(source.scope, input.scope) || (input.sourceIds && !input.sourceIds.includes(source.sourceId))) continue;
      if (!source.permissions.evidence || !this.ingestion.mayExtract(source, view, true)) continue;
      if (!manual && configAt(view, source.sourceId)?.data.admission !== "auto") continue;
      const key = scopeIdentity(source.scope);
      const group = groups.get(key) ?? { scope: source.scope, sources: [] };
      group.sources.push(source);
      groups.set(key, group);
    }
    return groups;
  }

  async arm(current: () => boolean) {
    if (!current()) return;
    const view = this.catalog.writer.snapshot();
    const since = iso(this.now());
    const writes = [];
    for (const { scope } of this.scopes(view, { stage: "consolidate" }, false).values()) {
      const path = progressPath(scope);
      const saved = readKnowledgeRecord(view, path, progress);
      if (saved?.data.since || saved?.data.completed) continue;
      writes.push(knowledgeRecordStep(path, { since }, saved?.version ?? null));
    }
    if (!writes.length) return;
    await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "archive-start:" + maintenanceFingerprint([since, view.commitSeq]),
      fingerprint: maintenanceFingerprint(writes.map(({ path }) => path)),
      writes,
      fence: () => {
        if (!current()) throw new Error("整理计划已暂停");
      },
    });
  }

  // A source with a hole cannot contribute a session even if its first event is complete.
  private pending(view: KnowledgeSnapshot, sources: KnowledgeSource[], manual: boolean, signal: AbortSignal) {
    const pending = new Map<string, Item>();
    for (const source of sources) {
      if (!this.ingestion.mayExtract(source, view, manual)) continue;
      const accepted: Item[] = [];
      let complete = true;
      for (const fragment of this.ingestion.extractMaterial(source, view, signal)) {
        if (!safeKnowledgeText(fragment.text) || deniesAdmission(view, fragment.text, [fragment.ref])) continue;
        const { path, key } = extractionIdentity(source, fragment, this.vault);
        if (view.read(consumedPath(source.scope, key))) continue;
        const receipt = readKnowledgeRecord(view, path, ExtractionReceipt)?.data;
        if (!receipt?.complete) {
          complete = false;
          break;
        }
        if (receipt.ref === fragment.ref && sameScope(receipt.scope, source.scope)) accepted.push({ key, receipt });
      }
      if (complete) for (const item of accepted) pending.set(item.key, item);
    }
    return [...pending.values()].sort((a, b) => a.key.localeCompare(b.key));
  }
  select(view: KnowledgeSnapshot, input: Input, manual: boolean, rows: MemoryRecord[], signal: AbortSignal) {
    const scopes = this.scopes(view, input, manual);
    if (manual)
      for (const row of rows) {
        const key = scopeIdentity(row.scope);
        if (!scopes.has(key)) scopes.set(key, { scope: row.scope, sources: [] });
      }
    const eligible = [];
    let reason = "no-material";
    for (const { scope, sources } of scopes.values()) {
      const path = progressPath(scope);
      const prior = readKnowledgeRecord(view, path, progress);
      if (!manual && archiveDelay(prior?.data ?? {}, this.now()) > 0) {
        reason = "waiting-time";
        continue;
      }
      const pending = this.pending(view, sources, manual, signal);
      const sessions = archiveSessions(pending);
      if (!manual && sessions < 5) {
        if (pending.length) reason = "waiting-sessions";
        continue;
      }
      const scopeRows = rows.filter((row) => sameScope(row.scope, scope));
      if (!pending.length && !scopeRows.length) continue;
      const refs = new Set(pending.flatMap(({ receipt }) => receipt.candidates));
      eligible.push({
        scope,
        sessions,
        rows: scopeRows,
        material: (row: MemoryRecord) => !pending.length || (refs.size > 0 && pending.some(({ receipt }) => receipt.candidates.length && row.sourceRefs.includes(receipt.ref))),
        inputs: pending.map(({ key, receipt }) => [key, receipt.fingerprint]),
        finish: (now: number) => {
          const consumed = pending.map(({ key, receipt }) => knowledgeRecordStep(consumedPath(scope, key), { fingerprint: receipt.fingerprint }, null));
          if (!input.sourceIds?.length) consumed.push(knowledgeRecordStep(path, { ...prior?.data, completed: iso(now) }, prior?.version ?? null));
          return consumed;
        },
      });
    }
    return { eligible, reason };
  }
}
export type ArchiveBatch = ReturnType<KnowledgeArchive["select"]>["eligible"][number];
