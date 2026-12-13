import { ContentButton } from "@huhu/ui/controls";
import { t } from "./i18n.js";
import type { Settings, TaskDto } from "@huhu/contracts";
import { Badge, EmptyState, IconButton, Segmented, Select } from "@huhu/ui";
import { CapabilityError, requestOpenTask, useQuickActions, useCapability, useDiscoveredCapabilities, useEngine, useQueryClient, WidgetReadStatus, type HomeWidgetContribution } from "@huhu/workbench";
import { ArrowRight, CheckCircle2, ChevronRight, Plus, Square } from "lucide-react";
import { useCallback, useState, type ComponentProps } from "react";
import { inCategory } from "../shared/categories.js";
import { useTaskReadinessClock, useTaskToday } from "./useTaskToday.js";
import { EarlyTaskCompletionDialog } from "./EarlyTaskCompletionDialog.js";

type Filter = "all" | "today";
type Props = ComponentProps<HomeWidgetContribution["component"]>;
const taskFilter = (config: Props["config"]): Filter => (config["filter"] === "today" ? "today" : "all");

export function TasksHomeWidget({ config, onNavigate }: Props) {
  const filter = taskFilter(config);
  return <TaskList key={filter} initialFilter={filter} onNavigate={onNavigate} />;
}

function TaskList({ initialFilter, onNavigate }: { initialFilter: Filter; onNavigate: Props["onNavigate"] }) {
  const engine = useEngine();
  const create = useQuickActions().find((action) => action.id === "tasks.new");
  const qc = useQueryClient();
  const tasks = useCapability<TaskDto[]>("tasks.list", { status: ["open"] });
  const settings = useCapability<Pick<Settings, "dateTime">>("settings.get");
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const capabilities = useDiscoveredCapabilities();
  const [filter, setFilter] = useState(initialFilter);
  const [completing, setCompleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [earlyCompletion, setEarlyCompletion] = useState<TaskDto | null>(null);
  const today = useTaskToday(settings.isError ? null : settings.data?.dateTime.zone);
  const { refetch } = tasks;
  const reread = useCallback(() => void refetch(), [refetch]);
  useTaskReadinessClock(tasks.data, today, reread);
  const canComplete = vault.isSuccess && !vault.data.readOnly && capabilities.isSuccess && capabilities.data.some(({ name }) => name === "tasks.setStatus");
  const matching = tasks.data?.filter((task) => filter === "all" || (today !== null && inCategory(task, filter, today))) ?? [];
  const datePending = filter === "today" && today === null;

  async function complete(task: TaskDto, confirmEarlyCompletion = false) {
    if (!canComplete || completing) return;
    if (task.waitingReasons.length && !confirmEarlyCompletion) {
      setEarlyCompletion(task);
      return;
    }
    setCompleting(task.id);
    setError(null);
    try {
      await engine.call("tasks.setStatus", { id: task.id, status: "completed", expectedVersion: task.version, ...(confirmEarlyCompletion && { confirmEarlyCompletion }) }, { write: true });
      await qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId });
    } catch (error) {
      if (error instanceof CapabilityError && error.code === "VERSION_CONFLICT") {
        const refreshed = await tasks.refetch();
        setError(refreshed.isSuccess ? "任务已被修改，已重新读取，请核对后重试。" : "任务已被修改，暂时无法读取新版本。");
      } else {
        setError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setCompleting(null);
    }
  }

  return (
    <div className="tasks-home-widget" data-testid="card-tasks">
      {earlyCompletion && settings.data?.dateTime.zone ? (
        <EarlyTaskCompletionDialog
          task={earlyCompletion}
          zone={settings.data.dateTime.zone}
          onCancel={() => setEarlyCompletion(null)}
          onConfirm={() => {
            setEarlyCompletion(null);
            void complete(earlyCompletion, true);
          }}
        />
      ) : null}
      <div className="shell-card-head">
        <h2>我的任务 {tasks.isSuccess && !datePending ? <Badge>{matching.length}</Badge> : null}</h2>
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
          <IconButton icon={Plus} label="添加任务" disabled={!create} onClick={(event) => create?.open(event.currentTarget)} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="hu-field-error">
          {error}
        </p>
      ) : null}
      {tasks.isError || !tasks.data || datePending ? (
        <WidgetReadStatus failed={tasks.isError || (datePending && settings.isError)} retry={() => void (datePending && !tasks.isError ? settings.refetch() : tasks.refetch())} />
      ) : (
        <div>
          {matching.slice(0, 5).map((task) => (
            <div className="tasks-home-widget-row" key={task.id}>
              <IconButton icon={Square} label={`完成任务 ${task.title}`} disabled={!canComplete || task.readOnly || completing !== null} onClick={() => void complete(task)} />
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
          {matching.length === 0 ? <EmptyState icon={CheckCircle2} title={filter === "today" ? "今天没有待办任务" : "任务都完成了"} /> : null}
        </div>
      )}
      <ContentButton variant="footer" onClick={() => onNavigate("tasks")}>
        查看所有任务 <ArrowRight size={14} aria-hidden />
      </ContentButton>
    </div>
  );
}

export function TasksHomeWidgetConfig({ config, onChange, disabled }: ComponentProps<NonNullable<HomeWidgetContribution["configure"]>>) {
  return (
    <label className="row">
      显示任务
      <Select disabled={disabled} value={taskFilter(config)} onChange={(event) => onChange({ filter: event.target.value })}>
        <option value="all">全部待办</option>
        <option value="today">今日</option>
      </Select>
    </label>
  );
}
