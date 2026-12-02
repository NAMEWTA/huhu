import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { Badge, IconButton } from "@huhu/ui";
import { AlertTriangle, Bot, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck, Folder, Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { groupByDue, monthGrid, shiftMonth } from "../shared/calendar.js";
import { isOverdue } from "../shared/categories.js";
import { STATUS_ORDER } from "../shared/draft.js";
import { t } from "./i18n.js";

export interface ViewProps {
  tasks: TaskDto[];
  pending: ReadonlySet<string>;
  selectedId: string | null;
  onStatus(task: TaskDto, next: TaskStatus): void;
  onOpen(task: TaskDto): void;
}

export function TaskCompletion({ task, status = task.status, pending, onStatus }: { task: TaskDto; status?: TaskStatus | undefined; pending: boolean; onStatus: ViewProps["onStatus"] }) {
  const completed = status === "completed";
  const disabled = pending || task.readOnly;
  return (
    <IconButton
      icon={completed ? CircleCheck : Circle}
      label={t.statusAction(task.title, status)}
      className="tasks-status-icon"
      data-status={status}
      data-testid="task-status"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onStatus(task, completed ? "open" : "completed");
      }}
    />
  );
}

function TaskRow({
  task,
  previewStatus,
  pending,
  selected,
  today,
  onStatus,
  onOpen,
  onEdit,
  onDelete,
  onOpenFolder,
}: {
  task: TaskDto;
  previewStatus: TaskStatus | undefined;
  pending: boolean;
  selected: boolean;
  today: string;
  onStatus: ViewProps["onStatus"];
  onOpen(): void;
  onEdit(): void;
  onDelete(): void;
  onOpenFolder(id: string): void;
}) {
  const agent = task.type === "agent";
  const complete = (previewStatus ?? task.status) === "completed";
  const attention = task.comments.filter((comment) => comment.source === "agent" && comment.ask).length;
  const folder = task.folderPath.join(" / ");
  const inherited = task.effectiveDueSourceId !== task.id ? task.effectiveDue : null;
  const readiness = task.dependencyProblems[0] ?? task.waitingReasons[0];
  const meta = task.due || inherited || readiness || task.unlocksCount || agent || folder || task.folderProblem || task.tags.length > 0 || task.references.length > 0;
  return (
    <li className={`tasks-task-row${selected ? " selected" : ""}${complete ? " is-completed" : ""}`} data-task-id={task.id} data-testid="task-row">
      <TaskCompletion task={task} status={previewStatus} pending={pending} onStatus={onStatus} />
      <button type="button" className="tasks-task-name" aria-label={t.openTask(task.title)} title={task.title} onClick={onOpen}>
        <span>{task.title}</span>
        {task.dispatchBlockers.length > 0 && agent && task.status === "open" ? <AlertTriangle size={12} aria-label={t.blocked} /> : null}
        {attention > 0 ? <span className="tasks-attention">{t.attention(attention)}</span> : null}
      </button>
      {meta ? (
        <div className="tasks-row-meta" title={[task.due, agent && t.agent, folder, ...task.tags.map((tag) => `#${tag}`), task.references.length && t.resourceCount(task.references.length)].filter(Boolean).join(" · ")}>
          {task.due ? (
            <time className="tasks-due" dateTime={task.due} data-overdue={isOverdue(task, today) || undefined}>
              <CalendarDays size={12} aria-hidden />
              {task.due.slice(5).replace("-", "/")}
            </time>
          ) : null}
          {inherited ? (
            <time className="tasks-due" dateTime={inherited}>
              后续 {inherited}
            </time>
          ) : null}
          {readiness ? (
            <span className="tasks-tag" title={readiness}>
              {readiness}
            </span>
          ) : null}
          {task.unlocksCount > 0 ? <span className="tasks-tag">解锁 {task.unlocksCount} 项</span> : null}
          {agent ? (
            <Badge tone="blue">
              <Bot size={12} aria-hidden />
              {t.agent}
            </Badge>
          ) : null}
          {task.folderId && folder ? (
            <button type="button" className="tasks-tag" onClick={() => onOpenFolder(task.folderId!)}>
              {folder}
            </button>
          ) : null}
          {task.folderProblem ? <Badge tone="warning">{t.folderMissing}</Badge> : null}
          {task.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="tasks-tag" data-testid="task-tag">
              {tag}
            </span>
          ))}
          {task.tags.length > 2 ? (
            <span className="tasks-tag" title={task.tags.slice(2).join("、")}>
              +{task.tags.length - 2}
            </span>
          ) : null}
          {task.references.length > 0 ? (
            <span className="tasks-row-reference">
              <Folder size={11} aria-hidden />
              {t.resourceCount(task.references.length)}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="tasks-row-actions">
        <IconButton icon={Pencil} size={14} label={t.editTask(task.title)} onClick={onEdit} disabled={task.readOnly || pending} />
        <IconButton icon={Trash2} size={14} label={t.deleteTask(task.title)} onClick={onDelete} disabled={task.readOnly || pending} />
      </div>
    </li>
  );
}

export function TaskTable({
  tasks,
  pending,
  selectedId,
  previewStatus,
  today,
  loading,
  onStatus,
  onOpen,
  onEdit,
  onDelete,
  onOpenFolder,
}: ViewProps & {
  previewStatus(task: TaskDto): TaskStatus | undefined;
  today: string;
  loading: boolean;
  onEdit(task: TaskDto): void;
  onDelete(task: TaskDto): void;
  onOpenFolder(id: string): void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<TaskStatus>>(() => new Set());
  const id = useId();
  const groups = { open: [] as TaskDto[], completed: [] as TaskDto[] };
  for (const task of tasks) groups[task.status].push(task);
  if (loading) {
    return (
      <div className="tasks-task-table" aria-busy="true" role="status" aria-label={t.loading}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="tasks-row-skeleton" aria-hidden="true">
            <span />
            <span />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="tasks-task-table" data-testid="task-list">
      {STATUS_ORDER.map((status) => {
        const rows = groups[status];
        const heading = `${id}-${status}`;
        const body = `${heading}-list`;
        const collapsed = folded.has(status);
        return (
          <section key={status} aria-labelledby={heading} data-group={status}>
            <h2 className="tasks-group-heading" id={heading}>
              <button
                type="button"
                disabled={rows.length === 0}
                aria-expanded={!collapsed && rows.length > 0}
                aria-controls={body}
                onClick={() =>
                  setFolded((previous) => {
                    const next = new Set(previous);
                    if (next.has(status)) next.delete(status);
                    else next.add(status);
                    return next;
                  })
                }
              >
                <ChevronDown size={14} aria-hidden />
                {t.status[status]} <small>· {rows.length}</small>
              </button>
            </h2>
            <ul id={body} className="tasks-group-rows" role="list" hidden={collapsed || rows.length === 0}>
              {rows.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  previewStatus={previewStatus(task)}
                  pending={pending.has(task.id)}
                  selected={task.id === selectedId}
                  today={today}
                  onStatus={onStatus}
                  onOpen={() => onOpen(task)}
                  onEdit={() => onEdit(task)}
                  onDelete={() => onDelete(task)}
                  onOpenFolder={onOpenFolder}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {tasks.length === 0 ? (
        <p className="tasks-no-matches" role="status">
          {t.noMatches}
        </p>
      ) : null}
    </div>
  );
}

/** 看板：未完成和已完成之间拖动卡片可切换完成态。 */
export function TaskBoard({ tasks, pending, onStatus, onOpen }: ViewProps) {
  const byId = new Map(tasks.map((x) => [x.id, x]));
  return (
    <div className="tasks-board" data-testid="task-board">
      {STATUS_ORDER.map((status) => {
        const rows = tasks.filter((x) => x.status === status);
        return (
          <section
            key={status}
            aria-label={t.status[status]}
            data-testid={`board-${status}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const task = byId.get(e.dataTransfer.getData("text/plain"));
              if (task && !task.readOnly && !pending.has(task.id) && task.status !== status) onStatus(task, status);
            }}
          >
            <h3>
              {t.status[status]}
              <small>{rows.length}</small>
            </h3>
            {rows.map((task) => (
              <div key={task.id} className="tasks-board-card" data-testid="board-card" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}>
                <TaskCompletion task={task} pending={pending.has(task.id)} onStatus={onStatus} />
                <button type="button" onClick={() => onOpen(task)}>
                  {task.title}
                </button>
                <small>
                  {task.due ?? t.noDue} · {task.type === "agent" ? t.agent : t.manual}
                  {task.tags.length > 0 ? ` · ${task.tags.map((x) => `#${x}`).join(" ")}` : ""}
                </small>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

/** 月历（原型 TaskCalendar）：按截止日投影；周一为一周第一天。 */
export function TaskCalendar({ tasks, today, onOpen }: { tasks: TaskDto[]; today: string; onOpen(task: TaskDto): void }) {
  const [ym, setYm] = useState(today.slice(0, 7));
  const byDue = groupByDue(tasks);
  const weeks = monthGrid(Number(ym.slice(0, 4)), Number(ym.slice(5)));
  return (
    <div className="tasks-calendar" data-testid="task-calendar">
      <div className="tasks-calendar-head">
        <IconButton icon={ChevronLeft} label={t.calendar.prev} onClick={() => setYm(shiftMonth(ym, -1))} />
        <strong data-testid="calendar-month">{t.calendar.month(Number(ym.slice(0, 4)), Number(ym.slice(5)))}</strong>
        <IconButton icon={ChevronRight} label={t.calendar.next} onClick={() => setYm(shiftMonth(ym, 1))} />
      </div>
      <div className="tasks-calendar-grid" role="grid" aria-label={t.calendar.month(Number(ym.slice(0, 4)), Number(ym.slice(5)))}>
        <div role="row" className="tasks-calendar-row">
          {t.calendar.weekdays.map((d) => (
            <div key={d} role="columnheader" className="tasks-weekday">
              {d}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]?.date} role="row" className="tasks-calendar-row">
            {week.map((c) =>
              c.inMonth ? (
                <div key={c.date} role="gridcell" className="tasks-calendar-cell">
                  <span className="tasks-calendar-date">{Number(c.date.slice(8))}</span>
                  {(byDue.get(c.date) ?? []).map((task) => (
                    <button key={task.id} type="button" className={`tasks-calendar-task${task.status === "completed" ? " is-completed" : ""}`} onClick={() => onOpen(task)}>
                      {task.title}
                    </button>
                  ))}
                </div>
              ) : (
                <div key={c.date} role="gridcell" aria-hidden className="tasks-calendar-cell" />
              ),
            )}
          </div>
        ))}
      </div>
      <p className="tasks-hint">{t.calendar.hint}</p>
    </div>
  );
}
