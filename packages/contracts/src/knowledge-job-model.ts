import { z } from "zod";
import {
  KnowledgeHash,
  KnowledgeId,
  KnowledgeInstant,
  KnowledgeReason,
  KnowledgeRef,
  KnowledgeSequence,
} from "./knowledge.js";
import { automationId } from "./automation-plan-identity.js";

const sourceId = KnowledgeId;
export const jobStage = z.enum([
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
export const jobBlocked = z.enum([
  "scheduler-unavailable",
  "model-unconfigured",
  "plan-unavailable",
  "stage-unavailable",
]);
export const KnowledgeMaintenanceUsage = z.strictObject({
  calls: KnowledgeSequence,
  chargedTokens: KnowledgeSequence,
  maxTokens: KnowledgeSequence,
  dayTokens: KnowledgeSequence,
  dailyLimit: KnowledgeSequence,
});
export const job = z.strictObject({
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
