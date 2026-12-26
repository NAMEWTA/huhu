import type { TaskDto } from "@huhu/contracts";
import {
  Banner,
  Button,
  EmptyState,
  IconButton,
  VirtualRowGroups,
  useStableRowGroups,
  type VirtualRowGroup,
} from "@huhu/ui";
import { Ellipsis, ListTodo, PanelLeft } from "lucide-react";
import { useCallback, useMemo, type ReactNode } from "react";
import type { DependencyIndex } from "../shared/dependency-index.js";
import { RailList, RailNote, useRail } from "./TaskFolderViews.js";
import { TaskCalendar } from "./TaskCalendar.js";
import { TaskGroup, TaskRow, type RowContext } from "./TaskRows.js";
import { relativeDay } from "./format.js";
import { type CompletedDay } from "./task-lists.js";
import { t } from "./i18n.js";

/** 分组折叠状态：默认展开的组记录“被折叠”，默认折叠的组记录“被展开”。 */
export interface FoldState {
  isCollapsed(key: string, defaultClosed?: boolean): boolean;
  toggle(key: string): void;
}

export interface ListStatus {
  loading: boolean;
  error: string | null;
  retry(): void;
}

/** 页面骨架：页头（日期/路径、标题、动作）、固定的添加栏、独立滚动的列表区。 */
export function PageShell({
  page,
  crumb,
  title,
  navButton,
  actions,
  entry,
  busy,
  body,
  children,
}: {
  page: string;
  crumb: ReactNode;
  title: string;
  navButton: ReactNode;
  actions?: ReactNode;
  entry?: ReactNode;
  busy: boolean;
  body?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="tasks-page" data-page={page} data-testid="task-page">
      <header className="tasks-heading">
        <div className="tasks-headingline" data-control-toolbar="">
          {navButton}
          <h1 tabIndex={-1} data-testid="task-page-title">
            {title}
          </h1>
          <span className="tasks-crumb">{crumb}</span>
          <div className="tasks-head-actions">{actions}</div>
        </div>
      </header>
      {entry}
      {body ?? (
        <div className="tasks-scroll" tabIndex={-1} aria-busy={busy} data-testid="task-list">
          {children}
        </div>
      )}
    </div>
  );
}

export function NavToggle({
  label,
  expanded,
  controls,
  onClick,
}: {
  label: string;
  expanded: boolean;
  controls: string;
  onClick(): void;
}) {
  return (
    <IconButton
      icon={PanelLeft}
      label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      data-control-hit-box=""
      data-testid="task-nav-toggle"
      onClick={onClick}
    />
  );
}

function Skeleton() {
  return (
    <div className="tasks-skeleton" role="status" aria-label={t.loading}>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="tasks-row-skeleton" aria-hidden="true">
          <span className="hu-skeleton" />
          <span className="hu-skeleton" />
        </div>
      ))}
    </div>
  );
}

export function EmptyNote({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div data-testid="task-empty">
      <EmptyState icon={ListTodo} title={text} action={action} />
    </div>
  );
}

/** 读取中显示占位，读取失败显示原因和重试，其余交给 children。 */
export function Content({ status, children }: { status: ListStatus; children: ReactNode }) {
  if (status.loading) return <Skeleton />;
  if (status.error)
    return (
      <div data-testid="task-load-error">
        <Banner tone="danger">{status.error}</Banner>
        <EmptyNote
          text={t.loadFailed}
          action={
            <Button controlSize="compact" onClick={status.retry}>
              {t.retry}
            </Button>
          }
        />
      </div>
    );
  return <>{children}</>;
}

/** These result pages share the existing task scrollport and stable keyboard/focus
 * retention. A non-Next result does not opt into its successor-chain UI. */
