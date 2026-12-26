import { lstatSync } from "node:fs";
import {
  KNOWLEDGE_BASE,
  KNOWLEDGE_CAPABILITY_CONTRACTS,
  KnowledgeAccessResource,
  KnowledgePolicy,
  KnowledgeSource,
  KnowledgePurpose,
  errors,
  type KnowledgeAccessResource as AccessResource,
  type KnowledgeScope,
} from "@huhu/contracts";
import {
  bindCapability,
  defineCapabilityDescriptor,
  durableExternal,
  publishKnowledgeSearchRules,
  type CapabilityContext,
  type HuhuApi,
  type KnowledgeAccessState,
  type KnowledgePathRule,
} from "@huhu/kernel";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { DEFAULT_MANAGED_ROOTS, type KnowledgeCatalog, knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { isCoreIndex, pruneCoreReferences } from "./core-navigation.js";
import { allowOrdinaryFile, documentPolicy, unregisteredCopy } from "./document-policy.js";
import { residentTargets } from "./lexical.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { containsFingerprint, knowledgeIsolated, RESTORE_ISOLATION, tombstones } from "./tombstones.js";
import { KNOWLEDGE_DIR, KnowledgeWriter, publicationPending, type KnowledgeSnapshot } from "./publication.js";
import {
  initialKnowledgePolicy,
  knowledgePolicyPath,
  validateVaultPurposeRule,
  vaultPurposeResolver,
  withinVaultPurposePath,
} from "./vault-purpose.js";

const RESOURCE_PREFIX = `${KNOWLEDGE_DIR}/governance/resources/`;
const ROOTS_PATH = `${KNOWLEDGE_DIR}/governance/managed-roots.json`;
const Roots = z.record(z.string(), z.string());

export function knowledgeAccessResourceStep(record: AccessResource, view: KnowledgeSnapshot) {
  const data = KnowledgeAccessResource.parse(record);
  const rel = `${RESOURCE_PREFIX}${data.id}.json`;
  return knowledgeRecordStep(rel, data, view.read(rel)?.version ?? null);
}

/** Current path authority alone cannot authorize dependencies removed in a newer edition. */
export function permitsArchive(
  ctx: CapabilityContext,
  catalog: KnowledgeCatalog,
  view: KnowledgeSnapshot,
  id: string,
  bytes: Uint8Array,
) {
  const gate = ctx.currentKnowledge?.();
  const owner = ctx.caller === "desktop";
  const authorities = view
    .entries(RESOURCE_PREFIX)
    .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
  const resource = authorities.find((row) => row.id === id);
  if (!resource || (!owner && !gate?.allowPath(resource.path, "recall"))) return false;
  const sources = new Map(catalog.sources(view).map((source) => [source.sourceId, source] as const));
  const permits = documentPolicy(view, authorities, sources);
  return permits(resource, "recall", (scope) => owner || gate?.allowScope(scope, "recall") === true, owner, bytes);
}

/** Local Markdown may reference only currently readable documents, including their transitive sources. */
export function localDocumentReader(catalog: KnowledgeCatalog, view: KnowledgeSnapshot) {
  const resources = view
    .entries(RESOURCE_PREFIX)
    .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
  const byId = new Map(resources.map((row) => [row.id, row]));
  const permits = documentPolicy(
    view,
    resources,
    new Map(catalog.sources(view).map((source) => [source.sourceId, source])),
  );
  return (id: string) => {
    const resource = byId.get(id);
    return !!resource && permits(resource, "recall", () => true, true);
  };
}

export function knowledgeAccessState(
  files: VaultFiles,
  writer: KnowledgeWriter,
  notesEnabled: boolean,
): KnowledgeAccessState {
  const authority = writer.authoritySnapshot();
  const pending: KnowledgePathRule[] = writer
    .pendingPaths()
    .map((path) => ({ path, scope: {}, purposes: [], state: "pending" }));
  if (authority.kind === "unpublished") {
    if (files.exists(`${KNOWLEDGE_DIR}/commits`)) throw errors.notFound("知识发布凭据不可用");
    let empty: KnowledgeSnapshot | undefined;
    return {
      active: pending.length > 0 || files.exists(KNOWLEDGE_BASE),
      available: true,
      roots: [],
      paths: pending,
      grants: [],
      allowUnregistered: (path, linked, observe) =>
        allowOrdinaryFile((empty ??= authority.emptyView()), path, [], false, linked, observe),
    };
  }
  const view = authority.view;
  if (!view.publication) throw publicationPending();
  const forgotten = tombstones(view);
  const isolated = knowledgeIsolated(view);
  const roots = Object.values(readKnowledgeRecord(view, ROOTS_PATH, Roots)?.data ?? {});
  const policy = readKnowledgeRecord(view, knowledgePolicyPath, KnowledgePolicy)?.data ?? initialKnowledgePolicy;
  const authorities = view
    .entries(RESOURCE_PREFIX)
    .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
  const purposes = vaultPurposeResolver(view, files);
  const sourceRecords = view
    .entries(`${KNOWLEDGE_DIR}/records/sources/`)
    .map((rel) => readKnowledgeRecord(view, rel, KnowledgeSource)!.data);
  const sources = sourceRecords.map(purposes.resolve);
  const sourceById = new Map(sources.map((source) => [source.sourceId, source]));
  const identities = z
    .record(z.string(), z.string())
    .parse(JSON.parse(files.read(".huhu/notes/identities.json")?.bytes.toString("utf8") ?? "{}"));
  const permits = documentPolicy(view, authorities, sourceById, (id, hash) => residentTargets(files, id, hash));
  const pathsById = new Map(Object.entries(identities).map(([rel, id]) => [id, rel]));
  const verified =
    (relative: string, contentHash: string): NonNullable<KnowledgePathRule["current"]> =>
    (observe) => {
      const stat = lstatSync(files.abs(relative), { throwIfNoEntry: false });
      if (!stat?.isFile() || stat.nlink !== 1 || stat.size > 10 * 1024 * 1024) return false;
      const file = files.read(relative, "sha256");
      if (!file || file.sha256 !== contentHash) return false;
      observe?.(relative, file.sha256);
      return true;
    };
  const memoryState = z.object({
    id: z.string(),
    revision: z.string(),
    path: z.string(),
    contentHash: z.string(),
    status: z.string(),
    locked: z.boolean().optional(),
    confirmed: z.boolean(),
  });
  const asRule = (r: AccessResource, relative = r.path): KnowledgePathRule => {
    const deleted = forgotten.some(
      ({ entities, paths, deletionEpoch }) =>
        (entities.includes(r.id) || paths.includes(relative)) && (!r.wiki || r.wiki.deletionEpoch < deletionEpoch),
    );
    const live = !isolated && !deleted && relative === r.path;
    const memory = r.id.startsWith("mem-")
      ? readKnowledgeRecord(view, KNOWLEDGE_DIR + "/records/memory/" + r.id + ".json", memoryState)?.data
      : undefined;
    return {
      path: relative,
      id: r.id,
      scope: r.scope,
      purposes: r.purposes,
      revision: r.revision,
      forgettable: () => {
        if (
          !notesEnabled ||
          !live ||
          !memory ||
          memory.id !== r.id ||
          memory.revision !== r.revision ||
          memory.path !== relative ||
          memory.contentHash !== r.contentHash
        )
          return false;
        if (r.state !== "admitted" && !(r.state === "withdrawn" && memory.status === "deleted")) return false;
        try {
          const file = view.live(relative);
          if (file && (memory.status !== "active" || file.sha256 !== r.contentHash)) return false;
          const archived = view.read(KNOWLEDGE_DIR + "/records/memory-versions/" + r.id + "/" + r.revision + ".md");
          return !!archived && hashKnowledgeBytes(archived.bytes) === r.contentHash;
        } catch {
          return false;
        }
      },
      permits: (purpose, allowScope, owner) => permits(r, purpose, allowScope, owner),
      ...(live &&
        r.wiki?.editable && {
          confirmsDraft: (version: string) => {
            const file = view.live(relative);
            if (file?.version !== version || file.sha256 === r.contentHash) return false;
            const accepted = view.read(`${KNOWLEDGE_DIR}/wiki/revisions/${r.id}/${r.revision}.md`);
            return (
              !!accepted &&
              hashKnowledgeBytes(accepted.bytes) === r.contentHash &&
              permits(r, "recall", () => true, true, accepted.bytes)
            );
          },
        }),
      state: notesEnabled && live && (!r.id.startsWith("mem-") || memory) ? r.state : "withdrawn",
      current:
        memory?.status === "candidate" || memory?.status === "superseded"
          ? () => {
              const revision = view.read(KNOWLEDGE_DIR + "/records/memory-versions/" + r.id + "/" + r.revision + ".md");
              return !files.exists(relative) && !!revision && hashKnowledgeBytes(revision.bytes) === r.contentHash;
            }
          : verified(relative, r.contentHash),
      ...((r.wiki?.editable || (memory?.status === "active" && memory.confirmed && !memory.locked)) && {
        ownerEditable: true,
      }),
    };
  };
  const paths = [
    ...pending,
    ...authorities.flatMap((r) => {
      const current = pathsById.get(r.id);
      return [asRule(r), ...(current && current !== r.path ? [asRule(r, current)] : [])];
    }),
  ];
  const ids = new Set(authorities.map(({ id }) => id));
  const externalRestricted = (id: string | undefined, relative: string) => {
    const relevant = forgotten.filter(
      (row) => (!!id && row.sourceIds.includes(id)) || row.sourcePaths.includes(relative),
    );
    return () => {
      if (!relevant.length) return false;
      const stat = lstatSync(files.abs(relative), { throwIfNoEntry: false });
      if (!stat?.isFile() || stat.size > 512_000) return true;
      const bytes = files.read(relative)?.bytes;
      return (
        !bytes ||
        containsFingerprint(
          bytes.toString("utf8"),
          relevant.flatMap(({ content }) => content),
        )
      );
    };
  };
  for (const record of sourceRecords) {
    const source = sourceById.get(record.sourceId)!;
    if (source.locator.kind !== "vault" || ids.has(source.sourceId)) continue;
    const relative = pathsById.get(source.sourceId) ?? source.locator.path;
    const registered = record.locator.kind === "vault" ? record.locator.path : source.locator.path;
    for (const filename of new Set([relative, registered])) {
      paths.push({
        path: filename,
        id: source.sourceId,
        scope: source.scope,
        state: notesEnabled ? "admitted" : "withdrawn",
        ownerEditable: !isolated,
        externalRestricted: isolated ? () => true : externalRestricted(source.sourceId, filename),
        revision: source.sourceRevision,
        permits: (purpose, _scope, owner) => allowOrdinaryFile(view, filename, [], !owner || purpose === "export"),
        purposes:
          filename === relative && source.admittedHash === source.contentHash
            ? KnowledgePurpose.options.filter((purpose) => source.permissions[purpose])
            : [],
        current: verified(filename, source.admittedHash ?? source.contentHash),
      });
    }
  }
  for (const relative of new Set(forgotten.flatMap(({ sourcePaths }) => sourcePaths))) {
    if (paths.some((rule) => rule.path === relative)) continue;
    paths.push({
      path: relative,
      scope: {},
      purposes: [],
      state: "admitted",
      externalRestricted: externalRestricted(undefined, relative),
    });
  }
  for (const relative of new Set(forgotten.flatMap(({ paths }) => paths))) {
    if (paths.some((rule) => rule.path === relative)) continue;
    paths.push({ path: relative, scope: {}, purposes: [], state: "withdrawn" });
  }
  return publishKnowledgeSearchRules({
    active: true,
    available: true,
    revision: view.commitSeq,
    allowUnregistered: (path, linked, observe) => allowOrdinaryFile(view, path, forgotten, false, linked, observe),
    policyEpoch: view.publication.policyEpoch,
    deletionEpoch: view.publication.deletionEpoch,
    roots: notesEnabled ? roots : [...new Set([...roots, ...Object.values(DEFAULT_MANAGED_ROOTS)])],
    paths,
    grants: notesEnabled && !isolated ? policy.grants : [],
    sourceDirectories: purposes.rules.map(({ path }) => path),
    scopedSources: sources
      .filter(({ locator }) => locator.kind !== "vault")
      .map((source) => ({
        id: source.sourceId,
        scope: source.scope,
        purposes:
          notesEnabled && !isolated && source.admittedHash === source.contentHash
            ? KnowledgePurpose.options.filter((purpose) => source.permissions[purpose])
            : [],
      })),
  });
}

const base = { plugin: "notes", exposable: false, defaultExposed: false, desktopOnly: true } as const;
const read = defineCapabilityDescriptor({
  ...base,
  name: "knowledge.policy.read",
  scope: "read",
  risk: "high",
  title: "读取知识授权策略",
  description: "读取当前 Vault 的知识用途与主体授权。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.policy.read"],
});
const update = defineCapabilityDescriptor({
  ...base,
  name: "knowledge.policy.update",
  scope: "write",
  risk: "high",
  ...durableExternal,
  title: "更新知识授权策略",
  description: "按同一修订号保存知识主体授权或 Vault 来源用途。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.policy.update"],
});
const restoreStatus = defineCapabilityDescriptor({
  ...base,
  name: "knowledge.restore.status",
  scope: "read",
  risk: "normal",
  title: "查看恢复治理状态",
  description: "显示恢复的知识是否还需要核对删除记录。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.restore.status"],
});
const approveRestore = defineCapabilityDescriptor({
  ...base,
  name: "knowledge.restore.approve",
  scope: "write",
  risk: "high",
  ...durableExternal,
  title: "确认恢复的知识治理",
  description: "按删除代次解除恢复隔离，保留已知墓碑，来源用途与主体授权仍单独设置。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.restore.approve"],
});
export const knowledgePolicyDescriptors = [read, update, restoreStatus, approveRestore];

