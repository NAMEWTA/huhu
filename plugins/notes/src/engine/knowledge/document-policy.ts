import path from "node:path/posix";
import { isDeepStrictEqual } from "node:util";
import {
  KnowledgeEvidence,
  KnowledgeRef,
  decodeKnowledgeRef,
  type KnowledgeAccessResource,
  type KnowledgeScope,
  type KnowledgeSource,
} from "@huhu/contracts";
import { parseFrontmatter, parseWikiLinks, stripCode } from "@huhu/vault";
import { GeneratedEnd, GeneratedStart } from "../../shared/wiki.js";
import { safeEvidenceText } from "./evidence-filter.js";
import { retainedFragment } from "./ingestion-store.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { evidencePrefix, KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";
import { containsFingerprint, deniesRef, knowledgeIsolated, tombstones, type MemoryTombstone } from "./tombstones.js";

type Purpose = keyof KnowledgeSource["permissions"];
type CheckLink = (target: string) => boolean;
const key = (value: string) => value.normalize("NFC").toLowerCase();
export const knowledgeTextPath = /\.(?:md|markdown|mdx|txt)$/iu;
const managedPartition = /(?:^|\/)wiki-[a-f0-9]{24}\/|(?:^|\/)skill-[a-f0-9]+\/skill\.md$/iu;

// One bounded set across guards. Membership means only that these exact bytes
// parsed as ordinary frontmatter without a documentPath. Never retain the YAML.
const ordinaryDigests = new Set<string>();
const maxOrdinaryDigests = 4096;

