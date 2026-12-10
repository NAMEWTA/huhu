// Standalone pre-cutover measurement. The root lint entry remains owned by the cutover ticket.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import { uiAuthorFixtures } from "./fixtures/ui-author.mjs";
import { checkUiAuthors, readAuthorSources } from "./check-ui-authors.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = uiAuthorFixtures.map(({ file }) => file);
const expected = uiAuthorFixtures.flatMap(({ file, diagnostics }) => diagnostics.map(([line, boundary, alternative]) => ({ file, line, boundary, alternative })));

test("UI08 切换前：生产规则对正反夹具的逐文件、逐行诊断", async (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-ui-author-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const normalize = (name) => path.relative(sandbox, path.resolve(sandbox, name)).split(path.sep).join("/");
  function run(command, args, status) {
    const result = spawnSync(command, args, { cwd: sandbox, encoding: "utf8" });
    if (result.error) throw result.error;
    assert.equal(result.status, status, result.stderr + result.stdout);
    return result;
  }
  // Keep production globs, plugin paths and Git-based file discovery intact.
  run("git", ["init", "--quiet"], 0);
  for (const { file, source, diagnostics } of uiAuthorFixtures) {
    assert.ok(readFileSync(path.join(root, file)).length, file);
    for (const [line, boundary, alternative] of diagnostics) assert.ok(source.split("\n")[line - 1]?.trim() && boundary && alternative, file);
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source + "\n");
  }
  const config = JSON.parse(readFileSync(path.join(root, "oxlint.json"), "utf8"));
  for (const file of ["oxlint.json", ".stylelintrc.json", ...config.jsPlugins]) {
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(path.join(root, file), destination);
  }
  const ts = files.filter((file) => /\.tsx?$/.test(file));
  const css = files.filter((file) => file.endsWith(".css"));
  const oxlint = path.join(root, "node_modules/oxlint/bin/oxlint");
  const lint = JSON.parse(run(process.execPath, [oxlint, "-c", "oxlint.json", "--format", "json", ...ts], 1).stdout);
  assert.equal(lint.number_of_files, ts.length);
  const hits = lint.diagnostics.map(({ filename, labels, code, severity }) => {
    assert.equal(severity.toLowerCase(), "error");
    return [normalize(filename), labels[0].span.line, code];
  });
  const styles = await stylelint.lint({ cwd: sandbox, files: css, configFile: path.join(sandbox, ".stylelintrc.json") });
  assert.deepEqual(styles.results.map(({ source }) => normalize(source)).sort(), [...css].sort());
  for (const result of styles.results) {
    for (const warning of result.warnings) hits.push([normalize(result.source), warning.line, warning.rule]);
  }
  const colors = run(process.execPath, [path.join(root, "scripts/check-ui-colors.mjs")], 1);
  const colorRows = [...colors.stderr.matchAll(/^(.+?):(\d+): (.+)$/gm)];
  assert.equal(colorRows.length, 2, colors.stderr);
  for (const [, file, line] of colorRows) hits.push([normalize(file), Number(line), "check-ui-colors"]);
  for (const script of ["check-css-layers.mjs", "check-css-ownership.mjs"]) run(process.execPath, [path.join(root, "scripts", script)], 0);

  // Separate observed production coverage from the diagnostics required at cutover.
  assert.deepEqual(
    hits.sort(),
    [
      ["plugins/tasks/src/ui/TaskQuickAdd.tsx", 7, "huhu-shared-layout(use-shared-layout)"],
      ["plugins/tasks/src/ui/TaskGraphView.tsx", 4, "check-ui-colors"],
      ["plugins/tasks/src/ui/tasks.css", 8, "check-ui-colors"],
      ["plugins/tasks/src/ui/tasks.css", 8, "color-no-hex"],
    ].sort(),
  );
  for (const { file, line, boundary, alternative } of expected) {
    const rules = hits.filter(([p, n]) => p === file && n === line).map(([, , rule]) => rule);
    t.diagnostic(`${file}:${line} ${boundary} → ${alternative} | ${rules.join(", ") || "当前漏报"}`);
  }
});

