import { matchesTaskRecovery, type DispatchSummaryView } from "./task-summary-query.js";
import { useExecutionTargets } from "./execution-targets.js";
import { flushTaskDetail } from "./detail-draft.js";
import { Button, ContentButton } from "@huhu/ui/controls";
import { isTaskAvailable, type TaskDto } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Badge, Dialog } from "@huhu/ui";
import {
  CapabilityError,
  createRequestId,
  useCapability,
  useEngine,
  useEngineEventStreamState,
  useQueryClient,
  type ModuleProps,
  type TaskDestination,
} from "@huhu/workbench";
import { Bot, CalendarClock, Info, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DispatchInput, RetryDispatch, TaskDispatchView, TaskRunSummary } from "../engine/dispatch-store.js";
import { readableReason } from "./format.js";
import { t } from "./i18n.js";
import { receiptReason, taskRunLabel } from "./task-run-label.js";
import { TaskMcpAuthorization } from "./TaskMcpAuthorization.js";
import { NewTaskRoundDialog } from "./NewTaskRoundDialog.js";
import { TASK_DISPATCH_LABEL } from "./TaskRows.js";
import { CancelQueuedRun } from "./TaskRunControls.js";
import { TaskRunDetails } from "./TaskRunDetails.js";

export { TaskRunDetails } from "./TaskRunDetails.js";

