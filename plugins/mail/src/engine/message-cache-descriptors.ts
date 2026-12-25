import { defineCapabilityDescriptor } from "@huhu/kernel";
import { z } from "zod";
import { forwardContext } from "../shared/forward-context.js";
import { messageBody } from "./message-body.js";
import { forwardSeed, newTopicSeed } from "./prepare-forward.js";
import { replyMode, replySeed } from "./prepare-reply.js";
import { maxRemoteImages, remoteImageTypes } from "./remote-images.js";
import { mailRequestId, mailTool } from "./tool-access.js";
import { cachedSummary, mailbox, messageKey, receivedTarget, syncStatus } from "./message-cache-record.js";

const mailboxRevision = { expectedRevision: z.uuid().optional(), requestId: mailRequestId };

export const mailRefreshDescriptor = defineCapabilityDescriptor({
  ...mailTool,
  risk: "high",
  name: "mail.sync.refresh",
  title: "刷新邮箱目录",
  description: "分批刷新已选目录的邮件和已读状态。",
  timeoutMs: 90_000,
  scope: "execute",
  idempotency: "handler",
  input: mailbox.extend(mailboxRevision),
  output: z.strictObject({ message: cachedSummary.nullable(), mailboxChanged: z.boolean(), sync: syncStatus }),
});
export const mailLatestMessageDescriptor = defineCapabilityDescriptor({
  ...mailTool,
  risk: "high",
  name: "mail.messages.latest",
  title: "最新邮件",
  description: "从此 Vault 读取所选目录已缓存的最新邮件摘要。",
  scope: "read",
  input: mailbox,
  output: z.strictObject({ message: cachedSummary.nullable() }),
});
const downloadRequired = z.strictObject({ state: z.literal("download-required"), bytes: z.int().positive() });

export const mailMessageSourceDescriptor = defineCapabilityDescriptor({
  ...mailTool,
  risk: "high",
  name: "mail.messages.loadSource",
  title: "读取邮件原文",
  description: "读取同一账号、目录和消息代的本机邮件原文。",
  scope: "read",
  input: messageKey,
  output: z.discriminatedUnion("state", [
    downloadRequired,
    z.strictObject({ state: z.literal("ready"), message: cachedSummary, source: z.base64() }),
    z.strictObject({ state: z.literal("needs-refresh") }),
  ]),
});

const usageSchema = z.strictObject({
  files: z.int().nonnegative(),
  bytes: z.int().nonnegative(),
  indexEntries: z.int().nonnegative(),
  indexBytes: z.int().nonnegative(),
});
export type MailCacheUsage = z.infer<typeof usageSchema>;

const bodyOutput = z.discriminatedUnion("state", [
  downloadRequired,
  z.strictObject({ state: z.literal("ready"), body: messageBody, sourceDigest: forwardContext.shape.sourceDigest }),
  z.strictObject({ state: z.literal("needs-refresh") }),
]);

