import { z } from "zod";
import { HuhuErrorSchema } from "./errors.js";

/** User-authored notes may use names such as Wiki without joining the managed corpus. */
export const KNOWLEDGE_BASE = ".huhu/knowledge";
export const KNOWLEDGE_ROOTS = {
  evidence: `${KNOWLEDGE_BASE}/evidence`,
  wiki: `${KNOWLEDGE_BASE}/wiki`,
  skill: `${KNOWLEDGE_BASE}/skill-drafts`,
} as const;

export function isKnowledgeWikiPath(relative: string): boolean {
  if (!relative.startsWith(KNOWLEDGE_ROOTS.wiki + "/")) return false;
  return relative
    .slice(KNOWLEDGE_ROOTS.wiki.length + 1)
    .split("/")
    .every(
      (part) =>
        !!part &&
        !part.startsWith(".") &&
        part.toLowerCase() !== "node_modules" &&
        !part.includes("\\") &&
        !part.includes("\0"),
    );
}

const identityPattern = "[a-z]+-[a-z0-9]{5,64}";
const revisionPattern = "[a-z0-9][a-z0-9_-]{0,127}";
export const KnowledgeId = z.string().regex(new RegExp(`^${identityPattern}$`));
export const KnowledgeRevisionId = z.string().regex(new RegExp(`^${revisionPattern}$`));
export const KnowledgeHash = z.string().regex(/^[a-f0-9]{64}$/);
export const KnowledgeInstant = z.iso.datetime({ offset: true });
export const KnowledgeSequence = z.int().nonnegative();
// eslint-disable-next-line no-control-regex -- Vault-relative paths cannot contain C0 control characters.
const invalidVaultPathChars = /[\\:\u0000-\u001f]/u;
export const KnowledgeVaultPath = z
  .string()
  .min(1)
  .max(4096)
  .refine(
    (value) =>
      !invalidVaultPathChars.test(value) &&
      value.split("/").every((part) => part !== "" && part !== "." && part !== ".."),
    "Expected a Vault-relative path",
  );

export const KnowledgeRefKind = z.enum(["source", "wiki", "memory", "evidence"]);
export const KnowledgeRefParts = z.strictObject({
  kind: KnowledgeRefKind,
  id: KnowledgeId,
  revision: KnowledgeRevisionId,
  fragmentId: KnowledgeId.optional(),
});
export type KnowledgeRefParts = z.infer<typeof KnowledgeRefParts>;

// A ref pins one opaque revision. The fragment is a stable ID, never a line number or a path.
const refPattern = new RegExp(
  `^huhu://knowledge/(${KnowledgeRefKind.options.join("|")})/(${identityPattern})\\?revision=(${revisionPattern})(?:#fragment=(${identityPattern}))?$`,
);
export const KnowledgeRef = z.string().regex(refPattern).brand<"KnowledgeRef">();
export type KnowledgeRef = z.infer<typeof KnowledgeRef>;

export function encodeKnowledgeRef(parts: KnowledgeRefParts): KnowledgeRef {
  const { kind, id, revision, fragmentId } = KnowledgeRefParts.parse(parts);
  return KnowledgeRef.parse(
    `huhu://knowledge/${kind}/${id}?revision=${revision}${fragmentId ? `#fragment=${fragmentId}` : ""}`,
  );
}

export function decodeKnowledgeRef(ref: string): KnowledgeRefParts {
  const [, kind, id, revision, fragmentId] = refPattern.exec(KnowledgeRef.parse(ref))!;
  return KnowledgeRefParts.parse({ kind, id, revision, ...(fragmentId === undefined ? {} : { fragmentId }) });
}

export const KnowledgeScope = z.strictObject({
  scopeId: KnowledgeId.optional(),
  userId: z.string().min(1).optional(),
  agentId: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
});
export type KnowledgeScope = z.infer<typeof KnowledgeScope>;

export const KnowledgePurpose = z.enum(["recall", "evidence", "extract", "wiki", "model", "export", "skill-derive"]);
export const KnowledgeSourcePermissions = z.partialRecord(KnowledgePurpose, z.boolean());
export const KnowledgeFormat = z.enum([
  "markdown",
  "text",
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "image",
  "mail",
  "session",
  "other",
]);
export const KNOWLEDGE_INITIAL_TEXT_FORMATS = ["markdown", "text"] as const satisfies readonly z.infer<
  typeof KnowledgeFormat
>[];
export const KnowledgeSourceCoverageState = z.enum([
  "raw-only",
  "text-ready",
  "partially-parsed",
  "extracted",
  "failed",
  "unsupported",
]);

