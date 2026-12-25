import type { PlanOccurrenceLink } from "@huhu/contracts";

export interface WorkbenchNotice {
  id: string;
  title: string;
  module: string;
  body?: string;
  occurrence?: PlanOccurrenceLink;
  at: string;
  read: boolean;
}

const sources: Readonly<Record<string, string>> = {
  tasks: "任务",
  notes: "知识库",
  mail: "邮件",
  archives: "档案",
  safe: "保险箱",
  automations: "自动化",
  homecli: "HomeCLI",
  ssh: "远程连接",
  versioning: "版本历史",
  ledger: "账本",
  home: "工作台",
  plugins: "插件中心",
  health: "健康中心",
  kernel: "工作台",
  settings: "设置",
  gateway: "能力网关",
};

export function workbenchSourceName(module: string): string {
  return sources[module] ?? (module.trim() || "其他来源");
}
