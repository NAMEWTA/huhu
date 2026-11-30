import { KNOWLEDGE_CAPABILITY_CONTRACTS, KnowledgeFreshness, KnowledgeId, KnowledgeInstant, KnowledgeRef, KnowledgeRevisionId, KnowledgeVaultPath } from "@huhu/contracts";
import { z } from "zod";

export const wikiPages = {
  input: KNOWLEDGE_CAPABILITY_CONTRACTS["wiki.status"].input.extend({ sourceId: KnowledgeId.optional() }),
  output: z.strictObject({
    pages: z.array(
      z.strictObject({
        id: KnowledgeId,
        ref: KnowledgeRef,
        title: z.string(),
        path: KnowledgeVaultPath,
        category: z.enum(["entity", "topic", "relation", "metric", "open-question", "index", "schema", "usage"]),
        freshness: KnowledgeFreshness,
        revision: KnowledgeRevisionId,
        sourceRefs: z.array(KnowledgeRef),
        generatedAt: KnowledgeInstant,
        checkedReason: z.string().optional(),
        previousRevision: KnowledgeRevisionId.optional(),
        override: z.literal(true).optional(),
      }),
    ),
  }),
};
export type WikiPages = z.infer<typeof wikiPages.output>;
