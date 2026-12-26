import type { CalendarDate } from "@internationalized/date";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarMonthPicker,
} from "react-aria-components";

export function MonthButton({ direction }: { direction: "previous" | "next" }) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Button slot={direction} data-control-hit-box="" className="hu-date-icon">
      <Icon size={16} aria-hidden />
    </Button>
  );
}

export function CalendarNavigation({ language }: { language: string }) {
  const formatMonth = new Intl.DateTimeFormat(language, { year: "numeric", month: "long", timeZone: "UTC" });
  return (
    <header className="hu-date-navigation">
      <MonthButton direction="previous" />
      <CalendarMonthPicker>
        {({ "aria-label": label, value, onChange, items }) => (
          <select
            aria-label={label}
            className="hu-date-month-picker"
            value={value}
            onChange={(event) => onChange(event.currentTarget.value)}
          >
            {items.map(({ id, date }) => (
              <option key={id} value={id}>
                {formatMonth.format(date.toDate("UTC"))}
              </option>
            ))}
          </select>
        )}
      </CalendarMonthPicker>
      <MonthButton direction="next" />
    </header>
  );
}

export function MonthGrid({ offset = 0, currentDay }: { offset?: number; currentDay: CalendarDate }) {
  return (
    <div className="hu-calendar-scroll">
      <CalendarGrid className="hu-date-grid" weekdayStyle="short" offset={{ months: offset }}>
        <CalendarGridHeader>{(day) => <CalendarHeaderCell>{day}</CalendarHeaderCell>}</CalendarGridHeader>
        <CalendarGridBody>
          {(date) => (
            <CalendarCell
              className="hu-date-day"
              date={date}
              data-calendar-date={date.toString()}
              data-current-day={date.compare(currentDay) === 0 || undefined}
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </div>
  );
}
