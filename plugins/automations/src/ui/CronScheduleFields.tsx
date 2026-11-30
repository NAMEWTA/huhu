import { ClockField, Field, ScheduleSummary, Select, isScheduleTimeZone } from "@huhu/ui";
import { useId } from "react";
import { intervalMinutes, maxIntervalMinutes, validateSchedule } from "../shared/cron.js";
import { cronFor, describeCron, weekdays, type CronScheduleDraft, type PresetId } from "./cron-presets.js";
import { t } from "./i18n.js";

type ScheduleProblem = { field: "minutes" | "time" | "weekdays" | "cron" | "zone"; message: string };

export function cronScheduleProblem(value: CronScheduleDraft): ScheduleProblem | null {
  const expression = cronFor(value);
  if (!expression) {
    if (value.preset === "minutes") return { field: "minutes", message: `请输入 1 至 ${maxIntervalMinutes} 之间的整数分钟。` };
    if (value.preset === "custom") return { field: "cron", message: t.cronRequired };
    if (!value.time || value.days.length > 0 || value.preset === "daily") return { field: "time", message: t.timeRequired };
    return { field: "weekdays", message: "请选择至少一个执行日。" };
  }
  if (!value.zone.trim()) return { field: "zone", message: "请输入规则的时区。" };
  if (!isScheduleTimeZone(value.zone)) return { field: "zone", message: t.zoneInvalid };
  if (value.preset === "custom" && intervalMinutes(expression) !== null) return { field: "cron", message: t.cronInvalid };
  try {
    validateSchedule(expression, value.zone.trim());
  } catch {
    return { field: "cron", message: t.cronInvalid };
  }
  return null;
}

const presets: Record<PresetId, string> = {
  minutes: "每 N 分钟",
  daily: "每天",
  weekly: "每周指定日",
  custom: "自定义 cron",
};

const orderedDays = [1, 2, 3, 4, 5, 6, 0] as const;

export function CronScheduleFields({ value, onChange, problem, disabled }: { value: CronScheduleDraft; onChange(next: CronScheduleDraft): void; problem: ScheduleProblem | null; disabled: boolean }) {
  const id = useId();
  const errorId = `${id}-error`;
  const expression = cronFor(value);
  const set = (patch: Partial<CronScheduleDraft>) => onChange({ ...value, ...patch });
  const issue = (field: ScheduleProblem["field"]) => (problem?.field === field ? { "aria-invalid": true as const, "aria-describedby": errorId } : {});
  const feedback = (field: ScheduleProblem["field"]) =>
    problem?.field === field ? (
      <p id={errorId} role="alert" className="hu-field-error" data-testid="rule-trigger-error">
        {problem.message}
      </p>
    ) : null;

  return (
    <>
      <Field label={t.frequency} htmlFor={`${id}-preset`}>
        <Select
          id={`${id}-preset`}
          data-testid="rule-preset"
          value={value.preset}
          disabled={disabled}
          onChange={(event) => {
            const preset = event.target.value as PresetId;
            set({ preset, ...(preset === "custom" && expression && intervalMinutes(expression) === null && { custom: expression }) });
          }}
        >
          {Object.entries(presets).map(([preset, label]) => (
            <option value={preset} key={preset}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {value.preset === "minutes" ? (
        <Field label="间隔（分钟）" htmlFor={`${id}-minutes`}>
          <input
            type="number"
            id={`${id}-minutes`}
            min={1}
            max={maxIntervalMinutes}
            step={1}
            value={Number.isFinite(value.minutes) ? value.minutes : ""}
            disabled={disabled}
            {...issue("minutes")}
            onChange={(event) => set({ minutes: event.currentTarget.valueAsNumber })}
          />
          {feedback("minutes")}
        </Field>
      ) : null}
      {value.preset === "daily" || value.preset === "weekly" ? (
        <div>
          <ClockField label={t.timeOfDay} showLabel disabled={disabled} value={value.time || null} {...issue("time")} onChange={(time) => set({ time: time ?? "" })} />
          {feedback("time")}
        </div>
      ) : null}
      {value.preset === "weekly" ? (
        <fieldset className="automations-plan-weekdays" {...issue("weekdays")}>
          <legend>执行星期</legend>
          {orderedDays.map((day) => (
            <label key={day}>
              <input type="checkbox" checked={value.days.includes(day)} disabled={disabled} onChange={() => set({ days: value.days.includes(day) ? value.days.filter((item) => item !== day) : [...value.days, day] })} />
              {weekdays[day]}
            </label>
          ))}
          {feedback("weekdays")}
        </fieldset>
      ) : null}
      {value.preset === "custom" ? (
        <Field label={t.ruleCron} htmlFor={`${id}-cron`} description="5 段：分 时 日 月 周">
          <input id={`${id}-cron`} data-testid="rule-cron" value={value.custom} disabled={disabled} {...issue("cron")} onChange={(event) => set({ custom: event.target.value })} />
          {feedback("cron")}
        </Field>
      ) : (
        feedback("cron")
      )}
      <ScheduleSummary
        summary={expression && value.zone.trim() ? describeCron(expression, value.zone.trim()) : "请选择激活时间"}
        timeZone={value.zone}
        onTimeZoneChange={(zone) => set({ zone })}
        disabled={disabled}
        {...(problem?.field === "zone" && { error: problem.message, errorTestId: "rule-trigger-error" })}
      />
    </>
  );
}
