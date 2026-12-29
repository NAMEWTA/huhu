import { randomUUID } from "node:crypto";
import {
  MemoryFrontmatterSchema,
  KnowledgeAdmission,
  KnowledgeInstant,
  KnowledgeOrigin,
  KnowledgeRef,
  KnowledgeScope,
  decodeKnowledgeRef,
  encodeKnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { parseFrontmatter, patchFrontmatter, replaceBody, type OpStep } from "@huhu/vault";
import { z } from "zod";
import { knownAt, utcInterval, validAt } from "./bitemporal.js";
import type { ForgetPlan, KnowledgeForget } from "./forget.js";
import { deniesAdmission, knowledgeIsolated, tombstones } from "./tombstones.js";
import { knowledgeAccessResourceStep, localDocumentReader, permitsArchive } from "./access.js";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import type { LexicalFields } from "./lexical.js";
import { memoryNavigation, memoryTitle, pruneCoreReferences } from "./core-navigation.js";
import { collectionId, documentFields, type DocumentEdit } from "./documents.js";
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
  return hashKnowledgeBytes(
    JSON.stringify([
      scope,
      input.condition ?? "",
      input.statement.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " "),
    ]),
  );
}

export { safeEvidenceText as safeKnowledgeText };
const safeKnowledgeText = safeEvidenceText;

const metadata = record.omit({ statement: true }).extend({ contentHash: z.string() });
type Metadata = z.infer<typeof metadata>;
const revisionBase = (id: string, revision: string) => versions + id + "/" + revision;
const revisionFile = (id: string, revision: string) => revisionBase(id, revision) + ".md";
const activePage = (row: Pick<MemoryRecord, "status">) => row.status === "active";

function render(row: MemoryRecord, before?: string) {
  const prior = before && parseFrontmatter(before);
  const authored =
    prior && prior.data.title !== memoryTitle({ ...row, statement: prior.doc.body.trim() })
      ? prior.data.title
      : undefined;
  const label = memoryTitle(row, typeof authored === "string" ? authored : undefined);
  const header = patchFrontmatter(before ?? "", {
    huhu: { kind: "memory", id: row.id, schema: 1 },
    title: label,
    memory: {
      type: row.type,
      scope: row.scope,
      validFrom: row.validFrom,
      validTo: row.validTo,
      sources: row.sourceRefs,
      ...(row.condition && { condition: row.condition }),
    },
  });
  return replaceBody(header, row.statement + "\n");
}

function governance(row: MemoryRecord, bytes: Buffer): Metadata {
  const { statement: _statement, ...fields } = row;
  return metadata.parse({ ...fields, contentHash: hashKnowledgeBytes(bytes) });
}

function versionSteps(row: MemoryRecord): Write[] {
  const bytes = Buffer.from(render(row));
  return [
    { action: "write", path: revisionFile(row.id, row.revision), expectedVersion: null, bytes },
    knowledgeRecordStep(revisionBase(row.id, row.revision) + ".json", governance(row, bytes), null),
  ];
}

function readMemory(
  view: KnowledgeSnapshot,
  data: Metadata,
  historical = false,
  lexical?: LexicalFields,
): MemoryRecord | undefined {
  if (data.status === "deleted" || (!historical && data.status === "retracted")) return;
  const path = !historical && activePage(data) ? data.path : revisionFile(data.id, data.revision);
  try {
    const file = view.read(path);
    if (!file || hashKnowledgeBytes(file.bytes) !== data.contentHash) return;
    const text = file.bytes.toString("utf8");
    const { contentHash, ...row } = data;
    const stamp = lexical && hashKnowledgeBytes(JSON.stringify(row));
    const offset = stamp && lexical?.memory(data.id, contentHash, stamp);
    if (typeof offset === "number") return { ...row, statement: text.slice(offset).trim() };
    const parsed = parseFrontmatter(text);
    const header = MemoryFrontmatterSchema.safeParse(parsed.data);
    if (parsed.errors.length || !header.success || header.data.huhu.id !== data.id) return;
    const { memory } = header.data;
    // An offset is reusable only when the verified page agrees with every
    // projected header field. References always come from the new read.
    if (
      stamp &&
      memory.type === row.type &&
      (memory.validFrom ?? null) === row.validFrom &&
      (memory.validTo ?? null) === row.validTo &&
      memory.condition === row.condition &&
      JSON.stringify(memory.sources) === JSON.stringify(row.sourceRefs)
    ) {
      lexical?.memory(data.id, contentHash, stamp, text.length - parsed.doc.body.length);
    }
    return {
      ...row,
      statement: parsed.doc.body.trim(),
      type: memory.type,
      validFrom: memory.validFrom ?? null,
      validTo: memory.validTo ?? null,
      condition: memory.condition,
      sourceRefs: memory.sources,
    };
  } catch {
    // A missing, replaced or unparseable page is never served from the revision archive.
    return;
  }
}

