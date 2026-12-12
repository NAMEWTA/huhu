import { getLocalTimeZone, parseTime, type Time, toCalendarDateTime, toTime, today, type CalendarDate, type CalendarDateTime } from "@internationalized/date";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Button,
  ButtonContext,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarHeading,
  CalendarMonthPicker,
  DateInput as AriaDateInput,
  DatePicker as AriaDatePicker,
  DateRangePicker as AriaDateRangePicker,
  DateSegment,
  Dialog,
  FieldError,
  Group,
  GroupContext,
  I18nProvider,
  Label,
  LabelContext,
  Radio,
  RadioGroup,
  RangeCalendar,
  Text,
  TextContext,
  TimeField as AriaTimeField,
} from "react-aria-components";
import { readHostDate, readHostDateTime, resolveWallTime, writeHostDateTime, type HostDateTime, type Occurrence } from "./date-values.js";
import { AnchoredPopover } from "./AnchoredPopover.js";

interface DateControlProps {
  id?: string;
  label: string;
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  isInvalid?: boolean;
  clearable?: boolean;
  showLabel?: boolean;
  "aria-describedby"?: string;
  "data-testid"?: string;
}

/** Opens the field's own calendar from a separate control in the same surface. */
export interface DateCalendarControl {
  anchor: HTMLElement | null;
  open: boolean;
  onOpenChange(open: boolean): void;
  onClosed?(): void;
}

function useCalendarOpen(control: DateCalendarControl | undefined) {
  const [open, setOpen] = useState(false);
  const controlled = control !== undefined;
  useLayoutEffect(() => {
    if (controlled) setOpen(false);
  }, [controlled]);
  return { isOpen: control?.open ?? open, onOpenChange: control?.onOpenChange ?? setOpen };
}

function locale() {
  return globalThis.document?.documentElement.lang || "zh-CN";
}

function dateLabels(language: string, label: string) {
  return language.startsWith("en")
    ? {
        open: `Choose ${label}`,
        clearField: `Clear ${label}`,
        today: "Today",
        clear: "Clear",
        time: "Time",
        overlap: "This time occurs twice",
        earlier: "Earlier",
        later: "Later",
        gap: "This time does not exist in this time zone. Choose another time.",
        done: "Done",
      }
    : { open: `选择${label}`, clearField: `清除${label}`, today: "今天", clear: "清除", time: "时刻", overlap: "该时刻出现两次", earlier: "较早", later: "较晚", gap: "此时区没有这个时间（夏令时跳过了该时刻），请另选时间。", done: "完成" };
}

function Segments({ slot }: { slot?: "start" | "end" }) {
  return (
    <AriaDateInput className="hu-date-segments" {...(slot && { slot })}>
      {(segment) =>
        segment.type === "literal" ? (
          <span className="hu-date-segment" data-segment="literal" data-type="literal" aria-hidden="true">
            {segment.text}
          </span>
        ) : (
          <DateSegment className="hu-date-segment" segment={segment} data-segment={segment.type} />
        )
      }
    </AriaDateInput>
  );
}

function CalendarTrigger({ label }: { label: string }) {
  const id = useId();
  return (
    <Button id={id} aria-label={label} aria-labelledby={id} data-control-hit-box="" className="hu-date-icon" data-date-trigger="">
      <CalendarDays size={16} aria-hidden />
    </Button>
  );
}

function ClearDate({ label, anchor, onClear }: { label: string; anchor: RefObject<HTMLDivElement | null>; onClear(): void }) {
  return (
    <Button
      slot={null}
      aria-label={label}
      data-control-hit-box=""
      className="hu-date-icon"
      onPress={() => {
        anchor.current?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus();
        onClear();
      }}
    >
      <X size={15} aria-hidden />
    </Button>
  );
}

function CalendarDialog({ open, label, children }: { open: boolean; label: string; children: ReactNode }) {
  // An interrupted exit keeps the old grid mounted. Each opening starts from
  // the field's committed date, even when the previous grid is still present.
  const [session, setSession] = useState({ open, key: 0 });
  if (open !== session.open) setSession({ open, key: open ? session.key + 1 : session.key });
  return (
    <Dialog key={session.key} className="hu-date-popup" aria-label={label} aria-labelledby="">
      {children}
    </Dialog>
  );
}

