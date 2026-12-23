import { createHash } from "node:crypto";
import {
  decodeKnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
} from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import { versionOf } from "@huhu/vault";
import { knowledgeAccessResourceStep } from "../knowledge/access.js";
import { knowledgeRecordStep } from "../knowledge/catalog.js";
import { hashKnowledgeBytes } from "../knowledge/normalize-source.js";
import { deniesAdmission, knowledgeIsolated, tombstones } from "../knowledge/tombstones.js";
import { evidenceRef } from "./pipeline.js";
import { generatedBlocks } from "../../shared/wiki.js";
import { pageRef, PREFIX, type WikiStore } from "./store.js";

const absent = () => errors.notFound("资料不存在或不可访问");

export async function restoreWiki(
  store: WikiStore,
  ctx: CapabilityContext,
  input: KnowledgeCapabilityInput<"wiki.restore">,
): Promise<KnowledgeCapabilityOutput<"wiki.restore">> {
  const target = decodeKnowledgeRef(input.ref);
  const view = store.catalog.writer.snapshot();
  const current = target.kind === "wiki" && store.page(view, target.id);
  const build = current && store.build(view, current.collection.collectionId);
  if (
    ctx.caller !== "desktop" ||
    !current ||
    !build ||
    !build.pageIds.includes(current.id) ||
    knowledgeIsolated(view) ||
    ctx.currentKnowledge?.().allowPath(current.path) === false
  )
    throw absent();
  if (input.expectedRevision !== current.revision) throw errors.versionConflict(current.revision);
  if (
    current.revision === target.revision ||
    ["schema", "usage", "index", "open-question"].includes(current.category)
  ) {
    throw errors.invalidInput("请选择主题页的其他历史修订");
  }
  const earlier = store.revision(view, target.id, target.revision);
  const root = store.catalog.managedRoots(view).wiki;
  const deletionEpoch = view.publication?.deletionEpoch ?? 0;
  const policyEpoch = view.publication?.policyEpoch ?? 0;
  if (
    !root ||
    !earlier ||
    (earlier.authoredEpoch !== undefined && earlier.authoredEpoch !== deletionEpoch) ||
    tombstones(view).some((row) => row.entities.includes(earlier.id) && build.deletionEpoch < row.deletionEpoch) ||
    earlier.links.some((id) => !build.pageIds.includes(id))
  )
    throw absent();

  const currentFile = store.api.vault.files.read(current.path);
  const blocks = currentFile && generatedBlocks(currentFile.bytes.toString("utf8"));
  if (!currentFile || !blocks || current.override || blocks.generated !== current.generated)
    throw errors.invalidInput("生成区有人工改动，请先保存并核对");
  const draftPath = ".huhu/drafts/note-" + createHash("sha1").update(current.path).digest("hex").slice(0, 16) + ".json";
  const proof = new Map<string, string>();
  for (const id of new Set([
    ...earlier.sourceIds,
    ...(earlier.authoredScope ?? []).map(({ id }) => id),
    ...(current.authoredScope ?? []).map(({ id }) => id),
  ])) {
    const source = store.sourceAvailable(view, id, earlier.scope);
    if (!source || source.locator.kind !== "vault" || source.admittedHash !== source.contentHash) throw absent();
    const rel = store.catalog.registeredFilePath(id, source.locator.path);
    const file = store.api.vault.files.read(rel);
    if (!file || hashKnowledgeBytes(file.bytes) !== source.contentHash) throw absent();
    proof.set(rel, file.version);
  }
  for (const fact of earlier.facts) {
    if (deniesAdmission(view, fact.statement, fact.evidence.map(evidenceRef))) throw absent();
    for (const edge of fact.evidence) {
      if (store.catalog.source(edge.sourceId, view)?.sourceRevision !== edge.sourceRevision) throw absent();
      const body = await store.catalog.readRevision(edge.sourceId, edge.sourceRevision, view);
      if (hashKnowledgeBytes(Buffer.from(body).subarray(edge.start, edge.end)) !== edge.quoteHash) throw absent();
    }
  }
  for (const question of earlier.questions) {
    if (deniesAdmission(view, question.question, [])) throw absent();
    const source = store.catalog.source(question.sourceId, view);
    if (!source || Date.parse(source.observedAt) > Date.parse(earlier.generatedAt)) throw absent();
  }
  if (deniesAdmission(view, earlier.override?.generated ?? earlier.generated, earlier.sourceRefs)) throw absent();

  const fingerprint = hashKnowledgeBytes(JSON.stringify([view.commitSeq, input]));
  const dependencies = [
    ...new Map(
      [...earlier.sourceIds.map((id) => ({ id, scope: earlier.scope })), ...(current.authoredScope ?? [])].map(
        (row) => [row.id, row],
      ),
    ).values(),
  ];
  const restored = store.prepare(
    { ...earlier, generated: earlier.override?.generated ?? earlier.generated },
    root + "/" + store.scopeFolder(current.scope),
    build.collection,
    current.scope,
    { inputManifestHash: fingerprint, generatedAt: new Date().toISOString(), coverage: earlier.coverage },
    current,
    { bindings: dependencies, deletionEpoch },
    "恢复历史生成区",
  );
  if (restored.path !== current.path || restored.version !== currentFile.version)
    throw errors.versionConflict(current.revision);
  const renderedVersion = versionOf(restored.steps[0]!.bytes);
  const publicationPath = PREFIX.builds + build.collection.collectionId + ".json";
  const receipt = await store.catalog.writer.commit({
    expectedCommitSeq: view.commitSeq,
    expectedEpochs: { policyEpoch, deletionEpoch },
    intentKey: "wiki-restore:" + (ctx.parentOperationId ?? ctx.requestId),
    fingerprint,
    writes: [
      ...restored.steps,
      ...store.pageSteps(view, restored.page),
      knowledgeAccessResourceStep(
        {
          id: current.id,
          path: current.path,
          scope: current.scope,
          revision: restored.page.revision,
          contentHash: restored.page.renderedHash,
          purposes: ["recall", "evidence", "export"],
          state: "admitted",
          wiki: { deletionEpoch, sources: dependencies, editable: true },
        },
        view,
      ),
      knowledgeRecordStep(
        publicationPath,
        {
          ...build,
          inputFingerprint: fingerprint,
          build: { ...build.build, freshness: { ...build.build.freshness, state: "stale", reason: "source_changed" } },
        },
        view.read(publicationPath)!.version,
      ),
    ],
    fence: (phase) => {
      ctx.assertCapabilityCurrent?.();
      if (store.api.vault.files.exists(draftPath)) throw errors.invalidInput("当前页面有未保存草稿，请先处理草稿");
      const version = store.api.vault.files.currentVersion(current.path);
      if (version !== renderedVersion && (phase === "finalizing" || version !== currentFile.version))
        throw errors.versionConflict(version ?? "");
      for (const [rel, version] of proof)
        if (store.api.vault.files.currentVersion(rel) !== version) throw errors.versionConflict(version);
    },
  });
  store.api.events.publish("vault.fileChanged", { path: current.path, change: "modified" });
  store.api.events.publish("entity.changed", { kind: "wiki-build", id: build.collection.collectionId, op: "updated" });
  return {
    operationId: ctx.parentOperationId ?? receipt.opId,
    state: "committed",
    commitSeq: receipt.commitSeq,
    ref: pageRef(restored.page),
  };
}
