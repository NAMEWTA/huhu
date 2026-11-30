import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { KnowledgeAccessResource, KnowledgePolicy, KnowledgePurpose, KnowledgeRef, decodeKnowledgeRef, errors, type KnowledgeSource, type KnowledgeVaultPurposeRule } from "@huhu/contracts";
import { normalizeRelPath, protectedKindOf, resolveReadableAsset, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

export const knowledgePolicyPath = `${KNOWLEDGE_DIR}/governance/policy.json`;
export const initialKnowledgePolicy = { revision: "r0", grants: [], vaultRules: [], policyEpoch: 0, deletionEpoch: 0 } satisfies ReturnType<typeof KnowledgePolicy.parse>;
const memoryProvenance = z.object({ sourceRefs: z.array(KnowledgeRef) });

export function vaultPurposeRules(view: KnowledgeSnapshot): KnowledgeVaultPurposeRule[] {
  const file = view.read(knowledgePolicyPath);
  return file ? KnowledgePolicy.parse(JSON.parse(file.bytes.toString("utf8"))).vaultRules : [];
}

export function withinVaultPurposePath(relative: string, directory: string | null) {
  return directory === null || relative === directory || relative.startsWith(directory + "/");
}

export function eligibleVaultPurposePath(relative: string) {
  return !protectedKindOf(relative) && !relative.split("/").some((segment) => segment.startsWith("."));
}

function realVaultPath(files: VaultFiles, relative: string) {
  const resolved = resolveReadableAsset(files.root, relative);
  if (path.relative(realpathSync(files.root), resolved).split(path.sep).join("/") !== relative) throw errors.invalidInput("请选择 Vault 内的实际路径");
  return lstatSync(resolved);
}

export function validateVaultPurposeRule(files: VaultFiles, rule: KnowledgeVaultPurposeRule) {
  const relative = rule.path;
  if (relative === null) return;
  if (normalizeRelPath(relative) !== relative || !eligibleVaultPurposePath(relative) || !realVaultPath(files, relative).isDirectory()) {
    throw errors.invalidInput("请选择 Vault 内的普通目录");
  }
}

export function regularVaultPurposeFile(files: VaultFiles, relative: string) {
  try {
    const stat = realVaultPath(files, relative);
    return stat.isFile() && stat.nlink === 1;
  } catch {
    return false;
  }
}

export function vaultPurposeResolver(view: KnowledgeSnapshot, files: VaultFiles) {
  const rules = vaultPurposeRules(view).sort((a, b) => (b.path?.length ?? 0) - (a.path?.length ?? 0));
  const identities = rules.length
    ? new Map(Object.entries(JSON.parse(files.read(".huhu/notes/identities.json")?.bytes.toString("utf8") ?? "{}") as Record<string, string>).map(([relative, id]) => [id, relative]))
    : new Map<string, string>();
  const match = (relative: string) => (eligibleVaultPurposePath(relative) ? rules.filter(({ path }) => withinVaultPurposePath(relative, path)) : []);
  const permits = (matching: readonly KnowledgeVaultPurposeRule[], purpose: (typeof KnowledgePurpose.options)[number]) =>
    !matching.some((rule) => rule.permissions[purpose] === false) && matching.some((rule) => rule.permissions[purpose] === true);
  const checked = new Map<string, boolean>();
  return {
    rules,
    covers: (relative: string) => match(relative).length > 0,
    canObserve(relative: string) {
      const matching = match(relative);
      return KnowledgePurpose.options.some((purpose) => permits(matching, purpose));
    },
    inherited(source: KnowledgeSource) {
      if (source.locator.kind !== "vault" || source.admittedHash !== null) return;
      return match(identities.get(source.sourceId) ?? source.locator.path)[0];
    },
    current(source: KnowledgeSource) {
      if (source.locator.kind !== "vault" || source.admittedHash !== source.contentHash) return false;
      const relative = source.locator.path;
      const key = JSON.stringify([relative, source.contentHash]);
      const prior = checked.get(key);
      if (prior !== undefined) return prior;
      const stat = regularVaultPurposeFile(files, relative) && lstatSync(files.abs(relative), { throwIfNoEntry: false });
      const bytes = stat && stat.size <= 10 * 1024 * 1024 ? files.read(relative)?.bytes : undefined;
      const verified = !!bytes && hashKnowledgeBytes(bytes) === source.contentHash;
      checked.set(key, verified);
      return verified;
    },
    resolve(source: KnowledgeSource): KnowledgeSource {
      if (!rules.length || source.locator.kind !== "vault") return source;
      const relative = identities.get(source.sourceId) ?? source.locator.path;
      const matching = match(relative);
      const locator = { kind: "vault" as const, path: relative };
      if (source.admittedHash !== null) return relative === source.locator.path ? source : { ...source, locator };
      if (!matching.length) return source;
      const permissions = Object.fromEntries(KnowledgePurpose.options.map((purpose) => [purpose, permits(matching, purpose)]));
      const admittedHash = Object.values(permissions).some(Boolean) && regularVaultPurposeFile(files, relative) ? source.contentHash : null;
      return { ...source, locator, scope: matching.find((rule) => rule.scope !== undefined)?.scope ?? source.scope, permissions, admittedHash };
    },
  };
}

export function memoryVaultPurposes(view: KnowledgeSnapshot, policy: ReturnType<typeof vaultPurposeResolver>, sources: ReadonlyMap<string, KnowledgeSource>, memoryId: string) {
  const record = view.read(`${KNOWLEDGE_DIR}/records/memory/${memoryId}.json`);
  const refs = record ? memoryProvenance.parse(JSON.parse(record.bytes.toString("utf8"))).sourceRefs : [];
  const proofs = refs
    .flatMap<{ id: string; revision?: string | undefined }>((ref) => {
      const { id, revision, kind } = decodeKnowledgeRef(ref);
      if (kind !== "wiki") return [{ id, revision }];
      const page = view.read(`${KNOWLEDGE_DIR}/governance/resources/${id}.json`);
      const resource = page && KnowledgeAccessResource.parse(JSON.parse(page.bytes.toString("utf8")));
      return resource?.wiki?.sources.map((source) => ({ id: source.id, revision: undefined })) ?? [];
    })
    .flatMap(({ id, revision }) => {
      const source = sources.get(id);
      if (source?.locator.kind !== "vault" || !policy.covers(source.locator.path)) return [];
      return [{ current: (!revision || source.sourceRevision === revision) && policy.current(source), permissions: source.permissions }];
    });
  return (purpose: (typeof KnowledgePurpose.options)[number]) => proofs.every((proof) => proof.current && proof.permissions[purpose] === true);
}
