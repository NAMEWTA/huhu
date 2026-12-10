import { PlanScheduleSchema, type PlanFieldPolicy, type PlanSchedule } from "@huhu/contracts";
import { intervalMinutes } from "./cron.js";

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

/** 日期时间与偏移量分开格式化再用括号连接，避免 zh-CN 把 `GMT+8` 与时分秒粘成 `GMT+812:05:00`。 */
export function formatMoment(value: string, zone?: string | null): string {
  if (!zone) return value;
  try {
    const instant = new Date(value);
    const local = new Intl.DateTimeFormat("zh-CN", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(instant);
    const offset = new Intl.DateTimeFormat("zh-CN", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(instant).find(({ type }) => type === "timeZoneName")?.value;
    return offset ? `${local} (${offset})` : local;
  } catch (failure) {
    if (!(failure instanceof RangeError)) throw failure;
    return `${value} · 时区不可用`;
  }
}

const kindLabels = { once: "一次性", interval: "间隔", calendar: "日历", cron: "Cron" };
const units = { seconds: "秒", minutes: "分钟", hours: "小时" };
const frequencies = { daily: "每日", weekly: "每周", monthly: "每月" };

function describeSchedule(schedule: PlanSchedule, zone: string): string {
  switch (schedule.kind) {
    case "once":
      return `一次性 · ${formatMoment(schedule.at, zone)}`;
    case "interval":
      return `每 ${schedule.every} ${units[schedule.unit]}`;
    case "calendar":
      return `${frequencies[schedule.frequency]} ${schedule.time} · ${schedule.startOn} 起`;
    case "cron":
      return describeCron(schedule.expression, zone);
  }
}

/** 目录与详情共用调用者能读到的排期字段，包括内置计划的实际覆盖值。 */
export function projectedScheduleSummary(policy: PlanFieldPolicy, zone: string): string {
  const visible: Record<string, unknown> = {};
  function add(path: string, value: unknown) {
    if (path.startsWith("trigger.") && value != null) visible[path.slice("trigger.".length)] = value;
  }
  for (const field of policy.fixedFields) add(field.path, field.safeValue);
  for (const [path, field] of Object.entries(policy.fieldValues)) add(path, field.safeValue);
  const schedule = PlanScheduleSchema.safeParse(visible);
  if (schedule.success) return describeSchedule(schedule.data, zone);
  const kind = visible["kind"];
  return typeof kind === "string" && Object.hasOwn(kindLabels, kind) ? kindLabels[kind as keyof typeof kindLabels] : "计划";
}
