export const t = {
  title: "收件箱",
  statuses: { pending: "待处理", processed: "已整理", dismissed: "已归档" },
  placeholder: "此刻脑海里有什么？写下来，按 Enter 收好…",
  toTask: "转为任务",
  toNote: "转为笔记",
  toArchive: "转为档案",
  dismiss: "归档记录",
  restore: "放回收件箱",
  undo: "撤销处理",
  delete: "删除",
  cleared: "收件箱已清空 · 现在可以安心专注于真正重要的事情。",
  select: "选择一条捕获",
  noArchiveType: "请先创建一个档案类型",
  processed: "这个想法已经开始行动",
} as const;

const SOURCES: Readonly<Record<string, string>> = {
  quick: "快速捕获",
  "note-excerpt": "笔记摘录",
  homecli: "Agent 终端",
  import: "手动导入",
  cli: "命令行",
  mcp: "MCP 工具",
  http: "外部请求",
  plugin: "插件",
  other: "其他来源",
};

export function sourceGroup(source: string): string {
  if (Object.hasOwn(SOURCES, source)) return source;
  return source.startsWith("plugin:") ? "plugin" : "other";
}

export function sourceLabel(source: string): string {
  return SOURCES[sourceGroup(source)]!;
}
