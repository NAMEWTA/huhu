import { CompletionButton, ContentButton } from "@huhu/ui/controls";
import type { TaskDispatchSummary, TaskDto, TaskReachableDependent, TaskStatus } from "@huhu/contracts";
import { SelectionCheckbox, IconButton, SwipeActionRow, controlMotion, VirtualRowGroupRetention } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { Bell, Bot, CalendarClock, ChevronDown, ChevronRight, Clock, CornerDownRight, GitBranch } from "lucide-react";
import { createContext, memo, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { startTimeWaitingReason } from "../shared/task-board.js";
import { formatInstant, readableReason, relativeDay } from "./format.js";
import { t } from "./i18n.js";
import { TaskFolderBadge, TaskTagBadges, taskFolderBadgeProps, type TaskFolderBadges } from "./TaskBadges.js";
import { canOrganize, type TaskSelection } from "./TaskOrganization.js";

export interface RowContext {
  today: string;
  zone: string;
  readOnly: boolean;
  /** 完成预览中（5 秒撤销窗口）的任务 → 目标状态。 */
  preview(task: TaskDto): TaskStatus | undefined;
  /** 完成写入进行中。 */
  pending(task: TaskDto): boolean;
  summary(task: TaskDto): TaskDispatchSummary | undefined;
  taskById(id: string): TaskDto | undefined;
  /** 还有未完成的直接后续（行尾才有展开按钮）。 */
  hasFollowing(task: TaskDto): boolean;
  selectedId: string | null;
  selection?: TaskSelection | undefined;
  folderBadges: TaskFolderBadges;
  removing: ReadonlySet<string>;
  onStatus(task: TaskDto, next: TaskStatus): void;
  onOpen(task: TaskDto): void;
  onDelete(task: TaskDto, invoker: HTMLElement): void;
  onRemoved(task: TaskDto): void;
  onOpenTask(id: string): void;
}

export type RowData = Omit<RowContext, "selectedId" | "selection">;

// An expanded chain can show the selected task even when it belongs to another batch.
export const NextDetailSelection = createContext<string | null | undefined>(undefined);

type RowActions = Pick<RowContext, "onStatus" | "onOpen" | "onDelete" | "onOpenTask"> & {
  onOpenFolder: TaskFolderBadges["onOpenFolder"];
  onPick: TaskSelection["toggle"];
};

/** Row controls retain their handlers while decisions use the latest committed workbench state. */
export function useTaskRowActions(actions: RowActions): RowActions {
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  }, [actions]);
  return useMemo<RowActions>(
    () => ({
      onStatus: (...args) => latest.current.onStatus(...args),
      onOpen: (task) => latest.current.onOpen(task),
      onDelete: (...args) => latest.current.onDelete(...args),
      onOpenTask: (id) => latest.current.onOpenTask(id),
      onOpenFolder: (id) => latest.current.onOpenFolder(id),
      onPick: (task) => latest.current.onPick(task),
    }),
    [],
  );
}

/** 行首完成圆圈：实心轮廓=可做，虚线=等待，打勾=已完成。与标题各自命中、各自聚焦。 */
export function TaskCompletion({
  task,
  status = task.status,
  previewing = false,
  pending,
  readOnly = false,
  onStatus,
}: {
  task: TaskDto;
  status?: TaskStatus | undefined;
  previewing?: boolean;
  pending: boolean;
  readOnly?: boolean;
  onStatus: (task: TaskDto, next: TaskStatus) => void;
}) {
  const completed = status === "completed";
  // 已完成页、虚拟行重挂和打开详情不重播历史记录的勾选。
  const [initiallyDone, setInitiallyDone] = useState(completed);
  if (initiallyDone && !completed) setInitiallyDone(false);
  const disabled = pending || readOnly || task.readOnly;
  const waiting = !completed && task.readiness !== "ready";
  return (
    <CompletionButton
      data-status={status}
      data-resting={initiallyDone || undefined}
      aria-busy={pending || undefined}
      data-testid="task-status"
      state={completed ? "complete" : waiting ? "waiting" : "available"}
      label={previewing && !pending ? t.undoCompletion(task.title) : t.statusAction(task.title, status)}
      aria-disabled={disabled || undefined}
      onClick={() => onStatus(task, completed ? "open" : "completed")}
    />
  );
}

