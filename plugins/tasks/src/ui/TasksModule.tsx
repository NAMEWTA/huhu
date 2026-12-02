import { type TaskDispatchSummary, type TaskDto, type TaskFolderTree } from "@huhu/contracts";
import { Banner, CrossfadeSwitch, MasterDetailPane, WorkbenchToaster, useWorkbenchFeedback } from "@huhu/ui";
import { onOpenTaskRequest, queryKey, SystemDeleteDialog, useCapability, useEngine, useQueryClient, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps, type TaskDestination } from "@huhu/workbench";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { computeTaskBoard } from "../shared/task-board.js";
import { useTaskReadinessClock, useTaskToday } from "./useTaskToday.js";
import { COLUMN_WIDTHS, MID_SIDEBAR, resolveColumns, tierOf, useColumnWidths, useElementWidth } from "./columns.js";
import { ColumnSeparator } from "./ColumnSeparator.js";
import { useStoredCollapsed, useStoredFilter, useStoredSidebarHidden } from "./device-prefs.js";
import { EarlyTaskCompletionDialog } from "./EarlyTaskCompletionDialog.js";
import { longDate } from "./format.js";
import { t } from "./i18n.js";
import { TaskDetail } from "./TaskDetail.js";
import { TaskEditor } from "./TaskEditor.js";
import { TaskFilterDialog } from "./TaskFilterDialog.js";
import { TaskFolderEditor, type FolderEdit } from "./TaskFolderEditor.js";
import { TaskFolderMenu } from "./TaskFolderMenu.js";
import { FolderViewSwitch, GraphBody, MAX_LANES, type FolderView } from "./TaskFolderViews.js";
import { CalendarBody, CompletedBody, FolderBody, FolderHeaderActions, GraphPage, NavToggle, NextBody, NextHeaderActions, PageShell, SearchBody, type FoldState, type ListStatus } from "./TaskPages.js";
import { TaskQuickAdd } from "./TaskQuickAdd.js";
import type { RowContext } from "./TaskRows.js";
import { AutomationsLink, TasksNav, type PageKey } from "./TasksNav.js";
import { isFiltered, NO_FILTER, nextCount, nextSections, searchTasks } from "./task-lists.js";
import { TASK_STATUS_FEEDBACK, useTaskStatusChanges } from "./useTaskStatusChanges.js";

type Folder = TaskFolderTree["folders"][number];
const EMPTY_FOLDERS: Folder[] = [];
const EMPTY_TASKS: TaskDto[] = [];
const FRESH_MS = 1500;
const SCOPE_ALL = { category: "all" } as const;

type EditorState = { mode: "new"; initial: { title: string; folderId: string | null } } | { mode: "edit"; task: TaskDto } | null;

/**
 * 「今天」只按工作台全局时区计算，从不退回浏览器时区。首次读取未完成或失败时只显示读取状态与重试；
 * 一旦得到过时区，后台刷新失败不再卸载工作台（编辑草稿、提醒草稿与完成撤销窗口都挂在它下面），
 * 沿用最近一次的全局时区，并在页面内显示重试条。
 */
export function TasksModule(props: ModuleProps) {
  const timeZone = useWorkbenchTimeZone();
  const zone = timeZone.lastKnownZone;
  const today = useTaskToday(zone);
  if (today === null || zone === null) {
    return (
      <div className="hu-module-layout" data-testid="tasks-module">
        <WorkbenchTimeZoneStatus status={timeZone} />
      </div>
    );
  }
  return <TasksWorkbench {...props} today={today} zone={zone} timeZone={timeZone} />;
}

const summaryKey = (task: Pick<TaskDto, "id" | "inputRevision" | "inputHash">) => `${task.id}:${task.inputRevision}:${task.inputHash}`;

