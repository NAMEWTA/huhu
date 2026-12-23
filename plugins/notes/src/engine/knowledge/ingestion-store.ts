import {
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  KnowledgeEvidence,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeRevisionId,
  KnowledgeSource,
  NativeHistorySource,
  encodeKnowledgeRef,
} from "@huhu/contracts";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { containsFingerprint, deniesFragment, tombstones } from "./tombstones.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

const journal = `${KNOWLEDGE_DIR}/ingestion`;
const checkpoint = contracts["knowledge.sources.ingest"].output.shape.checkpoint.unwrap();
const Run = z.strictObject({ taskId: z.string(), runId: z.string(), attemptId: z.string() });
export const IngestionConfig = z.strictObject({
  revision: KnowledgeRevisionId,
  retain: z.boolean(),
  admission: z.enum(["explicit_only", "auto"]),
  target: NativeHistorySource.optional(),
  run: Run.optional(),
  checkpoint: checkpoint.optional(),
  tailCursor: z.string().optional(),
  complete: z.boolean().optional(),
  incompletePage: z.boolean().optional(),
});
export type IngestionConfig = z.infer<typeof IngestionConfig>;
export const IngestedFragment = KnowledgeEvidence.extend({
  eventId: z.string(),
  at: KnowledgeInstant,
  role: z.enum(["user", "assistant", "tool"]),
  text: z.string().min(1),
  inheritedEventId: z.string().optional(),
  parentEventId: z.string().optional(),
  sourceGeneration: z.int().nonnegative(),
});
export type IngestedFragment = z.infer<typeof IngestedFragment>;

export const sourceRecordPath = (id: string) => `${KNOWLEDGE_DIR}/records/sources/${KnowledgeId.parse(id)}.json`;
export const configPath = (id: string) => `${journal}/sources/${KnowledgeId.parse(id)}.json`;
export const configAt = (view: KnowledgeSnapshot, id: string) =>
  readKnowledgeRecord(view, configPath(id), IngestionConfig);
export const fragmentPrefix = (source: KnowledgeSource) =>
  `${journal}/fragments/${source.sourceId}/${source.sourceRevision}/${source.sourceGeneration}/`;
export const fragmentPaths = (view: KnowledgeSnapshot, source: KnowledgeSource) =>
  view.entries(fragmentPrefix(source)).sort();
export const fragmentAt = (view: KnowledgeSnapshot, rel: string) =>
  readKnowledgeRecord(view, rel, IngestedFragment)?.data;

export function fragmentId(sourceId: string, eventId: string) {
  return `frag-${hashKnowledgeBytes(JSON.stringify([sourceId, eventId]))}`;
}

export function suppressedFragment(view: KnowledgeSnapshot, value: IngestedFragment) {
  return tombstones(view).some(
    (row) =>
      deniesFragment(row, value.sourceId, value.fragmentId, value.quoteHash) ||
      containsFingerprint(value.text, row.content),
  );
}

export function retainedFragment(view: KnowledgeSnapshot, source: KnowledgeSource, id: string) {
  if (!configAt(view, source.sourceId)?.data.retain) return;
  const record = fragmentPaths(view, source).find((entry) => entry.endsWith(`-${id}.json`));
  const fragment = record && fragmentAt(view, record);
  if (
    fragment &&
    fragment.sourceGeneration === source.sourceGeneration &&
    hashKnowledgeBytes(fragment.text) === fragment.quoteHash &&
    !suppressedFragment(view, fragment)
  )
    return fragment;
}

export function publishFragment(source: KnowledgeSource, fragment: IngestedFragment, order: number) {
  return knowledgeRecordStep(
    `${fragmentPrefix(source)}${String(order).padStart(16, "0")}-${fragment.fragmentId}.json`,
    fragment,
    null,
  );
}

export function fragmentRef(fragment: IngestedFragment) {
  return encodeKnowledgeRef({
    kind: "evidence",
    id: fragment.sourceId,
    revision: fragment.sourceRevision,
    fragmentId: fragment.fragmentId,
  });
}
