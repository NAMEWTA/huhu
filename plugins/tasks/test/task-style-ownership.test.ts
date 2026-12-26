import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Rule } from "postcss";
import { expect, test } from "vitest";

const ui = new URL("../src/ui/", import.meta.url);
const entry = "tasks.css";
const order = "theme, tokens, base, vendor, components, shell, modules";
const read = (file: string) => readFileSync(new URL(file, ui), "utf8");
const parse = (file: string) => postcss.parse(read(file));
const owners = [
  {
    file: "task-editor-execution.css",
    witnesses: [
      ["TaskExecutionFields.tsx", ".tasks-execution-fields"],
      ["TaskEditorFields.tsx", ".tasks-body-editor"],
      ["NewTaskRoundDialog.tsx", ".tasks-round-options"],
      ["TaskDispatchPanel.tsx", ".tasks-task-run"],
    ],
  },
  { file: "task-reminder-panel.css", witnesses: [["TaskReminderPlans.tsx", ".tasks-reminder-panel"]] },
  { file: "task-calendar.css", witnesses: [["TaskCalendar.tsx", ".tasks-calendar-head"]] },
  {
    file: "task-badges-and-timeline.css",
    witnesses: [
      ["TaskEditorTagField.tsx", ".tasks-tag"],
      ["TaskRows.tsx", ".tasks-attention"],
      ["TaskDetail.tsx", ".tasks-comment"],
    ],
  },
  {
    file: "task-workspace-nav.css",
    witnesses: [
      ["TasksModule.tsx", ".tasks-sidebar"],
      ["TasksNav.tsx", ".tasks-nav"],
    ],
  },
  {
    file: "task-lists-and-quick-add.css",
    witnesses: [
      ["TaskPages.tsx", ".tasks-page"],
      ["TaskQuickAdd.tsx", ".tasks-entry"],
      ["TaskRows.tsx", ".tasks-row"],
    ],
  },
  { file: "task-filter-dialog.css", witnesses: [["TaskFilterDialog.tsx", ".tasks-filter-form"]] },
  { file: "task-detail.css", witnesses: [["TaskDetail.tsx", ".tasks-detail-scroll"]] },
  {
    file: "task-list-tracks.css",
    witnesses: [
      ["TaskFolderViews.tsx", ".tasks-rail-list"],
      ["TaskGraphView.tsx", ".tasks-graph-loading"],
    ],
  },
] as const;

function declarations(rule: Rule) {
  return rule.nodes.flatMap((node) => (node.type === "decl" ? [[node.prop, node.value, Boolean(node.important)]] : []));
}

test("Tasks keeps both synchronous CSS entrances and the separate Home widget without a whole-module import", () => {
  expect(read("index.tsx").match(/import "\.\/tasks\.css";/gu)).toHaveLength(1);
  expect(read("dispatch-entry.ts").match(/import "\.\/tasks\.css";/gu)).toHaveLength(1);
  for (const file of ["widget-entry.ts", "HomeWidget.tsx", "runtime-entry.ts"]) {
    expect(read(file), file).not.toContain('"./tasks.css"');
    for (const owner of owners) expect(read(file), file).not.toContain('"./' + owner.file + '"');
  }
  expect(read("HomeWidget.tsx")).toContain('import "./home-widget.css";');
  expect(read("TaskGraphView.tsx")).toContain('import "./task-graph.css";');
  expect(read("TaskFolderViews.tsx")).toContain('import("./TaskGraphView.js")');
});

test("Tasks has bounded ordered concrete owners and the original editor host layer", () => {
  const root = parse(entry);
  const shape = root.nodes.flatMap((node) =>
    node.type === "atrule"
      ? [[node.name, node.params, Boolean(node.nodes)]]
      : node.type === "comment"
        ? []
        : [[node.type]],
  );
  expect(shape).toEqual([
    ["layer", order, false],
    ...owners.map(({ file }) => ["import", '"./' + file + '"', false]),
    ["layer", "vendor.ok-host", true],
  ]);
  expect(read(entry).trimEnd().split("\n").length).toBeLessThanOrEqual(400);
  for (const { file, witnesses } of owners) {
    const source = read(file);
    expect(source.trimEnd().split("\n").length, file).toBeLessThanOrEqual(400);
    const css = parse(file);
    const layers = css.nodes.filter((node) => node.type !== "comment");
    expect(
      layers.map((node) => node.type === "atrule" && [node.name, node.params, Boolean(node.nodes)]),
      file,
    ).toEqual([
      ["layer", order, false],
      ["layer", "modules", true],
    ]);
    css.walkAtRules("import", () => {
      throw new Error(file + " is not an independent leaf owner");
    });
    const selectors = new Set<string>();
    css.walkRules((rule) => {
      for (const selector of rule.selectors) selectors.add(selector);
    });
    for (const [component, selector] of witnesses) {
      expect(selectors.has(selector), file + ": " + selector).toBe(true);
      expect(read(component), component).toContain(selector.slice(1));
    }
  }
  const hostRules: Rule[] = [];
  root.walkRules((rule) => {
    hostRules.push(rule);
  });
  expect(hostRules.map((rule) => rule.selector)).toEqual(["[data-task-body-editor] .ProseMirror:where(.ok-root *)"]);
  expect(declarations(hostRules[0]!)).toEqual([
    ["min-block-size", "60px", false],
    ["margin-inline", "calc(-1 * var(--space-2))", false],
    ["padding-inline", "var(--space-2)", false],
  ]);
});

