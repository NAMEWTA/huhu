import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { collectReceipt } from "./e2e-shards.mjs";
import { requireReleaseRun } from "./release-run-context.ts";
import { ownedFileDigest, fixtureSocketBudget } from "../tests/e2e/helpers/owned-packaged-plan.ts";

const checkout = realpathSync.native(process.cwd());
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const target = "server-linux-amd64";
const run = requireReleaseRun(process.env, process, commit, version, "linux-server", target);
const receipt = JSON.parse(readFileSync("test-results/release-packaging-server-linux-amd64.json", "utf8"));
assert.equal(receipt.target, target);
assert.equal(receipt.commit, commit);
assert.equal(receipt.version, version);
const name = "HUHU-" + version + "-" + target + ".tar.gz";
assert.equal(receipt.assets.length, 1);
assert.equal(receipt.assets[0].name, name);
const archive = path.join(checkout, "apps/server/dist", name);
assert.equal(await ownedFileDigest(archive), receipt.assets[0].sha256);
const runner = realpathSync.native(process.env.RUNNER_TEMP);
const root = path.join(runner, "rs-" + run.runId + "-" + run.attempt);
assert.equal(realpathSync.native(root), root);
const r = lstatSync(root);
assert.ok(r.isDirectory() && !r.isSymbolicLink() && r.uid === process.getuid() && (r.mode & 0o077) === 0);
const hc = path.join(root, "hc-0.1.23", "hc");
const hcSha = "10efdba04b80f46be9c13a68fc28f9293084456f778f60c49f1ed0e4e6eedbee";
const codex = path.join(root, "codex-0.170.0", "codex-x86_64-unknown-linux-musl");
assert.equal(await ownedFileDigest(hc), hcSha);
assert.equal(await ownedFileDigest(codex), "880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971");
const scratch = path.join(root, "s");
for (const folder of [scratch, ...["home", "config", "data", "runtime", "cache"].map((n) => path.join(root, n))])
  mkdirSync(folder, { mode: 0o700 });
assert.ok(
  fixtureSocketBudget(path.join(scratch, "vXXXXXX", "r")),
  "release server fixture exceeds actual socket limit",
);
const report = path.join(checkout, "test-results/release-server-journeys.json");
const env = {
  PATH: process.env.PATH,
  LANG: "C.UTF-8",
  HOME: path.join(root, "home"),
  USERPROFILE: path.join(root, "home"),
  XDG_CONFIG_HOME: path.join(root, "config"),
  XDG_DATA_HOME: path.join(root, "data"),
  XDG_CACHE_HOME: path.join(root, "cache"),
  XDG_RUNTIME_DIR: path.join(root, "runtime"),
  TMPDIR: scratch,
  TMP: scratch,
  TEMP: scratch,
  RUNNER_TEMP: runner,
  ...Object.fromEntries(
    [
      "GITHUB_ACTIONS",
      "GITHUB_REPOSITORY",
      "GITHUB_JOB",
      "GITHUB_SHA",
      "GITHUB_WORKFLOW_SHA",
      "GITHUB_WORKFLOW_REF",
      "GITHUB_RUN_ID",
      "GITHUB_RUN_ATTEMPT",
      "GITHUB_REF",
      "GITHUB_REF_NAME",
      "GITHUB_EVENT_NAME",
      "RUNNER_ENVIRONMENT",
      "RUNNER_OS",
      "RUNNER_ARCH",
      "HUHU_RELEASE_TARGET",
      "PLAYWRIGHT_BROWSERS_PATH",
    ].map((k) => [k, process.env[k]]),
  ),
  HUHU_RELEASE_OWNED_SERVER: "1",
  HUHU_RELEASE_SERVER_ROOT: root,
  HUHU_RELEASE_HC_VERSION: "0.1.23",
  HUHU_RELEASE_HC_SHA256: hcSha,
  HUHU_HOMECLI_HC_BIN: hc,
  HUHU_CODEX_DISPATCH_BIN: codex,
  HUHU_SERVER_ARCHIVE: archive,
  PLAYWRIGHT_JSON_OUTPUT_FILE: report,
};
assert.ok(env.PLAYWRIGHT_BROWSERS_PATH);
const spec = "workflows/linux-server-package.spec.ts";
execFileSync(
  process.execPath,
  [
    path.join(checkout, "node_modules/@playwright/test/cli.js"),
    "test",
    "tests/e2e/" + spec,
    "--workers=1",
    "--forbid-only",
    "--reporter=list,json",
    "--output=" + path.join(root, "playwright-artifacts"),
  ],
  { cwd: checkout, env, stdio: "inherit", timeout: 20 * 60 * 1000 },
);
const raw = JSON.parse(readFileSync(report, "utf8"));
const checked = collectReceipt(raw, checkout, [spec], "execution");
assert.equal(checked.cases.length, 2);
assert.equal(checked.counts.expected, 2);
assert.equal(checked.attempted, 2);
assert.equal(checked.declaredSkipped, 0);
assert.equal(checked.counts.skipped, 0);
assert.ok(checked.passed);
const titles = [];
function walk(suite) {
  for (const s of suite.specs ?? []) {
    titles.push(s.title);
    assert.equal(s.ok, true);
    assert.equal(s.tests[0].results.length, 1);
    assert.equal(s.tests[0].results[0].retry, 0);
    assert.equal(s.tests[0].results[0].status, "passed");
  }
  for (const child of suite.suites ?? []) walk(child);
}
for (const suite of raw.suites) walk(suite);
assert.deepEqual(
  titles.sort(),
  ["干净服务包首登与重启", "旅程 3 发行服务同一 Web Key 派遣重启对账与公开 MCP 授权扫描"].sort(),
);
assert.equal(await ownedFileDigest(archive), receipt.assets[0].sha256);
writeFileSync(
  "test-results/release-server-native.json",
  JSON.stringify(
    {
      protocol: 1,
      target,
      commit,
      version,
      assetName: name,
      assetSha256: receipt.assets[0].sha256,
      actualOriginalCases: checked.cases,
      passed: 2,
      skipped: 0,
    },
    null,
    2,
  ) + "\n",
  { flag: "wx", mode: 0o600 },
);
// Keep the fixture on this disposable VM until the outer child owner proves it drained.
