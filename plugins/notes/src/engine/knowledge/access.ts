import { lstatSync } from "node:fs";
import {
  KNOWLEDGE_CAPABILITY_CONTRACTS, KnowledgeAccessResource, KnowledgeRevisionId, KnowledgeScope, KnowledgeSource,
  KnowledgePurpose, KnowledgeEpochs, errors, type KnowledgeAccessResource as AccessResource,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, durableExternal, type HuhuApi, type KnowledgeAccessState, type KnowledgePathRule } from "@huhu/kernel";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { DEFAULT_MANAGED_ROOTS, knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, KnowledgeWriter, type KnowledgeSnapshot } from "./publication.js";

const POLICY_PATH = `${KNOWLEDGE_DIR}/governance/policy.json`;
const RESOURCE_PREFIX = `${KNOWLEDGE_DIR}/governance/resources/`;
const ROOTS_PATH = `${KNOWLEDGE_DIR}/governance/managed-roots.json`;

const Policy = KnowledgeEpochs.extend({
  revision: KnowledgeRevisionId,
  grants: z.array(z.strictObject({ subject: z.string().min(1), scope: KnowledgeScope, purposes: z.array(KnowledgePurpose) })),
});
const Roots = z.record(z.string(), z.string());
const initial = { revision: "r0", grants: [], policyEpoch: 0, deletionEpoch: 0 } satisfies z.infer<typeof Policy>;

export function knowledgeAccessResourceStep(record: AccessResource, view: KnowledgeSnapshot) {
  const data = KnowledgeAccessResource.parse(record);
  const rel = `${RESOURCE_PREFIX}${data.id}.json`;
  return knowledgeRecordStep(rel, data, view.read(rel)?.version ?? null);
}

export function knowledgeAccessState(
  files: VaultFiles,
  writer: KnowledgeWriter,
  notesEnabled: boolean,
): KnowledgeAccessState {
  const view = writer.snapshot();
  const pending: KnowledgePathRule[] = writer.pendingPaths().map((path) => ({ path, scope: {}, purposes: [], state: "pending" }));
  if (!view.publication) {
    if (files.exists(`${KNOWLEDGE_DIR}/commits`)) throw errors.notFound("知识发布凭据不可用");
    return { active: pending.length > 0 || files.exists(KNOWLEDGE_DIR), available: true, roots: [], paths: pending, grants: [] };
  }
  const roots = Object.values(readKnowledgeRecord(view, ROOTS_PATH, Roots)?.data ?? {});
  const policy = readKnowledgeRecord(view, POLICY_PATH, Policy)?.data ?? initial;
  const authorities = view.entries(RESOURCE_PREFIX).map((rel) => readKnowledgeRecord(view, rel, KnowledgeAccessResource)!.data);
  const sources = view.entries(`${KNOWLEDGE_DIR}/records/sources/`).map((rel) => readKnowledgeRecord(view, rel, KnowledgeSource)!.data);
  const sourceById = new Map(sources.map((source) => [source.sourceId, source]));
  const identities = z.record(z.string(), z.string()).parse(JSON.parse(files.read(".huhu/notes/identities.json")?.bytes.toString("utf8") ?? "{}"));
  const pathsById = new Map(Object.entries(identities).map(([rel, id]) => [id, rel]));
  const verified = (relative: string, contentHash: string) => () => {
    const stat = lstatSync(files.abs(relative), { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > 10 * 1024 * 1024) return false;
    const bytes = files.read(relative)?.bytes;
    return !!bytes && hashKnowledgeBytes(bytes) === contentHash;
  };
  const asRule = (r: AccessResource, relative = r.path): KnowledgePathRule => {
    const dependencies = r.wiki?.sources.map(({ id, scope }) => {
      const source = sourceById.get(id);
      if (source?.locator.kind !== "vault" || JSON.stringify(source.scope) !== JSON.stringify(scope)) return;
      const path = pathsById.get(id) ?? source.locator.path;
      const stat = lstatSync(files.abs(path), { throwIfNoEntry: false });
      if (stat?.isFile() && stat.nlink === 1) return source;
    }) ?? [];
    const live = !r.wiki || (r.wiki.deletionEpoch === view.publication!.deletionEpoch
      && dependencies.every((source) => source?.admittedHash && source.permissions.wiki && source.permissions.model));
    return {
      path: relative, id: r.id, scope: r.scope,
      purposes: r.purposes.filter((purpose) => dependencies.every((source) => source?.permissions[purpose] === true)),
      state: notesEnabled && live ? r.state : "withdrawn", current: verified(relative, r.contentHash),
      ...(r.wiki?.editable && { ownerEditable: true }),
    };
  };
  const paths = [...pending, ...authorities.flatMap((r) => {
    const current = pathsById.get(r.id);
    return [asRule(r), ...(current && current !== r.path ? [asRule(r, current)] : [])];
  })];
  const ids = new Set(authorities.map(({ id }) => id));
  for (const source of sources) {
    if (source.locator.kind !== "vault" || ids.has(source.sourceId)) continue;
    const relative = pathsById.get(source.sourceId) ?? source.locator.path;
    for (const filename of new Set([relative, source.locator.path])) {
      paths.push({
        path: filename,
        id: source.sourceId,
        scope: source.scope,
        state: notesEnabled ? "admitted" : "withdrawn",
        purposes: source.admittedHash ? KnowledgePurpose.options.filter((purpose) => source.permissions[purpose]) : [],
        current: verified(filename, source.admittedHash ?? source.contentHash),
      });
    }
  }
  return {
    active: true, available: true, revision: view.commitSeq,
    policyEpoch: view.publication.policyEpoch, deletionEpoch: view.publication.deletionEpoch,
    roots: notesEnabled ? roots : [...new Set([...roots, ...Object.values(DEFAULT_MANAGED_ROOTS)])],
    paths, grants: notesEnabled ? policy.grants : [],
    scopedSources: sources.filter(({ locator }) => locator.kind !== "vault").map((source) => ({
      id: source.sourceId, scope: source.scope,
      purposes: notesEnabled && source.admittedHash === source.contentHash
        ? KnowledgePurpose.options.filter((purpose) => source.permissions[purpose]) : [],
    })),
  };
}

const base = { plugin: "notes", exposable: false, defaultExposed: false, desktopOnly: true } as const;
const read = defineCapabilityDescriptor({
  ...base, name: "knowledge.policy.read", scope: "read", risk: "high",
  title: "读取知识授权策略", description: "读取当前 Vault 的知识用途与主体授权。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.policy.read"],
});
const update = defineCapabilityDescriptor({
  ...base, name: "knowledge.policy.update", scope: "write", risk: "high", ...durableExternal,
  title: "更新知识授权策略", description: "按修订号保存知识主体与用途授权。",
  ...KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.policy.update"],
});
export const knowledgePolicyDescriptors = [read, update];

