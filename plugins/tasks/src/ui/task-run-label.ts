import type { DispatchReceipt, TaskDispatchView, TaskRunSummary } from "../engine/dispatch-store.js";
import { t } from "./i18n.js";

const receiptState: Record<DispatchReceipt["state"], string> = {
  pending: "等待调度",
  claimed: "派遣排队",
  sending: "正在确认发送",
  running: "执行已开始",
  unknown: "待核实",
  cancelled: "已取消",
  stale_input: "任务输入已更新",
  expired: "派遣窗口已过",
  blocked: "无法派遣",
};

export function taskRunLabel(row: TaskDispatchView, run: TaskRunSummary | null | undefined) {
  if (row.stop?.status === "stopped") return "本轮已停止";
  if (run?.state === "unknown" && run.finishedAt) return "执行已结束，结果待核实";
  return row.superseded ? "已失败" : ((run ? t.detail.runState[run.state] : undefined) ?? receiptState[row.state]);
}

export const receiptReason: Record<NonNullable<DispatchReceipt["reason"]>, string> = {
  waiting_resource: "等待派遣名额或原会话可用。",
  waiting_schedule: "等最早派遣时间。",
  task_occupied: "此任务已有活动运行。",
  task_closed: "任务已完成。",
  task_unavailable: "任务当前不可派遣。",
  target_unavailable: "原会话未连接或已不可用。",
  target_unsupported: "此 Agent 或会话目标不支持受控派遣。",
  foreign_machine: "此运行由另一处本地环境持有。",
  awaiting_confirmation: "未收到可靠的发送确认，继续核对原派遣。",
};
