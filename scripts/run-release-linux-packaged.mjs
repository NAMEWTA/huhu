import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { verifyCandidateReport } from "./check-candidate-report.mjs";
import { requireReleaseRun } from "./release-run-context.ts";
import { ownedFileDigest, parseOwnedPackagedPlan } from "../tests/e2e/helpers/owned-packaged-plan.ts";

const mode = process.argv[2];
assert.equal(process.argv.length, 3);
const modes = { "unpacked-stock": ["unpacked", "stock"], "appimage-credentials": ["appimage", "credentials"] };
assert.ok(Object.hasOwn(modes, mode), "unknown release-owned packaged journey");
const [presentation, selection] = modes[mode];
const checkout = realpathSync.native(process.cwd()),
  runnerTemp = realpathSync.native(process.env.RUNNER_TEMP);
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: checkout,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
  timeout: 15000,
}).trim();
const version = JSON.parse(readFileSync(path.join(checkout, "package.json"), "utf8")).version;
const target = "linux-x64";
requireReleaseRun(process.env, process, commit, version, "package", target);
const receipt = JSON.parse(readFileSync("test-results/release-packaging-linux-x64.json", "utf8"));
assert.equal(receipt.commit, commit);
assert.equal(receipt.version, version);
assert.equal(receipt.target, target);
const suffix = "AppImage";
const name = "HUHU-" + version + "-" + target + "." + suffix;
const matching = receipt.assets.filter((asset) => asset.name === name);
assert.equal(matching.length, 1);
const asset = { path: path.join(checkout, "apps/desktop/release", name), sha256: matching[0].sha256 };
assert.equal(await ownedFileDigest(asset.path), asset.sha256);
let executable =
    presentation === "appimage" ? null : realpathSync.native(path.resolve(checkout, receipt.executable.path)),
  installation = null;
if (executable) {
  assert.equal(await ownedFileDigest(executable), receipt.executable.sha256);
  assert.equal(
    await ownedFileDigest(path.join(path.dirname(executable), "resources", "app.asar")),
    receipt.asar.sha256,
  );
}
const root = realpathSync.native(mkdtempSync(path.join(realpathSync.native("/tmp"), "a24-")));
for (const name of ["home", "config", "data", "state", "runtime", "cache"])
  mkdirSync(path.join(root, name), { mode: 0o700 });
