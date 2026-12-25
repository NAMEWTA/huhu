import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const ui = "packages/ui/src/styles/";
const shell = "packages/workbench/src/shell/";
const order = "@layer theme, tokens, base, vendor, components, shell, modules;";
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");
function children(file: string) {
  const targets: string[] = [];
  postcss.parse(read(file)).walkAtRules("import", (rule) => {
    const target = /^"(\.[^"]+)"/.exec(rule.params)?.[1];
    if (target) targets.push(path.join(path.dirname(file), target));
  });
  return targets;
}
test("the public shell entry preserves its order but owns no view rules", () => {
  const entry = shell + "shell.css";
  const parsed = postcss.parse(read(entry));
  const selectors: string[] = [];
  parsed.walkRules((rule) => {
    selectors.push(rule.selector);
  });
  expect(selectors).toEqual([]);
  const styles = children(entry);
  expect(new Set(styles).size).toBe(styles.length);
  for (const [file, selectors] of [
    ["window-title-bar.css", [".shell-window-titlebar", ".shell-brand-mark"]],
    ["module-rail.css", [".rail", ".shell-rail-mark"]],
    ["navigation-drawer.css", ['.hu-slide-drawer[data-variant="navigation"]']],
  ] as const) {
    expect(styles).toContain(shell + file);
    const seen: string[] = [];
    postcss.parse(read(shell + file)).walkRules((rule) => {
      seen.push(...rule.selectors);
    });
    for (const selector of selectors) expect(seen, file).toContain(selector);
  }
  for (const file of styles) {
    const source = read(file);
    expect(source.split("\n")[0], file).toBe(order);
    expect(source.trimEnd().split("\n").length, file).toBeLessThan(400);
  }
});
test("shared UI imports concrete style owners, never the seven former catch-all files", () => {
  const dir = ui + "components/";
  expect(readdirSync(path.join(root, dir)).filter((name) => name.endsWith("-etc.css"))).toEqual([]);
  const shared = children(ui + "index.css");
  for (const [name, marker] of [
    ["field-layout", ".hu-field"],
    ["panel-card", ".hu-panel-frame"],
    ["resource-list-layout", ".hu-resource-head"],
    ["combobox-popup", ".hu-combobox-list"],
    ["native-select", ".hu-select"],
  ] as const) {
    const file = dir + name + ".css";
    expect(existsSync(path.join(root, file)), file).toBe(true);
    expect(shared).toContain(file);
    const contents = read(file);
    expect(contents.split("\n")[0]).toBe(order);
    expect(contents.split("\n").length).toBeLessThan(400);
    const ast = postcss.parse(contents);
    const layers: string[] = [];
    ast.walkRules((rule) => {
      if (rule.selectors.includes(marker) && rule.parent?.type === "atrule") layers.push(rule.parent.params);
    });
    expect(layers, file).toContain("components");
  }
  for (const file of ["plugins/homecli/src/ui/workbench-tools.css", "plugins/ssh/src/ui/workbench.css"]) {
    expect(read(file).split("\n")[0], file).toBe(order);
    expect(shared).not.toContain(file);
  }
});

test("terminal workbench styles are owned by ordered feature sheets, not one oversized plugin entry", () => {
  for (const [entry, expected] of [
    [
      "plugins/homecli/src/ui/workbench-tools.css",
      [
        ["workspace-navigation.css", ".homecli-space-frame"],
        ["workspace-tools-machines.css", ".homecli-tool-group-head"],
        ["session-history.css", ".homecli-history-transcript"],
        ["workspace-status.css", ".homecli-relay-notice"],
      ],
    ],
    [
      "plugins/ssh/src/ui/workbench.css",
      [
        ["workbench-directory.css", ".ssh-host-picker"],
        ["connection-panes.css", ".ssh-connection-workspace"],
        ["settings-monitor.css", ".ssh-monitor-card"],
      ],
    ],
  ] as const) {
    const prefix = path.dirname(entry);
    expect(read(entry).split("\n")[0]).toBe(order);
    const ast = postcss.parse(read(entry));
    const entryRules: string[] = [];
    ast.walkRules((rule) => {
      entryRules.push(rule.selector);
    });
    expect(entryRules).toEqual([]);
    expect(children(entry)).toEqual(expected.map(([file]) => path.join(prefix, file)));
    for (const [file, marker] of expected) {
      const css = read(path.join(prefix, file));
      expect(css.split("\n")[0]).toBe(order);
      expect(css.trimEnd().split("\n").length).toBeLessThan(950);
      const matching: string[] = [];
      postcss.parse(css).walkRules((rule) => {
        if (rule.selectors.includes(marker) && rule.parent?.type === "atrule") matching.push(rule.parent.params);
      });
      expect(matching, file).toContain("modules");
    }
  }
});

test("a standalone commit graph reaches the master-detail style owner without visiting another module", () => {
  const graph = read("packages/ui/src/components/CommitGraph.tsx");
  const entry = read("packages/ui/src/master-detail.ts");
  expect(graph).toContain('import { MasterDetailPane } from "../master-detail.js";');
  expect(graph).not.toContain('from "./MasterDetailPane.js"');
  expect(entry).toContain('import "./styles/master-detail-entry.css";');
  expect(children(ui + "master-detail-entry.css")).toContain(ui + "components/master-detail.css");
  const masterRules: string[] = [];
  postcss.parse(read(ui + "components/master-detail.css")).walkRules((rule) => {
    if (rule.selectors.includes('.hu-master-detail[data-layout="split"] > .hu-master-detail-master')) {
      rule.walkDecls("width", (decl) => {
        masterRules.push(decl.value);
      });
    }
  });
  expect(masterRules).toContain("var(--hu-master-width, 292px)");
});
