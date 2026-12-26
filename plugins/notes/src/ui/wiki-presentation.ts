export const freshness = {
  current: "当前",
  stale: "待更新",
  unknown: "待核对",
  pending: "核对中",
  missing: "未构建",
} as const;
export const category = {
  entity: "实体",
  topic: "主题",
  relation: "关系",
  metric: "指标",
  "open-question": "未解问题",
  index: "首页",
  schema: "页面规范",
  usage: "阅读指南",
} as const;

export const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
