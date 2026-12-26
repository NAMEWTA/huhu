import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import ts from "typescript";
import { expect, test } from "vitest";

const repository = path.resolve(import.meta.dirname, "../../..");
const ui = path.join(repository, "packages/ui");
const source = path.join(ui, "src");
const styles = path.join(source, "styles");
const read = (file: string) => readFileSync(file, "utf8");
const css = (file: string) => postcss.parse(read(file), { from: file });
const normalize = (selector: string) => selector.replace(/\s+/g, " ").trim();
function rules(entry: string, seen = new Set<string>()): Rule[] {
  if (seen.has(entry)) return [];
  seen.add(entry);
  const result: Rule[] = [];
  const tree = css(entry);
  tree.walkRules((rule) => {
    result.push(rule);
  });
  tree.walkAtRules("import", (rule) => {
    const local = /^["'](\.[^"']+)["']/.exec(rule.params)?.[1];
    if (local) result.push(...rules(path.resolve(path.dirname(entry), local), seen));
  });
  return result;
}

const widgets = [
  {
    entry: "resize-handle",
    component: "ResizeHandle",
    marker: ".hu-resize-handle",
    property: "touch-action",
    value: "none",
  },
  { entry: "data-table", component: "DataTable", marker: ".hu-data-table-root", property: "min-width", value: "0" },
  { entry: "step-flow", component: "StepFlow", marker: ".hu-step-flow", property: "display", value: "grid" },
  {
    entry: "swipe-categories",
    component: "SwipeCategoryBar",
    marker: ".hu-swipe-categories",
    property: "display",
    value: "flex",
  },
  {
    entry: "swipe-row",
    component: "SwipeActionRow",
    marker: ".hu-swipe-row-scroller",
    property: "scroll-snap-type",
    value: "x mandatory",
  },
  {
    entry: "master-detail",
    component: "MasterDetailPane",
    marker: ".hu-master-detail",
    property: "display",
    value: "flex",
  },
  {
    entry: "image-transition",
    component: "runSharedImageTransition",
    marker: "::view-transition-group(*.hu-shared-image)",
    property: "animation-duration",
    value: "var(--motion-move)",
  },
] as const;

test("component-owned CSS is not a root import; shared home, notification and table styles remain available", () => {
  const rootRules = rules(path.join(styles, "index.css"));
  const selectors = rootRules.map((rule) => normalize(rule.selector));
  const pkg = JSON.parse(read(path.join(ui, "package.json"))) as { exports: Record<string, string> };
  for (const widget of widgets) {
    expect(selectors).not.toContain(widget.marker);
    const subpath = pkg.exports["./" + widget.entry];
    expect(subpath).toBeDefined();
    const modulePath = path.resolve(ui, subpath!);
    const ast = ts.createSourceFile(modulePath, read(modulePath), ts.ScriptTarget.Latest, true);
    const imports = ast.statements
      .filter(ts.isImportDeclaration)
      .map((item) => (item.moduleSpecifier as ts.StringLiteral).text);
    const owner = imports.find((item) => item.endsWith("-entry.css"));
    expect(owner, widget.entry).toBeDefined();
    const entry = path.resolve(path.dirname(modulePath), owner!);
    const tree = css(entry);
    expect(
      tree.nodes
        .find((node): node is AtRule => node.type === "atrule" && node.name === "layer")
        ?.params.replaceAll(" ", ""),
    ).toBe("theme,tokens,base,vendor,components,shell,modules");
    const ownedRules = rules(entry);
    const owned = ownedRules.find((rule) => normalize(rule.selector) === widget.marker);
    expect(
      owned?.nodes.some((node) => node.type === "decl" && node.prop === widget.property && node.value === widget.value),
    ).toBe(true);
  }
  for (const selector of [
    ".hu-table",
    ".hu-sortable-list",
    ".hu-settings-row",
    ".hu-collapsible-row[data-collapse-finished]",
  ]) {
    expect(selectors).toContain(selector);
  }
});

function tsFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? tsFiles(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

test("all mounted business consumers use the explicit value entry rather than the root barrel", () => {
  const names = new Map<string, string>(widgets.map((widget) => [widget.component, widget.entry]));
  const used = new Set<string>();
  const roots = [path.join(repository, "packages/workbench/src"), path.join(repository, "plugins")];
  for (const file of roots.flatMap(tsFiles)) {
    if (!file.includes(path.sep + "src" + path.sep) || file.includes(path.sep + "node_modules" + path.sep)) continue;
    const body = read(file);
    if (!body.includes("@huhu/ui")) continue;
    const ast = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true);
    for (const item of ast.statements.filter(ts.isImportDeclaration)) {
      const clause = item.importClause;
      if (!clause || clause.isTypeOnly || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) continue;
      for (const element of clause.namedBindings.elements) {
        if (element.isTypeOnly) continue;
        const name = element.propertyName?.text ?? element.name.text;
        const entry = names.get(name);
        if (!entry) continue;
        expect((item.moduleSpecifier as ts.StringLiteral).text, file).toBe("@huhu/ui/" + entry);
        used.add(name);
      }
    }
  }
  expect([...used].sort()).toEqual([...names.keys()].sort());
  const index = path.join(source, "index.ts");
  const ast = ts.createSourceFile(index, read(index), ts.ScriptTarget.Latest, true);
  const exports = ast.statements
    .filter(ts.isExportDeclaration)
    .map((item) => (item.moduleSpecifier as ts.StringLiteral | undefined)?.text);
  for (const widget of widgets) {
    const module = widget.entry === "image-transition" ? "shared-element" : widget.component;
    expect(exports).not.toContain("./components/" + module + ".js");
    expect(exports).not.toContain("./" + widget.entry + ".js");
  }
});

test("image snapshots exclude the workbench root and stop immediately for either reduced-motion setting", () => {
  const entry = path.join(styles, "image-transition-entry.css");
  const snapshots = rules(entry);
  const root = snapshots.find((rule) => rule.selector === ":root");
  expect(root?.nodes).toEqual(
    expect.arrayContaining([expect.objectContaining({ prop: "view-transition-name", value: "none" })]),
  );
  const stops = snapshots.filter((rule) =>
    rule.nodes.some((node) => node.type === "decl" && node.prop === "animation" && node.value === "none"),
  );
  for (const kind of ["group", "old", "new"]) {
    const pseudo = "::view-transition-" + kind + "(*.hu-shared-image)";
    expect(stops.some((rule) => rule.selectors.includes(':root[data-motion="reduced"]' + pseudo))).toBe(true);
    expect(
      stops.some(
        (rule) =>
          rule.selectors.includes(pseudo) &&
          rule.parent?.type === "atrule" &&
          rule.parent.name === "media" &&
          rule.parent.params === "(prefers-reduced-motion: reduce)",
      ),
    ).toBe(true);
  }
});
