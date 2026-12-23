import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  archiveSegments,
  KNOWLEDGE_BASE,
  KNOWLEDGE_ROOTS,
  KnowledgeAccessResource,
  KnowledgePublication,
  KnowledgePublicationManifest,
  KnowledgeSource,
  errors,
} from "@huhu/contracts";
import { OperationLog, replaceBody, type VaultFiles } from "@huhu/vault";
import { GeneratedEnd, GeneratedStart, generatedBlocks } from "../../shared/wiki.js";
import { readKnowledgeRecord } from "./catalog.js";
import { isCoreIndex, pruneCoreReferences } from "./core-navigation.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { allowOrdinaryFile, documentPolicy } from "./document-policy.js";
import { safeEvidenceText } from "./evidence-filter.js";
import { knowledgePolicyPath, vaultPurposeResolver } from "./vault-purpose.js";
import { KNOWLEDGE_DIR, KnowledgeWriter, PUBLICATION_PATH } from "./publication.js";
import {
  RESTORE_ISOLATION,
  TOMBSTONES,
  containsFingerprint,
  deniesRef,
  knowledgeIsolated,
  tombstones,
  type MemoryTombstone,
} from "./tombstones.js";

const rootsPath = KNOWLEDGE_DIR + "/governance/managed-roots.json";
const resources = KNOWLEDGE_DIR + "/governance/resources/";
const sourcePrefix = KNOWLEDGE_DIR + "/records/sources/";
const versions = ".huhu/history/managed-versions/";
const credentials = ".huhu/module-credentials/" + hashKnowledgeBytes(JSON.stringify(["knowledge-model"])) + ".json";
const operations = ".huhu/operations";
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value) + "\n");
const matchPath = (path: string, root: string) => path === root || path.startsWith(root + "/");
const folded = (value: string) => value.normalize("NFC").toLowerCase();
const samePath = (left: string, right: string) => folded(left) === folded(right);
const json = (data: Uint8Array): unknown => JSON.parse(Buffer.from(data).toString("utf8"));

function writeStaged(root: string, relative: string, value: Uint8Array) {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  writeFileSync(target, value, { mode: 0o600 });
}

function affected(value: unknown, selectors: readonly MemoryTombstone[]): boolean {
  if (typeof value === "string")
    return selectors.some(
      (row) =>
        row.entities.includes(value) ||
        row.paths.includes(value) ||
        deniesRef(row, value) ||
        containsFingerprint(value, row.content),
    );
  if (Array.isArray(value)) return value.some((row) => affected(row, selectors));
  return value !== null && typeof value === "object" && Object.values(value).some((row) => affected(row, selectors));
}

