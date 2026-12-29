import { defineCapabilityDescriptor } from "@huhu/kernel";
import { z } from "zod";
import { apiKeyPattern, BLOCK_SIZE, MAX_FILE, purposes, validQuery } from "../shared.js";

const key = z.string().trim().regex(apiKeyPattern);
const revision = z.uuidv4();
const credential = z.discriminatedUnion("source", [
  z.strictObject({ source: z.literal("input"), apiKey: key }),
  z.strictObject({ source: z.literal("vault"), revision }),
]);
export type ToolCredential = z.infer<typeof credential>;
const keyStatus = z.strictObject({
  revision: revision.nullable(),
  state: z.enum(["unconfigured", "configured", "temporarily-unavailable", "needs-reconfiguration", "corrupt"]),
  writable: z.boolean(),
});
export type KeyStatus = z.infer<typeof keyStatus>;
const keyView = keyStatus.extend({ receiptScope: z.base64url().length(43) });
export type KeyView = z.infer<typeof keyView>;
const upload = z.strictObject({ uploadId: z.uuid() });
const size = z.int().positive().max(MAX_FILE);
const purpose = z.enum(purposes);
const page = z.object({
  index: z.int().min(0).max(999),
  text: z.string(),
  finish_reason: z.enum(["stop", "length"]),
});
export const recognition = z.object({
  id: z.string().min(1),
  object: z.literal("ocr.result"),
  purpose,
  page_count: z.int().min(1).max(1000),
  pages: z.array(page).min(1).max(1000),
});
export const searchResults = z.object({
  type: z.literal("text"),
  results: z
    .array(
      z.object({
        title: z.string(),
        url: z.string(),
        snippet: z.string(),
        summary: z.string(),
        content: z.string(),
        site_name: z.string().nullish(),
        date: z.string().nullish(),
        authority: z.int().min(-1).max(4).optional(),
      }),
    )
    .max(50),
});
export type Recognition = z.infer<typeof recognition>;
export type WebResults = z.infer<typeof searchResults>;

const workbench = { plugin: "tools", risk: "high", exposable: false, defaultExposed: false } as const;

function tool<I, O>(name: string, title: string, input: z.ZodType<I>, output: z.ZodType<O>, timeoutMs = 30_000) {
  return defineCapabilityDescriptor({
    ...workbench,
    name,
    title,
    description: title,
    input,
    output,
    timeoutMs,
    scope: "execute",
    // Never persist files, API keys, queries or provider results in the operation ledger.
    idempotency: "handler",
  });
}

export const descriptors = {
  read: defineCapabilityDescriptor({
    ...workbench,
    name: "tools.deepseek.read",
    title: "查看 DeepSeek 密钥状态",
    description: "查看当前资料库的密钥状态、版本和写入权限，不返回密钥。",
    scope: "read",
    input: z.strictObject({}),
    output: keyView,
  }),
  configure: defineCapabilityDescriptor({
    ...workbench,
    name: "tools.deepseek.configure",
    title: "保存或清除 DeepSeek 密钥",
    description: "按当前版本保存或清除 OCR 和网页搜索共用的资料库密钥。",
    scope: "write",
    idempotency: "durable",
    input: z.strictObject({
      expectedRevision: revision.nullable(),
      key: z.discriminatedUnion("action", [
        z.strictObject({ action: z.literal("clear") }),
        z.strictObject({ action: z.literal("replace"), value: key }),
      ]),
    }),
    output: keyStatus,
  }),
  stage: tool(
    "tools.ocr.stage",
    "暂存待识别文件片段",
    upload.extend({
      offset: z
        .int()
        .min(0)
        .max(MAX_FILE - 1),
      data: z
        .string()
        .min(4)
        .max((BLOCK_SIZE / 3) * 4),
    }),
    z.strictObject({ received: size }),
  ),
  discard: tool("tools.ocr.discard", "清除临时识别文件", upload, z.strictObject({ discarded: z.boolean() })),
  recognize: tool(
    "tools.ocr.recognize",
    "上传至 DeepSeek 识别文字",
    upload.extend({
      credential,
      fileName: z.string().min(1).max(255),
      size,
      purpose,
    }),
    recognition,
    190_000,
  ),
  search: tool(
    "tools.webSearch.query",
    "通过 DeepSeek 搜索网页",
    z.strictObject({
      credential,
      query: z.string().max(20_000).refine(validQuery),
      count: z.int().min(1).max(50),
      need_content: z.boolean(),
    }),
    searchResults,
    65_000,
  ),
};
