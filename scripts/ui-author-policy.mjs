/** Author rules shared by the JSX/runtime and stylesheet checks. */
export const alternatives = {
  "native-button": "@huhu/ui/controls Button",
  "native-dialog": "@huhu/ui Dialog 或 SlideDrawer",
  "native-select": "@huhu/ui Select",
  "native-menu": "@huhu/ui ActionMenu 或 ContextMenu",
  "clickable-div": "@huhu/ui/controls Button",
  "imitated-button": "@huhu/ui/controls Button",
  "page-layout": "@huhu/ui PageLayout",
  "card-layout": "@huhu/ui Card 或 hu-panel-frame",
  "primitive-import": "核心菜单或浮层组件",
  "toast-import": "核心反馈入口",
  "primitive-reexport-import": "核心菜单或浮层组件",
  "toolbar-svg-paint": "核心图标与操作组件",
  "toolbar-outside-chart": "核心工具栏与操作组件",
  "inline-visual": "核心组件具名变体",
  "runtime-visual": "核心组件具名变体",
  "runtime-motion": "核心动效组件",
  "literal-color": "核心组件具名变体",
  "token-redefinition": "核心主题角色",
  "shared-control-override": "@huhu/ui/controls Button",
  "theme-branch": "核心主题角色",
  "private-visual-alias": "核心组件具名变体",
  "private-motion": "核心动效组件",
  "plugin-id-in-core": "业务无关的核心变体",
  "plugin-class-in-core": "业务无关的核心变体",
  "page-title-in-core": "业务无关的核心变体",
  "unregistered-drawing": "已登记的专业内容适配器",
  "drawing-color": "宿主提供的语义绘图色",
};

/** @param {keyof typeof alternatives} id */
export function authorMessage(id) {
  return `[${id}] 请使用 ${alternatives[id]}。`;
}

export const motionProperty =
  /^(?:animation|transition)(?:-|$)|^(?:scroll-timeline|view-timeline|view-transition-name)$/;
export const visualProperty =
  /^(?:color|accent-color|background(?:-|$)|border(?:-(?!collapse|spacing)|$)|outline(?:-|$)|box-shadow|text-shadow|font(?:-|$)|opacity|fill(?:-|$)|stroke(?:-|$)|filter|backdrop-filter|appearance)/;
export const visualRole =
  /^(?:text|muted|faint|panel|bg|chrome|line|accent|danger|success|warning|focus|on-|radius|shadow|fs-|font|surface)(?:-|$)|^(?:on-|fs-)/;
export const colorValue = /#[\da-f]{3,8}(?![\da-f])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;

/** @param {string} name */
export function cssProperty(name) {
  if (name.startsWith("--") || name.includes("-")) return name.toLowerCase();
  return name.replace(/[A-Z]/g, (upper) => "-" + upper.toLowerCase());
}

/** @param {string} value */
export function variableNames(value) {
  return [...value.matchAll(/\bvar\(\s*--([\w-]+)/g)].map((match) => match[1]);
}

export const sharedControlNames = new Set([
  "EntryInput",
  "EntryForm",
  "NewTabIconLink",
  "Button",
  "IconButton",
  "ContentButton",
  "CompletionButton",
  "RoundSubmitButton",
  "ActionListItem",
  "Disclosure",
  "AdjustableSeparator",
  "Select",
  "Input",
]);
export const rowButtonLayouts = new Set(["item", "history", "disclosure", "preview", "choice"]);
export const rowContentVariants = new Set([
  "row",
  "selectable",
  "navigation",
  "preview",
  "property",
  "disclosure",
  "option",
]);
export const interactionProperty =
  /^(?:cursor|pointer-events|text-decoration|(?:min-|max-)?(?:height|block-size|width|inline-size)|padding|line-height|transform|scale|translate|rotate)(?:-|$)/;
/**
 * @param {import("postcss-selector-parser").Node} node
 * @returns {boolean}
 */
export function interactionState(node) {
  if (node.type === "pseudo")
    return (
      /^:(?:hover|active|focus(?:-within|-visible)?|disabled|enabled|checked|open)$/.test(node.value) ||
      node.nodes.some((selector) => selector.some(interactionState))
    );
  if (node.type === "attribute" && node.attribute === "open") return true;
  if (
    node.type === "attribute" &&
    /^(?:aria|data)-(?:pressed|current|selected|expanded|active|checked|disabled|highlighted|focused|busy)$/.test(
      node.attribute,
    )
  )
    return true;
  if (node.type === "class" || (node.type === "attribute" && ["class", "data-state"].includes(node.attribute)))
    return /^(?:is-)?(?:hover|active|pressed|current|selected|expanded|checked|disabled|highlighted|focused|busy)$/.test(
      node.value ?? "",
    );
  return false;
}
export const authoredControls =
  /^(?:hu-(?:entry-input|entry-form|swipe-row-delete|btn|icon-btn|input|select|field|switch|segmented|dialog|modal|popover|anchored-popover|menu|dropdown|toast|badge|control)(?:-|$)|data-(?:sonner|radix|button-layout|content-variant)(?:-|$))/;

// The replay ledgers enumerate the OK editor implementation and the ORCA PDF rendering substrate.
// They also record host-owned additions; those entries have no upstream blob.
export const upstreamReplaySources = [
  { directory: "packages/editor/src/vendor/open-knowledge", manifest: "docs/upstream/ok-parity/vendor-replay.json" },
  { directory: "plugins/notes/src/vendor/orca/pdf", manifest: "docs/upstream/ok-parity/orca-replay.json" },
];

export const generatedOkStyles = {
  files: new Set(["packages/editor/src/ok/ok-globals.css", "packages/editor/src/ok/ok-codemirror.css","packages/editor/src/ok/ok-media.css"]),
  source: "packages/editor/src/vendor/open-knowledge/app/src/globals.css",
  generator: "scripts/ok-css-build.mjs",
};

// The two halves of the Ledger chart surface may configure ECharts itself.
// Their ordinary JSX and DOM styles still go through the same author rules.
const ledgerChart = {
  engine: "echarts",
  operations: ["setOption"],
  roles: [
    "color",
    "backgroundColor",
    "textStyle",
    "animation",
    "animationDuration",
    "animationDurationUpdate",
    "animationEasing",
    "animationEasingUpdate",
  ],
};
export const drawingSurfaces = new Map([
  ["plugins/ledger/src/ui/LedgerChart.tsx", ledgerChart],
  ["plugins/ledger/src/ui/LedgerCanvas.tsx", ledgerChart],
]);

/**
 * @param {string} file
 * @param {string} engine
 */
export function professionalDrawing(file, engine) {
  const surface = drawingSurfaces.get(file.replaceAll("\\", "/"));
  return surface && (engine === surface.engine || engine.startsWith(surface.engine + "/")) ? surface : undefined;
}
