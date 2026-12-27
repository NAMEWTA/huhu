import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import ts from "typescript";
import { expect, test } from "vitest";

const workspace = path.resolve(import.meta.dirname, "../../..");
const ui = path.join(workspace, "packages/ui/src");
const css = path.join(ui, "styles");
const rules = (file: string) => postcss.parse(readFileSync(file, "utf8"), { from: file });
const normalize = (selector: string) => selector.replace(/\s+/g, " ").trim();
function reachableStyles(entry: string, seen = new Set<string>()): Rule[] {
  if (seen.has(entry)) return [];
  seen.add(entry);
  const result: Rule[] = [];
  const tree = rules(entry);
  tree.walkRules((rule) => {
    result.push(rule);
  });
  tree.walkAtRules("import", (rule) => {
    const target = /^["']([^"']+)["']/.exec(rule.params)?.[1];
    if (target?.startsWith(".")) result.push(...reachableStyles(path.resolve(path.dirname(entry), target), seen));
  });
  return result;
}

function imports(file: string) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  return source.statements.filter(ts.isImportDeclaration).flatMap((item) => {
    if (!ts.isStringLiteral(item.moduleSpecifier)) return [];
    return [{ source: item.moduleSpecifier.text, clause: item.importClause }];
  });
}

function sourceFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(root, entry.name);
    return entry.isDirectory() ? sourceFiles(name) : /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [name] : [];
  });
}

