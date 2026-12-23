import { errors } from "@huhu/contracts";
import { collectionId } from "./documents.js";
import { memoryNavigation, navigationProjection } from "./core-navigation.js";
import type { VaultFiles } from "@huhu/vault";
import { memoryFingerprint, memoryRef, safeKnowledgeText, scopeMatches, type MemoryRecord } from "./memory.js";
import type { MaintenanceChange } from "./maintenance-work.js";
import { memoryUse } from "./memory-use.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { KnowledgeCommit, KnowledgeSnapshot } from "./publication.js";

const day = 86_400_000;
const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ");
export const sameScope = (a: MemoryRecord["scope"], b: MemoryRecord["scope"]) =>
  scopeMatches(a, b) && scopeMatches(b, a);
export const scopeIdentity = (scope: MemoryRecord["scope"]) =>
  JSON.stringify(Object.entries(scope).sort(([a], [b]) => a.localeCompare(b)));

export function sameFact(a: MemoryRecord, b: MemoryRecord) {
  return (
    a.type === b.type &&
    !!a.fact &&
    !!b.fact &&
    sameScope(a.scope, b.scope) &&
    normalize(a.fact.subject) === normalize(b.fact.subject) &&
    normalize(a.fact.attribute) === normalize(b.fact.attribute) &&
    normalize(a.condition ?? "") === normalize(b.condition ?? "")
  );
}

export function overlaps(a: MemoryRecord, b: MemoryRecord) {
  return (
    (!a.validFrom || !b.validTo || a.validFrom < b.validTo) && (!b.validFrom || !a.validTo || b.validFrom < a.validTo)
  );
}

function equivalent(a: MemoryRecord, b: MemoryRecord) {
  return (
    a.type === b.type &&
    a.validFrom === b.validFrom &&
    a.validTo === b.validTo &&
    ((!a.fact && !b.fact) || sameFact(a, b)) &&
    memoryFingerprint(a) === memoryFingerprint(b)
  );
}

export function physicalVersion(view: KnowledgeSnapshot, files: VaultFiles, path: string) {
  const registered = view.manifest.files.find((row) => row.logicalPath === path);
  const file = files.read(path);
  if (!registered && !file) return null;
  if (!registered || !file || hashKnowledgeBytes(file.bytes) !== registered.contentHash) return undefined;
  return file.version;
}

export function consolidateRows(
  batch: readonly MemoryRecord[],
  all: readonly MemoryRecord[],
  writable: (row: MemoryRecord) => boolean,
) {
  const changes: MaintenanceChange[] = [];
  const edits = new Map<string, MemoryRecord>();
  const get = (row: MemoryRecord) => edits.get(row.id) ?? row;
  const active = all.filter((row) => row.status === "active");
  for (const original of batch) {
    const row = get(original);
    if (row.status !== "candidate" && row.status !== "active") continue;
    const duplicates = all
      .filter(
        (other) => (get(other).status === "active" || get(other).status === "candidate") && equivalent(row, other),
      )
      .sort(
        (left, right) =>
          Number(right.status === "active") - Number(left.status === "active") ||
          left.recordedAt.localeCompare(right.recordedAt) ||
          left.id.localeCompare(right.id),
      );
    const first = duplicates[0];
    if (first && first.id !== row.id) {
      const primary = get(first);
      if (primary.locked || row.locked || primary.core || row.core || !writable(primary) || !writable(row)) {
        changes.push({ kind: "skipped", ref: memoryRef(row), reason: "locked-or-edited" });
        continue;
      }
      if (
        primary.status !== row.status ||
        primary.confirmed !== row.confirmed ||
        primary.disputed ||
        row.disputed ||
        primary.replaces !== row.replaces ||
        primary.supersedes !== row.supersedes
      ) {
        changes.push({ kind: "skipped", ref: memoryRef(row), reason: "separate-review" });
        continue;
      }
      const refs = [...new Set([...primary.sourceRefs, ...row.sourceRefs])];
      edits.set(primary.id, { ...primary, sourceRefs: refs });
      edits.set(row.id, { ...row, status: "superseded", core: false });
      changes.push({ kind: "merged", ref: memoryRef(row), reason: "same-statement-and-scope" });
      continue;
    }
    const peers = active.filter(
      (other) =>
        row.id !== other.id &&
        sameFact(other, row) &&
        overlaps(other, row) &&
        memoryFingerprint(other) !== memoryFingerprint(row),
    );
    if (!peers.length || row.locked || !writable(row)) continue;
    if (row.status === "candidate") {
      const target = peers.length === 1 ? memoryRef(get(peers[0]!)) : undefined;
      if (row.replaces !== target || row.disputed !== peers.length > 1) {
        const next = { ...row, disputed: peers.length > 1 };
        if (target) next.replaces = target;
        else delete next.replaces;
        edits.set(row.id, next);
        changes.push({ kind: target ? "replacement" : "disputed", ref: memoryRef(row), reason: "overlapping-fact" });
      }
    } else if (row.confirmed && peers.some((peer) => peer.confirmed) && !row.disputed && !row.locked && !row.core) {
      edits.set(row.id, { ...row, disputed: true });
      changes.push({ kind: "disputed", ref: memoryRef(row), reason: "equally-confirmed" });
    }
  }
  return { edits, changes };
}

