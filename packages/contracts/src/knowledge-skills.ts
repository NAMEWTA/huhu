import { z } from "zod";
import {
  KnowledgeHash,
  KnowledgeId,
  KnowledgeRef,
  KnowledgeRevisionId,
  KnowledgeScope,
  KnowledgeSequence,
} from "./knowledge.js";
import { KnowledgeBudget, KnowledgeQueryLimit } from "./knowledge-read.js";

const skillId = KnowledgeId.refine((id) => id.startsWith("skill-"));
const version = z.strictObject({ revision: KnowledgeRevisionId, contentHash: KnowledgeHash });
const subject = z.strictObject({ skillId });
const draftText = z.string().min(1).max(24_000);
const page = z.strictObject({
  skillId,
  title: z.string(),
  scope: KnowledgeScope,
  revision: KnowledgeRevisionId,
  contentHash: KnowledgeHash,
  state: z.enum(["draft", "approved", "rejected", "suspended"]),
  sourceRefs: z.array(KnowledgeRef),
  approved: version.optional(),
  draftHash: KnowledgeHash.optional(),
  reason: z
    .enum(["evidence-unavailable", "evidence-changed", "disabled", "revoked", "draft-missing", "unapproved-edit"])
    .optional(),
});
const diagnostic = z.enum(["format", "section", "sensitive-data"]);
const receipt = subject
  .extend({ operationId: z.string(), state: z.literal("committed"), commitSeq: KnowledgeSequence })
  .extend(version.shape);
const update = subject.extend({ expectedRevision: KnowledgeRevisionId, contentHash: KnowledgeHash });
export const knowledgeSkillContracts = {
  "memory.skills.propose": {
    input: z.strictObject({ experienceRef: KnowledgeRef, title: z.string().trim().min(1).max(120), draft: draftText }),
    output: receipt,
  },
  "memory.skills.update": {
    input: update.extend({ draft: draftText }),
    output: receipt,
  },
  "memory.skills.review": {
    input: update.extend({ action: z.enum(["approve", "reject", "enable", "disable", "revoke"]) }),
    output: receipt,
  },
  "memory.skills.list": {
    input: z.strictObject({
      scope: KnowledgeScope.optional(),
      cursor: z.string().min(1).max(768).optional(),
      limit: KnowledgeQueryLimit,
    }),
    output: z.strictObject({ skills: z.array(page), nextCursor: z.string().optional() }),
  },
  "memory.skills.read": {
    input: subject.extend({
      revision: KnowledgeRevisionId.optional(),
      edition: z.enum(["draft", "active"]).optional(),
      budget: KnowledgeBudget.optional(),
    }),
    output: page.extend({
      content: z.string().optional(),
      diagnostics: z.array(diagnostic),
      license: z.string().optional(),
      truncated: z.boolean(),
    }),
  },
  "memory.skills.export": {
    input: subject.extend(version.shape),
    output: subject
      .extend(version.shape)
      .extend({ files: z.array(z.strictObject({ path: z.string(), content: z.string() })) }),
  },
} as const;

export type KnowledgeSkillInput<C extends keyof typeof knowledgeSkillContracts> = z.output<
  (typeof knowledgeSkillContracts)[C]["input"]
>;
export type KnowledgeSkillOutput<C extends keyof typeof knowledgeSkillContracts> = z.output<
  (typeof knowledgeSkillContracts)[C]["output"]
>;