export const TASK_DISPATCH_LABEL: Record<TaskDispatchSummary["state"], string> = { unsubmitted: "未派发", queued: "待派发", sending: "发送中", unknown: "待核实", dispatched: "已派发", not_delivered: "未送达" };

function Piece({ icon: Icon, tone, children, title }: { icon: typeof Clock; tone?: "danger" | "warn" | "good" | undefined; children: ReactNode; title?: string | undefined }) {
  return (
    <span className={tone ? `tasks-piece is-${tone}` : "tasks-piece"} title={title}>
      <Icon size={13} aria-hidden />
      {children}
    </span>
  );
}

/** 次行信息：分类路径（可直达）、截止、等待原因、解锁数、Agent 摘要。 */
function RowMeta({
  task,
  today,
  zone,
  summary,
  showInherited,
  done,
  ...folderBadge
}: { task: TaskDto; today: string; zone: string; summary: TaskDispatchSummary | undefined; showInherited: boolean; done: boolean } & ReturnType<typeof taskFolderBadgeProps>) {
  const agent = task.type === "agent";
  const inherited = showInherited && task.effectiveDueSourceId !== null && task.effectiveDueSourceId !== task.id && task.effectiveDue !== null;
  const prerequisites = task.waitingReasons.filter((reason) => reason.startsWith("等待前置")).length;
  const pendingStart = task.startAt && task.waitingReasons.includes(startTimeWaitingReason(task.startAt)) ? task.startAt : null;
  const problem = task.dependencyProblems[0];
  return (
    <div className="tasks-row-meta">
      <TaskFolderBadge task={task} {...folderBadge} />
      <TaskTagBadges tags={task.tags} />
      {task.due ? (
        <Piece icon={Clock} tone={!done && task.due < today ? "danger" : !done && task.due === today ? "warn" : undefined}>
          <time dateTime={task.due}>{relativeDay(task.due, today)}</time>
        </Piece>
      ) : null}
      {inherited && !done ? (
        <Piece icon={CornerDownRight} tone="warn">
          {task.due ? t.laterThanFollowing : t.followingDue(relativeDay(task.effectiveDue, today))}
        </Piece>
      ) : null}
      {!done && prerequisites > 0 ? (
        <Piece icon={GitBranch} title={task.waitingReasons.map((reason) => readableReason(reason, zone)).join("；")}>
          {t.waitingFor(prerequisites)}
        </Piece>
      ) : null}
      {!done && pendingStart ? (
        <Piece icon={CalendarClock}>
          <time dateTime={pendingStart}>{t.availableAt(formatInstant(pendingStart, zone))}</time>
        </Piece>
      ) : null}
      {!done && task.readiness === "ready" && task.unlocksCount > 0 ? (
        <Piece icon={CornerDownRight} tone="good">
          {t.unlocks(task.unlocksCount)}
        </Piece>
      ) : null}
      {agent ? (
        <Piece icon={Bot} tone={summary?.state === "unknown" ? "warn" : undefined}>
          <span data-testid="task-agent-mark">{summary ? TASK_DISPATCH_LABEL[summary.state] : t.agent}</span>
          {summary?.occupiedByOtherInput ? <span>{t.priorInputBusy}</span> : null}
        </Piece>
      ) : null}
      {problem ? (
        <Piece icon={Bell} tone="warn" title={problem}>
          {t.dependencyProblem}
        </Piece>
      ) : null}
    </div>
  );
}

