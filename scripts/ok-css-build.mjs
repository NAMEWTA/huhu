#!/usr/bin/env node
// 由上游 globals.css 生成 packages/editor/src/ok/ok-globals.css（decisions OP-D05）。
// 文本改写见 PATCHES.md P-WP6-01：分层导入、不加载上游主题表、
// 局部控件重置与 @source 重定向。PostCSS 构建阶段再处理选择器作用域与分层。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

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
// This generator is replayed in an empty directory by the author check.
// Only strip exact, reviewed upstream blocks. A new selector between the
// delimiters must trigger review, including any added runtime decoration.
function omitSurface(start, end, digest) {
  const from = css.indexOf(start);
  if (from < 0) return;
  const to = css.indexOf(end, from);
  if (to < 0 || createHash("sha256").update(css.slice(from, to)).digest("hex") !== digest)
    throw new Error("上游样式变化，请重新核对 " + start);
  css = css.slice(0, from) + css.slice(to);
}
// HUHU compares revisions with its own views. The adjacent Visimer canvas
// and comment selection are live.
omitSurface(
  "/* Conflict surface scroller: same composer inset",
  "/* Ease the inset + composer entrance",
  "da9ff25086ccbf2a784f5fc3f2adfb33ba9db1067b6ee54d73140b881722da8b",
);
omitSurface(
  "/* Rendered (WYSIWYG) Timeline diff",
  "/* Mermaid WYSIWYG canvas",
  "95f3cc1690d048be42a142e126885f72ff38a6968353cc8264535372d15907d6",
);
omitSurface(
  "/* Pierre diff surface CHROME",
  "/* Pointer marker drawn",
  "49ada0e3aad25bf91e79e00fbb8fd25f4d08e489bec2f90783baf05c7b40efd7",
);
// The upstream agent thread and window shell are not mounted. Preserve
// editor flash and cursor styles, dark tree tokens and the file list slot.
omitSurface(
  "/* Working avatar (agent-thread",
  "/* Collaboration cursor styles (WYSIWYG",
  "b1ff836df587fd7489a5177e9b8393d96c77b8f26dc6d7a03fde8242c159276d",
);
omitSurface(
  "html.dark:not([data-color-theme]) [data-app-header-leading]",
  "html [data-editor-file-list-slot]",
  "9c713f955d533958fdabfc20e5f6a69968239287625e0a944bfbed6852079b23",
);
// FrontmatterRow mounts PageHeaderWidgets, not the full-bleed PageHeader.
omitSurface(
  "/* Page header — cover banner + page icon",
  "/* Sonner toast interactivity",
  "723c3ebefb4ff45631eb7e471aaa32935db8aa6b0c5a00976236b980329cee36",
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