const range = z
  .strictObject({ start: KnowledgeSequence, end: KnowledgeSequence })
  .refine(({ start, end }) => end > start, "Expected a nonempty half-open range");
export const KnowledgeAnchor = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("bytes"), range }),
  z.strictObject({ kind: z.literal("page"), page: z.int().positive(), range: range.optional() }),
  z.strictObject({ kind: z.literal("paragraph"), paragraphId: KnowledgeId, range: range.optional() }),
  z.strictObject({ kind: z.literal("table"), tableId: z.string().min(1), rows: range, columns: range }),
  z.strictObject({ kind: z.literal("message"), messageId: z.string().min(1), range: range.optional() }),
]);
export type KnowledgeAnchor = z.infer<typeof KnowledgeAnchor>;

export const KnowledgeSourceCoverage = z.strictObject({
  state: KnowledgeSourceCoverageState,
  parserVersion: z.string().min(1).nullable(),
  indexedByName: z.boolean(),
  covered: z.array(KnowledgeAnchor),
  missing: z.array(z.strictObject({ anchor: KnowledgeAnchor.optional(), reason: z.string().min(1) })),
});

export const KnowledgeSessionIdentity = z.strictObject({
  coreId: z.string().min(1),
  machine: z.string().min(1),
  provider: z.string().min(1),
  profileId: z.string().min(1),
  sessionId: z.string().min(1),
  branchId: z.string().min(1).nullable(),
});
export const KnowledgeSourceLocator = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("vault"), path: KnowledgeVaultPath }),
  z.strictObject({ kind: z.literal("session"), session: KnowledgeSessionIdentity }),
  z.strictObject({ kind: z.literal("run"), runId: z.string().min(1), attemptId: z.string().min(1) }),
  z.strictObject({ kind: z.literal("external"), producerId: z.string().min(1), externalId: z.string().min(1) }),
]);
export const KnowledgeSourceKind = z.enum(["note", "attachment", "session", "run", "external", "authored"]);
export const KnowledgeSource = z.strictObject({
  sourceId: KnowledgeId,
  kind: KnowledgeSourceKind,
  format: KnowledgeFormat,
  locator: KnowledgeSourceLocator,
  contentHash: KnowledgeHash,
  sourceRevision: KnowledgeRevisionId,
  sourceGeneration: KnowledgeSequence,
  parserVersion: z.string().min(1).nullable(),
  scope: KnowledgeScope,
  admittedHash: KnowledgeHash.nullable(),
  permissions: KnowledgeSourcePermissions,
  coverage: KnowledgeSourceCoverage,
  observedAt: KnowledgeInstant,
});
export type KnowledgeSource = z.infer<typeof KnowledgeSource>;

export const KnowledgeRevision = z.strictObject({
  sourceId: KnowledgeId,
  revision: KnowledgeRevisionId,
  sourceGeneration: KnowledgeSequence,
  contentHash: KnowledgeHash,
  normalizedTextHash: KnowledgeHash.nullable(),
  parserVersion: z.string().min(1).nullable(),
  observedAt: KnowledgeInstant,
  retained: z.boolean(),
});
export type KnowledgeRevision = z.infer<typeof KnowledgeRevision>;

export const KnowledgeEvidence = z.strictObject({
  evidenceId: KnowledgeId,
  sourceId: KnowledgeId,
  sourceRevision: KnowledgeRevisionId,
  fragmentId: KnowledgeId,
  anchor: KnowledgeAnchor,
  quoteHash: KnowledgeHash,
  rootEvidenceIds: z.array(KnowledgeId).min(1),
  observedAt: KnowledgeInstant,
});
export type KnowledgeEvidence = z.infer<typeof KnowledgeEvidence>;

export const KnowledgeEvidenceRelation = z.enum(["supports", "contradicts"]);
export const KnowledgeEvidenceLink = z.strictObject({
  ref: KnowledgeRef,
  relation: KnowledgeEvidenceRelation,
});
export const KnowledgeEpistemic = z.enum(["explicit", "observed", "inferred", "disputed"]);
export const KnowledgeAdmission = z.enum(["candidate", "active", "superseded", "retracted", "deleted"]);
export const KnowledgeOrigin = z.enum(["owner", "delegated", "observed", "third-party", "system", "untrusted"]);
export const KnowledgeValidTimeFields = {
  validFrom: KnowledgeInstant.nullable(),
  validTo: KnowledgeInstant.nullable(),
};
export const KnowledgeTime = z
  .strictObject({
    ...KnowledgeValidTimeFields,
    recordedAt: KnowledgeInstant,
    supersededAt: KnowledgeInstant.nullable().optional(),
    observedAt: KnowledgeInstant.optional(),
  })
  .refine(
    ({ validFrom, validTo }) => validFrom === null || validTo === null || Date.parse(validFrom) < Date.parse(validTo),
    "validTo must be after validFrom",
  );
