import { z } from "zod";
import type { PluginManifest } from "./plugin-manifest.js";

export type PluginSelection = { source: "default" } | { source: "user"; enabled: boolean };
export const PluginRuntimeStateSchema = z.enum(["active", "inactive", "failed"]);
export type PluginRuntimeState = z.infer<typeof PluginRuntimeStateSchema>;

/** 插件中心及其他领域可共同使用的诊断。 */
export const PluginDiagnosticReasonCodeSchema = z.enum([
  "plugin-disabled",
  "missing-dependency",
  "dependency-disabled",
  "untrusted",
  "hash-mismatch",
  "read-only",
  "activation-failed",
  "invalid-manifest",
]);

export const PluginReasonCodeSchema = z.enum([
  ...PluginDiagnosticReasonCodeSchema.options,
  "awaiting-activation",
  "cleanup-unconfirmed",
]);
export type PluginReasonCode = z.infer<typeof PluginReasonCodeSchema>;

export const PluginStatusSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  version: z.string(),
  origin: z.enum(["builtin", "external"]),
  activation: z.enum(["vault-open", "on-demand"]),
  dependsOn: z.array(z.string()),
  optionalDeps: z.array(z.string()),
  permissions: z.array(z.string()),
  contributes: z.object({
    modules: z.array(z.string()),
    settingsPages: z.array(z.string()),
    capabilities: z.array(z.string()),
  }),
  defaultEnabled: z.boolean(),
  selectionSource: z.enum(["default", "user"]),
  desiredEnabled: z.boolean(),
  runtimeState: PluginRuntimeStateSchema,
  reasonCode: PluginReasonCodeSchema.optional(),
  missingOrDisabledDeps: z.array(z.string()),
  // 仅向工作台返回错误文本、安装标识与内容摘要。
  error: z.string().optional(),
  installationId: z.uuid().optional(),
  contentDigest: z.string().optional(),
});
export type PluginStatus = z.infer<typeof PluginStatusSchema>;
export const PluginSelectionResultSchema = PluginStatusSchema.extend({
  alsoEnabled: z.array(z.string()),
  alsoDisabled: z.array(z.string()),
});
export type PluginSelectionResult = z.infer<typeof PluginSelectionResultSchema>;

export const PluginUninstallInputSchema = z.strictObject({
  id: z.string(),
  expectedVersion: z.string().min(1),
  // 无法识别安装记录时只允许移除损坏包，保留数据。
  expectedInstallationId: PluginStatusSchema.shape.installationId.unwrap().nullable(),
  // null 只匹配当前无法读取摘要的损坏包，不能省略或跳过核对。
  expectedDigest: z.string().min(1).nullable(),
  eraseData: z.boolean().default(false),
});
export type PluginUninstallInput = z.infer<typeof PluginUninstallInputSchema>;

export function pluginUninstallTarget(
  plugin: Pick<PluginStatus, "id" | "version" | "installationId" | "contentDigest">,
) {
  return {
    id: plugin.id,
    expectedVersion: plugin.version,
    expectedInstallationId: plugin.installationId ?? null,
    expectedDigest: plugin.contentDigest ?? null,
  };
}

export function hasPluginContributions(status: Pick<PluginStatus, "runtimeState" | "reasonCode">): boolean {
  return status.runtimeState === "active" || status.reasonCode === "awaiting-activation";
}

/** 计算当前 Vault 对该插件的期望状态。 */
export function desiredEnabled(manifest: Pick<PluginManifest, "defaultEnabled">, selection: PluginSelection): boolean {
  return selection.source === "user" ? selection.enabled : (manifest.defaultEnabled ?? false);
}
