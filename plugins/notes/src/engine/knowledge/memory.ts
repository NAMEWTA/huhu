import { randomUUID } from "node:crypto";
import { KnowledgeAdmission, KnowledgeInstant, KnowledgeOrigin, KnowledgeRef, KnowledgeScope, decodeKnowledgeRef, encodeKnowledgeRef, errors, type KnowledgeCapabilityInput } from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { patchFrontmatter, type OpStep } from "@huhu/vault";
import { z } from "zod";
import { knownAt, utcInterval, validAt } from "./bitemporal.js";
import type { ForgetPlan, KnowledgeForget } from "./forget.js";
import { deniesAdmission, knowledgeIsolated, tombstones } from "./tombstones.js";
import { knowledgeAccessResourceStep } from "./access.js";
import { DEFAULT_MANAGED_ROOTS, knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { pruneCoreReferences } from "./core-navigation.js";
import { scopeIdentity } from "./maintenance-policy.js";
import { safeEvidenceText } from "./evidence-filter.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";
import { rememberedPassage, type RememberedPassage } from "./source-passages.js";

const versions = `${KNOWLEDGE_DIR}/records/memory-versions/`;
const prefix = `${KNOWLEDGE_DIR}/records/memory/`;
const suppressed = `${KNOWLEDGE_DIR}/governance/suppressed-memory/`;
const record = z.strictObject({
  id: z.string(),
  revision: z.string(),
  path: z.string(),
  statement: z.string(),
  type: z.enum(["preference", "fact", "decision", "experience", "reference"]),
  scope: KnowledgeScope,
  sourceRefs: z.array(KnowledgeRef),
  validFrom: KnowledgeInstant.nullable(),
  validTo: KnowledgeInstant.nullable(),
  condition: z.string().optional(),
  recordedAt: KnowledgeInstant,
  supersededAt: KnowledgeInstant.nullable().optional(),
  status: KnowledgeAdmission,
  origin: KnowledgeOrigin,
  confirmed: z.boolean(),
  core: z.boolean(),
  locked: z.boolean().optional(),
  fact: z.strictObject({ subject: z.string(), attribute: z.string() }).optional(),
  replaces: KnowledgeRef.optional(),
  supersedes: KnowledgeRef.optional(),
  disputed: z.boolean().optional(),
  passages: z.array(rememberedPassage).max(12).optional(),
});
export type MemoryRecord = z.infer<typeof record>;
type Change = KnowledgeCapabilityInput<"memory.propose">;
type Write = Extract<OpStep, { action: "write" }>;

export function scopeMatches(value: KnowledgeScope, filter: KnowledgeScope = {}) {
  return Object.entries(filter).every(([key, expected]) => value[key as keyof KnowledgeScope] === expected);
}

export function memoryRef(row: MemoryRecord) {
  return encodeKnowledgeRef({ kind: "memory", id: row.id, revision: row.revision });
}

export function memoryFingerprint(input: Pick<MemoryRecord, "statement" | "scope" | "condition">) {
  const scope = Object.entries(input.scope).sort(([a], [b]) => a.localeCompare(b));
  return hashKnowledgeBytes(JSON.stringify([scope, input.condition ?? "", input.statement.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ")]));
}

export { safeEvidenceText as safeKnowledgeText };
const safeKnowledgeText = safeEvidenceText;

function memoryWrites(view: KnowledgeSnapshot, row: MemoryRecord): Write[] {
  const current = readKnowledgeRecord(view, prefix + row.id + ".json", record);
  const historical =
    current && current.data.revision !== row.revision && row.status !== "deleted"
      ? [
          knowledgeRecordStep(
            versions + row.id + "/" + current.data.revision + ".json",
            {
              ...current.data,
              supersededAt: row.recordedAt,
            },
            null,
          ),
        ]
      : [];
  const text = row.status === "deleted" ? "" : row.statement;
  const bytes = Buffer.from(
    patchFrontmatter(text + "\n", {
      huhu: { kind: "memory", id: row.id, schema: 1 },
      title: text.split("\n")[0]?.slice(0, 120) || "已遗忘",
      memory: { type: row.type, scope: row.scope, validFrom: row.validFrom, validTo: row.validTo, sources: row.sourceRefs.map(decodeKnowledgeRef).flatMap(({ id, fragmentId }) => (fragmentId ? [{ sourceId: id, fragmentId }] : [])) },
    }),
  );
  return [
    ...historical,
    ...(row.status === "deleted" ? [] : [{ action: "write" as const, path: row.path, expectedVersion: view.read(row.path)?.version ?? null, bytes }]),
    knowledgeRecordStep(prefix + row.id + ".json", row, current?.version ?? null),
    knowledgeAccessResourceStep(
      {
        id: row.id,
        path: row.path,
        scope: row.scope,
        revision: row.revision,
        contentHash: hashKnowledgeBytes(bytes),
        purposes: row.status === "active" ? ["recall", "evidence", "export"] : [],
        state: row.status === "deleted" || row.status === "retracted" ? "withdrawn" : "admitted",
      },
      view,
    ),
  ];
}

export class KnowledgeMemory {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly now: () => Date,
    private readonly validateSources: (ctx: CapabilityContext, sources: KnowledgeRef[], view?: KnowledgeSnapshot) => void,
    private readonly forgetter: KnowledgeForget,
  ) {}

  rows(view: KnowledgeSnapshot): MemoryRecord[] {
    return [...this.iterate(view)];
  }

  *iterate(view: KnowledgeSnapshot): IterableIterator<MemoryRecord> {
    for (const path of view.entries(prefix)) yield readKnowledgeRecord(view, path, record)!.data;
  }

  get(view: KnowledgeSnapshot, id: string): MemoryRecord | undefined {
    return readKnowledgeRecord(view, prefix + id + ".json", record)?.data;
  }

  versions(view: KnowledgeSnapshot, id: string): MemoryRecord[] {
    const current = this.get(view, id);
    if (!current || current.status === "deleted" || tombstones(view).some(({ entities }) => entities.includes(id))) return [];
    return [current, ...view.entries(versions + id + "/").map((file) => readKnowledgeRecord(view, file, record)!.data)];
  }

  select(view: KnowledgeSnapshot, current: MemoryRecord, at: string, known = this.now().toISOString()): MemoryRecord | undefined {
    if (current.status === "deleted") return;
    if (knownAt(current, known) && validAt(current, at)) return current;
    return this.versions(view, current.id)
      .filter((row) => knownAt(row, known) && validAt(row, at))
      .sort((left, right) => Date.parse(right.recordedAt) - Date.parse(left.recordedAt))[0];
  }

  timeline(ctx: CapabilityContext, id: string) {
    const view = this.catalog.writer.snapshot();
    const current = this.load(ctx, view, id);
    return this.versions(view, id)
      .filter((row) => this.historicalAllowed(ctx, view, current, row))
      .map((row) => ({
        ref: memoryRef(row),
        status: row.status,
        recordedAt: row.recordedAt,
        validFrom: row.validFrom,
        validTo: row.validTo,
        supersededAt: row.supersededAt ?? null,
      }));
  }

  historicalAllowed(ctx: CapabilityContext, view: KnowledgeSnapshot, current: MemoryRecord, row: MemoryRecord): boolean {
    return (
      !knowledgeIsolated(view) &&
      scopeMatches(current.scope, row.scope) &&
      scopeMatches(row.scope, current.scope) &&
      (ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(row.scope) === true) &&
      !deniesAdmission(view, row.statement, row.sourceRefs)
    );
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task);
    this.pending = next.catch(() => undefined);
    return next;
  }

  private authorize(ctx: CapabilityContext, scope: KnowledgeScope): void {
    if (ctx.caller !== "desktop" && !ctx.currentKnowledge?.().allowScope(scope)) throw errors.notFound("资料不存在或不可访问");
  }

  private validate(ctx: CapabilityContext, input: Change): void {
    if (Buffer.byteLength(input.statement) > 8000 || !safeKnowledgeText(input.statement)) throw errors.invalidInput("记忆正文过长或包含敏感指令");
    this.authorize(ctx, input.scope);
    const view = this.catalog.writer.snapshot();
    if (knowledgeIsolated(view)) throw errors.permissionDenied("需先核对恢复的知识治理");
    if (deniesAdmission(view, input.statement, input.sourceRefs)) throw errors.invalidInput("这条记忆已被遗忘");
    this.validateSources(ctx, input.sourceRefs);
  }

  private async save(ctx: CapabilityContext, view: KnowledgeSnapshot, row: MemoryRecord, extras: Write[] = [], forget?: ForgetPlan) {
    const current = view.read(prefix + row.id + ".json");
    if ((row.status === "active" || row.status === "candidate") && deniesAdmission(view, row.statement, row.sourceRefs)) throw errors.invalidInput("这条记忆已被遗忘");
    const epochs = { policyEpoch: (view.publication?.policyEpoch ?? 0) + Number(!!forget), deletionEpoch: (view.publication?.deletionEpoch ?? 0) + Number(!!forget) };
    const selected = () => [...(ctx.toolResourceIds?.("knowledge.scopes") ?? [])].sort().join("\n");
    const resourceSelection = selected();
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      epochs,
      intentKey: `memory:${ctx.parentOperationId ?? ctx.requestId}`,
      fingerprint: hashKnowledgeBytes(JSON.stringify(row)),
      writes: [...memoryWrites(view, row), ...extras, ...(forget?.writes ?? [])],
      ...(forget && { removes: forget.removes }),
      fence: (phase) => {
        ctx.assertCapabilityCurrent?.();
        if (phase === "writing") this.authorize(ctx, row.scope);
        else if (ctx.caller !== "desktop" && selected() !== resourceSelection) {
          throw errors.notFound("资料不存在或不可访问");
        }
        if (row.status === "active" || row.status === "candidate") {
          // The publication path is exclusive. At finalization its replacement is still uncommitted.
          const principal = phase === "writing" ? ctx : { signal: ctx.signal, caller: "desktop", requestId: ctx.requestId };
          this.validateSources(principal, row.sourceRefs, view);
        }
      },
    });
    this.api.events.publish("vault.fileChanged", { path: row.path, change: current ? "modified" : "created" });
    if (forget) {
      this.api.events.publish("knowledge.policyChanged", {});
      this.forgetter.schedule(forget.intent.cleanupId);
    }
    return { operationId: ctx.parentOperationId ?? receipt.opId, state: "committed" as const, commitSeq: receipt.commitSeq, ...epochs };
  }

  maintenanceWrites(view: KnowledgeSnapshot, rows: readonly MemoryRecord[]) {
    return rows.filter((row) => !deniesAdmission(view, row.statement, row.sourceRefs)).flatMap((row) => memoryWrites(view, { ...row, revision: `r${view.commitSeq + 1}`, recordedAt: this.now().toISOString(), supersededAt: null }));
  }

  stageCandidates(view: KnowledgeSnapshot, drafts: readonly (Change & Pick<MemoryRecord, "fact" | "replaces">)[]) {
    const root = this.catalog.managedRoots(view).memory;
    const existing = this.rows(view);
    const changes = new Map<string, MemoryRecord>();
    if (!root) return [];
    for (const draft of drafts) {
      const key = memoryFingerprint(draft);
      if (deniesAdmission(view, draft.statement, draft.sourceRefs) || Buffer.byteLength(draft.statement) > 8000 || !safeKnowledgeText(draft.statement) || view.read(suppressed + key + ".json")) continue;
      const validFrom = draft.validFrom ?? null;
      const identity = JSON.stringify([draft.type, validFrom, key]);
      const prior = changes.get(identity) ?? existing.find((row) => row.type === draft.type && row.validFrom === validFrom && row.status === "candidate" && memoryFingerprint(row) === key);
      const id = prior?.id ?? `mem-${randomUUID().replaceAll("-", "")}`;
      const refs = [...new Set([...(prior?.sourceRefs ?? []), ...draft.sourceRefs])];
      if (prior && prior.sourceRefs.length === refs.length && (!draft.fact || prior.fact) && (!draft.replaces || prior.replaces === draft.replaces)) continue;
      const row: MemoryRecord = {
        ...prior,
        ...draft,
        id,
        path: prior?.path ?? `${root}/${id}.md`,
        revision: `r${view.commitSeq + 1}`,
        sourceRefs: refs,
        recordedAt: this.now().toISOString(),
        validFrom,
        validTo: null,
        status: "candidate",
        origin: "third-party",
        confirmed: false,
        core: false,
      };
      changes.set(identity, row);
    }
    return [...changes.values()].flatMap((row) => memoryWrites(view, row));
  }

  remember(ctx: CapabilityContext, input: Change, proposal: boolean, passage?: RememberedPassage) {
    return this.enqueue(async () => {
      this.validate(ctx, input);
      let view = this.catalog.writer.snapshot();
      let root = this.catalog.managedRoots(view).memory;
      if (!root) {
        const preview = this.catalog.previewRoot("memory", DEFAULT_MANAGED_ROOTS.memory);
        await this.catalog.acceptRoot(preview, false);
        root = preview.root;
        view = this.catalog.writer.snapshot();
      }
      const id = `mem-${randomUUID().replaceAll("-", "")}`;
      const row: MemoryRecord = {
        ...input,
        ...(passage && { passages: [passage] }),
        id,
        revision: `r${view.commitSeq + 1}`,
        path: `${root}/${id}.md`,
        recordedAt: this.now().toISOString(),
        ...utcInterval({ validFrom: input.validFrom ?? null, validTo: input.validTo ?? null }),
        status: proposal ? "candidate" : "active",
        origin: proposal ? "third-party" : ctx.caller === "desktop" ? "owner" : "delegated",
        confirmed: !proposal && ctx.caller === "desktop",
        core: !proposal && ctx.caller === "desktop" && input.core === true,
        locked: !proposal && ctx.caller === "desktop" && (input.locked === true || input.core === true),
      };
      const key = memoryFingerprint(row);
      if (view.read(suppressed + key + ".json")) throw errors.invalidInput("这条记忆已被抑制");
      const existing = this.rows(view).find((value) => value.type === row.type && value.status === row.status && value.validFrom === row.validFrom && value.validTo === row.validTo && memoryFingerprint(value) === key);
      if (existing) {
        const refs = [...new Set([...existing.sourceRefs, ...row.sourceRefs])];
        const passages = existing.passages ?? [];
        const newPassage = passage && !passages.some((item) => item.ref === passage.ref && item.start === passage.start && item.end === passage.end) ? passage : undefined;
        if (refs.length === existing.sourceRefs.length && !newPassage)
          return {
            operationId: ctx.parentOperationId ?? ctx.requestId,
            state: "committed" as const,
            ref: memoryRef(existing),
            commitSeq: view.commitSeq,
          };
        if (newPassage && passages.length >= 12) throw errors.invalidInput("该记忆的正文选区已达到上限");
        const updated = {
          ...existing,
          ...(newPassage && { passages: [...passages, newPassage] }),
          sourceRefs: refs,
          revision: row.revision,
          recordedAt: row.recordedAt,
        };
        const result = await this.save(ctx, view, updated);
        return { operationId: result.operationId, state: result.state, commitSeq: result.commitSeq, ref: memoryRef(updated) };
      }
      const result = await this.save(ctx, view, row);
      return { operationId: result.operationId, state: result.state, commitSeq: result.commitSeq, ref: memoryRef(row) };
    });
  }

  review(ctx: CapabilityContext, id: string, input: KnowledgeCapabilityInput<"memory.review">) {
    return this.mutate(ctx, id, input.expectedRevision, async (view, row) => {
      if (row.status !== "candidate") throw errors.invalidInput("只有待审核的记忆可以裁决");
      const edit = input.action === "accept" ? input.edit : undefined;
      if (edit) this.validate(ctx, edit);
      const accepted = input.action === "accept";
      const next: MemoryRecord = {
        ...row,
        ...edit,
        revision: `r${view.commitSeq + 1}`,
        recordedAt: this.now().toISOString(),
        status: accepted ? "active" : "retracted",
        confirmed: accepted,
        core: accepted && edit?.core === true,
        ...utcInterval({ validFrom: edit ? (edit.validFrom ?? null) : row.validFrom, validTo: edit ? (edit.validTo ?? null) : row.validTo }),
      };
      const suppressionPath = suppressed + memoryFingerprint(next) + ".json";
      const extras = input.action === "reject" && input.suppressRepeat && !view.read(suppressionPath) ? [knowledgeRecordStep(suppressionPath, { kind: "rejected" }, null)] : [];
      if (accepted && row.replaces) {
        const target = decodeKnowledgeRef(row.replaces);
        const prior = this.get(view, target.id);
        if (!prior || prior.revision !== target.revision || prior.status !== "active") throw errors.versionConflict(prior?.revision ?? "");
        const sameScope = scopeMatches(next.scope, prior.scope) && scopeMatches(prior.scope, next.scope);
        const overlaps = (!prior.validTo || !next.validFrom || next.validFrom < prior.validTo) && (!next.validTo || !prior.validFrom || prior.validFrom < next.validTo);
        if (sameScope && overlaps && input.action === "accept" && input.resolution !== "keep") {
          next.supersedes = row.replaces;
          const validTo = !prior.validFrom || (next.validFrom && next.validFrom > prior.validFrom) ? next.validFrom : prior.validTo;
          extras.push(...this.maintenanceWrites(view, [{ ...prior, validTo, status: "superseded", core: false, disputed: false }]));
        } else if (sameScope && overlaps) {
          next.disputed = true;
          extras.push(...this.maintenanceWrites(view, [{ ...prior, disputed: true }]));
        }
        delete next.replaces;
      }
      next.locked = accepted && (edit?.locked === true || next.core);
      const result = await this.save(ctx, view, next, extras);
      return { operationId: result.operationId, state: result.state, commitSeq: result.commitSeq, ...(accepted && { ref: memoryRef(next) }) };
    });
  }

  removeCore(ctx: CapabilityContext, id: string, expectedRevision: string) {
    return this.mutate(ctx, id, expectedRevision, async (view, row) => {
      if (row.status !== "active") throw errors.notFound("记忆不存在或不可访问");
      const next = { ...row, core: false, locked: true, revision: `r${view.commitSeq + 1}`, recordedAt: this.now().toISOString() };
      const extras: Write[] = [];
      const root = this.catalog.managedRoots(view).core;
      if (root) {
        const path = root + "/" + hashKnowledgeBytes(scopeIdentity(row.scope)).slice(0, 24) + "/index.md";
        const file = view.read(path);
        if (file) {
          const body = file.bytes.toString("utf8");
          const current = pruneCoreReferences(body, new Set([id]));
          if (current !== body) extras.push({ action: "write", path, expectedVersion: file.version, bytes: Buffer.from(current) });
        }
      }
      const result = await this.save(ctx, view, next, extras);
      return { operationId: result.operationId, state: result.state, commitSeq: result.commitSeq, ref: memoryRef(next) };
    });
  }

  correct(ctx: CapabilityContext, id: string, input: KnowledgeCapabilityInput<"memory.correct">) {
    return this.mutate(ctx, id, input.expectedRevision, async (view, row) => {
      const coexist = input.resolution === "coexist";
      const targetId = coexist ? `mem-${randomUUID().replaceAll("-", "")}` : row.id;
      const recordedAt = this.now().toISOString();
      const revision = `r${view.commitSeq + 1}`;
      const dates = utcInterval({ validFrom: input.validFrom === undefined ? row.validFrom : input.validFrom, validTo: row.validTo });
      const next: MemoryRecord = {
        ...row,
        ...dates,
        id: targetId,
        path: row.path.replace(`${row.id}.md`, `${targetId}.md`),
        revision,
        statement: input.statement,
        locked: true,
        scope: input.scope ?? row.scope,
        recordedAt,
        supersededAt: null,
      };
      this.validate(ctx, next);
      const sameScope = scopeMatches(next.scope, row.scope) && scopeMatches(row.scope, next.scope);
      const extras: Write[] = [];
      if (coexist && sameScope && (!row.validTo || !next.validFrom || next.validFrom < row.validTo) && (!next.validTo || !row.validFrom || row.validFrom < next.validTo)) {
        next.disputed = true;
        extras.push(...memoryWrites(view, { ...row, revision, recordedAt, disputed: true }));
      } else if (!coexist && sameScope && next.validFrom && (!row.validFrom || next.validFrom > row.validFrom)) {
        const prior = { ...row, revision: revision + "-previous", recordedAt, validTo: next.validFrom, supersededAt: null, status: "superseded" as const, core: false };
        extras.push(knowledgeRecordStep(versions + id + "/" + prior.revision + ".json", prior, null));
      }
      if (!coexist && sameScope) {
        for (const rel of view.entries(versions + id + "/")) {
          const entry = readKnowledgeRecord(view, rel, record)!;
          const earlier = entry.data;
          if (earlier.supersededAt || (next.validFrom && earlier.validTo && earlier.validTo <= next.validFrom)) continue;
          extras.push(knowledgeRecordStep(rel, { ...earlier, supersededAt: recordedAt }, entry.version));
          if (next.validFrom && (!earlier.validFrom || earlier.validFrom < next.validFrom)) {
            const carry = { ...earlier, revision: revision + "-carry-" + hashKnowledgeBytes(earlier.revision).slice(0, 12), recordedAt, validTo: next.validFrom };
            extras.push(knowledgeRecordStep(versions + id + "/" + carry.revision + ".json", carry, null));
          }
        }
      }
      const result = await this.save(ctx, view, next, extras);
      return { operationId: result.operationId, state: result.state, commitSeq: result.commitSeq, ref: memoryRef(next) };
    });
  }

  forget(ctx: CapabilityContext, id: string, input: KnowledgeCapabilityInput<"memory.forget">) {
    if (input.mode === "preview") {
      const view = this.catalog.writer.snapshot();
      const row = this.load(ctx, view, id, true);
      const plan = this.forgetter.plan(view, row, this.versions(view, id));
      return { mode: "preview" as const, ref: memoryRef(row), cleanup: plan.intent.cleanup };
    }
    return this.mutate(
      ctx,
      id,
      input.expectedRevision,
      async (view, row) => {
        const plan = this.forgetter.plan(view, row, this.versions(view, id));
        const next = { ...row, revision: `r${view.commitSeq + 1}`, statement: "", sourceRefs: [], status: "deleted" as const };
        delete next.condition;
        delete next.fact;
        delete next.replaces;
        delete next.supersedes;
        delete next.passages;
        const result = await this.save(ctx, view, next, [], plan);
        return { ...result, mode: "apply" as const, cleanupId: plan.intent.cleanupId, cleanup: plan.intent.cleanup };
      },
      true,
    );
  }

  private load(ctx: CapabilityContext, view: KnowledgeSnapshot, id: string, forgetting = false) {
    const row = this.get(view, id);
    if (!row || row.status === "deleted" || knowledgeIsolated(view) || tombstones(view).some(({ entities }) => entities.includes(id))) throw errors.notFound("资料不存在或不可访问");
    this.authorize(ctx, row.scope);
    if (!(forgetting && ctx.caller === "desktop") && !ctx.currentKnowledge?.().allowReceiptId(id)) throw errors.notFound("资料不存在或不可访问");
    return row;
  }

  private mutate<T>(ctx: CapabilityContext, id: string, expected: string, apply: (view: KnowledgeSnapshot, row: MemoryRecord) => Promise<T>, forgetting = false) {
    return this.enqueue(async () => {
      const view = this.catalog.writer.snapshot();
      const row = this.load(ctx, view, id, forgetting);
      if (row.revision !== expected) throw errors.versionConflict(row.revision);
      return apply(view, row);
    });
  }
}
