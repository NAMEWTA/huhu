import { z } from "zod";

export const MAX_DRAFT_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const maxDraftBytes = 2 * MAX_DRAFT_ATTACHMENT_BYTES;
export const maxDraftAttachments = 100;
export const attachmentDigest = z.hash("sha256", { enc: "hex" }).regex(/^[0-9a-f]+$/);
export const attachmentName = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((name) => !/[/\\\p{Cc}]/u.test(name) && name !== "." && name !== "..");
export const attachmentSize = z.number().int().min(0).max(MAX_DRAFT_ATTACHMENT_BYTES);
export const attachmentRef = z.strictObject({ digest: attachmentDigest, name: attachmentName, size: attachmentSize });
export const attachmentRefs = z
  .array(attachmentRef)
  .max(maxDraftAttachments)
  .refine(
    (refs) =>
      refs.reduce((total, ref) => total + ref.size, 0) <= maxDraftBytes &&
      new Set(refs.map(({ digest }) => digest)).size === refs.length,
  );
export const attachmentDetails = attachmentRef.extend({ state: z.enum(["ready", "missing", "corrupt", "unreadable"]) });
export type Attachment = z.infer<typeof attachmentRef>;

export const draftMetadata = z.strictObject({
  draftId: z.uuidv4().toLowerCase(),
  revision: z.uuidv4().toLowerCase(),
  updatedAt: z.iso.datetime(),
});
export const draftAttachmentState = draftMetadata.pick({ draftId: true, revision: true }).extend({
  attachments: z.array(attachmentDetails).optional(),
});
export type DraftAttachmentState = z.infer<typeof draftAttachmentState>;
