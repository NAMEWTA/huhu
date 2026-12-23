import {
  KnowledgeInstant,
  KnowledgeSource,
  isHuhuError,
  NativeHistoryWindow,
  TaskRunSummarySchema,
  NATIVE_HISTORY_SERVICE,
  encodeKnowledgeRef,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type NativeHistoryReader,
  type NativeHistorySource,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord, type KnowledgeCatalog } from "./catalog.js";
import { inspectEvidence } from "./evidence-filter.js";
import {
  IngestionConfig,
  configAt,
  configPath,
  fragmentAt,
  fragmentId,
  fragmentPaths,
  fragmentRef,
  publishFragment,
  sourceRecordPath,
  suppressedFragment,
  type IngestedFragment,
} from "./ingestion-store.js";
import type { ExtractionMaterial } from "./admission.js";
import { scopeMatches } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { knowledgeIsolated } from "./tombstones.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";
import { vaultPurposeResolver } from "./vault-purpose.js";
import type { KnowledgeScope } from "@huhu/contracts";

type Configure = KnowledgeCapabilityInput<"knowledge.sources.configure">;
type Ingest = KnowledgeCapabilityInput<"knowledge.sources.ingest">;
type Event = NonNullable<Ingest["events"]>[number] & { byteOffset?: number; lineage?: string; parentEventId?: string };
type IngestResult = KnowledgeCapabilityOutput<"knowledge.sources.ingest">;
type Purpose = keyof KnowledgeSource["permissions"];

const denied = () => errors.notFound("资料不存在或不可访问");
const digest = (value: unknown) => hashKnowledgeBytes(JSON.stringify(value));
const time = (value: string | null | undefined) => KnowledgeInstant.safeParse(value).data ?? "1970-01-01T00:00:00Z";
const runResult = z.array(TaskRunSummarySchema);
const automaticSweep = z.strictObject({ after: z.string().nullable() });

function automaticSweepKey(scope?: KnowledgeScope) {
  return digest(Object.entries(scope ?? {}).sort(([left], [right]) => left.localeCompare(right)));
}

const automaticSweepPath = (key: string) => `${KNOWLEDGE_DIR}/ingestion/sweeps/${key}.json`;

export function nativeIdentity(source: NativeHistorySource) {
  return [source.vaultId, source.coreId, source.machineId, source.provider, source.profileId, source.nativeSessionId];
}

export function nativeEvent(fragment: NativeHistoryWindow["fragments"][number], revision: string): Event {
  return {
    eventId: fragment.eventId,
    sourceRevision: revision,
    at: time(fragment.at),
    role: fragment.role,
    text: fragment.quote,
    anchor: { kind: "message", messageId: fragment.eventId },
    kind: fragment.role === "tool" ? "tool-receipt" : "message",
    byteOffset: fragment.byteOffset,
    ...(fragment.nativeEventId && { lineage: fragment.nativeEventId }),
    ...(fragment.parentEventId && { parentEventId: fragment.parentEventId }),
  };
}

export function fragmentFrom(source: KnowledgeSource, event: Event, owner: string[], native: boolean) {
  const safe = inspectEvidence(event.text, event.role);
  if (
    (event.kind !== "message" && event.kind !== "tool-receipt") ||
    (event.role === "tool" && event.kind !== "tool-receipt")
  ) {
    return { reason: event.kind === "recall" ? "recall-echo" : "excluded-event" };
  }
  if (!safe.text.trim()) return { reason: safe.reason ?? "empty" };
  const eventId = native ? event.eventId : digest([event.eventId, event.anchor]);
  const id = fragmentId(source.sourceId, eventId);
  const quoteHash = hashKnowledgeBytes(safe.text);
  const root = event.lineage ?? event.inheritedEventId;
  const fragment: IngestedFragment = {
    evidenceId: `evd-${digest([id, source.sourceRevision])}`,
    fragmentId: id,
    sourceId: source.sourceId,
    sourceRevision: source.sourceRevision,
    sourceGeneration: source.sourceGeneration,
    anchor: event.anchor.kind === "message" ? { kind: "message", messageId: eventId } : event.anchor,
    quoteHash,
    observedAt: event.at,
    at: event.at,
    eventId,
    role: event.role,
    text: safe.text,
    rootEvidenceIds: [`evd-${digest([owner, root ?? eventId, quoteHash])}`],
    ...(root && { inheritedEventId: digest([owner, root]) }),
    ...(event.parentEventId && { parentEventId: digest([owner, event.parentEventId]) }),
  };
  return { fragment, reason: safe.reason };
}