test("the retired public Git-history subpath cannot resolve and the presentation subpath owns only the graph views", () => {
  const resolve = createRequire(import.meta.url).resolve;
  const retired = "@huhu/ui/git-history";
  const view = "@huhu/ui/commit-graph-view";
  let failure: unknown;
  try {
    resolve(retired);
  } catch (error) {
    failure = error;
  }
  expect(failure).toMatchObject({ code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
  const manifest = JSON.parse(readFileSync(path.join(workspace, "packages/ui/package.json"), "utf8")) as {
    exports: Record<string, string>;
  };
  expect(Object.hasOwn(manifest.exports, "./git-history")).toBe(false);
  expect(existsSync(path.join(ui, "git-history.ts"))).toBe(false);
  expect(manifest.exports["./commit-graph-view"]).toBe("./src/commit-graph-view.ts");
  const target = resolve(view);
  expect(target).toBe(path.join(ui, "commit-graph-view.ts"));
  const source = ts.createSourceFile(target, readFileSync(target, "utf8"), ts.ScriptTarget.Latest, true);
  const reexports = source.statements.map((statement) => {
    if (
      !ts.isExportDeclaration(statement) ||
      statement.exportClause ||
      !statement.moduleSpecifier ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      throw new Error("Expected only presentation reexports");
    return statement.moduleSpecifier.text;
  });
  expect(reexports).toEqual(["./components/CommitGraph.js", "./components/GitFileComparison.js"]);
  const consumers: string[] = [];
  for (const plugin of ["homecli", "versioning"]) {
    for (const file of sourceFiles(path.join(workspace, "plugins", plugin, "src"))) {
      for (const { source } of imports(file)) {
        expect(source, file).not.toBe(retired);
        if (source === view) consumers.push(path.relative(workspace, file).split(path.sep).join("/"));
      }
    }
  }
  expect(consumers.sort()).toEqual([
    "plugins/homecli/src/ui/WorkbenchChanges.tsx",
    "plugins/homecli/src/ui/WorkspaceGraphInspection.tsx",
    "plugins/versioning/src/ui/VaultCommitGraph.tsx",
    "plugins/versioning/src/ui/sync/SyncComparisonView.tsx",
    "plugins/versioning/src/ui/versioning-location.ts",
  ]);
});

const owner = path.join(css, "components/terminal.css");
test("the seven-layer terminal entry, not root styles, owns the xterm vendor and all terminal-only rules", () => {
  const global = rules(path.join(css, "index.css"));
  const vendorLayers: string[] = [];
  global.walkAtRules("import", (rule) => {
    if (rule.params.includes("@xterm/xterm")) vendorLayers.push(rule.params);
  });
  expect(vendorLayers).toEqual([]);
  const globalRules = reachableStyles(path.join(css, "index.css"));
  expect(
    globalRules.filter((rule) => /\.(?:xterm(?:[- .:#[]|$)|hu-terminal(?:[- .:#[]|$))/.test(rule.selector)),
  ).toEqual([]);
  const entry = rules(owner);
  const layers = entry.nodes.filter((node): node is AtRule => node.type === "atrule" && node.name === "layer");
  expect(layers[0]?.params.replaceAll(" ", "")).toBe("theme,tokens,base,vendor,components,shell,modules");
  const vendor: string[] = [];
  entry.walkAtRules("import", (rule) => {
    vendor.push(rule.params);
  });
  expect(vendor).toEqual(['"@xterm/xterm/css/xterm.css" layer(vendor)']);
  const baseRules = layers
    .find((layer) => layer.params === "base")!
    .nodes!.filter((node): node is Rule => node.type === "rule");
  const componentRules = layers
    .find((layer) => layer.params === "components")!
    .nodes!.filter((node): node is Rule => node.type === "rule");
  expect(baseRules.map(({ selector }) => normalize(selector))).toEqual([
    ".hu-terminal-wrap",
    ".hu-split .hu-terminal-wrap",
    ".hu-terminal",
    ".hu-terminal-highlight-layer",
    ".hu-terminal-highlight-layer > span",
    ".hu-terminal-overlay",
    '.hu-terminal-wrap[data-state="paused"] > .hu-terminal-overlay',
    ".hu-terminal-search",
    ".hu-terminal-search > .hu-icon-btn",
    '.hu-terminal-search :is(form, button, input:where(:not([type="radio"], [type="checkbox"], [type="range"], [type="hidden"])))',
    ".hu-terminal-search form",
    '.hu-terminal-search form :is(button, input[type="search"])',
    '.hu-terminal-search input[type="search"]',
    ".hu-terminal-search p",
  ]);
  expect(componentRules.map(({ selector }) => selector)).toEqual([".hu-terminal-dark", ".hu-terminal-mobile-controls"]);
  const properties = (rule: Rule) =>
    Object.fromEntries(rule.nodes.filter((node) => node.type === "decl").map(({ prop, value }) => [prop, value]));
  expect(properties(baseRules[0]!)).toMatchObject({ position: "relative", display: "flex", "min-height": "240px" });
  expect(properties(baseRules[1]!)).toMatchObject({ "min-height": "0" });
  expect(properties(baseRules[7]!)).toMatchObject({ position: "absolute" });
  expect(properties(componentRules[0]!)).toMatchObject({
    "--term-bg": "var(--terminal-surface)",
    "--term-fg": "var(--terminal-ink)",
  });
  expect(properties(componentRules[1]!)).toMatchObject({ display: "flex", "flex-wrap": "wrap" });
  expect(
    imports(path.join(ui, "terminal.ts")).some(({ source }) => source === "./styles/components/terminal.css"),
  ).toBe(true);
});

test("business terminal renderers import values through the terminal subpath, not the global barrel", () => {
  const found = new Set<string>();
  for (const plugin of ["homecli", "ssh"]) {
    for (const file of sourceFiles(path.join(workspace, "plugins", plugin, "src/ui"))) {
      for (const { source, clause } of imports(file)) {
        if (!clause || clause.isTypeOnly || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) continue;
        for (const element of clause.namedBindings.elements) {
          if (
            !element.isTypeOnly &&
            ["TerminalView", "MobileTerminalControls"].includes(element.propertyName?.text ?? element.name.text)
          ) {
            expect(source, file).toBe("@huhu/ui/terminal");
            found.add(plugin);
          }
        }
      }
    }
  }
  expect([...found].sort()).toEqual(["homecli", "ssh"]);
});

test("specialized review, git history, plain file trees and diagnostic status are never owned by global CSS", () => {
  const selectors = reachableStyles(path.join(css, "index.css")).map((rule) => rule.selector);
  for (const marker of [
    ".hu-review-diff",
    ".hu-commit-graph-page",
    ".hu-file-tree",
    ".hu-change-file-tree",
    ".hu-status-tree",
  ]) {
    expect(
      selectors.some((selector) => selector.includes(marker)),
      marker,
    ).toBe(false);
  }
  for (const [entry, marker] of [
    ["review-entry.css", ".hu-review-diff"],
    ["git-history-entry.css", ".hu-commit-graph-page"],
    ["file-tree-entry.css", ".hu-file-tree"],
    ["status-tree-entry.css", ".hu-status-tree"],
  ])
    expect(
      reachableStyles(path.join(css, entry!)).some(
        (rule) => rule.selector === marker || rule.selector.includes(marker!),
      ),
    ).toBe(true);
});
