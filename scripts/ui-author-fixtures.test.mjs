// Standalone pre-cutover measurement. The root lint entry remains owned by the cutover ticket.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import stylelint from "stylelint";
import { uiAuthorFixtures } from "./fixtures/ui-author.mjs";
import { checkUiAuthors, readAuthorSources } from "./check-ui-authors.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = uiAuthorFixtures.map(({ file }) => file);
const expected = uiAuthorFixtures.flatMap(({ file, diagnostics }) =>
  diagnostics.map(([line, boundary, alternative]) => ({ file, line, boundary, alternative })),
);

test("作者指南的笔记表单可提交，写错控件或样式时报告原位置和替代入口", (t) => {
  const guide = readFileSync(path.join(root, "skills/huhu-dev/references/builtin-plugins.md"), "utf8");
  const [form, styles] = [...guide.matchAll(/^```(?:tsx|css)\n([\s\S]+?)^```/gm)].map(([, source]) => source);
  assert.ok(form && styles, "指南必须提供可直接使用的 TSX 与 CSS");

  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-notes-author-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  function write(file, source) {
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source);
  }
  const formFile = "plugins/notes/src/ui/NoteForm.tsx";
  const styleFile = "plugins/notes/src/ui/notes.css";
  write(formFile, form);
  write(styleFile, styles);
  write("apps/web/src/main.tsx", `import "../../../${formFile}";\nimport "../../../${styleFile}";`);
  write("apps/desktop/src/renderer/main.tsx", 'import "../../../web/src/main.js";');

  function node(args, status) {
    const result = spawnSync(process.execPath, args, { cwd: sandbox, encoding: "utf8" });
    if (result.error) throw result.error;
    assert.equal(result.status, status, result.stderr + result.stdout);
    return result.stderr;
  }
  const check = path.join(root, "scripts/check-ui-authors.mjs");
  assert.equal(node([check], 0), "");

  const dependencies = path.join(root, "apps/desktop/node_modules");
  mkdirSync(path.join(sandbox, "node_modules/@huhu"), { recursive: true });
  for (const name of ["@huhu/ui", "jsdom", "react", "react-dom"]) {
    symlinkSync(realpathSync(path.join(dependencies, name)), path.join(sandbox, "node_modules", name), "junction");
  }
  write("package.json", '{"type":"module"}');
  write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: { jsx: "react-jsx" },
      include: ["plugins/**/*.tsx", path.join(root, "packages/ui/src/**/*")],
    }),
  );
  const requireUi = createRequire(path.join(root, "packages/ui/package.json"));
  const rendererEntries = Object.fromEntries(
    ["@xterm/xterm", "@xterm/addon-fit"].map((name) => {
      const manifest = requireUi.resolve(`${name}/package.json`);
      const { module } = JSON.parse(readFileSync(manifest, "utf8"));
      return [name, pathToFileURL(path.resolve(path.dirname(manifest), module)).href];
    }),
  );
  write(
    "verify.mjs",
    `import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
const { window } = new JSDOM("<main></main>");
Object.assign(globalThis, { window, document: window.document, FormData: window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
// Use xterm's renderer entries for the controls barrel, as the app's bundler does.
const rendererEntries = new Map(Object.entries(${JSON.stringify(rendererEntries)}));
registerHooks({ resolve: (id, context, nextResolve) => nextResolve(rendererEntries.get(id) ?? id, context) });
const { NoteForm } = await import("./${formFile}");
const root = createRoot(document.querySelector("main"));
const saved = [];
let cancellations = 0;
const render = (pending) => act(() => root.render(createElement(NoteForm, { onCreate: (body) => saved.push(body), onCancel: () => cancellations++, pending })));
await render(false);
const form = document.querySelector("form");
const input = form.elements.namedItem("body");
const submit = form.querySelector('button[type="submit"]');
assert.equal(input.labels[0].textContent, "收集内容（必填）");
await act(() => submit.click());
assert.deepEqual(saved, []);
input.value = "  会后跟进  ";
await act(() => form.querySelector('button[type="button"]').click());
assert.equal(cancellations, 1);
assert.deepEqual(saved, []);
await act(() => submit.click());
assert.deepEqual(saved, ["会后跟进"]);
await render(true);
assert.equal(submit.disabled, true);
await act(() => form.requestSubmit());
assert.deepEqual(saved, ["会后跟进"]);
await act(() => root.unmount());
window.close();
`,
  );
  node(["--import", pathToFileURL(requireUi.resolve("tsx")).href, "verify.mjs"], 0);

  const nativeForm = form.replace(
    '<Button type="submit" variant="primary" loading={pending}>收集</Button>',
    '<button type="submit">收集</button>',
  );
  const nativeLine = nativeForm.split("\n").findIndex((line) => line.includes("<button "));
  assert.ok(nativeLine >= 0, "反例必须替换正常的提交控件");
  const override = ".notes-create-actions .hu-btn { border-radius: 0; }";
  write(formFile, nativeForm);
  write(styleFile, styles + override + "\n");
  assert.deepEqual(node([check], 1).trim().split("\n"), [
    `${formFile}:${nativeLine + 1}:${nativeForm.split("\n")[nativeLine].indexOf("<button") + 2} [native-button] 请使用 @huhu/ui/controls Button。`,
    `${styleFile}:${styles.split("\n").length}:${override.indexOf("border-radius") + 1} [shared-control-override] 请使用 @huhu/ui/controls Button。`,
  ]);
});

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
    for (const [line, boundary, alternative] of diagnostics)
      assert.ok(source.split("\n")[line - 1]?.trim() && boundary && alternative, file);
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
  const styles = await stylelint.lint({
    cwd: sandbox,
    files: css,
    configFile: path.join(sandbox, ".stylelintrc.json"),
  });
  assert.deepEqual(styles.results.map(({ source }) => normalize(source)).sort(), [...css].sort());
  for (const result of styles.results) {
    for (const warning of result.warnings) hits.push([normalize(result.source), warning.line, warning.rule]);
  }
  const colors = run(process.execPath, [path.join(root, "scripts/check-ui-colors.mjs")], 1);
  const colorRows = [...colors.stderr.matchAll(/^(.+?):(\d+): (.+)$/gm)];
  assert.equal(colorRows.length, 2, colors.stderr);
  for (const [, file, line] of colorRows) hits.push([normalize(file), Number(line), "check-ui-colors"]);
  for (const script of ["check-css-layers.mjs", "check-css-ownership.mjs"])
    run(process.execPath, [path.join(root, "scripts", script)], 0);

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
  for (const pkg of ["plugins/tasks", "plugins/mail", "plugins/ledger", "packages/ui", "packages/workbench-app"])
    copy(pkg + "/package.json");
  copy("packages/workbench-app/src/styled-workbench.ts");
  for (const plugin of ["tasks", "mail", "ledger", "notes"]) copy(`plugins/${plugin}/huhu-plugin.json`);
  for (const name of ["tokens.css", "themes.generated.css"]) copy(`packages/ui/src/styles/${name}`);
  write(
    "packages/style-probe/package.json",
    JSON.stringify({ name: "@huhu/style-probe", exports: { "./controls.css": "./src/controls.css" } }),
  );
  write("packages/style-probe/src/controls.css", "@layer components;");
  write(
    "apps/web/src/main.tsx",
    'import "@huhu/workbench-app";\nimport url from "@huhu/style-probe/controls.css?url"; export {url};',
  );
  write("apps/desktop/src/renderer/main.tsx", 'import "@huhu/workbench-app";\nimport "@huhu/plugin-mail/ui";');
  write(
    "packages/workbench-app/src/workbench.tsx",
    'import "@huhu/ui/styles.css";\nimport "@huhu/plugin-tasks/ui";\nimport "@huhu/plugin-ledger/ui";',
  );
  write("plugins/mail/src/ui/index.tsx", 'export const loadGeometry = () => import("./MailPaneSeparator.js");');
  write("plugins/ledger/src/ui/index.tsx", 'export * from "./LedgerChart.js";');
  write(
    "packages/ui/src/styles/index.css",
    '@import "./tokens.css" layer(tokens);\n@import "./themes.generated.css";\n@import "./components/btn.css" layer(components);',
  );

  const unreachable = "plugins/tasks/src/ui/Unreachable.tsx";
  write(unreachable, "export const Tool = () => <button>孤立草稿</button>;");
  const engine = "plugins/tasks/src/engine/UiShapedData.ts";
  write(engine, 'export const code = "<button>持久化的数据</button>";');
  const { sources } = readAuthorSources(sandbox);
  assert.ok(sources.has("plugins/mail/src/ui/MailPaneSeparator.tsx"), "通过桌面和动态导入可达");
  assert.ok(sources.has("plugins/ledger/src/ui/LedgerChart.tsx"), "通过 Web 及工作区导出可达");
  assert.ok(sources.has("packages/ui/src/styles/components/btn.css"), "通过 CSS @import 可达");
  assert.ok(sources.has("packages/style-probe/src/controls.css"), "公开 ?url 输出也必须进入真实作者检查");
  assert.ok(!sources.has(unreachable));
  assert.ok(!sources.has(engine));

  const diagnostics = checkUiAuthors(sandbox);
  assert.equal(diagnostics.length, expected.length, JSON.stringify(diagnostics, null, 2));
  for (const row of expected) {
    const matches = diagnostics.filter(
      ({ file, line, boundary }) => file === row.file && line === row.line && boundary === row.boundary,
    );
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
  write(
    unregistered,
    [
      'import type { ECharts as LedgerSurface } from "echarts";',
      "export function renderOutside(chart: LedgerSurface, accent: string) { chart.setOption({ color: [accent] }); }",
    ].join("\n"),
  );
  const reverse = "packages/ui/src/styles/components/btn.css";
  const append = (file, lines) => write(file, readFileSync(path.join(sandbox, file), "utf8") + lines.join("\n") + "\n");
  append("packages/workbench-app/src/workbench.tsx", [
    '\nexport const Segment = ({ selected }) => <button className={selected ? "active" : ""} />;',
    'export const Row = () => <div className="row" />;',
  ]);
  append("plugins/tasks/src/ui/index.tsx", [
    'export const Widget = () => <aside className="hu-private-widget row active" />;',
  ]);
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
    ".tasks-grid > details[open] > summary { background: var(--panel); }",
    ".tasks-grid:has(summary) { display: grid; }",
  ]);
  const scoped = checkUiAuthors(sandbox);
  assert.deepEqual(
    scoped.filter(({ file }) => file === taskStyles),
    diagnostics.filter(({ file }) => file === taskStyles),
  );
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
      [12, "plugin-class-in-core"],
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

