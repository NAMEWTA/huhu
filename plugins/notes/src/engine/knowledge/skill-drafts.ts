import { KnowledgeHash, KnowledgeRef, KnowledgeScope } from "@huhu/contracts";
import { z } from "zod";
import { knowledgeRecordStep } from "./catalog.js";
import type { MaintenanceEvidence } from "./maintenance-evidence.js";
import { sameScope } from "./maintenance-policy.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeCommit, type KnowledgeSnapshot } from "./publication.js";

export const skillDraftPrefix = KNOWLEDGE_DIR + "/records/skills/";
export const SkillDraftRecord = z.strictObject({
  skillId: z.string(),
  revision: z.string(),
  title: z.string(),
  contentHash: KnowledgeHash,
  state: z.enum(["draft", "approved", "rejected", "suspended"]),
  scope: KnowledgeScope,
  path: z.string(),
  sourceRefs: z.array(KnowledgeRef),
  rootEvidenceIds: z.array(z.string()),
});

export function writeSkillDraft(
  view: KnowledgeSnapshot,
  root: string,
  scope: z.infer<typeof KnowledgeScope>,
  task: string,
  draft: {
    title: string;
    description: string;
    steps: string[];
    refs: string[];
    roots: string[];
  },
): KnowledgeCommit["writes"] {
  const identity = hashKnowledgeBytes(JSON.stringify([task, Object.entries(scope).sort()])).slice(0, 32);
  const skillId = "skill-" + identity;
  const recordPath = skillDraftPrefix + skillId + ".json";
  if (view.read(recordPath)) return [];
  const path = root + "/" + skillId + "/SKILL.md";
  const bytes = Buffer.from("---\nname: " + skillId + "\ndescription: " + JSON.stringify(draft.description) + "\n---\n\n# " + draft.title + "\n\n" + draft.steps.map((step, index) => index + 1 + ". " + step).join("\n") + "\n");
  return [
    { action: "write", path, bytes, expectedVersion: null },
    knowledgeRecordStep(
      recordPath,
      SkillDraftRecord.parse({
        skillId,
        revision: "r" + (view.commitSeq + 1),
        title: draft.title,
        contentHash: hashKnowledgeBytes(bytes),
        state: "draft",
        scope,
        path,
        sourceRefs: draft.refs,
        rootEvidenceIds: draft.roots,
      }),
      null,
    ),
  ];
}

export function repeatedWorkflow(proof: readonly MaintenanceEvidence[]) {
  const first = proof[0];
  const taskId = first?.workflow?.taskId;
  if (!first || !taskId || !proof.every(({ workflow, source }) => workflow?.taskId === taskId && workflow.succeeded && sameScope(source.scope, first.source.scope))) return;
  const pair = proof.some((left) =>
    proof.some((right) => left.workflow!.attempt !== right.workflow!.attempt && left.rootEvidenceIds.length > 0 && right.rootEvidenceIds.length > 0 && left.rootEvidenceIds.every((root) => !right.rootEvidenceIds.includes(root))),
  );
  if (!pair) return;
  const roots = [...new Set(proof.flatMap(({ rootEvidenceIds }) => rootEvidenceIds))].sort();
  return { taskId, scope: first.source.scope, roots };
}
