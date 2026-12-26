import style33 from "@huhu/ui/style-parts/workbench-agent-options.css?url";
import style34 from "@huhu/ui/style-parts/workbench-task-selection.css?url";
import style41 from "@huhu/ui/style-parts/workbench-suggestions.css?url";
import style61 from "@huhu/ui/style-parts/workbench-notice-drawer.css?url";
import style81 from "@huhu/ui/style-parts/workbench-quick-entry.css?url";
import style82 from "@huhu/ui/style-parts/workbench-detail-fields.css?url";
import style101 from "@huhu/workbench/style-parts/workbench-system-resources.css?url";
import { ensureRendererStyles, type RendererStyleSlot } from "./renderer-style-slots.js";

// Only the two hosted renderers opt in. Public styled-* consumers already
// install the entire canonical UI + shell sheets in their declared order.
const hosted = new WeakSet<Document>();
export function enableFeatureSkin(doc: Document) {
  hosted.add(doc);
}
const suggestions = [41, style41] as const;
const fields = [82, style82] as const;
const resources = [101, style101] as const;
const slots = {
  tasks: [[34, style34], suggestions, [81, style81], fields],
  homecli: [[33, style33]],
  notifications: [[61, style61]],
  plugins: [fields, resources],
  safe: [fields, resources],
  mcp: [fields],
  system: [resources],
  settings: [suggestions, resources],
  versioning: [suggestions],
} as const satisfies Record<string, readonly RendererStyleSlot[]>;

export function prepareFeatureSkin(feature: keyof typeof slots, doc = globalThis.document) {
  return hosted.has(doc) ? ensureRendererStyles(slots[feature], doc) : Promise.resolve();
}

export async function withFeatureSkin<T>(feature: keyof typeof slots, code: Promise<T>) {
  const [view] = await Promise.all([code, prepareFeatureSkin(feature)]);
  return view;
}