function TaskResultRows({
  tasks,
  ctx,
  layoutAnchor,
}: {
  tasks: readonly TaskDto[];
  ctx: RowContext;
  layoutAnchor?: number | undefined;
}) {
  const batches = useStableRowGroups(tasks, 2, 2);
  const selectedIndex = useMemo(
    () => (ctx.selectedId === null ? -1 : tasks.findIndex((task) => task.id === ctx.selectedId)),
    [tasks, ctx.selectedId],
  );
  return (
    <VirtualRowGroups
      batches={batches}
      selectedIndex={selectedIndex}
      windowed={tasks.length > 80}
      layoutAnchor={layoutAnchor}
      scrollSelector=".tasks-scroll"
      rowSelector=".tasks-row"
      headingSelector="h2"
      rowGap={1}
      estimatedRowHeight={58}
      groupClassName="tasks-next-row-batch"
      renderBatch={({ key, start, end }) =>
        tasks
          .slice(start, end)
          .map((task, offset) => (
            <TaskRow
              key={task.id}
              task={task}
              ctx={ctx}
              batchKey={key}
              position={start + offset + 1}
              setSize={tasks.length}
            />
          ))
      }
    />
  );
}

/** The per-day task window is insufficient when hundreds of dates have only
 * one or two rows. Keep a second window over stable date identities; folds,
 * logical selection and the chosen task remain owned by TasksModule. */
function CompletedDays({
  days,
  today,
  ctx,
  folds,
}: {
  days: readonly CompletedDay[];
  today: string;
  ctx: RowContext;
  folds: FoldState;
}) {
  const batches = useMemo(() => days.map(({ day }, index) => ({ key: day, start: index, end: index + 1 })), [days]);
  const selectedIndex = useMemo(
    () => days.findIndex(({ tasks }) => tasks.some(({ id }) => id === ctx.selectedId)),
    [days, ctx.selectedId],
  );
  const pinnedKeys = useMemo(
    () => new Set(days.filter(({ tasks }) => tasks.some(({ id }) => ctx.removing.has(id))).map(({ day }) => day)),
    [days, ctx.removing],
  );
  const folded = days
    .filter(({ day }) => folds.isCollapsed(`done-${day}`))
    .map(({ day }) => day)
    .join("\n");
  const collapsed = useMemo(() => new Set(folded.split("\n")), [folded]);
  const estimateBatchHeight = useCallback(
    ({ key, start }: VirtualRowGroup<string>, sampledRowHeight: number) => {
      const closed = collapsed.has(key);
      return 48 + (closed ? 0 : days[start]!.tasks.length * sampledRowHeight);
    },
    [days, collapsed],
  );
  const windowed = days.length > 80;
  return (
    <VirtualRowGroups
      batches={batches}
      selectedIndex={selectedIndex}
      windowed={windowed}
      scrollSelector=".tasks-scroll"
      rowSelector=".tasks-row"
      rowGap={1}
      estimatedRowHeight={58}
      groupClassName="tasks-completed-day-batch"
      {...(windowed ? { groupStyle: { display: "flow-root" as const } } : {})}
      containerRole="presentation"
      nestedFocus
      pinnedKeys={pinnedKeys}
      estimateBatchHeight={estimateBatchHeight}
      renderBatch={({ start }, offset) => {
        const { day, tasks: rows } = days[start]!;
        return (
          <TaskGroup
            id={`done-${day}`}
            label={`${relativeDay(day, today)} · ${day}`}
            count={rows.length}
            collapsed={folds.isCollapsed(`done-${day}`)}
            onToggle={() => folds.toggle(`done-${day}`)}
          >
            <TaskResultRows tasks={rows} ctx={ctx} layoutAnchor={offset} />
          </TaskGroup>
        );
      }}
    />
  );
}

export function CompletedBody({
  days,
  today,
  ctx,
  folds,
  status,
  toolbar,
}: {
  days: readonly CompletedDay[];
  today: string;
  ctx: RowContext;
  folds: FoldState;
  status: ListStatus;
  toolbar: ReactNode;
}) {
  return (
    <Content status={status}>
      {toolbar}
      {days.length === 0 ? (
        <EmptyNote text={t.completedEmpty} />
      ) : (
        <CompletedDays days={days} today={today} ctx={ctx} folds={folds} />
      )}
    </Content>
  );
}

