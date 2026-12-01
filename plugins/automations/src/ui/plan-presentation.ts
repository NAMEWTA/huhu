import type { PlanTrigger } from "@huhu/contracts";
import { describeCron } from "./cron-presets.js";

export const occurrenceLabel = {
  scheduled: "已安排",
  blocked: "受阻",
  cancelled: "已取消",
  accepted: "已受理",
  running: "运行中",
  completed: "已完成",
  failed: "失败",
  unknown: "待核实",
};

export const blockedLabel = {
  "plugin-disabled": "来源插件未启用",
  "read-only": "Vault 只读",
  "foreign-owner": "由另一设备执行",
  "credentials-unavailable": "凭据不可用",
  "connection-unavailable": "连接不可用",
  "domain-conflict": "来源状态冲突",
  "target-unavailable": "原目标不可用",
};

export const calendarFrequencyLabel = { daily: "每日", weekly: "每周", monthly: "每月" } as const;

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

export function describeTrigger(trigger: PlanTrigger, zone?: string | null): string {
  switch (trigger.kind) {
    case "once":
      return `一次性 · ${formatMoment(trigger.scheduledFor, zone)}`;
    case "interval":
      return `每 ${trigger.every} ${trigger.unit === "minutes" ? "分钟" : "秒"}`;
    case "observe":
      return `每 ${trigger.everySeconds} 秒检查`;
    case "event":
      return `事件 · ${trigger.event}`;
    case "calendar":
      return `${calendarFrequencyLabel[trigger.frequency]} · ${trigger.startOn} 起`;
    case "cron":
      return describeCron(trigger.expression, zone);
  }
}
