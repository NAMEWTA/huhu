import type { TaskDispatchSummary, TaskDto, TaskReachableDependent, TaskStatus } from "@huhu/contracts";
import { IconButton, SwipeActionRow } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { Bell, Bot, CalendarClock, Check, ChevronDown, ChevronRight, Clock, CornerDownRight, Folder, GitBranch } from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { startTimeWaitingReason } from "../shared/task-board.js";
import { formatInstant, readableReason, relativeDay } from "./format.js";
import { t } from "./i18n.js";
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
  /** 还有未完成的直接后续（行尾才有展开按钮）。 */
  hasFollowing(task: TaskDto): boolean;
  selectedId: string | null;
  selection?: TaskSelection | undefined;
  removing: ReadonlySet<string>;
  onStatus(task: TaskDto, next: TaskStatus): void;
  onOpen(task: TaskDto): void;
  onOpenFolder(folderId: string | null): void;
  onDelete(task: TaskDto, invoker: HTMLElement): void;
  onRemoved(task: TaskDto): void;
  onOpenTask(id: string): void;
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
  const disabled = pending || readOnly || task.readOnly;
  const waiting = !completed && task.readiness !== "ready";
  return (
    <button
      type="button"
      className="tasks-tick"
      data-status={status}
      data-testid="task-status"
      aria-label={previewing ? t.undoCompletion(task.title) : t.statusAction(task.title, status)}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onStatus(task, completed ? "open" : "completed");
      }}
    >
      <span className={`tasks-circle${completed ? " is-done" : waiting ? " is-waiting" : ""}`}>{completed ? <Check size={14} aria-hidden /> : null}</span>
    </button>
  );
}

const DISPATCH_LABEL: Record<TaskDispatchSummary["state"], string> = { unsubmitted: "未派发", queued: "待派发", sending: "发送中", unknown: "待核实", dispatched: "已派发", not_delivered: "未送达" };

function Piece({ icon: Icon, tone, children, title }: { icon: typeof Clock; tone?: "danger" | "warn" | "good" | undefined; children: ReactNode; title?: string | undefined }) {
  return (
    <span className={tone ? `tasks-piece is-${tone}` : "tasks-piece"} title={title}>
      <Icon size={13} aria-hidden />
      {children}
    </span>
  );
}

/** 次行信息：分类路径（可直达）、截止、等待原因、解锁数、Agent 摘要。 */
function RowMeta({ task, ctx, showPath, showInherited, done }: { task: TaskDto; ctx: RowContext; showPath: boolean; showInherited: boolean; done: boolean }) {
  const agent = task.type === "agent";
  const summary = agent ? ctx.summary(task) : undefined;
  const inherited = showInherited && task.effectiveDueSourceId !== null && task.effectiveDueSourceId !== task.id && task.effectiveDue !== null;
  const prerequisites = task.waitingReasons.filter((reason) => reason.startsWith("等待前置")).length;
  const pendingStart = task.startAt && task.waitingReasons.includes(startTimeWaitingReason(task.startAt)) ? task.startAt : null;
  const path = task.folderPath.join(" / ") || t.folderRoot;
  const problem = task.folderProblem ?? task.dependencyProblems[0];
  const blockers = agent && !done && task.dispatchBlockers.length > 0 ? task.dispatchBlockers.join("；") : undefined;
  return (
    <div className="tasks-row-meta">
      {showPath ? (
        <button type="button" className="tasks-path-link" data-testid="task-path" onClick={() => ctx.onOpenFolder(task.folderId)}>
          <Folder size={13} aria-hidden />
          <span>{path}</span>
        </button>
      ) : null}
      {task.due ? (
        <Piece icon={Clock} tone={!done && task.due < ctx.today ? "danger" : !done && task.due === ctx.today ? "warn" : undefined}>
          <time dateTime={task.due}>{relativeDay(task.due, ctx.today)}</time>
        </Piece>
      ) : null}
      {inherited && !done ? (
        <Piece icon={CornerDownRight} tone="warn">
          {task.due ? t.laterThanFollowing : t.followingDue(relativeDay(task.effectiveDue, ctx.today))}
        </Piece>
      ) : null}
      {!done && prerequisites > 0 ? (
        <Piece icon={GitBranch} title={task.waitingReasons.map((reason) => readableReason(reason, ctx.zone)).join("；")}>
          {t.waitingFor(prerequisites)}
        </Piece>
      ) : null}
      {!done && pendingStart ? (
        <Piece icon={CalendarClock}>
          <time dateTime={pendingStart}>{t.availableAt(formatInstant(pendingStart, ctx.zone))}</time>
        </Piece>
      ) : null}
      {!done && task.readiness === "ready" && task.unlocksCount > 0 ? (
        <Piece icon={CornerDownRight} tone="good">
          {t.unlocks(task.unlocksCount)}
        </Piece>
      ) : null}
      {agent ? (
        <Piece icon={Bot} tone={summary?.state === "unknown" ? "warn" : undefined} title={blockers}>
          <span data-testid="task-agent-mark">{summary ? DISPATCH_LABEL[summary.state] : t.agent}</span>
          {summary?.occupiedByOtherInput ? <span>{t.priorInputBusy}</span> : null}
        </Piece>
      ) : null}
      {problem ? (
        <Piece icon={Bell} tone="warn" title={problem}>
          {task.folderProblem ? t.folderMissing : t.dependencyProblem}
        </Piece>
      ) : null}
    </div>
  );
}

