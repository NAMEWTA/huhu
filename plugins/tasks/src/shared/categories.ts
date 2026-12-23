import { TZDate } from "@date-fns/tz";
import type { TaskCategory, TaskStatus } from "@huhu/contracts";
import { format } from "date-fns";

export type { TaskCategory } from "@huhu/contracts";

/** 以给定时区计算今天的日历日期。 */
export function todayIn(zone: string, now: Date = new Date()): string {
  return format(new TZDate(now, zone), "yyyy-MM-dd");
}

/** 在日历字段上加天，输入和结果都没有时区或时刻语义。 */
export function addCalendarDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const calendar = new Date(0);
  calendar.setUTCFullYear(y, m - 1, d + days);
  return calendar.toISOString().slice(0, 10);
}

export interface CategorizableTask {
  due: string | null;
  status: TaskStatus;
}

export function inCategory(
  task: CategorizableTask & { readiness?: string },
  category: TaskCategory,
  today: string,
): boolean {
  switch (category) {
    case "all":
      return true;
    case "completed":
      return task.status === "completed";
    case "today":
      return task.due === today;
    case "next":
      return task.readiness === "ready";
  }
}

/** 已完成栏计已完成总数，其余计该栏未完成数。 */
export function categoryCount<T extends CategorizableTask & { readiness?: string }>(
  tasks: readonly T[],
  category: TaskCategory,
  today: string,
): number {
  return tasks.filter(
    (task) => inCategory(task, category, today) && (category === "completed" || task.status === "open"),
  ).length;
}

export function isOverdue(task: CategorizableTask, today: string): boolean {
  return task.status !== "completed" && task.due !== null && task.due < today;
}
