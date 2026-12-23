import { randomUUID } from "node:crypto";
import {
  AutomationExecutionReceiptSchema,
  HuhuError,
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  errors,
} from "@huhu/contracts";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeCommit, type KnowledgeSnapshot, type KnowledgeWriter } from "./publication.js";

const prefix = KNOWLEDGE_DIR + "/jobs/maintenance/";
const workPrefix = prefix + "work/";
const usagePrefix = prefix + "usage/";
const jobResult = contracts["knowledge.jobs.read"].output.shape.maintenance.unwrap();
const projection = z.strictObject({
  state: z.enum(["committed", "no-op", "retry", "dead-letter", "blocked", "cancelled"]),
  updatedAt: z.iso.datetime(),
  maintenance: jobResult,
  batch: AutomationExecutionReceiptSchema.shape.batch,
});
const workShape = z.strictObject({
  key: z.string(),
  token: z.string(),
  attempt: z.int().nonnegative(),
  policyEpoch: z.int().nonnegative(),
  deletionEpoch: z.int().nonnegative(),
  state: z.enum(["leased", "done", "retry", "waiting-budget", "cancelled", "dead-letter"]),
  until: z.int().nonnegative(),
});
const charge = z.strictObject({ tokens: z.int().nonnegative() });
export type MaintenanceResult = z.infer<typeof projection>;
export type MaintenanceChange = MaintenanceResult["maintenance"]["changes"][number];
export type MaintenanceUsage = MaintenanceResult["maintenance"]["usage"];
type Work = z.infer<typeof workShape>;
type Write = KnowledgeCommit["writes"][number];

export const maintenanceFingerprint = (value: unknown) => hashKnowledgeBytes(JSON.stringify(value));
const workPath = (key: string) => workPrefix + key + ".json";
const resultPath = (occurrence: string) => prefix + "results/" + maintenanceFingerprint(occurrence) + ".json";
const epoch = (view: KnowledgeSnapshot) => ({
  policyEpoch: view.publication?.policyEpoch ?? 0,
  deletionEpoch: view.publication?.deletionEpoch ?? 0,
});
const date = (time: number) => new Date(time).toISOString();

export class MaintenanceWork {
  constructor(
    private readonly writer: KnowledgeWriter,
    private readonly now = Date.now,
  ) {}

  result(view: KnowledgeSnapshot, occurrence: string) {
    return readKnowledgeRecord(view, resultPath(occurrence), projection)?.data;
  }

  state(view: KnowledgeSnapshot, key: string) {
    return readKnowledgeRecord(view, workPath(key), workShape)?.data;
  }

  private dayUsage(view: KnowledgeSnapshot, day: string) {
    return view
      .entries(usagePrefix + day + "/")
      .reduce((total, path) => total + readKnowledgeRecord(view, path, charge)!.data.tokens, 0);
  }

  async idle(view: KnowledgeSnapshot, occurrence: string, reason: string, dailyLimit: number, current: () => boolean) {
    const updatedAt = date(this.now());
    const usage = {
      maxTokens: 0,
      dailyLimit,
      dayTokens: this.dayUsage(view, updatedAt.slice(0, 10)),
      chargedTokens: 0,
      calls: 0,
    };
    await this.writeResult(
      view,
      occurrence,
      { state: "no-op", updatedAt, maintenance: { attempt: 0, usage, changes: [], reason } },
      [],
      current,
    );
  }

