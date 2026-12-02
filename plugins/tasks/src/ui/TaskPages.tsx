import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { Banner, Button, IconButton } from "@huhu/ui";
import { Ellipsis, PanelLeft, SlidersHorizontal } from "lucide-react";
import { useMemo, type ReactNode, type Ref } from "react";
import { topologicalFolderTasks } from "../shared/task-graph.js";
import { FolderGlyph } from "./FolderGlyph.js";
import type { TaskBoard } from "./graph-scene.js";
import { RailList, RailNote, useRail } from "./TaskFolderViews.js";
import { TaskCalendar } from "./TaskCalendar.js";
import { TaskGroup, TaskRow, type RowContext } from "./TaskRows.js";
import { relativeDay } from "./format.js";
import { completedDays, folderTasks, type NextSection } from "./task-lists.js";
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
  titleRef,
  navButton,
  actions,
  entry,
  busy,
  fill = false,
  children,
}: {
  page: string;
  crumb: ReactNode;
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  navButton: ReactNode;
  actions?: ReactNode;
  entry?: ReactNode;
  busy: boolean;
  /** 内容自己撑满并滚动（关系图）：去掉内边距，不由页面滚动。 */
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="tasks-page" data-page={page} data-testid="task-page">
      <header className="tasks-heading">
        <div className="tasks-toptools">
          {navButton}
          <span className="tasks-crumb">{crumb}</span>
        </div>
        <div className="tasks-headingline">
          <h1 ref={titleRef} tabIndex={-1} data-testid="task-page-title">
            {title}
          </h1>
          <div className="tasks-head-actions">{actions}</div>
        </div>
      </header>
      {entry}
      <div className={fill ? "tasks-scroll is-fill" : "tasks-scroll"} tabIndex={-1} aria-busy={busy} data-testid="task-list">
        {children}
      </div>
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
    <div className="tasks-empty" data-testid="task-empty">
      <p>{text}</p>
      {action}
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
            <Button className="tasks-text-button" onClick={status.retry}>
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
              <button type="button" className="tasks-text-button" data-testid="task-filter-clear" onClick={onClearFilter}>
                {t.seeAll}
              </button>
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

export function CompletedBody({ tasks, zone, today, ctx, folds, status }: { tasks: readonly TaskDto[]; zone: string; today: string; ctx: RowContext; folds: FoldState; status: ListStatus }) {
  const days = completedDays(tasks, zone);
  return (
    <Content status={status}>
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
            <button type="button" className="tasks-text-button" onClick={onClear}>
              {t.clearSearch}
            </button>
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

/**
 * 文件夹页：直接子夹 + 本层任务，已完成默认折叠。
 * slots 是 nx05（视图切换、依赖轨道/关系图）和 nx06（选择模式工具条）的接入位，页面自身不依赖它们。
 */
export interface FolderSlots {
  headerActions?: ReactNode;
  beforeList?: ReactNode;
  selectionBar?: ReactNode;
}

export function FolderBody({
  folder,
  children,
  tasks,
  board,
  lanes,
  ctx,
  folds,
  status,
  slots,
  onOpenFolder,
  onGraph,
}: {
  folder: Folder | null;
  children: readonly Folder[];
  tasks: readonly TaskDto[];
  board: TaskBoard;
  /** 依赖轨道最多几道（桌面 5，窄屏 3）。 */
  lanes: number;
  ctx: RowContext;
  folds: FoldState;
  status: ListStatus;
  slots?: FolderSlots | undefined;
  onOpenFolder(id: string): void;
  /** 轨道过密时「前往关系图查看」。 */
  onGraph(): void;
}) {
  const key = folder?.id ?? "root";
  const { open: manual, done } = useMemo(() => folderTasks(tasks, folder?.id ?? null), [tasks, folder?.id]);
  // 未完成项沿拓扑次序排列：前置在前，后续在后；无关系的任务保持手动顺序。
  const open = useMemo(() => topologicalFolderTasks(board.index, manual).filter((task) => task.status === "open"), [board, manual]);
  const rail = useRail(open, board, lanes);
  const empty = children.length === 0 && open.length === 0 && done.length === 0;
  return (
    <Content status={status}>
      <div data-slot="folder-selection">{slots?.selectionBar}</div>
      <div data-slot="folder-before-list">
        {slots?.beforeList}
        {open.length > 0 && rail === null ? <RailNote onGraph={onGraph} /> : null}
      </div>
      {children.length > 0 ? (
        <TaskGroup id={`folders-${key}`} label={t.subfolders} count={children.length} collapsed={folds.isCollapsed(`folders-${key}`)} onToggle={() => folds.toggle(`folders-${key}`)}>
          {children.map((child) => (
            <button key={child.id} type="button" className="tasks-folder-child" data-testid="task-subfolder" onClick={() => onOpenFolder(child.id)}>
              <FolderGlyph icon={child.icon} color={child.color} />
              <span className="tasks-truncate">{child.name}</span>
              <span className="tasks-count">{child.openCount}</span>
            </button>
          ))}
        </TaskGroup>
      ) : null}
      {open.length > 0 ? (
        <TaskGroup id={`active-${key}`} label={t.openGroup} count={open.length} collapsed={folds.isCollapsed(`active-${key}`)} onToggle={() => folds.toggle(`active-${key}`)}>
          <RailList tasks={open} rail={rail} ctx={ctx} />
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
  return <Content status={status}>{children}</Content>;
}

export function FolderHeaderActions({ slots, disabled, onMenu }: { slots?: FolderSlots | undefined; disabled: boolean; onMenu(): void }) {
  return (
    <>
      {slots?.headerActions}
      <IconButton icon={Ellipsis} label={t.nav.folderActions} aria-haspopup="dialog" disabled={disabled} data-testid="task-folder-menu-open" onClick={onMenu} />
    </>
  );
}

export function CalendarBody({ tasks, today, status, onOpen }: { tasks: readonly TaskDto[]; today: string; status: ListStatus; onOpen(task: TaskDto): void }) {
  return (
    <Content status={status}>
      <div data-slot="calendar-view">
        <TaskCalendar tasks={[...tasks]} today={today} onOpen={onOpen} />
      </div>
    </Content>
  );
}
