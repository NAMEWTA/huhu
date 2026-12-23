import type { AutomationPlanSummarySchema, PlanSchedule, PlanTrigger } from "@huhu/contracts";
import type { z } from "zod";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { describeCron } from "../shared/schedule-summary.js";

export const blockedLabel = {
  "plugin-disabled": "来源插件未启用",
  "read-only": "Vault 只读",
  "foreign-owner": "由另一设备执行",
  "credentials-unavailable": "凭据不可用",
  "connection-unavailable": "连接不可用",
  "domain-conflict": "来源状态冲突",
  "target-unavailable": "原目标不可用",
};

export function nextTriggerText(
  plan: Pick<z.infer<typeof AutomationPlanSummarySchema>, "state" | "nextAt">,
  zone: string | null,
) {
  if (plan.state === "paused") return "已暂停，恢复后重新排期";
  if (plan.state === "finished") return "已结束，不再触发";
  if (plan.state === "retired") return "计划已移除";
  if (plan.state === "blocked") return "受阻，暂不触发";
  return plan.nextAt ? formatVaultInstant(plan.nextAt, zone) : "暂无下次触发";
}

export const reminderLabels = { once: "一次性", daily: "每日", weekly: "每周" };
export type ReminderRule = keyof typeof reminderLabels;

// 转换写入用的日历字段，下一次触发由引擎预览决定。
export function reminderSchedule(at: string, rule: ReminderRule, zone: string): PlanSchedule {
  if (rule === "once") return { kind: "once", at };
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at));
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(({ type }) => type === name)!.value;
  const startOn = [part("year"), part("month"), part("day")].join("-");
  const time = [part("hour"), part("minute")].join(":");
  return {
    kind: "calendar",
    frequency: rule,
    startOn,
    time,
    ...(rule === "weekly" && { weekdays: [new Date(startOn).getUTCDay()] }),
  };
}

export const calendarFrequencyLabel = { daily: "每日", weekly: "每周", monthly: "每月" } as const;

export function describeTrigger(trigger: PlanTrigger, zone?: string | null): string {
  switch (trigger.kind) {
    case "once":
      return `一次性 · ${formatVaultInstant(trigger.scheduledFor, zone)}`;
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
