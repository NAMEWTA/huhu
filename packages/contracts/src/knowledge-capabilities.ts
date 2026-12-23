import { z } from "zod";
import {
  KNOWLEDGE_LIMITS,
  KnowledgeAdmission,
  KnowledgeAnchor,
  KnowledgeEpochs,
  KnowledgeHash,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeMemoryType,
  KnowledgePurpose,
  KnowledgeReason,
  KnowledgeRef,
  KnowledgeRevisionId,
  KnowledgeScope,
  KnowledgeSequence,
  KnowledgeSessionIdentity,
  KnowledgeSource,
  KnowledgeSourcePermissions,
  KnowledgeValidTimeFields,
  KnowledgeVaultPath,
} from "./knowledge.js";
import {
  KnowledgeBudget,
  KnowledgeContextCheckInput,
  KnowledgeContextCheckOutput,
  KnowledgeContextGetInput,
  KnowledgeContextGetOutput,
  KnowledgeCoverage,
  KnowledgeDescribeInput,
  KnowledgeDescribeOutput,
  KnowledgeFreshness,
  KnowledgeQueryLimit,
  KnowledgeReadInput,
  KnowledgeReadOutput,
  KnowledgeSearchInput,
  KnowledgeSearchOutput,
} from "./knowledge-read.js";
import { knowledgeSkillContracts } from "./knowledge-skills.js";
import { automationId } from "./automation-plan-identity.js";
import { AutomationPlanSummarySchema } from "./automation-plan-model.js";
import { NativeHistorySource } from "./native-history.js";

const cursor = z.string().min(1).optional();
const expectedRevision = KnowledgeRevisionId;
const sourceId = KnowledgeId;
const scope = KnowledgeScope.optional();
const budget = KnowledgeBudget.optional();
const operationReceipt = z.strictObject({
  operationId: z.string().min(1),
  state: z.enum(["not-accepted", "committed", "pending", "unknown"]),
  ref: KnowledgeRef.optional(),
  commitSeq: KnowledgeSequence.optional(),
});
const occurrenceReceipt = operationReceipt.extend({ runId: z.string().min(1), occurrenceId: z.string().min(1) });
const sourceCheckpoint = z.strictObject({
  sourceGeneration: KnowledgeSequence,
  fileIdentity: z.string().min(1),
  byteOffset: KnowledgeSequence,
  eventId: z.string().min(1),
  parserVersion: z.string().min(1),
  sortKey: z.string().min(1),
});

const sessionRole = z.enum(["user", "assistant", "tool"]);
const sessionMessage = z.strictObject({
  eventId: z.string().min(1),
  at: KnowledgeInstant,
  role: sessionRole,
  text: z.string(),
  ref: KnowledgeRef,
  inheritedFrom: KnowledgeRef.optional(),
  parentEventId: z.string().min(1).optional(),
});
const sessionStatus = z.enum(["exact", "partial", "truncated", "missingSource"]);
const sessionSelector = z.strictObject({ sourceId, sessionId: z.string().min(1).optional(), cursor, budget });
const retention = z.boolean().default(false);
const admissionMode = z.enum(["explicit_only", "auto"]).default("explicit_only");
const sourceRegistration = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("session"), target: NativeHistorySource }),
  z.strictObject({ kind: z.literal("vault"), path: KnowledgeVaultPath }),
  z.strictObject({
    kind: z.literal("external"),
    producerId: z.string().min(1).max(256),
    externalId: z.string().min(1).max(256),
  }),
  z.strictObject({
    kind: z.literal("run"),
    taskId: z.string().min(1).max(256),
    runId: z.string().min(1).max(256),
    attemptId: z.string().min(1).max(256).describe("任务派遣 ID"),
  }),
]);
const ingestMessage = sessionMessage.omit({ ref: true, inheritedFrom: true, parentEventId: true }).extend({
  anchor: KnowledgeAnchor,
  sourceRevision: KnowledgeRevisionId,
  kind: z
    .enum(["message", "tool-receipt", "reasoning", "system", "recall", "automation", "subagent"])
    .default("message"),
  inheritedEventId: z.string().min(1).max(256).optional(),
});
const memoryChange = z
  .strictObject({
    statement: z.string().trim().min(1),
    type: KnowledgeMemoryType,
    scope: KnowledgeScope,
    sourceRefs: z.array(KnowledgeRef).default([]),
    condition: z.string().min(1).optional(),
    core: z.boolean().optional(),
    locked: z.boolean().optional(),
    validFrom: KnowledgeValidTimeFields.validFrom.optional(),
    validTo: KnowledgeValidTimeFields.validTo.optional(),
  })
  .refine(
    ({ validFrom, validTo }) => !validFrom || !validTo || Date.parse(validFrom) < Date.parse(validTo),
    "validTo must be after validFrom",
  );
