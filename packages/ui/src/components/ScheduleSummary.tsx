import { useId } from "react";
import { DateTimeField } from "./DateFields.js";
import { Field } from "./ui.js";

interface ScheduleSummaryProps {
  summary: string;
  timeZone?: string;
  onTimeZoneChange?(zone: string): void;
  disabled?: boolean;
  error?: string;
  errorTestId?: string;
}

export function ScheduleSummary({ summary, timeZone, onTimeZoneChange, disabled, error, errorTestId }: ScheduleSummaryProps) {
  const zoneId = useId();
  return (
    <div className="hu-schedule-summary">
      <p role="status" data-testid="schedule-summary">
        {summary}
      </p>
      {onTimeZoneChange ? (
        <details className="hu-schedule-zone">
          <summary>修改时区</summary>
          <Field label="时区" htmlFor={zoneId}>
            <input id={zoneId} disabled={disabled} value={timeZone ?? ""} aria-invalid={error ? true : undefined} aria-describedby={error ? `${zoneId}-error` : undefined} onChange={(event) => onTimeZoneChange(event.currentTarget.value)} />
          </Field>
        </details>
      ) : null}
      {error ? (
        <p id={`${zoneId}-error`} role="alert" className="hu-field-error" data-testid={errorTestId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function describeScheduledInstant(value: string | null, timeZone: string): string {
  if (!value) return "请选择触发时刻";
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return "时刻无效";
  try {
    const formatted = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone }).format(instant);
    return `一次性 · ${formatted}（${timeZone}）`;
  } catch (failure) {
    if (!(failure instanceof RangeError)) throw failure;
    return "请填写有效时区";
  }
}

export function isScheduleTimeZone(zone: string): boolean {
  if (!zone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone.trim() });
    return true;
  } catch (failure) {
    if (!(failure instanceof RangeError)) throw failure;
    return false;
  }
}

interface ScheduledInstantFieldProps {
  label: string;
  value: string | null;
  timeZone: string | null;
  onChange(value: string | null): void;
  onTimeZoneChange(zone: string): void;
  disabled?: boolean;
  error?: string;
}

export function ScheduledInstantField({ label, value, timeZone, onChange, onTimeZoneChange, disabled = false, error }: ScheduledInstantFieldProps) {
  const zone = timeZone?.trim() ?? "";
  const zoneValid = isScheduleTimeZone(zone);
  const errorId = useId();
  return (
    <>
      <DateTimeField
        label={label}
        showLabel
        required
        disabled={disabled || !zoneValid}
        field={{ kind: "instant", value }}
        timeZone={zoneValid ? zone : null}
        {...(error && { "aria-describedby": errorId })}
        onChange={(field) => {
          if (field.kind === "instant") onChange(field.value);
        }}
      />
      {error ? (
        <p id={errorId} role="alert" className="hu-field-error">
          {error}
        </p>
      ) : null}
      <ScheduleSummary
        summary={timeZone === null ? "正在读取工作台时区…" : describeScheduledInstant(value, zone)}
        timeZone={timeZone ?? ""}
        onTimeZoneChange={onTimeZoneChange}
        disabled={disabled}
        {...(timeZone !== null && !zoneValid && { error: "请输入有效的时区。" })}
      />
    </>
  );
}