export function registerKnowledgePolicy(
  api: HuhuApi,
  writer: KnowledgeWriter,
  refreshSources: () => Promise<void>,
): void {
  api.defineCapability(
    bindCapability(restoreStatus, () => {
      const view = writer.snapshot();
      return { isolated: knowledgeIsolated(view), deletionEpoch: view.publication?.deletionEpoch ?? 0 };
    }),
  );
  api.defineCapability(
    bindCapability(approveRestore, async (ctx, input) => {
      const view = writer.snapshot();
      const deletionEpoch = view.publication?.deletionEpoch ?? 0;
      if (deletionEpoch !== input.expectedDeletionEpoch) throw errors.versionConflict(String(deletionEpoch));
      if (!knowledgeIsolated(view))
        return {
          operationId: ctx.parentOperationId ?? ctx.requestId,
          state: "committed" as const,
          commitSeq: view.commitSeq,
        };
      const policyEpoch = (view.publication?.policyEpoch ?? 0) + 1;
      const policy = readKnowledgeRecord(view, knowledgePolicyPath, KnowledgePolicy);
      const receipt = await writer.commit({
        expectedCommitSeq: view.commitSeq,
        epochs: { deletionEpoch, policyEpoch },
        intentKey: `knowledge-restore:${ctx.parentOperationId ?? ctx.requestId}`,
        fingerprint: hashKnowledgeBytes(JSON.stringify(input)),
        writes: [
          knowledgeRecordStep(
            knowledgePolicyPath,
            { policyEpoch, deletionEpoch, grants: [], vaultRules: [], revision: `r${view.commitSeq + 1}` },
            policy?.version ?? null,
          ),
        ],
        removes: [RESTORE_ISOLATION],
        ...(ctx.assertCapabilityCurrent && { fence: ctx.assertCapabilityCurrent }),
      });
      api.events.publish("knowledge.policyChanged", {});
      return {
        operationId: ctx.parentOperationId ?? receipt.opId,
        state: "committed" as const,
        commitSeq: receipt.commitSeq,
      };
    }),
  );
  const policyAt = (view: KnowledgeSnapshot) => readKnowledgeRecord(view, knowledgePolicyPath, KnowledgePolicy);
  api.defineCapability(
    bindCapability(read, (_ctx, input) => {
      const current = policyAt(writer.snapshot())?.data ?? initialKnowledgePolicy;
      return {
        ...current,
        grants: current.grants.filter(
          (grant) =>
            (!input.subject || grant.subject === input.subject) &&
            Object.entries(input.scope ?? {}).every(
              ([key, value]) => grant.scope[key as keyof KnowledgeScope] === value,
            ),
        ),
      };
    }),
  );
  api.defineCapability(
    bindCapability(update, async (ctx, input) => {
      const view = writer.snapshot();
      const stored = policyAt(view);
      const current = stored?.data ?? initialKnowledgePolicy;
      if (current.revision !== input.expectedRevision) throw errors.versionConflict(current.revision);
      if (input.grants?.some((grant) => !grant.scope.scopeId || new Set(grant.purposes).size !== grant.purposes.length))
        throw errors.invalidInput("知识用途授权须绑定作用域及唯一用途");
      const { vaultRule } = input;
      const vaultRules = vaultRule
        ? [...current.vaultRules.filter(({ path }) => path !== vaultRule.path), vaultRule]
        : current.vaultRules;
      if (
        vaultRule &&
        (!current.vaultRules.some(({ path }) => path === vaultRule.path) ||
          Object.values(vaultRule.permissions).includes(true))
      ) {
        validateVaultPurposeRule(api.vault.files, vaultRule);
      }
      const policyEpoch = (view.publication?.policyEpoch ?? 0) + 1;
      const parsed = KnowledgePolicy.safeParse({
        revision: `r${view.commitSeq + 1}`,
        policyEpoch,
        deletionEpoch: view.publication?.deletionEpoch ?? 0,
        grants: input.grants ?? current.grants,
        vaultRules,
      });
      if (!parsed.success) throw errors.invalidInput("Vault 用途规则数超过上限");
      const next = parsed.data;
      const work =
        vaultRule && (vaultRule.permissions.extract || vaultRule.permissions.model)
          ? view.entries(`${KNOWLEDGE_DIR}/records/sources/`).flatMap((relative) => {
              const { sourceId, locator, admittedHash } = readKnowledgeRecord(view, relative, KnowledgeSource)!.data;
              return locator.kind === "vault" &&
                admittedHash === null &&
                withinVaultPurposePath(locator.path, vaultRule.path)
                ? [
                    {
                      key: `vault-purpose:${policyEpoch}:${sourceId}`,
                      kind: "reconcile" as const,
                      path: locator.path,
                      status: "pending" as const,
                    },
                  ]
                : [];
            })
          : [];
      await writer.commit({
        expectedCommitSeq: view.commitSeq,
        epochs: { policyEpoch, deletionEpoch: next.deletionEpoch },
        intentKey: `policy:${ctx.requestId}`,
        fingerprint: hashKnowledgeBytes(JSON.stringify(input)),
        writes: [knowledgeRecordStep(knowledgePolicyPath, next, stored?.version ?? null)],
        work,
        ...(ctx.assertCapabilityCurrent && { fence: ctx.assertCapabilityCurrent }),
      });
      api.events.publish("knowledge.policyChanged", {});
      if (vaultRule)
        void refreshSources()
          .then(() => api.events.publish("knowledge.policyChanged", {}))
          .catch(() => undefined);
      return next;
    }),
  );
}