const target = z.strictObject({ ref: KnowledgeRef, expectedRevision });
const forgetInput = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("preview"), ref: KnowledgeRef }),
  target.extend({ mode: z.literal("apply") }),
]);
const cleanup = z.strictObject({
  kind: z.enum([
    "source",
    "revision",
    "evidence",
    "claim",
    "index",
    "wiki",
    "memory",
    "skill",
    "shadow-history",
    "sync",
    "snapshot",
    "backup",
  ]),
  state: z.enum(["pending", "cleared", "failed", "outside-control"]),
  count: KnowledgeSequence,
  reason: z.string().min(1).optional(),
});

const cleanupStatus = z.strictObject({
  cleanupId: KnowledgeId,
  deletionEpoch: KnowledgeSequence,
  cleanup: z.array(cleanup),
});
const memoryTimeline = z.strictObject({
  ref: KnowledgeRef,
  status: KnowledgeAdmission,
  recordedAt: KnowledgeInstant,
  supersededAt: KnowledgeInstant.nullable(),
  validFrom: KnowledgeInstant.nullable(),
  validTo: KnowledgeInstant.nullable(),
});
const wikiSelector = z.strictObject({
  scope,
  collectionId: z.string().min(1).optional(),
  pageId: KnowledgeId.optional(),
  budget,
});
const wikiBuild = z.strictObject({
  buildId: KnowledgeId,
  occurrenceId: z.string().min(1),
  state: z.enum(["pending", "running", "success", "partial", "no-op", "failed", "blocked", "cancelled"]),
  coverage: KnowledgeCoverage,
  freshness: KnowledgeFreshness,
  manifest: z.strictObject({
    expected: KnowledgeSequence,
    processed: KnowledgeSequence,
    failed: KnowledgeSequence,
    skipped: KnowledgeSequence,
  }),
  work: z
    .strictObject({
      extracted: KnowledgeSequence,
      reused: KnowledgeSequence,
      backlog: KnowledgeSequence,
      pendingTopics: KnowledgeSequence,
      reviewedTopics: KnowledgeSequence,
    })
    .optional(),
  reason: KnowledgeReason.optional(),
});
const wikiDiagnostic = z.strictObject({
  code: z.string().min(1),
  message: z.string().min(1),
  severity: z.enum(["warning", "error"]),
  ref: KnowledgeRef.optional(),
});

