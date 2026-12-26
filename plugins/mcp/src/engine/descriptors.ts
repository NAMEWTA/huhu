import { defineCapabilityDescriptor } from "@huhu/kernel";
import {
  MCP_ENTRY_KINDS,
  MCP_MANAGEMENT_ACCESS,
  McpCatalogViewSchema,
  McpImportConfirmationSchema,
  McpPublishPolicySchema,
  McpSourceCatalogSchema,
  McpSourceDeletePreviewSchema,
  McpSourceSchema,
} from "@huhu/contracts";
import { z } from "zod";
import { MAX_MCP_SOURCES, mcpImportPreview, sourceNamespace } from "./import.js";
import { approvalPreview, processExit, sourceView, sourcesView } from "../shared/source-view.js";

const none = z.strictObject({});
const id = z.string().min(1);
const revision = z.int().nonnegative();
const sourceId = z.strictObject({ sourceId: id });
const sourceRevision = sourceId.extend({ expectedRevision: revision });
const sourceInput = McpSourceSchema.pick({ displayName: true, namespace: true, configuration: true }).extend({
  displayName: z.string().trim().min(1).max(128),
  namespace: sourceNamespace,
});
const state = McpSourceCatalogSchema.shape.state;
const account = z.string().trim().min(1).max(128);
const loginId = z.strictObject({ attemptId: z.uuid() });
const loginState = loginId.extend({
  state: z.enum(["waiting", "exchanging", "complete", "cancelled", "expired", "failed"]),
  expiresAt: z.number(),
});
const health = z.strictObject({
  state,
  exit: processExit.nullable(),
  checkedAt: z.string(),
  diagnostic: z.string().nullable(),
  toolCount: revision,
});
const policyInput = z.strictObject({
  expectedPolicyRevision: revision,
  expectedCatalogRevision: revision,
  choices: z
    .array(
      z.strictObject({
        sourceId: id,
        kind: z.enum(MCP_ENTRY_KINDS).optional(),
        upstreamIdentity: id,
        selected: z.boolean(),
      }),
    )
    .min(1)
    .max(2048),
});
const approvalInput = sourceRevision.extend({ configurationFingerprint: z.string().regex(/^[a-f0-9]{64}$/) });

function descriptor<I, O>(
  name: keyof typeof MCP_MANAGEMENT_ACCESS,
  title: string,
  input: z.ZodType<I>,
  output: z.ZodType<O>,
) {
  const [scope, risk, defaultExposed] = MCP_MANAGEMENT_ACCESS[name];
  return defineCapabilityDescriptor({
    name,
    plugin: "mcp",
    title,
    description: title,
    scope,
    risk,
    input,
    output,
    exposable: true,
    defaultExposed,
    ...(risk === "high" && { individualExposure: true as const }),
  });
}

export const descriptors = {
  list: descriptor("mcp.sources.list", "列出 MCP 来源", none, sourcesView),
  get: descriptor("mcp.sources.get", "查看 MCP 来源", sourceId, sourceView),
  create: descriptor("mcp.sources.create", "添加 MCP 来源（默认停用）", sourceInput, McpSourceSchema),
  update: descriptor(
    "mcp.sources.update",
    "更新 MCP 来源配置",
    sourceRevision.extend(sourceInput.omit({ namespace: true }).shape),
    McpSourceSchema,
  ),
  deletePreview: descriptor(
    "mcp.sources.deletePreview",
    "预览 MCP 来源删除影响",
    sourceRevision,
    McpSourceDeletePreviewSchema,
  ),
  delete: descriptor(
    "mcp.sources.delete",
    "删除 MCP 来源",
    sourceRevision.extend({ expectedPolicyRevision: revision.optional() }),
    sourceId,
  ),
  setEnabled: descriptor(
    "mcp.sources.setEnabled",
    "启用或停用 MCP 来源",
    sourceRevision.extend({ enabled: z.boolean() }),
    McpSourceSchema,
  ),
  importPreview: descriptor(
    "mcp.sources.importPreview",
    "预览导入 MCP 配置",
    z.strictObject({
      text: z
        .string()
        .min(1)
        .max(128 * 1024),
    }),
    mcpImportPreview,
  ),
  importCancel: descriptor("mcp.sources.importCancel", "取消 MCP 配置导入", z.strictObject({ previewId: id }), none),
  importCommit: descriptor(
    "mcp.sources.importCommit",
    "提交 MCP 配置导入",
    McpImportConfirmationSchema.refine((input) => input.selections.length <= MAX_MCP_SOURCES),
    z.strictObject({ revision, sources: z.array(McpSourceSchema) }),
  ),
  export: descriptor(
    "mcp.sources.export",
    "脱敏导出 MCP 配置",
    none,
    z.strictObject({ mcpServers: z.record(z.string(), z.record(z.string(), z.unknown())) }),
  ),
  check: descriptor("mcp.sources.check", "临时检查 MCP 来源", sourceRevision, health),
  reconnect: descriptor("mcp.sources.reconnect", "重新连接 MCP 来源", sourceRevision, health),
  refresh: descriptor("mcp.sources.refresh", "刷新 MCP 目录", sourceRevision, health),
  catalog: descriptor("mcp.catalog.list", "读取 MCP 能力目录", sourceId.partial(), McpCatalogViewSchema),
  diagnostics: descriptor("mcp.diagnostics.get", "查看 MCP 来源诊断", sourceId, sourceView),
  previewPolicy: descriptor("mcp.policy.preview", "预览外部 MCP 发布策略", policyInput, McpPublishPolicySchema),
  updatePolicy: descriptor("mcp.policy.update", "更新外部 MCP 发布策略", policyInput, McpPublishPolicySchema),
  previewApproval: descriptor(
    "mcp.executionApproval.preview",
    "核对 MCP 本机执行许可",
    sourceRevision,
    approvalPreview,
  ),
  confirmApproval: descriptor("mcp.executionApproval.confirm", "授予 MCP 本机执行许可", approvalInput, approvalPreview),
  revokeApproval: descriptor("mcp.executionApproval.revoke", "撤销 MCP 本机执行许可", approvalInput, approvalPreview),
  bindCredential: descriptor(
    "mcp.credentials.put",
    "在当前资料库中绑定 MCP 来源的静态凭据",
    sourceRevision.extend({
      account,
      header: z.string().min(1).max(128),
      value: z.string().min(1).max(65536),
    }),
    sourceView,
  ),
  removeCredential: descriptor("mcp.credentials.remove", "移除当前资料库中的 MCP 来源凭据", sourceRevision, sourceView),
  beginOAuth: descriptor(
    "mcp.oauth.begin",
    "开始或完成 MCP OAuth 登录",
    z.union([
      sourceRevision.extend({
        account,
        clientId: z.string().trim().min(1).max(512).optional(),
        callbackPort: z.int().min(1024).max(65535).optional(),
      }),
      loginId.extend({ callbackUrl: z.string().min(1).max(16384) }),
    ]),
    z.union([loginId.extend({ authorizationUrl: z.url(), expiresAt: z.number() }), loginState]),
  ),
  oauthStatus: descriptor("mcp.oauth.status", "查询 MCP OAuth 登录状态", loginId, loginState),
  cancelOAuth: descriptor("mcp.oauth.cancel", "取消 MCP OAuth 登录", loginId, loginState),
  logoutOAuth: descriptor("mcp.oauth.logout", "注销 MCP OAuth 登录", sourceRevision, sourceView),
};

export type SourceRevision = z.infer<typeof sourceRevision>;
export type ApprovalInput = z.infer<typeof approvalInput>;
export type PolicyInput = z.infer<typeof policyInput>;