export const messageCacheDescriptors = {
  refresh: mailRefreshDescriptor,
  latest: mailLatestMessageDescriptor,
  source: mailMessageSourceDescriptor,
  download: defineCapabilityDescriptor({
    ...mailTool,
    exposable: false,
    name: "mail.messages.downloadSource",
    title: "下载邮件正文",
    description: "从已选 IMAP 目录按原邮件定位下载完整原文到本机缓存。",
    risk: "high",
    scope: "execute",
    timeoutMs: 90_000,
    idempotency: "handler",
    input: messageKey,
    output: z.strictObject({ state: z.enum(["ready", "needs-refresh"]) }),
  }),
  cacheUsage: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.cache.usage",
    title: "查看邮件缓存用量",
    description: "统计本机可重建的邮件缓存。",
    risk: "normal",
    scope: "read",
    input: z.strictObject({}),
    output: usageSchema.extend({ revision: z.string().optional() }),
  }),
  cacheClear: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.cache.clear",
    title: "清理邮件缓存",
    description: "清理可重建的邮件缓存。",
    risk: "high",
    scope: "write",
    input: z.strictObject({
      confirm: z.literal(true),
      requestId: mailRequestId,
      expectedRevision: z.string().optional(),
    }),
    output: usageSchema,
    idempotency: "handler",
  }),
  syncStatus: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.sync.status",
    title: "查看邮件同步状态",
    description: "读取指定邮箱目录当前的同步状态。",
    risk: "normal",
    scope: "read",
    input: mailbox,
    output: syncStatus.nullable(),
  }),
  notificationsTarget: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.notifications.target",
    title: "定位邮件通知",
    description: "读取通知关联的源邮件。",
    risk: "high",
    scope: "read",
    input: z.strictObject({ id: z.string().regex(/^ntf-mail-[0-9a-f]{64}$/) }),
    output: receivedTarget.nullable(),
  }),
  messagesPrepareReply: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.messages.prepareReply",
    title: "准备邮件回复",
    description: "从缓存生成回复草稿种子。",
    risk: "high",
    scope: "read",
    input: messageKey.extend({ mode: replyMode }),
    output: replySeed,
  }),
  messagesPrepareForward: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.messages.prepareForward",
    title: "准备转发邮件",
    description: "从缓存生成转发草稿种子。",
    risk: "high",
    scope: "read",
    input: messageKey,
    output: forwardSeed,
  }),
  messagesPrepareNewTopic: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.messages.prepareNewTopic",
    title: "准备邮件新话题",
    description: "从缓存提取公开参与者。",
    risk: "high",
    scope: "read",
    input: messageKey,
    output: newTopicSeed,
  }),
  messagesMarkUnread: defineCapabilityDescriptor({
    ...mailTool,
    exposable: false,
    name: "mail.messages.markUnread",
    title: "标记邮件未读",
    description: "将当前邮件标为未读，在 IMAP 邮箱核对远端结果。",
    risk: "high",
    scope: "write",
    idempotency: "handler",
    input: messageKey,
    output: z.strictObject({ state: z.enum(["unread", "needs-refresh"]), remoteSynced: z.boolean() }),
  }),
  messagesMarkRead: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.messages.markRead",
    title: "标记邮件已读",
    description: "将指定缓存邮件标记已读并核对远端状态。",
    risk: "high",
    scope: "write",
    idempotency: "handler",
    input: messageKey.extend(mailboxRevision),
    output: z.strictObject({ state: z.enum(["local", "synced", "needs-refresh"]), remoteSynced: z.boolean() }),
  }),
  messagesLoadBody: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.messages.loadBody",
    title: "读取邮件正文",
    description: "读取指定来源的已缓存正文。",
    risk: "high",
    scope: "read",
    input: messageKey,
    output: bodyOutput,
  }),
  conversationsLoadBody: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.conversations.loadBody",
    title: "读取邮件正文",
    description: "读取指定来源的已缓存正文。",
    risk: "high",
    scope: "read",
    input: messageKey,
    output: bodyOutput,
  }),
  remoteImages: defineCapabilityDescriptor({
    plugin: "mail",
    exposable: true,
    defaultExposed: false,
    name: "mail.messages.loadRemoteImages",
    title: "加载单封邮件的外部图片",
    description: "按明确操作加载当前邮件缓存版本中的 HTTPS 图片。",
    risk: "high",
    scope: "execute",
    idempotency: "handler",
    input: messageKey.extend({
      sourceDigest: z.hash("sha256", { enc: "hex" }),
      view: z.enum(["conversation", "mailbox"]),
    }),
    output: z.strictObject({
      images: z
        .array(z.strictObject({ url: z.url(), mediaType: z.enum(remoteImageTypes), base64: z.base64() }))
        .max(maxRemoteImages),
      failed: z.int().nonnegative().max(maxRemoteImages),
    }),
  }),
};
