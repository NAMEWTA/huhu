import { spawnSync } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const production = fileURLToPath(new URL("../oxlint.json", import.meta.url));
const oxlint = fileURLToPath(new URL("../node_modules/oxlint/bin/oxlint", import.meta.url));
const config = process.argv[2] ? path.resolve(process.argv[2]) : production;
const forbiddenImport = "eslint(no-restricted-imports)";
const uiDependency = "huhu-plugin-boundaries(no-ui-dependency)";
const periodicTimer = "huhu-scheduling(no-private-periodic-timer)";
const directNotification = "huhu-scheduling(no-direct-notification-fallback)";
const nativeDate = "huhu-date-inputs(no-native-date-input)";
const sharedLayout = "huhu-shared-layout(use-shared-layout)";
const terminal = "huhu-terminal(use-herdr-core)";
const cases = [
  { file: "plugins/homecli/src/engine/allocator.ts", source: 'export * from "node-pty";', code: terminal },
  {
    file: "plugins/homecli/src/engine/dynamic.ts",
    source: 'export const load = () => import("node-pty-prebuilt-multiarch");',
    code: terminal,
  },
  {
    file: "plugins/homecli/src/engine/host.cjs",
    source: 'module.exports = process.env["HUHU_AGENT_PTY_HOST"];',
    code: terminal,
  },
  {
    file: "plugins/homecli/src/engine/spawn.ts",
    source: 'export const launch = (client) => client.call("terminal.run", { argv: ["/bin/huhu-agent-pty"] });',
    code: terminal,
  },
  {
    file: "plugins/homecli/src/engine/dispatch.ts",
    source:
      'export const dispatch = (client) => client.call("terminal.run", { argv: ["node", "codex-dispatch-helper.cjs"] });',
  },
  {
    file: "plugins/check/src/ui/raw-page.tsx",
    source: 'export const Page = () => <div className="hu-page"><main /></div>;',
    code: sharedLayout,
  },
  {
    file: "packages/workbench/src/sample/legacy-card.tsx",
    source:
      'export const Card = ({ inset }) => <section className={inset ? "hu-card-alt sample" : "hu-panel-frame"} />;',
    code: sharedLayout,
  },
  {
    file: "plugins/check/src/ui/allowed-layout.tsx",
    source:
      'import { PageLayout } from "@huhu/ui"; export const Page = () => <PageLayout title="示例"><section className="hu-card" /><section className="hu-panel-frame" /></PageLayout>;',
  },

  {
    file: "plugins/check/src/ui/native-date.tsx",
    source: 'export const Field = () => <input type="date" />;',
    code: nativeDate,
  },
  {
    file: "plugins/check/src/ui/native-time.tsx",
    source: 'export const Field = () => <input type={"time"} />;',
    code: nativeDate,
  },
  {
    file: "apps/check/src/native-datetime.tsx",
    source: "export const Field = () => <input type={`datetime-local`} />;",
    code: nativeDate,
  },
  {
    file: "packages/check/src/native-month.tsx",
    source: 'export const Field = () => <input type="MONTH" />;',
    code: nativeDate,
  },
  {
    file: "plugins/check/src/ui/allowed-date.tsx",
    source:
      'export const Field = () => <time dateTime="2026-12-18"><input type="text" data-widget-type="date" /></time>;',
  },
  { file: "packages/check/src/any.ts", source: "export const value: any = 1;", code: "typescript(no-explicit-any)" },
  {
    file: "packages/check/src/deep.ts",
    source: 'import value from "@huhu/tasks/src/private"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/react.ts",
    source: 'import value from "react"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/controls.ts",
    source: 'import { Button } from "@huhu/ui/controls"; export { Button };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/nested.ts",
    source: 'export * from "@huhu/ui/nested/widget";',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/history.ts",
    source: 'export { readGitHistory } from "@huhu/contracts/git-history";',
  },
  { file: "plugins/check/src/shared/ui.ts", source: 'export { Dialog } from "@huhu/ui";', code: forbiddenImport },
  {
    file: "plugins/check/src/shared/controls.ts",
    source: 'import { Button } from "@huhu/ui/controls"; export { Button };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/time.ts",
    source: 'export { formatVaultInstant } from "@huhu/contracts/vault-time";',
  },
  {
    file: "plugins/check/src/engine/lazy.ts",
    source: 'export const load = () => import("@huhu/ui/controls");',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/inline.ts",
    source: 'export type Props = import("@huhu/ui/nested/widget").Props;',
    code: uiDependency,
  },
  {
    file: "plugins/check/src/engine/literal.cjs",
    source: "module.exports = require(`@huhu/ui/nested/widget`);",
    code: uiDependency,
  },
  {
    file: "plugins/check/src/engine/alias.ts",
    source: 'import ui = require("@huhu/ui"); export { ui };',
    code: forbiddenImport,
  },
  { file: "plugins/check/src/shared/prefix.ts", source: 'export const value = require("@huhu/ui-kit");' },
  {
    file: "plugins/check/src/ui/allowed-ui.ts",
    source: 'export const ui = require("@huhu/ui"); export type Props = import("@huhu/ui/controls").ButtonProps;',
  },
  {
    file: "plugins/check/src/engine/view.ts",
    source: 'import value from "../ui/Screen.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/other.ts",
    source: 'import value from "@huhu/plugin-mcp/ui"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/fs.ts",
    source: 'import value from "node:fs"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/widget.ts",
    source: 'export { view } from "../ui/Screen.js";',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/model.ts",
    source: 'import value from "../engine/model.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/workbench.ts",
    source: 'import value from "@huhu/workbench"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/node.ts",
    source: 'import value from "node:fs"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/vault.ts",
    source: 'import value from "@huhu/vault"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/engine.ts",
    source: 'import value from "@huhu/plugin-tasks/engine"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/relative-engine.ts",
    source: 'import value from "../engine/view.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/panels/relative-engine.ts",
    source: 'export { value } from "../../engine/view.js";',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/engine-type.ts",
    source: 'import type { View } from "../engine/view.js"; export type Sample = View;',
  },
  {
    file: "plugins/check/src/engine/private.ts",
    source: 'import type { View } from "../../../tasks/src/engine/private.js"; export type Sample = View;',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/private.ts",
    source: 'import value from "../../../tasks/src/ui/private.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/ui/panels/private.ts",
    source: 'import value from "../../../../tasks/src/ui/private.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/shared/private.ts",
    source: 'import value from "../../../tasks/src/shared/private.js"; export { value };',
    code: forbiddenImport,
  },
  {
    file: "plugins/check/src/engine/allowed.ts",
    source: 'import value from "@huhu/vault"; export { value }; export const timeout = () => AbortSignal.timeout(100);',
  },
  { file: "plugins/check/src/ui/allowed.ts", source: 'import value from "@huhu/workbench"; export { value };' },
  {
    file: "plugins/check/src/ui/panels/allowed.ts",
    source: 'import value from "../../shared/view.js"; export { value };',
  },
  { file: "apps/check/src/bootstrap.ts", source: 'import value from "@huhu/plugin-tasks/ui"; export { value };' },
  {
    file: "plugins/tasks/src/engine/private-scan.ts",
    source: "export const start = (scan: () => void) => setInterval(scan, 5_000);",
    code: periodicTimer,
  },
  {
    file: "plugins/mail/src/engine/private-schedule.cjs",
    source: "module.exports = (sync) => globalThis.setInterval(sync, 60_000);",
    code: periodicTimer,
  },
  {
    file: "plugins/mail/src/engine/aliased-timer.ts",
    source: "export const { setInterval: schedule } = globalThis;",
    code: periodicTimer,
  },
  {
    file: "plugins/tasks/src/shared/private-clock.ts",
    source: 'import { setInterval as every } from "node:timers/promises"; export { every };',
    code: periodicTimer,
  },
  {
    file: "plugins/tasks/src/engine/chained-clock.ts",
    source: "export function poll() { setTimeout(poll, 5_000); }",
    code: periodicTimer,
  },
  {
    file: "plugins/tasks/src/engine/arrow-clock.ts",
    source: "export const poll = () => setTimeout(() => poll(), 100);",
    code: periodicTimer,
  },
  {
    file: "plugins/mail/src/engine/module-clock.ts",
    source: "export function schedule() { setTimeout(function () { tick(); }, 100); } function tick() { schedule(); }",
    code: periodicTimer,
  },
  {
    file: "plugins/tasks/src/engine/method-clock.ts",
    source: "export class Worker { schedule() { setTimeout(() => this.tick(), 100); } tick() { this.schedule(); } }",
    code: periodicTimer,
  },
  {
    file: "plugins/tasks/src/engine/once.ts",
    source: "export function expire(done: () => void) { setTimeout(() => done(), 100); }",
  },
  {
    file: "plugins/tasks/src/engine/shadow.ts",
    source: "export function poll() { setTimeout(() => { const poll = () => 1; poll(); }, 100); }",
  },
  {
    file: "plugins/tasks/src/engine/class-scope.ts",
    source:
      "export class A { poll() { setTimeout(() => this.finish(), 100); } finish() {} } export class B { finish() { this.poll(); } poll() {} }",
  },
  {
    file: "plugins/tasks/src/engine/technical-recovery.ts",
    source:
      "export function retry() {\n// oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 核对同次派遣的回执。\nsetTimeout(() => retry(), 100);\n}",
  },
  {
    file: "plugins/tasks/src/engine/reminder-fallback.ts",
    source: 'export const fallback = (api: { call(name: string): void }) => api.call("notifications.create");',
    code: directNotification,
  },
  {
    file: "plugins/automations/src/engine/reminder-fallback.ts",
    source: "export const fallback = (sink: { notify(): void }) => sink.notify();",
    code: directNotification,
  },
  {
    file: "plugins/mail/src/engine/fallback-event.ts",
    source:
      'export const fallback = (events: { publish(type: string): void }) => events.publish("notification.created");',
    code: directNotification,
  },
  {
    file: "plugins/tasks/src/engine/technical-timeouts.ts",
    source:
      "export function timeout(abort: () => void, acknowledge: () => void, finalize: () => void) { setTimeout(abort, 100); setTimeout(acknowledge, 200); setTimeout(finalize, 300); }",
  },
  {
    file: "plugins/tasks/src/engine/receipt-ack.ts",
    source:
      "// oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 轮询原生协议回执，作用域随连接关闭。\nexport const watch = (receiveAck: () => void) => setInterval(receiveAck, 100);",
  },
  {
    file: "plugins/tasks/src/engine/reminder-port.ts",
    source: 'export const reminder = { action: { capability: "notifications.create" } };',
  },
  {
    file: "plugins/tasks/src/ui/clock.ts",
    source: "export const watch = (render: () => void) => setInterval(render, 1_000);",
  },
];

