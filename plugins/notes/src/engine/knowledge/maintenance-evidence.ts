import {
  KnowledgeEvidence,
  TaskRunSummarySchema,
  decodeKnowledgeRef,
  errors,
  type KnowledgeRef,
  type KnowledgeSource,
} from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { configAt, retainedFragment } from "./ingestion-store.js";
import { safeKnowledgeText, type MemoryRecord } from "./memory.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "./normalize-source.js";
import { evidencePrefix, type KnowledgeSnapshot } from "./publication.js";
import { sameScope } from "./maintenance-policy.js";

export interface MaintenanceEvidence {
  ref: KnowledgeRef;
  text: string;
  rootEvidenceIds: readonly string[];
  source: KnowledgeSource;
  workflow?: { taskId: string; attempt: string; succeeded: boolean };
  current(): boolean;
}

export function maintenanceSourceId(view: KnowledgeSnapshot, ref: KnowledgeRef) {
  const target = decodeKnowledgeRef(ref);
  if (target.kind !== "evidence" || !target.id.startsWith("evd-")) return target.id;
  return readKnowledgeRecord(view, evidencePrefix + target.id + ".json", KnowledgeEvidence)?.data.sourceId ?? target.id;
}

export async function readMaintenanceEvidence(
  catalog: KnowledgeCatalog,
  files: VaultFiles,
  view: KnowledgeSnapshot,
  row: Pick<MemoryRecord, "scope">,
  ref: KnowledgeRef,
): Promise<MaintenanceEvidence | undefined> {
  const target = decodeKnowledgeRef(ref);
  if (target.kind !== "source" && target.kind !== "evidence") return;
  const record =
    target.kind === "evidence" && target.id.startsWith("evd-")
      ? readKnowledgeRecord(view, evidencePrefix + target.id + ".json", KnowledgeEvidence)?.data
      : undefined;
  if (record && (target.revision !== record.sourceRevision || target.fragmentId !== record.fragmentId)) return;
  const source = catalog.source(record?.sourceId ?? target.id, view);
  if (
    !source ||
    !sameScope(source.scope, row.scope) ||
    !source.permissions.evidence ||
    source.admittedHash !== source.contentHash ||
    source.sourceRevision !== target.revision
  )
    return;
  if (source.coverage.state === "failed") throw errors.invalidInput("来源解析失败");
  if (source.locator.kind === "vault") {
    const path = source.locator.path;
    const file = files.read(path);
    if (!file || hashKnowledgeBytes(file.bytes) !== source.contentHash) return;
    let body = await catalog.readRevision(source.sourceId, source.sourceRevision, view);
    if (record) {
      if (record.anchor.kind !== "bytes") return;
      const bytes = Buffer.from(body).subarray(record.anchor.range.start, record.anchor.range.end);
      if (hashKnowledgeBytes(bytes) !== record.quoteHash) return;
      body = bytes.toString("utf8");
    } else if (target.kind === "evidence") {
      const retained = target.fragmentId && retainedFragment(view, source, target.fragmentId);
      if (!retained) return;
      body = retained.text;
    } else if (
      target.fragmentId &&
      target.fragmentId !== "frag-" + hashKnowledgeBytes(JSON.stringify([source.sourceId, source.sourceRevision]))
    )
      return;
    if (!safeKnowledgeText(body)) return;
    return {
      ref,
      text: body,
      source,
      rootEvidenceIds: [vaultEvidenceRoot(source.contentHash)],
      current: () => files.currentVersion(path) === file.version,
    };
  }
  const fragment = target.fragmentId && retainedFragment(view, source, target.fragmentId);
  if (!fragment || !safeKnowledgeText(fragment.text)) return;
  let workflow: MaintenanceEvidence["workflow"];
  const run = configAt(view, source.sourceId)?.data.run;
  if (run) {
    const parsed = TaskRunSummarySchema.safeParse(JSON.parse(fragment.text));
    if (
      parsed.success &&
      parsed.data.executionInput?.dispatchId === run.attemptId &&
      parsed.data.finishedAt &&
      parsed.data.result
    ) {
      workflow = {
        taskId: run.taskId,
        attempt: run.attemptId,
        succeeded: parsed.data.state === "succeeded" && parsed.data.result.kind === "result",
      };
    }
  }
  return {
    ref,
    text: fragment.text,
    source,
    rootEvidenceIds: fragment.rootEvidenceIds,
    ...(workflow && { workflow }),
    current: () => true,
  };
}
