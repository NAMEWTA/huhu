// File paths are production import roots or their consumers. Each source is a complete lint input.
// Each expected UI08 diagnostic names its line, boundary and suggested public alternative.
export const uiAuthorFixtures = [
  {
    file: "plugins/tasks/src/ui/index.tsx",
    source: `import "./tasks.css";
export * from "./TaskQuickAdd.js";
export * from "./TaskFolderMenu.js";
export * from "./TaskGraphView.js";`,
    diagnostics: [],
  },
  {
    file: "plugins/tasks/src/ui/TaskQuickAdd.tsx",
    source: `import { Button } from "@huhu/ui/controls";
import { Field, SettingsRow } from "@huhu/ui";
export const Form = () => <form><SettingsRow title="任务"><Field label="标题" htmlFor="task-title"><input id="task-title" name="title" /></Field></SettingsRow><Button type="submit">保存</Button></form>;
export const Raw = () => <button type="submit">保存</button>;
export const Click = ({ save }: { save(): void }) => <div onClick={save}>保存</div>;
export const Fake = () => <span className="hu-btn">保存</span>;
export const Shell = () => <main className="hu-page" />;
export const Inline = () => <span style={{ borderRadius: 8 }}>任务</span>;`,
    diagnostics: [
      [4, "native-button", "@huhu/ui/controls Button"],
      [5, "clickable-div", "@huhu/ui/controls Button"],
      [6, "imitated-button", "@huhu/ui/controls Button"],
      [7, "page-layout", "@huhu/ui PageLayout"],
      [8, "inline-visual", "核心组件具名变体"],
    ],
  },
  {
    file: "plugins/tasks/src/ui/TaskFolderMenu.tsx",
    source: `import { Root as FloatingRoot } from "@radix-ui/react-popover";
import { toast } from "sonner";
import { Popover as Base } from "@huhu/ui";
export { FloatingRoot, toast, Base };`,
    diagnostics: [
      [1, "primitive-import", "核心菜单或浮层组件"],
      [2, "toast-import", "核心反馈入口"],
      [3, "primitive-reexport-import", "核心菜单或浮层组件"],
    ],
  },
  {
    file: "plugins/tasks/src/ui/TaskGraphView.tsx",
    source: `export const ToolbarGlyph = () => <svg aria-hidden="true"><path d="M0 0h8" stroke="var(--accent)" /></svg>;
export const Tint = (element: HTMLElement) => element.style.setProperty("color", "var(--accent)");
export const Animate = (element: HTMLElement) => element.animate([{ opacity: 0 }, { opacity: 1 }], 180);
export const Hardcoded = () => <span style={{ color: "#abcd12" }}>运行</span>;`,
    diagnostics: [
      [1, "toolbar-svg-paint", "核心图标与操作组件"],
      [2, "runtime-visual", "核心组件具名变体"],
      [3, "runtime-motion", "核心动效组件"],
      [4, "literal-color", "核心组件具名变体"],
    ],
  },
  {
    file: "plugins/tasks/src/ui/tasks.css",
    source: `@layer modules {
.tasks-grid { display: grid; grid-template-columns: auto 1fr; gap: var(--space-3); }
.tasks-grid { --accent: var(--danger-text); }
.tasks-grid .hu-btn { border-radius: 8px; }
[data-theme="apple"] .tasks-grid { color: var(--text); }
.tasks-grid { --tasks-ink: var(--accent); color: var(--tasks-ink); }
.tasks-grid { transition: opacity 180ms ease-in-out; }
.tasks-grid { color: #abcd12; }
}`,
    diagnostics: [
      [3, "token-redefinition", "核心主题角色"],
      [4, "shared-control-override", "@huhu/ui/controls Button"],
      [5, "theme-branch", "核心主题角色"],
      [6, "private-visual-alias", "核心组件具名变体"],
      [7, "private-motion", "核心动效组件"],
      [8, "literal-color", "核心组件具名变体"],
    ],
  },
  {
    file: "plugins/mail/src/ui/MailPaneSeparator.tsx",
    source: `export function sizePane(grid: HTMLElement, draggedWidth: number) {
  grid.style.gridTemplateColumns = Math.round(draggedWidth) + "px minmax(0, 1fr)";
}`,
    diagnostics: [],
  },
  {
    file: "plugins/ledger/src/ui/LedgerChart.tsx",
    source: `import type { ECharts } from "echarts";
export function paintSeries(chart: ECharts, canvas: HTMLElement) {
  const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  chart.setOption({ color: [accent] });
}
export const Toolbar = () => <div role="toolbar" style={{ color: "var(--accent)" }} />;`,
    diagnostics: [[6, "toolbar-outside-chart", "核心工具栏与操作组件"]],
  },
  {
    file: "packages/ui/src/styles/components/btn.css",
    source: `@layer components {
.hu-btn { color: var(--text); }
[data-plugin-id="tasks"] .hu-btn { color: var(--accent); }
.ledger-chart .hu-btn { border-radius: 8px; }
[aria-label="收件箱"] .hu-btn { transition: opacity 180ms ease-in; }
}`,
    diagnostics: [
      [3, "plugin-id-in-core", "业务无关的核心变体"],
      [4, "plugin-class-in-core", "业务无关的核心变体"],
      [5, "page-title-in-core", "业务无关的核心变体"],
    ],
  },
];
