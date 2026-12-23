import {
  KnowledgeHash,
  KnowledgeInstant,
  KnowledgeScope,
  encodeKnowledgeRef,
  type KnowledgeEvidence,
  type KnowledgeRef,
  type KnowledgeSource,
} from "@huhu/contracts";
import { z } from "zod";
import { safeKnowledgeText } from "../knowledge/memory.js";
import type { KnowledgeModel } from "../knowledge/model.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "../knowledge/normalize-source.js";
import { analyzerPrompt, extractorPrompt, organizerPrompt, resolverLimit, resolverPrompt } from "./prompts/huhu.js";

export const PAGE_TYPES = {
  entity: "entities",
  topic: "topics",
  relation: "relations",
  metric: "metrics",
  "open-question": "open_questions",
} as const;
export const wikiCategories = z.enum(["entity", "topic", "relation", "metric", "open-question"]);
export const WIKI_STAGE_VERSION = "huhu-wiki-1";
const extraction = z.strictObject({
  facts: z
    .array(
      z.strictObject({
        key: z.string().trim().min(1).max(160),
        title: z.string().trim().min(1).max(160),
        category: wikiCategories,
        predicate: z.string().min(1).max(160),
        statement: z.string().trim().min(1).max(1000),
        quote: z.string().min(1).max(2000),
        fragment: z.string().min(1),
        validFrom: KnowledgeInstant.nullable(),
        validTo: KnowledgeInstant.nullable(),
        qualifier: z.string().max(200).nullable(),
        relation: z.enum(["supports", "contradicts"]),
        origin: z.enum(["direct", "derived", "composite"]).optional(),
      }),
    )
    .max(40),
  questions: z.array(z.strictObject({ key: z.string().max(160), question: z.string().min(1).max(300) })).max(20),
});
const resolved = z.strictObject({
  questions: z
    .array(
      z.strictObject({
        id: z.string(),
        state: z.enum(["resolved", "needs-source", "still-open", "blocked"]),
        factIds: z.array(z.string()).max(10),
      }),
    )
    .max(resolverLimit),
});
const reviewed = z.strictObject({
  findings: z
    .array(
      z.strictObject({
        factId: z.string(),
        state: z.enum(["verified", "disputed"]),
        reason: z.string().min(1).max(240),
      }),
    )
    .max(120),
});
const layout = z.strictObject({ order: z.array(z.string().max(160)).max(120) });

export const wikiFact = extraction.shape.facts.element.omit({ quote: true, fragment: true, origin: true }).extend({
  evidence: z
    .array(
      z.strictObject({
        evidenceId: z.string(),
        sourceId: z.string(),
        sourceRevision: z.string(),
        fragmentId: z.string(),
        start: z.int().nonnegative(),
        end: z.int().positive(),
        quoteHash: KnowledgeHash,
        root: z.string(),
        contentHash: KnowledgeHash,
        scope: KnowledgeScope,
        relation: z.enum(["supports", "contradicts"]),
      }),
    )
    .min(1),
  id: z.string(),
  check: z.enum(["verified", "disputed"]).optional(),
});
export type WikiFact = z.infer<typeof wikiFact>;
export const wikiQuestion = z.strictObject({
  id: z.string(),
  key: z.string(),
  question: z.string(),
  state: resolved.shape.questions.element.shape.state,
  factIds: z.array(z.string()),
  sourceId: z.string(),
});
export type WikiQuestion = z.infer<typeof wikiQuestion>;
export const wikiExtraction = z.strictObject({ facts: z.array(wikiFact), questions: z.array(wikiQuestion) });
export type WikiExtraction = z.infer<typeof wikiExtraction>;

export type FrozenWikiSource = { source: KnowledgeSource; body: string };
export const evidenceRef = (value: WikiFact["evidence"][number]): KnowledgeRef =>
  encodeKnowledgeRef({
    kind: "evidence",
    id: value.evidenceId,
    revision: value.sourceRevision,
    fragmentId: value.fragmentId,
  });

