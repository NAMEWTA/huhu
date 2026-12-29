import "./home-widget.css";
import { ContentButton } from "@huhu/ui/controls";
import { t } from "./i18n.js";
import type { Settings, TaskDto } from "@huhu/contracts";
import { Badge, Button, EmptyState, IconButton, MOTION_TOKENS, Segmented, Select, useMotionPolicy } from "@huhu/ui";
import {
  HomeTaskCardContext,
  requestOpenTask,
  useQuickActions,
  useCapability,
  useDiscoveredCapabilities,
  WidgetReadStatus,
  type HomeWidgetContribution,
} from "@huhu/workbench";
import { ArrowRight, Check, ChevronRight, ListTodo, Plus, Square } from "lucide-react";
import { useCallback, useContext, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { inCategory } from "../shared/categories.js";
import { useTaskDayRefresh, useTaskToday } from "./useTaskToday.js";
import { useTaskStatusChanges } from "./useTaskStatusChanges.js";
import { EarlyTaskCompletionDialog } from "./EarlyTaskCompletionDialog.js";

type Filter = "all" | "today";
type Props = ComponentProps<HomeWidgetContribution["component"]>;
const taskFilter = (config: Props["config"]): Filter => (config["filter"] === "today" ? "today" : "all");

export function TasksHomeWidget({ config, onNavigate }: Props) {
  const filter = taskFilter(config);
  return <TaskList key={filter} initialFilter={filter} onNavigate={onNavigate} />;
}

function TaskList({ initialFilter, onNavigate }: { initialFilter: Filter; onNavigate: Props["onNavigate"] }) {
  const card = useContext(HomeTaskCardContext);
  const reportCount = card?.reportCount;
  const { reduced } = useMotionPolicy();
  const { changes, changeStatus, earlyCompletion, cancelEarlyCompletion, confirmEarlyCompletion, retryStatusReads } =
    useTaskStatusChanges();
  const create = useQuickActions().find((action) => action.id === "tasks.new");
  // Share the exact cache entry reread by useTaskStatusChanges after a write or conflict.
  const tasks = useCapability<TaskDto[]>("tasks.list", { category: "all" });
  const settings = useCapability<Pick<Settings, "dateTime">>("settings.get");
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const capabilities = useDiscoveredCapabilities();
  const [filter, setFilter] = useState(initialFilter);
  const [mark, setMark] = useState<string | null>(null);
  const submitted = useRef(new Set<string>());
  const [error, setError] = useState<string | null>(null);
  const today = useTaskToday(settings.isError ? null : settings.data?.dateTime.zone);
  const { refetch } = tasks;
  const reread = useCallback(() => void refetch(), [refetch]);
  useTaskDayRefresh(today, reread);
  const canComplete =
    vault.isSuccess &&
    !vault.data.readOnly &&
    capabilities.isSuccess &&
    capabilities.data.some(({ name }) => name === "tasks.setStatus");
  const isCompleting = (task: TaskDto) => {
    const change = changes.get(task.id);
    return change?.next === "completed" && !change.failed;
  };
  const open = tasks.data?.filter((task) => task.status === "open") ?? [];
  const remaining = open.filter((task) => !isCompleting(task)).length;
  useLayoutEffect(() => {
    if (tasks.isSuccess) return reportCount?.(remaining);
  }, [tasks.isSuccess, remaining, reportCount]);

  // Report a failed write only in the card which initiated it. The shared store owns
  // the five-second undo window, version check, reread and flush on departure.
  useLayoutEffect(() => {
    for (const id of submitted.current) {
      const change = changes.get(id);
      if (change?.failed) setError("未能保存任务状态。请检查写入权限，若任务已被修改，请核对后重试。");
      if (!change || change.failed) submitted.current.delete(id);
    }
  }, [changes]);
  const readFailed = [...changes.values()].some((change) => change.readFailed);
  useLayoutEffect(() => {
    if (!mark) return;
    if (reduced) {
      setMark(null);
      return;
    }
    const timer = setTimeout(() => setMark(null), MOTION_TOKENS.settle);
    return () => clearTimeout(timer);
  }, [mark, reduced]);

  const datePending = filter === "today" && today === null;
  const matching = open.filter((task) => filter === "all" || (today !== null && inCategory(task, filter, today)));
  const count = matching.filter((task) => !isCompleting(task)).length;
  const rows = matching.filter((task) => !isCompleting(task) || (!reduced && task.id === mark)).slice(0, 5);

  function complete(task: TaskDto, confirmed = false) {
    if (!canComplete || task.readOnly || changes.has(task.id)) return;
    setError(null);
    if (!task.waitingReasons.length || confirmed) {
      submitted.current.add(task.id);
      if (!reduced) setMark(task.id);
    }
    if (confirmed) confirmEarlyCompletion();
    else changeStatus(task, "completed", true);
  }

  return (
    <div className="tasks-home-widget" data-testid="card-tasks">
      {earlyCompletion ? (
        <EarlyTaskCompletionDialog
          task={earlyCompletion}
          onCancel={cancelEarlyCompletion}
          onConfirm={() => {
            if (canComplete && !changes.has(earlyCompletion.id)) complete(earlyCompletion, true);
            else cancelEarlyCompletion();
          }}
        />
      ) : null}
      <div className="shell-card-head">
        <h2>
          <ListTodo size={16} aria-hidden />
          {card?.title || "我的任务"} {tasks.isSuccess && !datePending && !readFailed ? <Badge>{count}</Badge> : null}
        </h2>
        <div className="row">
          <Segmented<Filter>
            label="任务范围"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "全部" },
              { value: "today", label: "今天" },
            ]}
          />
          <IconButton
            icon={Plus}
            label="添加任务"
            aria-description={!create ? "当前无法新建任务，请检查插件及写入权限。" : undefined}
            disabled={!create}
            onClick={(event) => create?.open(event.currentTarget)}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="hu-field-error">
          {error}
        </p>
      ) : null}
      {readFailed || tasks.isError || !tasks.data || datePending ? (
        <WidgetReadStatus
          failed={readFailed || tasks.isError || (datePending && settings.isError)}
          retry={() => {
            if (!retryStatusReads()) void (datePending && !tasks.isError ? settings.refetch() : tasks.refetch());
          }}
        />
      ) : (
        <div>
          {rows.map((task) => (
            <div className="tasks-home-widget-row" key={task.id}>
              <IconButton
                icon={isCompleting(task) ? Check : Square}
                data-checking={isCompleting(task) || undefined}
                label={`${isCompleting(task) ? "已勾选" : "完成任务"} ${task.title}`}
                disabled={!canComplete || task.readOnly || changes.has(task.id)}
                aria-description={!canComplete || task.readOnly ? "此任务只读或当前没有完成权限。" : undefined}
                onClick={() => complete(task)}
              />
              <div className="hu-flex-fill tasks-home-widget-task">
                <strong title={task.title}>{task.title}</strong>
                <span>
                  {task.folderProblem ? t.folderMissing : task.folderPath.join(" / ") || t.folderRoot}
                  {task.due ? ` · ${task.due}` : ""}
                  {task.prerequisiteIds.length ? " · 有依赖" : ""}
                </span>
              </div>
              <span className="tasks-home-widget-type">
                <Badge>{task.type === "agent" ? "Agent" : "手动"}</Badge>
              </span>
              <IconButton
                icon={ChevronRight}
                label={`打开任务 ${task.title}`}
                onClick={() => {
                  requestOpenTask(task.id);
                  onNavigate("tasks");
                }}
              />
            </div>
          ))}
          {rows.length === 0 ? (
            <EmptyState
              icon={ListTodo}
              title={filter === "today" ? "今天没有待办任务" : "任务都完成了"}
              action={
                create && (
                  <Button controlSize="compact" icon={Plus} onClick={(event) => create.open(event.currentTarget)}>
                    新建任务
                  </Button>
                )
              }
            />
          ) : null}
        </div>
      )}
      <ContentButton variant="footer" onClick={() => onNavigate("tasks")}>
        查看所有任务 <ArrowRight size={14} aria-hidden />
      </ContentButton>
    </div>
  );
}

export function TasksHomeWidgetConfig({
  config,
  onChange,
  disabled,
}: ComponentProps<NonNullable<HomeWidgetContribution["configure"]>>) {
  return (
    <label className="row">
      显示任务
      <Select
        disabled={disabled}
        value={taskFilter(config)}
        onChange={(event) => onChange({ filter: event.target.value })}
      >
        <option value="all">全部待办</option>
        <option value="today">今日</option>
      </Select>
    </label>
  );
}
