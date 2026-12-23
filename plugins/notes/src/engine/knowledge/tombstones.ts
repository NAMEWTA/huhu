import {
  KnowledgeHash,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeRef,
  KnowledgeScope,
  KnowledgeSequence,
  KnowledgeVaultPath,
  decodeKnowledgeRef,
} from "@huhu/contracts";
import { z } from "zod";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

export const TOMBSTONES = KNOWLEDGE_DIR + "/governance/tombstones/";
export const RESTORE_ISOLATION = KNOWLEDGE_DIR + "/governance/restore-isolation.json";
const fragment = z.strictObject({
  sourceId: KnowledgeId,
  fragmentId: KnowledgeId,
  quoteHash: KnowledgeHash.optional(),
});
const fingerprint = z.strictObject({
  digest: KnowledgeHash,
  length: z.int().min(1).max(32_000),
  filter: z.int().nonnegative().max(0xffffffff),
});
export const MemoryTombstone = z.strictObject({
  id: KnowledgeId,
  scope: KnowledgeScope,
  deletionEpoch: KnowledgeSequence,
  at: KnowledgeInstant,
  entities: z.array(KnowledgeId),
  paths: z.array(KnowledgeVaultPath),
  refs: z.array(KnowledgeRef),
  fragments: z.array(fragment),
  sourceIds: z.array(KnowledgeId),
  sourcePaths: z.array(KnowledgeVaultPath),
  content: z.array(fingerprint),
});
export type MemoryTombstone = z.infer<typeof MemoryTombstone>;
export type ArtifactFingerprint = z.infer<typeof fingerprint>;

const canonical = (content: string) => content.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ");
const multiplier = 16777619;
function windowHash(text: string, length: number): number {
  let hash = 0;
  for (let index = 0; index < length; index++) hash = (Math.imul(hash, multiplier) + text.charCodeAt(index)) >>> 0;
  return hash;
}

export function contentFingerprint(content: string): ArtifactFingerprint | undefined {
  const value = canonical(content);
  return value && value.length <= 32_000
    ? { digest: hashKnowledgeBytes(value), length: value.length, filter: windowHash(value, value.length) }
    : undefined;
}

export function containsFingerprint(text: string, fingerprints: readonly ArtifactFingerprint[]): boolean {
  if (!fingerprints.length) return false;
  const content = canonical(text);
  const lengths = new Map<number, Map<number, Set<string>>>();
  for (const { digest, length, filter } of fingerprints) {
    const windows = lengths.get(length) ?? new Map<number, Set<string>>();
    const hashes = windows.get(filter) ?? new Set<string>();
    hashes.add(digest);
    windows.set(filter, hashes);
    lengths.set(length, windows);
  }
  for (const [length, windows] of lengths) {
    if (length > content.length) continue;
    let weight = 1;
    for (let index = 1; index < length; index++) weight = Math.imul(weight, multiplier);
    let hash = windowHash(content, length);
    const last = content.length - length;
    for (let cursor = 0; cursor <= last; cursor++) {
      const candidates = windows.get(hash);
      if (candidates?.has(hashKnowledgeBytes(content.slice(cursor, cursor + length)))) return true;
      if (cursor < last)
        hash =
          (Math.imul(hash - Math.imul(content.charCodeAt(cursor), weight), multiplier) +
            content.charCodeAt(cursor + length)) >>>
          0;
    }
  }
  return false;
}

export function tombstones(view: KnowledgeSnapshot): MemoryTombstone[] {
  return view
    .entries(TOMBSTONES)
    .map((path) => MemoryTombstone.parse(JSON.parse(view.read(path)!.bytes.toString("utf8"))));
}

export function deniesFragment(
  tombstone: MemoryTombstone,
  sourceId: string,
  fragmentId: string,
  quoteHash?: string,
): boolean {
  return tombstone.fragments.some(
    (fragment) =>
      fragment.sourceId === sourceId &&
      (fragment.fragmentId === fragmentId || (!!quoteHash && fragment.quoteHash === quoteHash)),
  );
}

export function deniesRef(tombstone: MemoryTombstone, ref: string): boolean {
  const parsed = KnowledgeRef.safeParse(ref);
  if (!parsed.success) return false;
  const { kind, id, fragmentId } = decodeKnowledgeRef(parsed.data);
  return (
    tombstone.entities.includes(id) ||
    tombstone.refs.includes(parsed.data) ||
    ((kind === "source" || kind === "evidence") &&
      fragmentId !== undefined &&
      deniesFragment(tombstone, id, fragmentId))
  );
}

export function deniesAdmission(view: KnowledgeSnapshot, statement: string, refs: readonly string[]) {
  return tombstones(view).some(
    (row) => containsFingerprint(statement, row.content) || refs.some((ref) => deniesRef(row, ref)),
  );
}

export function redactSource(view: KnowledgeSnapshot, sourceId: string, text: string, path?: string): string {
  const fingerprints = tombstones(view)
    .filter((row) => row.sourceIds.includes(sourceId) || (!!path && row.sourcePaths.includes(path)))
    .flatMap(({ content }) => content);
  if (!containsFingerprint(text, fingerprints)) return text;
  const lines = text.split("\n");
  const masked = lines
    .map((line) => (containsFingerprint(line, fingerprints) ? " ".repeat(Buffer.byteLength(line)) : line))
    .join("\n");
  // A cross-line phrase cannot be sent until a revision with individually admissible fragments exists.
  return masked === text || containsFingerprint(masked, fingerprints) ? "" : masked;
}

export function vaultSourceFragment(
  view: KnowledgeSnapshot,
  sourceId: string,
  revision: string,
  path: string,
  redacted: boolean,
) {
  const base = `frag-${hashKnowledgeBytes(JSON.stringify([sourceId, revision]))}`;
  const selectors = tombstones(view).filter(
    (row) => row.sourceIds.includes(sourceId) || row.sourcePaths.includes(path),
  );
  const suppressed = selectors.some((row) => deniesFragment(row, sourceId, base));
  if (!redacted && !suppressed) return base;
  return `frag-${hashKnowledgeBytes(JSON.stringify([sourceId, revision, selectors.map(({ id, deletionEpoch }) => [id, deletionEpoch])]))}`;
}

export function knowledgeIsolated(view: KnowledgeSnapshot): boolean {
  return view.read(RESTORE_ISOLATION) !== null;
}