export function knowledgePackageSelection(
  files: VaultFiles,
  writer: KnowledgeWriter,
  backup: boolean,
  portableDefinitions?: ReadonlySet<string>,
) {
  const view = writer.snapshot();
  const deleted = tombstones(view);
  const authorities = view
    .entries(resources)
    .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
  const purposes = vaultPurposeResolver(view, files);
  const sources = view
    .entries(sourcePrefix)
    .map((rel) => purposes.resolve(readKnowledgeRecord(view, rel, KnowledgeSource)!.data));
  const bySourceId = new Map(sources.map((source) => [source.sourceId, source]));
  const permits = documentPolicy(view, authorities, bySourceId);
  const byPath = new Map(authorities.map((row) => [folded(row.path), row]));
  const pathSources = sources.flatMap((source) =>
    source.locator.kind === "vault" ? [[folded(source.locator.path), source] as const] : [],
  );
  const bySourcePath = new Map(pathSources);
  const rootsValue = view.read(rootsPath);
  const managed = rootsValue ? (json(rootsValue.bytes) as Record<string, string>) : {};
  const roots = [...Object.values(managed), ...Object.values(KNOWLEDGE_ROOTS)].map(folded);
  const captured = new Map(view.manifest.files.map(({ path, contentHash }) => [path, contentHash]));
  if (view.publication) {
    captured.set(view.publication.manifest.path, view.publication.manifest.contentHash);
    for (const relative of [PUBLICATION_PATH, `${KNOWLEDGE_DIR}/commits/${view.commitSeq}.json`]) {
      const file = files.read(relative);
      if (!file) throw errors.versionConflict(String(view.commitSeq));
      captured.set(relative, hashKnowledgeBytes(file.bytes));
    }
  }
  const included = new Map<string, string>();
  const includeFile = (path: string) => {
    const key = folded(path);
    if (
      key === credentials ||
      key.startsWith(operations + "/") ||
      key.startsWith(".huhu/automations/periodic-occurrences/")
    )
      return false;
    if (
      !backup &&
      (key.startsWith(".huhu/drafts/") ||
        (key.startsWith(".huhu/module-credentials/") && !portableDefinitions?.has(path)))
    )
      return false;
    if (matchPath(key, KNOWLEDGE_DIR) || matchPath(key, KNOWLEDGE_ROOTS.evidence)) return backup && captured.has(path);
    if (matchPath(key, KNOWLEDGE_BASE) && !matchPath(key, KNOWLEDGE_ROOTS.wiki)) return false;
    if (key.startsWith(versions)) {
      const id = key.slice(versions.length).split("/")[0]!;
      return (
        backup &&
        authorities.some((row) => row.id === id && row.state === "admitted") &&
        !deleted.some(({ entities }) => entities.includes(id))
      );
    }
    const resource = byPath.get(key);
    const preservedManual =
      backup && resource?.state === "withdrawn" && resource.wiki && resource.revision.startsWith("r-redacted-");
    const forbidden = deleted.some(
      (row) =>
        row.paths.some((p) => samePath(path, p)) &&
        (!resource?.wiki || resource.wiki.deletionEpoch < row.deletionEpoch),
    );
    if (forbidden) return false;
    if (backup && managed.wiki && isCoreIndex(path, managed.wiki)) {
      const file = view.read(path);
      if (!file) return false;
      included.set(path, hashKnowledgeBytes(file.bytes));
      return true;
    }
    if (resource || roots.some((root) => matchPath(key, root))) {
      if (
        !resource ||
        (!preservedManual && resource.state !== "admitted") ||
        (!backup && (knowledgeIsolated(view) || !resource.purposes.includes("export")))
      )
        return false;
      if (!backup && !permits(resource, "export", () => true, false)) return false;
    }
    const source = bySourcePath.get(key);
    if (!backup && !resource && !source && purposes.covers(path)) return false;
    const shareLink = (target: string) =>
      !byPath.has(folded(target)) &&
      !bySourcePath.has(folded(target)) &&
      !purposes.covers(target) &&
      !roots.some((root) => matchPath(folded(target), root));
    const original = source || deleted.some((item) => item.sourcePaths.some((rel) => samePath(rel, path)));
    if (
      !resource &&
      (!key.startsWith(".huhu/") || archiveSegments(path)) &&
      (!backup || !original) &&
      !allowOrdinaryFile(view, path, deleted, !backup, backup ? undefined : shareLink)
    )
      return false;
    if (
      !backup &&
      ((source && (source.admittedHash !== source.contentHash || !source.permissions.export)) ||
        deleted.some(
          (row) =>
            row.sourcePaths.some((p) => samePath(path, p)) || (source && row.sourceIds.includes(source.sourceId)),
        ))
    )
      return false;
    if (resource || source) {
      const current = files.read(path);
      if (!current) return false;
      const hash = hashKnowledgeBytes(current.bytes);
      if ((!backup || resource) && hash !== (resource?.contentHash ?? source?.contentHash)) return false;
      included.set(path, hash);
    }
    return true;
  };
  return {
    includeFile,
    verifyFiles(written: ReadonlyMap<string, string>) {
      if (view.commitSeq !== writer.snapshot().commitSeq) throw errors.versionConflict(String(view.commitSeq));
      for (const [relative, hash] of included) {
        const page = byPath.get(folded(relative));
        if (written.get(relative) !== hash || (!backup && page && !permits(page, "export", () => true, false)))
          throw errors.versionConflict(String(view.commitSeq));
      }
      if (backup)
        for (const [relative, hash] of captured) {
          if (
            (relative.startsWith(KNOWLEDGE_DIR + "/") || relative.startsWith(KNOWLEDGE_ROOTS.evidence + "/")) &&
            written.get(relative) !== hash
          )
            throw errors.versionConflict(String(view.commitSeq));
        }
    },
  };
}