export function managedKnowledgeHistory(writer: KnowledgeWriter, files: VaultFiles) {
  return {
    resolve(path: string): { id?: string; blocked: boolean } | undefined {
      const view = writer.snapshot();
      const resource = view
        .entries(RESOURCE_PREFIX)
        .map((entry) => readKnowledgeRecord(view, entry, KnowledgeAccessResource)!.data)
        .find((row) => row.path === path);
      const forgotten = tombstones(view).some(
        (row) => row.paths.includes(path) && (!resource?.wiki || resource.wiki.deletionEpoch < row.deletionEpoch),
      );
      if (resource)
        return { id: resource.id, blocked: resource.state === "withdrawn" || forgotten || knowledgeIsolated(view) };
      if (forgotten) return { blocked: true };
      const roots = readKnowledgeRecord(view, ROOTS_PATH, Roots)?.data ?? {};
      return Object.values(roots).some((root) => path === root || path.startsWith(root + "/"))
        ? { blocked: true }
        : undefined;
    },
    permits(path: string, bytes: Uint8Array) {
      const view = writer.snapshot();
      const deleted = tombstones(view);
      const text = Buffer.from(bytes).toString("utf8");
      const authorities = view
        .entries(RESOURCE_PREFIX)
        .map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
      const resource = authorities.find((row) => row.path === path);
      if (resource) {
        const resolver = vaultPurposeResolver(view, files);
        const sources = view
          .entries(KNOWLEDGE_DIR + "/records/sources/")
          .map((rel) => resolver.resolve(readKnowledgeRecord(view, rel, KnowledgeSource)!.data));
        return documentPolicy(view, authorities, new Map(sources.map((source) => [source.sourceId, source])))(
          resource,
          "evidence",
          () => true,
          true,
          bytes,
        );
      }
      if (unregisteredCopy(path, text, deleted)) return false;
      const content = deleted.flatMap((row) => row.content);
      const coreRoot = readKnowledgeRecord(view, ROOTS_PATH, Roots)?.data.wiki ?? DEFAULT_MANAGED_ROOTS.wiki;
      return (
        !containsFingerprint(text, content) &&
        (!isCoreIndex(path, coreRoot) ||
          pruneCoreReferences(text, new Set(deleted.flatMap(({ entities }) => entities))) === text)
      );
    },
  };
}