/** 展开后的可达后续：先 8 项再「还有 N 项」，每项说明完成后可做、另需哪些前置或时间。 */
function ChainLines({ task, ctx }: { task: TaskDto; ctx: RowContext }) {
  const nextSelection = useContext(NextDetailSelection);
  const selectedId = nextSelection === undefined ? ctx.selectedId : nextSelection;
  const query = useCapability<{ dependents: TaskReachableDependent[] }>("tasks.dependencies.reachable", { id: task.id });
  const [all, setAll] = useState(false);
  const rows = query.data?.dependents ?? [];
  const shown = all ? rows : rows.slice(0, 8);
  const reachable = new Set(rows.map(({ id }) => id));
  if (query.isLoading)
    return (
      <p className="tasks-chain-note" role="status">
        {t.loading}
      </p>
    );
  if (query.error)
    return (
      <p className="tasks-chain-note is-danger" role="alert">
        {query.error.message}
      </p>
    );
  return (
    <div className={`tasks-chain ${controlMotion.fadeIn}`} data-testid="task-chain">
      {shown.map((next) => {
        const related = ctx.taskById(next.id);
        const outside = next.reasons.filter((reason) => {
          const predecessor = /^另需前置「.*」\uFF08([^（）]+)\uFF09$/.exec(reason)?.[1];
          return predecessor && !reachable.has(predecessor);
        });
        const startAt = related?.startAt;
        const waitsForStart = startAt && next.reasons.includes(startTimeWaitingReason(startAt));
        const status = next.unlocksOnCompletion ? "完成后可做" : outside.length ? `另需 ${outside.length} 项` : waitsForStart ? formatInstant(startAt, ctx.zone) : related?.due ? relativeDay(related.due, ctx.today) : t.waitingGeneric;
        return (
          <div key={next.id} className={`tasks-chain-line${selectedId === next.id ? " selected" : ""}`}>
            <ContentButton onClick={() => ctx.onOpenTask(next.id)}>
              <CornerDownRight size={13} aria-hidden />
              <span className="tasks-truncate">{next.title}</span>
            </ContentButton>
            <small className={next.unlocksOnCompletion ? "is-good" : undefined} title={next.reasons.map((reason) => readableReason(reason, ctx.zone)).join("；") || undefined}>
              {status}
            </small>
          </div>
        );
      })}
      {rows.length > shown.length ? (
        <ContentButton variant="link" onClick={() => setAll(true)}>
          {t.moreFollowing(rows.length - shown.length)}
        </ContentButton>
      ) : null}
    </div>
  );
}

/** Only active disclosures and exit animations need to hold a virtual batch. */
function RetainNextRow({ id, batchKey }: { id: string; batchKey: number }) {
  const retain = useContext(VirtualRowGroupRetention);
  useLayoutEffect(() => {
    if (!retain) return;
    retain(id, batchKey);
    return () => retain(id, null);
  }, [retain, id, batchKey]);
  return null;
}

/**
 * 一条任务行：[完成圆圈] [标题 + 次行] [后续展开]，整行包在 SwipeActionRow 里（触屏左滑揭示删除，右滑超过 90px 完成）。
 * 圆圈、标题、展开按钮各自独立命中；滑动后的点击由 SwipeActionRow 吞掉，不会误开详情。
 */
