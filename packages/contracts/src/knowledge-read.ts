import { z } from "zod";
import {
  KNOWLEDGE_LIMITS,
  KNOWLEDGE_INITIAL_TEXT_FORMATS,
  KnowledgeAdmission,
  KnowledgeCollectionVersion,
  KnowledgeEpistemic,
  KnowledgeEpochs,
  KnowledgeEvidenceLink,
  KnowledgeFormat,
  KnowledgeHash,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeMemoryType,
  KnowledgeOrigin,
  KnowledgePurpose,
  KnowledgeRef,
  KnowledgeRefKind,
  KnowledgeRevisionId,
  KnowledgeVaultPath,
  KnowledgeScope,
  KnowledgeSequence,
  KnowledgeTime,
} from "./knowledge.js";

export const KnowledgeCorpus = z.enum(["raw", "wiki", "memory"]);
export const KnowledgeView = z.enum([...KnowledgeCorpus.options, "auto"]);
export const KnowledgeFreshnessRequirement = z.enum(["required", "allow_stale"]);
export const KnowledgeFreshness = z.strictObject({
  state: z.enum(["current", "stale", "unknown", "pending", "missing"]),
  ...KnowledgeCollectionVersion.partial().shape,
  checkedAt: KnowledgeInstant.nullable(),
  manifestRevision: KnowledgeRevisionId.nullable(),
  processedThrough: KnowledgeSequence.nullable(),
  reason: z.enum(["source_changed", "corpus_changed", "pending_build", "check_budget", "source_unreachable", "never_built", "model_unavailable"]).optional(),
});
export const KnowledgeCoverage = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("complete") }),
  z.strictObject({
    state: z.enum(["partial", "unknown"]),
    reason: z.enum(["pending_sources", "parse_failed", "unsupported_format", "truncated", "source_unreachable", "check_budget", "index_lag", "no_manifest"]),
    gaps: z.array(z.strictObject({ ref: KnowledgeRef.optional(), format: KnowledgeFormat.optional(), reason: z.string().min(1) })),
  }),
]);
export const KnowledgeEvidenceStatus = z.enum(["verified", "partial", "missing", "unavailable", "none"]);
export const KnowledgeVectorSpace = z.strictObject({
  id: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.int().positive(),
  tokenizerVersion: z.string().min(1),
});
export const KnowledgeIndexReason = z.enum([
  "model-unconfigured",
  "model-unavailable",
  "model-not-authorized",
  "extension-unavailable",
  "exact-budget",
  "budget-exhausted",
  "snapshot-changed",
  "space-mismatch",
  "index-failed",
  "index-pending",
  "index-busy",
  "operation-not-found",
]);
export const KnowledgeIndexRun = z.strictObject({
  operationId: z.string().min(1),
  state: z.enum(["running", "committed", "cancelled", "failed"]),
  reason: KnowledgeIndexReason.optional(),
});
export const KnowledgeIndexStatus = z.strictObject({
  commitSeq: KnowledgeSequence,
  indexedSeq: KnowledgeSequence,
  indexing: z.boolean(),
  partial: z.boolean(),
  vector: z.enum(["off", "sqlite-vec", "exact-cosine", "unavailable"]),
  relaxed: z.boolean(),
  generation: KnowledgeSequence.optional(),
  backlog: KnowledgeSequence.optional(),
  space: KnowledgeVectorSpace.optional(),
  reason: KnowledgeIndexReason.optional(),
  rebuild: KnowledgeIndexRun.optional(),
});
export const KnowledgeBudget = z.strictObject({
  maxTokens: z.int().positive().optional(),
  maxBytes: z.int().positive().optional(),
  maxMs: z.int().positive().optional(),
});
export const KnowledgeBudgetUsage = z.strictObject({
  returnedChars: KnowledgeSequence,
  sessionChars: KnowledgeSequence,
  sessionLimit: KnowledgeSequence,
  budgetExceeded: z.boolean(),
});
export const KnowledgeQueryLimit = z.int().min(1).max(KNOWLEDGE_LIMITS.queryResults).default(KNOWLEDGE_LIMITS.queryResults);

