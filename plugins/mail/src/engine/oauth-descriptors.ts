import { defineCapabilityDescriptor } from "@huhu/kernel";
import { z } from "zod";
import { oauthProvider } from "./oauth-provider.js";
import { mailRequestId, mailTool } from "./tool-access.js";

const id = z.uuidv4();
const sessionKey = z.strictObject({ sessionId: id });
const beginInput = z.strictObject({
  provider: oauthProvider,
  requestId: mailRequestId,
  email: z.string().trim().pipe(z.email()),
  label: z.string().trim().max(80).default(""),
  smtp: z.boolean().default(true),
  repair: z.strictObject({ accountId: id, expectedRevision: id }).optional(),
});
const phase = z.enum(["waiting", "finishing", "configured", "failed", "cancelled", "expired", "unknown"]);
export const mailOAuthSession = z.strictObject({
  sessionId: id,
  host: z.string(),
  phase,
  reason: z.string().optional(),
  accountId: id.optional(),
  route: z.enum(["imap", "graph"]).optional(),
  smtp: z.boolean().optional(),
});
export const mailOAuthCapabilityDescriptors = {
  availability: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.oauth.availability",
    title: "查看邮箱授权配置",
    description: "查看当前 Engine 主机已配置的邮箱授权提供商。",
    risk: "normal",
    scope: "read",
    input: z.strictObject({}),
    output: z.strictObject({
      host: z.string(),
      gmail: z.boolean(),
      outlook: z.boolean(),
      callbackUrl: z.url().optional(),
    }),
  }),
  begin: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.oauth.begin",
    title: "发起邮箱授权",
    description: "为当前 Vault 发起邮箱授权或重新授权，桌面打开系统浏览器，Web 返回授权地址。",
    risk: "high",
    scope: "write",
    idempotency: "handler",
    input: beginInput,
    output: mailOAuthSession.extend({ authorizationUrl: z.url().optional() }),
  }),
  status: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.oauth.status",
    title: "读取邮箱授权状态",
    description: "读取当前 Vault 中可管理的邮箱授权会话状态。",
    risk: "normal",
    scope: "read",
    input: sessionKey,
    output: mailOAuthSession,
  }),
  cancel: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.oauth.cancel",
    title: "取消邮箱授权",
    description: "请求取消当前 Vault 中可管理的邮箱授权会话并读取其状态。",
    risk: "normal",
    scope: "write",
    idempotency: "handler",
    input: sessionKey.extend({ requestId: mailRequestId }),
    output: mailOAuthSession,
  }),
};
