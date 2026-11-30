import { intervalMinutes, isIntervalMinutes } from "../shared/cron.js";

/** Familiar schedules that can be represented by a single five-field cron expression. */
export const minuteIntervals = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60, 120, 180, 240, 360, 480, 720] as const;
export type PresetId = "minutes" | "daily" | "weekly" | "custom";
export const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export interface CronScheduleDraft {
  preset: PresetId;
  minutes: number;
  time: string;
  days: readonly number[];
  custom: string;
  zone: string;
}

const workdays = [1, 2, 3, 4, 5] as const;
const isCronInterval = (value: number) => minuteIntervals.some((minutes) => minutes === value);

export function scheduleDraft(cron: string, zone: string): CronScheduleDraft {
  const custom = cron.trim();
  const initial: CronScheduleDraft = { preset: "custom", minutes: 5, time: "09:00", days: [1], custom, zone };
  const interval = intervalMinutes(custom);
  if (interval !== null) return { ...initial, preset: "minutes", minutes: interval, custom: "" };
  const minuteStep = /^\*\/(\d+) \* \* \* \*$/.exec(custom);
  const hourStep = /^0 \*\/(\d+) \* \* \*$/.exec(custom);
  const minutes = minuteStep ? Number(minuteStep[1]) : hourStep ? 60 * Number(hourStep[1]) : custom === "0 * * * *" ? 60 : 0;
  if (isCronInterval(minutes) && (!minuteStep || minutes < 60)) return { ...initial, preset: "minutes", minutes };

  const at = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6](?:,[0-6])*)$/.exec(custom);
  if (!at || Number(at[1]) >= 60 || Number(at[2]) >= 24) return initial;
  const time = `${at[2]!.padStart(2, "0")}:${at[1]!.padStart(2, "0")}`;
  if (at[3] === "*") return { ...initial, preset: "daily", time };
  const days = at[3] === "1-5" ? workdays : at[3]!.split(",").map(Number);
  return new Set(days).size === days.length ? { ...initial, preset: "weekly", time, days } : initial;
}

export function cronFor({ preset, time, custom, days, minutes }: CronScheduleDraft): string {
  switch (preset) {
    case "minutes":
      if (!isIntervalMinutes(minutes)) return "";
      if (!isCronInterval(minutes)) return `@every ${minutes}m`;
      if (minutes < 60) return `*/${minutes} * * * *`;
      return minutes === 60 ? "0 * * * *" : `0 */${minutes / 60} * * *`;
    case "daily":
    case "weekly": {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "";
      const [hour, minute] = time.split(":").map(Number);
      const dayList = [...days].sort().join(",");
      if (preset === "weekly" && !dayList) return "";
      const dayField = preset === "daily" ? "*" : dayList === workdays.join(",") ? "1-5" : dayList;
      return `${minute} ${hour} * * ${dayField}`;
    }
    case "custom":
      return custom.trim();
  }
}

export function describeCron(expression: string, zone: string): string {
  const { preset, time, minutes, days } = scheduleDraft(expression, zone);
  const dayList = [...days].sort();
  const schedule =
    preset === "minutes"
      ? `每 ${minutes} 分钟`
      : preset === "daily"
        ? `每天 ${time}`
        : preset === "weekly"
          ? `${dayList.join(",") === workdays.join(",") ? "每个工作日" : `每周${dayList.map((day) => weekdays[day]?.slice(1)).join("、")}`} ${time}`
          : "按自定义日程";
  return `${schedule}（${zone}）`;
}
