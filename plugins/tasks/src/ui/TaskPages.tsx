import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { Banner, Button, EmptyState, IconButton } from "@huhu/ui";
import { Ellipsis, ListTodo, PanelLeft, SlidersHorizontal } from "lucide-react";
import { type ReactNode } from "react";
import { FolderGlyph } from "./FolderGlyph.js";
import type { DependencyIndex } from "../shared/dependency-index.js";
import { ManualTaskList, RailList, RailNote, useRail } from "./TaskFolderViews.js";
import { TaskCalendar } from "./TaskCalendar.js";
import { TaskGroup, TaskRow, type RowContext } from "./TaskRows.js";
import { relativeDay } from "./format.js";
import { type CompletedDay, type NextSection } from "./task-lists.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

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
        <div className="tasks-toptools">
          {navButton}
          <span className="tasks-crumb">{crumb}</span>
        </div>
        <div className="tasks-headingline" data-control-toolbar="">
          <h1 tabIndex={-1} data-testid="task-page-title">
            {title}
          </h1>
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

export function NavToggle({ label, expanded, controls, onClick }: { label: string; expanded: boolean; controls: string; onClick(): void }) {
  return <IconButton icon={PanelLeft} label={label} aria-expanded={expanded} aria-controls={controls} data-testid="task-nav-toggle" onClick={onClick} />;
}

function Skeleton() {
  return (
    <div className="tasks-skeleton" role="status" aria-label={t.loading}>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="tasks-row-skeleton" aria-hidden="true">
          <span />
          <span />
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
function Content({ status, children }: { status: ListStatus; children: ReactNode }) {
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

const TONE = { overdue: "danger", today: "warn" } as const;

export function NextHeaderActions({ active, label, onOpen }: { active: boolean; label: string; onOpen(): void }) {
  return (
    <>
      <IconButton icon={SlidersHorizontal} label={t.filter.open} aria-haspopup="dialog" data-active={active ? "" : undefined} className={active ? "is-filtering" : undefined} data-testid="task-filter-open" onClick={onOpen} />
      {label ? (
        <button type="button" className="tasks-filter-chip" aria-haspopup="dialog" data-testid="task-filter-chip" onClick={onOpen}>
          {label}
        </button>
      ) : null}
    </>
  );
}

export function NextBody({
  sections,
  ctx,
  fresh,
  folds,
  filtered,
  status,
  onClearFilter,
}: {
  sections: NextSection[];
  ctx: RowContext;
  fresh: ReadonlySet<string>;
  folds: FoldState;
  filtered: boolean;
  status: ListStatus;
  onClearFilter(): void;
}) {
  return (
    <Content status={status}>
      {sections.length === 0 ? (
        <EmptyNote
          text={filtered ? t.nextEmptyFiltered : t.nextEmpty}
          action={
            filtered ? (
              <Button variant="ghost" controlSize="compact" data-testid="task-filter-clear" onClick={onClearFilter}>
                {t.seeAll}
              </Button>
            ) : null
          }
        />
      ) : (
        sections.map(({ group, tasks }) => (
          <TaskGroup
            key={group}
            id={group}
            label={t.groups[group]}
            count={tasks.length}
            collapsed={folds.isCollapsed(`next-${group}`)}
            onToggle={() => folds.toggle(`next-${group}`)}
            {...(group in TONE && { tone: TONE[group as keyof typeof TONE] })}
          >
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} ctx={ctx} showChain fresh={fresh.has(task.id)} />
            ))}
          </TaskGroup>
        ))
      )}
    </Content>
  );
}

export function CompletedBody({ days, today, ctx, folds, status, toolbar }: { days: readonly CompletedDay[]; today: string; ctx: RowContext; folds: FoldState; status: ListStatus; toolbar: ReactNode }) {
  return (
    <Content status={status}>
      {toolbar}
      {days.length === 0 ? (
        <EmptyNote text={t.completedEmpty} />
      ) : (
        days.map(({ day, tasks: rows }) => (
          <TaskGroup key={day} id={`done-${day}`} label={`${relativeDay(day, today)} · ${day}`} count={rows.length} collapsed={folds.isCollapsed(`done-${day}`)} onToggle={() => folds.toggle(`done-${day}`)}>
            {rows.map((task) => (
              <TaskRow key={task.id} task={task} ctx={ctx} />
            ))}
          </TaskGroup>
        ))
      )}
    </Content>
  );
}

