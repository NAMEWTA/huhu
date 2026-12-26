import { mailRequestId, mailTool } from "./tool-access.js";
import { defineCapabilityDescriptor } from "@huhu/kernel";
import { z } from "zod";
import { maxMailArchiveBytes } from "../shared/mail-subset-limit.js";
import { uuid } from "./draft-content.js";

export const maxAccounts = 20;
const selection = z
  .array(uuid)
  .min(1)
  .max(maxAccounts)
  .refine((ids) => new Set(ids).size === ids.length);
const encoded = z.base64().max(Math.ceil(maxMailArchiveBytes / 3) * 4);
const planRow = z.strictObject({
  accountId: uuid,
  email: z.string(),
  label: z.string(),
  drafts: z.int(),
  deliveries: z.int(),
  missingAttachments: z.int(),
  state: z.enum(["ready", "conflict", "restored"]),
  existing: z.strictObject({ accountId: uuid, email: z.string(), label: z.string() }).optional(),
  canKeepSeparate: z.literal(true).optional(),
  unmappedReadOverrides: z.int().positive().optional(),
});
export type PlanRow = z.infer<typeof planRow>;
export const subsetDescriptors = {
  subsetCreate: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.subset.create",
    title: "导出邮件子集",
    description: "为所选邮箱生成不含邮箱凭据的内存包。",
    risk: "high",
    scope: "read",
    input: z.strictObject({ accountIds: selection }),
    output: z.strictObject({ content: encoded }),
  }),
  subsetPreview: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.subset.preview",
    title: "预检邮件子集",
    description: "为当前调用者创建邮件恢复预检。",
    risk: "high",
    scope: "write",
    input: z.strictObject({ content: encoded, requestId: mailRequestId }),
    output: z.strictObject({ previewId: uuid, accounts: z.array(planRow) }),
    idempotency: "handler",
  }),
  subsetCancel: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.subset.cancel",
    title: "取消邮件恢复预检",
    description: "释放当前调用者的未提交恢复预检。",
    risk: "normal",
    scope: "write",
    input: z.strictObject({ previewId: uuid }),
    output: z.strictObject({ cancelled: z.literal(true) }),
    idempotency: "handler",
  }),
  subsetRestore: defineCapabilityDescriptor({
    ...mailTool,
    name: "mail.subset.restore",
    title: "恢复邮件子集",
    description: "提交当前调用者的邮件恢复计划。",
    risk: "high",
    scope: "write",
    idempotency: "handler",
    input: z
      .strictObject({
        previewId: uuid,
        accountIds: selection,
        confirm: z.literal(true),
        keepSeparateAccountIds: selection.optional(),
        resumeOriginalBatch: z.literal(true).optional(),
      })
      .refine(
        ({ accountIds, keepSeparateAccountIds }) =>
          keepSeparateAccountIds?.every((id) => accountIds.includes(id)) ?? true,
      ),
    output: z.strictObject({ accounts: z.array(planRow) }),
  }),
};
