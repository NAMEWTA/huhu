import { z } from "zod";
import { WorkbenchRepositoryBaseline } from "./workbench-baseline.js";

export const WORKBENCH_DISCARD_MAX_BYTES = 16 * 1024 * 1024;
const hex = z.string().regex(/^[0-9a-f]{64}$/u);
const indexOid = z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u);
export const WorkbenchDiscardReview = z.strictObject({
  path: z.string().min(1),
  repository: WorkbenchRepositoryBaseline,
  parentIdentity: hex,
  indexBlob: indexOid,
  indexMode: z.enum(["100644", "100755"]),
  before: z
    .strictObject({ sha256: hex, bytes: z.number().int().min(0).max(WORKBENCH_DISCARD_MAX_BYTES), identity: hex })
    .nullable(),
  restoredSha256: hex,
  restoredBytes: z.number().int().min(0).max(WORKBENCH_DISCARD_MAX_BYTES),
});
export type WorkbenchDiscardReview = z.infer<typeof WorkbenchDiscardReview>;
export const WorkbenchDiscardReceipt = z.strictObject({
  ok: z.literal(true),
  path: z.string().min(1),
  index: hex,
  restoredSha256: hex,
});
export type WorkbenchDiscardReceipt = z.infer<typeof WorkbenchDiscardReceipt>;
