import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ssh = "打包后：SSH 连接回环主机、读回测试文件并在退出后回收";
const credentials = "打包后：CLI 与 HTTP MCP 逐项授权，Safe 锁定期间读取邮件并恢复新格式备份";
const stock = [
  "打包后：通知从顶部中央展开，关闭回焦并读回已读状态",
  "打包后：创建笔记并保存；新建任务并勾选；导出数据包",
  "打包后：无随包 HC 的 Space 首次准备宿主并启动同一 shell 会话",
  "打包后：CLI 版本、离线操作手册、Vault 自带技能与 vault.info",
  "打包后：看板两张卡片移除取消与整板保存回读",
  "打包后：原生监听发现外部笔记，工作台改名后按新路径回读",
  ssh,
  "打包后：自动化发生、运行抽屉与任务详情使用同一笔派遣",
];
const dashboardInventory = [
  "候选看板：四主题明暗、减少动效、放大与键盘移动保存",
  "候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回",
  "B15 卡片设置分区与整板撤销：候选安装包",
];
const selections = new Map([
  ["package", [...stock, credentials]],
  ["package-stock", stock],
  ["ssh", [ssh]],
  ["credentials", [credentials]],
  ["dashboard", dashboardInventory],
]);

const ordinaryCounts = new Map([
  ...["tasks", "native", "standalone-web", "rule", "tools-web", "git", "gateway", "homecli"].map((mode) => [mode, 1]),
  ...["close", "external-agent", "workspace"].map((mode) => [mode, 2]),
  ["web", 4],
  ["web-terminal", 3],
]);

export function verifyCandidateReport(report, mode, checkout = process.cwd(), platform = process.platform) {
  const expected = selections.get(mode);
  const count = expected?.length ?? ordinaryCounts.get(mode);
  assert.ok(count, "unknown candidate selection");
  assert.equal(report.stats.expected, count);
  for (const name of ["unexpected", "skipped", "flaky"]) assert.equal(report.stats[name], 0, name);
  assert.ok(Array.isArray(report.errors) && report.errors.length === 0, "reporter errors");
  if (!expected) return;
  // The dashboard candidate uses the ordinary Playwright config and an exact workflow.
  // The package/SSH/credentials selections keep the existing packaged config and inventory.
  const dashboard = mode === "dashboard";
  // Playwright 1.65 serializes rootDir and project.testDir with forward slashes, even on Windows.
  // Compare the exact path (including case/drive); only normalize Windows path separators.
  const nativePath = platform === "win32" ? path.win32 : path.posix;
  const reportPath = (value) => (platform === "win32" ? value.replaceAll("\\", "/") : value);
  const dir = nativePath.join(checkout, dashboard ? "tests/e2e" : "tests/e2e/packaged");
  const configFile = dashboard ? "playwright.config.ts" : "playwright.packaged.config.ts";
  const sourceFile = dashboard ? "workflows/dashboard-appearance-package.spec.ts" : "packaged.spec.ts";
  assert.equal(
    reportPath(report.config.configFile),
    reportPath(nativePath.join(checkout, configFile)),
    "wrong packaged config",
  );
  assert.equal(reportPath(report.config.rootDir), reportPath(dir), "wrong packaged report root");
  assert.equal(report.config.projects.length, 1);
  const [project] = report.config.projects;
  assert.equal(project.id, "");
  assert.equal(project.name, "");
  assert.equal(reportPath(project.testDir), reportPath(dir));
  assert.equal(project.retries, 0);
  assert.equal(project.repeatEach, 1);

  const specs = [];
  function collect(suite) {
    for (const spec of suite.specs) specs.push(spec);
    for (const group of suite.suites ?? []) collect(group);
  }
  for (const suite of report.suites) collect(suite);
  assert.deepEqual(specs.map((s) => s.title).sort(), [...expected].sort(), "wrong packaged inventory");
  assert.equal(new Set(specs.map((s) => s.id)).size, expected.length, "duplicate packaged case IDs");
  for (const s of specs) {
    assert.equal(s.file, sourceFile, "wrong packaged source");
    assert.ok(typeof s.id === "string" && s.id.length > 0 && s.ok === true, "invalid packaged case identity/outcome");
    assert.equal(s.tests.length, 1);
    const [caseResult] = s.tests;
    assert.equal(caseResult.projectId, project.id);
    assert.equal(caseResult.projectName, project.name);
    assert.equal(caseResult.expectedStatus, "passed");
    assert.equal(caseResult.status, "expected");
    assert.equal(caseResult.results.length, 1);
    const [result] = caseResult.results;
    assert.equal(result.retry, 0);
    assert.equal(result.status, "passed");
    assert.ok(!result.error && Array.isArray(result.errors) && result.errors.length === 0, "case result has errors");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, mode] = process.argv.slice(2);
  verifyCandidateReport(JSON.parse(readFileSync(file, "utf8")), mode);
}