function TasksWorkbench({ onNavigate, today, zone, timeZone }: ModuleProps & { today: string; zone: string; timeZone: ReturnType<typeof useWorkbenchTimeZone> }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback(TASK_STATUS_FEEDBACK);
  const list = useCapability<TaskDto[]>("tasks.list", SCOPE_ALL);
  const { data, isLoading, error, refetch } = list;
  const reread = useCallback(() => void refetch(), [refetch]);
  useTaskReadinessClock(data, today, reread);
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", {});
  const folderQuery = useCapability<TaskFolderTree>("tasks.folders.list");
  const tree = folderQuery.data;
  const folders = tree?.folders ?? EMPTY_FOLDERS;
  const tasks = data ?? EMPTY_TASKS;
  const writable = vault.data?.readOnly === false;

  // 视图状态
  const [page, setPage] = useState<PageKey>("next");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderView, setFolderView] = useState<FolderView>("list");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taskDestination, setTaskDestination] = useState<{ taskId: string; destination: TaskDestination } | null>(null);
  const [filter, setFilter] = useStoredFilter(engine.vaultId);
  const [collapsedFolders, setCollapsedFolders] = useStoredCollapsed(engine.vaultId);
  const [sidebarHidden, setSidebarHidden] = useStoredSidebarHidden();
  const [navOpen, setNavOpen] = useState(false);
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set());
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const [targetOverride, setTargetOverride] = useState<{ scope: string; folderId: string | null } | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [editor, setEditor] = useState<EditorState>(null);
  const [folderEdit, setFolderEdit] = useState<FolderEdit | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ folder: Folder | null } | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [deleting, setDeleting] = useState<TaskDto | null>(null);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(() => new Set());
  const [failure, setFailure] = useState<string | null>(null);
  const { changes, changeStatus, earlyCompletion, cancelEarlyCompletion, confirmEarlyCompletion } = useTaskStatusChanges();
  const lastSeenSelection = useRef<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const navId = useId();
  const detailId = useId();
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () =>
      onOpenTaskRequest((id, destination) => {
        setSelectedId(id);
        setTaskDestination(destination ? { taskId: id, destination } : null);
      }),
    [],
  );
  useEffect(() => () => void (freshTimer.current && clearTimeout(freshTimer.current)), []);

  // 布局：以 Tasks 自己的容器宽度为准
  const width = useElementWidth(workspace, 1280);
  const tier = tierOf(width);
  const { chosen, choose } = useColumnWidths();
  const selected = tasks.find((task) => task.id === selectedId) ?? null;
  const columns = resolveColumns({ width, sidebarHidden, hasDetail: selected !== null, chosen });
  const narrow = tier === "narrow";
  const showSidebar = narrow ? navOpen : !sidebarHidden;
  const sidebarWidth = tier === "wide" ? columns.sidebar : MID_SIDEBAR;

  const searching = query.trim().length > 0;
  const pending = new Set([...changes.values()].filter((change) => change.write).map((change) => change.task.id));
  const previewOf = (task: TaskDto) => changes.get(task.id)?.next;

  // 派发摘要：批量读一次，不让每行单独取历史
  const agentInputs = useMemo(() => tasks.filter((task) => task.type === "agent").map(({ id, inputRevision, inputHash }) => ({ taskId: id, inputRevision, inputHash })), [tasks]);
  const summaryQuery = useCapability<TaskDispatchSummary[]>("tasks.dispatch.summaries", { inputs: agentInputs }, { enabled: agentInputs.length > 0 });
  const summaries = useMemo(() => new Map((summaryQuery.data ?? []).map((summary) => [`${summary.taskId}:${summary.inputRevision}:${summary.inputHash}`, summary])), [summaryQuery.data]);
  // 先后关系的本地推导（轨道、关系图与环路预检共用）：就绪状态以服务端为准，这里只用到边与次序。
  const board = useMemo(() => computeTaskBoard(tasks, new Date(), zone), [tasks, zone, today]);
  const openIds = useMemo(() => new Set(tasks.filter((task) => task.status === "open").map(({ id }) => id)), [tasks]);

  const sections = useMemo(() => nextSections(tasks, today, filter, folders), [tasks, today, filter, folders]);
  const filtered = isFiltered(filter);
  const allTags = useMemo(() => [...new Set(tasks.flatMap((task) => task.tags))].sort((a, b) => a.localeCompare(b)), [tasks]);

  const key = queryKey(engine.vaultId, "tasks.list", SCOPE_ALL);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: key }), [qc, key]);
  const refreshFolders = () => void folderQuery.refetch();

  // 选中项被其他入口删除：关闭详情并说明原因
  useEffect(() => {
    if (!data || error) return;
    if (selectedId && !selected && lastSeenSelection.current === selectedId) {
      setSelectedId(null);
      setTaskDestination(null);
      setFailure("这项待办已被删除或已无法读取，详情已关闭。");
    }
    lastSeenSelection.current = selected?.id ?? null;
  }, [data, error, selected, selectedId]);

  const status: ListStatus = { loading: isLoading, error: error ? String(error) : null, retry: reread };
  const folds: FoldState = {
    isCollapsed: (id, defaultClosed = false) => (defaultClosed ? !toggled.has(id) : toggled.has(id)),
    toggle: (id) =>
      setToggled((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
  };

  const pageTitle = searching ? t.searchTitle : page === "folder" ? (folderId === null ? t.folderRoot : (folders.find(({ id }) => id === folderId)?.name ?? t.folderMissing)) : t.categories[page];
  const focusTitle = () => requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));

  function go(next: Exclude<PageKey, "folder">) {
    setPage(next);
    setQuery("");
    setSelectedId(null);
    setTaskDestination(null);
    setTargetOverride(null);
    setNavOpen(false);
    if (narrow) focusTitle();
  }
  function openFolder(id: string | null) {
    setPage("folder");
    setFolderId(id);
    setQuery("");
    setSelectedId(null);
    setTaskDestination(null);
    setTargetOverride(null);
    setNavOpen(false);
    if (narrow) focusTitle();
  }
  const open = (task: TaskDto) => {
    setTaskDestination(null);
    setSelectedId((current) => (current === task.id ? null : task.id));
  };
  const openById = (id: string) => {
    setTaskDestination(null);
    setSelectedId(id);
  };
  function closeDetail() {
    const origin = selectedId;
    setSelectedId(null);
    setTaskDestination(null);
    // 窄屏由 MasterDetailPane 把焦点还给原行；三栏下详情只是消失，这里把焦点交回原行。
    if (tier === "wide" && origin) {
      requestAnimationFrame(() => {
        const row = [...(workspace.current?.querySelectorAll<HTMLElement>("[data-task-id]") ?? [])].find((element) => element.dataset["taskId"] === origin);
        (row?.querySelector<HTMLElement>('[data-testid="task-open"]') ?? titleRef.current)?.focus({ preventScroll: true });
      });
    }
  }
  const resolveReturnFocus = () => {
    const rows = [...(workspace.current?.querySelectorAll<HTMLElement>('[data-testid="task-open"]') ?? [])];
    return rows[0] ?? titleRef.current;
  };

  const draftScope = page === "folder" ? `folder:${folderId ?? "root"}` : page;
  const defaultTarget = page === "folder" ? folderId : page === "next" ? (folders.find(({ id }) => filter.folders.includes(id))?.id ?? null) : null;
  const target = targetOverride?.scope === draftScope ? targetOverride.folderId : defaultTarget;
  const draft = drafts[draftScope] ?? "";
  const targetName = (id: string | null) => (id === null ? t.folderRoot : (folders.find((folder) => folder.id === id)?.path.join(" / ") ?? t.folderMissing));

  function created(task: TaskDto) {
    void refresh();
    refreshFolders();
    setFresh(new Set([task.id]));
    if (freshTimer.current) clearTimeout(freshTimer.current);
    freshTimer.current = setTimeout(() => setFresh(new Set()), FRESH_MS);
    feedback(t.quick.added(task.title, targetName(task.folderId)), "success", { duration: 2400 });
  }

  const ctx: RowContext = {
    today,
    zone,
    now: Date.now(),
    readOnly: !writable,
    preview: previewOf,
    pending: (task) => pending.has(task.id),
    summary: (task) => summaries.get(summaryKey(task)),
    hasFollowing: (task) => task.dependentIds.some((id) => openIds.has(id)),
    selectedId,
    removing,
    onStatus: (task, next) => changeStatus(task, next, true),
    onOpen: open,
    onOpenFolder: openFolder,
    onDelete: (task) => setDeleting(task),
    onRemoved: (task) => {
      setRemoving((current) => {
        if (!current.has(task.id)) return current;
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
      void refresh();
      refreshFolders();
    },
    onOpenTask: openById,
  };

  const entry = (
    <TaskQuickAdd
      draft={draft}
      onDraft={(value) => setDrafts((current) => ({ ...current, [draftScope]: value }))}
      folderId={target}
      folders={folders}
      readOnly={!writable}
      scope={draftScope}
      onTarget={(id) => setTargetOverride({ scope: draftScope, folderId: id })}
      onDetailed={() => setEditor({ mode: "new", initial: { title: draft.trim(), folderId: target } })}
      onCreated={created}
    />
  );
  const filterLabel =
    filter.folders
      .map((id) => folders.find((folder) => folder.id === id)?.name)
      .filter(Boolean)
      .slice(0, 2)
      .join("、") + (filter.folders.length > 2 ? "等" : "");
  const navButton = (
    <NavToggle
      label={narrow ? t.nav.open : sidebarHidden ? t.nav.expand : t.nav.collapse}
      expanded={narrow ? navOpen : !sidebarHidden}
      controls={navId}
      onClick={() => {
        if (narrow) {
          setNavOpen(true);
          requestAnimationFrame(() => workspace.current?.querySelector<HTMLInputElement>('[data-testid="task-search"]')?.focus());
        } else {
          setSidebarHidden(!sidebarHidden);
        }
      }}
    />
  );
  const folder = page === "folder" && folderId !== null ? folders.find(({ id }) => id === folderId) : undefined;
  const readOnlyBanner = !writable && vault.data ? <Banner tone="warning">{t.readOnlyVault}</Banner> : null;

  let pageNode;
  if (searching) {
    pageNode = (
      <PageShell page="search" crumb={t.title} title={pageTitle} titleRef={titleRef} navButton={navButton} busy={isLoading}>
        <SearchBody results={searchTasks(tasks, query)} query={query} ctx={ctx} folds={folds} status={status} onClear={() => setQuery("")} />
      </PageShell>
    );
  } else if (page === "next") {
    pageNode = (
      <PageShell
        page="next"
        crumb={longDate(today)}
        title={pageTitle}
        titleRef={titleRef}
        navButton={navButton}
        actions={<NextHeaderActions active={filtered} label={filterLabel} onOpen={() => setFiltering(true)} />}
        entry={entry}
        busy={isLoading}
      >
        <NextBody sections={sections} ctx={ctx} fresh={fresh} folds={folds} filtered={filtered} status={status} onClearFilter={() => setFilter(NO_FILTER)} />
      </PageShell>
    );
  } else if (page === "completed") {
    pageNode = (
      <PageShell page="completed" crumb={longDate(today)} title={pageTitle} titleRef={titleRef} navButton={navButton} busy={isLoading}>
        <CompletedBody tasks={tasks} zone={zone} today={today} ctx={ctx} folds={folds} status={status} />
      </PageShell>
    );
  } else if (page === "calendar") {
    pageNode = (
      <PageShell page="calendar" crumb={longDate(today)} title={pageTitle} titleRef={titleRef} navButton={navButton} busy={isLoading}>
        <CalendarBody tasks={tasks} today={today} status={status} onOpen={open} />
      </PageShell>
    );
  } else {
    pageNode = (
      <PageShell
        page="folder"
        crumb={folder ? folder.path.slice(0, -1).join(" / ") || t.folderRoot : t.title}
        title={pageTitle}
        titleRef={titleRef}
        navButton={navButton}
        actions={<FolderHeaderActions slots={{ headerActions: <FolderViewSwitch value={folderView} onChange={setFolderView} /> }} disabled={!writable || !tree} onMenu={() => setFolderMenu({ folder: folder ?? null })} />}
        entry={entry}
        busy={isLoading}
        fill={folderView === "graph"}
      >
        {folderView === "graph" ? (
          <GraphPage status={status}>
            <GraphBody folderId={folderId} board={board} selectedId={selectedId} across={!narrow} writable={writable} today={today} onOpen={open} onChanged={() => void refresh()} />
          </GraphPage>
        ) : (
          <FolderBody
            folder={folder ?? null}
            children={folders.filter((entry) => entry.parentId === folderId)}
            tasks={tasks}
            board={board}
            lanes={MAX_LANES[narrow ? "narrow" : "wide"]}
            ctx={ctx}
            folds={folds}
            status={status}
            onOpenFolder={openFolder}
            onGraph={() => setFolderView("graph")}
          />
        )}
      </PageShell>
    );
  }
  const viewKey = searching ? "search" : page === "folder" ? `folder:${folderId ?? "root"}:${folderView}` : page;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.target instanceof Element && event.target.closest("dialog, [role='dialog']")) return;
    if (narrow && navOpen) setNavOpen(false);
    else if (selectedId) closeDetail();
    else if (query) setQuery("");
    else return;
    event.preventDefault();
  };

  async function duplicate(task: TaskDto) {
    setFailure(null);
    try {
      const copy = await engine.call<TaskDto>("tasks.duplicate", { id: task.id }, { write: true });
      await refresh();
      setSelectedId(copy.id);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const style = { "--tasks-sidebar-width": `${sidebarWidth}px`, "--tasks-detail-width": `${columns.detail}px` } as CSSProperties;
  return (
    <div className="hu-module-layout tasks-module" data-testid="tasks-module" onKeyDown={onKeyDown}>
      <div ref={workspace} className="tasks-workspace" data-tier={tier} data-sidebar={showSidebar ? "open" : "closed"} data-detail={selected ? "open" : "closed"} style={style} data-testid="task-workspace">
        <aside className="tasks-sidebar" hidden={!showSidebar} inert={!showSidebar}>
          <TasksNav
            id={navId}
            page={page}
            folderId={folderId}
            searching={searching}
            query={query}
            nextCount={nextCount(sections)}
            tree={tree}
            collapsed={collapsedFolders}
            writable={writable}
            closable={narrow}
            footer={onNavigate ? <AutomationsLink onClick={() => onNavigate("automations")} /> : null}
            onQuery={setQuery}
            onPage={go}
            onFolder={openFolder}
            onCollapsed={setCollapsedFolders}
            onNewFolder={(parentId) => setFolderEdit({ mode: "create", parentId })}
            onFolderMenu={(entryFolder) => setFolderMenu({ folder: entryFolder })}
            onClose={() => setNavOpen(false)}
          />
        </aside>
        <main className="tasks-main" hidden={narrow && navOpen}>
          {timeZone.error ? (
            <div className="tasks-time-zone-status">
              <WorkbenchTimeZoneStatus status={timeZone} />
            </div>
          ) : null}
          {failure ? <Banner tone="danger">{failure}</Banner> : null}
          {readOnlyBanner}
          {folderQuery.error ? <Banner tone="danger">{folderQuery.error.message}</Banner> : null}
          <MasterDetailPane
            className={`tasks-pane${selected ? "" : " is-detail-empty"}`}
            masterClassName="tasks-master"
            detailClassName="tasks-detail-pane"
            breakpoint={tier === "wide" ? 1 : Number.POSITIVE_INFINITY}
            masterWidth={selected ? `calc(100% - ${columns.detail}px)` : "100%"}
            open={selected !== null}
            backLabel={pageTitle}
            onBack={closeDetail}
            resolveReturnFocus={resolveReturnFocus}
            testId="task-pane"
            master={<CrossfadeSwitch className="tasks-views" paneClassName="tasks-view" activeKey={viewKey} panes={[{ key: viewKey, node: pageNode }]} />}
            detail={
              selected ? (
                <TaskDetail
                  key={`detail:${selected.id}`}
                  id={detailId}
                  task={selected}
                  tasks={tasks}
                  writable={writable && !selected.readOnly}
                  destination={taskDestination?.taskId === selected.id ? taskDestination.destination : undefined}
                  pending={pending.has(selected.id)}
                  previewStatus={previewOf(selected)}
                  onStatus={(task, next) => changeStatus(task, next, true)}
                  onChanged={() => void refresh()}
                  onOpenFolder={openFolder}
                  onOpenRelated={openById}
                  onOpenNotes={() => onNavigate?.("notes")}
                  onOpenAgent={() => onNavigate?.("homecli")}
                  onNavigate={onNavigate}
                  onEdit={() => setEditor({ mode: "edit", task: selected })}
                  onDuplicate={() => void duplicate(selected)}
                  onDelete={() => {
                    setSelectedId(null);
                    void refresh();
                    refreshFolders();
                  }}
                  onClose={closeDetail}
                  onMessage={setFailure}
                />
              ) : null
            }
          />
        </main>
        {tier === "wide" && showSidebar ? (
          <ColumnSeparator
            column="sidebar"
            label={t.nav.sidebarEdge}
            controls={navId}
            value={columns.sidebar}
            max={columns.sidebarMax}
            style={{ insetInlineStart: `calc(var(--tasks-sidebar-width) - 4px)` }}
            onChange={(value) => choose("sidebar", value)}
            onReset={() => choose("sidebar", COLUMN_WIDTHS.sidebar.standard)}
          />
        ) : null}
        {tier === "wide" && selected ? (
          <ColumnSeparator
            column="detail"
            label={t.nav.detailEdge}
            controls={detailId}
            value={columns.detail}
            max={columns.detailMax}
            style={{ insetInlineEnd: `calc(var(--tasks-detail-width) - 4px)` }}
            onChange={(value) => choose("detail", value)}
            onReset={() => choose("detail", COLUMN_WIDTHS.detail.standard)}
          />
        ) : null}
      </div>
      <WorkbenchToaster scope={TASK_STATUS_FEEDBACK} />
      {earlyCompletion ? <EarlyTaskCompletionDialog task={earlyCompletion} onCancel={cancelEarlyCompletion} onConfirm={confirmEarlyCompletion} /> : null}
      {filtering ? (
        <TaskFilterDialog
          filter={filter}
          folders={folders}
          tags={allTags}
          onClose={() => setFiltering(false)}
          onApply={(next) => {
            setFilter(next);
            setTargetOverride(null);
            setFiltering(false);
          }}
        />
      ) : null}
      {deleting ? (
        <SystemDeleteDialog
          capability="tasks.delete"
          entries={[{ path: deleting.path, input: { id: deleting.id, expectedVersion: deleting.version } }]}
          onClose={() => setDeleting(null)}
          onRemoved={() => {
            const removed = deleting;
            if (selectedId === removed.id) setSelectedId(null);
            setRemoving((current) => new Set(current).add(removed.id));
            // 行没有挂载（例如已被外部刷新移走）时没有收起动画，直接重读。
            setTimeout(() => ctx.onRemoved(removed), 600);
          }}
          testId="task-row-delete-dialog"
        />
      ) : null}
      {folderMenu && tree ? (
        <TaskFolderMenu
          folder={folderMenu.folder}
          onClose={() => setFolderMenu(null)}
          onNew={(parentId) => {
            setFolderMenu(null);
            setFolderEdit({ mode: "create", parentId });
          }}
          onEdit={(entryFolder) => {
            setFolderMenu(null);
            setFolderEdit({ mode: "edit", folder: entryFolder });
          }}
          onMove={(entryFolder) => {
            setFolderMenu(null);
            setFolderEdit({ mode: "move", folder: entryFolder });
          }}
        />
      ) : null}
      {tree && folderEdit ? (
        <TaskFolderEditor
          edit={folderEdit}
          tree={tree}
          onClose={() => setFolderEdit(null)}
          onSaved={(id) => {
            const wasCreate = folderEdit.mode === "create";
            setFolderEdit(null);
            if (wasCreate) openFolder(id);
            refreshFolders();
            void refresh();
          }}
        />
      ) : null}
      {editor ? (
        <TaskEditor
          key={editor.mode === "edit" ? `edit:${editor.task.id}` : "new"}
          task={editor.mode === "edit" ? editor.task : null}
          initial={editor.mode === "new" ? editor.initial : {}}
          folders={folders}
          onClose={() => setEditor(null)}
          onSaved={(saved) => {
            if (editor.mode === "new") setDrafts((current) => ({ ...current, [draftScope]: "" }));
            setEditor(null);
            setSelectedId(saved.id);
            void refresh();
            refreshFolders();
          }}
        />
      ) : null}
    </div>
  );
}
