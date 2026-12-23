import {
  decodeKnowledgeRef,
  type KnowledgeCapabilityInput,
  type KnowledgeScope,
  type KnowledgeSource,
} from "@huhu/contracts";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { ExtractionReceipt, extractionIdentity, sessionIdentity } from "./extraction.js";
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
const manifest = z.strictObject({
  inputs: z.array(z.tuple([z.string(), z.string()])),
  rows: z.array(z.tuple([z.string(), z.string()])),
});
const prefix = KNOWLEDGE_DIR + "/jobs/archive/";
const folder = (scope: KnowledgeScope) => prefix + maintenanceFingerprint(scopeIdentity(scope)) + "/";
const progressPath = (scope: KnowledgeScope) => folder(scope) + "clock.json";
const consumedPath = (scope: KnowledgeScope, key: string) => folder(scope) + "consumed/" + key + ".json";
const reviewedPath = (scope: KnowledgeScope, row: Pick<MemoryRecord, "id" | "revision">) =>
  folder(scope) + "reviewed/" + maintenanceFingerprint([row.id, row.revision]) + ".json";
const iso = (now: number) => new Date(now).toISOString();
const day = 86_400_000;

export function archiveDelay(clock: z.infer<typeof progress>, now: number) {
  const from = clock.completed ?? clock.since;
  return from ? Math.max(0, Date.parse(from) + day - now) : day;
}

type Item = { key: string; receipt: ExtractionReceipt; priorRef?: ExtractionReceipt["ref"] };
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
      if (!scopeMatches(source.scope, input.scope) || (input.sourceIds && !input.sourceIds.includes(source.sourceId)))
        continue;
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
        if (!sameScope(receipt.scope, source.scope)) continue;
        if (receipt.ref === fragment.ref) {
          accepted.push({ key, receipt });
          continue;
        }
        // The lookup has already matched the vault, scope, evidence roots and text.
        // Only a revision change on the same retained session event can renew a reference.
        if (!receipt.session || receipt.session !== sessionIdentity(source, this.vault)) continue;
        const prior = decodeKnowledgeRef(receipt.ref);
        const current = decodeKnowledgeRef(fragment.ref);
        if (
          prior.kind !== "evidence" ||
          current.kind !== "evidence" ||
          prior.id !== current.id ||
          !prior.fragmentId ||
          prior.fragmentId !== current.fragmentId
        )
          continue;
        accepted.push({ key, receipt: { ...receipt, ref: fragment.ref }, priorRef: receipt.ref });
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
      let pending = this.pending(view, sources, manual, signal);
      let scopeRows = rows.filter((row) => sameScope(row.scope, scope));
      // Defer late arrivals. Resume only with still authorized inputs and the exact row revisions.
      const pinPath =
        folder(scope) + "active/" + maintenanceFingerprint(input.sourceIds?.slice().sort() ?? []) + ".json";
      const pin = readKnowledgeRecord(view, pinPath, manifest);
      if (pin) {
        const inputs = new Map(pin.data.inputs);
        const versions = new Map(pin.data.rows);
        const original = pending.filter(({ key, receipt }) => inputs.get(key) === receipt.fingerprint);
        const retained = scopeRows.filter(({ id, revision }) => versions.get(id) === revision);
        if (original.length === inputs.size && retained.length === versions.size) {
          pending = original;
          scopeRows = retained;
        }
      }
      const sessions = archiveSessions(pending);
      if (!manual && sessions < 5) {
        if (pending.length) reason = "waiting-sessions";
        continue;
      }
      if (!pending.length && !scopeRows.length) continue;
      const fresh = new Set(scopeRows.filter((row) => !view.read(reviewedPath(scope, row))).map((row) => row.id));
      const renewed = new Map(
        pending.flatMap(({ priorRef, receipt }) => (priorRef ? [[priorRef, receipt.ref] as const] : [])),
      );
      const refs = new Set(
        pending.filter(({ receipt }) => receipt.candidates.length).map(({ receipt }) => receipt.ref),
      );
      const inputs = pending.map(({ key, receipt }) => [key, receipt.fingerprint] as [string, string]);
      eligible.push({
        pin: knowledgeRecordStep(
          pinPath,
          { inputs, rows: scopeRows.map(({ id, revision }) => [id, revision]) },
          pin?.version ?? null,
        ),
        scope,
        sessions,
        rows: scopeRows,
        resolve: (ref: ExtractionReceipt["ref"]) => renewed.get(ref) ?? ref,
        material: (row: MemoryRecord, ref: ExtractionReceipt["ref"]) =>
          pending.length ? refs.has(ref) : fresh.has(row.id),
        inputs,
        finish: (
          now: number,
          published: ReadonlyMap<string, Pick<MemoryRecord, "id" | "revision">>,
          changed: boolean,
        ) => {
          const consumed = pending.map(({ key, receipt }) =>
            knowledgeRecordStep(consumedPath(scope, key), { fingerprint: receipt.fingerprint }, null),
          );
          const revisions = new Map<string, Pick<MemoryRecord, "id" | "revision">>(
            scopeRows.map((row) => [row.id, row]),
          );
          for (const [id, row] of published) revisions.set(id, row);
          for (const row of revisions.values()) {
            const file = reviewedPath(scope, row);
            if (!view.read(file))
              consumed.push(knowledgeRecordStep(file, { fingerprint: maintenanceFingerprint(row.revision) }, null));
          }
          const completedAt = !input.sourceIds?.length && (changed || consumed.length) ? iso(now) : null;
          if (completedAt)
            consumed.push(
              knowledgeRecordStep(path, { ...prior?.data, completed: completedAt }, prior?.version ?? null),
            );
          return { writes: consumed, completedAt };
        },
      });
    }
    return { eligible, reason };
  }
}
export type ArchiveBatch = ReturnType<KnowledgeArchive["select"]>["eligible"][number];