export function SearchBody({
  results,
  query,
  ctx,
  folds,
  status,
  onClear,
}: {
  results: readonly TaskDto[];
  query: string;
  ctx: RowContext;
  folds: FoldState;
  status: ListStatus;
  onClear(): void;
}) {
  return (
    <Content status={status}>
      {results.length === 0 ? (
        <EmptyNote
          text={t.searchEmpty(query.trim())}
          action={
            <Button variant="ghost" controlSize="compact" onClick={onClear}>
              {t.clearSearch}
            </Button>
          }
        />
      ) : (
        <TaskGroup
          id="hits"
          label={t.searchResults}
          count={results.length}
          collapsed={folds.isCollapsed("hits")}
          onToggle={() => folds.toggle("hits")}
        >
          <TaskResultRows tasks={results} ctx={ctx} />
        </TaskGroup>
      )}
    </Content>
  );
}

/** 分类子树的未完成任务和默认折叠的已完成任务。 */
export function FolderBody({
  scopeKey,
  open,
  done,
  index,
  lanes,
  ctx,
  folds,
  status,
  toolbar,
  onGraph,
}: {
  scopeKey: string;
  open: readonly TaskDto[];
  done: readonly TaskDto[];
  index: DependencyIndex<TaskDto>;
  lanes: number;
  ctx: RowContext;
  folds: FoldState;
  status: ListStatus;
  toolbar: ReactNode;
  onGraph(): void;
}) {
  const rail = useRail(open, index, lanes);
  const remaining = useMemo(
    () => open.reduce((count, task) => count + Number(ctx.preview(task) !== "completed"), 0),
    [open, ctx.preview],
  );
  const active = `active-${scopeKey}`;
  const ended = `ended-${scopeKey}`;
  return (
    <Content status={status}>
      {toolbar}
      {open.length > 0 && rail === null && !ctx.selection ? <RailNote onGraph={onGraph} /> : null}
      {open.length > 0 ? (
        <TaskGroup
          id={active}
          label={t.openGroup}
          count={remaining}
          size={open.length}
          collapsed={folds.isCollapsed(active)}
          onToggle={() => folds.toggle(active)}
        >
          <RailList tasks={open} rail={rail} ctx={ctx} index={index} lanes={lanes} />
        </TaskGroup>
      ) : null}
      {done.length > 0 ? (
        <TaskGroup
          id={ended}
          label={t.categories.completed}
          count={done.length}
          collapsed={folds.isCollapsed(ended, true)}
          onToggle={() => folds.toggle(ended)}
        >
          <TaskResultRows tasks={done} ctx={ctx} />
        </TaskGroup>
      ) : null}
      {open.length === 0 && done.length === 0 ? <EmptyNote text={t.folderEmpty} /> : null}
    </Content>
  );
}

/** 关系图页：读取中与读取失败沿用列表页的状态，其余交给关系图。 */
export function GraphPage({ status, children }: { status: ListStatus; children: ReactNode }) {
  return (
    <div className="tasks-scroll is-fill" tabIndex={-1} aria-busy={status.loading} data-testid="task-list">
      <Content status={status}>{children}</Content>
    </div>
  );
}

export function FolderMenuButton({
  disabled,
  open,
  onMenu,
}: {
  disabled: boolean;
  open: boolean;
  onMenu(anchor: HTMLButtonElement): void;
}) {
  return (
    <IconButton
      icon={Ellipsis}
      label={t.nav.folderActions}
      aria-haspopup="menu"
      aria-expanded={open}
      disabled={disabled}
      data-testid="task-folder-menu-open"
      onClick={(event) => onMenu(event.currentTarget)}
      onKeyDown={(event) => {
        if (
          event.nativeEvent.isComposing ||
          (event.key !== "ArrowDown" && event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))
        )
          return;
        event.preventDefault();
        if (!open) onMenu(event.currentTarget);
      }}
    />
  );
}

export function CalendarBody({
  tasks,
  day,
  ctx,
  status,
  onDay,
}: {
  tasks: readonly TaskDto[];
  day: string;
  ctx: RowContext;
  status: ListStatus;
  onDay(day: string | null): void;
}) {
  return (
    <Content status={status}>
      <TaskCalendar tasks={tasks} day={day} ctx={ctx} onDay={onDay} />
    </Content>
  );
}