export function SearchBody({ results, query, ctx, folds, status, onClear }: { results: readonly TaskDto[]; query: string; ctx: RowContext; folds: FoldState; status: ListStatus; onClear(): void }) {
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
        <TaskGroup id="hits" label={t.searchResults} count={results.length} collapsed={folds.isCollapsed("hits")} onToggle={() => folds.toggle("hits")}>
          {results.map((task) => (
            <TaskRow key={task.id} task={task} ctx={ctx} />
          ))}
        </TaskGroup>
      )}
    </Content>
  );
}

/** 文件夹页：直接子夹、本层未完成任务和默认折叠的已完成任务。 */
export function FolderBody({
  folder,
  children,
  open,
  done,
  manual,
  index,
  lanes,
  ctx,
  folds,
  status,
  toolbar,
  sorting,
  onReorder,
  onOpenFolder,
  onGraph,
}: {
  folder: Folder | null;
  children: readonly Folder[];
  open: readonly TaskDto[];
  done: readonly TaskDto[];
  manual: readonly TaskDto[];
  index: DependencyIndex<TaskDto>;
  lanes: number;
  ctx: RowContext;
  folds: FoldState;
  status: ListStatus;
  toolbar: ReactNode;
  sorting: boolean;
  onReorder(ids: readonly string[], id: string): void;
  onOpenFolder(id: string): void;
  onGraph(): void;
}) {
  const key = folder?.id ?? "root";
  const rail = useRail(open, index, lanes);
  const empty = children.length === 0 && open.length === 0 && done.length === 0;
  return (
    <Content status={status}>
      {toolbar}
      {!sorting && open.length > 0 && rail === null && !ctx.selection ? <RailNote onGraph={onGraph} /> : null}
      {children.length > 0 ? (
        <TaskGroup id={`folders-${key}`} label={t.subfolders} count={children.length} collapsed={folds.isCollapsed(`folders-${key}`)} onToggle={() => folds.toggle(`folders-${key}`)}>
          {children.map((child) => (
            <button key={child.id} type="button" className="tasks-folder-child" data-testid="task-subfolder" disabled={Boolean(ctx.selection)} onClick={() => onOpenFolder(child.id)}>
              <FolderGlyph icon={child.icon} colorSlot={child.colorSlot} />
              <span className="tasks-truncate">{child.name}</span>
              <span className="tasks-count">{child.openCount}</span>
            </button>
          ))}
        </TaskGroup>
      ) : null}
      {open.length > 0 ? (
        <TaskGroup id={`active-${key}`} label={t.openGroup} count={open.length} collapsed={folds.isCollapsed(`active-${key}`)} onToggle={() => folds.toggle(`active-${key}`)}>
          {sorting ? <ManualTaskList tasks={manual} ctx={ctx} onReorder={onReorder} /> : <RailList tasks={open} rail={rail} ctx={ctx} />}
        </TaskGroup>
      ) : null}
      {done.length > 0 ? (
        <TaskGroup id={`ended-${key}`} label={t.categories.completed} count={done.length} collapsed={folds.isCollapsed(`ended-${key}`, true)} onToggle={() => folds.toggle(`ended-${key}`)}>
          {done.map((task) => (
            <TaskRow key={task.id} task={task} ctx={ctx} showPath={false} />
          ))}
        </TaskGroup>
      ) : null}
      {empty ? <EmptyNote text={t.folderEmpty} /> : null}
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

export function FolderMenuButton({ disabled, onMenu }: { disabled: boolean; onMenu(): void }) {
  return <IconButton icon={Ellipsis} label={t.nav.folderActions} aria-haspopup="dialog" disabled={disabled} data-testid="task-folder-menu-open" onClick={onMenu} />;
}

export function CalendarBody({ tasks, day, ctx, status, onDay }: { tasks: readonly TaskDto[]; day: string; ctx: RowContext; status: ListStatus; onDay(day: string | null): void }) {
  return (
    <Content status={status}>
      <TaskCalendar tasks={tasks} day={day} ctx={ctx} onDay={onDay} />
    </Content>
  );
}
