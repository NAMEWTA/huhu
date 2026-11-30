import { z } from "zod";
import { KnowledgeId, KnowledgeMemoryType, KnowledgeRef, KnowledgeScope, KnowledgeValidTimeFields } from "../knowledge.js";
import { HuhuHeaderSchema } from "./common.js";

export const MemoryFrontmatterSchema = z.object({
  huhu: HuhuHeaderSchema("memory").extend({ id: z.string().regex(/^mem-[a-z0-9]{5,64}$/), schema: z.literal(1) }),
  title: z.string().min(1),
  memory: z.object({
    type: KnowledgeMemoryType,
    scope: KnowledgeScope,
    validFrom: KnowledgeValidTimeFields.validFrom.optional(),
    validTo: KnowledgeValidTimeFields.validTo.optional(),
    sources: z.array(z.object({ sourceId: KnowledgeId, fragmentId: KnowledgeId })).optional(),
  }),
});

export const WikiFrontmatterSchema = z.object({
  huhu: HuhuHeaderSchema("wiki").extend({ id: z.string().regex(/^wiki-[a-z0-9]{5,64}$/), schema: z.literal(1) }),
  title: z.string().min(1),
  wiki: z.object({
    category: z.enum(["index", "schema", "entity", "topic", "relation", "metric", "open-question"]),
    claimIds: z.array(KnowledgeId).optional(),
    sourceRefs: z.array(KnowledgeRef).optional(),
  }),
});
