import {
  KNOWLEDGE_CAPABILITY_CONTRACTS,
  KnowledgePolicy,
  KnowledgeSource,
  errors,
  type KnowledgeScope,
} from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, durableExternal, type HuhuApi } from "@huhu/kernel";
import { knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { knowledgeIsolated, RESTORE_ISOLATION } from "./tombstones.js";
import { KNOWLEDGE_DIR, KnowledgeWriter, type KnowledgeSnapshot } from "./publication.js";
import {
  initialKnowledgePolicy,
  knowledgePolicyPath,
  validateVaultPurposeRule,
  withinVaultPurposePath,
} from "./vault-purpose.js";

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
