/** 已实现的快捷键（设置页「快捷键」与实际行为同源：新增快捷键时在这里登记，页面自动显示）。 */
export interface Shortcut {
  keys: string;
  action: string;
  scope: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: "Mod+K", action: "富文本内编辑链接，其他位置打开 / 关闭命令面板", scope: "全局" },
  { keys: "Mod+Shift+N", action: "用「速记收集」模板新建笔记", scope: "全局" },
  { keys: "F6", action: "在功能栏、侧栏、内容、详情之间切换焦点（Shift+F6 反向）", scope: "全局" },
  { keys: "Esc", action: "关闭命令面板", scope: "命令面板" },
  { keys: "Mod+S", action: "立即保存当前笔记", scope: "笔记编辑器" },
  { keys: "Mod+T", action: "新建终端（焦点在终端内时交给终端程序）", scope: "homecli" },
];

export function browserPlatform(): string {
  if (typeof navigator === "undefined") return "linux";
  const { userAgentData, platform } = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac/i.test(userAgentData?.platform ?? platform) ? "darwin" : "linux";
}

/** Mod 在 macOS 上是 ⌘，其他平台是 Ctrl。 */
export function displayKeys(keys: string, platform: string): string {
  return keys.replace("Mod", platform === "darwin" ? "⌘" : "Ctrl");
}
