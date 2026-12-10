import type { PlanTrigger } from "@huhu/contracts";
import { describeCron, formatMoment } from "../shared/schedule-summary.js";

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