function CalendarPopover({
  anchor,
  control,
  open,
  onOpenChange,
  label,
  align = "end",
  children,
}: {
  anchor: RefObject<HTMLDivElement | null>;
  control?: DateCalendarControl | undefined;
  open: boolean;
  onOpenChange(open: boolean): void;
  label: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const group = anchor.current;
  const trigger = group?.querySelector<HTMLElement>("[data-date-trigger]") ?? null;
  return (
    <AnchoredPopover
      anchor={control ? control.anchor : group}
      open={open}
      onOpenChange={onOpenChange}
      returnFocus={control ? control.anchor : trigger}
      {...(control?.onClosed && { onClosed: control.onClosed })}
      variant="calendar"
      align={align}
      autoFocus={false}
    >
      <GroupContext.Provider value={null}>
        <ButtonContext.Provider value={null}>
          <LabelContext.Provider value={null}>
            <TextContext.Provider value={null}>
              <CalendarDialog open={open} label={label}>
                {children}
              </CalendarDialog>
            </TextContext.Provider>
          </LabelContext.Provider>
        </ButtonContext.Provider>
      </GroupContext.Provider>
    </AnchoredPopover>
  );
}

function MonthButton({ direction }: { direction: "previous" | "next" }) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Button slot={direction} data-control-hit-box="" className="hu-date-icon">
      <Icon size={16} aria-hidden />
    </Button>
  );
}

