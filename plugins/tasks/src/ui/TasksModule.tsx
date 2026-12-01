import { matchesTags, type TaskDto, type TaskStatus } from "@huhu/contracts";
import { Banner, Button, EmptyState, IconButton, PageLayout, SearchBox, Segmented, Select, WorkbenchToaster } from "@huhu/ui";
import { onOpenTaskRequest, queryKey, SystemDeleteDialog, useCapability, useEngine, useQueryClient, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { ArrowUpRight, CalendarDays, CheckCircle2, Columns2, List, ListTodo, Plus, Tag, Workflow } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { categoryCount, inCategory, weekRange, type TaskCategory } from "../shared/categories.js";
import { useTaskToday } from "./useTaskToday.js";
import { matchesQuery } from "../shared/search.js";
import { t } from "./i18n.js";
import { TaskDetail } from "./TaskDetail.js";
import { TaskEditor } from "./TaskEditor.js";
import { TaskBoard, TaskCalendar, TaskTable } from "./TaskViews.js";
import { TASK_STATUS_FEEDBACK, useTaskStatusChanges } from "./useTaskStatusChanges.js";

const CATEGORIES: TaskCategory[] = ["all", "today", "tomorrow", "week", "ended"];
type View = "list" | "board" | "calendar";
type EditorState = { mode: "new"; due?: string } | { mode: "edit"; task: TaskDto } | null;

/**
 * 「今天」只按工作台全局时区计算，从不退回浏览器时区。首次读取未完成或失败时只显示读取状态与重试；
 * 一旦得到过时区，后台刷新失败不再卸载工作台（编辑草稿、提醒草稿与完成撤销窗口都挂在它下面），
 * 沿用最近一次的全局时区，并在页面内显示重试条。
 */
export function TasksModule(props: ModuleProps) {
  const timeZone = useWorkbenchTimeZone();
  const today = useTaskToday(timeZone.lastKnownZone);
  if (today === null) {
    return (
      <div className="hu-module-layout" data-testid="tasks-module">
        <WorkbenchTimeZoneStatus status={timeZone} />
      </div>
    );
  }
  return <TasksWorkbench {...props} today={today} timeZone={timeZone} />;
}

function TasksWorkbench({ onNavigate, today, timeZone }: ModuleProps & { today: string; timeZone: ReturnType<typeof useWorkbenchTimeZone> }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const { data, isLoading, error } = useCapability<TaskDto[]>("tasks.list", { category: "all" });
  const vault = useCapability<{ name: string }>("vault.info", {});
  const [category, setCategory] = useState<TaskCategory>("all");
  const [view, setView] = useState<View>(() => {
    try {
      const v = localStorage.getItem(`huhu.tasks.view.${engine.vaultId}`);
      return v === "board" || v === "calendar" ? v : "list";
    } catch {
      return "list";
    }
  });
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string[]>([]); // 标签筛选：全部匹配；空表示不限
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [typeFilter, setTypeFilter] = useState<TaskDto["type"] | "">("");
  const [projectFilter, setProjectFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [deleting, setDeleting] = useState<TaskDto | null>(null);
  const { changes, changeStatus } = useTaskStatusChanges();
  const [failure, setFailure] = useState<string | null>(null);
  const [taskDestination, setTaskDestination] = useState<{ taskId: string; destination: TaskDestination } | null>(null);
  useEffect(
    () =>
      onOpenTaskRequest((id, destination) => {
        setSelectedId(id);
        setTaskDestination(destination ? { taskId: id, destination } : null);
      }),
    [],
  );
  const tasks = useMemo(
    () =>
      (data ?? []).map((task) => {
        const change = changes.get(task.id);
        return change ? { ...task, status: change.next } : task;
      }),
    [data, changes],
  );
  const pending = new Set([...changes.values()].filter((change) => change.write).map((change) => change.task.id));
  function groupStatus(task: TaskDto) {
    const change = changes.get(task.id);
    return change?.holdGroup && view === "list" ? change.task.status : task.status;
  }
  const visible = tasks.filter((task) => {
    const status = groupStatus(task);
    return (
      inCategory({ due: task.due, status }, category, today) &&
      matchesQuery(task, query) &&
      matchesTags(task.tags, tagFilter) &&
      (statusFilter === "all" || status === statusFilter) &&
      (!typeFilter || task.type === typeFilter) &&
      (!projectFilter || task.project === projectFilter)
    );
  });
  const allTags = useMemo(() => {
    const count = new Map<string, number>();
    for (const x of tasks) for (const tag of x.tags) count.set(tag, (count.get(tag) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tasks]);
  const selected = tasks.find((x) => x.id === selectedId) ?? null;
  const projects = useMemo(() => [...new Set(tasks.map((x) => x.project).filter((p): p is string => !!p))].sort(), [tasks]);
  const key = queryKey(engine.vaultId, "tasks.list", { category: "all" });

  const chooseView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(`huhu.tasks.view.${engine.vaultId}`, v);
    } catch {
      /* 仅界面偏好 */
    }
  };
  const fail = (e: unknown) => setFailure(e instanceof Error ? e.message : String(e));
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  async function run(cap: string, input: unknown): Promise<TaskDto | null> {
    setFailure(null);
    try {
      const r = await engine.call<TaskDto>(cap, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      fail(e);
      return null;
    }
  }

  const range = weekRange(today);
  const open = (task: TaskDto) => {
    setTaskDestination(null);
    setSelectedId(task.id);
  };
  const viewProps = { tasks: visible, pending, selectedId, onStatus: changeStatus, onOpen: open };
  const newTask = () => setEditor({ mode: "new" });
  const editTask = (task: TaskDto) => setEditor({ mode: "edit", task });
  const noSearchMatches = !isLoading && !error && !failure && query.trim() && visible.length === 0;
  const blank = view !== "calendar" && !isLoading && !error && !failure && !tasks.length;
  return (
    <div className={`hu-module-layout hu-tw-workbench${selected ? " detail-open" : ""}`} data-testid="tasks-module">
      <aside className="hu-tw-navigation">
        <div className="hu-tw-nav-title">
          <CheckCircle2 size={16} aria-hidden />
          <strong>{t.title}</strong>
          <IconButton icon={Plus} label={t.create} onClick={() => setEditor({ mode: "new" })} />
        </div>
        <p className="tasks-vault-name">{vault.data?.name ?? ""}</p>
        <nav aria-label={t.filterNav}>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={c === category ? "active" : ""}
              aria-current={c === category}
              onClick={() => {
                setCategory(c);
                setSelectedId(null);
              }}
            >
              <span>{t.categories[c]}</span>
              <small>{categoryCount(tasks, c, today)}</small>
            </button>
          ))}
        </nav>
        {allTags.length > 0 ? (
          <nav className="tasks-tag-filter" aria-label={t.tagFilter} data-testid="tag-filter">
            <div className="tasks-nav-caption">
              <Tag size={13} aria-hidden /> {t.tagFilter}
              {tagFilter.length > 0 ? (
                <button type="button" onClick={() => setTagFilter([])}>
                  {t.clearTags}
                </button>
              ) : null}
            </div>
            {allTags.map(([tag, n]) => (
              <button
                key={tag}
                type="button"
                className={tagFilter.includes(tag) ? "active" : ""}
                aria-pressed={tagFilter.includes(tag)}
                data-testid={`tag-filter-${tag}`}
                onClick={() => setTagFilter((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag]))}
              >
                <span>{tag}</span>
                <small>{n}</small>
              </button>
            ))}
            {tagFilter.length > 1 ? <p className="tasks-hint">{t.tagAllMatch}</p> : null}
          </nav>
        ) : null}
        <div className="hu-tw-nav-bottom">
          {onNavigate ? (
            <Button variant="ghost" icon={Workflow} data-testid="tasks-open-automations" onClick={() => onNavigate("automations")}>
              自动化
              <ArrowUpRight size={13} aria-hidden />
            </Button>
          ) : null}
          <p>
            {t.navHintA}
            <br />
            {t.navHintB}
          </p>
        </div>
      </aside>
      <main className="tasks-task-main">
        {timeZone.error && (
          <div className="tasks-time-zone-status">
            <WorkbenchTimeZoneStatus status={timeZone} />
          </div>
        )}
        <PageLayout
          title={t.categories[category]}
          metadata={
            <div className="tasks-page-count" data-testid="task-count">
              {t.count(visible.length)}
              {category === "week" ? ` · ${t.weekRange(range.from, range.to)}` : ""}
            </div>
          }
          actions={
            <Button variant="primary" icon={Plus} onClick={newTask} data-testid="task-new">
              {t.create}
            </Button>
          }
          toolbarStart={
            <>
              <SearchBox className="tasks-search" label={t.search} placeholder={t.searchPlaceholder} value={query} onChange={setQuery} data-testid="task-search" />
              <Select aria-label={t.statusFilter} data-testid="task-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as TaskStatus | "all")}>
                <option value="all">{t.statusAll}</option>
                <option value="not_started">{t.status.not_started}</option>
                <option value="in_progress">{t.status.in_progress}</option>
                <option value="completed">{t.status.completed}</option>
              </Select>
              <Select aria-label="任务类型" value={typeFilter} onChange={(event) => setTypeFilter(event.currentTarget.value as TaskDto["type"] | "")}>
                <option value="">全部类型</option>
                <option value="human">个人待办</option>
                <option value="agent">Agent 任务</option>
              </Select>
              {projects.length > 0 || projectFilter ? (
                <Select aria-label="项目" value={projectFilter} onChange={(event) => setProjectFilter(event.currentTarget.value)}>
                  <option value="">全部项目</option>
                  {projectFilter && !projects.includes(projectFilter) && <option value={projectFilter}>{projectFilter}</option>}
                  {projects.map((project) => (
                    <option key={project}>{project}</option>
                  ))}
                </Select>
              ) : null}
            </>
          }
          toolbarEnd={
            <Segmented
              label={t.views.label}
              testId="task-views"
              value={view}
              onChange={chooseView}
              options={[
                { value: "list", label: t.views.list, icon: List },
                { value: "board", label: t.views.board, icon: Columns2 },
                { value: "calendar", label: t.views.calendar, icon: CalendarDays },
              ]}
            />
          }
          empty={
            noSearchMatches ? (
              <EmptyState title={t.noMatches} />
            ) : blank ? (
              <EmptyState
                icon={ListTodo}
                title={t.empty}
                hint={t.emptyHint}
                action={
                  <Button variant="primary" icon={Plus} onClick={newTask}>
                    {t.create}
                  </Button>
                }
              />
            ) : undefined
          }
        >
          {failure ? <Banner tone="danger">{failure}</Banner> : null}
          {error ? <Banner tone="danger">{String(error)}</Banner> : null}
          {view === "list" ? <TaskTable {...viewProps} groupStatus={groupStatus} loading={isLoading} today={today} onStatus={(task, status) => changeStatus(task, status, true)} onEdit={editTask} onDelete={setDeleting} /> : null}
          {view === "board" && (isLoading ? <p role="status">{t.loading}</p> : visible.length ? <TaskBoard {...viewProps} /> : <EmptyState icon={ListTodo} title={t.noMatches} />)}
          {view === "calendar" ? <TaskCalendar tasks={visible} today={today} onOpen={open} /> : null}
        </PageLayout>
      </main>
      <WorkbenchToaster scope={TASK_STATUS_FEEDBACK} />
      {deleting ? (
        <SystemDeleteDialog
          capability="tasks.delete"
          entries={[{ path: deleting.path, input: { id: deleting.id, expectedVersion: deleting.version } }]}
          onClose={() => setDeleting(null)}
          onRemoved={() => {
            if (selectedId === deleting.id) setSelectedId(null);
            void refresh();
          }}
          testId="task-row-delete-dialog"
        />
      ) : null}
      {selected ? (
        <TaskDetail
          key={`detail:${selected.id}`}
          task={selected}
          destination={taskDestination?.taskId === selected.id ? taskDestination.destination : undefined}
          pending={pending.has(selected.id)}
          onStatus={changeStatus}
          onChanged={() => void refresh()}
          onOpenNotes={() => onNavigate?.("notes")}
          onOpenAgent={() => onNavigate?.("homecli")}
          onNavigate={onNavigate}
          onEdit={() => editTask(selected)}
          onDuplicate={() => void run("tasks.duplicate", { id: selected.id }).then((r) => r && setSelectedId(r.id))}
          onDelete={() => setSelectedId(null)}
          onClose={() => {
            setSelectedId(null);
            setTaskDestination(null);
          }}
          onMessage={setFailure}
        />
      ) : null}
      {editor ? (
        <TaskEditor
          key={editor.mode === "edit" ? `edit:${editor.task.id}` : "new"}
          task={editor.mode === "edit" ? editor.task : null}
          initial={editor.mode === "new" && editor.due ? { due: editor.due } : {}}
          projects={projects}
          onClose={() => setEditor(null)}
          onSaved={(saved) => {
            setEditor(null);
            setSelectedId(saved.id);
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}
