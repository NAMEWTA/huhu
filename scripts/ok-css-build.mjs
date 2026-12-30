#!/usr/bin/env node
// 由上游 globals.css 生成正文、代码和媒体样式（decisions OP-D05）。
// 文本改写见 PATCHES.md P-WP6-01：分层导入、不加载上游主题表、
// 局部控件重置与 @source 重定向。PostCSS 构建阶段再处理选择器作用域与分层。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "packages/editor/src/vendor/open-knowledge/app/src/globals.css");
const OUT = join(ROOT, "packages/editor/src/ok");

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
  if (from < 0) return "";
  const to = end === null ? css.length : css.indexOf(end, from);
  if (to < 0 || createHash("sha256").update(css.slice(from, to)).digest("hex") !== digest)
    throw new Error("上游样式变化，请重新核对 " + start);
  const omitted = css.slice(from, to);
  css = css.slice(0, from) + css.slice(to);
  return omitted;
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
// Upstream status, corner cards, presence badge and AgentUndoButton are
// absent. Tiptap still emits edit highlights, landing flashes and cursors.
omitSurface(
  "  /* Agent badge breathing",
  "  --animate-agent-flash:",
  "7538ce18d3b2186bf0190603dc2ba9e4188a1311bf39ae2dc57c6add7f9d4764",
);
omitSurface(
  "  --animate-agent-breathing:",
  "  @keyframes sidebar-push-pulse",
  "16b9c64549523b172f2223f17c9307f7c01cdf87598ee854032899e151d62c8d",
);
omitSurface(
  "/* Text shimmer:",
  "/* Reduced-motion override — keep the opacity crossfade",
  "ddf5947a2f0def3bf72144493600415dd864890f775e699c30843548195e2d36",
);
omitSurface(
  "/* The agent-ready settle",
  "/* Landing flash — transient highlight",
  "69d1a500e4385ee1212bbcdae89a34c3a0a8bd4819a8612b6a4f63742e54f191",
);
omitSurface(
  "/* ─────────────────────────────────────────────────────────────\n   Presence polish",
  "/* Button press feedback",
  "f30660632154409e2c1996faee61f46da5750dd9f507d8f565ceb1422b6b1368",
);
omitSurface(
  "[data-agent-thread-root] button:active",
  ".subtle-scrollbar {",
  "6defae3d69663ca9bc0a4909bec85c0532b4ae8c2a824ecaa44556c950afeb9c",
);
omitSurface(
  "@keyframes agent-breathing-dark",
  "/* Full motion only: under reduced motion the agent flash",
  "3dbdde0dfa4541fffb160b43886ec4062b4daa5cb4df7025d0f142cdc1ddbc5e",
);
omitSurface(
  ".dark [data-presence-badge",
  "/* Boosted-alpha landing flash",
  "40857144be0e050002715f1a0b841ab79fd35e2bc0ca1fd4aec1fcd79267f125",
);
omitSurface(
  ".dark [data-undo-state",
  "/* ========================================================================\n   Source-view minimal polish",
  "38c50918ee4739cc80f8bf5dfddb3d6e7d7107d76ec3831d63e25b0c2b23c5bc",
);
omitSurface(
  "[data-agents-panel-mount][data-chat-alone]",
  "[data-editor-pane-projected]",
  "05c11c2285c693f81ad026ebe73d5a628be8e33af2e0a3101293341f506ba297",
);
// The upstream attachment picker and narrow settings nav scroll horizontally.
// Dialog, AlertDialog and Panel use the vertical masks, including the static
// fallback. Keep both scrollbar helpers and reduced-motion button feedback.
omitSurface(
  "@property --scroll-fade-left",
  "@keyframes scroll-fade-top-in",
  "6bb1df858dde72bc8cef421d6a1b6d30d99f6cfada3ed41ad1fe5e95573926c7",
);
omitSurface(
  "@keyframes scroll-fade-left-in",
  ".scroll-fade-mask {",
  "381fd874880543b1d6223dd75a312b6efbbc19cc133dd0fe13575b13bf31e3ee",
);
omitSurface(
  ".scroll-fade-mask-x {",
  ".scrollbar-none {",
  "0489668e826759bc2dbb051a8a98e236a55d512ad8592750243e28534c655a59",
);
omitSurface(
  "/* `shimmer` is applied through",
  "@supports (animation-timeline: scroll(self)) {\n  .scroll-fade-mask {",
  "eda9eb7f318a0b8b619d0376e41b41b6ca9eac03160f99c1d5009289a9963200",
);
omitSurface(
  "\n  .scroll-fade-mask-x {",
  "}\n\n/* Horizontal scroll fade",
  "25a4f2800f8eb4f0daca85a2201a0cb493900066861eef01f0b1331a7df430a0",
);
omitSurface(
  "/* Horizontal scroll fade scoped",
  "@media (prefers-reduced-motion: reduce) {\n  [data-undo-state",
  "609129407d61cedcb51bbe77bd8c8c350af7a4d71d5464676677430a4d1ad7a5",
);
omitSurface(
  "  [data-undo-state=",
  "  button:active:not(:disabled)",
  "c29929bf89ad3869b8895bca7e086e146377c9e0fc7b10e7ec3d6cfca69e2d51",
);
// The upstream bug-report capture overlay is absent. The raw MDX error
// immediately after it still renders in the editor.
omitSurface(
  "/* Pointer marker drawn",
  "html:not([data-color-theme]):not(.dark)\n  .raw-mdx-fallback-wrapper",
  "98ce6436ffb6cf3f6bee6b35222e375330bfff3f514a00ad2f5ed8175b3f3d56",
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
// Only move complete, reviewed CodeMirror rule groups, in upstream order.
// The document inset, skill references and file-tree lint roles stay shared.
// Video and PDF controls load together on first use. Keep the outer
// alignment selectors on the synchronous node wrapper.
const media = omitSurface(
  "/* 7c. Video (",
  "/* 7e. File (",
  "81e9ddd9dfa67999340aae0ae495f96360fa4b8f9ce7b65a0bd1b6bc86200200",
);
if (css.includes("@source") && !media) throw new Error("上游样式变化，请重新核对视频和 PDF 规则段");
const codeMirror = [
  omitSurface(
    "/* CodeMirror cursor styles (Source mode) */",
    "section[data-editor-pane-id] {",
    "a4433de05f15408c48b62d36d3a8f1fc3d20aecc233e596673520fffe2f5a63b",
  ),
  omitSurface(
    "/* CodeMirror polish */",
    "/* Button press feedback",
    "56be8d6cd0f42d9468662e0c871e2f4bc87b6086e9348aa810ec26aa16b13005",
  ),
  omitSurface(
    "/* ========================================================================\n   Source-view minimal polish",
    "/* File-tree problem-indicator tokens",
    "64c280d6dbc4a021673d73c9f21993efe0afeb5fec4a532570d3c65b095c34a0",
  ),
  omitSurface(
    "/* Diagnostic tooltip + lint panel",
    "/* WYSIWYG markdown-lint decorations",
    "cf43621486a65621d791b7bd87edd13a41f939fef9e33777687c2bec65a79721",
  ),
  omitSurface(
    "/* Tables — hanging indent only",
    "/* V2 mode-toggle visibility",
    "2b6a859d86c2f514860090a08d22ee01e987539447e6ac0910e502646d55099a",
  ),
  omitSurface(
    "html:not([data-color-theme]):not(.dark) .cm-gutters {",
    "html:not([data-color-theme]) .color-theme-picker",
    "2de1b94baaa52cc324436fedf4a792ba134f842447530c8f9a8f824443da9ee0",
  ),
  omitSurface(
    "html:not([data-color-theme]):not(.dark) .cm-content {",
    'html:not([data-color-theme]):not(.dark) [data-slot="kbd"]',
    "1fd77a06f8a9e323719c12ce103b4d51b53577cc2b7327b1e79cfa80df915773",
  ),
];
if (css.includes("@source") && codeMirror.includes("")) throw new Error("上游样式变化，请重新核对 CodeMirror 规则段");
// The upstream settings and tab strip, remote Embed iframe and graph
// tooltip are not mounted. Preserve sidebar pulse, the block drag grip,
// the blocked-embed notice and the adjacent CodeMirror and keyboard rules.
// The color-theme picker was a boundary for the code rules above.
omitSurface(
  "  /* Settings field flash",
  "}\n\n/* Push-mode pulse hint",
  "dc818578a2e3e36bddf0e3631cd4ff615b18eea0b8edef4108091e1714f4cdf0",
);
omitSurface(
  "  .animate-settings-flash {",
  "}\n\n/* Dialog/Sheet overlays",
  "ce7be15af9798446f0b7a84eb78c4153ecaa3f591f2d8d3ee1a1c4041f7bee11",
);
omitSurface(
  "body[data-editor-tab-dragging],",
  "/* Keyboard focus indicator — mirrors the editor-wide pattern used by",
  "5267a0af5a08cc548edef1e5ed66e8079506dda0f305baaa92d4b5bf04187333",
);
omitSurface(
  ".ProseMirror .ok-embed-frame {",
  "/* Placeholder shown for a fresh `<Embed />`",
  "68b4c170e9d027293442489c2074a012aa11bf0beb3b181a6cd3f306cb0de08f",
);
omitSurface(
  "html:not([data-color-theme]) .color-theme-picker",
  'html:not([data-color-theme]):not(.dark) [data-slot="kbd"]',
  "c3733410e592b7efd039cfaf1b2047592406b1c4ccc9835d48327175844b713b",
);
omitSurface(
  "[data-graph-view] .float-tooltip-kap {",
  null,
  "b4d2ff59e312b96f896f759354d0c5853e5f1c0b3fe69eaaad4615990fcbc0aa",
);
const header = `/* 生成文件（scripts/ok-css-build.mjs），不要手改。上游：vendor/open-knowledge/app/src/globals.css */
@layer vendor.ok-theme, vendor.ok-base, vendor.ok-components, vendor.ok-utilities, vendor.ok-rules;`;
const prefix = `${header}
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
// workbench, standalone Web and the two editor harnesses. Scan variant
// tables, renderer extensions and lazy views regardless of the build root.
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
  app + "/components/ui/{command,field,input-group,pane-card,sidebar,toggle-group,toggle}.tsx",
  app + "/components/handoff/{OpenInAgentContextSubmenu,TerminalLaunchContext}.tsx",
  app + "/comments/{CommentsTab,CommentProjectPanel}.tsx",
  app + "/editor/find-replace/{FindReplaceBar,FindReplaceController}.tsx",
];
// The isolated author replay has only globals.css and this script. Keep the
// complete recipes of the imported controls here. The closure test checks
// these against their TSX owners, including every orientation and variant.
const recipes = [
  // SidebarProvider (the file tree also imports useSidebar).
  "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-desk",
  // AgentConnectionDialogs uses FieldSet, FieldLegend, Field, FieldContent and FieldTitle.
  "flex flex-col gap-4 has-[>[data-slot=checkbox-group]]:gap-3 has-[>[data-slot=radio-group]]:gap-3",
  "mb-1.5 font-medium data-[variant=label]:text-sm data-[variant=legend]:text-base",
  "group/field flex w-full gap-2 data-[invalid=true]:text-destructive",
  "flex-col *:w-full [&>.sr-only]:w-auto",
  "flex-row items-center has-[>[data-slot=field-content]]:items-start *:data-[slot=field-label]:flex-auto has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
  "flex-col *:w-full @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto @md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:*:data-[slot=field-label]:flex-auto [&>.sr-only]:w-auto @md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
  "group/field-content flex flex-1 flex-col gap-0.5 leading-snug",
  "flex w-fit items-center gap-2 text-sm font-medium group-data-[disabled=true]/field:opacity-50",
  // File creation, the icon picker and code blocks mount the primitives directly.
  "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
  "flex items-center gap-2 border-b px-3",
  "size-4 shrink-0 opacity-50",
  "flex w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
  "max-h-[300px] scroll-py-1 overflow-y-auto overflow-x-hidden",
  "py-6 text-center text-sm",
  "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:uppercase **:[[cmdk-group-heading]]:tracking-wider",
  "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-disabled:pointer-events-none data-disabled:opacity-50 data-[selected=true]:bg-accent data-[selected=true]:text-sidebar-hover-foreground data-[selected=true]:[--foreground:var(--sidebar-hover-foreground)] data-[selected=true]:[--muted-foreground:var(--sidebar-hover-muted-foreground)] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&_svg:not([class*='text-'])]:text-muted-foreground",
];
const scan = [
  ...sources.map((pattern) => '@source "' + pattern + '";'),
  ...excluded.map((pattern) => '@source not "' + pattern + '";'),
  ...recipes.map((classes) => '@source inline("' + classes + '");'),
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
mkdirSync(OUT, { recursive: true });
for (const [name, content] of [
  ["ok-globals.css", css],
  ["ok-media.css", `${header}\n@reference "./ok-globals.css";\n\n${media}`],
  ["ok-codemirror.css", `${header}\n@reference "./ok-globals.css";\n\n${codeMirror.join("")}`],
]) {
  writeFileSync(join(OUT, name), content);
  console.log("wrote", join(OUT, name), content.split("\n").length, "lines");
}