export const KnowledgeReadReference = z.union([
  KnowledgeRef,
  z.strictObject({
    kind: KnowledgeRefKind,
    id: KnowledgeId,
    revision: KnowledgeRevisionId.optional(),
    fragmentId: KnowledgeId.optional(),
  }),
]);
export const KnowledgeReadItem = z.strictObject({
  id: KnowledgeId,
  corpus: KnowledgeCorpus,
  contentKind: KnowledgeRefKind,
  revision: KnowledgeRevisionId,
  title: z.string(),
  path: KnowledgeVaultPath.optional(),
  sourceProperties: z.strictObject({ text: z.string(), managedKeys: z.array(z.string()) }).optional(),
  memoryType: KnowledgeMemoryType.optional(),
  ref: KnowledgeRef,
  sourceRefs: z.array(KnowledgeRef),
  claimIds: z.array(KnowledgeId),
  rootEvidenceIds: z.array(KnowledgeId),
  evidence: z.array(KnowledgeEvidenceLink),
  evidenceStatus: KnowledgeEvidenceStatus,
  freshness: KnowledgeFreshness,
  coverage: KnowledgeCoverage,
  trust: z.strictObject({
    origin: KnowledgeOrigin,
    status: KnowledgeAdmission,
    epistemic: KnowledgeEpistemic,
    confirmed: z.boolean(),
    independentRoots: KnowledgeSequence,
  }),
  time: KnowledgeTime,
  applicability: z.strictObject({ scope: KnowledgeScope, condition: z.string().optional() }),
});
export type KnowledgeReadItem = z.infer<typeof KnowledgeReadItem>;

export const KnowledgeDescribeInput = z.strictObject({ scope: KnowledgeScope.optional(), budget: KnowledgeBudget.optional() });
export const KnowledgeDescribeOutput = z.strictObject({
  contractVersion: z.literal(1),
  collections: z.array(
    KnowledgeCollectionVersion.extend({
      scope: KnowledgeScope,
      title: z.string(),
      views: z.array(KnowledgeView),
      coverage: KnowledgeCoverage,
    }),
  ),
  textFormats: z.array(z.enum(KNOWLEDGE_INITIAL_TEXT_FORMATS)),
  index: KnowledgeIndexStatus,
  model: z.enum(["configured", "unconfigured", "unavailable"]),
  readOrder: z.array(z.enum(["describe", "context", "search", "read", "evidence"])),
  ...KnowledgeEpochs.shape,
});

export const KnowledgePassage = z.strictObject({
  exact: z.string().min(1).max(8000),
  prefix: z.string().max(96),
  suffix: z.string().max(96),
  start: z.int().nonnegative(),
  end: z.int().positive(),
});
export type KnowledgePassage = z.infer<typeof KnowledgePassage>;

export const KnowledgeSearchInput = z
  .strictObject({
    query: z.string().trim().min(1).max(KNOWLEDGE_LIMITS.responseChars),
    collectionId: z.string().min(1).optional(),
    view: KnowledgeView.default("auto"),
    sourcePath: KnowledgeVaultPath.optional(),
    scope: KnowledgeScope.optional(),
    validAt: KnowledgeInstant.optional(),
    knownAt: KnowledgeInstant.optional(),
    freshness: KnowledgeFreshnessRequirement.default("required"),
    limit: KnowledgeQueryLimit,
    budget: KnowledgeBudget.optional(),
    cursor: z.string().min(1).optional(),
  })
  .refine(({ sourcePath, view }) => sourcePath === undefined || view === "memory", "sourcePath requires the memory view");
