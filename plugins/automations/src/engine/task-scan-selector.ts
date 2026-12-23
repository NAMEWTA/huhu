import {
  PLAN_PREVIEW_DETAIL_LIMIT,
  PLAN_PREVIEW_ROW_LIMIT,
  taskReadinessBlocker,
  type PlanPreviewDetails,
  type TaskAutomationScanInput,
  type TaskAutomationSelectionService,
  type TaskDispatchSummaryQuery,
  type TaskDto,
  type TaskTargetEligibility,
  type TaskTargetPreflight,
  type TaskTargetRequest,
  type WorkbenchPreviewAccess,
} from "@huhu/contracts";
import { dispatchWindow } from "./dispatch-window.js";
import { classify, type Candidate, type ScanFilter, type Skipped, type SnapshotTask } from "./scan.js";

export interface TaskQueryLike extends TaskDispatchSummaryQuery {
  withGraph?<T>(read: () => Promise<T>): Promise<T>;
  listAll(now?: Date): TaskDto[];
  snapshot(taskId: string): TaskDto;
  agentDispatchBlocker?(task: TaskDto): string | undefined;
  targetEligibility?: TaskTargetPreflight;
  workspaceRevision?(spaceId: string): number | undefined;
}

interface TaskSelectionDeps {
  taskQuery(): TaskQueryLike | undefined;
  spaceState(spaceId: string): { state: "ok" | "missing" | "inaccessible"; root?: string };
  cliAvailable(provider: string): boolean;
  /** 每次扫描前刷新“有哪些 CLI 可用”（启动时探测的结果会过期：之后才安装的 CLI、启动时探测超时的 CLI）；失败不影响扫描。 */
  refreshClis?(): Promise<void>;
  holds(taskId: string, inputHash: string): boolean;
  now(): Date;
  zone(): string;
}

type ScanTask = SnapshotTask & { version: string; path: string };
type TaskScanSelection = { tasksDisabled: boolean; candidates: Candidate<ScanTask>[]; skipped: Skipped<ScanTask>[] };
type ScanTargetProbe = {
  task: Pick<ScanTask, "id" | "inputRevision" | "inputHash">;
  request: TaskTargetRequest;
  workspaceRevision: number | undefined;
};
type ScanTargetEvidence = Omit<ScanTargetProbe, "request"> & {
  query: TaskQueryLike | undefined;
  result: TaskTargetEligibility;
};
const maxTaskScanProbeRounds = 3;

function taskScanFilter(input: TaskAutomationScanInput, zone: string, now: Date): ScanFilter {
  return {
    tags: input.tags,
    now,
    ...(input.window && { window: dispatchWindow(input.window, zone, now) }),
    includeOverdue: input.includeOverdue ?? false,
    includeUnscheduled: input.includeUnscheduled ?? !input.window,
  };
}

export class TaskScanSelector implements TaskAutomationSelectionService {
  private readonly abort = new AbortController();
  constructor(private readonly d: TaskSelectionDeps) {}

  close(): void {
    this.abort.abort();
  }

  async refresh(): Promise<void> {
    await this.d.refreshClis?.();
  }

  async preview(
    input: TaskAutomationScanInput,
    instructions: string,
    signal: AbortSignal,
    access?: WorkbenchPreviewAccess,
  ) {
    const { tasksDisabled, candidates, skipped } = await this.select(input, instructions, signal);
    if (tasksDisabled) return { kind: "skipped" as const, reason: "tasks-unavailable" };
    const summary = { kind: "ready" as const, safeSummary: `可派遣任务 ${candidates.length} 项` };
    if (!access) return summary;
    const details: PlanPreviewDetails = { candidates: [], skipped: [], candidateCount: 0, skippedCount: 0 };
    for (const { task } of candidates) {
      if (!access.canRead(task.path)) continue;
      details.candidateCount++;
      if (details.candidates.length < PLAN_PREVIEW_ROW_LIMIT) details.candidates.push({ title: task.title });
    }
    for (const { task, reason, detail } of skipped) {
      if (!access.canRead(task.path)) continue;
      details.skippedCount++;
      if (details.skipped.length < PLAN_PREVIEW_ROW_LIMIT)
        details.skipped.push({
          title: task.title,
          reason,
          ...(access.includeReasonDetail && detail && { detail: detail.slice(0, PLAN_PREVIEW_DETAIL_LIMIT) }),
        });
    }
    return { ...summary, details };
  }

  async scan(input: TaskAutomationScanInput, instructions: string, signal: AbortSignal) {
    const { tasksDisabled, candidates, skipped } = await this.select(input, instructions, signal);
    return {
      available: !tasksDisabled,
      candidates: candidates.map(({ task }) => ({
        taskId: task.id,
        expectedVersion: task.version,
        inputRevision: task.inputRevision,
        inputHash: task.inputHash,
      })),
      skipped: skipped.map(({ task, reason }) => ({ taskId: task.id, reason })),
    };
  }

