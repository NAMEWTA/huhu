import {
  KNOWLEDGE_BASE,
  isKnowledgeWikiPath,
  KnowledgeAccessResource,
  KnowledgeSource,
  errors,
  type KnowledgeScope,
} from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { DEFAULT_MANAGED_ROOTS, readKnowledgeRecord } from "../knowledge/catalog.js";
import { scopeMatches } from "../knowledge/memory.js";
import { isCoreIndex } from "../knowledge/core-navigation.js";
import { hashKnowledgeBytes } from "../knowledge/normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeWriter } from "../knowledge/publication.js";
import { documentPolicy, knowledgeTextPath, unregisteredCopy } from "../knowledge/document-policy.js";
import { safeEvidenceText } from "../knowledge/evidence-filter.js";
import { vaultPurposeResolver } from "../knowledge/vault-purpose.js";
import { containsFingerprint, knowledgeIsolated, tombstones } from "../knowledge/tombstones.js";
import { SkillDraftRecord, skillDraftPrefix } from "../knowledge/skill-drafts.js";
import { PREFIX, readWikiRevision } from "./store.js";

const folded = (path: string) => path.normalize("NFC").toLowerCase();

export function knowledgeSyncPolicy(files: VaultFiles, writer: KnowledgeWriter, enabled: () => boolean) {
  return () => {
    const view = writer.snapshot();
    const active = enabled() && !knowledgeIsolated(view);
    const deletionEpoch = view.publication?.deletionEpoch ?? 0;
    const forgotten = tombstones(view);
    const authorities = view
      .entries(KNOWLEDGE_DIR + "/governance/resources/")
      .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
    const resources = new Map(authorities.map((resource) => [folded(resource.path), resource]));
    const purposes = vaultPurposeResolver(view, files);
    const sources = view
      .entries(KNOWLEDGE_DIR + "/records/sources/")
      .map((rel) => purposes.resolve(readKnowledgeRecord(view, rel, KnowledgeSource)!.data));
    const byId = new Map(sources.map((source) => [source.sourceId, source]));
    const permits = documentPolicy(view, authorities, byId);
    const checkedPages = new Set<KnowledgeAccessResource>();
    const currentPaths = new Map(
      Object.entries(
        JSON.parse(files.read(".huhu/notes/identities.json")?.bytes.toString("utf8") ?? "{}") as Record<string, string>,
      ).map(([rel, id]) => [id, rel]),
    );
    const byPath = new Map(
      sources.flatMap((source) =>
        source.locator.kind === "vault"
          ? [source.locator.path, currentPaths.get(source.sourceId) ?? source.locator.path].map(
              (rel) => [folded(rel), source] as const,
            )
          : [],
      ),
    );
    const forgottenPaths = new Set(forgotten.flatMap(({ paths }) => paths.map(folded)));
    const externalSources = new Set(forgotten.flatMap(({ sourcePaths }) => sourcePaths.map(folded)));
    const originals = new Map<string, string>();
    const authorizedSource = (id: string) => {
      const source = byId.get(id);
      if (
        !source ||
        source.locator.kind !== "vault" ||
        !source.permissions.export ||
        source.admittedHash !== source.contentHash
      )
        return false;
      const rel = currentPaths.get(id) ?? source.locator.path;
      const original = files.read(rel);
      if (!original || hashKnowledgeBytes(original.bytes) !== source.contentHash) return false;
      originals.set(rel, original.version);
      return !forgotten.some(
        (row) =>
          (row.sourceIds.includes(id) || row.sourcePaths.some((item) => folded(item) === folded(rel))) &&
          containsFingerprint(original.bytes.toString("utf8"), row.content),
      );
    };
    const authorizedWikiSource = (id: string, scope: KnowledgeScope) => {
      const source = byId.get(id);
      return (
        !!source?.permissions.wiki &&
        !!source.permissions.model &&
        scopeMatches(source.scope, scope) &&
        scopeMatches(scope, source.scope) &&
        authorizedSource(id)
      );
    };
    const roots = view.read(KNOWLEDGE_DIR + "/governance/managed-roots.json");
    const coreRoot = roots
      ? ((JSON.parse(roots.bytes.toString("utf8")) as Record<string, string>)["wiki"] ?? DEFAULT_MANAGED_ROOTS.wiki)
      : DEFAULT_MANAGED_ROOTS.wiki;
    const privatePaths = new Set([
      ...authorities.filter(({ id }) => id.startsWith("mem-")).map(({ path }) => folded(path)),
      ...view.entries(skillDraftPrefix).flatMap((rel) => {
        const draft = readKnowledgeRecord(view, rel, SkillDraftRecord)?.data;
        return draft ? [folded(draft.path)] : [];
      }),
      ...view
        .entries(coreRoot + "/")
        .filter((rel) => isCoreIndex(rel, coreRoot))
        .map(folded),
    ]);
    const known = (path: string) => {
      const key = folded(path);
      return (
        key.startsWith(KNOWLEDGE_BASE + "/") || resources.has(key) || forgottenPaths.has(key) || privatePaths.has(key)
      );
    };
    const historical = (id: string, hash: string) =>
      view.entries(PREFIX.revisions + id + "/").some((rel) => {
        if (!rel.endsWith(".json")) return false;
        const revision = readWikiRevision(view, id, rel.slice((PREFIX.revisions + id + "/").length, -5));
        if (
          !revision ||
          revision.renderedHash !== hash ||
          revision.override ||
          !revision.facts.length ||
          (revision.authoredEpoch !== undefined && revision.authoredEpoch !== deletionEpoch) ||
          revision.sourceIds.some((sourceId) => !authorizedWikiSource(sourceId, revision.scope)) ||
          revision.authoredScope?.some(({ id, scope }) => !authorizedWikiSource(id, scope)) ||
          forgotten.some((row) => containsFingerprint(revision.retained, row.content))
        )
          return false;
        return revision.facts.every(({ evidence }) =>
          evidence.every(({ sourceId, sourceRevision }) => byId.get(sourceId)?.sourceRevision === sourceRevision),
        );
      });
    return {
      known,
      inspect(path: string) {
        return (
          known(path) ||
          byPath.has(folded(path)) ||
          purposes.covers(path) ||
          externalSources.has(folded(path)) ||
          knowledgeTextPath.test(path)
        );
      },
      check(path: string, bytes: Uint8Array, direction: "outbound" | "inbound"): string | undefined {
        const key = folded(path);
        const text = Buffer.from(bytes).toString("utf8");
        const resource = resources.get(key);
        if (
          privatePaths.has(key) ||
          (key.startsWith(KNOWLEDGE_BASE + "/") && (!resource?.wiki || !isKnowledgeWikiPath(path)))
        )
          return "此本机派生文件没有 Git 导出凭据";
        if (knowledgeTextPath.test(path) && !safeEvidenceText(path + "\n" + text)) return "文本未通过同步内容核查";
        const marked =
          knowledgeTextPath.test(path) &&
          unregisteredCopy(
            path,
            text,
            forgotten,
            (target) => !known(target) && !byPath.has(folded(target)) && !purposes.covers(target),
          );
        if (resource || marked || forgottenPaths.has(key)) {
          const contentHash = hashKnowledgeBytes(bytes);
          if (
            !active ||
            !resource ||
            resource.state !== "admitted" ||
            !resource.purposes.includes("export") ||
            forgotten.some(
              ({ entities, paths, deletionEpoch }) =>
                (entities.includes(resource.id) || paths.some((item) => folded(item) === key)) &&
                (!resource.wiki || resource.wiki.deletionEpoch < deletionEpoch),
            ) ||
            (resource.wiki &&
              (resource.wiki.deletionEpoch !== deletionEpoch ||
                !resource.wiki.sources.every(({ id, scope }) => authorizedWikiSource(id, scope)))) ||
            !permits(resource, "export", () => true, false) ||
            (contentHash !== resource.contentHash &&
              !(direction === "outbound" && resource.wiki && historical(resource.id, contentHash)))
          ) {
            return direction === "outbound"
              ? "受管内容缺少当前导出许可或发布凭据"
              : "远端受管内容需要当前来源与发布凭据";
          }
          checkedPages.add(resource);
          return;
        }
        const source = byPath.get(key);
        if (!source && direction === "outbound" && purposes.covers(path)) return "目录策略下的原件缺少当前导出凭据";
        if (
          source &&
          (!active || !authorizedSource(source.sourceId) || hashKnowledgeBytes(bytes) !== source.contentHash)
        )
          return "原始来源未获准导出此修订";
        if (
          externalSources.has(key) &&
          forgotten.some(
            (row) => row.sourcePaths.some((item) => folded(item) === key) && containsFingerprint(text, row.content),
          )
        )
          return "该来源修订包含已遗忘片段";
      },
      assertCurrent() {
        if (
          writer.snapshot().commitSeq !== view.commitSeq ||
          active !== (enabled() && !knowledgeIsolated(view)) ||
          [...originals].some(([path, version]) => files.currentVersion(path) !== version) ||
          [...checkedPages].some((row) => !permits(row, "export", () => true, false))
        ) {
          throw errors.versionConflict("同步期间知识发布或用途已变化");
        }
      },
    };
  };
}