function markedFrontmatter(normalized: string, digest: string, linked?: CheckLink) {
  if (ordinaryDigests.has(digest)) return false;
  const { data, doc, errors } = parseFrontmatter(normalized);
  if (typeof data.documentPath === "string" && linked && !linked(data.documentPath)) return true;
  const marker = data.huhu as { kind?: string; id?: string } | undefined;
  if (["wiki", "memory", "skill-draft"].includes(marker?.kind ?? "") || /^(?:mem|wiki|skill)-/iu.test(marker?.id ?? ""))
    return true;
  if (/^(?:\s*(?:kind|id|name):\s*["']?(?:memory\b|wiki\b|mem-|skill-)|(?:memory|wiki):\s*$)/imu.test(normalized))
    return true;
  if (doc.yaml !== null && !errors.length && !("documentPath" in data)) {
    if (ordinaryDigests.size >= maxOrdinaryDigests) ordinaryDigests.delete(ordinaryDigests.values().next().value!);
    ordinaryDigests.add(digest);
  }
  return false;
}

/** A marker can require governance, never confer authority. Also catches copied or damaged frontmatter. */
function checkCopy(
  relative: string,
  text: string,
  deleted: readonly MemoryTombstone[],
  linked?: CheckLink,
  liveDigest?: string,
) {
  if (managedPartition.test(relative) || text.includes(GeneratedStart) || text.includes(GeneratedEnd)) return true;
  const normalized = text.normalize("NFKC");
  if (/huhu:\/\/knowledge\/(?:memory|wiki|evidence)\//iu.test(normalized)) return true;
  if (
    /^\uFEFF?---\s*$/mu.test(normalized) &&
    markedFrontmatter(normalized, liveDigest ?? hashKnowledgeBytes(text), linked)
  )
    return true;
  return deleted.some((row) => containsFingerprint(text, row.content));
}

// Only view.live supplies a digest alongside freshly read bytes. History and
// sync callers supply text alone and cannot select another document's digest.
export function unregisteredCopy(
  relative: string,
  text: string,
  deleted: readonly MemoryTombstone[],
  linked?: CheckLink,
) {
  return checkCopy(relative, text, deleted, linked);
}

export function allowOrdinaryFile(
  view: KnowledgeSnapshot,
  relative: string,
  deleted: readonly MemoryTombstone[],
  outbound = false,
  linked?: CheckLink,
  observe?: (relative: string, sha256: string) => void,
) {
  if (!knowledgeTextPath.test(relative)) return true;
  const file = view.live(relative);
  if (!file) return true;
  observe?.(relative, file.sha256);
  const text = file.bytes.toString("utf8");
  return (
    !checkCopy(relative, text, deleted, linked, file.sha256) && (!outbound || safeEvidenceText(relative + "\n" + text))
  );
}

export function policyLinkTargets(markdown: string) {
  const body = stripCode(markdown);
  const links = parseWikiLinks(body).map((link) => link.target);
  for (const match of body.matchAll(/\[[^\]\n]*\]\(\s*<?([^\s)>]+)/gu)) {
    if (!/^(?:https?:|mailto:|huhu:|#)/iu.test(match[1]!)) links.push(match[1]!.split("#")[0]!);
  }
  return links;
}

/** One publication, but fresh byte checks for each decision. No authorization is cached across requests. */
export function documentPolicy(
  view: KnowledgeSnapshot,
  resources: readonly KnowledgeAccessResource[],
  sources: ReadonlyMap<string, KnowledgeSource>,
  parsedTargets?: (id: string, hash: string) => readonly string[] | undefined,
) {
  const deleted = tombstones(view);
  const isolated = knowledgeIsolated(view);
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  const byPath = new Map(resources.map((resource) => [key(resource.path), resource]));
  const sourcePaths = new Map(
    [...sources.values()].flatMap((source) =>
      source.locator.kind === "vault" ? [[key(source.locator.path), source] as const] : [],
    ),
  );

  return (
    resource: KnowledgeAccessResource,
    purpose: Purpose,
    allowScope: (scope: KnowledgeScope) => boolean,
    owner: boolean,
    archive?: Uint8Array,
  ) => {
    const visited = new Set<string>();
    // Local review and history may inspect unpublished material. Other
    // purposes still require an explicit grant on the document itself.
    const localReview = owner && (purpose === "recall" || purpose === "evidence");
    const original = (source: KnowledgeSource) => {
      if (source.admittedHash !== source.contentHash || !source.permissions[purpose] || !allowScope(source.scope))
        return false;
      if (source.locator.kind !== "vault") return true;
      const file = view.live(source.locator.path);
      return (
        !!file &&
        file.sha256 === source.contentHash &&
        safeEvidenceText(source.locator.path + "\n" + file.bytes.toString("utf8"))
      );
    };
    const reference = (ref: KnowledgeRef): boolean => {
      if (deleted.some((row) => deniesRef(row, ref))) return false;
      const { id, kind, revision, fragmentId } = decodeKnowledgeRef(ref);
      if (kind === "memory" || kind === "wiki") {
        const target = byId.get(id);
        return !!target && target.revision === revision && page(target);
      }
      const record = kind === "evidence" && id.startsWith("evd-") ? view.read(evidencePrefix + id + ".json") : null;
      const edge = record && KnowledgeEvidence.parse(JSON.parse(record.bytes.toString("utf8")));
      if (edge && (edge.evidenceId !== id || edge.sourceRevision !== revision || edge.fragmentId !== fragmentId))
        return false;
      const source = sources.get(edge?.sourceId ?? id);
      // Only the owner may retain a local note reference that was never registered for distribution.
      if (!source)
        return localReview && kind === "source" && id.startsWith("note-") && /^r-[a-f0-9]{64}$/u.test(revision);
      if (source.sourceRevision !== revision || !original(source)) return false;
      if (kind === "evidence" && !source.permissions.evidence) return false;
      if (source.locator.kind !== "vault") return !!fragmentId && !!retainedFragment(view, source, fragmentId);
      return !edge || !!(source.permissions.wiki && source.permissions.model);
    };
    const page = (row: KnowledgeAccessResource): boolean => {
      if (row.state !== "admitted" || !allowScope(row.scope) || (!localReview && !row.purposes.includes(purpose)))
        return false;
      if (
        deleted.some(
          (item) =>
            (item.entities.includes(row.id) || item.paths.includes(row.path)) &&
            (!row.wiki || row.wiki.deletionEpoch < item.deletionEpoch),
        )
      )
        return false;
      if (visited.has(row.id)) return true;
      visited.add(row.id);
      if (row.wiki) {
        if (row.wiki.deletionEpoch !== view.publication?.deletionEpoch) return false;
        for (const binding of row.wiki.sources) {
          const source = sources.get(binding.id);
          if (
            !source ||
            source.locator.kind !== "vault" ||
            !isDeepStrictEqual(source.scope, binding.scope) ||
            !source.permissions.wiki ||
            !source.permissions.model ||
            !original(source)
          )
            return false;
        }
      }
      const historical = row === resource && archive;
      const bytes =
        historical ||
        (row.id.startsWith("mem-") && !row.purposes.length && owner
          ? view.read(KNOWLEDGE_DIR + "/records/memory-versions/" + row.id + "/" + row.revision + ".md")?.bytes
          : view.live(row.path)?.bytes);
      if (!bytes) return false;
      const hash = hashKnowledgeBytes(bytes);
      if (hash !== row.contentHash) {
        if (!historical) return false;
        const prefix = KNOWLEDGE_DIR + (row.wiki ? "/wiki/revisions/" : "/records/memory-versions/") + row.id + "/";
        if (
          !view.manifest.files.some(
            (file) =>
              file.logicalPath.startsWith(prefix) &&
              /^[-a-z0-9_]+\.md$/u.test(file.logicalPath.slice(prefix.length)) &&
              file.contentHash === hash,
          )
        )
          return false;
      }
      const text = Buffer.from(bytes).toString("utf8");
      if (!safeEvidenceText(row.path + "\n" + text) || deleted.some((item) => containsFingerprint(text, item.content)))
        return false;
      for (const match of text.matchAll(
        /huhu:\/\/knowledge\/[a-z]+\/[a-z0-9-]+\?revision=[a-zA-Z0-9._-]+(?:#fragment=[a-z0-9-]+)?/gu,
      )) {
        const parsed = KnowledgeRef.safeParse(match[0]);
        if (!parsed.success || !reference(parsed.data)) return false;
      }
      const links = parsedTargets?.(row.id, hash) ?? policyLinkTargets(parseFrontmatter(text).doc.body);
      for (const target of links) {
        const rel = decodeURIComponent(target);
        const paths = [rel, path.join(path.dirname(row.path), rel)];
        const candidates = paths.flatMap((value) => [key(value), key(value + ".md")]);
        const linked = candidates.map((name) => byPath.get(name)).filter((item) => item !== undefined);
        const originals = candidates.map((name) => sourcePaths.get(name)).filter((item) => item !== undefined);
        if (!linked.every(page) || !originals.every(original)) return false;
        if (!linked.length && !originals.length && (managedPartition.test(rel) || /\/_index\.md$/iu.test(row.path)))
          return false;
      }
      return true;
    };
    try {
      return !isolated && page(resource);
    } catch {
      return false;
    }
  };
}
