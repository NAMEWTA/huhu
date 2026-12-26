import type { PlanOperation, PlanListPageSchema } from "@huhu/contracts";
type Row = (typeof PlanListPageSchema._output)["plans"][number];
export type Operation = Exclude<PlanOperation, "update">;
export type OperationRequest = { id: string; revision: string; operation: Operation };
export const stateLabel = {
  scheduled: "已安排",
  paused: "已暂停",
  blocked: "受阻",
  finished: "已结束",
  retired: "已移除",
};
export const operationSuccess = {
  pause: "计划已暂停",
  resume: "计划已启用",
  delete: "计划已删除",
  restoreDefaults: "已恢复计划默认值",
  runNow: "已受理运行请求",
};
export const operationLabel = {
  pause: "暂停",
  resume: "恢复",
  delete: "删除计划",
  restoreDefaults: "还原默认值",
  runNow: "立即运行",
};

export function sortPlanPage(rows: Row[], order: string) {
  if (order === "default") return rows;
  const byTitle = (a: Row, b: Row) => a.title.localeCompare(b.title, "zh-CN", { numeric: true });
  return [...rows].sort((a, b) => {
    if (order === "next") {
      const next = (row: Row) => (row.nextAt ? Date.parse(row.nextAt) : Infinity);
      return next(a) - next(b) || byTitle(a, b);
    }
    if (order === "recent") {
      const last = (row: Row) => (row.lastOccurrence ? Date.parse(row.lastOccurrence.at) : -Infinity);
      return last(b) - last(a) || byTitle(a, b);
    }
    return byTitle(a, b);
  });
}
