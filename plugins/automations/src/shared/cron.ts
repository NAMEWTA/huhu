import { Cron } from "croner";

export const PRESETS: Record<string, string> = {
  every5: "*/5 * * * *",
  every15: "*/15 * * * *",
  hourly: "0 * * * *",
  daily9: "0 9 * * *",
  weekdays9: "0 9 * * 1-5",
};
export const maxIntervalMinutes = 1440;

export function isIntervalMinutes(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= maxIntervalMinutes;
}

export function intervalMinutes(expression: string): number | null {
  const match = /^@every ([1-9]\d{0,3})m$/.exec(expression.trim());
  const minutes = Number(match?.[1]);
  return isIntervalMinutes(minutes) ? minutes : null;
}

// Elapsed minute intervals use Unix epoch boundaries so restarts and time zone changes keep their phase.
export function nextIntervalAt(duration: number, from: number): number {
  return (Math.floor(from / duration) + 1) * duration;
}

export function pausedCron(expression: string, zone: string) {
  return new Cron(expression, { timezone: zone, paused: true });
}

/** 校验 cron + 时区；非法抛 Error（含面向用户的说明）。 */
export function validateSchedule(cron: string, zone: string): void {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }); // 非法时区在这里抛 RangeError
    if (intervalMinutes(cron) !== null) return;
    const job = pausedCron(cron, zone);
    job.nextRun(); // 触发 cron 表达式与时区的完整解析
    job.stop();
  } catch (e) {
    throw new Error(`定时设置无效：${e instanceof Error ? e.message : String(e)}`);
  }
}

/** 之后 n 次激活时间（ISO，UTC）。 */
export function nextRuns(cron: string, zone: string, n: number, from: Date = new Date()): string[] {
  const minutes = intervalMinutes(cron);
  if (minutes !== null) {
    const duration = minutes * 60_000;
    const next = nextIntervalAt(duration, from.getTime());
    return Array.from({ length: n }, (_, index) => new Date(next + index * duration).toISOString());
  }
  const job = pausedCron(cron, zone);
  const out = job.nextRuns(n, from).map((d) => d.toISOString());
  job.stop();
  return out;
}

/**
 * 错过激活：在 (lastActivatedFor, now] 内最近的一次计划时间，且距今不超过宽限分钟；更早的不补。
 * lastActivatedFor 为空（从未激活）时不补。
 */
export function missedRun(
  cron: string,
  zone: string,
  lastActivatedFor: Date | null,
  now: Date,
  graceMinutes: number,
): Date | null {
  if (!lastActivatedFor) return null;
  const end = now.getTime();
  const minutes = intervalMinutes(cron);
  let latest: Date | undefined;
  if (minutes !== null) {
    const duration = minutes * 60_000;
    latest = new Date(nextIntervalAt(duration, end) - duration);
  } else {
    const job = pausedCron(cron, zone);
    // Croner searches strictly before the reference and truncates to whole seconds.
    const reference = new Date(Math.floor(end / 1000) * 1000 + 1000);
    try {
      [latest] = job.previousRuns(1, reference);
    } finally {
      job.stop();
    }
  }
  return latest && latest > lastActivatedFor && latest <= now && end - latest.getTime() <= graceMinutes * 60_000
    ? latest
    : null;
}
