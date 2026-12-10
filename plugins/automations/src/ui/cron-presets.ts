import { intervalMinutes } from "../shared/cron.js";

/** Familiar schedules that can be represented by a single five-field cron expression. */
const minuteIntervals = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60, 120, 180, 240, 360, 480, 720] as const;
const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const workdays = [1, 2, 3, 4, 5] as const;
const isCronInterval = (value: number) => minuteIntervals.some((minutes) => minutes === value);

function scheduleLabel(expression: string): string {
  const cron = expression.trim();
  const interval = intervalMinutes(cron);
  if (interval !== null) return `每 ${interval} 分钟`;
  const minuteStep = /^\*\/(\d+) \* \* \* \*$/.exec(cron);
  const hourStep = /^0 \*\/(\d+) \* \* \*$/.exec(cron);
  const minutes = minuteStep ? Number(minuteStep[1]) : hourStep ? 60 * Number(hourStep[1]) : cron === "0 * * * *" ? 60 : 0;
  if (isCronInterval(minutes) && (!minuteStep || minutes < 60)) return `每 ${minutes} 分钟`;

  const at = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6](?:,[0-6])*)$/.exec(cron);
  if (!at || Number(at[1]) >= 60 || Number(at[2]) >= 24) return "按自定义日程";
  const time = `${at[2]!.padStart(2, "0")}:${at[1]!.padStart(2, "0")}`;
  if (at[3] === "*") return `每天 ${time}`;
  const days = at[3] === "1-5" ? workdays : at[3]!.split(",").map(Number).sort();
  if (new Set(days).size !== days.length) return "按自定义日程";
  if (days.join(",") === workdays.join(",")) return `每个工作日 ${time}`;
  return `每周${days.map((day) => weekdays[day]).join("、")} ${time}`;
}

export function describeCron(expression: string, zone?: string | null): string {
  const label = scheduleLabel(expression);
  return zone ? `${label}（${zone}）` : label;
}
