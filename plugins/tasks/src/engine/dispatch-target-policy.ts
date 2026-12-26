import { dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import {
  errors,
  type TaskDto,
  type TaskExecution,
  type TaskTargetEligibility,
  type TaskTargetRequest,
} from "@huhu/contracts";
import {
  fingerprint,
  type DispatchInput,
  type DispatchReceipt,
  type DispatchRecord,
  type DispatchSnapshot,
  type DispatchStore,
} from "./dispatch-store.js";
import { agentDispatchBlocker, type TasksService } from "./service.js";
import { rejectDispatch, type TaskDispatchExecutor, type TaskDispatchWork } from "./dispatch-types.js";

interface TargetPorts {
  tasks: Pick<TasksService, "dependencies" | "withTaskWrite">;
  store: Pick<DispatchStore, "owns">;
  machineId: string;
  executor: TaskDispatchExecutor | undefined;
  readArtifact: ((path: string) => { version: string; text: string } | null) | undefined;
  configurationIssue:
    | ((execution: TaskExecution, target: TaskDispatchWork["agentTarget"], taskId: string) => string | undefined)
    | undefined;
  workspaceRevision: ((spaceId: string) => number | undefined) | undefined;
}

/** Captures only the current input/target identity and selected authorized
 * text; repeats the original target proof inside the existing graph/task
 * reservations. Does not own a dispatch write, reservation or execution. */
export class TaskDispatchTargetPolicy {
  constructor(private readonly d: TargetPorts) {}

  async withTargetPreflight(
    taskId: string,
    signal: AbortSignal,
    admit: (
      checkTargets: (task: TaskDto, targets: TaskTargetRequest[]) => boolean,
    ) => Promise<DispatchReceipt | TaskTargetRequest[]>,
  ): Promise<DispatchReceipt> {
    let identity: string | undefined;
    let evidence: TaskTargetEligibility[] | undefined;
    const attempt = () =>
      this.d.tasks.dependencies.withWrite(() =>
        this.d.tasks.withTaskWrite(taskId, () =>
          admit((task, targets) => {
            if (!targets.length && identity === undefined) return true;
            const workspaceRevisions = targets.map(({ execution }) =>
              execution.spaceId ? this.d.workspaceRevision?.(execution.spaceId) : undefined,
            );
            const current = fingerprint([task.inputRevision, task.inputHash, targets, workspaceRevisions]);
            if (!evidence) {
              identity = current;
              return false;
            }
            if (current !== identity) rejectDispatch("stale_input", "任务输入或执行目标已变化，请重新读取任务");
            for (const [index] of targets.entries()) {
              const result = evidence[index] ?? { state: "unsupported" };
              if (result.state === "unavailable")
                rejectDispatch("target_unavailable", dispatchTargetReason(result.reason));
              if (result.state === "unsupported")
                rejectDispatch("target_unsupported", dispatchTargetReason(result.reason));
            }
            return true;
          }),
        ),
      );
    const first = await attempt();
    if (!Array.isArray(first)) return first;
    // Both graph and task write queues are released during target discovery.
    evidence = (await this.d.executor?.targetEligibility?.(first, signal, taskId)) ?? [];
    signal.throwIfAborted();
    const second = await attempt();
    if (Array.isArray(second)) throw new Error("会话预检未完成");
    return second;
  }

  freezeContext(
    task: TaskDto,
    selection: NonNullable<DispatchInput["context"]>,
  ): NonNullable<DispatchSnapshot["context"]> {
    const { messageIds, artifacts } = selection;
    const selectedIds = new Set(messageIds);
    if (selectedIds.size !== messageIds.length || new Set(artifacts.map(({ path }) => path)).size !== artifacts.length)
      throw errors.invalidInput("上下文中有重复的消息或产物");
    const messages = messageIds.map((id) => {
      const comment = task.comments.find((item) => item.id === id);
      if (!comment || comment.body.length > 8_000) throw errors.invalidInput("所选消息不存在或超过 8000 字符");
      return { id, body: comment.body };
    });
    const referenced = new Set(
      task.references
        .filter((ref) => ref.kind === "file" && (ref.from === "task" || selectedIds.has(ref.from)))
        .map(({ path }) => path),
    );
    return {
      messages,
      artifacts: artifacts.map(({ path, expectedVersion }) => {
        if (!referenced.has(path) || !/\.(md|markdown|txt)$/i.test(path))
          throw errors.invalidInput("只能选取任务正文或所选消息关联的文本产物");
        const current = this.d.readArtifact?.(path);
        if (!current) throw errors.invalidInput("所选产物不存在或超出读取范围");
        if (expectedVersion !== undefined && expectedVersion !== current.version)
          throw errors.versionConflict(current.version);
        return { path, ...current, ...(expectedVersion !== undefined && { expectedVersion }) };
      }),
    };
  }

  retryTaskOpen(task: TaskDto): boolean {
    return !task.readOnly && task.type === "agent" && task.status !== "completed" && task.problems.length === 0;
  }

  definitelyUnsent(record: DispatchRecord): boolean {
    const { receipt, boundExecution } = record;
    return (
      !boundExecution &&
      receipt.state === "blocked" &&
      (receipt.reason === "target_unavailable" || receipt.reason === "target_unsupported")
    );
  }

  retryTaskIssue(
    task: TaskDto,
    original: DispatchRecord,
    target?: TaskDispatchWork["agentTarget"],
  ): string | undefined {
    if (task.recoveryProblem) return task.recoveryProblem;
    if (original.snapshot.execution.spaceId?.startsWith("space-task")) {
      if (task.execution?.spaceId !== original.snapshot.execution.spaceId) return "原任务临时目录授权已解除";
      const issue = this.d.configurationIssue?.(original.snapshot.execution, target, task.id);
      if (issue) return issue;
    }
    if (this.definitelyUnsent(original))
      return (
        this.firstDispatchBlocker(task) ?? this.d.configurationIssue?.(original.snapshot.execution, target, task.id)
      );
    if (!this.retryTaskOpen(task)) return "当前任务无法重试";
  }

  retryEvidence(record: DispatchRecord, confirmedFailure: () => boolean): boolean {
    if (!this.d.store.owns(record) || (record.claim !== null && record.claim.machineId !== this.d.machineId))
      return false;
    const { receipt, boundExecution, stop } = record;
    if (this.definitelyUnsent(record)) return true;
    if (
      receipt.state !== "running" ||
      !boundExecution ||
      (stop && ["pending", "sending", "unknown"].includes(stop.status))
    )
      return false;
    return confirmedFailure();
  }

  dispatchable(task: TaskDto): DispatchSnapshot["execution"] | null {
    const config = task.execution;
    if (!config || this.firstDispatchBlocker(task)) return null;
    return { ...config, target: config.target ?? { mode: "new" } };
  }

  firstDispatchBlocker(task: TaskDto, target?: TaskDispatchWork["agentTarget"]): string | undefined {
    return (
      agentDispatchBlocker(task) ??
      (task.execution ? this.d.configurationIssue?.(task.execution, target, task.id) : undefined)
    );
  }
}
