import { errors } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, modelEndpoint, ModuleCredentials, type CredentialOwner, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { KnowledgeModel, KnowledgeModelError, type KnowledgeModelBudget } from "./model.js";

export type KnowledgeModelHost = Omit<CredentialOwner<unknown>, "pluginId" | "definition" | "targets">;
const owner = "knowledge-model";
const entityId = "default";
const purpose = "model-key";
const modelName = z.string().trim().min(1).max(200);
const configuration = z.strictObject({
  enabled: z.boolean(),
  endpoint: z.string().refine((value) => modelEndpoint(value, "chat/completions") === value),
  model: modelName,
  embeddingModel: modelName.optional(),
  embeddingDimensions: z.int().min(1).max(8192).optional(),
  maintenanceDailyTokens: z.int().min(100).max(1_000_000).optional(),
  maintenanceBatchSize: z.int().min(1).max(24).optional(),
});
const summary = z.strictObject({
  available: z.boolean(),
  configured: z.boolean(),
  revision: z.string().nullable(),
  definition: configuration.nullable(),
});
const desktop = { plugin: "notes", risk: "high", desktopOnly: true, exposable: false, defaultExposed: false } as const;
const read = defineCapabilityDescriptor({
  ...desktop,
  name: "knowledge.model.read",
  title: "查看知识模型",
  description: "查看知识专用端点与密钥就绪状态。",
  scope: "read",
  input: z.strictObject({}),
  output: summary,
});
const configure = defineCapabilityDescriptor({
  ...desktop,
  name: "knowledge.model.configure",
  title: "配置知识模型",
  description: "保存桌面所有者批准的 HTTPS 或回环端点与模型。",
  scope: "write",
  input: configuration.extend({
    endpoint: z.string().trim().min(1).max(2048),
    expectedRevision: z.string().nullable(),
    key: z
      .discriminatedUnion("action", [z.strictObject({ action: z.literal("keep") }), z.strictObject({ action: z.literal("clear") }), z.strictObject({ action: z.literal("replace"), value: z.string().min(1).max(4096) })])
      .default({ action: "keep" }),
  }),
  output: summary,
});
export const knowledgeModelDescriptors = [read, configure];

export function registerKnowledgeModel(api: HuhuApi, host: KnowledgeModelHost | undefined, life: AbortSignal, changed: () => Promise<void>) {
  const store = host && new ModuleCredentials({ ...host, pluginId: owner, definition: configuration, targets: ({ endpoint }) => ({ [purpose]: endpoint }) });
  if (store && !api.vault.files.readOnly) void store.recover().catch(() => undefined);
  const saved = () => ModuleCredentials.readPortableDefinition(api.vault.files, owner, configuration, entityId);
  let replacement = new AbortController();

  const current = () => {
    try {
      return saved();
    } catch {
      return undefined;
    }
  };
  const configured = () => {
    const entry = current();
    return !!entry?.definition.enabled && (!entry.definition.endpoint.startsWith("https:") || entry.configured.includes(purpose));
  };
  const project = () => {
    const entry = current();
    return {
      available: !!store && !api.vault.files.readOnly,
      configured: configured() && !life.aborted,
      revision: entry?.revision ?? null,
      definition: entry?.definition ?? null,
    };
  };
  api.defineCapability(bindCapability(read, project));
  api.defineCapability(
    bindCapability(configure, async (ctx, input) => {
      if (!store) throw errors.invalidInput("当前宿主没有知识模型凭据存储");
      const { expectedRevision, key, ...raw } = input;
      const existing = current();
      if ((existing?.revision ?? null) !== expectedRevision) throw errors.versionConflict(existing?.revision ?? "");
      const endpoint = modelEndpoint(raw.endpoint, "chat/completions");
      if (!endpoint) throw errors.invalidInput("请输入 HTTPS 或无密钥的真实回环 HTTP 地址");
      if (Boolean(raw.embeddingModel) !== Boolean(raw.embeddingDimensions)) throw errors.invalidInput("嵌入模型和维度须同时设置");
      if (!endpoint.startsWith("https:") && key.action === "replace") throw errors.invalidInput("回环 HTTP 不发送 API 密钥");
      if (key.action === "replace" && [endpoint, input.model, input.embeddingModel ?? ""].some((text) => text.includes(key.value))) {
        throw errors.invalidInput("公开设置不能包含密钥");
      }
      if (key.action === "keep" && existing?.configured.length && existing.definition.endpoint !== endpoint) {
        throw errors.invalidInput("端点变化时请更换或清除密钥");
      }
      const definition = configuration.parse({ ...raw, endpoint });
      try {
        await store.save({
          entityId,
          expectedRevision,
          definition,
          signal: AbortSignal.any([ctx.signal, life]),
          actions: [{ purpose, ...key }],
          isCurrent: () => {
            ctx.assertCapabilityCurrent?.();
            return !life.aborted;
          },
        });
      } catch (error) {
        if ((error as { code?: string }).code === "conflict") throw errors.versionConflict(current()?.revision ?? "");
        throw errors.invalidInput("知识模型设置未保存");
      }
      replacement.abort();
      replacement = new AbortController();
      api.events.publish("entity.changed", { kind: "knowledge-model", id: entityId, op: "updated" });
      await changed();
      return project();
    }),
  );

  return {
    configured: () => project().configured,
    stamp: () => current()?.revision ?? null,
    maintenanceLimits: () => {
      const definition = current()?.definition;
      return { daily: definition?.maintenanceDailyTokens ?? 48_000, batch: definition?.maintenanceBatchSize ?? 6 };
    },
    embeddingConfig: () => {
      const entry = current();
      const definition = entry?.definition;
      return entry && definition?.embeddingModel && definition.embeddingDimensions && configured() ? { model: definition.embeddingModel, dimensions: definition.embeddingDimensions, revision: entry.revision } : undefined;
    },
    async run<T>(limits: KnowledgeModelBudget, signal: AbortSignal, operation: (model: KnowledgeModel) => Promise<T>): Promise<T> {
      const entry = current();
      if (!entry || !configured()) throw new KnowledgeModelError("configuration");
      const lifetime = AbortSignal.any([signal, life, replacement.signal]);
      if (!entry.definition.endpoint.startsWith("https:")) return operation(new KnowledgeModel(entry.definition, undefined, limits, lifetime));
      if (!store) throw new KnowledgeModelError("configuration");
      const result = await store
        .use(entityId, [purpose], async (definition, values, revision) => {
          if (revision !== entry.revision) return { error: new KnowledgeModelError("configuration") };
          try {
            return { value: await operation(new KnowledgeModel(definition, values.get(purpose), limits, lifetime)) };
          } catch (error) {
            return { error };
          }
        })
        .catch(() => {
          throw new KnowledgeModelError("configuration");
        });
      if ("error" in result) throw result.error;
      return result.value;
    },
  };
}
