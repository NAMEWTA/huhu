// Keep the active theme and its fallback synchronous. Coalesce identical generated
// custom-property declarations under their original, unmodified selectors.
import { readFileSync } from "node:fs";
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

// The workbench ships the editor, file tree and comment panel with the
// synchronous token map. The standalone harness uses only okScopePlugin and
// needs all the original fallback values. Never prune a descendant .dark root.
function compactEditorRoot(root, tokens, { result, postcss }) {
  result.messages.push({ type: "dependency", plugin: "huhu-compact-generated-theme", file: tokens });
  const source = readFileSync(tokens, "utf8");
  if (/\brevert(?:-layer)?\b/u.test(source)) return;
  const map = postcss.parse(source, { from: tokens });
  const reserved = map.nodes.find(
    (node) => node.type === "atrule" && node.name === "layer" && node.params === "vendor",
  );
  const order = reserved?.nodes?.find((node) => node.type === "atrule" && node.name === "layer" && !node.nodes);
  const layers = order?.params.split(",").map((name) => name.trim());
  if (!layers?.includes("ok-rules") || layers.indexOf("ok-host") <= layers.indexOf("ok-rules")) return;

  const mapped = new Set();
  for (const layer of map.nodes) {
    if (layer.type !== "atrule" || layer.name !== "layer" || layer.params !== "vendor.ok-host") continue;
    for (const rule of layer.nodes ?? []) {
      if (rule.type !== "rule" || rule.selector !== ".ok-root") continue;
      for (const decl of rule.nodes) {
        if (decl.type !== "decl" || !decl.prop.startsWith("--")) continue;
        if (!decl.important && /^(?:inherit|var\(--[\w-]+\))$/u.test(decl.value)) mapped.add(decl.prop);
      }
    }
  }
  for (const layer of root.nodes) {
    if (layer.type !== "atrule" || layer.name !== "layer" || layer.params !== "vendor.ok-rules") continue;
    for (const rule of layer.nodes ?? []) {
      if (rule.type !== "rule" || rule.selector !== ".ok-root") continue;
      rule.each((decl) => {
        if (decl.type === "decl" && !decl.important && mapped.has(decl.prop)) decl.remove();
      });
    }
  }
}

// Only the two workbench entries split the generated palette. The public UI
// stylesheet still owns every declaration. The split is by property across all
// selectors and media queries so insertion order cannot change theme values.
const moduleColor = /^--(?:term-|syntax-|diff-|tag-[1235678](?:-|$))/u;

function projectPalette(layer, modules) {
  layer.walkDecls((decl) => {
    if (moduleColor.test(decl.prop) !== modules) decl.remove();
  });
  layer.walkRules((rule) => {
    if (!rule.nodes.length) rule.remove();
  });
}

export default function workbenchThemeCss(workspaceRoot) {
  const globals = path.resolve(workspaceRoot, "packages/editor/src/ok/ok-globals.css");
  const tokens = path.resolve(workspaceRoot, "packages/editor/src/rich/token-map.css");
  const styles = path.resolve(workspaceRoot, "packages/ui/src/styles");
  const source = path.join(styles, "themes.generated.css");
  const access = path.join(styles, "style-parts/workbench-appearance.css");
  const palette = path.join(styles, "style-parts/workbench-module-palette.css");
  return {
    postcssPlugin: "huhu-compact-generated-theme",
    OnceExit(root, helpers) {
      if (root.source?.input.file && path.resolve(root.source.input.file) === globals)
        compactEditorRoot(root, tokens, helpers);
      // Vite can replace ?url with ?transform-only before running PostCSS.
      const file = root.source?.input.file?.split(/[?#]/u, 1)[0];
      const entry = file && path.resolve(file);
      root.walkAtRules("layer", (layer) => {
        if (layer.params !== "theme" || !layer.source?.input.file || path.resolve(layer.source.input.file) !== source)
          return;
        compact(layer);
        if (entry === access || entry === palette) projectPalette(layer, entry === palette);
      });
    },
  };
}
