import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lstatSync } from "node:fs";
import {
  HuhuError,
  decodeKnowledgeRef,
  errors,
  type KnowledgeRef,
  type KnowledgeScope,
  type KnowledgeSkillInput,
  type KnowledgeSkillOutput,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { configAt } from "./ingestion-store.js";
import { readMaintenanceEvidence, type MaintenanceEvidence } from "./maintenance-evidence.js";
import { safeKnowledgeText, scopeMatches, type KnowledgeMemory } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { KnowledgeCommit, KnowledgeSnapshot } from "./publication.js";
import { copiesEvidence, createSkillContent, skillByteLimit, skillDiagnostics } from "./skill-content.js";
import { SkillDraftRecord, skillDraftPrefix, type SkillDraft } from "./skill-drafts.js";

type Propose = KnowledgeSkillInput<"memory.skills.propose">;
type Review = KnowledgeSkillInput<"memory.skills.review">;
type Update = KnowledgeSkillInput<"memory.skills.update">;
type List = KnowledgeSkillInput<"memory.skills.list">;
type Read = KnowledgeSkillInput<"memory.skills.read">;
type Export = KnowledgeSkillInput<"memory.skills.export">;
type SkillPage = KnowledgeSkillOutput<"memory.skills.list">["skills"][number];
type SkillAdmission = (view: KnowledgeSnapshot, content: string, refs: readonly KnowledgeRef[]) => boolean;

const recordPath = (id: string) => skillDraftPrefix + id + ".json";
const dependencies = (row: { sourceRefs: readonly KnowledgeRef[]; experienceRef?: KnowledgeRef | undefined }) =>
  row.experienceRef ? [...row.sourceRefs, row.experienceRef] : row.sourceRefs;
const absent = () => errors.notFound("技能不存在或不可访问");
const owner = (ctx: CapabilityContext) => ctx.caller === "desktop" && (!ctx.subject || ctx.subject === "desktop");

export class KnowledgeSkills {
  private readonly cursorKey = randomBytes(32);

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly memory: KnowledgeMemory,
    private readonly denied: SkillAdmission,
    private readonly now = () => new Date(),
  ) {}

  private view() {
    return this.catalog.writer.snapshot();
  }

  private load(view: KnowledgeSnapshot, id: string) {
    const record = readKnowledgeRecord(view, recordPath(id), SkillDraftRecord);
    if (!record) throw absent();
    return record;
  }

  private physical(row: SkillDraft) {
    const stat = lstatSync(this.api.vault.files.abs(row.path), { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.nlink !== 1 || stat.size > skillByteLimit) return;
    const file = this.api.vault.files.read(row.path);
    if (!file || file.bytes.length > skillByteLimit) return;
    const content = new TextDecoder("utf8", { fatal: true, ignoreBOM: true });
    try {
      return { content: content.decode(file.bytes), hash: hashKnowledgeBytes(file.bytes), version: file.version };
    } catch {
      return;
    }
  }

  private allow(ctx: CapabilityContext, scope: KnowledgeScope, purpose: "recall" | "evidence" | "export") {
    return owner(ctx) || ctx.currentKnowledge?.().allowScope(scope, purpose) === true;
  }

  private async proof(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: { scope: KnowledgeScope; sourceRefs: readonly KnowledgeRef[]; experienceRef?: KnowledgeRef | undefined },
    content: string,
    forExport = false,
  ) {
    if (
      !row.sourceRefs.length ||
      this.denied(view, content, dependencies(row)) ||
      !this.allow(ctx, row.scope, "evidence") ||
      !this.allow(ctx, row.scope, "recall") ||
      (forExport && !this.allow(ctx, row.scope, "export"))
    )
      return;
    if (row.experienceRef) {
      const target = decodeKnowledgeRef(row.experienceRef);
      const experience = target.kind === "memory" && this.memory.get(view, target.id);
      if (!experience || experience.revision !== target.revision || experience.status !== "active") return;
    }
    const material: MaintenanceEvidence[] = [];
    for (const ref of row.sourceRefs) {
      ctx.signal.throwIfAborted();
      const item = await readMaintenanceEvidence(this.catalog, this.api.vault.files, view, row, ref).catch(
        (error: unknown) => {
          if (error instanceof HuhuError && ["NOT_FOUND", "VERSION_CONFLICT", "INVALID_INPUT"].includes(error.code))
            return;
          throw error;
        },
      );
      if (
        !item ||
        !item.source.permissions.recall ||
        (forExport && !item.source.permissions.export) ||
        !this.allow(ctx, item.source.scope, "evidence") ||
        !this.allow(ctx, item.source.scope, "recall") ||
        (forExport && !this.allow(ctx, item.source.scope, "export")) ||
        (item.source.locator.kind === "vault" &&
          (ctx.currentKnowledge?.().allowPath(item.source.locator.path, "evidence") === false ||
            (forExport && ctx.currentKnowledge?.().allowPath(item.source.locator.path, "export") === false)))
      )
        return;
      material.push(item);
    }
    return material;
  }

  private evidenceStamp(view: KnowledgeSnapshot, proof: readonly MaintenanceEvidence[]) {
    const records = proof.map(({ source }) => [
      source.sourceId,
      source.sourceRevision,
      configAt(view, source.sourceId)?.data.revision,
    ]);
    return hashKnowledgeBytes(JSON.stringify(records));
  }

  private recheck(ctx: CapabilityContext, view: KnowledgeSnapshot, proof?: readonly MaintenanceEvidence[]) {
    ctx.signal.throwIfAborted();
    ctx.assertCapabilityCurrent?.();
    if (this.view().commitSeq !== view.commitSeq || proof?.some((item) => !item.current())) throw absent();
  }

  private async page(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: SkillDraft,
  ): Promise<{ value: SkillPage; proof?: MaintenanceEvidence[] } | undefined> {
    const approval = row.approval;
    const evidence =
      approval?.enabled &&
      hashKnowledgeBytes(approval.content) === approval.contentHash &&
      (await this.proof(ctx, view, row, row.title + "\n" + approval.content));
    const canUse = evidence && this.evidenceStamp(view, evidence) === approval?.evidenceStamp ? evidence : undefined;
    if (!owner(ctx)) {
      if (!approval || !canUse) return;
      return {
        proof: canUse,
        value: {
          skillId: row.skillId,
          title: row.title,
          scope: row.scope,
          state: "approved",
          revision: approval.revision,
          contentHash: approval.contentHash,
          sourceRefs: row.sourceRefs,
          approved: { revision: approval.revision, contentHash: approval.contentHash },
        },
      };
    }
    const draft = this.physical(row);
    const state = approval ? (canUse ? "approved" : "suspended") : row.state;
    let reason: SkillPage["reason"];
    if (approval && !approval.enabled) reason = "disabled";
    else if (approval && !canUse) reason = evidence ? "evidence-changed" : "evidence-unavailable";
    else if (state === "suspended") reason = "revoked";
    else if (!draft) reason = "draft-missing";
    else if (approval && draft.hash !== approval.contentHash) reason = "unapproved-edit";
    return {
      ...(canUse && { proof: canUse }),
      value: {
        skillId: row.skillId,
        title: row.title,
        scope: row.scope,
        state,
        revision: row.revision,
        contentHash: draft?.hash ?? row.contentHash,
        sourceRefs: row.sourceRefs,
        ...(draft && { draftHash: draft.hash }),
        ...(approval && { approved: { revision: approval.revision, contentHash: approval.contentHash } }),
        ...(reason && { reason }),
      },
    };
  }

  private async save(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: SkillDraft,
    prior: string | null,
    writes: KnowledgeCommit["writes"],
    fence?: () => void,
  ) {
    if (this.denied(view, row.approval?.content ?? "", dependencies(row))) throw absent();
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "skill:" + (ctx.parentOperationId ?? ctx.requestId),
      fingerprint: hashKnowledgeBytes(JSON.stringify(row)),
      writes: [...writes, knowledgeRecordStep(recordPath(row.skillId), SkillDraftRecord.parse(row), prior)],
      fence: (phase) => {
        ctx.signal.throwIfAborted();
        ctx.assertCapabilityCurrent?.();
        if (phase === "writing") fence?.();
      },
    });
    return {
      skillId: row.skillId,
      operationId: ctx.parentOperationId ?? receipt.opId,
      state: "committed" as const,
      commitSeq: receipt.commitSeq,
      revision: row.revision,
      contentHash: row.contentHash,
    };
  }

  async propose(ctx: CapabilityContext, input: Propose) {
    const target = decodeKnowledgeRef(input.experienceRef);
    let view = this.view();
    const experience = target.kind === "memory" && this.memory.get(view, target.id);
    if (
      !experience ||
      experience.revision !== target.revision ||
      experience.type !== "experience" ||
      experience.status !== "active" ||
      !this.allow(ctx, experience.scope, "recall") ||
      this.denied(view, input.draft, [...experience.sourceRefs, input.experienceRef])
    )
      throw absent();
    const skillId = "skill-" + randomUUID().replaceAll("-", "");
    const draft = createSkillContent(skillId, input.title, input.draft);
    if (!draft) throw errors.invalidInput("技能前置元数据格式不合法");
    const diagnostics = skillDiagnostics(draft, skillId).diagnostics;
    if (!safeKnowledgeText(input.title) || diagnostics.includes("format") || diagnostics.includes("sensitive-data"))
      throw errors.invalidInput("技能格式不合法或包含敏感内容");
    let proof = await this.proof(ctx, view, experience, input.title + "\n" + draft);
    if (!proof || this.memory.get(view, experience.id)?.revision !== experience.revision) {
      if (owner(ctx)) throw errors.invalidInput("请核对经验来源的当前修订、召回及证据授权");
      throw absent();
    }
    let root = this.catalog.managedRoots(view).skill;
    if (!root) {
      const preview = this.catalog.previewRoot("skill");
      await this.catalog.acceptRoot(preview, false);
      root = preview.root;
      view = this.view();
      proof = await this.proof(
        ctx,
        view,
        { ...experience, experienceRef: input.experienceRef },
        input.title + "\n" + draft,
      );
    }
    if (!proof || this.memory.get(view, experience.id)?.revision !== experience.revision) throw absent();
    const bytes = Buffer.from(draft);
    const row: SkillDraft = {
      skillId,
      title: input.title,
      scope: experience.scope,
      revision: "r" + (view.commitSeq + 1),
      state: "draft",
      path: root + "/" + skillId + "/SKILL.md",
      contentHash: hashKnowledgeBytes(bytes),
      sourceRefs: experience.sourceRefs,
      rootEvidenceIds: [...new Set(proof.flatMap(({ rootEvidenceIds }) => rootEvidenceIds))].sort(),
      experienceRef: input.experienceRef,
    };
    const admitted = proof;
    return this.save(ctx, view, row, null, [{ action: "write", path: row.path, expectedVersion: null, bytes }], () => {
      if (admitted.some((item) => !item.current())) throw absent();
    });
  }

  update(ctx: CapabilityContext, input: Update) {
    if (!owner(ctx)) throw absent();
    const view = this.view();
    const { data: row, version } = this.load(view, input.skillId);
    const file = this.physical(row);
    if (input.expectedRevision !== row.revision || !file || file.hash !== input.contentHash)
      throw errors.versionConflict(row.revision);
    const diagnostics = skillDiagnostics(input.draft, row.skillId).diagnostics;
    if (
      diagnostics.includes("format") ||
      diagnostics.includes("sensitive-data") ||
      this.denied(view, input.draft, dependencies(row))
    )
      throw errors.invalidInput("技能格式不合法或包含敏感内容");
    const bytes = Buffer.from(input.draft);
    return this.save(
      ctx,
      view,
      {
        ...row,
        revision: "r" + (view.commitSeq + 1),
        contentHash: hashKnowledgeBytes(bytes),
        state: row.approval?.enabled ? "approved" : "draft",
      },
      version,
      [{ action: "write", path: row.path, expectedVersion: file.version, bytes }],
    );
  }

  async review(ctx: CapabilityContext, input: Review) {
    if (!owner(ctx)) throw absent();
    const view = this.view();
    const { data: row, version } = this.load(view, input.skillId);
    if (input.expectedRevision !== row.revision) throw errors.versionConflict(row.revision);
    const file = this.physical(row);
    const usesDraft = input.action === "approve" || input.action === "reject";
    if ((usesDraft ? file?.hash : row.approval?.contentHash) !== input.contentHash)
      throw errors.versionConflict(row.revision);
    const revision = "r" + (view.commitSeq + 1);
    let next: SkillDraft = { ...row, revision };
    let proof: MaintenanceEvidence[] | undefined;
    if (input.action === "approve") {
      const { diagnostics } = skillDiagnostics(file!.content, row.skillId);
      if (!safeKnowledgeText(row.title) || diagnostics.length)
        throw errors.invalidInput("请先补齐环境、步骤、禁用条件与验证，并处理敏感内容");
      proof = await this.proof(ctx, view, row, row.title + "\n" + file!.content);
      if (!proof) throw absent();
      next = {
        ...next,
        state: "approved",
        contentHash: file!.hash,
        approval: {
          revision,
          contentHash: file!.hash,
          content: file!.content,
          approvedAt: this.now().toISOString(),
          enabled: true,
          evidenceStamp: this.evidenceStamp(view, proof),
        },
      };
    } else if (input.action === "reject") {
      next.state = row.approval?.enabled ? "approved" : "rejected";
    } else {
      const approval = row.approval!;
      if (input.action === "enable") {
        proof = await this.proof(ctx, view, row, approval.content);
        if (!proof || this.evidenceStamp(view, proof) !== approval.evidenceStamp) throw absent();
      }
      next.state = input.action === "enable" ? "approved" : "suspended";
      if (input.action === "revoke") delete next.approval;
      else next.approval = { ...approval, enabled: input.action === "enable" };
    }
    return this.save(ctx, view, next, version, [], () => {
      if (usesDraft && this.api.vault.files.currentVersion(row.path) !== file!.version)
        throw errors.versionConflict(row.revision);
      if (proof?.some((item) => !item.current())) throw absent();
    });
  }

  private cursor(ctx: CapabilityContext, view: KnowledgeSnapshot, scope: KnowledgeScope | undefined, id: string) {
    const key = JSON.stringify([
      ctx.subject ?? ctx.caller,
      view.commitSeq,
      ctx.currentKnowledge?.().policyStamp,
      scope ?? {},
      id,
    ]);
    return id + "." + createHmac("sha256", this.cursorKey).update(key).digest("hex");
  }

  async list(ctx: CapabilityContext, input: List) {
    const view = this.view();
    const after = input.cursor?.split(".")[0];
    if (input.cursor && (!after || this.cursor(ctx, view, input.scope, after) !== input.cursor))
      throw errors.invalidInput("技能分页游标已失效");
    const rows: SkillPage[] = [];
    const material: MaintenanceEvidence[] = [];
    for (const path of view.entries(skillDraftPrefix).sort()) {
      const row = readKnowledgeRecord(view, path, SkillDraftRecord)!.data;
      if (
        (after && row.skillId <= after) ||
        !scopeMatches(row.scope, input.scope) ||
        this.denied(view, "", dependencies(row))
      )
        continue;
      const shown = await this.page(ctx, view, row);
      if (shown) {
        rows.push(shown.value);
        if (shown.proof) material.push(...shown.proof);
      }
      if (rows.length > input.limit) break;
    }
    this.recheck(ctx, view, material);
    if (rows.length <= input.limit) return { skills: rows };
    return {
      skills: rows.slice(0, input.limit),
      nextCursor: this.cursor(ctx, view, input.scope, rows[input.limit - 1]!.skillId),
    };
  }

  async read(ctx: CapabilityContext, input: Read) {
    const view = this.view();
    const { data: row } = this.load(view, input.skillId);
    const shown = await this.page(ctx, view, row);
    if (!shown || this.denied(view, "", dependencies(row))) throw absent();
    const { value: page, proof } = shown;
    const draft = owner(ctx) && input.edition !== "active";
    if (!owner(ctx) && input.edition === "draft") throw absent();
    const edition = draft
      ? this.physical(row)
      : row.approval && { content: row.approval.content, hash: row.approval.contentHash };
    const revision = draft ? row.revision : row.approval?.revision;
    if (
      (input.revision && input.revision !== revision) ||
      !edition ||
      (!draft && page.state !== "approved") ||
      this.denied(view, edition.content, dependencies(row))
    )
      throw absent();
    const budget = Math.min(
      input.budget?.maxBytes ?? skillByteLimit,
      input.budget?.maxTokens ?? skillByteLimit,
      skillByteLimit,
    );
    const { diagnostics, license } = skillDiagnostics(edition.content, row.skillId);
    const truncated = Buffer.byteLength(edition.content) > budget;
    this.recheck(ctx, view, proof);
    return {
      ...page,
      revision: revision!,
      contentHash: edition.hash,
      diagnostics,
      ...(license && { license }),
      ...(truncated ? {} : { content: edition.content }),
      truncated,
    };
  }

  async export(ctx: CapabilityContext, input: Export) {
    const view = this.view();
    const { data: row } = this.load(view, input.skillId);
    const approval = row.approval;
    if (
      !approval?.enabled ||
      hashKnowledgeBytes(approval.content) !== approval.contentHash ||
      input.revision !== approval.revision ||
      input.contentHash !== approval.contentHash ||
      skillDiagnostics(approval.content, row.skillId).diagnostics.length
    )
      throw absent();
    const proof = await this.proof(ctx, view, row, approval.content, true);
    if (
      !proof ||
      this.evidenceStamp(view, proof) !== approval.evidenceStamp ||
      copiesEvidence(
        approval.content,
        proof.map((item) => item.text),
      )
    ) {
      if (owner(ctx)) throw errors.invalidInput("导出需有来源导出授权，且技能正文不能包含私人原句或内部引用");
      throw absent();
    }
    this.recheck(ctx, view, proof);
    return {
      skillId: row.skillId,
      revision: approval.revision,
      contentHash: approval.contentHash,
      files: [{ path: row.skillId + "/SKILL.md", content: approval.content }],
    };
  }
}
