import { z } from "zod";
import type { PluginManifest } from "./plugin-manifest.js";

export type PluginSelection = { source: "default" } | { source: "user"; enabled: boolean };
export type PluginRuntimeState = "active" | "inactive" | "failed";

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

export const PluginReasonCodeSchema = z.enum([...PluginDiagnosticReasonCodeSchema.options, "awaiting-activation", "cleanup-unconfirmed"]);
export type PluginReasonCode = z.infer<typeof PluginReasonCodeSchema>;

export interface PluginStatus extends Pick<PluginManifest, "id" | "title" | "description" | "version" | "origin" | "activation" | "dependsOn" | "optionalDeps" | "permissions"> {
  contributes: Pick<PluginManifest["contributes"], "modules" | "settingsPages" | "capabilities">;
  defaultEnabled: boolean;
  selectionSource: PluginSelection["source"];
  desiredEnabled: boolean;
  runtimeState: PluginRuntimeState;
  reasonCode?: PluginReasonCode;
  missingOrDisabledDeps: string[];
  /** 这两个字段只向工作台调用方提供。 */
  error?: string;
  contentDigest?: string;
}

/** 计算当前 Vault 对该插件的期望状态。 */
export function desiredEnabled(manifest: Pick<PluginManifest, "defaultEnabled">, selection: PluginSelection): boolean {
  return selection.source === "user" ? selection.enabled : (manifest.defaultEnabled ?? false);
}
