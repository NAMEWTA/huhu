import { McpSourceSchema, McpSourcesViewSchema, McpSourceViewSchema } from "@huhu/contracts";
import { z } from "zod";

export const processExit = z.strictObject({
  code: z.int().nullable(),
  signal: z.string().nullable(),
  error: z.string().nullable(),
  stderr: z.string(),
  truncated: z.boolean(),
});
const execution = z.strictObject({
  sourceRevision: z.int().nonnegative(),
  configurationFingerprint: z.string(),
  authorizedFingerprint: z.string().nullable(),
  approved: z.boolean(),
});
export const approvalPreview = execution.extend({ source: McpSourceSchema });
export const sourceView = McpSourceViewSchema.extend({ execution: execution.nullable(), exit: processExit.nullable() });
export const sourcesView = McpSourcesViewSchema.extend({
  rejectedCount: z.int().nonnegative(),
  sources: z.array(sourceView),
});
export type ProcessExit = z.infer<typeof processExit>;
export type ApprovalPreview = z.infer<typeof approvalPreview>;
export type SourcesView = z.infer<typeof sourcesView>;
