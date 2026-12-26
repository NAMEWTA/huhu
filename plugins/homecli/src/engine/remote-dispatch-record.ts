import { ExecutionBindingSchema } from "@huhu/contracts";
import { z } from "zod";
import { DispatchHost, DispatchLookup } from "./dispatch-store.js";

export const modelOptions = z.object({
  model: z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,128}$/u)
    .optional(),
  effort: z.enum(["none", "minimal", "low", "medium", "high", "xhigh", "ultra"]).optional(),
  fast: z.boolean().optional(),
});
const workerSchema = z.object({
  id: z.string(),
  host: DispatchHost,
  root: z.string(),
  spaceId: z.string(),
  spaceRevision: z.int(),
  namespace: z.string(),
  secret: z.string(),
  configurationId: z.string(),
  options: modelOptions,
});
const entrySchema = z.object({
  worker: workerSchema,
  key: DispatchLookup,
  requestHash: z.string(),
  inputSha256: z.string(),
  acceptedAt: z.iso.datetime(),
  execution: ExecutionBindingSchema.nullable(),
  sending: z.boolean(),
  finalDelivered: z.boolean(),
  admissionBlocker: z.string().optional(),
  stopId: z.string().optional(),
  resultMode: z.literal("allow_no_update").optional(),
});
export type Worker = z.infer<typeof workerSchema>;
export type Entry = z.infer<typeof entrySchema>;
export const saved = z.array(entrySchema);