  async claim(
    view: KnowledgeSnapshot,
    key: string,
    occurrence: string,
    dailyLimit: number,
    requested: number,
    current: () => boolean,
    pin?: Write,
  ) {
    const prior = readKnowledgeRecord(view, workPath(key), workShape);
    const now = this.now();
    const day = date(now).slice(0, 10);
    const dayTokens = this.dayUsage(view, day);
    const maxTokens = Math.min(requested, Math.max(0, dailyLimit - dayTokens));
    const usage = { maxTokens, dailyLimit, dayTokens, chargedTokens: 0, calls: 0 };
    if (prior && (prior.data.state === "done" || prior.data.state === "dead-letter" || prior.data.until > now)) return;
    if (prior && prior.data.attempt >= 3) {
      await this.writeResult(
        view,
        occurrence,
        {
          state: "dead-letter",
          updatedAt: date(now),
          ...(pin && { batch: { id: key, completedAt: null, operations: 0, modelCalls: 0 } }),
          maintenance: { attempt: prior.data.attempt, usage, changes: [], reason: "lease-exhausted" },
        },
        [knowledgeRecordStep(workPath(key), { ...prior.data, state: "dead-letter", until: 0 }, prior.version)],
        current,
      );
      return;
    }
    const work: Work = {
      key,
      token: randomUUID(),
      ...epoch(view),
      attempt: (prior?.data.attempt ?? 0) + 1,
      state: "leased",
      until: now + 45_000,
    };
    const costPath = usagePrefix + day + "/" + work.token + ".json";
    await this.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: epoch(view),
      intentKey: "maintenance-lease:" + work.token,
      fingerprint: maintenanceFingerprint(work),
      writes: [
        ...(pin ? [pin] : []),
        knowledgeRecordStep(workPath(key), work, prior?.version ?? null),
        knowledgeRecordStep(costPath, { tokens: maxTokens }, null),
      ],
      fence: () => {
        if (!current()) throw errors.permissionDenied("整理发生已取消");
      },
    });
    return {
      work,
      costPath,
      usage,
      archive: !!pin,
      spent: { calls: 0, chargedTokens: 0, maxTokens: 0 },
      view: this.writer.snapshot(),
      occurrence,
    };
  }

  /** Save only a verified sub-batch. No active document or consumption is advanced here. */
  async advance(
    lease: NonNullable<Awaited<ReturnType<MaintenanceWork["claim"]>>>,
    step: Write,
    spent: Pick<MaintenanceUsage, "calls" | "chargedTokens">,
    requested: number,
    current: () => boolean,
  ) {
    const { view, work, usage } = lease;
    const stored = readKnowledgeRecord(view, workPath(work.key), workShape);
    const now = this.now();
    if (
      !stored ||
      stored.data.token !== work.token ||
      stored.data.state !== "leased" ||
      now >= work.until ||
      !current()
    )
      throw errors.versionConflict(work.key);
    const day = date(now).slice(0, 10);
    const dayTokens =
      this.dayUsage(view, day) +
      (lease.costPath.startsWith(usagePrefix + day + "/") ? spent.chargedTokens - usage.maxTokens : 0);
    const maxTokens = Math.min(requested, Math.max(0, usage.dailyLimit - dayTokens));
    const next = { ...work, until: now + 45_000 };
    const costPath = usagePrefix + day + "/" + randomUUID() + ".json";
    await this.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: epoch(view),
      intentKey: "maintenance-progress:" + work.token + ":" + view.commitSeq,
      fingerprint: maintenanceFingerprint([step.path, next, spent]),
      writes: [
        step,
        knowledgeRecordStep(workPath(work.key), next, stored.version),
        knowledgeRecordStep(lease.costPath, { tokens: spent.chargedTokens }, view.read(lease.costPath)!.version),
        knowledgeRecordStep(costPath, { tokens: maxTokens }, null),
      ],
      fence: () => {
        if (!current() || this.now() >= work.until) throw errors.versionConflict(work.key);
      },
    });
    const updated = this.writer.snapshot();
    if (updated.commitSeq !== view.commitSeq + 1) throw errors.versionConflict(work.key);
    lease.view = updated;
    lease.work = next;
    lease.costPath = costPath;
    lease.usage = { ...usage, dayTokens, maxTokens };
    lease.spent.calls += spent.calls;
    lease.spent.chargedTokens += spent.chargedTokens;
    lease.spent.maxTokens += usage.maxTokens;
  }

  async settle(
    lease: NonNullable<Awaited<ReturnType<MaintenanceWork["claim"]>>>,
    state: MaintenanceResult["state"],
    usage: Pick<MaintenanceUsage, "calls" | "chargedTokens">,
    changes: MaintenanceChange[],
    writes: readonly Write[],
    current: () => boolean,
    reason?: string,
    validate?: (phase: "writing" | "finalizing") => void,
    removes: readonly string[] = [],
    completedAt: string | null = null,
  ) {
    const success = state === "committed" || state === "no-op";
    const view = success ? lease.view : this.writer.snapshot();
    const stored = readKnowledgeRecord(view, workPath(lease.work.key), workShape);
    if (
      !stored ||
      stored.data.token !== lease.work.token ||
      stored.data.state !== "leased" ||
      this.now() >= stored.data.until
    )
      return;
    const waiting = state === "blocked" && reason === "daily-budget" && usage.calls === 0 && usage.chargedTokens === 0;
    const attempt = stored.data.attempt - Number(waiting || state === "cancelled");
    const failed = state === "dead-letter" || (state === "retry" && attempt >= 3);
    const retryAt = waiting
      ? (Math.floor(this.now() / 86_400_000) + 1) * 86_400_000
      : !success && !failed && state !== "cancelled"
        ? this.now() + 15_000 * 2 ** (attempt - 1)
        : 0;
    const result: MaintenanceResult = {
      state: failed ? "dead-letter" : state,
      updatedAt: date(this.now()),
      ...(lease.archive && {
        batch: {
          id: lease.work.key,
          completedAt: success ? completedAt : null,
          operations: changes.length,
          modelCalls: lease.spent.calls + usage.calls,
        },
      }),
      maintenance: {
        attempt,
        ...(retryAt && { retryAt: date(retryAt) }),
        usage: {
          ...lease.usage,
          calls: lease.spent.calls + usage.calls,
          maxTokens: lease.spent.maxTokens + lease.usage.maxTokens,
          chargedTokens: lease.spent.chargedTokens + usage.chargedTokens,
          dayTokens: lease.usage.dayTokens + usage.chargedTokens,
        },
        changes,
        ...(reason && { reason }),
      },
    };
    await this.writeResult(
      view,
      lease.occurrence,
      result,
      [
        knowledgeRecordStep(
          workPath(lease.work.key),
          {
            ...stored.data,
            attempt,
            state: success
              ? "done"
              : failed
                ? "dead-letter"
                : waiting
                  ? "waiting-budget"
                  : state === "cancelled"
                    ? "cancelled"
                    : "retry",
            until: retryAt,
          },
          stored.version,
        ),
        knowledgeRecordStep(lease.costPath, { tokens: usage.chargedTokens }, view.read(lease.costPath)!.version),
        ...writes,
      ],
      success ? () => current() && this.now() < stored.data.until : () => true,
      validate,
      removes,
    );
    return result;
  }

  private async writeResult(
    view: KnowledgeSnapshot,
    occurrence: string,
    result: MaintenanceResult,
    writes: readonly Write[],
    current: () => boolean,
    validate?: (phase: "writing" | "finalizing") => void,
    removes: readonly string[] = [],
  ) {
    const path = resultPath(occurrence);
    await this.writer.commit({
      expectedCommitSeq: view.commitSeq,
      expectedEpochs: epoch(view),
      intentKey: "maintenance-result:" + randomUUID(),
      fingerprint: maintenanceFingerprint(result),
      removes,
      writes: [...writes, knowledgeRecordStep(path, result, view.read(path)?.version ?? null)],
      fence: (phase) => {
        if (!current()) throw new HuhuError("VERSION_CONFLICT", "整理租约、来源或计划已变化");
        validate?.(phase);
      },
    });
  }
}