const jobStage = z.enum([
  "ingest",
  "extract",
  "consolidate",
  "reflect",
  "promote",
  "demote",
  "compile",
  "cleanup",
  "index",
]);
const jobBlocked = z.enum(["scheduler-unavailable", "model-unconfigured", "plan-unavailable", "stage-unavailable"]);
export const KnowledgeMaintenanceUsage = z.strictObject({
  calls: KnowledgeSequence,
  chargedTokens: KnowledgeSequence,
  maxTokens: KnowledgeSequence,
  dayTokens: KnowledgeSequence,
  dailyLimit: KnowledgeSequence,
});
const job = z.strictObject({
  jobId: z.uuid(),
  stage: jobStage,
  state: z.enum(["pending", "running", "committed", "no-op", "retry", "dead-letter", "blocked", "cancelled"]),
  sourceId: sourceId.optional(),
  occurrenceId: z.uuid(),
  planId: automationId,
  planRevision: automationId,
  trigger: z.enum(["scheduled", "manual"]),
  scheduledFor: KnowledgeInstant.nullable(),
  actualAt: KnowledgeInstant.nullable(),
  batchId: KnowledgeHash.nullable(),
  completedAt: KnowledgeInstant.nullable(),
  lastSuccessfulAt: KnowledgeInstant.nullable(),
  reason: z.union([KnowledgeReason, jobBlocked]).optional(),
  updatedAt: KnowledgeInstant,
  maintenance: z
    .strictObject({
      attempt: KnowledgeSequence,
      retryAt: KnowledgeInstant.optional(),
      usage: KnowledgeMaintenanceUsage,
      changes: z.array(
        z.strictObject({
          kind: z.enum(["merged", "replacement", "disputed", "retracted", "promoted", "demoted", "skill", "skipped"]),
          ref: KnowledgeRef.optional(),
          reason: z.string(),
        }),
      ),
      reason: z.string().optional(),
    })
    .optional(),
});
const policyGrant = z.strictObject({
  subject: z.string().min(1),
  scope: KnowledgeScope,
  purposes: z.array(KnowledgePurpose),
});
export const KnowledgeVaultPurposeRule = z.strictObject({
  path: KnowledgeVaultPath.nullable(),
  scope: KnowledgeScope.optional(),
  permissions: KnowledgeSourcePermissions,
});
export type KnowledgeVaultPurposeRule = z.infer<typeof KnowledgeVaultPurposeRule>;
export const KnowledgePolicy = KnowledgeEpochs.extend({
  revision: KnowledgeRevisionId,
  grants: z.array(policyGrant),
  vaultRules: z.array(KnowledgeVaultPurposeRule).max(256),
});

