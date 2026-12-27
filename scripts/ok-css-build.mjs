#!/usr/bin/env node
// 由上游 globals.css 生成 packages/editor/src/ok/ok-globals.css（decisions OP-D05）。
// 文本改写见 PATCHES.md P-WP6-01：分层导入、不加载上游主题表、
// 局部控件重置与 @source 重定向。PostCSS 构建阶段再处理选择器作用域与分层。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import postcss from "postcss";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "packages/editor/src/vendor/open-knowledge/app/src/globals.css");
const OUT = join(ROOT, "packages/editor/src/ok/ok-globals.css");

let css = readFileSync(SRC, "utf8");
const head = `@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "./cmd-f.css";`;
if (!css.startsWith(head)) throw new Error("上游 globals.css 首部结构变化，请人工核对（P-S2a-css）");
css = css.slice(head.length);
// HUHU compares revisions with its own views. Remove only the two upstream
// diff surfaces. The adjacent Visimer canvas and comment selection are live.
function omitDiffSurface(start, end, selector) {
  const from = css.indexOf(start);
  const to = css.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error("上游比较样式边界变化 " + start);
  const fragment = postcss.parse(css.slice(from, to));
  for (const node of fragment.nodes) {
    if (node.type === "comment") continue;
    if (
      node.type !== "rule" ||
      !node.selectors.every((name) => selector.test(name)) ||
      node.nodes.some((child) => child.type !== "comment" && child.type !== "decl")
    )
      throw new Error("上游比较样式含未核对规则 " + node.toString());
  }
  css = css.slice(0, from) + css.slice(to);
}
omitDiffSurface(
  "/* Rendered (WYSIWYG) Timeline diff",
  "/* Mermaid WYSIWYG canvas",
  /^(?:\.ProseMirror \.ok-diff-(?:ins|del)(?:-block)?(?: \*)?$|\.ok-rendered-diff\s)/,
);
omitDiffSurface(
  "/* Pierre diff surface CHROME",
  "/* Pointer marker drawn",
  /^\.(?:pierre-diff|conflict-view|activity-panel-diff)$/,
);
const prefix = `/* 生成文件（scripts/ok-css-build.mjs），不要手改。上游：vendor/open-knowledge/app/src/globals.css */
@layer vendor.ok-theme, vendor.ok-base, vendor.ok-components, vendor.ok-utilities, vendor.ok-rules;
@import "tailwindcss/theme.css" layer(vendor.ok-theme);
@import "tailwindcss/utilities.css" layer(vendor.ok-utilities) source(none);
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "react-medium-image-zoom/dist/styles.css" layer(vendor.ok-rules);`;
css = prefix + css;
css = css.replace(/\/\* IDE color-theme palettes[^]*?\*\/\n@import "\.\/color-themes\.generated\.css";\n/, "");
// The file-tree inline property reads --color-primary from its host mapping.
css = css.replace(/html:not\(\[data-color-theme\]\):not\(\.dark\) file-tree-container \{\n[^}]*\n\}\n\n/, "");
css = css.replace(
  "@layer base {",
  `@layer base {
  *, *::before, *::after {
    box-sizing: border-box;
  }
  :where(button, input, select, textarea) {
    font: inherit;
    color: inherit;
  }
  :where(h1, h2, h3, h4, h5, h6) {
    font: inherit;
    letter-spacing: inherit;
  }
`,
);
// Tailwind's default scanner follows the Vite root, which differs between the
// workbench, standalone Web and the two editor harnesses. Keep production
// sources whole (including variant tables, renderer extensions and lazy views).
// The runtime-closure test guards exclusions against newly reachable imports.
const app = "../vendor/open-knowledge/app/src";
const sources = [
  `${app}/**/*.{tsx,ts,jsx,js}`,
  "../vendor/open-knowledge/core/src/**/*.{ts,tsx}",
  "../vendor/open-knowledge/server-bridge/**/*.ts",
  "../{host,rich,source,reading,math}/**/*.{ts,tsx,mjs}",
  "../../harness/{main,tree}.tsx",
];
const excluded = [
  "../**/*.{test,test-helper,type-tests,d}.{ts,tsx,js,jsx}",
  "../**/{test-utils,__tests__,fixtures}/**/*",
  // The full upstream workspace sidebar, graph and find popup are not
  // mounted by HUHU. FileTree, the inline finder, comments, property rows
  // and code editors each have independent live owners.
  app + "/components/{DocPanel,GraphPanel,GraphLegend,GraphView,LinksPanel,OutlinePanel,PanelScopeHeader}.tsx",
  app + "/components/{ActivityModeContent,ActivityPanelBurstRow,ActivityPanelFileRow,ProblemsPanel,TimelinePanel}.tsx",
  app + "/components/{OkFileTree,PropertyPanel,ReadonlyPropertyPanel}.tsx",
  app + "/components/ui/{input-group,pane-card,toggle-group,toggle}.tsx",
  app + "/components/handoff/{OpenInAgentContextSubmenu,TerminalLaunchContext}.tsx",
  app + "/comments/{CommentsTab,CommentProjectPanel}.tsx",
  app + "/editor/find-replace/{FindReplaceBar,FindReplaceController}.tsx",
];
const scan = [
  ...sources.map((pattern) => '@source "' + pattern + '";'),
  ...excluded.map((pattern) => '@source not "' + pattern + '";'),
].join("\n");
const start = css.indexOf("/*\n * Explicit source root for Tailwind");
const end = css.indexOf("@custom-variant dark", start);
if (css.includes("@source")) {
  if (start < 0 || end < 0) throw new Error("上游 Tailwind 来源声明变化，请人工核对");
  css = css.slice(0, start) + scan + "\n\n" + css.slice(end);
}
// 正文字体随宿主 UI；代码块和代码预览使用独立的按需等宽字族。
// 改写只进入宿主的生成产物，不修改上游源码与页面根的主题变量。
css = css
  .replace(/^(  --font-sans:) [^;\n]+;/gm, "$1 var(--font-ui);")
  .replace(/^(  --font-mono:) [^;\n]+;/gm, "$1 var(--font-code);")
  .replace(/^  font-family: var\(--font-geist-sans,[^;\n]+;/gm, "  font-family: var(--font-ui);")
  .replace(/^  font-family: ui-monospace,[^;\n]+;/gm, "  font-family: var(--font-code);");
mkdirSync(join(ROOT, "packages/editor/src/ok"), { recursive: true });
writeFileSync(OUT, css);
console.log("wrote", OUT, css.split("\n").length, "lines");