export function registerKnowledgePolicy(api: HuhuApi, writer: KnowledgeWriter): void {
  const policyAt = (view: KnowledgeSnapshot) => readKnowledgeRecord(view, POLICY_PATH, Policy);
  api.defineCapability(bindCapability(read, (_ctx, input) => {
    const current = policyAt(writer.snapshot())?.data ?? initial;
    return {
      ...current,
      grants: current.grants.filter((grant) => (!input.subject || grant.subject === input.subject)
        && Object.entries(input.scope ?? {}).every(([key, value]) => grant.scope[key as keyof KnowledgeScope] === value)),
    };
  }));
  api.defineCapability(bindCapability(update, async (ctx, input) => {
    const view = writer.snapshot();
    const stored = policyAt(view);
    const current = stored?.data ?? initial;
    if (current.revision !== input.expectedRevision) throw errors.versionConflict(current.revision);
    if (input.grants.some((grant) => !grant.scope.scopeId || new Set(grant.purposes).size !== grant.purposes.length)) throw errors.invalidInput("知识用途授权须绑定作用域及唯一用途");
    const policyEpoch = (view.publication?.policyEpoch ?? 0) + 1;
    const next = Policy.parse({ revision: `r${view.commitSeq + 1}`, policyEpoch, deletionEpoch: view.publication?.deletionEpoch ?? 0, grants: input.grants });
    await writer.commit({
      expectedCommitSeq: view.commitSeq, epochs: { policyEpoch, deletionEpoch: next.deletionEpoch },
      intentKey: `policy:${ctx.requestId}`, fingerprint: hashKnowledgeBytes(JSON.stringify(input)),
      writes: [knowledgeRecordStep(POLICY_PATH, next, stored?.version ?? null)],
      ...(ctx.assertCapabilityCurrent && { fence: ctx.assertCapabilityCurrent }),
    });
    api.events.publish("knowledge.policyChanged", {});
    return next;
  }));
}