export function coreWrites(
  view: KnowledgeSnapshot,
  files: VaultFiles,
  root: string,
  vaultId: string,
  batch: readonly MemoryRecord[],
  all: readonly MemoryRecord[],
  evidence: ReadonlyMap<string, ReadonlySet<string>>,
  edits: Map<string, MemoryRecord>,
  now: number,
  mode: "consolidate" | "promote" | "demote",
) {
  const writes: KnowledgeCommit["writes"][number][] = [];
  const changes: MaintenanceChange[] = [];
  const nowIso = new Date(now).toISOString();
  for (const group of new Set(batch.map((row) => scopeIdentity(row.scope)))) {
    const scopeRows = batch.filter((row) => scopeIdentity(row.scope) === group);
    const current = all.filter((row) => scopeIdentity(row.scope) === group && row.core);
    const core = new Map(current.map((row) => [row.id, edits.get(row.id) ?? row]));
    for (const original of scopeRows) {
      const row = edits.get(original.id) ?? original;
      const used = memoryUse(view, row, now);
      if (row.locked || physicalVersion(view, files, row.path) === undefined) {
        if (row.core || used.recentSessions >= 2)
          changes.push({ kind: "skipped", ref: memoryRef(row), reason: "locked-or-edited" });
        continue;
      }
      if (
        mode !== "promote" &&
        original.core &&
        (row.status !== "active" ||
          (!!row.validTo && row.validTo <= nowIso) ||
          now - Math.max(used.last, Date.parse(row.recordedAt)) >= 90 * day)
      ) {
        core.delete(row.id);
        continue;
      }
      const roots = evidence.get(row.id);
      if (
        mode === "demote" ||
        row.core ||
        row.status !== "active" ||
        row.disputed ||
        !safeKnowledgeText(row.statement) ||
        (!row.confirmed && row.origin !== "owner" && row.origin !== "observed") ||
        (row.sourceRefs.length > 0 && !roots) ||
        (!row.confirmed && (roots?.size ?? 0) < 2) ||
        used.recentSessions < 2 ||
        (!!row.validFrom && row.validFrom > nowIso) ||
        (!!row.validTo && row.validTo <= nowIso)
      )
        continue;
      core.set(row.id, row);
    }
    const affected = scopeRows.filter((row) => row.core !== core.has(row.id));
    if (!affected.length && mode !== "consolidate") continue;
    const path = root + "/" + collectionId(vaultId, scopeRows[0]!.scope) + "/MEMORY.md";
    const expectedVersion = physicalVersion(view, files, path);
    if (expectedVersion === undefined && mode !== "consolidate") {
      for (const row of affected) changes.push({ kind: "skipped", ref: memoryRef(row), reason: "core-file-changed" });
      continue;
    }
    for (const row of affected) {
      const pinned = core.has(row.id);
      edits.set(row.id, { ...(edits.get(row.id) ?? row), core: pinned });
      changes.push({
        kind: pinned ? "promoted" : "demoted",
        ref: memoryRef(row),
        reason: pinned ? "verified-and-reused" : "inactive-expired-or-unused",
      });
    }
    const pages = [...core.values()].flatMap((row) => {
      if (
        row.status !== "active" ||
        row.disputed ||
        (!row.confirmed && (evidence.get(row.id)?.size ?? 0) < 2) ||
        !safeKnowledgeText(row.statement) ||
        (row.validFrom && row.validFrom > nowIso) ||
        (row.validTo && row.validTo <= nowIso) ||
        physicalVersion(view, files, row.path) === undefined ||
        (row.sourceRefs.length && !evidence.has(row.id))
      )
        return [];
      return [memoryNavigation({ ...row, core: true }, memoryUse(view, row, now).recentSessions)];
    });
    const navigation = navigationProjection(pages);
    const previous = view.read(path)?.bytes.toString("utf8");
    if (expectedVersion === undefined) {
      if ((previous !== undefined || pages.length) && previous !== navigation.core) throw errors.versionConflict(path);
      continue;
    }
    if ((expectedVersion !== null || pages.length) && previous !== navigation.core)
      writes.push({ action: "write", path, expectedVersion, bytes: Buffer.from(navigation.core) });
  }
  return { changes, writes };
}
