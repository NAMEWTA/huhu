import { matchesTags, type TaskDto, type TaskFolderTree, type TaskStatus } from "@huhu/contracts";
import { Banner, Button, EmptyState, IconButton, PageLayout, SearchBox, Segmented, Select, WorkbenchToaster } from "@huhu/ui";
import { onOpenTaskRequest, queryKey, SystemDeleteDialog, useCapability, useEngine, useQueryClient, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { ArrowUpRight, CalendarDays, CheckCircle2, Columns2, FolderPlus, List, ListTodo, Plus, Tag, Workflow } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { categoryCount, inCategory, type TaskCategory } from "../shared/categories.js";
import { useTaskReadinessClock, useTaskToday } from "./useTaskToday.js";
import { compareTaskOrder, folderScope } from "../shared/folders.js";
import { compareNextTasks } from "../shared/task-board.js";
import { TaskFolderEditor, type FolderEdit } from "./TaskFolderEditor.js";
import { matchesQuery } from "../shared/search.js";
import { t } from "./i18n.js";
import { TaskDetail } from "./TaskDetail.js";
import { TaskEditor } from "./TaskEditor.js";
import { TaskBoard, TaskCalendar, TaskTable } from "./TaskViews.js";
import { TASK_STATUS_FEEDBACK, useTaskStatusChanges } from "./useTaskStatusChanges.js";
import { EarlyTaskCompletionDialog } from "./EarlyTaskCompletionDialog.js";

const CATEGORIES: TaskCategory[] = ["all", "next", "today", "completed"];
type View = "list" | "board" | "calendar";
const EMPTY_FOLDERS: TaskFolderTree["folders"] = [];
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
  const { data, isLoading, error, refetch } = useCapability<TaskDto[]>("tasks.list", { category: "all" });
  const reread = useCallback(() => void refetch(), [refetch]);
  useTaskReadinessClock(data, today, reread);
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", {});
  const folderQuery = useCapability<TaskFolderTree>("tasks.folders.list");
  const tree = folderQuery.data;
  const folders = tree?.folders ?? EMPTY_FOLDERS;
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
  const [folderFilter, setFolderFilter] = useState<string | null>();
  const [folderEdit, setFolderEdit] = useState<FolderEdit | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastSeenSelection = useRef<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [deleting, setDeleting] = useState<TaskDto | null>(null);
  const { changes, changeStatus, earlyCompletion, cancelEarlyCompletion, confirmEarlyCompletion } = useTaskStatusChanges();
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
  const tasks = useMemo(() => data ?? [], [data]);
  const pending = new Set([...changes.values()].filter((change) => change.write).map((change) => change.task.id));
  const previewStatus = (task: TaskDto) => changes.get(task.id)?.next;
  const scope = useMemo(() => (folderFilter === undefined ? undefined : folderScope(folders, folderFilter, folderFilter !== null)), [folderFilter, folders]);
  const visible = tasks.filter((task) => {
    const status = task.status;
    return (
      inCategory(task, category, today) &&
      matchesQuery(task, query) &&
      matchesTags(task.tags, tagFilter) &&
      (statusFilter === "all" || status === statusFilter) &&
      (!typeFilter || task.type === typeFilter) &&
      (!scope || scope.has(task.folderId))
    );
  });
  const allTags = useMemo(() => {
    const count = new Map<string, number>();
    for (const x of tasks) for (const tag of x.tags) count.set(tag, (count.get(tag) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tasks]);
  const selected = tasks.find((x) => x.id === selectedId) ?? null;
  useEffect(() => {
    if (!data || error) return;
    if (selectedId && !selected && lastSeenSelection.current === selectedId) {
      setSelectedId(null);
      setTaskDestination(null);
      setFailure("这项待办已被删除或已无法读取，详情已关闭。");
    }
    lastSeenSelection.current = selected?.id ?? null;
  }, [data, error, selected, selectedId]);
  const selectedFolder = folders.find(({ id }) => id === folderFilter);
  const rank = new Map<string | null, number>([[null, 0], ...folders.map(({ id }, index): [string, number] => [id, index + 1])]);
  if (category === "next") {
    visible.sort((a, b) => compareNextTasks(a, b, rank));
  } else if (category === "completed") {
    visible.sort((a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!) || a.id.localeCompare(b.id));
  } else if (scope) {
    visible.sort((a, b) => (rank.get(a.folderId) ?? 0) - (rank.get(b.folderId) ?? 0) || compareTaskOrder(a, b));
  }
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
          <IconButton icon={FolderPlus} label="新建分类" disabled={!tree || vault.data?.readOnly} onClick={() => setFolderEdit({ mode: "create", parentId: folderFilter ?? null })} />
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
                <option value="open">{t.status.open}</option>
                <option value="completed">{t.status.completed}</option>
              </Select>
              <Select aria-label="任务类型" value={typeFilter} onChange={(event) => setTypeFilter(event.currentTarget.value as TaskDto["type"] | "")}>
                <option value="">全部类型</option>
                <option value="human">个人待办</option>
                <option value="agent">Agent 任务</option>
              </Select>
              <Select
                aria-label="分类"
                value={folderFilter === undefined ? "" : JSON.stringify(folderFilter)}
                onChange={(event) => setFolderFilter(event.currentTarget.value ? (JSON.parse(event.currentTarget.value) as string | null) : undefined)}
                data-testid="task-folder-filter"
              >
                <option value="">全部分类</option>
                <option value="null">根目录</option>
                {folders.map(({ id, path, openCount }) => (
                  <option key={id} value={JSON.stringify(id)}>
                    {path.join(" / ")} · {openCount}
                  </option>
                ))}
              </Select>
              {selectedFolder && !vault.data?.readOnly ? (
                <>
                  <Button onClick={() => setFolderEdit({ mode: "edit", folder: selectedFolder })}>编辑分类</Button>
                  <Button onClick={() => setFolderEdit({ mode: "move", folder: selectedFolder })}>移动分类</Button>
                </>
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
          {folderQuery.error ? <Banner tone="danger">{folderQuery.error.message}</Banner> : null}
          {view === "list" ? (
            <TaskTable {...viewProps} previewStatus={previewStatus} loading={isLoading} today={today} onStatus={(task, status) => changeStatus(task, status, true)} onEdit={editTask} onDelete={setDeleting} onOpenFolder={setFolderFilter} />
          ) : null}
          {view === "board" && (isLoading ? <p role="status">{t.loading}</p> : visible.length ? <TaskBoard {...viewProps} /> : <EmptyState icon={ListTodo} title={t.noMatches} />)}
          {view === "calendar" ? <TaskCalendar tasks={visible} today={today} onOpen={open} /> : null}
        </PageLayout>
      </main>
      <WorkbenchToaster scope={TASK_STATUS_FEEDBACK} />
      {earlyCompletion ? <EarlyTaskCompletionDialog task={earlyCompletion} onCancel={cancelEarlyCompletion} onConfirm={confirmEarlyCompletion} /> : null}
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
          tasks={tasks}
          writable={vault.data?.readOnly === false && !selected.readOnly}
          destination={taskDestination?.taskId === selected.id ? taskDestination.destination : undefined}
          pending={pending.has(selected.id)}
          previewStatus={previewStatus(selected)}
          onStatus={(task, status) => changeStatus(task, status, true)}
          onChanged={() => void refresh()}
          onOpenFolder={setFolderFilter}
          onOpenRelated={(id) => {
            setTaskDestination(null);
            setSelectedId(id);
          }}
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
      {tree && folderEdit ? (
        <TaskFolderEditor
          edit={folderEdit}
          tree={tree}
          onClose={() => setFolderEdit(null)}
          onSaved={(id) => {
            if (folderEdit.mode === "create") setFolderFilter(id);
            setFolderEdit(null);
            void folderQuery.refetch();
            void refresh();
          }}
        />
      ) : null}
      {editor ? (
        <TaskEditor
          key={editor.mode === "edit" ? `edit:${editor.task.id}` : "new"}
          task={editor.mode === "edit" ? editor.task : null}
          initial={editor.mode === "new" ? { ...(editor.due && { due: editor.due }), folderId: folderFilter ?? null } : {}}
          folders={folders}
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