export function prepareKnowledgeRestore(staged: VaultFiles, live: KnowledgeWriter | undefined, sameVault: boolean) {
  const stagedWriter = new KnowledgeWriter(staged, new OperationLog(staged, staged.abs(".huhu/operations")));
  const incoming = stagedWriter.snapshot();
  const local = live?.snapshot();
  if (!incoming.publication && (!sameVault || !local?.publication)) return;
  const received = tombstones(incoming);
  const current = sameVault && local ? tombstones(local) : [];
  const merged = new Map(received.map((row) => [row.id, row]));
  // An incoming epoch alone cannot replace a local deletion decision.
  for (const row of current) merged.set(row.id, row);
  const selectors = [...merged.values()];
  const deletionEpoch = Math.max(
    incoming.publication?.deletionEpoch ?? 0,
    sameVault ? (local?.publication?.deletionEpoch ?? 0) : 0,
    ...selectors.map((row) => row.deletionEpoch),
  );
  const isolated =
    !sameVault ||
    !local?.publication ||
    knowledgeIsolated(incoming) ||
    current.some(
      (row) => !received.some((prior) => prior.id === row.id && JSON.stringify(prior) === JSON.stringify(row)),
    );
  const policyEpoch = Math.max(local?.publication?.policyEpoch ?? 0, incoming.publication?.policyEpoch ?? 0) + 1;
  const commitSeq = Math.max(incoming.commitSeq, sameVault ? (local?.commitSeq ?? 0) : 0) + 1;
  const opId = "knowledge-" + randomUUID();
  const generation = KNOWLEDGE_DIR + "/generations/" + opId;
  const dir = mkdtempSync(path.join(staged.root, ".knowledge-restore-"));
  const storedRoots = incoming.read(rootsPath);
  const coreRoot = (storedRoots && (json(storedRoots.bytes) as Record<string, string>)["wiki"]) || KNOWLEDGE_ROOTS.wiki;
  const deniedCoreIds = new Set(selectors.flatMap(({ entities }) => entities));
  const output = new Map<string, KnowledgePublicationManifest["files"][number]>();
  const add = (logicalPath: string, file: Uint8Array) => {
    const relative = logicalPath.startsWith(KNOWLEDGE_DIR + "/")
      ? generation + logicalPath.slice(KNOWLEDGE_DIR.length)
      : logicalPath;
    writeStaged(logicalPath === relative ? staged.root : dir, relative, file);
    output.set(logicalPath, { logicalPath, path: relative, contentHash: hashKnowledgeBytes(file) });
  };
  try {
    for (const { logicalPath: relative } of incoming.manifest.files) {
      if (relative === knowledgePolicyPath || relative === RESTORE_ISOLATION || relative.startsWith(TOMBSTONES))
        continue;
      const internal = relative.startsWith(KNOWLEDGE_DIR + "/");
      const currentFile = internal ? incoming.read(relative) : staged.read(relative);
      if (!currentFile) continue;
      if (relative.startsWith(sourcePrefix)) {
        const source = KnowledgeSource.parse(json(currentFile.bytes));
        add(relative, bytes({ ...source, admittedHash: null, permissions: {} }));
        continue;
      }
      if (!internal && isCoreIndex(relative, coreRoot)) {
        const kept = pruneCoreReferences(currentFile.bytes.toString("utf8"), deniedCoreIds);
        if (safeEvidenceText(kept) && !affected(kept, selectors)) add(relative, Buffer.from(kept));
        else rmSync(staged.abs(relative), { force: true });
        continue;
      }
      const typed = relative.endsWith(".json") ? json(currentFile.bytes) : currentFile.bytes.toString("utf8");
      const covered = selectors.some(
        (row) =>
          row.paths.includes(relative) ||
          relative.split("/").some((part) => row.entities.includes(part.replace(/\.json$/, ""))),
      );
      const match = !relative.startsWith(KNOWLEDGE_DIR + "/governance/") && (covered || affected(typed, selectors));
      if (match) {
        if (!internal) {
          const text = currentFile.bytes.toString("utf8");
          const blocks = generatedBlocks(text);
          const kept =
            blocks &&
            replaceBody(text, blocks.before + GeneratedStart + "\n本页等待重新编译。\n" + GeneratedEnd + blocks.after);
          if (kept && safeEvidenceText(kept) && !affected(kept, selectors)) add(relative, Buffer.from(kept));
          else rmSync(staged.abs(relative), { force: true });
        }
        continue;
      }
      add(relative, currentFile.bytes);
    }
    for (const row of selectors) {
      for (const relative of row.paths) {
        if (output.has(relative) || !staged.exists(relative)) continue;
        const entry = lstatSync(staged.abs(relative), { throwIfNoEntry: false });
        if (entry?.isFile()) rmSync(staged.abs(relative));
      }
      add(TOMBSTONES + row.id + ".json", bytes(row));
    }
    for (const relative of [credentials, operations]) rmSync(staged.abs(relative), { recursive: true, force: true });
    const managed = staged.abs(versions.replace(/\/$/, ""));
    if (existsSync(managed))
      for (const entry of readdirSync(managed, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (selectors.some((row) => row.entities.includes(entry.name)))
          rmSync(path.join(managed, entry.name), { recursive: true, force: true });
      }
    add(
      knowledgePolicyPath,
      bytes({ revision: `r${commitSeq}`, grants: [], vaultRules: [], policyEpoch, deletionEpoch }),
    );
    if (isolated)
      add(
        RESTORE_ISOLATION,
        bytes({ at: new Date().toISOString(), reason: "无法证明旧备份包含此后全部删除记录。请核对后重新授权。" }),
      );
    const manifest = bytes(
      KnowledgePublicationManifest.parse({
        commitSeq,
        files: [...output.values()],
        collections: incoming.manifest.collections,
      }),
    );
    const manifestPath = generation + "/manifest.json";
    writeStaged(dir, manifestPath, manifest);
    const publication = bytes(
      KnowledgePublication.parse({
        formatVersion: 1,
        commitSeq,
        previousCommitSeq: incoming.publication?.commitSeq ?? null,
        opId,
        policyEpoch,
        deletionEpoch,
        manifest: { path: manifestPath, contentHash: hashKnowledgeBytes(manifest) },
        publishedAt: new Date().toISOString(),
      }),
    );
    writeStaged(dir, PUBLICATION_PATH, publication);
    writeStaged(
      dir,
      `${KNOWLEDGE_DIR}/commits/${commitSeq}.json`,
      bytes({ commitSeq, opId, publicationHash: hashKnowledgeBytes(publication) }),
    );
    rmSync(staged.abs(KNOWLEDGE_DIR), { recursive: true, force: true });
    mkdirSync(path.dirname(staged.abs(KNOWLEDGE_DIR)), { recursive: true, mode: 0o700 });
    renameSync(path.join(dir, KNOWLEDGE_DIR), staged.abs(KNOWLEDGE_DIR));
    return {
      state: isolated ? ("isolated" as const) : ("merged" as const),
      deletionEpoch,
      ...(isolated && { warning: "无法证明旧备份包含此后全部删除记录。已隔离受管内容，需重新授权。" }),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