  /** 在图锁内取快照，释放后探测外部执行目标，再持锁复核版本。 */
  async select(
    input: TaskAutomationScanInput,
    instructions: string,
    callerSignal?: AbortSignal,
    zone?: string,
  ): Promise<TaskScanSelection> {
    const signal = callerSignal ? AbortSignal.any([this.abort.signal, callerSignal]) : this.abort.signal;
    const evidence = new Map<string, ScanTargetEvidence>();
    for (let round = 0; ; round++) {
      signal.throwIfAborted();
      const query = this.d.taskQuery();
      const read = async () => {
        signal.throwIfAborted();
        return this.classifyTaskScan(query, input, instructions, this.d.now(), zone ?? this.d.zone(), evidence);
      };
      const { selection, pending } = await (query?.withGraph ? query.withGraph(read) : read());
      signal.throwIfAborted();
      if (this.d.taskQuery() !== query) {
        if (round < maxTaskScanProbeRounds) continue;
        return { tasksDisabled: true, candidates: [], skipped: [] };
      }
      if (!pending.length || round >= maxTaskScanProbeRounds) return selection;
      const results = await query?.targetEligibility?.(
        pending.map(({ request }) => request),
        signal,
      );
      for (const [index, { task, workspaceRevision }] of pending.entries()) {
        evidence.set(task.id, { task, workspaceRevision, query, result: results?.[index] ?? { state: "unsupported" } });
      }
    }
  }

  private taskScanSnapshot(query: TaskQueryLike | undefined, input: TaskAutomationScanInput, now: Date, zone: string) {
    const targets = {
      holds: this.d.holds,
      spaceAccessible: (id: string) => this.d.spaceState(id).state,
      cliAvailable: this.d.cliAvailable,
    };
    const snapshots = query?.listAll(now) ?? [];
    const byId = new Map(snapshots.map((task) => [task.id, task]));
    const inputs = snapshots
      .filter(({ type, status }) => type === "agent" && status === "open")
      .map(({ id, inputRevision, inputHash }) => ({ taskId: id, inputRevision, inputHash }));
    const summaries = new Map(query?.summaries(inputs).map((summary) => [summary.taskId, summary]));
    const classified = classify(
      snapshots.map((task) => this.scanSnapshot(task, query, summaries.get(task.id) ?? null)),
      targets,
      taskScanFilter(input, zone, now),
    );
    return { byId, ...classified };
  }

  private classifyTaskScan(
    query: TaskQueryLike | undefined,
    input: TaskAutomationScanInput,
    instructions: string,
    now: Date,
    zone: string,
    evidence: ReadonlyMap<string, ScanTargetEvidence>,
  ) {
    const { byId, candidates, skipped } = this.taskScanSnapshot(query, input, now, zone);
    const eligible: typeof candidates = [];
    const pending: ScanTargetProbe[] = [];
    for (const candidate of candidates) {
      const { task } = candidate;
      const mode = task.execution?.target;
      const proof = evidence.get(task.id);
      if (!mode) {
        if (proof) skipped.push({ task, reason: "task-blocked", detail: "任务输入或执行目标已变化，请重新预览" });
        else eligible.push(candidate);
        continue;
      }
      const spaceId = task.execution?.spaceId;
      const workspaceRevision = spaceId ? query?.workspaceRevision?.(spaceId) : undefined;
      if (!proof) {
        const { execution, body } = byId.get(task.id)!;
        pending.push({ task, request: { execution: execution!, body, instructions }, workspaceRevision });
        skipped.push({
          task,
          reason: "target-preflight-incomplete",
          detail: "候选持续变化，未能在本轮扫描中核实执行目标",
        });
        continue;
      }
      const result =
        query === proof.query &&
        proof.task.inputRevision === task.inputRevision &&
        proof.task.inputHash === task.inputHash &&
        proof.workspaceRevision === workspaceRevision
          ? proof.result
          : { state: "unavailable" as const, reason: "任务输入或执行目标已变化，请重新预览" };
      if (result.state === "ready") eligible.push(candidate);
      else
        skipped.push({
          task: candidate.task,
          reason: `${mode === "resume" ? "history" : "session"}-${result.state}`,
          ...(result.reason && { detail: result.reason }),
        });
    }
    return { pending, selection: { tasksDisabled: !query, candidates: eligible, skipped } satisfies TaskScanSelection };
  }

  templateIssue(spaceId: string, provider: string, body: string): string | undefined {
    if (!body.trim()) return "empty-template";
    if (!spaceId.trim()) return "missing-space";
    const { state } = this.d.spaceState(spaceId);
    if (state !== "ok") return state === "missing" ? "missing-space" : "space-inaccessible";
    if (!provider.trim() || !this.d.cliAvailable(provider)) return "cli-missing";
    return undefined;
  }

  private scanSnapshot(t: TaskDto, query: TaskQueryLike | undefined, dispatch: SnapshotTask["dispatch"]): ScanTask {
    const blocker = query?.agentDispatchBlocker?.(t);
    const readinessBlocker = t.readOnly ? "任务或 Vault 只读" : (t.recoveryProblem ?? taskReadinessBlocker(t));
    return {
      id: t.id,
      version: t.version,
      path: t.path,
      title: t.title,
      type: t.type,
      status: t.status,
      dispatch,
      tags: t.tags,
      availableAt: t.availableAt ?? null,
      execution: t.execution
        ? {
            spaceId: t.execution.spaceId,
            provider: t.execution.provider,
            ...(t.execution.target?.mode !== "new" && { target: t.execution.target?.mode }),
          }
        : null,
      inputRevision: t.inputRevision,
      inputHash: t.inputHash,
      dispatchBlockers: query?.agentDispatchBlocker ? (blocker ? [blocker] : []) : t.dispatchBlockers,
      ...(readinessBlocker && { readinessBlocker }),
    };
  }
}