export function asEvidence(value: WikiFact["evidence"][number], observedAt: string): KnowledgeEvidence {
  return {
    evidenceId: value.evidenceId,
    sourceId: value.sourceId,
    sourceRevision: value.sourceRevision,
    fragmentId: value.fragmentId,
    anchor: { kind: "bytes", range: { start: value.start, end: value.end } },
    quoteHash: value.quoteHash,
    rootEvidenceIds: [value.root],
    observedAt,
  };
}

export class WikiStageError extends Error {
  constructor(readonly reason: "invalid-evidence" | "invalid-structure" | "source-budget") {
    super(reason);
  }
}

/** Split by UTF-8 byte budget without splitting a Unicode code point; every byte is assigned once. */
function fragments(text: string) {
  const groups: { id: string; start: number; text: string }[] = [];
  let start = 0;
  let bytes = 0;
  let value = "";
  for (const char of text) {
    const length = Buffer.byteLength(char);
    if (bytes + length > 3000) {
      groups.push({ id: "frag-" + hashKnowledgeBytes(JSON.stringify([start, value])), start, text: value });
      start += bytes;
      bytes = 0;
      value = "";
    }
    value += char;
    bytes += length;
  }
  if (value) groups.push({ id: "frag-" + hashKnowledgeBytes(JSON.stringify([start, value])), start, text: value });
  return groups;
}

export async function extractWikiSource(
  model: KnowledgeModel,
  material: FrozenWikiSource,
  signal: AbortSignal,
): Promise<WikiExtraction> {
  const { source, body } = material;
  const facts: WikiFact[] = [];
  const questions: WikiQuestion[] = [];
  const blocks = fragments(body);
  if (blocks.length > 12 || !safeKnowledgeText(body)) throw new WikiStageError("source-budget");
  for (const block of blocks) {
    signal.throwIfAborted();
    const result = await model.complete(
      [
        { role: "system", content: extractorPrompt },
        {
          role: "user",
          content: JSON.stringify({
            stage: "extractor",
            sourceId: source.sourceId,
            revision: source.sourceRevision,
            fragment: block.id,
            text: block.text,
          }),
        },
      ],
      extraction,
      2400,
    );
    for (const fact of result.facts) {
      const { quote, fragment, origin, ...claim } = fact;
      if (origin && origin !== "direct") continue;
      const at = block.text.indexOf(quote);
      if (
        fragment !== block.id ||
        at < 0 ||
        !safeKnowledgeText(claim.statement) ||
        (claim.validFrom && claim.validTo && Date.parse(claim.validFrom) >= Date.parse(claim.validTo))
      )
        throw new WikiStageError("invalid-evidence");
      const start = block.start + Buffer.byteLength(block.text.slice(0, at));
      const end = start + Buffer.byteLength(quote);
      const fragmentId =
        "frag-" +
        hashKnowledgeBytes(JSON.stringify([source.sourceId, source.sourceRevision, source.scope, start, end]));
      const evidenceId = "evd-" + hashKnowledgeBytes(fragmentId);
      const hash = hashKnowledgeBytes(quote);
      const id =
        "clm-" +
        hashKnowledgeBytes(
          JSON.stringify([
            claim.key,
            claim.predicate,
            claim.statement,
            claim.qualifier,
            claim.validFrom,
            claim.validTo,
            source.scope,
          ]),
        );
      facts.push({
        ...claim,
        id,
        evidence: [
          {
            evidenceId,
            fragmentId,
            sourceId: source.sourceId,
            sourceRevision: source.sourceRevision,
            start,
            end,
            quoteHash: hash,
            root: vaultEvidenceRoot(source.contentHash),
            contentHash: source.contentHash,
            scope: source.scope,
            relation: claim.relation,
          },
        ],
      });
    }
    for (const item of result.questions) {
      questions.push({
        ...item,
        id: "question-" + hashKnowledgeBytes(JSON.stringify([source.sourceId, item.key, item.question])),
        state: "still-open",
        factIds: [],
        sourceId: source.sourceId,
      });
    }
  }
  return { facts, questions };
}

