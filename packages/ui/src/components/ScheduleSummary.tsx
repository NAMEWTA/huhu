import { useId, useState } from "react";
import { formatVaultInstant, isValidVaultTimeZone } from "@huhu/contracts/vault-time";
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

interface ScheduledInstantFieldProps {
  label: string;
  value: string | null;
  timeZone: string | null;
  onChange(value: string | null): void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
}

export function ScheduledInstantField({
  label,
  value,
  timeZone,
  onChange,
  disabled = false,
  required = true,
  error,
}: ScheduledInstantFieldProps) {
  const [unresolved, setUnresolved] = useState(false);
  const errorId = useId();
  return (
    <>
      <DateTimeField
        label={label}
        showLabel
        required={required}
        disabled={disabled}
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
      {isValidVaultTimeZone(timeZone) && !unresolved && (
        <ScheduleSummary
          summary={value ? `一次性 · ${formatVaultInstant(value, timeZone, { includeYear: true })}` : "未设置"}
        />
      )}
    </>
  );
}
