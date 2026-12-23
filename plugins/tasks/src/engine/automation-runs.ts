import { readdirSync } from "node:fs";
import {
  errors,
  HuhuError,
  isHuhuError,
  OccurrenceSchema,
  TaskDispatchInputSchema,
  TaskDispatchReceiptSchema,
  TaskDispatchViewSchema,
  TaskExecutionSchema,
  TaskFollowUpDispatchSchema,
  TaskRunSummarySchema,
  type AutomationActionReceipt,
  type AutomationInspectResult,
  type Occurrence,
  type ScopedAutomationHandlers,
  type TaskAutomationAdmission,
} from "@huhu/contracts";
import { machineId, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import type { TaskDispatch } from "./dispatch.js";
import { fingerprint } from "./dispatch-store.js";
import type { TasksService } from "./service.js";

const dispatchCandidate = TaskDispatchInputSchema.pick({
  taskId: true,
  expectedVersion: true,
  inputHash: true,
  inputRevision: true,
});
const skip = z.strictObject({ taskId: z.string(), reason: z.string() });
const frozenWork = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("scan"),
    candidates: z.array(dispatchCandidate),
    skipped: z.array(skip),
    instructions: z.string().max(20_000),
    maxConcurrent: z.int().min(1).max(4),
  }),
  z.strictObject({
    kind: z.literal("template"),
    task: z.strictObject({
      id: z.string(),
      title: z.string(),
      body: z.string(),
      version: z.string(),
      inputRevision: z.number(),
      inputHash: z.string(),
      execution: TaskExecutionSchema,
    }),
  }),
  z.strictObject({ kind: z.literal("follow-up"), input: TaskFollowUpDispatchSchema }),
]);
const entrySchema = z.strictObject({
  occurrence: OccurrenceSchema,
  work: frozenWork,
  receipts: z.array(TaskDispatchReceiptSchema),
  skipped: z.array(skip),
  pending: z.boolean(),
  createdTaskId: z.string().nullable(),
});
type Entry = z.infer<typeof entrySchema>;
type Work = z.infer<typeof frozenWork>;
type ExecuteContext = Parameters<ScopedAutomationHandlers["execute"]>[1];
type Result = AutomationActionReceipt & { outcome?: "no-change" };
type Stored = { row: Entry; version: string };

export const TaskAutomationReceiptView = z.strictObject({
  occurrence: OccurrenceSchema.pick({
    occurrenceId: true,
    plan: true,
    actualAt: true,
    timing: true,
    operationRef: true,
  }),
  kind: frozenWork.options[0].shape.kind.or(frozenWork.options[1].shape.kind).or(frozenWork.options[2].shape.kind),
  template: z
    .strictObject({ id: z.string(), version: z.string(), inputRevision: z.number(), inputHash: z.string() })
    .nullable(),
  pending: z.boolean(),
  skipped: z.array(skip),
  createdTaskId: z.string().nullable(),
  executions: z.array(z.strictObject({ receipt: TaskDispatchViewSchema, run: TaskRunSummarySchema.nullable() })),
});

const dispatchTerminal = new Set(["cancelled", "stale_input", "expired", "blocked"]);
const expectedRejections = new Set([
  "task_occupied",
  "task_already_submitted",
  "stale_input",
  "task_unavailable",
  "not_due",
  "expired",
  "schedule-revoked",
  "target_unavailable",
  "target_unsupported",
]);
function rejectReason(error: unknown): string | undefined {
  if (!isHuhuError(error)) return undefined;
  if (error.code === "NOT_FOUND") return "task-deleted";
  if (error.code === "VERSION_CONFLICT" && !error.details?.reason) return "stale_input";
  const reason = error.details?.reason;
  return typeof reason === "string" && expectedRejections.has(reason) ? reason : undefined;
}

export class TaskAutomationRuns {
  private readonly directory = `runtime/${machineId()}/task-automation`;
  private readonly active = new Map<string, Promise<Stored>>();
  private source?: AbortSignal;
  private pendingFiles?: Set<string>;

  constructor(
    private readonly files: VaultFiles,
    private readonly tasks: TasksService,
    private readonly dispatch: TaskDispatch,
    private readonly admission: () => TaskAutomationAdmission | undefined,
  ) {}

  enable(signal: AbortSignal): void {
    this.source = signal;
    this.dispatch.wakeAfterReceipt();
  }

  private filename(ref: string) {
    return `${fingerprint(ref)}.json`;
  }

  private loadFile(name: string): Stored | undefined {
    const stored = this.files.read(`${this.directory}/${name}`);
    if (!stored) return undefined;
    const row = entrySchema.parse(JSON.parse(stored.bytes.toString("utf8")));
    if (this.filename(row.occurrence.operationRef) !== name)
      throw new HuhuError("WRITE_PARTIAL", "任务自动化回执身份不匹配");
    return { row, version: stored.version };
  }