test("UI08 作者检查从两个宿主的 UI 导入闭包诊断原有 22 个边界", (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-ui-author-production-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  function write(file, source) {
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source);
  }
  function copy(file) {
    write(file, readFileSync(path.join(root, file)));
  }
  for (const { file, source } of uiAuthorFixtures) write(file, source + "\n");
  for (const pkg of ["plugins/tasks", "plugins/mail", "plugins/ledger", "packages/ui", "packages/workbench-app"]) copy(pkg + "/package.json");
  for (const plugin of ["tasks", "mail", "ledger", "inbox"]) copy(`plugins/${plugin}/huhu-plugin.json`);
  for (const name of ["tokens.css", "themes.generated.css"]) copy(`packages/ui/src/styles/${name}`);
  write("apps/web/src/main.tsx", 'import "@huhu/workbench-app";');
  write("apps/desktop/src/renderer/main.tsx", 'import "@huhu/workbench-app";\nimport "@huhu/plugin-mail/ui";');
  write("packages/workbench-app/src/workbench.tsx", 'import "@huhu/ui/styles.css";\nimport "@huhu/plugin-tasks/ui";\nimport "@huhu/plugin-ledger/ui";');
  write("plugins/mail/src/ui/index.tsx", 'export const loadGeometry = () => import("./MailPaneSeparator.js");');
  write("plugins/ledger/src/ui/index.tsx", 'export * from "./LedgerChart.js";');
  write("packages/ui/src/styles/index.css", '@import "./tokens.css" layer(tokens);\n@import "./themes.generated.css";\n@import "./components/btn.css" layer(components);');

  const unreachable = "plugins/tasks/src/ui/Unreachable.tsx";
  write(unreachable, "export const Tool = () => <button>孤立草稿</button>;");
  const engine = "plugins/tasks/src/engine/UiShapedData.ts";
  write(engine, 'export const code = "<button>持久化的数据</button>";');
  const { sources } = readAuthorSources(sandbox);
  assert.ok(sources.has("plugins/mail/src/ui/MailPaneSeparator.tsx"), "通过桌面和动态导入可达");
  assert.ok(sources.has("plugins/ledger/src/ui/LedgerChart.tsx"), "通过 Web 及工作区导出可达");
  assert.ok(sources.has("packages/ui/src/styles/components/btn.css"), "通过 CSS @import 可达");
  assert.ok(!sources.has(unreachable));
  assert.ok(!sources.has(engine));

  const diagnostics = checkUiAuthors(sandbox);
  assert.equal(diagnostics.length, expected.length, JSON.stringify(diagnostics, null, 2));
  for (const row of expected) {
    const matches = diagnostics.filter(({ file, line, boundary }) => file === row.file && line === row.line && boundary === row.boundary);
    assert.equal(matches.length, 1, `${row.file}:${row.line} ${row.boundary}`);
    const hit = matches[0];
    assert.ok(Number.isInteger(hit.column) && hit.column > 0, JSON.stringify(hit));
    assert.ok(hit.alternative, JSON.stringify(hit));
    assert.equal(hit.alternative, row.alternative);
    t.diagnostic(`${hit.file}:${hit.line}:${hit.column} ${hit.boundary} → ${hit.alternative}`);
  }
  for (const { file, diagnostics: invalid } of uiAuthorFixtures) {
    assert.deepEqual(
      diagnostics
        .filter((result) => result.file === file)
        .map(({ line }) => line)
        .sort((a, b) => a - b),
      invalid.map(([line]) => line),
      file,
    );
  }
  // Reuse the real adapter file and put the same drawing operation in an imported shared module.
  const chart = "plugins/ledger/src/ui/LedgerChart.tsx";
  const unregistered = "plugins/ledger/src/shared/ChartOutsideSurface.ts";
  write(
    chart,
    [
      'import type { ECharts } from "echarts";',
      'export { renderOutside } from "../shared/ChartOutsideSurface.js";',
      "export function allowed(chart: ECharts, accent: string) { chart.setOption({ series: [{ itemStyle: { color: accent } }] }); }",
      'export function literal(chart: ECharts) { chart.setOption({ color: ["#abcd12"] }); }',
      'export const Toolbar = () => <div role="toolbar" style={{ color: "var(--accent)" }} />;',
    ].join("\n"),
  );
  write(unregistered, ['import type { ECharts as LedgerSurface } from "echarts";', "export function renderOutside(chart: LedgerSurface, accent: string) { chart.setOption({ color: [accent] }); }"].join("\n"));
  const reverse = "packages/ui/src/styles/components/btn.css";
  const append = (file, lines) => write(file, readFileSync(path.join(sandbox, file), "utf8") + lines.join("\n") + "\n");
  append("packages/workbench-app/src/workbench.tsx", [
    '\nexport const Segment = ({ selected }) => <button className={selected ? "active" : ""} />;',
    'export const Row = () => <div className="row" />;',
  ]);
  append("plugins/tasks/src/ui/index.tsx", ['export const Widget = () => <aside className="hu-private-widget row active" />;']);
  const taskStyles = "plugins/tasks/src/ui/tasks.css";
  append(taskStyles, [
    ".tasks-grid .row.active { display: flex; }",
    ".tasks-grid > span:not(.hu-badge) { text-overflow: ellipsis; }",
    ".tasks-grid:has(.hu-btn) { display: grid; }",
  ]);
  append(reverse, [
    "\n@layer components { .ledger-chart { :is(.hu-btn, .hu-icon-btn) { color: var(--accent); } } }",
    ".hu-segmented-alt > button.active, .row > .hu-btn { color: var(--text); }",
    ".hu-private-widget, .hu-btn { min-height: 28px; }",
    ".hu-private-widget .hu-btn { color: var(--text); }",
  ]);
  const scoped = checkUiAuthors(sandbox);
  assert.deepEqual(scoped.filter(({ file }) => file === taskStyles), diagnostics.filter(({ file }) => file === taskStyles));
  assert.deepEqual(
    scoped.filter(({ file }) => file === chart).map(({ line, boundary }) => [line, boundary]),
    [
      [4, "drawing-color"],
      [5, "toolbar-outside-chart"],
    ],
  );
  assert.deepEqual(
    scoped.filter(({ file }) => file === unregistered).map(({ line, boundary }) => [line, boundary]),
    [[2, "unregistered-drawing"]],
  );
  assert.deepEqual(
    scoped.filter(({ file }) => file === reverse).map(({ line, boundary }) => [line, boundary]),
    [
      [3, "plugin-id-in-core"],
      [4, "plugin-class-in-core"],
      [5, "page-title-in-core"],
      [8, "plugin-class-in-core"],
      [11, "plugin-class-in-core"],
    ],
  );
});

