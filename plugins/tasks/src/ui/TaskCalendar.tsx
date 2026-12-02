import type { TaskDto } from "@huhu/contracts";
import { Button, IconButton } from "@huhu/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { monthGrid, projectCalendar, shiftMonth } from "../shared/calendar.js";
import { t } from "./i18n.js";
import { TaskRow, type RowContext } from "./TaskRows.js";

export function TaskCalendar({ tasks, day, ctx, onDay }: { tasks: readonly TaskDto[]; day: string; ctx: RowContext; onDay(day: string | null): void }) {
  const ym = day.slice(0, 7);
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5));
  const title = t.calendar.month(year, month);
  const byDay = useMemo(() => projectCalendar(tasks, ctx.zone), [tasks, ctx.zone]);
  const selected = byDay.get(day) ?? [];
  return (
    <>
      <div className="tasks-calendar" data-testid="task-calendar">
        <div className="tasks-calendar-head">
          <IconButton icon={ChevronLeft} label={t.calendar.prev} onClick={() => onDay(`${shiftMonth(ym, -1)}-01`)} />
          <strong data-testid="calendar-month" aria-live="polite">
            {title}
          </strong>
          <Button onClick={() => onDay(null)}>回到今天</Button>
          <IconButton icon={ChevronRight} label={t.calendar.next} onClick={() => onDay(`${shiftMonth(ym, 1)}-01`)} />
        </div>
        <table className="tasks-calendar-grid" aria-label={title}>
          <thead>
            <tr>
              {t.calendar.weekdays.map((label) => (
                <th key={label} scope="col" className="tasks-weekday">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthGrid(year, month).map((week) => (
              <tr key={week[0]?.date}>
                {week.map(({ date, inMonth }) => {
                  const rows = byDay.get(date);
                  const due = rows?.some((row) => row.due);
                  const completed = rows?.some((row) => row.completed);
                  return (
                    <td key={date} className="tasks-calendar-cell">
                      {inMonth ? (
                        <button
                          type="button"
                          aria-label={`${date}${due ? " 有截止" : ""}${completed ? " 有完成" : ""}`}
                          aria-pressed={date === day}
                          aria-current={date === ctx.today ? "date" : undefined}
                          data-date={date}
                          onClick={() => onDay(date)}
                        >
                          {Number(date.slice(8))}
                          <span className="tasks-calendar-marks" aria-hidden="true">
                            {due ? <span data-calendar-mark="due">●</span> : null}
                            {completed ? <span data-calendar-mark="completed">✓</span> : null}
                          </span>
                        </button>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="tasks-calendar-day" aria-label={`${day} 的任务`} data-testid="calendar-day">
        <h2>{day}</h2>
        {selected.length ? (
          selected.map(({ task, due, completed }) => (
            <TaskRow
              key={task.id}
              task={task}
              ctx={ctx}
              calendar={
                <>
                  {due ? <span data-calendar-mark="due">● 截止</span> : null}
                  {completed ? <span data-calendar-mark="completed">✓ 完成</span> : null}
                </>
              }
            />
          ))
        ) : (
          <p className="tasks-hint">这一天没有截止或完成的任务。</p>
        )}
      </section>
    </>
  );
}