export function TaskDispatchPanel({
  dispatchSummary,
  task,
  zone,
  runs,
  rows,
  readError,
  onOpenAgent,
  onNavigate,
  destination,
}: {
  dispatchSummary: DispatchSummaryView;
  destination?: TaskDestination | undefined;
  task: TaskDto;
  zone: string | undefined;
  runs: TaskRunSummary[];
  rows: TaskDispatchView[] | undefined;
  readError: Error | null;
  onOpenAgent(): void;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  // Observe the list query that supplies this task without starting a second request.
  const { isFetching: taskRefreshing } = useCapability<TaskDto[]>(
    "tasks.list",
    { category: "all" },
    { enabled: false },
  );
  const { value: summary, error: summaryError } = dispatchSummary;
  const stream = useEngineEventStreamState();
  const { id: taskId, inputRevision, inputHash } = task;
  const [opened, setOpened] = useState<string | null>(null);
  const runList = useRef<HTMLElement>(null);
  const destinationUsed = useRef<TaskDestination>(null);
  useEffect(() => {
    if (!destination || destinationUsed.current === destination) return;
    const match = rows?.find(({ runId, superseded }) => runId === destination.runId && !superseded);
    if (!match) return;
    destinationUsed.current = destination;
    setOpened(match.dispatchId);
    if (!destination.questionId) {
      runList.current?.querySelector<HTMLElement>(`[data-run-id="${CSS.escape(match.runId)}"]`)?.focus();
    }
  }, [destination, rows]);
  const [request, setRequest] = useState<DispatchInput | null>(null);
  const [retry, setRetry] = useState<RetryDispatch | null>(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [earlyDialog, setEarlyDialog] = useState(false);
  const [newRoundOpen, setNewRoundOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const finishedRuns = new Set(runs.filter(({ finishedAt }) => finishedAt).map(({ id }) => id));
  const busyTask = summary?.occupied ?? false;
  const firstDispatch = summary?.state === "unsubmitted" || summary?.state === "not_delivered";
  const targets = useExecutionTargets(task.id, task.execution, !task.readOnly && task.status === "open" && !busyTask);
  const ready =
    !targets.issue &&
    !targets.isLoading &&
    task.type === "agent" &&
    !task.readOnly &&
    summary !== undefined &&
    !summaryError &&
    !busyTask &&
    !retry &&
    rows !== undefined &&
    !readError &&
    task.dispatchBlockers.length === 0;
  const canDispatch = ready && task.status === "open" && firstDispatch;
  const hasEndedRound = rows?.some(
    ({ superseded, state, reason, stop, runId }) =>
      !superseded &&
      state === "running" &&
      reason !== "foreign_machine" &&
      (stop?.status === "stopped" || stop?.status === "completed" || finishedRuns.has(runId)),
  );
  const showNewRound =
    task.status === "open" &&
    !task.readOnly &&
    (task.execution?.target?.mode ?? "new") === "new" &&
    hasEndedRound === true;
  const canStartRound = showNewRound && ready && !request && !submitting;
  const early = !isTaskAvailable(task.availableAt, new Date());
  const readinessReasons = new Set([...task.dependencyProblems, ...task.waitingReasons]);
  const blockers = [
    ...new Set(
      [...readinessReasons, ...task.dispatchBlockers].map((reason) =>
        readinessReasons.has(reason) ? readableReason(reason) : reason,
      ),
    ),
  ];
  if (targets.issue && !blockers.includes(targets.issue)) blockers.push(targets.issue);
  const mark = summary ? TASK_DISPATCH_LABEL[summary.state] : "—";
  let eligibility = "正在读取";
  if (task.status === "completed") eligibility = "任务已完成";
  else if (task.readOnly) eligibility = "只读任务";
  else if (task.dependencyProblems.length) eligibility = "前置关系有问题";
  else if (task.waitingReasons.length) eligibility = "等待前置";
  else if (blockers.length) eligibility = "暂不可派发";
  else if (summary?.occupiedByOtherInput) eligibility = "上一版输入仍占用任务";
  else if (summaryError || readError) eligibility = "读取失败";
  else if (summary && !firstDispatch) eligibility = mark;
  else if (early) eligibility = "未到最早派发时间";
  else if (ready) eligibility = "可派发";

  useEffect(() => {
    if (!busyTask || stream === "connected") return;
    const identity = { id: taskId, inputRevision, inputHash };
    const timer = setInterval(() => {
      void qc.invalidateQueries({
        type: "active",
        predicate: ({ queryKey }) => matchesTaskRecovery(queryKey, engine.vaultId, identity),
      });
    }, 1_500);
    return () => clearInterval(timer);
  }, [busyTask, stream, taskId, inputRevision, inputHash, engine.vaultId, qc]);

  const refresh = () =>
    qc.invalidateQueries({
      predicate: ({ queryKey: [vault, capability] }) =>
        vault === engine.vaultId && String(capability).startsWith("tasks."),
    });
  function newRequest(allowEarly: boolean): DispatchInput {
    return {
      taskId: task.id,
      dispatchId: createRequestId(),
      expectedVersion: task.version,
      inputRevision: task.inputRevision,
      inputHash: task.inputHash,
      ...(allowEarly && { allowEarly: true }),
    };
  }
  async function submit(intent: DispatchInput) {
    setEarlyDialog(false);
    setSubmitting(true);
    setNote("");
    setError("");
    try {
      const latest = await flushTaskDetail(engine, task);
      if (!latest || latest.type !== "agent" || latest.dispatchBlockers.length) {
        setError("请先处理任务编辑或派遣条件。");
        return;
      }
      if (!request) {
        if (!intent.allowEarly && !isTaskAvailable(latest.availableAt, new Date())) {
          setEarlyDialog(true);
          return;
        }
        intent = {
          ...intent,
          expectedVersion: latest.version,
          inputRevision: latest.inputRevision,
          inputHash: latest.inputHash,
        };
      }
      setRequest(intent);
      await engine.call("tasks.dispatch", intent, { write: true, idempotencyKey: intent.dispatchId });
      setRequest(null);
      setNote(intent.newRound ? "新轮次已受理。" : "派遣已受理。");
      await refresh();
    } catch (failure) {
      if (failure instanceof CapabilityError && failure.code !== "INTERNAL" && failure.code !== "UNAUTHENTICATED") {
        setRequest(null);
        setError(failure.message);
        await refresh();
      } else setNote("未收到派遣确认。请核对原请求。");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRetry(intent: RetryDispatch) {
    setSubmitting(true);
    setNote("");
    setError("");
    try {
      if (!retry) {
        const latest = await flushTaskDetail(engine, task);
        if (
          !latest ||
          latest.inputHash !== task.inputHash ||
          latest.inputRevision !== task.inputRevision ||
          latest.type !== "agent"
        ) {
          setError("任务输入已变化，请核对后按最新内容派遣。");
          return;
        }
      }
      setRetry(intent);
      await engine.call("tasks.dispatch.retry", intent, { write: true, idempotencyKey: intent.retryId });
      setRetry(null);
      setNote("原输入已排队重试，等待 Agent 确认。");
      await refresh();
    } catch (failure) {
      if (failure instanceof CapabilityError && failure.code !== "INTERNAL" && failure.code !== "UNAUTHENTICATED") {
        setRetry(null);
        setError(failure.message);
        await refresh();
      } else setNote("未收到重试确认。请核对原重试。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section ref={runList} aria-label="Agent 派遣">
      <div className="tasks-detail-card tasks-dispatch-card" data-testid="task-dispatch-card">
        <dl>
          {[
            { icon: Bot, label: "派发标记", value: mark },
            {
              icon: CalendarClock,
              label: "最早派发",
              value: task.availableAt ? (
                <time dateTime={task.availableAt}>{formatVaultInstant(task.availableAt, zone)}</time>
              ) : (
                "未设置"
              ),
            },
            { icon: Info, label: "执行资格", value: eligibility },
          ].map(({ icon: Icon, label, value }) => (
            <div className="tasks-prop" key={label}>
              <dt>
                <Icon size={16} aria-hidden />
                {label}
              </dt>
              <dd className="tasks-prop-value">{value}</dd>
            </div>
          ))}
        </dl>
        {request ? (
          <span className="tasks-dispatch-submit">
            <Button loading={submitting} onClick={() => void submit(request)}>
              核对原请求
            </Button>
          </span>
        ) : task.status === "open" && (summary === undefined || firstDispatch) ? (
          <span className="tasks-dispatch-submit">
            <Button
              icon={Send}
              variant="primary"
              disabled={!canDispatch || submitting}
              onClick={() => (early ? setEarlyDialog(true) : void submit(newRequest(false)))}
            >
              {canDispatch ? (early ? "提前派遣" : "立即派遣") : "派发给 Agent"}
            </Button>
          </span>
        ) : null}
        {task.status === "open" && blockers.length ? (
          <ul className="tasks-reasons" data-testid="task-readiness-reasons">
            {blockers.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {onNavigate ? (
        <Button variant="ghost" controlSize="compact" onClick={() => onNavigate("health", "all")}>
          在健康中心查看派遣容量 ↗
        </Button>
      ) : null}
      {task.mcpAuthorization ||
      (task.execution?.provider === "codex" && (task.execution.target?.mode ?? "new") === "new") ? (
        <div className="row">
          <Button onClick={() => setMcpOpen(true)}>任务 MCP 授权</Button>
          <span>{task.mcpAuthorization ? `已授权 ${task.mcpAuthorization.tools.length} 项工具` : "未授权工具"}</span>
        </div>
      ) : null}
      <DialogPresence>
        {(presentation) =>
          mcpOpen ? (
            <TaskMcpAuthorization
              presentation={presentation}
              task={task}
              close={() => setMcpOpen(false)}
              refresh={refresh}
            />
          ) : null
        }
      </DialogPresence>
      {summaryError ? <p role="status">暂时无法读取派遣摘要。</p> : null}
      {summary?.occupiedByOtherInput ? <p role="status">旧输入仍有派遣占用。</p> : null}
      {showNewRound ? (
        <Button
          variant="primary"
          aria-disabled={!canStartRound}
          onClick={() => {
            if (canStartRound) setNewRoundOpen(true);
          }}
        >
          开始新一轮
        </Button>
      ) : null}
      {retry ? (
        <Button loading={submitting} disabled={submitting} onClick={() => void submitRetry(retry)}>
          核对原重试
        </Button>
      ) : null}
      {note ? <p role="status">{note}</p> : null}
      {error || readError ? (
        <p role="alert" className="hu-field-error">
          {error || readError?.message}
        </p>
      ) : null}
      {rows?.map((row) => {
        const run = runs.find(({ id }) => id === row.runId);
        const expanded = opened === row.dispatchId;
        return (
          <article
            key={row.dispatchId}
            tabIndex={-1}
            className="tasks-task-run"
            data-testid="managed-task-run"
            data-run-id={row.runId}
          >
            <header>
              <Badge tone={row.state === "unknown" ? "warning" : "neutral"}>{taskRunLabel(row, run)}</Badge>
              <span>第 {row.attempt} 次尝试</span>
              <time dateTime={row.acceptedAt}>{formatVaultInstant(row.acceptedAt, zone)}</time>
              {!row.superseded ? (
                <ContentButton aria-expanded={expanded} onClick={() => setOpened(expanded ? null : row.dispatchId)}>
                  {expanded ? t.detail.collapse : t.detail.expand}
                </ContentButton>
              ) : null}
            </header>
            {row.reason ? <p role="status">{receiptReason[row.reason]}</p> : null}
            {row.canRetry && !retry ? (
              <Button
                disabled={submitting || !!request || !!targets.issue || targets.isLoading}
                onClick={() =>
                  void submitRetry({ taskId: task.id, dispatchId: row.dispatchId, retryId: createRequestId() })
                }
              >
                重试原输入
              </Button>
            ) : null}
            {!row.superseded ? <CancelQueuedRun task={task} row={row} refresh={refresh} /> : null}
            {expanded ? (
              <TaskRunDetails
                task={task}
                questionFocus={destination?.runId === row.runId ? destination : undefined}
                taskRefreshing={taskRefreshing}
                row={row}
                run={run}
                onOpenAgent={onOpenAgent}
                onNavigate={onNavigate}
              />
            ) : null}
          </article>
        );
      })}
      <Dialog
        open={earlyDialog}
        title="提前派遣"
        onClose={() => setEarlyDialog(false)}
        actions={
          <>
            <Button onClick={() => setEarlyDialog(false)}>取消</Button>
            <Button variant="primary" disabled={!canDispatch} onClick={() => void submit(newRequest(true))}>
              确认提前派遣
            </Button>
          </>
        }
      >
        <p>
          最早派遣时间为 {task.availableAt ? formatVaultInstant(task.availableAt, zone) : "未设置"}
          。确认后仅对此次派遣提前。
        </p>
      </Dialog>
      <DialogPresence>
        {(presentation) =>
          newRoundOpen ? (
            <NewTaskRoundDialog
              presentation={presentation}
              task={task}
              canStart={canStartRound}
              early={early}
              onClose={() => setNewRoundOpen(false)}
              onStart={(context) => {
                setNewRoundOpen(false);
                void submit({ ...newRequest(early), newRound: true, context });
              }}
            />
          ) : null
        }
      </DialogPresence>
    </section>
  );
}