test("UI08 从共享组件别名、业务选择器和输入焦点追踪到真实外观声明", (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-author-consumers-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const file = "plugins/tasks/src/ui/Consumer.tsx";
  const styles = "plugins/tasks/src/ui/consumer.css";
  mkdirSync(path.join(sandbox, path.dirname(file)), { recursive: true });
  writeFileSync(
    path.join(sandbox, file),
    [
      'import { Button as Choose, AdjustableSeparator } from "@huhu/ui";',
      'import "./consumer.css";',
      'export const Item = ({ active }) => <Choose className={active ? "entry selected" : "entry"}>查看</Choose>;',
      'export const Grip = () => <AdjustableSeparator className="grip" />;',
      'import * as Actions from "@huhu/ui/controls";',
      'export const Wrong = () => <Actions.Button {...{ iconClassName: "wrong" }} />;',
      "export const Scale = () => <Choose iconSize={48} />;",
      'export const Good = () => <Actions.Button variant="primary" data-item="row" {...{ disabled:true }} />;',
      'import { ActionListItem, Disclosure as Trigger } from "@huhu/ui";',
      'export const CustomRow = () => <ActionListItem className="local-row">查看</ActionListItem>;',
      'export const CustomTrigger = () => <details><Trigger style={{ cursor: "pointer" }}>查看</Trigger></details>;',
      "export const Sized = () => <details><summary style={{ minBlockSize: 38 }}>查看</summary></details>;",
      "export const Group = () => <details><summary>详情</summary><div style={{ gridColumn: 2 }}>内容</div></details>;",
    ].join("\n"),
  );
  writeFileSync(
    path.join(sandbox, styles),
    [
      ".entry:hover { border-color: var(--accent); }",
      ".rows > button[aria-pressed=true] { background: var(--panel); }",
      ".quick input:focus-visible { outline: 2px solid var(--focus); }",
      ".grip:focus-within::before { background: var(--accent); }",
      ".list .hu-swipe-row-delete:focus-visible { outline-offset: -2px; }",
      ".quick:focus-within:has(>input:focus) { outline: 2px solid var(--focus); }",
      ".rows > button span { color: var(--text); }",
      ".rows:has(> button) { background: var(--panel); }",
      ".entry, .grip { grid-column: 2; }",
      ".rows > button:not(.other) { flex: 1; }",
    ].join("\n"),
  );
  assert.deepEqual(
    checkUiAuthors(sandbox, [file]).map(({ file, line, boundary }) => [file, line, boundary]),
    [
      ...[1, 2, 3, 4, 5, 6].map((line) => [styles, line, "shared-control-override"]),
      ...[3, 4, 6, 7, 10, 11, 12].map((line) => [file, line, "inline-visual"]),
    ],
  );
});