export function TaskRow({
  task,
  ctx,
  showChain = false,
  fresh = false,
  calendar,
  railX,
  position,
  setSize,
  batchKey,
}: {
  task: TaskDto;
  ctx: RowContext;
  showChain?: boolean;
  fresh?: boolean;
  calendar?: ReactNode;
  /** 在依赖轨道里，圆圈放在这条横坐标上。 */
  railX?: number;
  position?: number;
  setSize?: number;
  batchKey?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const chainId = useId();
  const toggleChain = useCallback(() => setExpanded((value) => !value), []);
  const followingOpen = showChain && ctx.hasFollowing(task);
  const preview = ctx.preview(task);
  const selection = ctx.selection;
  const collapsing = ctx.removing.has(task.id);
  return (
    <div className="tasks-row-wrap" role={position === undefined ? undefined : "listitem"} aria-posinset={position} aria-setsize={setSize}>
      {batchKey !== undefined && ((followingOpen && expanded) || collapsing) ? <RetainNextRow id={task.id} batchKey={batchKey} /> : null}
      <TaskRowFace
        task={task}
        today={ctx.today}
        zone={ctx.zone}
        status={preview ?? task.status}
        previewing={preview === "completed" && task.status !== "completed"}
        pending={ctx.pending(task)}
        readOnly={ctx.readOnly || !canOrganize(task)}
        summary={task.type === "agent" ? ctx.summary(task) : undefined}
        current={ctx.selectedId === task.id}
        chosen={selection?.selected.has(task.id) ?? false}
        canPick={selection?.eligible.has(task.id) ?? false}
        onPick={selection?.toggle}
        fresh={fresh}
        railX={railX}
        calendar={calendar}
        showChain={showChain}
        chainId={followingOpen ? chainId : undefined}
        expanded={expanded}
        toggleChain={toggleChain}
        collapsing={collapsing}
        onCollapsed={collapsing ? ctx.onRemoved : undefined}
        onStatus={ctx.onStatus}
        onOpen={ctx.onOpen}
        onDelete={ctx.onDelete}
        {...taskFolderBadgeProps(task, ctx.folderBadges)}
      />
      {!selection && followingOpen && expanded ? (
        <div id={chainId}>
          <ChainLines task={task} ctx={ctx} />
        </div>
      ) : null}
    </div>
  );
}

type TaskRowFaceProps = Pick<RowContext, "today" | "zone" | "readOnly" | "onStatus" | "onOpen" | "onDelete"> &
  ReturnType<typeof taskFolderBadgeProps> & {
    task: TaskDto;
    status: TaskStatus;
    previewing: boolean;
    pending: boolean;
    summary: TaskDispatchSummary | undefined;
    current: boolean;
    chosen: boolean;
    canPick: boolean;
    onPick: TaskSelection["toggle"] | undefined;
    fresh: boolean;
    railX: number | undefined;
    calendar: ReactNode;
    showChain: boolean;
    chainId: string | undefined;
    expanded: boolean;
    toggleChain(): void;
    collapsing: boolean;
    onCollapsed: RowContext["onRemoved"] | undefined;
  };

const TaskRowFace = memo(function TaskRowFace({
  task,
  today,
  zone,
  status,
  previewing,
  pending,
  readOnly,
  summary,
  current,
  chosen,
  canPick,
  onPick,
  fresh,
  railX,
  calendar,
  showChain,
  chainId,
  expanded,
  toggleChain,
  collapsing,
  onCollapsed,
  onStatus,
  onOpen,
  onDelete,
  ...folderBadge
}: TaskRowFaceProps) {
  const done = status === "completed";
  const attention = task.comments.filter((comment) => comment.source === "agent" && comment.ask).length;
  const canSwipeComplete = !done && !pending && !readOnly;
  const state = done ? "done" : task.readiness === "ready" ? "ready" : "wait";
  const row = (
    <div
      className={`tasks-row is-${state}${fresh ? ` ${controlMotion.highlightIn}` : ""}${railX === undefined ? "" : " is-rail"}`}
      style={railX === undefined ? undefined : ({ "--rail-x": `${railX}px` } as CSSProperties)}
      data-task-id={task.id}
      data-testid="task-row"
      data-state={state}
    >
      {onPick ? (
        <span className="tasks-row-pick">
          <SelectionCheckbox label={`选择 ${task.title}`} checked={chosen} disabled={!canPick} onChange={() => onPick(task)} />
        </span>
      ) : (
        <TaskCompletion task={task} status={status} previewing={previewing} pending={pending} readOnly={readOnly} onStatus={onStatus} />
      )}
      <div className="tasks-row-body">
        <ContentButton variant="row" data-testid="task-open" aria-label={t.openTask(task.title)} title={task.title} aria-current={current ? "true" : undefined} onClick={() => onOpen(task)}>
          <span className={`tasks-row-title ${controlMotion.highlight}`}>{task.title}</span>
          {showChain && task.chainProgress ? (
            <small className="tasks-chain-progress">
              {task.chainProgress.depth}/{task.chainProgress.total}
            </small>
          ) : null}
          {attention > 0 ? <span className="tasks-attention">{t.attention(attention)}</span> : null}
        </ContentButton>
        <RowMeta task={task} today={today} zone={zone} summary={summary} showInherited={showChain} done={done} {...folderBadge} />
        {calendar ? <small className="tasks-row-note tasks-calendar-marks">{calendar}</small> : null}
        {task.recoveryProblem ? <small className="tasks-row-note">{task.recoveryProblem}</small> : null}
      </div>
      {!onPick && previewing && !pending && !readOnly ? (
        <ContentButton
          variant="link"
          data-testid="task-undo"
          aria-label={`撤销勾选 ${task.title}`}
          onClick={(event) => {
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>("button[data-status]")?.focus({ preventScroll: true });
            onStatus(task, "open");
          }}
        >
          {t.undo}
        </ContentButton>
      ) : null}
      {!onPick && chainId ? (
        <IconButton
          icon={ChevronDown}
          controlSize="compact"
          disclosure="down"
          data-testid="task-chain-toggle"
          label={expanded ? t.collapseFollowing(task.title) : t.expandFollowing(task.title)}
          aria-expanded={expanded}
          aria-controls={chainId}
          onClick={toggleChain}
        />
      ) : null}
    </div>
  );
  return (
    <SwipeActionRow
      variant={railX === undefined ? "list" : "translucent"}
      moreAction="on-interaction"
      selected={Boolean(chosen || current)}
      label={task.title}
      disabled={readOnly || Boolean(onPick) || Boolean(task.recoveryProblem)}
      disabledReason={t.readOnlyReason}
      collapsing={collapsing}
      {...(onCollapsed && { onCollapsed: () => onCollapsed(task) })}
      onDelete={(invoker) => onDelete(task, invoker)}
      {...(canSwipeComplete && { swipeRight: { label: t.swipeComplete, onTrigger: () => onStatus(task, "completed") } })}
    >
      {row}
    </SwipeActionRow>
  );
});

/** 数值改变才替换数字，筛选或展开不会重播其他计数。 */
export function TaskCount({ count, grouped = false }: { count: number; grouped?: boolean }) {
  const previous = useRef(count);
  const label = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (previous.current !== count) label.current?.setAttribute("data-changed", "");
    previous.current = count;
  }, [count]);
  return (
    <span key={count} ref={label} className="tasks-count">
      {grouped ? t.itemCount(count) : count}
    </span>
  );
}

/** 整行可折叠的组：标题行显示条数。组内用同一圆角框。 */
export function TaskGroup({
  id,
  label,
  count,
  size = count,
  tone,
  collapsed,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  count: number;
  size?: number;
  tone?: "danger" | "warn";
  collapsed: boolean;
  onToggle(): void;
  children: ReactNode;
}) {
  const body = useId();
  return (
    <section className="tasks-group" data-group={id} data-testid="task-group">
      <h2 className="tasks-group-title">
        <ContentButton variant="disclosure" tone={tone === "warn" ? "warning" : tone} aria-expanded={!collapsed} aria-controls={body} onClick={onToggle}>
          <span>{label}</span>
          <small>
            <TaskCount count={count} grouped />
          </small>
          <ChevronRight size={15} className={controlMotion.chevron} aria-hidden />
        </ContentButton>
      </h2>
      <div id={body} className={size <= 24 ? `tasks-groupbox ${controlMotion.compactGroup}` : "tasks-groupbox"} hidden={collapsed} inert={collapsed}>
        {children}
      </div>
    </section>
  );
}
