import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const ui = "packages/ui/src/styles/";
const shell = "packages/workbench/src/shell/";
const order = "@layer theme, tokens, base, vendor, components, shell, modules;";
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");
function children(file: string, direct = false) {
  const targets: string[] = [];
  postcss.parse(read(file)).walkAtRules("import", (rule) => {
    if (direct && /\blayer\(/.test(rule.params)) return;
    const target = /^"(\.[^"]+)"/.exec(rule.params)?.[1];
    if (target) targets.push(path.posix.join(path.posix.dirname(file), target));
  });
  return targets;
}
test("Markdown typography stays in the public stylesheet and task skin without entering Home", () => {
  const typography = ui + "components/task-markdown.css";
  const workspace = ui + "style-parts/workbench-workspace-page-content.css";
  const task = ui + "style-parts/workbench-task-selection.css";
  for (const file of children(workspace))
    postcss.parse(read(file)).walkRules((rule) => {
      expect(rule.selector, file).not.toMatch(/\.markdown\b/);
    });
  for (const file of [ui + "index.css", task]) {
    const entries = children(file);
    expect(entries.filter((path) => path === typography)).toHaveLength(1);
    expect(entries.indexOf(typography)).toBe(entries.indexOf(ui + "components/task-selection.css") - 1);
    expect(read(file)).toContain('components/task-markdown.css" layer(components)');
  }
  const selectors = new Set<string>();
  postcss.parse(read(typography)).walkRules((rule) => {
    for (const selector of rule.selectors) {
      expect(selector).toMatch(/^\.markdown\b/);
      selectors.add(selector);
    }
  });
  for (const selector of [".markdown", ".markdown h2", ".markdown th", ".markdown img", ".markdown a:hover"])
    expect(selectors.has(selector), selector).toBe(true);
});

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
  // External layer() imports are owned by the entry. Standalone components declare their own order.
  const direct = children(ui + "index.css", true).filter((file) => file.startsWith(dir));
  for (const file of direct) {
    const source = read(file);
    expect(source.split("\n")[0], file).toBe(order);
    expect(source.trimEnd().split("\n").length, file).toBeLessThan(400);
  }
  for (const [name, marker] of [
    ["field-layout", ".hu-field"],
    ["panel-card", ".hu-panel-frame"],
    ["resource-list-layout", ".hu-resource-head"],
    ["combobox-popup", ".hu-combobox-list"],
    ["native-select", ".hu-select"],
  ] as const) {
    const file = dir + name + ".css";
    expect(existsSync(path.join(root, file)), file).toBe(true);
    expect(direct).toContain(file);
    const ast = postcss.parse(read(file));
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

test("the shortcut key-cap owner is available before opening the access tour and has one source", () => {
  const file = ui + "components/shortcut-kbd.css";
  const publicEntry = ui + "index.css";
  const accessEntry = ui + "style-parts/workbench-control-surfaces.css";
  const lateEntry = ui + "style-parts/workbench-workspace-details.css";
  for (const entry of [publicEntry, accessEntry]) {
    expect(
      children(entry).filter((child) => child === file),
      entry,
    ).toEqual([file]);
    const imports: string[] = [];
    postcss.parse(read(entry)).walkAtRules("import", (rule) => {
      imports.push(rule.params);
    });
    const local = entry === publicEntry ? "./components/" : "../components/";
    expect(imports).toContain(`"${local}shortcut-kbd.css" layer(components)`);
    expect(imports.indexOf(`"${local}shortcut-kbd.css" layer(components)`)).toBe(
      imports.indexOf(`"${local}core.css" layer(components)`) + 1,
    );
  }
  expect(children(lateEntry)).not.toContain(file);
  const selectors = [".hu-shortcut-kbd", ".hu-shortcut-kbd > kbd"];
  for (const selector of selectors) {
    const owners: string[] = [];
    for (const name of readdirSync(path.join(root, ui + "components/")).filter((name) => name.endsWith(".css"))) {
      const candidate = ui + "components/" + name;
      postcss.parse(read(candidate)).walkRules((rule) => {
        if (rule.selectors.includes(selector)) owners.push(candidate);
      });
    }
    expect(owners, selector).toEqual([file]);
  }
  const decls: Array<[string, string, string]> = [];
  postcss.parse(read(file)).walkRules((rule) => {
    rule.walkDecls((decl) => {
      decls.push([rule.selector, decl.prop, decl.value]);
    });
  });
  expect(decls).toContainEqual([".hu-shortcut-kbd", "display", "inline-flex"]);
  expect(decls).toContainEqual([".hu-shortcut-kbd > kbd", "border-block-end-width", "2px"]);
});

test("terminal workbench styles are owned by ordered feature sheets, not one oversized plugin entry", () => {
  for (const [entry, expected] of [
    [
      "plugins/homecli/src/ui/workbench-tools.css",
      [
        ["workspace-navigation-shell.css", ".homecli-workbench-root"],
        ["workspace-navigation-tree.css", ".homecli-machine-row"],
        ["workspace-navigation.css", ".homecli-space-frame"],
        ["workspace-tools-machines.css", ".homecli-tool-group-head"],
        ["session-history.css", ".homecli-history-transcript"],
        ["workspace-status.css", ".homecli-relay-notice"],
      ],
    ],
    [
      "plugins/ssh/src/ui/workbench.css",
      [
        ["workbench-sidebar.css", ".ssh-workbench-grid"],
        ["workbench-directory.css", ".ssh-host-picker"],
        ["connection-panes.css", ".ssh-connection-workspace"],
        ["settings-monitor.css", ".ssh-monitor-card"],
      ],
    ],
  ] as const) {
    const prefix = path.posix.dirname(entry);
    expect(read(entry).split("\n")[0]).toBe(order);
    const ast = postcss.parse(read(entry));
    const entryRules: string[] = [];
    ast.walkRules((rule) => {
      entryRules.push(rule.selector);
    });
    expect(entryRules).toEqual([]);
    expect(children(entry)).toEqual(expected.map(([file]) => path.posix.join(prefix, file)));
    for (const [file, marker] of expected) {
      const css = read(path.posix.join(prefix, file));
      expect(css.split("\n")[0]).toBe(order);
      expect(css.trimEnd().split("\n").length, file).toBeLessThanOrEqual(400);
      const matching: string[] = [];
      postcss.parse(css).walkRules((rule) => {
        if (rule.selectors.includes(marker) && rule.parent?.type === "atrule") matching.push(rule.parent.params);
      });
      expect(matching, file).toContain("modules");
    }
  }
});

test("knowledge and bound-file styles retain ordered feature owners and responsive tail rules", () => {
  for (const [entry, expected, remainingMarker] of [
    [
      "plugins/notes/src/ui/knowledge-surfaces.css",
      [
        ["knowledge-list-details.css", ".notes-kn-detail-footer"],
        ["knowledge-wiki-content.css", ".notes-kn-wiki-nav"],
        ["knowledge-review-evidence.css", ".notes-kn-timeline-range"],
      ],
      ".notes-kn-wiki-layout",
    ],
    [
      "plugins/ssh/src/ui/files.css",
      [
        ["file-workspace-table.css", ".ssh-file-table"],
        ["file-document-transfer.css", ".ssh-file-document"],
      ],
      ".ssh-files",
    ],
  ] as const) {
    const prefix = path.posix.dirname(entry);
    expect(children(entry)).toEqual(expected.map(([file]) => path.posix.join(prefix, file)));
    const owners: [string, string][] = [
      ...expected.map(([file, marker]): [string, string] => [file, marker]),
      [path.posix.basename(entry), remainingMarker],
    ];
    for (const [file, marker] of owners) {
      const full = path.posix.join(prefix, file);
      const source = read(full);
      expect(source.split("\n")[0], full).toBe(order);
      expect(source.trimEnd().split("\n").length, full).toBeLessThanOrEqual(400);
      const parsed = postcss.parse(source);
      const matching: string[] = [];
      parsed.walkRules((rule) => {
        if (rule.selectors.includes(marker)) matching.push(rule.selector);
      });
      expect(matching.length, full).toBeGreaterThan(0);
      if (full !== entry) expect(children(full)).toEqual([]);
    }
  }
  const notes = postcss.parse(read("plugins/notes/src/ui/knowledge-surfaces.css"));
  const wikiContainers: string[] = [];
  notes.walkAtRules("container", (rule) => {
    wikiContainers.push(rule.params);
  });
  expect(wikiContainers).toEqual(["knowledge-workspace (width < 43rem)"]);
  const files = postcss.parse(read("plugins/ssh/src/ui/files.css"));
  const fileContainers: string[] = [];
  files.walkAtRules("container", (rule) => {
    fileContainers.push(rule.params);
  });
  expect(fileContainers).toEqual(["ssh-files (inline-size < 375px)", "ssh-files (inline-size < 290px)"]);
});

test("splitting a plugin sheet keeps its original duplicate selector namespace", () => {
  for (const [prefix, members] of [
    [
      "plugins/homecli/src/ui/",
      ["workspace-navigation-shell.css", "workspace-navigation-tree.css", "workspace-navigation.css"],
    ],
    [
      "plugins/notes/src/ui/",
      [
        "knowledge-list-details.css",
        "knowledge-wiki-content.css",
        "knowledge-review-evidence.css",
        "knowledge-surfaces.css",
      ],
    ],
    ["plugins/ssh/src/ui/", ["workbench-sidebar.css", "workbench-directory.css"]],
    ["plugins/ssh/src/ui/", ["file-workspace-table.css", "file-document-transfer.css", "files.css"]],
  ] as const) {
    const seen = new Set<string>();
    const repeated: string[] = [];
    for (const file of members) {
      postcss.parse(read(prefix + file)).walkRules((rule) => {
        const parent = rule.parent;
        const context = parent?.type === "atrule" ? `@${parent.name} ${parent.params}` : "";
        const selector = rule.selector
          .replace(/\s+/g, " ")
          .replace(/\s*([>+~,])\s*/g, "$1")
          .trim();
        const key = `${context}|${selector}`;
        if (seen.has(key)) repeated.push(key);
        seen.add(key);
      });
    }
    expect(repeated, prefix + members.join(",")).toEqual([]);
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