const plan = {
  protocol: 1,
  commit,
  version,
  target,
  presentation,
  selection,
  credentialBackend: "secret-service",
  asset,
  executable: { path: executable, sha256: receipt.executable.sha256 },
  asarSha256: receipt.asar.sha256,
  installation,
};
parseOwnedPackagedPlan(plan, { checkout, root, runnerTemp, commit, version, platform: "linux", arch: "x64" });
const planPath = path.join(root, "owned-packaged-plan.json");
writeFileSync(planPath, JSON.stringify(plan) + "\n", { flag: "wx", mode: 0o600 });
const report = path.join(checkout, "test-results", "owned-" + mode + "-journey.json");
const artifacts = path.join(root, "playwright-artifacts");
const playwright = realpathSync.native(path.join(checkout, "node_modules/@playwright/test/cli.js"));
const node = realpathSync.native(process.execPath);
assert.ok(process.env.PLAYWRIGHT_BROWSERS_PATH, "actual private hosted Chromium cache required");
const env = {
  PATH: path.dirname(node) + ":/usr/local/bin:/usr/bin:/bin",
  LANG: "C.UTF-8",
  GIO_USE_VFS: "local",
  NODE_OPTIONS: "--max-old-space-size=4096",
  HOME: path.join(root, "home"),
  USERPROFILE: path.join(root, "home"),
  XDG_CONFIG_HOME: path.join(root, "config"),
  XDG_DATA_HOME: path.join(root, "data"),
  XDG_STATE_HOME: path.join(root, "state"),
  XDG_RUNTIME_DIR: path.join(root, "runtime"),
  XDG_CACHE_HOME: path.join(root, "cache"),
  TMPDIR: root,
  TMP: root,
  TEMP: root,
  GITHUB_ACTIONS: "true",
  RUNNER_ENVIRONMENT: "github-hosted",
  RUNNER_OS: "Linux",
  RUNNER_TEMP: runnerTemp,
  GITHUB_SHA: commit,
  HUHU_CANDIDATE_GIT_SHA: commit,
  HUHU_PACKAGED_OWNED_ACCEPTANCE: "1",
  HUHU_PACKAGED_OWNED_ROOT: root,
  HUHU_PACKAGED_OWNED_PLAN: planPath,
  HUHU_PACKAGED_OWNED_SELECTION: selection,
  HUHU_ACCEPTANCE_PROFILE_ROOT: root,
  HUHU_RELEASE_SELECTION: selection,
  PLAYWRIGHT_JSON_OUTPUT_FILE: report,
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
  HUHU_RELEASE_NODE: node,
  HUHU_RELEASE_PLAYWRIGHT: playwright,
  HUHU_RELEASE_RESULTS: artifacts,
  ...(executable
    ? { HUHU_PACKAGED_EXE: executable }
    : {
        HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE: "1",
        HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT: asset.path,
        HUHU_TASK_JOURNEY_PACKAGE_SHA: asset.sha256,
      }),
};
if (selection === "credentials") {
  const provider = realpathSync.native(process.env.HUHU_CODEX_DISPATCH_BIN);
  assert.equal(
    await ownedFileDigest(provider),
    "880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971",
    "actual pinned synthetic external provider binary differs",
  );
  env.HUHU_CODEX_DISPATCH_BIN = provider;
}
// The original credential/SSH journeys run against a new D-Bus and actual
// native keyring. No developer environment and no legacy full-process census.
execFileSync(
  "/usr/bin/dbus-run-session",
  [
    "--",
    "/bin/bash",
    "-c",
    [
      "set -euo pipefail",
      'printf "%s" "huhu-isolated-acceptance" | gnome-keyring-daemon --unlock --components=secrets >/dev/null',
      'export HUHU_ACCEPTANCE_DBUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS" HUHU_RELEASE_DBUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS"',
      'if [ "$HUHU_RELEASE_SELECTION" = stock ]; then',
      '  exec xvfb-run -a "$HUHU_RELEASE_NODE" "$HUHU_RELEASE_PLAYWRIGHT" test -c playwright.packaged.config.ts --workers=1 --forbid-only --reporter=list,json --output="$HUHU_RELEASE_RESULTS" --grep-invert "CLI 与 HTTP MCP"',
      "else",
      '  exec xvfb-run -a "$HUHU_RELEASE_NODE" "$HUHU_RELEASE_PLAYWRIGHT" test -c playwright.packaged.config.ts --workers=1 --forbid-only --reporter=list,json --output="$HUHU_RELEASE_RESULTS" -g "CLI 与 HTTP MCP"',
      "fi",
    ].join("\n"),
  ],
  { env, cwd: checkout, stdio: "inherit", timeout: 20 * 60 * 1000 },
);
const raw = JSON.parse(readFileSync(report, "utf8"));
verifyCandidateReport(raw, selection === "stock" ? "package-stock" : "credentials", checkout);
assert.equal(await ownedFileDigest(asset.path), asset.sha256);
if (executable) {
  assert.equal(await ownedFileDigest(executable), receipt.executable.sha256);
  assert.equal(
    await ownedFileDigest(path.join(path.dirname(executable), "resources", "app.asar")),
    receipt.asar.sha256,
  );
}
const cases = [];
const walk = (suite) => {
  for (const spec of suite.specs ?? [])
    cases.push({ titleSha256: createHash("sha256").update(spec.title).digest("hex"), passed: true, retry: 0 });
  for (const sub of suite.suites ?? []) walk(sub);
};
for (const suite of raw.suites) walk(suite);
const result = {
  protocol: 1,
  target,
  commit,
  version,
  presentation,
  selection,
  assetName: name,
  assetSha256: asset.sha256,
  executableSha256: receipt.executable.sha256,
  asarSha256: receipt.asar.sha256,
  backend: "temporary-dbus-secret-service",
  exactOriginalReporter: true,
  passed: cases.length,
  skipped: 0,
  cases,
  actualRunningIdentityVerified: true,
};
writeFileSync(
  path.join(checkout, "test-results", "owned-" + mode + "-native.json"),
  JSON.stringify(result, null, 2) + "\n",
  { flag: "wx", mode: 0o600 },
);
// Retain only this private fixture root until the independent outer subreaper
// proves all owned descendants exited; do not call the legacy /proc-wide helper.
console.log(JSON.stringify(result));
