import {
  anchoredMonthDate,
  localClock,
  matchingClockTimes,
  type PlanPreviewSchema,
  type PlanSchedule,
} from "@huhu/contracts";
import type { z } from "zod";
import { nextIntervalAt, pausedCron } from "../shared/cron.js";

export type PlanSlot = { scheduledFor: string; slotKey: string };
type PlanPreview = z.infer<typeof PlanPreviewSchema>;
type CalendarSchedule = Extract<PlanSchedule, { kind: "calendar" }>;

const intervalUnitMs = { seconds: 1_000, minutes: 60_000, hours: 3_600_000 } as const;
const lastInstant = Date.parse("9999-12-31T23:59:59.999Z");
const subMillisecond = (utc: string) => utc.match(/\.\d{3}(\d+)/)?.[1]?.replace(/0+$/, "") ?? "";
/** A clock reading in milliseconds must reach the full UTC instant before a slot is due. */
export const slotDueAt = (utc: string) => Date.parse(utc) + Number(subMillisecond(utc).length > 0);
const utcSlot = (scheduledFor: string): PlanSlot => ({ scheduledFor, slotKey: scheduledFor });

function planCron(expression: string) {
  // Enumerate nominal wall times on the UTC calendar. Each reading is resolved in the workbench zone below.
  const job = pausedCron(expression, "UTC");
  if (job.getOnce() === null) return job;
  job.stop();
  throw new Error("Cron 触发需要 Cron 表达式");
}

export function validatePlanCron(expression: string): void {
  planCron(expression).stop();
}

function* cronReadings(expression: string, afterWall: string): Generator<number, void> {
  const job = planCron(expression);
  try {
    for (const run of job.enumerate(new Date(`${afterWall}Z`))) yield run.getTime();
  } finally {
    job.stop();
  }
}

function* calendarDates(schedule: CalendarSchedule, lowerDate: string): Generator<string, void> {
  const start = new Date(`${lowerDate}T00:00:00Z`);
  if (schedule.frequency === "monthly") {
    const remainingMonths = (9999 - start.getUTCFullYear()) * 12 + 11 - start.getUTCMonth();
    for (let month = 0; month <= remainingMonths; month += 1) {
      const date = anchoredMonthDate(lowerDate, month, schedule.dayOfMonth);
      if (date >= lowerDate) yield date;
    }
    return;
  }
  for (let date = start; date.getTime() <= lastInstant; date.setUTCDate(date.getUTCDate() + 1)) {
    if (schedule.frequency === "daily" || schedule.weekdays?.includes(date.getUTCDay()))
      yield date.toISOString().slice(0, 10);
  }
}

function* calendarReadings(schedule: CalendarSchedule, afterWall: string): Generator<number, void> {
  const afterDate = afterWall.slice(0, 10);
  const lowerDate = schedule.startOn > afterDate ? schedule.startOn : afterDate;
  for (const date of calendarDates(schedule, lowerDate)) yield Date.parse(`${date}T${schedule.time}:00Z`);
}

/** Ordered slots strictly after the reference. Pass a slot's UTC string to preserve its full precision. */
export function* planSlotsAfter(
  schedule: PlanSchedule,
  timeZone: string,
  after: Date | string,
): Generator<PlanSlot, void> {
  const reference = typeof after === "string" ? after : after.toISOString();
  const from = Date.parse(reference);
  if (schedule.kind === "once") {
    const at = Date.parse(schedule.at);
    // The contract permits fractions more precise than the clock's millisecond reference.
    if (at > from || (at === from && subMillisecond(schedule.at) > subMillisecond(reference)))
      yield utcSlot(schedule.at);
    return;
  }
  if (schedule.kind === "interval") {
    const duration = schedule.every * intervalUnitMs[schedule.unit];
    for (let at = nextIntervalAt(duration, from); at <= lastInstant; at += duration)
      yield utcSlot(new Date(at).toISOString());
    return;
  }
  if (from >= lastInstant) return;

  const clock = localClock(timeZone);
  const afterWall = clock(from);
  if (afterWall.indexOf("T") > 10) return;
  const readings =
    schedule.kind === "cron" ? cronReadings(schedule.expression, afterWall) : calendarReadings(schedule, afterWall);
  for (const reading of readings) {
    // A gap has no match. The earlier match is the only slot in a repeated hour.
    const [at] = matchingClockTimes(reading, clock);
    if (at === undefined || at <= from || at > lastInstant) continue;
    const wall = new Date(reading).toISOString().slice(0, -1);
    yield { scheduledFor: new Date(at).toISOString(), slotKey: `${wall}[${timeZone}]` };
  }
}

export function currentIntervalSlot(schedule: Extract<PlanSchedule, { kind: "interval" }>, now: number): PlanSlot {
  const duration = schedule.every * intervalUnitMs[schedule.unit];
  return utcSlot(new Date(Math.floor(now / duration) * duration).toISOString());
}

export function nextPlanSlot(schedule: PlanSchedule, timeZone: string, after: Date | string): PlanSlot | null {
  for (const slot of planSlotsAfter(schedule, timeZone, after)) return slot;
  return null;
}

export function previewPlanSchedule(
  schedule: PlanSchedule,
  after: Date,
  context: Omit<PlanPreview, "next">,
): PlanPreview {
  const { target, safeSummary, timeZone, missed, policy } = context;
  const next: string[] = [];
  for (const slot of planSlotsAfter(schedule, timeZone, after)) {
    next.push(slot.scheduledFor);
    if (next.length === 3) break;
  }
  return { target, safeSummary, timeZone, next, missed, policy };
}
