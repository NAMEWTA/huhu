import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import ts from "typescript";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const unowned = new Set([
  "badge-accent",
  "badge-error",
  "badge-info",
  "badge-neutral",
  "badge-purple",
  "blue",
  "green",
  "violet",
  "huhu-reading-task",
  "huhu-markdown-reading",
  "knowledge-container",
]);
const retired = new Set([
  ...unowned,
  "hu-health-check",
  "hu-health-hero",
  "hu-health-notification",
  "hu-plugin-detail-top",
  "notes-reading-pane",
  "notes-source-pane",
  "shell-date-help-grid",
  "shell-desktop-layer",
  "shell-desktop-layer-grid",
  "shell-health-check-icon",
  "shell-health-orb",
  "shell-home-footnote",
  "shell-home-grid",
  "shell-home-main-column",
  "shell-home-side-column",
  "shell-knowledge-inline-check",
  "shell-nav-module-description",
  "shell-permission-tags",
  "shell-task-open",
]);
// Each branch must *positively require* a retired class: a negative pseudo, a
// live alternative in a comma-list, or an unknown ownership is not evidence.
function exclusivelyHistorical(selector: string) {
  return selectorParser()
    .astSync(selector)
    .nodes.every((branch) => {
      const classes = new Set<string>();
      return branch.nodes.some((node) => {
        if (node.type === "combinator") classes.clear();
        if (node.type !== "class") return false;
        classes.add(node.value);
        return retired.has(node.value) || (classes.has("notes-editor-body") && classes.has("is-split"));
      });
    });
}
test("global and Notes entries no longer ship rules whose every alternative belonged to a removed view", () => {
  const extra: string[] = [];
  const visited = new Set<string>();
  function inspect(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const sheet = postcss.parse(read(file), { from: file });
    sheet.walkRules((rule) => {
      if (exclusivelyHistorical(rule.selector)) extra.push(file + ":" + rule.source?.start?.line);
      // Removed aliases used to share a declaration with the live hu-badge and layout variants.
      selectorParser()
        .astSync(rule.selector)
        .walkClasses((node) => {
          if (unowned.has(node.value)) extra.push(file + ":" + node.value);
        });
    });
    sheet.walkAtRules("import", (node) => {
      const target = /^["\x27](\.[^"\x27]+)["\x27]/.exec(node.params)?.[1];
      if (target) inspect(path.join(path.dirname(file), target));
    });
  }
  for (const file of [
    "packages/ui/src/styles/index.css",
    "packages/workbench/src/shell/shell.css",
    "plugins/notes/src/ui/notes.css",
  ])
    inspect(file);
  expect(extra).toEqual([]);
  expect(exclusivelyHistorical(".live:not(.shell-home-grid)")).toBe(false);
  expect(exclusivelyHistorical(".shell-home-grid, .live")).toBe(false);
  expect(exclusivelyHistorical(".is-split.notes-editor-body > .markdown")).toBe(true);
  expect(exclusivelyHistorical(".notes-editor-body .is-split")).toBe(false);
  expect(exclusivelyHistorical(".notes-editor-body:not(.is-split)")).toBe(false);
  expect(exclusivelyHistorical('.notes-editor-surface[data-testid="notes-reading-pane"]')).toBe(false);
});

