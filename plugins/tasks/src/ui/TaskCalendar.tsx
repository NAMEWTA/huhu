import { ContentButton } from "@huhu/ui/controls";
import type { TaskDto } from "@huhu/contracts";
import { Button, IconButton, controlMotion } from "@huhu/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { addCalendarDays } from "../shared/categories.js";
import { compareTaskOrder } from "../shared/folders.js";
import { monthGrid, projectCalendar, shiftMonth } from "../shared/calendar.js";
import { t } from "./i18n.js";
import { TaskGroup, TaskRow, type RowContext } from "./TaskRows.js";
import { folderBadgeLabels } from "./TaskBadges.js";

const arrowDays = new Map<string, number>([
  ["ArrowLeft", -1],
  ["ArrowRight", 1],
  ["ArrowUp", -7],
  ["ArrowDown", 7],
]);

export function TaskCalendar({
  tasks,
  day,
  ctx,
  onDay,
}: {
  tasks: readonly TaskDto[];
  day: string;
  ctx: RowContext;
  onDay(day: string | null): void;
}) {
  const ym = day.slice(0, 7);
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5));
  const title = t.calendar.month(year, month);
  const byDay = useMemo(() => projectCalendar(tasks, ctx.zone), [tasks, ctx.zone]);
  const selected = useMemo(
    () => [...(byDay.get(day) ?? [])].sort((a, b) => compareTaskOrder(a.task, b.task)),
    [byDay, day],
  );
  const grid = useRef<HTMLTableElement>(null);
  const keyboardDay = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (keyboardDay.current === day) grid.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    keyboardDay.current = null;
  }, [day]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.nativeEvent.isComposing) return;
    const offset = arrowDays.get(event.key);
    if (offset === undefined) return;
    event.preventDefault();
    const next = addCalendarDays(date, offset);
    keyboardDay.current = next;
    onDay(next);
  }
  const rowContext = {
    ...ctx,
    folderBadges: {
      ...ctx.folderBadges,
      labels: folderBadgeLabels(
        selected.map(({ task }) => task),
        ctx.folderBadges.foldersById,
      ),
    },
  };
  const [foldedDays, setFoldedDays] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <>
      <div className="tasks-calendar" data-testid="task-calendar">
        <div className="tasks-calendar-head">
          <IconButton
            data-control-hit-box=""
            icon={ChevronLeft}
            label={t.calendar.prev}
            onClick={() => onDay(`${shiftMonth(ym, -1)}-01`)}
          />
          <strong data-testid="calendar-month" aria-live="polite">
            {title}
          </strong>
          <span className="tasks-calendar-today">
            <Button data-control-hit-box="" variant="ghost" onClick={() => onDay(null)}>
              今天
            </Button>
          </span>
          <IconButton
            data-control-hit-box=""
            icon={ChevronRight}
            label={t.calendar.next}
            onClick={() => onDay(`${shiftMonth(ym, 1)}-01`)}
          />
        </div>
        <table ref={grid} className="tasks-calendar-grid" aria-label={title}>
          <thead>
            <tr>
              {t.calendar.weekdays.map((label) => (
                <th key={label} scope="col" className="tasks-weekday">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody key={ym} className={controlMotion.fadeIn}>
            {monthGrid(year, month).map((week) => (
              <tr key={week[0]?.date}>
                {week.map(({ date, inMonth }) => {
                  const rows = byDay.get(date);
                  const due = rows?.some((row) => row.due);
                  const completed = rows?.some((row) => row.completed);
                  return (
                    <td key={date} className="tasks-calendar-cell">
                      {inMonth ? (
                        <ContentButton
                          variant="calendar-day"
                          aria-label={`${date}${due ? " 有截止" : ""}${completed ? " 有完成" : ""}`}
                          aria-pressed={date === day}
                          aria-current={date === ctx.today ? "date" : undefined}
                          data-date={date}
                          tabIndex={date === day ? 0 : -1}
                          onKeyDown={(event) => navigate(event, date)}
                          onClick={() => onDay(date)}
                        >
                          {Number(date.slice(8))}
                          <span className="tasks-calendar-dots" aria-hidden="true">
                            {due ? <span data-calendar-mark="due" /> : null}
                            {completed ? <span data-calendar-mark="completed" /> : null}
                          </span>
                        </ContentButton>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tasks-calendar-results" data-testid="calendar-day">
        {selected.length ? (
          <TaskGroup
            id={`cal-${day}`}
            label={day}
            count={selected.length}
            collapsed={foldedDays.has(day)}
            onToggle={() =>
              setFoldedDays((current) => {
                const next = new Set(current);
                if (!next.delete(day)) next.add(day);
                return next;
              })
            }
          >
            {selected.map(({ task, due, completed }) => (
              <TaskRow
                key={task.id}
                task={task}
                ctx={rowContext}
                calendar={
                  <>
                    {due ? <span data-calendar-mark="due">截止</span> : null}
                    {completed ? <span data-calendar-mark="completed">完成</span> : null}
                  </>
                }
              />
            ))}
          </TaskGroup>
        ) : (
          <div className="tasks-empty">
            <p>{day} 没有截止或完成的任务。</p>
          </div>
        )}
      </div>
    </>
  );
}
