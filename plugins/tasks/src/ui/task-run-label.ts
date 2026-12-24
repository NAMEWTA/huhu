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
