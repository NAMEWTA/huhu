import type { TaskDto } from "@huhu/contracts";
import { IconButton } from "@huhu/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { groupByDue, monthGrid, shiftMonth } from "../shared/calendar.js";
import { t } from "./i18n.js";

/** 月历入口：按截止日投影，周一为一周第一天。nx08 在这里接管选日、完成日标记与快速添加。 */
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