for (const layer of ["engine", "shared"]) {
  const dir = `plugins/check/src/${layer}`;
  for (const { name, specifier, type, code } of [
    { name: "ui", specifier: "@huhu/ui", type: "DialogProps", code: uiDependency },
    { name: "controls", specifier: "@huhu/ui/controls", type: "ButtonProps", code: uiDependency },
    { name: "time", specifier: "@huhu/contracts/vault-time", type: "VaultInstantOptions" },
    { name: "history", specifier: "@huhu/contracts/git-history", type: "GitHistoryRequest" },
  ]) {
    cases.push(
      { file: `${dir}/require-${name}.ts`, source: `export const value = require("${specifier}");`, code },
      { file: `${dir}/require-${name}.cjs`, source: `module.exports = require("${specifier}");`, code },
      { file: `${dir}/type-${name}.ts`, source: `export type Value = import("${specifier}").${type};`, code },
    );
  }
}

const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-lint-rules-")));
try {
  const sandboxConfig = path.join(sandbox, "oxlint.json");
  // The production directory selectors are relative to the config.
  copyFileSync(config, sandboxConfig);
  mkdirSync(path.join(sandbox, "scripts"));
  for (const plugin of JSON.parse(readFileSync(production, "utf8")).jsPlugins) {
    copyFileSync(path.join(path.dirname(production), plugin), path.join(sandbox, plugin));
  }
  for (const { file, source } of cases) {
    const destination = path.join(sandbox, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source + "\n");
  }
  const normalize = (file) => path.relative(sandbox, path.resolve(sandbox, file)).split(path.sep).join("/");
  function check(expectedCases, label) {
    const output = path.join(sandbox, "diagnostics.json");
    const errors = path.join(sandbox, "linter-errors.txt");
    const stdout = openSync(output, "w");
    const stderr = openSync(errors, "w");
    let result;
    try {
      result = spawnSync(
        process.execPath,
        [oxlint, "--config", sandboxConfig, "--format", "json", ...cases.map(({ file }) => file)],
        {
          cwd: sandbox,
          stdio: ["ignore", stdout, stderr],
        },
      );
    } finally {
      closeSync(stdout);
      closeSync(stderr);
    }
    if (result.error) throw result.error;
    const report = readFileSync(output, "utf8");
    if (result.status !== 1)
      throw new Error(`lint 样例预期至少有一个违规，退出码 ${result.status}\n${report}${readFileSync(errors, "utf8")}`);
    const { diagnostics, number_of_files: filesChecked } = JSON.parse(report);
    if (filesChecked !== cases.length)
      throw new Error(`lint 只检查了 ${filesChecked} 个样例，预期 ${cases.length}\n${report}`);
    const got = diagnostics
      .map(({ filename, code, severity }) => `${normalize(filename)} ${code} ${String(severity).toLowerCase()}`)
      .sort();
    const expected = expectedCases.flatMap(({ file, code }) => (code ? [`${file} ${code} error`] : [])).sort();
    if (JSON.stringify(got) !== JSON.stringify(expected)) {
      const missing = expected.filter((item) => !got.includes(item));
      const unexpected = got.filter((item) => !expected.includes(item));
      throw new Error(`${label}与 lint 样例不符\n缺少：${missing.join(", ")}\n意外报错：${unexpected.join(", ")}`);
    }
  }

  check(cases, "生产配置");
  const withoutUiBoundary = JSON.parse(readFileSync(sandboxConfig, "utf8"));
  for (const { rules } of withoutUiBoundary.overrides) delete rules["huhu-plugin-boundaries/no-ui-dependency"];
  writeFileSync(sandboxConfig, JSON.stringify(withoutUiBoundary));
  check(
    cases.filter(({ code }) => code !== uiDependency),
    "移除 UI 依赖门禁后的配置",
  );
  const withoutScheduling = JSON.parse(readFileSync(config, "utf8"));
  for (const { rules } of withoutScheduling.overrides) {
    delete rules["huhu-scheduling/no-private-periodic-timer"];
    delete rules["huhu-scheduling/no-direct-notification-fallback"];
  }
  writeFileSync(sandboxConfig, JSON.stringify(withoutScheduling));
  check(
    cases.filter(({ code }) => code !== periodicTimer && code !== directNotification),
    "移除调度门禁后的配置",
  );
  for (const { rules } of withoutScheduling.overrides) delete rules["huhu-terminal/use-herdr-core"];
  writeFileSync(sandboxConfig, JSON.stringify(withoutScheduling));
  check(
    cases.filter(({ code }) => code !== periodicTimer && code !== directNotification && code !== terminal),
    "移除终端门禁后的配置",
  );
  console.log(`lint 样例 ${cases.length} 项及 UI 依赖、调度、终端规则删除反证通过`);
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