  private load(ref: string) {
    return this.loadFile(this.filename(ref));
  }

  private async save(row: Entry, expectedVersion: string | null, assertAdmissible?: () => void): Promise<Stored> {
    const name = this.filename(row.occurrence.operationRef);
    const result = await this.files.write(`${this.directory}/${name}`, Buffer.from(JSON.stringify(row)), {
      expectedVersion,
      ...(assertAdmissible && { beforeCommit: assertAdmissible }),
    });
    if (row.pending) this.pendingFiles?.add(name);
    else this.pendingFiles?.delete(name);
    return { row, version: result.version };
  }

  hasPending(): boolean {
    if (this.files.readOnly || !this.source || this.source.aborted) return false;
    if (!this.pendingFiles) {
      const names = this.files.exists(this.directory)
        ? readdirSync(this.files.abs(this.directory), { withFileTypes: true })
        : [];
      this.pendingFiles = new Set(
        names.filter((entry) => entry.isFile() && /^[a-f0-9]{64}\.json$/.test(entry.name)).map(({ name }) => name),
      );
    }
    return this.pendingFiles.size > 0;
  }

  async resume(): Promise<void> {
    if (!this.hasPending()) return;
    const failures: unknown[] = [];
    for (const name of this.pendingFiles ?? []) {
      if (this.source?.aborted) return;
      try {
        const stored = this.loadFile(name);
        const source = this.source;
        if (stored?.row.pending && source)
          await this.continue(stored, () => this.assertAdmissible(stored.row.occurrence), source);
        else this.pendingFiles?.delete(name);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) throw new AggregateError(failures, "部分任务计划受理记录需要核实");
  }

  async close(): Promise<void> {
    delete this.source;
    await Promise.allSettled(this.active.values());
  }

  private assertAdmissible(occurrence: Occurrence): void {
    this.source?.throwIfAborted();
    if (!this.source || !this.admission()?.(occurrence.occurrenceId)) {
      throw new HuhuError("VERSION_CONFLICT", "原任务计划已停用、改期或删除", {
        details: { reason: "schedule-revoked" },
      });
    }
  }

  async submit(context: ExecuteContext, freeze: () => Promise<Work>): Promise<Result> {
    const { occurrence, signal, assertAdmissible } = context;
    const current = () => {
      signal.throwIfAborted();
      assertAdmissible();
    };
    let saved = this.load(occurrence.operationRef);
    if (!saved) {
      const work = frozenWork.parse(await freeze());
      current();
      saved = await this.save(
        {
          occurrence,
          work,
          receipts: [],
          skipped: work.kind === "scan" ? [...work.skipped] : [],
          pending: true,
          createdTaskId: null,
        },
        null,
        current,
      );
      this.dispatch.wakeAfterReceipt();
    }
    if (
      saved.row.occurrence.frozenInputRef !== occurrence.frozenInputRef ||
      saved.row.occurrence.occurrenceId !== occurrence.occurrenceId
    )
      throw errors.idempotencyMismatch();
    const completed = await this.continue(saved, current, signal);
    return this.effect(completed.row);
  }

  private continue(stored: Stored, assertAdmissible: () => void, signal: AbortSignal): Promise<Stored> {
    const id = stored.row.occurrence.operationRef;
    const running = this.active.get(id);
    if (running) return running;
    if (!stored.row.pending) return Promise.resolve(stored);
    const work = this.accept(stored, assertAdmissible, signal).finally(() => this.active.delete(id));
    this.active.set(id, work);
    return work;
  }

  private async accept(stored: Stored, assertAdmissible: () => void, signal: AbortSignal): Promise<Stored> {
    let current = stored;
    const { work, occurrence } = current.row;
    const source = {
      kind: "automation" as const,
      ruleId: occurrence.plan.planId,
      ruleVersion: occurrence.plan.revision,
      occurrenceId: occurrence.occurrenceId,
      maxConcurrent: work.kind === "scan" ? work.maxConcurrent : 1,
      ...(work.kind === "scan" && { instructions: work.instructions }),
    };
    const append = async (taskId: string, run: () => Promise<z.infer<typeof TaskDispatchReceiptSchema>>) => {
      if (
        current.row.receipts.some((receipt) => receipt.taskId === taskId) ||
        current.row.skipped.some((item) => item.taskId === taskId)
      )
        return;
      try {
        const receipt = await run();
        current = await this.save({ ...current.row, receipts: [...current.row.receipts, receipt] }, current.version);
      } catch (error) {
        const reason = rejectReason(error);
        if (!reason) throw error;
        current = await this.save(
          { ...current.row, skipped: [...current.row.skipped, { taskId, reason }] },
          current.version,
        );
      }
    };
    const dispatchIdFor = (taskId: string) => `scan-${fingerprint([occurrence.operationRef, taskId])}`;
    const dispatch = async (input: z.infer<typeof dispatchCandidate>) => {
      const dispatchId = dispatchIdFor(input.taskId);
      const request = { ...input, dispatchId };
      const prior = this.dispatch.readAcceptedRule(request, source);
      if (prior) return prior;
      assertAdmissible();
      return this.dispatch.acceptRule(request, source, assertAdmissible, signal);
    };
    if (work.kind === "scan") {
      for (const candidate of work.candidates) await append(candidate.taskId, () => dispatch(candidate));
    } else if (work.kind === "follow-up") {
      await append(work.input.taskId, async () => {
        const prior = this.dispatch.readAcceptedFollowUp(work.input);
        if (prior) return prior;
        assertAdmissible();
        return this.dispatch.acceptFollowUp(work.input, assertAdmissible, signal);
      });
    } else {
      const taskId = `task-${fingerprint(["template", occurrence.operationRef]).slice(0, 32)}`;
      await append(taskId, async () => {
        const prior = this.dispatch.readAcceptedAutomationSource({ taskId, dispatchId: dispatchIdFor(taskId) }, source);
        if (prior) return prior;
        const { title, body, execution } = work.task;
        const created = await this.tasks.createFromRule(
          { taskId, title, body, execution, ruleId: source.ruleId, occurrenceId: source.occurrenceId },
          assertAdmissible,
        );
        if (current.row.createdTaskId === null)
          current = await this.save({ ...current.row, createdTaskId: taskId }, current.version);
        return dispatch({
          taskId,
          expectedVersion: created.version,
          inputRevision: created.inputRevision,
          inputHash: created.inputHash,
        });
      });
    }
    const finished = await this.save({ ...current.row, pending: false }, current.version);
    this.dispatch.wakeAfterReceipt();
    return finished;
  }

  inspect(ref: string): AutomationInspectResult {
    const row = this.load(ref)?.row;
    return row
      ? { kind: "accepted", effect: this.effect(row) }
      : { kind: "confirmed-not-accepted", reason: "Tasks 尚未受理该发生" };
  }

  read(ref: string): z.infer<typeof TaskAutomationReceiptView> | null {
    const row = this.load(ref)?.row;
    if (!row) return null;
    const { occurrenceId, plan, actualAt, timing, operationRef } = row.occurrence;
    const template = row.work.kind === "template" ? row.work.task : null;
    return {
      occurrence: { occurrenceId, plan, actualAt, timing, operationRef },
      kind: row.work.kind,
      pending: row.pending,
      skipped: row.skipped,
      createdTaskId: row.createdTaskId,
      template: template
        ? {
            id: template.id,
            version: template.version,
            inputRevision: template.inputRevision,
            inputHash: template.inputHash,
          }
        : null,
      executions: row.receipts.map((receipt) => {
        try {
          return {
            receipt: this.dispatch.list(receipt.taskId).find(({ dispatchId }) => dispatchId === receipt.dispatchId) ?? {
              ...this.dispatch.read(receipt),
              session: null,
            },
            run: this.dispatch.runs(receipt.taskId).find(({ id }) => id === receipt.runId) ?? null,
          };
        } catch (error) {
          if (isHuhuError(error) && error.code === "NOT_FOUND")
            return { receipt: { ...receipt, session: null }, run: null };
          throw error;
        }
      }),
    };
  }

  private effect(row: Entry): Result {
    const result = this.read(row.occurrence.operationRef)!;
    const going = result.executions.some(
      ({ receipt, run }) => !run?.finishedAt && !dispatchTerminal.has(receipt.state),
    );
    const failed = result.executions.some(
      ({ receipt, run }) => dispatchTerminal.has(receipt.state) || run?.state === "failed",
    );
    const domainRef = { kind: "task-automation", id: row.occurrence.operationRef };
    const base = {
      operationRef: row.occurrence.operationRef,
      domainRef,
      safeSummary: `Tasks 已受理 ${row.receipts.length} 项，跳过 ${row.skipped.length} 项`,
    };
    if (result.executions.some(({ receipt }) => receipt.state === "unknown")) return { ...base, state: "unknown" };
    if (row.pending || going) return { ...base, state: "accepted" };
    if (failed) return { ...base, state: "failed" };
    if (row.receipts.length === 0)
      return row.work.kind === "scan"
        ? { ...base, state: "completed", outcome: "no-change" }
        : { ...base, state: "failed" };
    return { ...base, state: "completed" };
  }
}