function descendants<T extends ts.Node>(root: ts.Node, guard: (node: ts.Node) => node is T): T[] {
  const found: T[] = [];
  const visit = (node: ts.Node) => {
    if (guard(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

function jsxAttr(node: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string, value: string) {
  return node.attributes.properties.some(
    (attr) =>
      ts.isJsxAttribute(attr) &&
      attr.name.getText() === name &&
      attr.initializer &&
      ts.isStringLiteral(attr.initializer) &&
      attr.initializer.text === value,
  );
}

function assertPluginDirectoryOwner(prefix: string) {
  const parse = (name: string) =>
    ts.createSourceFile(name, read(prefix + name), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const module = parse("plugins/PluginCenterModule.tsx");
  const imports = module.statements.filter(ts.isImportDeclaration);
  const imported = imports.find(
    (node) => ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./PluginCenterDirectory.js",
  );
  const names = imported?.importClause?.namedBindings;
  expect(imported?.importClause?.isTypeOnly).toBe(false);
  expect(
    names &&
      ts.isNamedImports(names) &&
      names.elements.some(
        (item) => !item.isTypeOnly && item.name.text === "PluginCenterDirectory" && !item.propertyName,
      ),
    "module must import the real directory component",
  ).toBe(true);
  expect(
    imports.some(
      (node) =>
        !node.importClause &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === "./plugin-center.css",
    ),
    "module must load the same plugin-center.css",
  ).toBe(true);

  const shell = descendants(module, ts.isFunctionDeclaration).find((node) => node.name?.text === "PluginCenter");
  expect(shell).toBeDefined();
  const directory = descendants(shell!, ts.isVariableDeclaration).find(
    (node) => ts.isIdentifier(node.name) && node.name.text === "directory",
  );
  expect(directory?.initializer).toBeDefined();
  const view = directory!.initializer!;
  const element = ts.isParenthesizedExpression(view) ? view.expression : view;
  expect(
    ts.isJsxSelfClosingElement(element) && element.tagName.getText() === "PluginCenterDirectory",
    "the visible directory is the imported JSX component",
  ).toBe(true);
  const placements = descendants(shell!, ts.isJsxExpression)
    .filter((node) => node.expression && ts.isIdentifier(node.expression) && node.expression.text === "directory")
    .map((node) => node.parent)
    .filter(ts.isJsxElement);
  expect(
    placements.some(
      ({ openingElement }) =>
        openingElement.tagName.getText() === "aside" && jsxAttr(openingElement, "className", "hu-resource-pane"),
    ),
    "wide pane renders the same directory",
  ).toBe(true);
  expect(
    placements.some((node) => {
      if (
        node.openingElement.tagName.getText() !== "div" ||
        !jsxAttr(node.openingElement, "className", "shell-plugin-center-directory")
      )
        return false;
      for (let parent: ts.Node | undefined = node.parent; parent; parent = parent.parent) {
        if (
          ts.isJsxElement(parent) &&
          parent.openingElement.tagName.getText() === "SlideDrawer" &&
          jsxAttr(parent.openingElement, "testId", "plugin-list-drawer")
        )
          return true;
      }
      return false;
    }),
    "the real narrow drawer renders the same directory",
  ).toBe(true);

  const renderer = parse("plugins/PluginCenterDirectory.tsx");
  const owner = renderer.statements
    .filter(ts.isFunctionDeclaration)
    .find(
      (node) =>
        node.name?.text === "PluginCenterDirectory" &&
        node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
    );
  expect(owner).toBeDefined();
  const markers = descendants(owner!, ts.isJsxElement).filter(
    (node) =>
      node.openingElement.tagName.getText() === "span" &&
      jsxAttr(node.openingElement, "className", "shell-plugin-mini-icon"),
  );
  expect(markers).toHaveLength(1);
  expect(
    markers.some((node) => {
      for (let parent: ts.Node | undefined = node.parent; parent; parent = parent.parent) {
        if (
          ts.isJsxElement(parent) &&
          parent.openingElement.tagName.getText() === "ContentButton" &&
          jsxAttr(parent.openingElement, "variant", "navigation") &&
          jsxAttr(parent.openingElement, "data-testid", "plugin-row")
        )
          return true;
      }
      return false;
    }),
    "icon is real JSX inside the selectable directory row, not a source comment",
  ).toBe(true);
}

test("the active replacement views still have each visible layout in their actual stylesheet", () => {
  assertPluginDirectoryOwner("packages/workbench/src/");
  for (const [renderer, style, marker] of [
    ["home/Dashboard.tsx", "home/dashboard.css", "hu-dashboard"],
    ["settings/AboutPage.tsx", "settings/about.css", "shell-about-hero"],
    ["plugins/PluginCenterDirectory.tsx", "plugins/plugin-center.css", "shell-plugin-mini-icon"],
    ["health/HealthModule.tsx", "health/health.css", "shell-diagnostic-inbox"],
  ] as const) {
    const prefix = "packages/workbench/src/";
    expect(read(prefix + renderer)).toContain(marker);
    let owns = false;
    postcss.parse(read(prefix + style)).walkRules((rule) => {
      for (const branch of selectorParser().astSync(rule.selector).nodes)
        if (branch.nodes.some((n) => n.type === "class" && n.value === marker)) owns = true;
    });
    expect(owns, marker).toBe(true);
  }
});
