import { z } from "zod";
import { HuhuHeaderSchema, IsoTime, dateLike } from "./common.js";

export const CommentFrontmatterSchema = z.object({
  huhu: HuhuHeaderSchema("comment"),
  documentId: z.string(),
  documentPath: z.string(),
  target: z.enum(["body", "property"]),
  property: z.string().nullable().default(null),
  anchor: z
    .object({
      exact: z.string(),
      prefix: z.string(),
      suffix: z.string(),
      start: z.number().int(),
      end: z.number().int(),
      sourceVersion: z.string(),
    })
    .nullable()
    .default(null),
  state: z.enum(["anchored", "orphaned"]),
  contentFormat: z.literal("single"),
  author: z.string(),
  createdAt: dateLike(IsoTime),
  updatedAt: dateLike(IsoTime),
});
export type CommentFrontmatter = z.infer<typeof CommentFrontmatterSchema>;