export const KnowledgeSearchOutput = z.strictObject({
  queryId: KnowledgeId,
  hits: z.array(
    KnowledgeReadItem.extend({
      snippet: z.string().optional(),
      sourcePassages: z.array(z.discriminatedUnion("state", [z.strictObject({ state: z.literal("located"), passage: KnowledgePassage }), z.strictObject({ state: z.literal("unavailable") })])).optional(),
      relevance: z.strictObject({ rank: z.int().positive(), lanes: z.array(z.enum(["exact", "fts", "vector"])) }),
    }),
  ),
  budget: KnowledgeBudgetUsage,
  index: KnowledgeIndexStatus,
  indexLag: KnowledgeSequence,
  freshness: KnowledgeFreshness,
  coverage: KnowledgeCoverage,
  evidenceStatus: KnowledgeEvidenceStatus,
  route: z.strictObject({
    requested: KnowledgeView,
    used: z.array(KnowledgeCorpus),
    reason: z.enum(["explicit_view", "exact_source", "wiki_match", "memory_match", "wiki_stale", "coverage_incomplete", "evidence_missing", "no_wiki"]),
    wikiProcessedThrough: KnowledgeSequence.optional(),
  }),
  ...KnowledgeEpochs.shape,
  dropped: KnowledgeSequence,
  nextCursor: z.string().min(1).optional(),
});

export const KnowledgeReadInput = z.strictObject({
  ref: KnowledgeReadReference,
  section: z.string().min(1).optional(),
  freshness: KnowledgeFreshnessRequirement.default("required"),
  budget: KnowledgeBudget.optional(),
  cursor: z.string().min(1).optional(),
});
export const KnowledgeReadOutput = KnowledgeReadItem.extend({
  content: z.string().optional(),
  truncated: z.boolean(),
  nextCursor: z.string().min(1).optional(),
  budget: KnowledgeBudgetUsage,
  indexLag: KnowledgeSequence,
  ...KnowledgeEpochs.shape,
});

export const KnowledgeContextGetInput = z.strictObject({
  scope: KnowledgeScope.optional(),
  purpose: KnowledgePurpose.default("recall"),
  maxTokens: z.int().positive().max(KNOWLEDGE_LIMITS.coreTokens).default(KNOWLEDGE_LIMITS.coreTokens),
  maxBytes: z.int().positive().max(KNOWLEDGE_LIMITS.coreBytes).default(KNOWLEDGE_LIMITS.coreBytes),
});
export const KnowledgeContextGetOutput = z.strictObject({
  snapshotId: KnowledgeId,
  vaultInstance: z.string().min(1),
  knowledgeRevision: KnowledgeRevisionId,
  ...KnowledgeEpochs.shape,
  contentHash: KnowledgeHash,
  items: z.array(
    KnowledgeReadItem.pick({ contentKind: true, id: true, revision: true, ref: true, sourceRefs: true, claimIds: true, rootEvidenceIds: true }).extend({
      title: z.string(),
      summary: z.string().optional(),
    }),
  ),
  tokens: z.union([z.strictObject({ tokenCount: KnowledgeSequence }), z.strictObject({ estimatedTokens: KnowledgeSequence })]),
  expiresAt: KnowledgeInstant,
  omittedCount: KnowledgeSequence,
  truncated: z.boolean(),
  budget: KnowledgeBudgetUsage,
  freshness: KnowledgeFreshness,
  coverage: KnowledgeCoverage,
  evidenceStatus: KnowledgeEvidenceStatus,
  indexLag: KnowledgeSequence,
});
export const KnowledgeContextCheckInput = KnowledgeEpochs.partial().extend({ snapshotId: KnowledgeId });
export const KnowledgeContextCheckOutput = z.discriminatedUnion("valid", [
  KnowledgeEpochs.extend({ valid: z.literal(true) }),
  KnowledgeEpochs.extend({
    valid: z.literal(false),
    reason: z.literal("SNAPSHOT_INVALIDATED"),
    rebuildRequired: z.boolean(),
    invalidatedRefs: z.array(KnowledgeRef),
  }),
]);