test("late task list overrides, coarse calendar geometry and focused row exceptions remain ordered in modules", () => {
  const imports: string[] = [];
  parse(entry).walkAtRules("import", (rule) => {
    const file = /^"\.\/([a-z0-9-]+\.css)"$/u.exec(rule.params)?.[1];
    if (file) imports.push(file);
  });
  const ordered = (imports.length ? imports : [entry]).flatMap((file) => {
    const rows: { file: string; selector: string; context: string[]; declarations: ReturnType<typeof declarations> }[] =
      [];
    parse(file).walkRules((rule) => {
      const context: string[] = [];
      for (let parent = rule.parent; parent?.type === "atrule"; parent = parent.parent) {
        context.unshift("@" + parent.name + " " + parent.params);
      }
      rows.push({ file, selector: rule.selector, context, declarations: declarations(rule) });
    });
    return rows;
  });
  const propertyOrder = (selector: string, property: string) =>
    ordered.flatMap((row) =>
      row.selector === selector
        ? row.declarations.filter(([name]) => name === property).map(([, value]) => [row.file, row.context, value])
        : [],
    );
  expect(propertyOrder(".tasks-entry", "margin-inline")).toEqual([
    ["task-list-tracks.css", ["@layer modules", "@container tasks (max-width: 679px)"], "10px"],
  ]);
  const entryBase = ordered.findIndex((row) => row.selector === ".tasks-entry" && row.context.length === 1);
  const narrow = ordered.findIndex((row) => row.selector === ".tasks-entry" && row.context.length === 2);
  expect(entryBase).toBeGreaterThanOrEqual(0);
  expect(narrow).toBeGreaterThan(entryBase);
  expect(ordered[entryBase]?.declarations).toContainEqual(["margin", "0 clamp(14px, 3%, 36px) 8px", false]);
  const calendarBase = ordered.findIndex((row) => row.selector === ".tasks-calendar" && row.context.length === 1);
  const coarse = ordered.findIndex(
    (row) => row.selector === ".tasks-calendar" && row.context.includes("@media (pointer: coarse)"),
  );
  expect(calendarBase).toBeGreaterThanOrEqual(0);
  expect(coarse).toBeGreaterThan(calendarBase);
  const rows = ordered.filter((row) => row.context.includes("@supports (content-visibility: auto)"));
  expect(rows).toHaveLength(1);
  expect(rows[0]?.selector).toContain(":not(:focus-within, [data-open], [data-armed], [data-collapsing])");
  expect(rows[0]?.declarations).toContainEqual([
    "contain-intrinsic-block-size",
    "auto var(--tasks-row-min-height)",
    false,
  ]);
});

test("the stock duplicate checker still rejects a repeated selector spread across task owners, not a distinct unimported sheet", () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-task-css-family-"));
  try {
    const env = { ...process.env };
    for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) {
      delete env[key];
    }
    const git = spawnSync("git", ["init", "-q"], { cwd: root, env, encoding: "utf8" });
    expect(git.error).toBeUndefined();
    expect(git.status, git.stderr).toBe(0);
    const write = (file: string, text: string) => {
      const target = path.join(root, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, text);
    };
    const prefix = "plugins/tasks/src/ui/";
    const preamble = "@layer " + order + ";\n";
    const leaf = (selector: string) => preamble + "@layer modules { " + selector + " { display: block; } }\n";
    write("packages/ui/src/styles/index.css", preamble);
    write("packages/workbench/src/shell/shell.css", preamble);
    write("scripts/css-duplicates-baseline.json", JSON.stringify({ duplicates: {} }));
    write(prefix + entry, preamble + '@import "./first.css";\n@import "./second.css";\n');
    write(prefix + "first.css", leaf(".task-same"));
    write(prefix + "second.css", leaf(".task-different"));
    write(prefix + "home-widget.css", leaf(".task-same"));
    const checker = new URL("../../../scripts/check-css-duplicates.mjs", import.meta.url);
    const check = () => spawnSync(process.execPath, [fileURLToPath(checker)], { cwd: root, env, encoding: "utf8" });
    const good = check();
    expect(good.error).toBeUndefined();
    expect(good.signal).toBeNull();
    expect(good.status, good.stderr).toBe(0);
    write(prefix + "second.css", leaf(".task-same"));
    const bad = check();
    expect(bad.error).toBeUndefined();
    expect(bad.signal).toBeNull();
    expect(bad.status, bad.stderr).toBe(1);
    expect(bad.stderr).toContain(prefix + entry + "：选择器 .task-same 重复 2 次");
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