test("UI09 共享行内外的悬停、选中和焦点归核心，树深、列宽、相邻操作和画布仍归业务", (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-author-rows-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const write = (file, lines) => {
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, lines.join("\n") + "\n");
  };
  const file = "plugins/ledger/src/ui/LedgerChart.tsx";
  const styles = "plugins/ledger/src/ui/rows.css";
  const neighbor = "plugins/tasks/src/ui/diagram.css";
  write(file, [
    'import type { ECharts } from "echarts";',
    'import { ContentButton as Action } from "@huhu/ui/controls";',
    'import * as Ui from "@huhu/ui";',
    'import { MoreHorizontal } from "lucide-react";',
    'import "./rows.css";',
    "export function paint(chart: ECharts, accent: string) { chart.setOption({ series: [{ itemStyle: { color: accent } }] }); }",
    'export const Path = ({ chosen, motion }) => <Action variant="row" aria-pressed={chosen}><span className={`version-path-content ${motion}`}>文件</span></Action>;',
    'export const Item = ({ current, depth }) => <div className={`hu-knowledge-tree-line notes-search-tree-line${current ? " is-selected" : ""}`} style={{ ["--tree-depth" as string]: depth }}>',
    '  <Action variant={"row"} aria-current={current}><span className="notes-tree-item"><span className="title">笔记</span></span></Action>',
    '  {current && <Ui.IconButton icon={MoreHorizontal} label="操作" />}',
    "</div>;",
    'export const Heading = () => <div className="notes-outline-entry"><Action variant="row">标题</Action></div>;',
    'export const Entry = () => <div className="wrapper"><div><Ui.Button layout="item" variant="ghost"><span className="payload">查看</span></Ui.Button></div></div>;',
    'export const Plot = () => <div className="plot"><canvas className="series" /><Ui.Button layout="item">图例</Ui.Button></div>;',
    'export const History = () => <li className="history-row" data-row-actions=""><Ui.Button layout="history" aria-expanded={false}>查看</Ui.Button><span><time>10:00</time><Ui.IconButton icon={MoreHorizontal} label="固定" /></span></li>;',
    'export const Preview = () => <li className="preview-row"><Ui.Button layout={"preview"}>查看</Ui.Button><div><Ui.IconButton icon={MoreHorizontal} label="更多" /></div></li>;',
    'export const Machine = () => <details className="machine"><summary className="machine-summary"><span className="machine-name">本机<svg /></span></summary><div className="info">地址</div></details>;',
    'export const Shared = () => <Ui.ActionListItem><Ui.Button layout="history">查看</Ui.Button><span className="tail"><time>10:00</time><Ui.IconButton icon={MoreHorizontal} label="固定" /></span></Ui.ActionListItem>;',
    'export const Details = () => <details><summary><span className="fields">名称</span></summary><div className="info">地址</div></details>;',
  ]);
  const invalid = [
    ".version-path-content:hover { background: var(--muted-bg); }",
    '[aria-pressed="true"] > .version-path-content { background: var(--accent-soft); }',
    ".hu-knowledge-tree-line:hover { background: var(--muted-bg); }",
    ".hu-knowledge-tree-line.is-selected { border-color: var(--line); }",
    ".hu-knowledge-tree-line.is-selected .notes-tree-item { color: var(--text); }",
    ".notes-search-tree-line:focus-within .title { font-weight: 600; }",
    ".notes-outline-entry:hover { color: var(--accent-text); }",
    '.notes-outline-entry:has(> [aria-current="true"]) { box-shadow: inset 0 0 0 1px var(--line); }',
    ".wrapper { &:is(:hover, :focus-within) { outline-offset: -2px; } }",
    ".wrapper { button:focus-visible > .payload { background-color: var(--selection); } }",
    ".plot, .payload:active { border-radius: var(--radius-control); }",
    ".wrapper[data-selected] { min-block-size: 24px; }",
    '.wrapper:has(> button:is([aria-expanded="true"], :focus-visible)) { background: var(--selection); }',
    'button[aria-pressed="true"] > span { color: var(--accent-text); }',
    '[data-button-layout="item"]:hover { background: var(--muted-bg); }',
    '[data-content-variant="row"]:hover { padding: 2px; }',
    '.history-row:is(:hover, :focus-within, :has([aria-expanded="true"])) { background: var(--muted-bg); }',
    ".history-row:hover { background: var(--panel); }",
    ".history-row:focus-within { box-shadow: inset 0 0 0 1px var(--line); }",
    '.history-row:has(> [aria-expanded="true"]) { color: var(--accent-text); }',
    ".preview-row:hover { color: var(--muted); }",
    "[data-row-actions]:focus-within { background: var(--muted-bg); }",
    ".machine-summary { min-block-size: 38px; }",
    ".machine > summary { cursor: pointer; }",
    ".machine > summary { min-block-size: 24px; }",
    "summary { padding-inline: 2px; }",
    ".machine-summary { cursor: pointer; }",
    ".machine-summary { border-radius: var(--radius-control); }",
    ".machine-summary:hover { background: var(--muted-bg); }",
    "details[open] > .machine-summary { background: var(--muted-bg); }",
    "details[open] .machine-name > svg { rotate: 90deg; }",
    "details:open > summary > svg { transform: rotate(90deg); }",
    "details[open] > summary { background: var(--muted-bg); }",
    "summary:focus-visible { outline-offset: -1px; }",
    ".machine { &[open] { border-color: var(--line); } }",
    ".machine { &[open] > summary { background: var(--panel); } }",
    "details[open] .fields { background: var(--panel); }",
  ];
  write(styles, [
    ...invalid,
    ".hu-knowledge-tree-line { display: flex; padding-inline-start: calc(var(--tree-depth) * 16px); }",
    ".notes-search-tree-line:focus-within { grid-template-columns: minmax(0, 1fr) auto; }",
    ".notes-tree-item, .version-path-content { display: grid; min-inline-size: 0; gap: var(--space-2); }",
    ".title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    ".notes-outline-entry { margin-inline-start: var(--space-4); }",
    ".wrapper:has(> button) { display: flex; }",
    ".wrapper:hover > .sibling { color: var(--muted); }",
    "button:hover + .sibling { color: var(--muted); }",
    ".plot .series:hover, .plot.is-selected { background: var(--panel); }",
    ".plot:not(.payload):focus-within { border-color: var(--line); }",
    ".plot:has(.wrapper:hover) { color: var(--text); }",
    ".plot:hover, .payload { color: var(--text); }",
    ".history-row, .machine-summary, .fields { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-1); }",
    ".tail { display: flex; align-items: center; }",
    ".machine[open] > .info { margin-block-start: var(--space-2); }",
    "summary:hover + .info { color: var(--text); }",
    "details[open] > .info { background: var(--panel); }",
    ".plot:has(summary:focus-visible) { background: var(--panel); }",
    ".layout:has(> summary) { padding-inline: var(--space-2); }",
    ".machine > summary { margin-block-end: var(--space-2); }",
  ]);
  write(neighbor, [".wrapper:hover, .payload:active { background: var(--panel); }"]);
  assert.deepEqual(
    checkUiAuthors(sandbox, [file, neighbor]),
    invalid.map((line, index) => ({
      file: styles,
      line: index + 1,
      column: line.lastIndexOf("{ ") + 3,
      boundary: "shared-control-override",
      alternative: "@huhu/ui/controls Button",
    })),
  );
});

test("UI08 长路径分批仍逐个报告首尾和中间文件的违规", (t) => {
  const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-ui08-")));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const dir = "plugins/tasks/src/ui/" + "long-path-".repeat(10);
  mkdirSync(path.join(sandbox, dir), { recursive: true });
  const files = Array.from({ length: 256 }, (_, i) => dir + "/TaskAction" + String(i).padStart(3, "0") + ".tsx");
  assert.ok(files.join(" ").length > 32767);
  for (const file of files) {
    writeFileSync(
      path.join(sandbox, file),
      'import { ContentButton } from "@huhu/ui/controls";\n' +
        'export const Tint = () => <ContentButton style={{ color: "var(--accent)" }} variant="chip">查看</ContentButton>;',
    );
  }
  assert.deepEqual(
    checkUiAuthors(sandbox, files).map(({ file, boundary }) => [file, boundary]),
    files.map((file) => [file, "inline-visual"]),
  );
});