function CalendarNavigation({ language }: { language: string }) {
  const formatMonth = new Intl.DateTimeFormat(language, { year: "numeric", month: "long", timeZone: "UTC" });
  return (
    <header className="hu-date-navigation">
      <MonthButton direction="previous" />
      <CalendarMonthPicker>
        {({ "aria-label": label, value, onChange, items }) => (
          <select aria-label={label} className="hu-date-month-picker" value={value} onChange={(event) => onChange(event.currentTarget.value)}>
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

function MonthGrid({ offset = 0, currentDay }: { offset?: number; currentDay: CalendarDate }) {
  return (
    <div className="hu-calendar-scroll">
      <CalendarGrid className="hu-date-grid" weekdayStyle="short" offset={{ months: offset }}>
        <CalendarGridHeader>{(day) => <CalendarHeaderCell>{day}</CalendarHeaderCell>}</CalendarGridHeader>
        <CalendarGridBody>{(date) => <CalendarCell className="hu-date-day" date={date} data-calendar-date={date.toString()} data-current-day={date.compare(currentDay) === 0 || undefined} />}</CalendarGridBody>
      </CalendarGrid>
    </div>
  );
}

interface CalendarDateFieldProps extends DateControlProps {
  calendar?: DateCalendarControl | undefined;
  value?: string | null;
  defaultValue?: string | undefined;
  timeZone?: string;
  onChange?(value: string | null): void;
}

export function CalendarDateField({ label, showLabel, disabled, readOnly, required, clearable = !required, value, defaultValue, timeZone, onChange, calendar, ...props }: CalendarDateFieldProps) {
  const calendarOpen = useCalendarOpen(calendar);
  const language = locale();
  const labels = dateLabels(language, label);
  const anchor = useRef<HTMLDivElement>(null);
  const canClear = clearable && !disabled && !readOnly;
  const currentDay = today(timeZone ?? getLocalTimeZone());
  return (
    <I18nProvider locale={language}>
      <AriaDatePicker
        {...props}
        {...(showLabel ? {} : { "aria-label": label })}
        {...(value !== undefined && { value: readHostDate(value) })}
        {...(defaultValue && { defaultValue: readHostDate(defaultValue) })}
        {...calendarOpen}
        className="hu-date-control"
        granularity="day"
        {...(language.startsWith("zh") && { firstDayOfWeek: "mon" as const })}
        placeholderValue={currentDay}
        isDisabled={disabled ?? false}
        isReadOnly={readOnly ?? false}
        isRequired={required ?? false}
        onChange={(next) => onChange?.(next?.toString() ?? null)}
      >
        {({ state, isOpen }) => (
          <>
            {showLabel && <Label className="hu-field-label">{label}</Label>}
            <Group ref={anchor} className="hu-date-box">
              <Segments />
              {canClear && state.value && <ClearDate label={labels.clearField} anchor={anchor} onClear={() => state.setValue(null)} />}
              <CalendarTrigger label={labels.open} />
            </Group>
            <FieldError className="hu-field-error" />
            <CalendarPopover anchor={anchor} control={calendar} open={isOpen} onOpenChange={(next) => state.setOpen(next)} label={labels.open}>
              <Calendar className="hu-date-calendar">
                <CalendarNavigation language={language} />
                <MonthGrid currentDay={currentDay} />
              </Calendar>
              <div className="hu-date-actions">
                {canClear && (
                  <Button
                    data-control-hit-box=""
                    className="hu-btn"
                    isDisabled={!state.value}
                    onPress={() => {
                      state.setValue(null);
                      state.setOpen(false);
                    }}
                  >
                    {labels.clear}
                  </Button>
                )}
                <Button data-control-hit-box="" className="hu-btn" onPress={() => state.setDateValue(currentDay)}>
                  {labels.today}
                </Button>
              </div>
            </CalendarPopover>
          </>
        )}
      </AriaDatePicker>
    </I18nProvider>
  );
}

interface DateTimeFieldProps extends DateControlProps {
  calendar?: DateCalendarControl | undefined;
  field: HostDateTime;
  timeZone?: string | null;
  onChange(field: HostDateTime): void;
  onUnresolvedChange?(value: boolean): void;
}

export function DateTimeField({ label, showLabel, disabled, readOnly, required, clearable = !required, field, timeZone, onChange, onUnresolvedChange, calendar, ...props }: DateTimeFieldProps) {
  const calendarOpen = useCalendarOpen(calendar);
  const language = locale();
  const labels = dateLabels(language, label);
  const anchor = useRef<HTMLDivElement>(null);
  const [lastZone, setLastZone] = useState(timeZone ?? null);
  if (timeZone && timeZone !== lastZone) setLastZone(timeZone);
  const zone = field.kind === "local-date-time" ? field.zone : timeZone === null ? (lastZone ?? "UTC") : (timeZone ?? getLocalTimeZone());
  const source = JSON.stringify(field);
  const [draft, setDraft] = useState<{ source: string; wall: CalendarDateTime } | null>(null);
  const saved = readHostDateTime(field, zone);
  const pending = draft?.source === source ? draft.wall : null;
  if (draft && !pending) setDraft(null);
  const wall = pending ?? (timeZone === null && !lastZone ? null : saved.wall);
  const occurrence = pending ? undefined : saved.occurrence;
  const resolved = wall ? resolveWallTime(wall, zone) : null;
  const overlap = resolved?.kind === "overlap" ? resolved : null;
  const unresolved = pending !== null;
  useLayoutEffect(() => onUnresolvedChange?.(unresolved), [onUnresolvedChange, unresolved]);
  const error = resolved?.kind === "gap" ? labels.gap : overlap && !occurrence ? labels.overlap : pending && resolved ? (language.startsWith("en") ? "Confirm the time in the current time zone." : "请确认当前时区的时间。") : undefined;
  const currentDay = today(zone);
  const canClear = clearable && !disabled && !readOnly;

  function commit(next: CalendarDateTime | null, choice?: Occurrence) {
    const updated = writeHostDateTime(field, next, zone, choice);
    setDraft(next && !updated ? { source, wall: next } : null);
    if (updated && updated !== field) onChange(updated);
  }

  return (
    <I18nProvider locale={language}>
      <AriaDatePicker
        {...props}
        {...(showLabel ? {} : { "aria-label": label })}
        {...calendarOpen}
        className="hu-date-control"
        value={wall}
        placeholderValue={toCalendarDateTime(currentDay)}
        granularity="minute"
        hourCycle={24}
        {...(language.startsWith("zh") && { firstDayOfWeek: "mon" as const })}
        shouldCloseOnSelect={false}
        isDisabled={disabled || timeZone === null}
        isReadOnly={readOnly ?? false}
        isRequired={required ?? false}
        {...(error && { isInvalid: true })}
        validate={() => error ?? true}
        onChange={(next) => commit(next, next && wall?.compare(next) === 0 ? occurrence : undefined)}
      >
        {({ state, isOpen }) => (
          <>
            {showLabel && <Label className="hu-field-label">{label}</Label>}
            <Group ref={anchor} className="hu-date-box">
              <Segments />
              {canClear && wall && <ClearDate label={labels.clearField} anchor={anchor} onClear={() => commit(null)} />}
              <CalendarTrigger label={labels.open} />
            </Group>
            <Text slot="description" className="hu-date-description">
              {timeZone === null ? (language.startsWith("en") ? "Workbench time zone is unavailable." : "工作台时区不可用。") : zone}
              {overlap && occurrence ? ` · ${labels.overlap} · ${labels[occurrence]} (${formatOffset(overlap[occurrence].offset)})` : ""}
            </Text>
            <FieldError className="hu-field-error">{error ? <span role="alert">{error}</span> : undefined}</FieldError>
            <CalendarPopover anchor={anchor} control={calendar} open={isOpen} onOpenChange={(next) => state.setOpen(next)} label={labels.open}>
              <Calendar className="hu-date-calendar">
                <CalendarNavigation language={language} />
                <MonthGrid currentDay={currentDay} />
              </Calendar>
              <AriaTimeField
                aria-label={labels.time}
                className="hu-date-box"
                hourCycle={24}
                value={state.timeValue && ("day" in state.timeValue ? toTime(state.timeValue) : state.timeValue)}
                onChange={(next) => {
                  if (next) state.setTimeValue(next);
                }}
                validationBehavior="aria"
              >
                <Segments />
              </AriaTimeField>
              {overlap && (
                <RadioGroup aria-label={labels.overlap} className="hu-date-occurrences" value={occurrence ?? null} onChange={(choice) => commit(wall, choice === "later" ? "later" : "earlier")}>
                  <Radio value="earlier">
                    {labels.earlier} · {formatOffset(overlap.earlier.offset)}
                  </Radio>
                  <Radio value="later">
                    {labels.later} · {formatOffset(overlap.later.offset)}
                  </Radio>
                </RadioGroup>
              )}
              {resolved?.kind === "gap" && <span className="hu-field-error">{labels.gap}</span>}
              <div className="hu-date-actions">
                {canClear && (
                  <Button
                    data-control-hit-box=""
                    className="hu-btn"
                    isDisabled={!wall}
                    onPress={() => {
                      commit(null);
                      state.setOpen(false);
                    }}
                  >
                    {labels.clear}
                  </Button>
                )}
                <Button data-control-hit-box="" className="hu-btn" onPress={() => state.setDateValue(currentDay)}>
                  {labels.today}
                </Button>
                <Button
                  data-control-hit-box=""
                  className="hu-btn"
                  onPress={() => {
                    if (pending && resolved?.kind === "unique") commit(pending);
                    state.setOpen(false);
                  }}
                >
                  {labels.done}
                </Button>
              </div>
            </CalendarPopover>
          </>
        )}
      </AriaDatePicker>
    </I18nProvider>
  );
}

function formatOffset(offset: number) {
  const minutes = Math.abs(offset) / 60_000;
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return `UTC${offset < 0 ? "-" : "+"}${hours}:${String(Math.floor(minutes % 60)).padStart(2, "0")}`;
}

interface ClockFieldProps extends DateControlProps {
  value: string | null;
  onChange(value: string | null): void;
}

export function ClockField({ label, disabled, readOnly, required, clearable = !required, showLabel, value, onChange, ...props }: ClockFieldProps) {
  const language = locale();
  const anchor = useRef<HTMLDivElement>(null);
  const labels = dateLabels(language, label);
  return (
    <I18nProvider locale={language}>
      <AriaTimeField
        {...props}
        {...(showLabel ? {} : { "aria-label": label })}
        className="hu-date-control"
        ref={anchor}
        value={value ? parseTime(value) : null}
        hourCycle={24}
        isDisabled={disabled ?? false}
        isReadOnly={readOnly ?? false}
        isRequired={required ?? false}
        onChange={(next: Time | null) => onChange(next?.toString().slice(0, 5) ?? null)}
      >
        {showLabel && <Label className="hu-field-label">{label}</Label>}
        <div className="hu-date-box">
          <Segments />
          {clearable && !disabled && !readOnly && value && <ClearDate label={labels.clearField} anchor={anchor} onClear={() => onChange(null)} />}
        </div>
        <FieldError className="hu-field-error" />
      </AriaTimeField>
    </I18nProvider>
  );
}

export interface DateRange {
  from: string;
  to: string;
}

interface CalendarDateRangeFieldProps extends Omit<DateControlProps, "name"> {
  value: DateRange | null;
  timeZone?: string;
  presets?: readonly { label: string; value: DateRange }[];
  onChange(value: DateRange | null): void;
}

export function CalendarDateRangeField({ label, value, disabled, readOnly, required, clearable = !required, showLabel, timeZone, presets = [], onChange, ...props }: CalendarDateRangeFieldProps) {
  const language = locale();
  const labels = dateLabels(language, label);
  const anchor = useRef<HTMLDivElement>(null);
  const selected = value && { start: readHostDate(value.from)!, end: readHostDate(value.to)! };
  const currentDay = today(timeZone ?? getLocalTimeZone());

  function update(range: { start: CalendarDate; end: CalendarDate } | null) {
    onChange(range && { from: range.start.toString(), to: range.end.toString() });
  }

  return (
    <I18nProvider locale={language}>
      <AriaDateRangePicker
        {...props}
        {...(showLabel ? {} : { "aria-label": label })}
        className="hu-date-control"
        value={selected}
        placeholderValue={currentDay}
        {...(language.startsWith("zh") && { firstDayOfWeek: "mon" as const })}
        isDisabled={disabled ?? false}
        isReadOnly={readOnly ?? false}
        isRequired={required ?? false}
        onChange={update}
      >
        {({ state, isOpen }) => (
          <>
            {showLabel && <Label className="hu-field-label">{label}</Label>}
            <Group ref={anchor} className="hu-date-box">
              <Segments slot="start" />
              <span aria-hidden>–</span>
              <Segments slot="end" />
              <CalendarTrigger label={labels.open} />
            </Group>
            <FieldError className="hu-field-error" />
            {/* 双月弹层远宽于触发器，向右展开（start 对齐），不向左压住侧栏；空间不足时翻转并限界。 */}
            <CalendarPopover anchor={anchor} open={isOpen} onOpenChange={(next) => state.setOpen(next)} label={labels.open} align="start">
              <div className="hu-date-range-layout">
                {presets.length > 0 && (
                  <div className="hu-date-presets">
                    {presets.map((preset) => (
                      <Button
                        key={preset.label}
                        data-control-hit-box=""
                        className="hu-btn hu-btn-ghost"
                        onPress={() => {
                          onChange(preset.value);
                          state.setOpen(false);
                        }}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                )}
                <RangeCalendar visibleDuration={{ months: 2 }} pageBehavior="single" className="hu-date-months">
                  <section>
                    <header className="hu-date-navigation">
                      <MonthButton direction="previous" />
                      <CalendarHeading />
                    </header>
                    <MonthGrid currentDay={currentDay} />
                  </section>
                  <section>
                    <header className="hu-date-navigation">
                      <CalendarHeading offset={{ months: 1 }} />
                      <MonthButton direction="next" />
                    </header>
                    <MonthGrid offset={1} currentDay={currentDay} />
                  </section>
                </RangeCalendar>
              </div>
              <div className="hu-date-actions">
                {clearable && !disabled && !readOnly && (
                  <Button
                    data-control-hit-box=""
                    className="hu-btn"
                    isDisabled={!selected}
                    onPress={() => {
                      state.setValue(null);
                      state.setOpen(false);
                    }}
                  >
                    {labels.clear}
                  </Button>
                )}
                <Button
                  data-control-hit-box=""
                  className="hu-btn"
                  onPress={() => {
                    state.setValue({ start: currentDay, end: currentDay });
                    state.setOpen(false);
                  }}
                >
                  {labels.today}
                </Button>
              </div>
            </CalendarPopover>
          </>
        )}
      </AriaDateRangePicker>
    </I18nProvider>
  );
}