export function mergeFacts(extractions: readonly WikiExtraction[]) {
  const facts = new Map<string, WikiFact>();
  for (const batch of extractions)
    for (const fact of batch.facts) {
      const prior = facts.get(fact.id);
      if (prior) {
        const supports = new Map(prior.evidence.map((edge) => [edge.evidenceId, edge]));
        for (const edge of fact.evidence) supports.set(edge.evidenceId, edge);
        facts.set(fact.id, { ...prior, evidence: [...supports.values()] });
      } else facts.set(fact.id, fact);
    }
  return [...facts.values()];
}

export async function organizeWiki(
  model: KnowledgeModel,
  facts: WikiFact[],
  questions: WikiQuestion[],
  summaries: string[],
  quote: (edge: WikiFact["evidence"][number]) => string,
  signal: AbortSignal,
  report?: (stage: "resolver" | "analyzer" | "organizer") => void,
) {
  const factIds = new Set(facts.map(({ id }) => id));
  const pending = questions.slice(0, resolverLimit);
  if (pending.length) {
    signal.throwIfAborted();
    report?.("resolver");
    const output = await model.complete(
      [
        { role: "system", content: resolverPrompt },
        {
          role: "user",
          content: JSON.stringify({
            stage: "resolver",
            pending,
            summaries: summaries.slice(0, 6),
            facts: facts.map(({ id, statement }) => ({ id, statement })),
          }),
        },
      ],
      resolved,
      2400,
    );
    const answers = new Map(output.questions.map((answer) => [answer.id, answer]));
    if (
      answers.size !== output.questions.length ||
      output.questions.some(
        (answer) =>
          !pending.some((item) => item.id === answer.id) ||
          answer.factIds.some((id) => !factIds.has(id)) ||
          (answer.state === "resolved" && !answer.factIds.length),
      )
    ) {
      throw new WikiStageError("invalid-structure");
    }
    questions = questions.map((item) => ({ ...item, ...answers.get(item.id) }));
  }
  signal.throwIfAborted();
  report?.("analyzer");
  const analysis = await model.complete(
    [
      { role: "system", content: analyzerPrompt },
      {
        role: "user",
        content: JSON.stringify({
          stage: "analyzer",
          facts: facts.map(({ id, statement, validFrom, validTo, evidence }) => ({
            id,
            statement,
            validFrom,
            validTo,
            support: evidence.map((edge) => ({ quote: quote(edge), relation: edge.relation })),
          })),
        }),
      },
    ],
    reviewed,
    2400,
  );
  if (
    analysis.findings.some(({ factId }) => !factIds.has(factId)) ||
    new Set(analysis.findings.map(({ factId }) => factId)).size !== analysis.findings.length
  ) {
    throw new WikiStageError("invalid-structure");
  }
  const checks = new Map(analysis.findings.map(({ factId, state }) => [factId, state]));
  const keys = [...new Set([...facts.map(({ key }) => key), ...questions.map(({ key }) => key)])];
  signal.throwIfAborted();
  report?.("organizer");
  const ordered = await model.complete(
    [
      { role: "system", content: organizerPrompt },
      { role: "user", content: JSON.stringify({ stage: "organizer", keys, questions }) },
    ],
    layout,
    2400,
  );
  if (ordered.order.some((key) => !keys.includes(key)) || new Set(ordered.order).size !== ordered.order.length)
    throw new WikiStageError("invalid-structure");
  return {
    order: [...new Set([...ordered.order, ...keys])],
    facts: facts.map((fact) => ({ ...fact, check: checks.get(fact.id) ?? ("disputed" as const) })),
    questions,
  };
}
