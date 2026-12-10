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
  assert.deepEqual(hits.sort(), [
    ["plugins/tasks/src/ui/TaskQuickAdd.tsx", 7, "huhu-shared-layout(use-shared-layout)"],
    ["plugins/tasks/src/ui/TaskGraphView.tsx", 4, "check-ui-colors"],
    ["plugins/tasks/src/ui/tasks.css", 8, "check-ui-colors"],
    ["plugins/tasks/src/ui/tasks.css", 8, "color-no-hex"],
  ].sort());
  for (const { file, line, boundary, alternative } of expected) {
    const rules = hits.filter(([p, n]) => p === file && n === line).map(([, , rule]) => rule);
    t.diagnostic(`${file}:${line} ${boundary} → ${alternative} | ${rules.join(", ") || "当前漏报"}`);
  }
});