export function directoryMemories(
  catalog: KnowledgeCatalog,
  view: KnowledgeSnapshot,
  scope: KnowledgeScope,
  at: string,
  edits?: ReadonlyMap<string, MemoryRecord>,
) {
  const permitted = localDocumentReader(catalog, view);
  return view.entries(prefix).flatMap((path) => {
    const data = readKnowledgeRecord(view, path, metadata)!.data;
    if (
      data.status !== "active" ||
      !scopeMatches(data.scope, scope) ||
      !scopeMatches(scope, data.scope) ||
      !catalog.documents.available(data.id) ||
      !permitted(data.id)
    )
      return [];
    const row = edits?.get(data.id) ?? readMemory(view, data);
    if (
      !row ||
      row.status !== "active" ||
      row.disputed ||
      (row.validFrom && row.validFrom > at) ||
      (row.validTo && row.validTo <= at) ||
      deniesAdmission(view, row.statement, row.sourceRefs)
    )
      return [];
    const file = view.live(row.path);
    if (!file || hashKnowledgeBytes(file.bytes) !== data.contentHash) return [];
    const title = parseFrontmatter(file.bytes.toString("utf8")).data.title;
    return [memoryNavigation(row, 0, typeof title === "string" ? title : undefined)];
  });
}

export class KnowledgeMemory {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly api: HuhuApi,
    private readonly catalog: KnowledgeCatalog,
    private readonly now: () => Date,
    private readonly validateSources: (
      ctx: CapabilityContext,
      sources: KnowledgeRef[],
      view?: KnowledgeSnapshot,
    ) => void,
    private readonly forgetter: KnowledgeForget,
  ) {
    catalog.documents.register(
      "memory",
      // A removal can retire the page without changing its revision. Let the next memory
      // command read the committed catalog sequence, while keeping the edit's original snapshot.
      (edit) => this.enqueue(() => this.publishEdit(edit)),
      (ctx, refs, view) => this.validateSources(ctx, refs, view),
    );
  }

  private pathFor(view: KnowledgeSnapshot, row: Pick<MemoryRecord, "id" | "scope">) {
    const root = this.catalog.managedRoots(view).wiki;
    if (!root) throw errors.notFound("Wiki 根尚未接纳");
    return `${root}/${collectionId(this.api.vault.vaultId, row.scope)}/memories/${row.id}.md`;
  }

  private memoryWrites(view: KnowledgeSnapshot, row: MemoryRecord, edit?: DocumentEdit): Write[] {
    const key = prefix + row.id + ".json";
    const current = readKnowledgeRecord(view, key, metadata);
    const old = current?.data;
    const prior = old && view.read(revisionFile(old.id, old.revision))?.bytes.toString("utf8");
    if (old && (!prior || hashKnowledgeBytes(prior) !== old.contentHash)) throw errors.versionConflict(old.revision);
    const deleted = row.status === "deleted";
    const text = deleted ? "" : (edit?.text ?? render(row, prior));
    if (!deleted) this.catalog.documents.validate(row.path, text, "memory");
    const bytes = Buffer.from(text);
    const data = governance(row, bytes);
    if (deleted && old) data.contentHash = old.contentHash;
    const steps: Write[] = [];
    if (old && old.revision !== row.revision && (!deleted || edit)) {
      steps.push(
        knowledgeRecordStep(
          revisionBase(row.id, old.revision) + ".json",
          { ...old, supersededAt: row.recordedAt },
          null,
        ),
      );
    }
    if (!deleted) {
      steps.push({ action: "write", path: revisionFile(row.id, row.revision), bytes, expectedVersion: null });
      if (activePage(row) && (!edit || edit.expectedVersion !== undefined)) {
        const expectedVersion = old && activePage(old) && old.path === row.path ? view.read(row.path)?.version : null;
        if (expectedVersion === undefined || (edit && expectedVersion !== edit.expectedVersion))
          throw errors.versionConflict(expectedVersion ?? "");
        steps.push({ action: "write", path: row.path, expectedVersion, bytes });
      }
    }
    steps.push(
      knowledgeRecordStep(key, data, current?.version ?? null),
      knowledgeAccessResourceStep(
        {
          id: row.id,
          path: row.path,
          scope: row.scope,
          revision: row.revision,
          contentHash: data.contentHash,
          purposes: row.status === "active" ? ["recall", "evidence", "export"] : [],
          state: deleted || row.status === "retracted" ? "withdrawn" : "admitted",
        },
        view,
      ),
    );
    return steps;
  }

  private async publishEdit(edit: DocumentEdit) {
    const { view, resource, path, text } = edit;
    const old = readKnowledgeRecord(view, prefix + resource.id + ".json", metadata)?.data;
    if (
      !old ||
      old.status !== "active" ||
      old.revision !== resource.revision ||
      old.contentHash !== resource.contentHash ||
      tombstones(view).some(({ entities }) => entities.includes(resource.id))
    )
      throw errors.notFound("记忆已失效");
    const original = view.read(revisionFile(old.id, old.revision));
    if (!original || hashKnowledgeBytes(original.bytes) !== resource.contentHash)
      throw errors.versionConflict(old.revision);
    const before = original.bytes.toString("utf8");
    const statement =
      text === null ? "" : this.catalog.documents.validate(path, text, "memory", before).doc.body.trim();
    const ctx = { caller: "desktop", requestId: randomUUID(), signal: new AbortController().signal };
    if (text !== null) {
      if (
        old.locked ||
        !old.confirmed ||
        !statement ||
        Buffer.byteLength(statement) > 8000 ||
        deniesAdmission(view, text, old.sourceRefs)
      )
        throw errors.versionConflict(old.revision);
      this.validateSources(ctx, old.sourceRefs, view);
    }
    const { contentHash: _hash, ...recorded } = old;
    // Removal withdraws the last accepted revision. It does not create a new Markdown revision.
    const row: MemoryRecord = {
      ...recorded,
      path,
      statement,
      revision: text === null ? old.revision : `r${view.commitSeq + 1}`,
      recordedAt: this.now().toISOString(),
      ...(text === null && { status: "deleted", core: false }),
    };
    const contentHash = text === null ? null : hashKnowledgeBytes(text);
    const fingerprint = hashKnowledgeBytes(JSON.stringify([old.id, old.revision, path, contentHash]));
    await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "memory-edit:" + fingerprint,
      fingerprint,
      writes: this.memoryWrites(view, row, edit),
      observed:
        edit.expectedVersion !== undefined
          ? []
          : [{ path, contentHash }, ...(old.path === path ? [] : [{ path: old.path, contentHash: null }])],
      ...(edit.beforeCommit && { authorizeEdit: edit.beforeCommit }),
      fence: () => {
        if (text !== null) this.validateSources(ctx, old.sourceRefs, view);
      },
    });
  }

  rows(view: KnowledgeSnapshot): MemoryRecord[] {
    return [...this.iterate(view)];
  }

  *iterate(
    view: KnowledgeSnapshot,
    lexical?: LexicalFields,
    include?: (row: Pick<MemoryRecord, "scope" | "status" | "path">) => boolean,
  ): IterableIterator<MemoryRecord> {
    for (const path of view.entries(prefix)) {
      const data = readKnowledgeRecord(view, path, metadata)!.data;
      if (include && !include(data)) continue;
      const row = this.catalog.documents.available(data.id) && readMemory(view, data, false, lexical);
      if (row) yield row;
      else if (lexical && data.status === "active") lexical.unavailable = true;
    }
  }

  get(view: KnowledgeSnapshot, id: string, lexical?: LexicalFields): MemoryRecord | undefined {
    const data = readKnowledgeRecord(view, prefix + id + ".json", metadata)?.data;
    if (data && this.catalog.documents.available(id)) return readMemory(view, data, false, lexical);
  }

  fields(view: KnowledgeSnapshot, row: MemoryRecord, lexical?: LexicalFields) {
    const text = view.read(revisionFile(row.id, row.revision))?.bytes.toString("utf8");
    if (!text) throw errors.notFound("记忆修订已不可用");
    return lexical ? lexical.read(row.id, hashKnowledgeBytes(text), text) : documentFields(text);
  }

  versions(view: KnowledgeSnapshot, id: string): MemoryRecord[] {
    const current = this.get(view, id);
    if (!current || current.status === "deleted" || tombstones(view).some(({ entities }) => entities.includes(id)))
      return [];
    return this.withHistory(view, current);
  }

  private withHistory(view: KnowledgeSnapshot, current: MemoryRecord): MemoryRecord[] {
    const rows = [current];
    for (const file of view.entries(versions + current.id + "/")) {
      if (!file.endsWith(".json")) continue;
      const row = readMemory(view, readKnowledgeRecord(view, file, metadata)!.data, true);
      if (row) rows.push(row);
    }
    return rows;
  }

  select(
    view: KnowledgeSnapshot,
    current: MemoryRecord,
    at: string,
    known = this.now().toISOString(),
  ): MemoryRecord | undefined {
    if (
      current.status === "deleted" ||
      (current.status === "superseded" && !current.validTo && knownAt(current, known))
    )
      return;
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

  historicalAllowed(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    current: MemoryRecord,
    row: MemoryRecord,
    purpose: KnowledgeCapabilityInput<"knowledge.context.get">["purpose"] = "recall",
  ): boolean {
    if (current.revision !== row.revision) {
      const archive = view.read(revisionFile(row.id, row.revision));
      if (!archive || !permitsArchive(ctx, this.catalog, view, row.id, archive.bytes)) return false;
    }
    return (
      !knowledgeIsolated(view) &&
      (row.status !== "candidate" || ctx.caller === "desktop") &&
      scopeMatches(current.scope, row.scope) &&
      scopeMatches(row.scope, current.scope) &&
      (ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(row.scope, purpose) === true) &&
      !deniesAdmission(view, row.statement, row.sourceRefs)
    );
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task);
    this.pending = next.catch(() => undefined);
    return next;
  }

  private authorize(ctx: CapabilityContext, scope: KnowledgeScope): void {
    if (ctx.caller !== "desktop" && !ctx.currentKnowledge?.().allowScope(scope))
      throw errors.notFound("资料不存在或不可访问");
  }

  private validate(ctx: CapabilityContext, input: Change): void {
    if (
      Buffer.byteLength(input.statement) > 8000 ||
      !safeKnowledgeText(input.statement) ||
      (input.condition && !safeKnowledgeText(input.condition))
    )
      throw errors.invalidInput("记忆正文过长或包含敏感指令");
    this.authorize(ctx, input.scope);
    const view = this.catalog.writer.snapshot();
    if (knowledgeIsolated(view)) throw errors.permissionDenied("需先核对恢复的知识治理");
    if (deniesAdmission(view, input.statement, input.sourceRefs)) throw errors.invalidInput("这条记忆已被遗忘");
    this.validateSources(ctx, input.sourceRefs);
  }

  private async save(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    row: MemoryRecord,
    extras: Write[] = [],
    forget?: ForgetPlan,
    retired: readonly string[] = [],
  ) {
    const current = readKnowledgeRecord(view, prefix + row.id + ".json", metadata)?.data;
    if ((row.status === "active" || row.status === "candidate") && deniesAdmission(view, row.statement, row.sourceRefs))
      throw errors.invalidInput("这条记忆已被遗忘");
    const epochs = {
      policyEpoch: (view.publication?.policyEpoch ?? 0) + Number(!!forget),
      deletionEpoch: (view.publication?.deletionEpoch ?? 0) + Number(!!forget),
    };
    const selected = () => [...(ctx.toolResourceIds?.("knowledge.scopes") ?? [])].sort().join("\n");
    const resourceSelection = selected();
    const removes = new Set(forget?.removes);
    if (current && activePage(current) && (current.path !== row.path || !activePage(row))) removes.add(current.path);
    for (const path of retired) removes.add(path);
    // Observe an absent page instead of issuing a delete against an unverified replacement.
    const missing = forget && !view.live(row.path);
    if (missing) removes.delete(row.path);
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      epochs,
      intentKey: `memory:${ctx.parentOperationId ?? ctx.requestId}`,
      fingerprint: hashKnowledgeBytes(JSON.stringify(row)),
      writes: [...this.memoryWrites(view, row), ...extras, ...(forget?.writes ?? [])],
      removes: [...removes],
      ...(missing && { observed: [{ path: row.path, contentHash: null }] }),
      fence: (phase) => {
        ctx.assertCapabilityCurrent?.();
        if (phase === "writing") this.authorize(ctx, row.scope);
        else if (ctx.caller !== "desktop" && selected() !== resourceSelection) {
          throw errors.notFound("资料不存在或不可访问");
        }
        if (row.status === "active" || row.status === "candidate") {
          // The publication path is exclusive. At finalization its replacement is still uncommitted.
          const principal =
            phase === "writing" ? ctx : { signal: ctx.signal, caller: "desktop", requestId: ctx.requestId };
          this.validateSources(principal, row.sourceRefs, view);
        }
      },
    });
    if (activePage(row))
      this.api.events.publish("vault.fileChanged", {
        path: row.path,
        change: current && activePage(current) ? "modified" : "created",
      });
    if (forget) {
      this.api.events.publish("knowledge.policyChanged", {});
      this.forgetter.schedule(forget.intent.cleanupId);
    }
    return {
      operationId: ctx.parentOperationId ?? receipt.opId,
      state: "committed" as const,
      commitSeq: receipt.commitSeq,
      ...epochs,
    };
  }

  maintenanceWrites(view: KnowledgeSnapshot, rows: readonly MemoryRecord[]) {
    return rows
      .filter((row) => !deniesAdmission(view, row.statement, row.sourceRefs))
      .flatMap((row) =>
        this.memoryWrites(view, {
          ...row,
          revision: `r${view.commitSeq + 1}`,
          recordedAt: this.now().toISOString(),
          supersededAt: null,
        }),
      );
  }

  stageCandidates(
    view: KnowledgeSnapshot,
    drafts: readonly (Change & Pick<MemoryRecord, "fact" | "replaces">)[],
    onStage?: (row: MemoryRecord) => void,
  ) {
    const root = this.catalog.managedRoots(view).wiki;
    const existing = this.rows(view);
    const changes = new Map<string, MemoryRecord>();
    if (!root) return [];
    for (const draft of drafts) {
      const key = memoryFingerprint(draft);
      if (
        deniesAdmission(view, draft.statement, draft.sourceRefs) ||
        Buffer.byteLength(draft.statement) > 8000 ||
        !safeKnowledgeText(draft.statement) ||
        view.read(suppressed + key + ".json")
      )
        continue;
      const validFrom = draft.validFrom ?? null;
      const identity = JSON.stringify([draft.type, validFrom, key]);
      const prior =
        changes.get(identity) ??
        existing.find(
          (row) =>
            row.type === draft.type &&
            row.validFrom === validFrom &&
            row.status === "candidate" &&
            memoryFingerprint(row) === key,
        );
      const id = prior?.id ?? `mem-${randomUUID().replaceAll("-", "")}`;
      const refs = [...new Set([...(prior?.sourceRefs ?? []), ...draft.sourceRefs])];
      if (
        prior &&
        prior.sourceRefs.length === refs.length &&
        (!draft.fact || prior.fact) &&
        (!draft.replaces || prior.replaces === draft.replaces)
      )
        continue;
      const row: MemoryRecord = {
        ...prior,
        ...draft,
        id,
        path: prior?.path ?? this.pathFor(view, { id, scope: draft.scope }),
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
    return [...changes.values()].flatMap((row) => {
      onStage?.(row);
      return this.memoryWrites(view, row);
    });
  }

  remember(ctx: CapabilityContext, input: Change, proposal: boolean, passage?: RememberedPassage) {
    return this.enqueue(async () => {
      this.validate(ctx, input);
      let view = this.catalog.writer.snapshot();
      if (!this.catalog.managedRoots(view).wiki) {
        const preview = this.catalog.previewRoot("wiki");
        await this.catalog.acceptRoot(preview, false);
        view = this.catalog.writer.snapshot();
      }
      const id = `mem-${randomUUID().replaceAll("-", "")}`;
      const row: MemoryRecord = {
        ...input,
        ...(passage && { passages: [passage] }),
        id,
        revision: `r${view.commitSeq + 1}`,
        path: this.pathFor(view, { id, scope: input.scope }),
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
      const existing = this.rows(view).find(
        (value) =>
          value.type === row.type &&
          value.status === row.status &&
          value.validFrom === row.validFrom &&
          value.validTo === row.validTo &&
          memoryFingerprint(value) === key,
      );
      if (existing) {
        const refs = [...new Set([...existing.sourceRefs, ...row.sourceRefs])];
        const passages = existing.passages ?? [];
        const newPassage =
          passage &&
          !passages.some((item) => item.ref === passage.ref && item.start === passage.start && item.end === passage.end)
            ? passage
            : undefined;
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
        return {
          operationId: result.operationId,
          state: result.state,
          commitSeq: result.commitSeq,
          ref: memoryRef(updated),
        };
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
        ...utcInterval({
          validFrom: edit ? (edit.validFrom ?? null) : row.validFrom,
          validTo: edit ? (edit.validTo ?? null) : row.validTo,
        }),
      };
      const suppressionPath = suppressed + memoryFingerprint(next) + ".json";
      const extras =
        input.action === "reject" && input.suppressRepeat && !view.read(suppressionPath)
          ? [knowledgeRecordStep(suppressionPath, { kind: "rejected" }, null)]
          : [];
      const retired: string[] = [];
      if (accepted && row.replaces) {
        const target = decodeKnowledgeRef(row.replaces);
        const prior = this.get(view, target.id);
        if (!prior || prior.revision !== target.revision || prior.status !== "active")
          throw errors.versionConflict(prior?.revision ?? "");
        const sameScope = scopeMatches(next.scope, prior.scope) && scopeMatches(prior.scope, next.scope);
        const overlaps =
          (!prior.validTo || !next.validFrom || next.validFrom < prior.validTo) &&
          (!next.validTo || !prior.validFrom || prior.validFrom < next.validTo);
        if (sameScope && overlaps && input.action === "accept" && input.resolution !== "keep") {
          next.supersedes = row.replaces;
          retired.push(prior.path);
          const validTo =
            !prior.validFrom || (next.validFrom && next.validFrom > prior.validFrom) ? next.validFrom : prior.validTo;
          extras.push(
            ...this.maintenanceWrites(view, [
              { ...prior, validTo, status: "superseded", core: false, disputed: false },
            ]),
          );
        } else if (sameScope && overlaps) {
          next.disputed = true;
          extras.push(...this.maintenanceWrites(view, [{ ...prior, disputed: true }]));
        }
        delete next.replaces;
      }
      next.path = this.pathFor(view, next);
      next.locked = accepted && (edit?.locked === true || next.core);
      const result = await this.save(ctx, view, next, extras, undefined, retired);
      return {
        operationId: result.operationId,
        state: result.state,
        commitSeq: result.commitSeq,
        ...(accepted && { ref: memoryRef(next) }),
      };
    });
  }

  removeCore(ctx: CapabilityContext, id: string, expectedRevision: string) {
    return this.mutate(ctx, id, expectedRevision, async (view, row) => {
      if (row.status !== "active") throw errors.notFound("记忆不存在或不可访问");
      const next = {
        ...row,
        core: false,
        locked: true,
        revision: `r${view.commitSeq + 1}`,
        recordedAt: this.now().toISOString(),
      };
      const path = row.path.slice(0, row.path.lastIndexOf("/memories/")) + "/MEMORY.md";
      const index = view.read(path);
      const extras: Write[] = [];
      if (index) {
        const text = index.bytes.toString("utf8");
        const kept = pruneCoreReferences(text, new Set([id]));
        if (text !== kept)
          extras.push({ action: "write", path, expectedVersion: index.version, bytes: Buffer.from(kept) });
      }
      const result = await this.save(ctx, view, next, extras);
      return {
        operationId: result.operationId,
        state: result.state,
        commitSeq: result.commitSeq,
        ref: memoryRef(next),
      };
    });
  }

  correct(ctx: CapabilityContext, id: string, input: KnowledgeCapabilityInput<"memory.correct">) {
    return this.mutate(ctx, id, input.expectedRevision, async (view, row) => {
      const coexist = input.resolution === "coexist";
      const targetId = coexist ? `mem-${randomUUID().replaceAll("-", "")}` : row.id;
      const recordedAt = this.now().toISOString();
      const revision = `r${view.commitSeq + 1}`;
      const dates = utcInterval({
        validFrom: input.validFrom === undefined ? row.validFrom : input.validFrom,
        validTo: row.validTo,
      });
      const next: MemoryRecord = {
        ...row,
        ...dates,
        id: targetId,
        path: row.path,
        revision,
        statement: input.statement,
        locked: true,
        scope: input.scope ?? row.scope,
        recordedAt,
        supersededAt: null,
      };
      if (coexist || !scopeMatches(next.scope, row.scope) || !scopeMatches(row.scope, next.scope))
        next.path = this.pathFor(view, next);
      this.validate(ctx, next);
      const sameScope = scopeMatches(next.scope, row.scope) && scopeMatches(row.scope, next.scope);
      const extras: Write[] = [];
      if (
        coexist &&
        sameScope &&
        (!row.validTo || !next.validFrom || next.validFrom < row.validTo) &&
        (!next.validTo || !row.validFrom || row.validFrom < next.validTo)
      ) {
        next.disputed = true;
        extras.push(...this.memoryWrites(view, { ...row, revision, recordedAt, disputed: true }));
      } else if (!coexist && sameScope && next.validFrom && (!row.validFrom || next.validFrom > row.validFrom)) {
        const prior = {
          ...row,
          revision: revision + "-previous",
          recordedAt,
          validTo: next.validFrom,
          supersededAt: null,
          status: "superseded" as const,
          core: false,
        };
        extras.push(...versionSteps(prior));
      }
      if (!coexist && sameScope) {
        for (const rel of view.entries(versions + id + "/")) {
          if (!rel.endsWith(".json")) continue;
          const entry = readKnowledgeRecord(view, rel, metadata)!;
          const earlier = readMemory(view, entry.data, true);
          if (!earlier) throw errors.versionConflict(row.revision);
          if (earlier.supersededAt || (next.validFrom && earlier.validTo && earlier.validTo <= next.validFrom))
            continue;
          extras.push(knowledgeRecordStep(rel, { ...entry.data, supersededAt: recordedAt }, entry.version));
          if (next.validFrom && (!earlier.validFrom || earlier.validFrom < next.validFrom)) {
            const carry = {
              ...earlier,
              revision: revision + "-carry-" + hashKnowledgeBytes(earlier.revision).slice(0, 12),
              recordedAt,
              validTo: next.validFrom,
            };
            extras.push(...versionSteps(carry));
          }
        }
      }
      const result = await this.save(ctx, view, next, extras);
      return {
        operationId: result.operationId,
        state: result.state,
        commitSeq: result.commitSeq,
        ref: memoryRef(next),
      };
    });
  }

  forget(ctx: CapabilityContext, id: string, input: KnowledgeCapabilityInput<"memory.forget">) {
    const target = (view: KnowledgeSnapshot) => {
      const ref = decodeKnowledgeRef(input.ref);
      if (
        ctx.caller !== "desktop" ||
        (ctx.subject && ctx.subject !== "desktop") ||
        ref.kind !== "memory" ||
        ref.id !== id ||
        ref.fragmentId ||
        !ctx.currentKnowledge?.().allowForget(id, ref.revision)
      )
        throw errors.notFound("资料不存在或不可访问");
      const data = readKnowledgeRecord(view, prefix + id + ".json", metadata)?.data;
      if (
        !data ||
        data.revision !== ref.revision ||
        knowledgeIsolated(view) ||
        tombstones(view).some(({ entities }) => entities.includes(id))
      )
        throw errors.notFound("资料不存在或不可访问");
      this.authorize(ctx, data.scope);
      // Only compute deletion selectors from the signed-off archive. Never expose it via get, read or timeline.
      const row = readMemory(view, data.status === "deleted" ? { ...data, status: "active" } : data, true);
      if (!row || row.id !== id) throw errors.notFound("资料不存在或不可访问");
      return row;
    };
    if (input.mode === "preview") {
      const view = this.catalog.writer.snapshot();
      const row = target(view);
      const plan = this.forgetter.plan(view, row, this.withHistory(view, row));
      return { mode: "preview" as const, ref: memoryRef(row), cleanup: plan.intent.cleanup };
    }
    return this.enqueue(async () => {
      const view = this.catalog.writer.snapshot();
      const row = target(view);
      if (row.revision !== input.expectedRevision) throw errors.versionConflict(row.revision);
      const plan = this.forgetter.plan(view, row, this.withHistory(view, row));
      const next = {
        ...row,
        revision: `r${view.commitSeq + 1}`,
        statement: "",
        sourceRefs: [],
        status: "deleted" as const,
      };
      delete next.condition;
      delete next.fact;
      delete next.replaces;
      delete next.supersedes;
      delete next.passages;
      const result = await this.save(ctx, view, next, [], plan);
      return { ...result, mode: "apply" as const, cleanupId: plan.intent.cleanupId, cleanup: plan.intent.cleanup };
    });
  }

  private load(ctx: CapabilityContext, view: KnowledgeSnapshot, id: string) {
    const row = this.get(view, id);
    if (
      !row ||
      row.status === "deleted" ||
      knowledgeIsolated(view) ||
      tombstones(view).some(({ entities }) => entities.includes(id))
    )
      throw errors.notFound("资料不存在或不可访问");
    this.authorize(ctx, row.scope);
    if (!ctx.currentKnowledge?.().allowReceiptId(id)) throw errors.notFound("资料不存在或不可访问");
    return row;
  }

  private mutate<T>(
    ctx: CapabilityContext,
    id: string,
    expected: string,
    apply: (view: KnowledgeSnapshot, row: MemoryRecord) => Promise<T>,
  ) {
    return this.enqueue(async () => {
      const view = this.catalog.writer.snapshot();
      const row = this.load(ctx, view, id);
      if (row.revision !== expected) throw errors.versionConflict(row.revision);
      return apply(view, row);
    });
  }
}