/** 展开后的可达后续：先 8 项再「还有 N 项」，每项说明完成后可做、另需哪些前置或时间。 */
function ChainLines({ task, ctx }: { task: TaskDto; ctx: RowContext }) {
  const query = useCapability<{ dependents: TaskReachableDependent[] }>("tasks.dependencies.reachable", { id: task.id });
  const [all, setAll] = useState(false);
  const rows = query.data?.dependents ?? [];
  const shown = all ? rows : rows.slice(0, 8);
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
    <div className="tasks-chain" data-testid="task-chain">
      {shown.map((next) => (
        <div key={next.id} className={`tasks-chain-line${ctx.selectedId === next.id ? " selected" : ""}`}>
          <button type="button" onClick={() => ctx.onOpenTask(next.id)}>
            <CornerDownRight size={13} aria-hidden />
            <span className="tasks-truncate">{next.title}</span>
          </button>
          <small className={next.unlocksOnCompletion ? "is-good" : undefined}>{readableReason(next.reasons[0] ?? t.waitingGeneric, ctx.zone)}</small>
        </div>
      ))}
      {rows.length > shown.length ? (
        <button type="button" className="tasks-text-button" onClick={() => setAll(true)}>
          {t.moreFollowing(rows.length - shown.length)}
        </button>
      ) : null}
    </div>
  );
}

/**
 * 一条任务行：[完成圆圈] [标题 + 次行] [后续展开]，整行包在 SwipeActionRow 里（触屏左滑揭示删除，右滑超过 90px 完成）。
 * 圆圈、标题、展开按钮各自独立命中；滑动后的点击由 SwipeActionRow 吞掉，不会误开详情。
 */