export const KnowledgeClaim = z.strictObject({
  claimId: KnowledgeId,
  revision: KnowledgeRevisionId,
  subjectId: KnowledgeId,
  predicate: z.string().min(1),
  value: z.json(),
  qualifier: z.string().min(1).optional(),
  basis: z.string().min(1).optional(),
  scope: KnowledgeScope,
  time: KnowledgeTime,
  evidenceRefs: z.array(KnowledgeEvidenceLink),
  rootEvidenceIds: z.array(KnowledgeId),
  epistemic: KnowledgeEpistemic,
  status: KnowledgeAdmission,
});
export type KnowledgeClaim = z.infer<typeof KnowledgeClaim>;

export const KnowledgeEpochs = z.strictObject({ policyEpoch: KnowledgeSequence, deletionEpoch: KnowledgeSequence });
export const KnowledgeCollectionVersion = z.strictObject({
  collectionId: z.string().min(1),
  membershipRulesRevision: KnowledgeSequence,
  corpusEpoch: KnowledgeSequence,
});
const manifestFile = z.strictObject({ path: KnowledgeVaultPath, contentHash: KnowledgeHash });
export const KnowledgePublicationManifest = z.strictObject({
  commitSeq: KnowledgeSequence,
  files: z.array(manifestFile.extend({ logicalPath: KnowledgeVaultPath })),
  collections: z.array(KnowledgeCollectionVersion),
});
export type KnowledgePublicationManifest = z.infer<typeof KnowledgePublicationManifest>;

export const KnowledgePublication = z.strictObject({
  formatVersion: z.literal(1),
  commitSeq: KnowledgeSequence,
  previousCommitSeq: KnowledgeSequence.nullable(),
  opId: z.string().min(1),
  ...KnowledgeEpochs.shape,
  manifest: manifestFile,
  publishedAt: KnowledgeInstant,
});
export type KnowledgePublication = z.infer<typeof KnowledgePublication>;

export const KnowledgeReason = z.enum([
  "SOURCE_CHANGED",
  "SOURCE_PENDING_RECONCILIATION",
  "REVISION_UNAVAILABLE",
  "SNAPSHOT_INVALIDATED",
  "INDEX_NOT_READY",
  "MODEL_UNAVAILABLE",
  "MATERIAL_BUDGET",
  "WIKI_STALE",
  "COVERAGE_INCOMPLETE",
]);
export type KnowledgeReason = z.infer<typeof KnowledgeReason>;
export const KnowledgeError = HuhuErrorSchema.extend({
  details: z.looseObject({ reason: KnowledgeReason }),
});

export const KNOWLEDGE_LIMITS = Object.freeze({
  queryResults: 20,
  responseChars: 8_000,
  sessionChars: 40_000,
  sessionWindowMs: 30 * 60_000,
  coreTokens: 1_500,
  coreBytes: 12_000,
  sessionReadMessages: 200,
  sessionReadChars: 32_000,
  indexedToolOutputChars: 2_000,
});
/** Runtime usage counters live under .huhu/runtime/knowledge, outside the authority/backup set. */
export const KNOWLEDGE_BUDGET_STATE_DIR = ".huhu/runtime/knowledge";
export const KNOWLEDGE_PROCESSING_DEFAULTS = Object.freeze({
  sessionIdleMinutes: 30,
  excludedSessionKinds: ["subagent", "scheduled", "heartbeat", "automation"] as const,
  skillIndependentSuccesses: 2,
  promotionIndependentRoots: 2,
  promotionDistinctCiteSessions: 2,
  promotionCiteWindowDays: 30,
  demotionWithoutCiteDays: 90,
  resolverQuestions: 10,
  resolverWebResearch: false,
});
export const KnowledgeMemoryType = z.enum(["preference", "fact", "decision", "experience", "reference"]);
export const KnowledgeCandidateBatch = z.strictObject({
  candidates: z.array(
    z.strictObject({
      type: KnowledgeMemoryType,
      statement: z.string().min(1),
      subject: z.string().min(1),
      attribute: z.string().min(1),
      condition: z.string().min(1).optional(),
      validFrom: KnowledgeInstant.optional(),
      evidence: z.array(z.strictObject({ ref: KnowledgeRef, quote: z.string().min(1) })).min(1),
      uncertainty: z.enum(["low", "medium", "high"]),
    }),
  ),
});
