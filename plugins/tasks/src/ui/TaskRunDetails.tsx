import { Button } from "@huhu/ui/controls";
import type { TaskDto } from "@huhu/contracts";
import {
  requestOpenAgentSession,
  useCapability,
  useEngine,
  useQueryClient,
  type ModuleProps,
  type TaskDestination,
} from "@huhu/workbench";
import type { TaskDispatchView, TaskRunSummary } from "../engine/dispatch-store.js";
import { TaskRunMarkdownView } from "./compact.js";
import { receiptReason } from "./task-run-label.js";
import {
  CancelQueuedRun,
  RunQuestion,
  RunSupplement,
  StopRun,
  TaskRunWaiting,
  type Question,
} from "./TaskRunControls.js";
import { TaskRunDeliveries } from "./TaskRunDeliveries.js";

export function TaskRunDetails({
  task,
  taskRefreshing,
  questionFocus,
  row,
  run,
  showQueue = false,
  onOpenAgent,
  onNavigate,
}: {
  task: TaskDto;
  taskRefreshing: boolean;
  questionFocus?: TaskDestination | undefined;
  row: TaskDispatchView;
  run: TaskRunSummary | null | undefined;
  showQueue?: boolean;
  onOpenAgent?: (() => void) | undefined;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const questions = useCapability<Question[]>("tasks.questions.list", { taskId: task.id });
  const refresh = () =>
    qc.invalidateQueries({
      predicate: ({ queryKey: [vault, capability] }) =>
        vault === engine.vaultId && String(capability).startsWith("tasks."),
    });
  const session = row.session;
  const messages = task.comments.filter(
    (comment) => comment.run === row.runId && (comment.event === "result" || comment.event === "failed"),
  );
  const result = run?.result;
  let deliveryNotice = "";
  if (run?.finishedAt && run.state === "unknown") deliveryNotice = "原执行已结束，结果待核实。";
  else if (run?.state === "interrupted") deliveryNotice = "原执行被外部中断。";
  else if (result?.kind === "no_update") deliveryNotice = "原会话已结束，本轮没有结果正文。";
  else if (result?.delivery === "pending") deliveryNotice = "已保存原结果回执，正在核对任务时间线投递。";
  else if (result?.delivery === "target_missing") deliveryNotice = "原结果回执已保存，投递时未找到原任务。";
  else if (result?.delivery === "delivered" && messages.length === 0) {
    deliveryNotice = taskRefreshing ? "正在读取任务时间线中的运行结果…" : "未在原任务时间线中找到本次运行的结果正文。";
  }
  return (
    <>
      {showQueue && row.reason ? <p role="status">{receiptReason[row.reason]}</p> : null}
      {showQueue ? <CancelQueuedRun task={task} row={row} refresh={refresh} /> : null}
      {session && onOpenAgent ? (
        <Button
          onClick={() => {
            requestOpenAgentSession({ vaultId: engine.vaultId, spaceId: session.spaceId, sessionId: session.id });
            onOpenAgent();
          }}
        >
          定位原会话
        </Button>
      ) : null}
      {session && row.state === "running" && !run?.finishedAt ? (
        <TaskRunWaiting session={session} taskId={task.id} runId={row.runId} />
      ) : null}
      <StopRun
        task={task}
        row={row}
        canStop={!!session && row.state === "running" && !run?.finishedAt}
        refresh={refresh}
      />
      {questions.error ? (
        <p role="alert" className="hu-field-error">
          {questions.error.message}
        </p>
      ) : null}
      {(questions.data ?? [])
        .filter((question) => question.runId === row.runId)
        .map((question) => (
          <RunQuestion
            key={`${question.requestId}:${question.requestVersion}`}
            task={task}
            question={question}
            focusRequest={questionFocus?.questionId === question.requestId ? questionFocus : undefined}
            refresh={refresh}
          />
        ))}
      {session && task.status === "open" && run?.state === "running" && !task.readOnly ? (
        <RunSupplement task={task} row={row} refresh={refresh} />
      ) : null}
      <div data-testid={run?.finishedAt ? "managed-run-result" : undefined}>
        {deliveryNotice ? <p role="status">{deliveryNotice}</p> : null}
        {run?.finishedAt
          ? messages.map((message) => (
              <TaskRunMarkdownView key={message.id} id={`run-result-${message.id}`} value={message.body} />
            ))
          : null}
        {result?.kind === "result" && result.receiptId ? (
          <TaskRunDeliveries key={result.receiptId} task={task} receiptId={result.receiptId} onNavigate={onNavigate} />
        ) : null}
      </div>
    </>
  );
}