test("UI03 内容控件接受具名角色，阻止插件覆盖内部外观", (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-ui03-author-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const file = "plugins/tasks/src/ui/TaskQuickAdd.tsx";
  const styles = "plugins/tasks/src/ui/tasks.css";
  mkdirSync(path.join(sandbox, path.dirname(file)), { recursive: true });
  writeFileSync(
    path.join(sandbox, file),
    [
      'import { CompletionButton, ContentButton, RoundSubmitButton } from "@huhu/ui/controls";',
      'import { ArrowUp } from "lucide-react";',
      'import "./tasks.css";',
      'export const Entry = () => <div className="task-entry"><ContentButton variant="row">查看</ContentButton><CompletionButton label="完成" state="available" /><RoundSubmitButton icon={ArrowUp} label="提交" diameter={32} /></div>;',
      'export const Tint = () => <ContentButton style={{ color: "var(--accent)" }} variant="chip">查看</ContentButton>;',
    ].join("\n"),
  );
  writeFileSync(
    path.join(sandbox, styles),
    [
      "@layer modules {",
      ".task-entry { display: grid; grid-template-columns: 1fr auto; }",
      ".task-entry > .hu-control-content { grid-column: 1; }",
      ".task-entry > .hu-control-content { border-radius: 0; }",
      ".task-entry > .hu-control-completion:hover { background: var(--accent); }",
      ".task-entry > .hu-control-round-submit { box-shadow: none; }",
      "}",
    ].join("\n"),
  );
  const diagnostics = checkUiAuthors(sandbox, [file]);
  assert.deepEqual(
    diagnostics.map(({ file, line, boundary }) => [file, line, boundary]),
    [
      [file, 5, "inline-visual"],
      [styles, 4, "shared-control-override"],
      [styles, 5, "shared-control-override"],
      [styles, 6, "shared-control-override"],
    ],
  );
});