export function TaskRow({
  task,
  ctx,
  showPath = true,
  showChain = false,
  fresh = false,
  calendar,
  railX,
}: {
  task: TaskDto;
  ctx: RowContext;
  showPath?: boolean;
  showChain?: boolean;
  fresh?: boolean;
  calendar?: ReactNode;
  /** 在依赖轨道里：圆圈放在这条横坐标上，行高固定 64px 与轨道对齐。 */
  railX?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const chainId = useId();
  const followingOpen = ctx.hasFollowing(task);
  const preview = ctx.preview(task);
  const previewing = preview === "completed" && task.status !== "completed";
  const status = preview ?? task.status;
  const done = status === "completed";
  const attention = task.comments.filter((comment) => comment.source === "agent" && comment.ask).length;
  const readOnly = ctx.readOnly || !canOrganize(task);
  const selection = ctx.selection;
  const chosen = selection?.selected.has(task.id) ?? false;
  const canPick = !readOnly && !ctx.pending(task) && !preview;
  const canSwipeComplete = !done && !ctx.pending(task) && !readOnly;
  const state = done ? "done" : task.readiness === "ready" ? "ready" : "wait";
  const row = (
    <div
      className={`tasks-row is-${state}${chosen || ctx.selectedId === task.id ? " selected" : ""}${fresh ? " is-fresh" : ""}${railX === undefined ? "" : " is-rail"}`}
      style={railX === undefined ? undefined : ({ "--rail-x": `${railX}px` } as CSSProperties)}
      data-task-id={task.id}
      data-testid="task-row"
      data-state={state}
    >
      {selection ? (
        <input className="tasks-row-pick" type="checkbox" aria-label={`选择 ${task.title}`} checked={chosen} disabled={!canPick} onChange={() => selection.toggle(task)} />
      ) : (
        <TaskCompletion task={task} status={status} previewing={previewing} pending={ctx.pending(task)} readOnly={readOnly} onStatus={ctx.onStatus} />
      )}
      <div className="tasks-row-body">
        <button
          type="button"
          className="tasks-row-open"
          data-testid="task-open"
          aria-label={selection ? undefined : t.openTask(task.title)}
          title={task.title}
          aria-current={!selection && ctx.selectedId === task.id ? "true" : undefined}
          aria-pressed={selection ? chosen : undefined}
          disabled={Boolean(selection) && !canPick}
          onClick={() => (selection ? selection.toggle(task) : ctx.onOpen(task))}
        >
          <span className="tasks-row-title">{task.title}</span>
          {attention > 0 ? <span className="tasks-attention">{t.attention(attention)}</span> : null}
        </button>
        <RowMeta task={task} ctx={ctx} showPath={!selection && showPath} showInherited={showChain} done={done} />
        {calendar ? <small className="tasks-row-note tasks-calendar-marks">{calendar}</small> : null}
        {task.recoveryProblem ? <small className="tasks-row-note">删除恢复保护 · {task.recoveryProblem}</small> : null}
      </div>
      {showChain && followingOpen ? (
        <IconButton
          icon={expanded ? ChevronDown : ChevronRight}
          size={15}
          className="tasks-chain-toggle"
          data-testid="task-chain-toggle"
          label={expanded ? t.collapseFollowing(task.title) : t.expandFollowing(task.title)}
          aria-expanded={expanded}
          aria-controls={chainId}
          onClick={() => setExpanded((value) => !value)}
        />
      ) : null}
    </div>
  );
  return (
    <div className="tasks-row-wrap">
      <SwipeActionRow
        className="tasks-swipe"
        label={task.title}
        disabled={readOnly || Boolean(selection) || Boolean(task.recoveryProblem)}
        disabledReason={t.readOnlyReason}
        collapsing={ctx.removing.has(task.id)}
        onCollapsed={() => ctx.onRemoved(task)}
        onDelete={(invoker) => ctx.onDelete(task, invoker)}
        {...(canSwipeComplete && { swipeRight: { label: t.swipeComplete, onTrigger: () => ctx.onStatus(task, "completed") } })}
      >
        {row}
      </SwipeActionRow>
      {showChain && followingOpen && expanded ? (
        <div id={chainId}>
          <ChainLines task={task} ctx={ctx} />
        </div>
      ) : null}
    </div>
  );
}

/** 整行可折叠的组：标题行显示条数。组内用同一圆角框。 */
export function TaskGroup({ id, label, count, tone, collapsed, onToggle, children }: { id: string; label: string; count: number; tone?: "danger" | "warn"; collapsed: boolean; onToggle(): void; children: ReactNode }) {
  const body = useId();
  return (
    <section className="tasks-group" data-group={id} data-testid="task-group">
      <h2 className="tasks-group-title">
        <button type="button" className={tone ? `is-${tone}` : undefined} aria-expanded={!collapsed} aria-controls={body} onClick={onToggle}>
          <span>{label}</span>
          <small>{t.itemCount(count)}</small>
          {collapsed ? <ChevronRight size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
        </button>
      </h2>
      <div id={body} className="tasks-groupbox" hidden={collapsed} inert={collapsed}>
        {children}
      </div>
    </section>
  );
}
