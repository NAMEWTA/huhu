import { z } from "zod";

const target = z.string().min(1).max(1_000);
export const NoteReferenceCreateInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("prepare"), path: target }),
  z.strictObject({ action: z.literal("create"), path: target, confirmation: z.uuid() }),
  z.strictObject({ action: z.literal("cancel"), path: target, confirmation: z.uuid() }),
]);
export const NoteReferenceCreateResult = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("ready"), path: target, confirmation: z.uuid(), expiresAt: z.iso.datetime() }),
  z.strictObject({ state: z.literal("created"), path: target }),
  z.strictObject({ state: z.literal("unavailable") }),
  z.strictObject({ state: z.literal("cancelled") }),
]);
export type NoteReferenceCreateInput = z.infer<typeof NoteReferenceCreateInput>;
export type NoteReferenceCreateResult = z.infer<typeof NoteReferenceCreateResult>;
