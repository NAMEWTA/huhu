import { useId, useState } from "react";
import { DateTimeField } from "./DateFields.js";

export function ScheduleSummary({ summary }: { summary: string }) {
  return (
    <div className="hu-schedule-summary">
      <p role="status" data-testid="schedule-summary">
        {summary}
      </p>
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

interface ScheduledInstantFieldProps {
  label: string;
  value: string | null;
  timeZone: string | null;
  onChange(value: string | null): void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
}

export function ScheduledInstantField({ label, value, timeZone, onChange, disabled = false, required = true, error }: ScheduledInstantFieldProps) {
  const [unresolved, setUnresolved] = useState(false);
  const errorId = useId();
  return (
    <>
      <DateTimeField
        label={label}
        showLabel
        required={required}
        disabled={disabled || !timeZone}
        field={{ kind: "instant", value }}
        timeZone={timeZone}
        onUnresolvedChange={setUnresolved}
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
      {timeZone && !unresolved ? (
        <>
          <ScheduleSummary summary={describeScheduledInstant(value, timeZone)} />
          {value ? (
            <p className="muted">
              下次触发 · <time dateTime={value}>{new Intl.DateTimeFormat("zh-CN", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }).format(new Date(value))} UTC</time>
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}
