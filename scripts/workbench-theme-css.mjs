// All built-in palettes still ship synchronously. Coalesce identical generated
// custom-property declarations under their original, unmodified selectors.
import path from "node:path";

const fallback = ":root:not([data-theme])";
const profile = /^\[data-theme="([a-z][a-z0-9_-]*)"\](?:\[data-mode="(light|dark)"\])?$/u;

function compact(layer) {
  const rows = [];
  const seen = new Set();
  let ended = false;
  for (const node of layer.nodes ?? []) {
    if (node.type === "comment") continue;
    if (node.type === "atrule" || (node.type === "rule" && node.selector === ":root" && rows.length === 0)) {
      if (rows.length) ended = true;
      continue;
    }
    if (ended || node.type !== "rule" || seen.has(node.selector)) return;
    const id = profile.exec(node.selector);
    if (!id && node.selector !== fallback) return;
    const props = new Map();
    for (const decl of node.nodes ?? []) {
      if (
        decl.type !== "decl" ||
        (!decl.prop.startsWith("--") && decl.prop !== "color-scheme") ||
        decl.important ||
        props.has(decl.prop) ||
        decl.raws.value?.raw !== undefined
      )
        return;
      props.set(decl.prop, decl);
    }
    if (!props.size) return;
    rows.push({ rule: node, props, id: id?.[1], mode: id?.[2] });
    seen.add(node.selector);
  }
  if (!rows.length) return;
  // A theme rule and one of its mode rules can match the same element.
  // Refuse even one shared property: reordering it would require a cascade proof.
  for (const a of rows) {
    if (!a.id || a.mode) continue;
    for (const b of rows) if (a.id === b.id && b.mode && [...a.props.keys()].some((p) => b.props.has(p))) return;
  }
  const values = new Map();
  rows.forEach(({ props }, i) => {
    for (const [prop, decl] of props) {
      const key = JSON.stringify([prop, decl.value]);
      const value = values.get(key) ?? {
        prop,
        bytes: Buffer.byteLength(prop) + Buffer.byteLength(decl.value) + 2,
        indices: [],
      };
      value.indices.push(i);
      values.set(key, value);
    }
  });
  const groups = new Map();
  for (const { indices, prop, bytes } of values.values()) {
    if (indices.length < 2) continue;
    const key = indices.join(",");
    const group = groups.get(key) ?? { indices, props: [], bytes: 0 };
    group.props.push(prop);
    group.bytes += bytes;
    groups.set(key, group);
  }
  const first = rows[0].rule;
  for (const { indices, props, bytes } of groups.values()) {
    const selector = indices.map((i) => rows[i].rule.selector).join(", ");
    // Only combine when avoided declaration bytes beat the *entire* new
    // selector list, commas and braces, even before any redundant rule vanishes.
    if ((indices.length - 1) * bytes <= Buffer.byteLength(selector) + 2) continue;
    const grouped = rows[indices[0]].rule.clone({ selector, nodes: [] });
    for (const prop of props) {
      grouped.append(rows[indices[0]].props.get(prop).clone());
      for (const i of indices) rows[i].props.get(prop).remove();
    }
    layer.insertBefore(first, grouped);
  }
  for (const { rule } of rows) if (!rule.nodes?.length) rule.remove();
}

export default function workbenchThemeCss(workspaceRoot) {
  const source = path.resolve(workspaceRoot, "packages/ui/src/styles/themes.generated.css");
  return {
    postcssPlugin: "huhu-compact-generated-theme",
    OnceExit(root) {
      root.walkAtRules("layer", (layer) => {
        if (layer.params === "theme" && layer.source?.input.file && path.resolve(layer.source.input.file) === source)
          compact(layer);
      });
    },
  };
}
