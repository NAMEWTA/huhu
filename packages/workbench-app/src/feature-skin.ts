import style20 from "@huhu/ui/style-parts/workbench-page-body.css?url";
import style22 from "@huhu/ui/style-parts/workbench-module-buttons.css?url";
import style24 from "@huhu/ui/style-parts/workbench-tree-row.css?url";
import style27 from "@huhu/ui/style-parts/workbench-switch.css?url";
import style28 from "@huhu/ui/style-parts/workbench-module-motion.css?url";
import style29 from "@huhu/ui/style-parts/workbench-module-fields.css?url";
import style30 from "@huhu/ui/style-parts/workbench-module-page-content.css?url";
import style33 from "@huhu/ui/style-parts/workbench-agent-options.css?url";
import style34 from "@huhu/ui/style-parts/workbench-task-selection.css?url";
import style36 from "@huhu/ui/style-parts/workbench-resource-pane.css?url";
import style37 from "@huhu/ui/style-parts/workbench-settings-groups.css?url";
import style38 from "@huhu/ui/style-parts/workbench-system-tools.css?url";
import style41 from "@huhu/ui/style-parts/workbench-suggestions.css?url";
import style56 from "@huhu/ui/style-parts/workbench-preview-drawer.css?url";
import style57 from "@huhu/ui/style-parts/workbench-form-surface.css?url";
import style59 from "@huhu/ui/style-parts/workbench-tables.css?url";
import style61 from "@huhu/ui/style-parts/workbench-collapsible-rows.css?url";
import style62 from "@huhu/ui/style-parts/workbench-notice-drawer.css?url";
import style63 from "@huhu/ui/style-parts/workbench-module-tab-layouts.css?url";
import style71 from "@huhu/ui/style-parts/workbench-copy-feedback.css?url";
import style74 from "@huhu/ui/style-parts/workbench-personal-rows.css?url";
import style75 from "@huhu/ui/style-parts/workbench-ledger-cards.css?url";
import style76 from "@huhu/ui/style-parts/workbench-reorder.css?url";
import style78 from "@huhu/ui/style-parts/workbench-dashboard-controls.css?url";
import style79 from "@huhu/ui/style-parts/workbench-note-tabs.css?url";
import style81 from "@huhu/ui/style-parts/workbench-quick-entry.css?url";
import style82 from "@huhu/ui/style-parts/workbench-detail-fields.css?url";
import style83 from "@huhu/ui/style-parts/workbench-detail-controls.css?url";
import style101 from "@huhu/workbench/style-parts/workbench-system-resources.css?url";
import style102 from "@huhu/ui/style-parts/workbench-module-palette.css?url";
import { ensureRendererStyles, type RendererStyleSlot } from "./renderer-style-slots.js";

// Only the two hosted renderers opt in. Public styled-* consumers already
// install the entire canonical UI + shell sheets in their declared order.
const hosted = new WeakSet<Document>();
export function enableFeatureSkin(doc: Document) {
  hosted.add(doc);
}
const moduleFields = [29, style29] as const;
const moduleContent = [30, style30] as const;
const groups = [37, style37] as const;
const moduleTabs = [63, style63] as const;
const motion = [28, style28] as const;
const formSurface = [57, style57] as const;
const copyFeedback = [71, style71] as const;
const details = [83, style83] as const;
const pageLayout = [20, style20] as const;
const rows = [22, style22] as const;
const tree = [24, style24] as const;
const toggle = [27, style27] as const;
const resourcePane = [36, style36] as const;
const systemTools = [38, style38] as const;
const sorting = [76, style76] as const;
const tables = [59, style59] as const;
// SwipeActionRow also uses CollapsibleRow for the detached exit phase.
// A first visit cannot depend on the notification drawer already being open.
const collapsible = [61, style61] as const;
// Terminal, syntax, diff and domain tag colours must be ready with their first consumer.
const palette = [102, style102] as const;
const ssh = [moduleFields, rows, toggle, [56, style56], tables, collapsible, sorting, palette] as const;
const suggestions = [41, style41] as const;
const fields = [82, style82] as const;
const resources = [101, style101] as const;
const slots = {
  // DashboardGrid uses the hook directly for single-column reordering and live announcements.
  home: [sorting, [78, style78]],
  palette: [palette],
  syncSettings: [motion],
  rows: [rows],
  notes: [
    moduleFields,
    moduleContent,
    motion,
    formSurface,
    copyFeedback,
    rows,
    tree,
    toggle,
    resourcePane,
    tables,
    collapsible,
    sorting,
    [79, style79],
    palette,
  ],
  ledger: [moduleContent, formSurface, pageLayout, rows, toggle, tables, [75, style75], sorting, palette],
  reorder: [sorting],
  ssh,
  sshFiles: [moduleContent, groups, ...ssh],
  sshWorkspace: [moduleTabs, ...ssh],
  sshModule: [moduleContent, groups, moduleTabs, motion, formSurface, copyFeedback, details, resourcePane, ...ssh],
  tasks: [
    moduleFields,
    moduleContent,
    motion,
    formSurface,
    copyFeedback,
    rows,
    toggle,
    [34, style34],
    suggestions,
    tables,
    collapsible,
    [81, style81],
    fields,
    palette,
  ],
  mail: [moduleContent, motion, formSurface, copyFeedback, details, pageLayout, rows, toggle, collapsible],
  automations: [moduleFields, moduleContent, motion, formSurface, rows, toggle, tables],
  homecli: [
    moduleFields,
    moduleContent,
    motion,
    formSurface,
    copyFeedback,
    details,
    rows,
    tree,
    toggle,
    [33, style33],
    palette,
  ],
  notifications: [collapsible, [62, style62]],
  plugins: [moduleContent, toggle, resourcePane, systemTools, tables, sorting, fields, resources],
  safe: [
    moduleFields,
    moduleContent,
    motion,
    copyFeedback,
    details,
    rows,
    toggle,
    systemTools,
    tables,
    collapsible,
    [74, style74],
    fields,
    resources,
    palette,
  ],
  tools: [moduleFields, copyFeedback, pageLayout, rows, toggle, fields],
  mcp: [moduleContent, copyFeedback, rows, toggle, tables, collapsible, fields],
  system: [moduleContent, motion, tables, collapsible, resources],
  gateway: [rows, tables, resources],
  settings: [
    moduleFields,
    moduleContent,
    groups,
    copyFeedback,
    rows,
    toggle,
    systemTools,
    suggestions,
    tables,
    collapsible,
    resources,
  ],
  versioning: [moduleFields, moduleContent, motion, copyFeedback, pageLayout, rows, suggestions, collapsible, palette],
} as const satisfies Record<string, readonly RendererStyleSlot[]>;

export function prepareFeatureSkin(feature: keyof typeof slots, doc = globalThis.document) {
  return hosted.has(doc) ? ensureRendererStyles(slots[feature], doc) : Promise.resolve();
}

export async function withFeatureSkin<T>(feature: keyof typeof slots, code: Promise<T>) {
  const [view] = await Promise.all([code, prepareFeatureSkin(feature)]);
  return view;
}
