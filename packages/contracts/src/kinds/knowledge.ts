import { z } from "zod";
import { KnowledgeCoverage } from "../knowledge-read.js";
import {
  KnowledgeHash,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeSequence,
  KnowledgeMemoryType,
  KnowledgeRef,
  KnowledgeScope,
  KnowledgeValidTimeFields,
} from "../knowledge.js";
import { HuhuHeaderSchema } from "./common.js";

const annotations = {
  title: z.string().trim().min(1).max(512),
  aliases: z.union([z.string(), z.array(z.string())]).optional(),
  tags: z.union([z.string(), z.array(z.string())]).optional(),
};

export const MemoryFrontmatterSchema = z.strictObject({
  huhu: HuhuHeaderSchema("memory")
    .extend({ id: z.string().regex(/^mem-[a-z0-9]{5,64}$/), schema: z.literal(1) })
    .strict(),
  ...annotations,
  memory: z.strictObject({
    type: KnowledgeMemoryType,
    scope: KnowledgeScope,
    validFrom: KnowledgeValidTimeFields.validFrom.optional(),
    validTo: KnowledgeValidTimeFields.validTo.optional(),
    condition: z.string().min(1).optional(),
    sources: z.array(KnowledgeRef),
  }),
});

export const WikiFrontmatterSchema = z.strictObject({
  huhu: HuhuHeaderSchema("wiki")
    .extend({ id: z.string().regex(/^wiki-[a-z0-9]{5,64}$/), schema: z.literal(1) })
    .strict(),
  ...annotations,
  wiki: z.strictObject({
    scope: KnowledgeScope.optional(),
    scopeId: KnowledgeId.optional(),
    pageId: KnowledgeId.optional(),
    pageType: z.enum(["index", "schema", "usage", "entity", "topic", "relation", "metric", "open-question"]).optional(),
    generatorVersion: z.string().min(1).optional(),
    inputManifestHash: KnowledgeHash.optional(),
    rootEvidenceIds: z.array(KnowledgeId).optional(),
    checkedScopeEpoch: KnowledgeSequence.optional(),
    coverage: KnowledgeCoverage.optional(),
    generatedAt: KnowledgeInstant.optional(),
    category: z.enum(["index", "schema", "entity", "topic", "relation", "metric", "open-question"]),
    claimIds: z.array(KnowledgeId).optional(),
    sourceRefs: z.array(KnowledgeRef).optional(),
  }),
});
