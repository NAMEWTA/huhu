import {
  KNOWLEDGE_CAPABILITY_CONTRACTS,
  KnowledgeFreshness,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeRef,
  KnowledgeRevisionId,
  KnowledgeVaultPath,
} from "@huhu/contracts";
import { FRONTMATTER_RE } from "@huhu/vault/frontmatter-codec";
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
        conflictCount: z.number().int().nonnegative(),
        gapCount: z.number().int().nonnegative(),
      }),
    ),
  }),
};
export type WikiPages = z.infer<typeof wikiPages.output>;

export const GeneratedStart = "<!-- huhu:wiki:generated:start -->";
export const GeneratedEnd = "<!-- huhu:wiki:generated:end -->";

export function generatedBlocks(text: string) {
  const body = text.replace(FRONTMATTER_RE, "").replace(/^\uFEFF/, "");
  const start = body.indexOf(GeneratedStart);
  const end = body.indexOf(GeneratedEnd, start + GeneratedStart.length);
  if (
    start === -1 ||
    end === -1 ||
    body.indexOf(GeneratedStart, start + 1) !== -1 ||
    body.indexOf(GeneratedEnd, end + 1) !== -1
  )
    return;
  return {
    before: body.slice(0, start),
    generated: body.slice(start + GeneratedStart.length, end).replace(/^\r?\n|\r?\n$/g, ""),
    after: body.slice(end + GeneratedEnd.length),
  };
}

export const wikiBuildStageNames = {
  plan: "Plan",
  extractor: "Extractor",
  resolver: "Resolver",
  analyzer: "Analyzer",
  organizer: "Organizer",
  publish: "Validate / Publish",
} as const;

export const wikiActivity = {
  input: KNOWLEDGE_CAPABILITY_CONTRACTS["wiki.status"].input.pick({ scope: true }),
  output: z
    .strictObject({
      occurrenceId: z.string(),
      stage: z.enum(["plan", "extractor", "resolver", "analyzer", "organizer", "publish"]),
      modelCalls: z.int().nonnegative(),
      chargedTokens: z.int().nonnegative(),
    })
    .nullable(),
};
export type WikiActivity = z.infer<typeof wikiActivity.output>;