/** Notes binds these schemas to static descriptors as each capability ships. */
export const KNOWLEDGE_CAPABILITY_CONTRACTS = {
  "knowledge.describe": { input: KnowledgeDescribeInput, output: KnowledgeDescribeOutput },
  "knowledge.search": { input: KnowledgeSearchInput, output: KnowledgeSearchOutput },
  "knowledge.read": { input: KnowledgeReadInput, output: KnowledgeReadOutput },
  "knowledge.context.get": { input: KnowledgeContextGetInput, output: KnowledgeContextGetOutput },
  "knowledge.context.check": { input: KnowledgeContextCheckInput, output: KnowledgeContextCheckOutput },
  "knowledge.sessions.search": {
    input: z.strictObject({
      query: z.string().trim().min(1).optional(),
      sourceId: sourceId.optional(),
      sessionId: z.string().min(1).optional(),
      scope,
      cursor,
      limit: KnowledgeQueryLimit,
      budget,
    }),
    output: z.strictObject({
      sessions: z.array(
        z.strictObject({
          sourceId,
          session: KnowledgeSessionIdentity,
          updatedAt: KnowledgeInstant,
          status: sessionStatus,
          parentSessionId: z.string().min(1).optional(),
          hits: z.array(sessionMessage),
        }),
      ),
      nextCursor: cursor,
      status: sessionStatus,
    }),
  },
  "knowledge.sessions.read": {
    input: sessionSelector.extend({
      anchorEventId: z.string().min(1).optional(),
      limit: z.int().min(1).max(KNOWLEDGE_LIMITS.sessionReadMessages).default(KNOWLEDGE_LIMITS.sessionReadMessages),
    }),
    output: z.strictObject({
      status: sessionStatus,
      messages: z.array(sessionMessage),
      nextCursor: cursor,
      previousCursor: cursor,
      treatment: z.literal("third-party-data"),
    }),
  },
  "knowledge.sources.list": {
    input: z.strictObject({ scope, path: KnowledgeVaultPath.optional(), cursor, limit: KnowledgeQueryLimit }),
    output: z.strictObject({
      sources: z.array(
        KnowledgeSource.extend({
          configurationRevision: expectedRevision,
          retain: z.boolean(),
          admission: admissionMode,
          inheritedFrom: KnowledgeVaultPath.nullable().optional(),
          checkpoint: sourceCheckpoint.optional(),
        }),
      ),
      nextCursor: cursor,
    }),
  },
  "knowledge.sources.configure": {
    input: z.strictObject({
      sourceId: sourceId.optional(),
      expectedRevision,
      permissions: KnowledgeSourcePermissions.nullable(),
      registration: sourceRegistration.optional(),
      scope,
      retain: retention,
      admission: admissionMode,
    }),
    output: operationReceipt.extend({ sourceId, configurationRevision: expectedRevision }),
  },
  "knowledge.sources.ingest": {
    input: z.strictObject({
      sourceId,
      expectedRevision,
      events: z.array(ingestMessage).min(1).max(40).optional(),
    }),
    output: operationReceipt.extend({
      accepted: KnowledgeSequence,
      rejected: KnowledgeSequence,
      checkpoint: sourceCheckpoint.optional(),
      status: sessionStatus,
      reasons: z.array(z.string()),
      more: z.boolean(),
    }),
  },
  "knowledge.restore.status": {
    input: z.strictObject({}),
    output: z.strictObject({ isolated: z.boolean(), deletionEpoch: KnowledgeSequence }),
  },
  "knowledge.restore.approve": {
    input: z.strictObject({ expectedDeletionEpoch: KnowledgeSequence }),
    output: operationReceipt,
  },
  "knowledge.cite": {
    input: z.union([
      z.strictObject({ queryId: KnowledgeId, refs: z.array(KnowledgeRef).min(1) }),
      z.strictObject({ snapshotId: KnowledgeId, refs: z.array(KnowledgeRef).min(1) }),
    ]),
    output: operationReceipt,
  },
  "memory.remember": {
    input: memoryChange.safeExtend({
      sourceSelection: z
        .strictObject({
          ref: KnowledgeRef,
          quote: z.string().min(1).max(8000),
          prefix: z.string().max(96).optional(),
          suffix: z.string().max(96).optional(),
          start: z.int().nonnegative().optional(),
          end: z.int().positive().optional(),
        })
        .refine(
          ({ start, end }) => (start === undefined ? end === undefined : end !== undefined && end > start),
          "selection offsets must form a nonempty range",
        )
        .optional(),
    }),
    output: operationReceipt,
  },
  "memory.propose": { input: memoryChange, output: operationReceipt },
  "memory.correct": {
    input: target.extend({
      statement: z.string().trim().min(1),
      reason: z.string().trim().min(1),
      validFrom: KnowledgeValidTimeFields.validFrom.optional(),
      resolution: z.enum(["correct", "coexist"]),
      scope,
    }),
    output: operationReceipt,
  },
  "memory.review": {
    input: z.discriminatedUnion("action", [
      target.extend({
        action: z.literal("accept"),
        edit: memoryChange.optional(),
        resolution: z.enum(["replace", "keep"]).optional(),
      }),
      target.extend({ action: z.literal("reject"), suppressRepeat: z.boolean().default(false) }),
    ]),
    output: operationReceipt,
  },
  "memory.forget": {
    input: forgetInput,
    output: z.discriminatedUnion("mode", [
      z.strictObject({ mode: z.literal("preview"), ref: KnowledgeRef, cleanup: z.array(cleanup) }),
      operationReceipt.extend({
        mode: z.literal("apply"),
        ...KnowledgeEpochs.shape,
        cleanupId: KnowledgeId,
        cleanup: z.array(cleanup),
      }),
    ]),
  },
  "memory.core.remove": { input: target, output: operationReceipt },
  "memory.timeline": { input: z.strictObject({ ref: KnowledgeRef }), output: z.array(memoryTimeline) },
  "memory.cleanup.list": { input: z.strictObject({}), output: z.array(cleanupStatus) },
  "memory.cleanup.read": { input: z.strictObject({ cleanupId: KnowledgeId }), output: cleanupStatus },
  "memory.cleanup.retry": { input: z.strictObject({ cleanupId: KnowledgeId }), output: cleanupStatus },
  "wiki.compile": {
    input: wikiSelector.extend({
      sourceIds: z.array(sourceId).optional(),
      mode: z.enum(["incremental", "rebuild"]).default("incremental"),
    }),
    output: occurrenceReceipt,
  },
  "wiki.status": {
    input: wikiSelector,
    output: z.strictObject({ latestAttempt: wikiBuild.nullable(), lastSuccessful: wikiBuild.nullable() }),
  },
  "wiki.lint": {
    input: wikiSelector.extend({ revision: KnowledgeRevisionId.optional() }),
    output: z.strictObject({ diagnostics: z.array(wikiDiagnostic), coverage: KnowledgeCoverage }),
  },
  "wiki.diff": {
    input: z.strictObject({
      pageId: KnowledgeId,
      fromRevision: KnowledgeRevisionId,
      toRevision: KnowledgeRevisionId,
      budget,
    }),
    output: z.strictObject({ from: KnowledgeRef, to: KnowledgeRef, diff: z.string(), truncated: z.boolean() }),
  },
  "wiki.history": {
    input: z.strictObject({ pageId: KnowledgeId }),
    output: z.array(
      z.strictObject({
        ref: KnowledgeRef,
        revision: KnowledgeRevisionId,
        at: KnowledgeInstant,
        reason: z.string(),
        current: z.boolean(),
      }),
    ),
  },
  "wiki.restore": { input: target, output: operationReceipt },
  "knowledge.jobs.plan": {
    input: z.strictObject({ stage: z.enum(["extract", "consolidate", "compile", "index"]) }),
    output: z.strictObject({
      schedulerAvailable: z.boolean(),
      plan: AutomationPlanSummarySchema.pick({
        planId: true,
        revision: true,
        title: true,
        intent: true,
        availability: true,
        nextAt: true,
      })
        .extend({ lastSuccessfulAt: KnowledgeInstant.nullable() })
        .nullable(),
    }),
  },
  "knowledge.jobs.list": {
    input: z.strictObject({
      scope,
      sourceId: sourceId.optional(),
      stage: jobStage.optional(),
      planId: automationId.optional(),
      cursor,
      limit: KnowledgeQueryLimit,
    }),
    output: z.strictObject({ jobs: z.array(job), nextCursor: cursor }),
  },
  "knowledge.jobs.read": { input: z.strictObject({ jobId: z.uuid(), planId: automationId.optional() }), output: job },
  "knowledge.jobs.run": {
    input: z.strictObject({
      stage: jobStage,
      sourceIds: z.array(sourceId).optional(),
      scope,
      budget,
      maxDailyTokens: z.int().min(100).max(1_000_000).optional(),
      batchSize: z.int().min(1).max(24).optional(),
    }),
    output: z.union([
      occurrenceReceipt,
      operationReceipt.omit({ state: true }).extend({ state: z.literal("blocked"), reason: jobBlocked }),
    ]),
  },
  "knowledge.jobs.cancel": { input: z.strictObject({ jobId: z.uuid() }), output: operationReceipt },
  ...knowledgeSkillContracts,
  "knowledge.policy.read": {
    input: z.strictObject({ subject: z.string().min(1).optional(), scope }),
    output: KnowledgePolicy,
  },
  "knowledge.policy.update": {
    input: z
      .strictObject({
        expectedRevision,
        grants: z.array(policyGrant).optional(),
        vaultRule: KnowledgeVaultPurposeRule.optional(),
      })
      .refine(
        ({ grants, vaultRule }) => grants !== undefined || vaultRule !== undefined,
        "A knowledge policy change is required",
      ),
    output: KnowledgePolicy,
  },
} as const satisfies Record<
  `knowledge.${string}` | `memory.${string}` | `wiki.${string}`,
  { input: z.ZodType; output: z.ZodType }
>;

export type KnowledgeCapabilityName = keyof typeof KNOWLEDGE_CAPABILITY_CONTRACTS;
export type KnowledgeCapabilityInput<Name extends KnowledgeCapabilityName> = z.infer<
  (typeof KNOWLEDGE_CAPABILITY_CONTRACTS)[Name]["input"]
>;
export type KnowledgeCapabilityOutput<Name extends KnowledgeCapabilityName> = z.infer<
  (typeof KNOWLEDGE_CAPABILITY_CONTRACTS)[Name]["output"]
>;