export class KnowledgeIngestion {
  constructor(
    private readonly api: HuhuApi,
    readonly catalog: KnowledgeCatalog,
    private readonly now: () => Date,
    private readonly wake: () => void,
  ) {}

  allowed(ctx: CapabilityContext, source: KnowledgeSource, purpose: Purpose) {
    return (
      source.admittedHash === source.contentHash &&
      source.permissions[purpose] === true &&
      (ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(source.scope, purpose) === true)
    );
  }

  async configure(
    ctx: CapabilityContext,
    input: Configure,
  ): Promise<KnowledgeCapabilityOutput<"knowledge.sources.configure">> {
    if (ctx.caller !== "desktop") throw denied();
    const registration = input.registration;
    if (!registration && !input.sourceId) throw errors.invalidInput("请选择来源");
    let view = this.catalog.writer.snapshot();
    let previous = input.sourceId ? this.catalog.source(input.sourceId, view) : null;
    if (input.sourceId && !previous) throw denied();
    let stored = previous && configAt(view, previous.sourceId);
    const expected = stored?.data.revision ?? previous?.sourceRevision ?? "r0";
    if (input.expectedRevision !== expected) throw errors.versionConflict(expected);
    if (input.permissions === null && previous?.locator.kind !== "vault")
      throw errors.invalidInput("只有已登记的 Vault 文件可以恢复继承");
    const approvingUse = Object.values(input.permissions ?? {}).some(Boolean);
    if (registration?.kind === "vault" || (!registration && previous?.locator.kind === "vault" && approvingUse)) {
      if (registration && previous) throw errors.invalidInput("更新资料用途时请只提交来源 ID");
      const observed =
        registration?.kind === "vault"
          ? await this.catalog.observeFile(registration.path, input.scope)
          : await this.catalog.observeRegisteredFile(previous!);
      view = this.catalog.writer.snapshot();
      if (previous && observed.sourceId !== previous.sourceId) throw denied();
      previous = this.catalog.source(observed.sourceId, view);
      if (!previous) throw denied();
      const latest = configAt(view, previous.sourceId);
      if (latest?.version !== stored?.version)
        throw errors.versionConflict(latest?.data.revision ?? previous.sourceRevision);
      stored = latest;
    }
    const target = registration?.kind === "session" ? registration.target : stored?.data.target;
    if (target && target.vaultId !== this.api.vault.vaultId) throw denied();
    if (
      input.sourceId &&
      registration &&
      !(
        registration.kind === "session" &&
        stored?.data.target &&
        digest(nativeIdentity(registration.target)) === digest(nativeIdentity(stored.data.target))
      )
    ) {
      throw errors.invalidInput("来源身份不可更改");
    }
    const run =
      registration?.kind === "run"
        ? { taskId: registration.taskId, runId: registration.runId, attemptId: registration.attemptId }
        : stored?.data.run;
    const locator: KnowledgeSource["locator"] | undefined =
      registration?.kind === "session" && target
        ? {
            kind: "session",
            session: {
              coreId: target.coreId ?? "local",
              machine: target.machineId,
              provider: target.provider,
              profileId: target.profileId,
              sessionId: target.nativeSessionId,
              branchId: null,
            },
          }
        : registration?.kind === "external"
          ? { kind: "external", producerId: registration.producerId, externalId: registration.externalId }
          : run
            ? { kind: "run", runId: run.runId, attemptId: run.attemptId }
            : previous?.locator;
    if (!locator) throw errors.invalidInput("请选择来源");
    const sourceId =
      previous?.sourceId ?? `src-${digest(target ? nativeIdentity(target) : [locator, run?.taskId ?? null])}`;
    if (!previous && this.catalog.source(sourceId, view))
      throw errors.versionConflict(configAt(view, sourceId)?.data.revision ?? "r0");
    const configurationRevision = `r-${view.commitSeq + 1}`;
    const contentHash = target?.sourceRevision ?? previous?.contentHash ?? digest(locator);
    const sourceRevision = target ? `r-${target.sourceRevision}` : (previous?.sourceRevision ?? `r-${contentHash}`);
    const changed =
      previous?.sourceRevision !== sourceRevision ||
      stored?.data.retain !== input.retain ||
      digest(stored?.data.target ?? null) !== digest(target ?? null);
    const sourceGeneration = (previous?.sourceGeneration ?? 0) + Number(changed);
    const resetCheckpoint =
      changed || (stored?.data.checkpoint && stored.data.checkpoint.sourceGeneration !== sourceGeneration);
    const source = KnowledgeSource.parse({
      sourceId,
      kind: previous?.kind ?? (locator.kind === "vault" ? "note" : locator.kind),
      format: previous?.format ?? "session",
      locator,
      contentHash,
      sourceRevision,
      sourceGeneration,
      parserVersion: previous?.parserVersion ?? "normalized-events-1",
      scope: input.permissions === null ? {} : (input.scope ?? previous?.scope ?? {}),
      admittedHash: input.permissions === null ? null : contentHash,
      permissions: input.permissions ?? {},
      observedAt: previous?.observedAt ?? this.now().toISOString(),
      coverage:
        changed && locator.kind !== "vault"
          ? { state: "raw-only", parserVersion: "normalized-events-1", indexedByName: false, covered: [], missing: [] }
          : previous?.coverage,
    });
    const config = IngestionConfig.parse({
      ...(!resetCheckpoint && stored?.data),
      revision: configurationRevision,
      retain: input.retain,
      admission: input.admission,
      ...(target && { target }),
      ...(run && { run }),
    });
    const policyEpoch = (view.publication?.policyEpoch ?? 0) + 1;
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      epochs: { policyEpoch, deletionEpoch: view.publication?.deletionEpoch ?? 0 },
      intentKey: `ingestion-config:${ctx.parentOperationId ?? ctx.requestId}`,
      fingerprint: digest([source, config]),
      writes: [
        knowledgeRecordStep(sourceRecordPath(sourceId), source, view.read(sourceRecordPath(sourceId))?.version ?? null),
        knowledgeRecordStep(configPath(sourceId), config, stored?.version ?? null),
      ],
      ...(ctx.assertCapabilityCurrent && { fence: ctx.assertCapabilityCurrent }),
    });
    this.api.events.publish("knowledge.policyChanged", {});
    if (input.permissions === null)
      void this.catalog
        .reconcile(source.locator.kind === "vault" ? [source.locator.path] : undefined)
        .catch(() => undefined);
    if (
      source.locator.kind === "vault" &&
      source.permissions.model &&
      source.permissions.extract &&
      config.admission === "auto"
    )
      this.wake();
    return {
      state: "committed",
      operationId: ctx.parentOperationId ?? receipt.opId,
      commitSeq: receipt.commitSeq,
      sourceId,
      configurationRevision,
    };
  }

  nativePage(
    ctx: CapabilityContext,
    source: KnowledgeSource,
    config: IngestionConfig,
    purpose: Purpose,
    providerCursor?: string,
    limit = 40,
  ) {
    const target = config.target;
    const service = this.api.service<NativeHistoryReader>(NATIVE_HISTORY_SERVICE);
    if (!target || !service) return;
    const authorizes = (requested: NativeHistorySource) => {
      ctx.assertCapabilityCurrent?.();
      if (ctx.signal.aborted || digest(target) !== digest(requested)) return false;
      const view = this.catalog.writer.snapshot();
      const latest = this.catalog.source(source.sourceId, view);
      return (
        !!latest &&
        latest.sourceRevision === source.sourceRevision &&
        latest.sourceGeneration === source.sourceGeneration &&
        configAt(view, source.sourceId)?.data.revision === config.revision &&
        this.allowed(ctx, latest, purpose)
      );
    };
    return service
      .read({ source: target, ...(providerCursor && { cursor: providerCursor }), limit }, authorizes, ctx.signal)
      .then((result) => {
        const page = NativeHistoryWindow.safeParse(result);
        if (!page.success || page.data.fragments.length > limit || !authorizes(page.data.source)) throw denied();
        return page.data;
      });
  }

  async ingest(ctx: CapabilityContext, input: Ingest): Promise<IngestResult> {
    const view = this.catalog.writer.snapshot();
    if (knowledgeIsolated(view)) throw denied();
    const storedSource = this.catalog.sourceRecord(input.sourceId, view);
    const config = configAt(view, input.sourceId);
    if (!storedSource || !config) throw denied();
    const source = vaultPurposeResolver(view, this.api.vault.files).resolve(storedSource);
    const purpose = this.allowed(ctx, source, "evidence") ? "evidence" : "extract";
    if (!this.allowed(ctx, source, purpose)) throw denied();
    if (source.sourceRevision !== input.expectedRevision) throw errors.versionConflict(source.sourceRevision);
    const producer = ctx.session ? `mcp:${ctx.session.credentialId}` : ctx.subject;
    if (ctx.caller !== "desktop" && (source.locator.kind !== "external" || source.locator.producerId !== producer))
      throw denied();
    let events: Event[];
    let more = false;
    let incompletePage = config.data.incompletePage ?? false;
    let pendingTail = false;
    let next: string | undefined;
    let status: IngestResult["status"] = "exact";
    const reasons = new Set<string>();
    if (source.locator.kind === "external") {
      if (!input.events) throw errors.invalidInput("请提交规范化来源片段");
      events = input.events;
    } else if (input.events) {
      throw errors.invalidInput("此来源只能从原始读取端摄入");
    } else if (config.data.target) {
      const page = await this.nativePage(ctx, source, config.data, purpose, config.data.tailCursor);
      if (!page || page.state === "missing" || page.state === "changed")
        return {
          state: "not-accepted",
          operationId: ctx.parentOperationId ?? ctx.requestId,
          accepted: 0,
          rejected: 0,
          status: "missingSource",
          reasons: [page?.state === "changed" ? "source-changed" : "missing-source"],
          more: false,
        };
      if (page.state === "partial") {
        status = "partial";
        // The reader retries an unfinished tail from the last complete cursor.
        // A skipped or unreadable earlier line still blocks the generation.
        pendingTail = page.cursor === null && page.omissions.length === 1 && page.omissions[0] === "incomplete-line";
        if (!pendingTail) incompletePage = true;
      }
      page.omissions.forEach((reason) => reasons.add(reason));
      next = page.cursor ?? config.data.tailCursor;
      more = page.cursor !== null;
      events = page.fragments.map((fragment) => nativeEvent(fragment, source.sourceRevision));
    } else if (config.data.run) {
      const records = runResult.parse(
        await this.api.call("tasks.runs", { id: config.data.run.taskId }, { signal: ctx.signal }),
      );
      const run = config.data.run;
      const record = records.find(
        ({ id, executionInput }) => id === run.runId && executionInput?.dispatchId === run.attemptId,
      );
      if (!record?.result || !record.finishedAt) throw denied();
      const eventId = digest([config.data.run, record]);
      events = [
        {
          eventId,
          role: "tool",
          kind: "tool-receipt",
          text: JSON.stringify(record),
          at: time(record.finishedAt ?? record.startedAt),
          anchor: { kind: "message", messageId: eventId },
          sourceRevision: source.sourceRevision,
        },
      ];
    } else {
      const body = await this.catalog
        .readRevision(source.sourceId, source.sourceRevision, view)
        .catch((error: unknown) => {
          if (isHuhuError(error) && error.code === "NOT_FOUND") return;
          throw error;
        });
      if (body === undefined) {
        return {
          operationId: ctx.parentOperationId ?? ctx.requestId,
          state: "not-accepted",
          accepted: 0,
          rejected: 0,
          more: false,
          status: source.coverage.state === "raw-only" ? "partial" : "missingSource",
          reasons:
            source.coverage.state === "raw-only"
              ? source.coverage.missing.map(({ reason }) => reason)
              : ["missing-source"],
        };
      }
      if (Buffer.byteLength(body) > 32_000) {
        return {
          operationId: ctx.parentOperationId ?? ctx.requestId,
          state: "not-accepted",
          accepted: 0,
          rejected: 0,
          status: "partial",
          reasons: ["document-fragment-budget"],
          more: false,
        };
      }
      events = [
        {
          eventId: source.contentHash,
          role: "user",
          kind: "message",
          at: source.observedAt,
          text: body,
          sourceRevision: source.sourceRevision,
          anchor: { kind: "bytes", range: { start: 0, end: Math.max(1, Buffer.byteLength(body)) } },
        },
      ];
    }
    const owner = config.data.target
      ? nativeIdentity(config.data.target).slice(0, -1).map(String)
      : [source.locator.kind === "external" ? source.locator.producerId : source.sourceId];
    const cursor = config.data.checkpoint;
    let latest = cursor;
    let accepted = 0;
    let rejected = 0;
    const writes: ReturnType<typeof knowledgeRecordStep>[] = [];
    const seen = new Set<string>();
    for (const event of events) {
      ctx.signal.throwIfAborted();
      if (event.sourceRevision !== source.sourceRevision) throw errors.versionConflict(source.sourceRevision);
      if (event.byteOffset !== undefined && cursor && event.byteOffset <= cursor.byteOffset) continue;
      const { fragment, reason } = fragmentFrom(source, event, owner, !!config.data.target);
      if (reason) reasons.add(reason);
      const key = digest([source.sourceGeneration, event.eventId, event.anchor]);
      const receiptPath = `${configPath(source.sourceId).slice(0, -5)}/seen/${key}.json`;
      if (seen.has(key) || (!config.data.target && view.read(receiptPath))) continue;
      seen.add(key);
      const forbidden = fragment && suppressedFragment(view, fragment);
      if (forbidden) reasons.add("forgotten-fragment");
      if (fragment && !forbidden) {
        accepted++;
        if (config.data.retain)
          writes.push(publishFragment(source, fragment, event.byteOffset ?? Math.max(0, Date.parse(event.at))));
      } else rejected++;
      if (!config.data.target)
        writes.push(knowledgeRecordStep(receiptPath, { digest: digest([event.kind, reason ?? null]) }, null));
      latest = {
        sourceGeneration: source.sourceGeneration,
        fileIdentity: config.data.target?.sourceId ?? source.sourceId,
        byteOffset: event.byteOffset ?? (latest ? latest.byteOffset + 1 : 0),
        eventId: fragment?.eventId ?? key,
        parserVersion: source.parserVersion ?? "normalized-events-1",
        sortKey: `${event.at}:${key}`,
      };
    }
    if (rejected || reasons.size) status = "partial";
    const updated: IngestionConfig = {
      ...config.data,
      ...(incompletePage && { incompletePage }),
      complete: !more && !incompletePage && !pendingTail,
      ...(latest && { checkpoint: latest }),
      ...(next && { tailCursor: next }),
    };
    const observed = events
      .map(({ at }) => at)
      .sort()
      .at(-1);
    const observedAt =
      source.locator.kind === "vault" || !observed || (cursor && source.observedAt > observed)
        ? source.observedAt
        : observed;
    const sourceNext: KnowledgeSource = {
      ...storedSource,
      observedAt,
      coverage: {
        ...source.coverage,
        state: status === "partial" ? "partially-parsed" : "extracted",
        missing: [...reasons].map((reason) => ({ reason })),
      },
    };
    if (
      !writes.length &&
      !accepted &&
      !rejected &&
      digest(updated) === digest(config.data) &&
      digest(sourceNext) === digest(storedSource)
    ) {
      return {
        operationId: ctx.parentOperationId ?? ctx.requestId,
        state: "committed",
        commitSeq: view.commitSeq,
        accepted,
        rejected,
        status,
        reasons: [...reasons],
        more,
        ...(latest && { checkpoint: latest }),
      };
    }
    writes.push(knowledgeRecordStep(configPath(source.sourceId), updated, config.version));
    writes.push(
      knowledgeRecordStep(
        sourceRecordPath(source.sourceId),
        sourceNext,
        view.read(sourceRecordPath(source.sourceId))!.version,
      ),
    );
    const work =
      config.data.admission === "auto" &&
      source.permissions.model &&
      source.permissions.extract &&
      (accepted || (updated.complete && !config.data.complete && latest))
        ? [
            {
              kind: "extract" as const,
              status: "pending" as const,
              key: digest([source.sourceId, config.data.revision, latest]),
              path: source.locator.kind === "vault" ? source.locator.path : sourceRecordPath(source.sourceId),
            },
          ]
        : [];
    const receipt = await this.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: `ingestion:${ctx.parentOperationId ?? ctx.requestId}`,
      fingerprint: digest([source.sourceId, source.sourceRevision, latest, accepted, rejected, [...reasons]]),
      writes,
      work,
      fence: (phase) => {
        ctx.signal.throwIfAborted();
        ctx.assertCapabilityCurrent?.();
        if (phase === "writing" && !this.allowed(ctx, source, purpose)) throw denied();
      },
    });
    if (work.length) this.wake();
    return {
      operationId: ctx.parentOperationId ?? receipt.opId,
      state: "committed",
      commitSeq: receipt.commitSeq,
      ref: encodeKnowledgeRef({ kind: "source", id: source.sourceId, revision: source.sourceRevision }),
      accepted,
      rejected,
      status,
      reasons: [...reasons],
      more,
      ...(latest && { checkpoint: latest }),
    };
  }

  mayExtract(source: KnowledgeSource, view: KnowledgeSnapshot, manual: boolean) {
    const config = configAt(view, source.sourceId)?.data;
    const inherited =
      source.locator.kind === "vault" && this.catalog.sourceRecord(source.sourceId, view)?.admittedHash === null;
    return (
      source.admittedHash === source.contentHash &&
      source.permissions.extract === true &&
      source.permissions.model === true &&
      (source.locator.kind === "vault" || (!!config?.retain && !!source.permissions.evidence)) &&
      (manual ||
        inherited ||
        (config?.admission === "auto" &&
          (source.locator.kind !== "session" ||
            (!!config.complete && this.now().getTime() - Date.parse(source.observedAt) >= 30 * 60_000))))
    );
  }

  hasPendingSweep(view: KnowledgeSnapshot, scope?: KnowledgeScope) {
    return !!readKnowledgeRecord(view, automaticSweepPath(automaticSweepKey(scope)), automaticSweep)?.data.after;
  }

  async prepareSources(scope: KnowledgeScope | undefined, signal: AbortSignal, occurrenceId: string) {
    const view = this.catalog.writer.snapshot();
    const key = automaticSweepKey(scope);
    const path = automaticSweepPath(key);
    const sweep = readKnowledgeRecord(view, path, automaticSweep);
    const after = sweep?.data.after ?? null;
    const eligible = this.catalog
      .sources(view)
      .filter((source) => {
        const config = configAt(view, source.sourceId)?.data;
        return (
          config?.admission === "auto" &&
          !!(config.target || config.run) &&
          scopeMatches(source.scope, scope) &&
          this.mayExtract(source, view, true)
        );
      })
      .sort((left, right) => left.sourceId.localeCompare(right.sourceId));

    const remaining = after ? eligible.filter(({ sourceId }) => sourceId.localeCompare(after) > 0) : eligible;
    const pending = remaining.length ? remaining : eligible;
    const batch = pending.slice(0, 8);
    let morePages = false;
    const ready = new Map<string, string>();
    for (const source of batch) {
      signal.throwIfAborted();
      try {
        const page = await this.ingest(
          { caller: "desktop", signal, requestId: `${occurrenceId}:${source.sourceId}` },
          { sourceId: source.sourceId, expectedRevision: source.sourceRevision },
        );
        if (page.more) morePages = true;
        else if (page.state === "committed") ready.set(source.sourceId, source.sourceRevision);
      } catch (error) {
        signal.throwIfAborted();
        if (!isHuhuError(error) || !["NOT_FOUND", "PERMISSION_DENIED", "VERSION_CONFLICT"].includes(error.code))
          throw error;
      }
    }

    // A later occurrence continues in ID order. Ending a sweep permits subsequent polling for appended history.
    const more = pending.length > batch.length;
    const next = more ? batch.at(-1)!.sourceId : null;
    if (next !== after) {
      const current = this.catalog.writer.snapshot();
      if (current.read(path)?.version !== sweep?.version) throw errors.versionConflict(String(current.commitSeq));
      await this.catalog.writer.commit({
        expectedCommitSeq: current.commitSeq,
        intentKey: `automatic-sweep:${key}:${occurrenceId}`,
        fingerprint: digest([after, next]),
        writes: [knowledgeRecordStep(path, { after: next }, sweep?.version ?? null)],
        fence: () => signal.throwIfAborted(),
      });
    }
    return { more: more || morePages, ready };
  }

  *extractMaterial(
    source: KnowledgeSource,
    view: KnowledgeSnapshot,
    signal: AbortSignal,
  ): Generator<ExtractionMaterial> {
    const config = configAt(view, source.sourceId)?.data;
    if (!config?.retain || source.locator.kind === "vault" || !source.permissions.evidence) return;
    for (const path of fragmentPaths(view, source)) {
      signal.throwIfAborted();
      const fragment = fragmentAt(view, path);
      if (
        !fragment ||
        fragment.sourceId !== source.sourceId ||
        fragment.sourceRevision !== source.sourceRevision ||
        fragment.sourceGeneration !== source.sourceGeneration ||
        hashKnowledgeBytes(fragment.text) !== fragment.quoteHash
      ) {
        throw errors.versionConflict(source.sourceRevision);
      }
      if (suppressedFragment(view, fragment)) continue;
      if (source.locator.kind === "session" && fragment.role !== "user") continue;
      yield { ref: fragmentRef(fragment), text: fragment.text, rootEvidenceIds: fragment.rootEvidenceIds };
    }
  }

  list(ctx: CapabilityContext, input: KnowledgeCapabilityInput<"knowledge.sources.list">) {
    const view = this.catalog.writer.snapshot();
    const purposes = vaultPurposeResolver(view, this.api.vault.files);
    return this.catalog
      .sources(view)
      .filter(
        (source) =>
          scopeMatches(source.scope, input.scope) &&
          (ctx.caller === "desktop" || this.allowed(ctx, source, "recall") || this.allowed(ctx, source, "evidence")),
      )
      .sort((a, b) => a.sourceId.localeCompare(b.sourceId))
      .map((source) => {
        const config = configAt(view, source.sourceId)?.data;
        const record = this.catalog.sourceRecord(source.sourceId, view)!;
        const inherited = purposes.inherited(record);
        return {
          ...source,
          retain: config?.retain ?? false,
          admission: inherited
            ? source.permissions.extract
              ? ("auto" as const)
              : ("explicit_only" as const)
            : (config?.admission ?? ("explicit_only" as const)),
          ...(inherited && { inheritedFrom: inherited.path }),
          configurationRevision: config?.revision ?? source.sourceRevision,
          ...(config?.checkpoint && { checkpoint: config.checkpoint }),
        };
      });
  }
}
