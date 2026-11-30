import { z } from "zod";

export const PermanentDeletionConfirmation = z.strictObject({
  revision: z.string().min(1),
  token: z.uuid(),
});

export const SystemDeletionResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("removed"), path: z.string(), disposition: z.enum(["trash", "deleted"]) }),
  z.strictObject({ status: z.literal("confirm-permanent"), path: z.string(), revision: z.string(), token: z.uuid() }),
]);

export type PermanentDeletionConfirmation = z.infer<typeof PermanentDeletionConfirmation>;
export type SystemDeletionResult = z.infer<typeof SystemDeletionResult>;
