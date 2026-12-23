import { addCalendarDays, todayIn } from "../shared/categories.js";

/** 把日历日期写成「今天 / 明天 / 昨天 / 12月2日」，没有日期写「未设置」。 */
export function relativeDay(day: string | null, today: string): string {
  if (!day) return "未设置";
  if (day === today) return "今天";
  if (day === addCalendarDays(today, 1)) return "明天";
  if (day === addCalendarDays(today, -1)) return "昨天";
  const [, month, date] = day.split("-").map(Number);
  return `${month}月${date}日`;
}

/** 页头日期行：「12月2日 星期三」。日期是日历日期，没有时区语义，用 UTC 正午格式化。 */
export function longDate(day: string): string {
  return new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
}

/** 按工作台全局时区写出时刻的日历日。 */
export function dayInZone(instant: string, zone: string): string {
  return todayIn(zone, new Date(instant));
}

/** 引擎给的原因带「（任务 ID）」后缀，界面只显示可读部分。 */
export function readableReason(reason: string): string {
  return reason.replace(/（[^（）]*）$/, "");
}
