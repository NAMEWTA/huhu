import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { verifyCandidateReport } from "./check-candidate-report.mjs";
import { requireReleaseRun } from "./release-run-context.ts";
import { parseOwnedPackagedPlan, ownedFileDigest } from "../tests/e2e/helpers/owned-packaged-plan.ts";

// This wrapper is only for a disposable GitHub-hosted release runner. Linux uses
// the exact AppImage, fresh D-Bus session and existing accept-linux-candidate.sh.
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
assert.ok(process.platform === "darwin" || process.platform === "win32");
const target = process.platform === "darwin" ? "darwin-arm64" : "win32-x64";
assert.equal(process.env.RUNNER_OS, process.platform === "darwin" ? "macOS" : "Windows");
assert.equal(process.arch, process.platform === "darwin" ? "arm64" : "x64");
const checkout = process.cwd();
const releaseWorkflow = process.env.GITHUB_WORKFLOW_REF?.startsWith(
  process.env.GITHUB_REPOSITORY + "/.github/workflows/release.yml@",
);
const releaseSelection = process.env.HUHU_RELEASE_OWNED_SELECTION;
if (releaseWorkflow || releaseSelection !== undefined) {
  assert.ok(
    releaseSelection === "stock" || releaseSelection === "credentials",
    "release cannot fall back to legacy mode",
  );
  assert.equal(process.env.HUHU_A24_OWNED_SELECTION, undefined);
  assert.equal(process.env.HUHU_A24_INSTALLED_RECEIPT, undefined);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const version = JSON.parse(readFileSync("package.json", "utf8")).version;
  requireReleaseRun(process.env, process, commit, version, "package", target);
}
const strictSelection = releaseSelection ?? process.env.HUHU_A24_OWNED_SELECTION;
assert.ok(
  strictSelection === undefined || strictSelection === "stock" || strictSelection === "credentials",
  "unknown optional owned packaged selection",
);
const strict = strictSelection !== undefined;
const installedFile = process.env.HUHU_A24_INSTALLED_RECEIPT;
assert.ok(!installedFile || strict, "installed payload cannot silently use legacy wrapper");
const presentation = installedFile ? "installed" : "unpacked";
const runnerTemp = realpathSync(process.env.RUNNER_TEMP);
if (strict && !releaseWorkflow) assert.equal(process.env.HUHU_A24_PRODUCT_SHA, process.env.GITHUB_SHA);

const receipt = JSON.parse(readFileSync(`test-results/release-packaging-${target}.json`, "utf8"));
assert.equal(receipt.target, target);
assert.equal(receipt.commit, process.env.GITHUB_SHA);
assert.equal(receipt.commit, execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim());
let executable = realpathSync(path.resolve(checkout, receipt.executable.path));
let asar = realpathSync(path.resolve(checkout, receipt.asar.path));
const expected = path.resolve(
  checkout,
  process.platform === "darwin"
    ? "apps/desktop/release/mac-arm64/HUHU.app/Contents/MacOS/HUHU"
    : "apps/desktop/release/win-unpacked/HUHU.exe",
);
assert.equal(executable, realpathSync(expected));
const expectedAsar = path.resolve(
  path.dirname(expected),
  process.platform === "darwin" ? "../Resources/app.asar" : "resources/app.asar",
);
assert.equal(asar, realpathSync(expectedAsar));
let asset;
let installation = null;
if (strict) {
  const expectedAssetName = "HUHU-" + receipt.version + "-" + target + (target === "darwin-arm64" ? ".dmg" : ".exe");
  const matchedAssets = receipt.assets.filter((item) => item.name === expectedAssetName);
  assert.equal(matchedAssets.length, 1, "exact distribution asset missing");
  asset = {
    path: path.join(checkout, "apps", "desktop", "release", expectedAssetName),
    sha256: matchedAssets[0].sha256,
  };
  assert.equal(await ownedFileDigest(asset.path), asset.sha256);
  if (installedFile) {
    const f = path.resolve(installedFile);
    const rel = path.relative(runnerTemp, f);
    const fi = lstatSync(f);
    assert.ok(
      rel &&
        rel !== ".." &&
        !rel.startsWith(".." + path.sep) &&
        !path.isAbsolute(rel) &&
        realpathSync(f) === f &&
        fi.isFile() &&
        fi.nlink === 1 &&
        fi.size <= 32768,
      "private actual installer receipt unavailable",
    );
    const installed = JSON.parse(readFileSync(f, "utf8"));
    assert.equal(installed.protocol, 1);
    assert.equal(installed.commit, receipt.commit);
    assert.equal(installed.version, receipt.version);
    assert.equal(installed.target, target);
    assert.deepEqual(installed.asset, asset);
    assert.equal(installed.executable.sha256, receipt.executable.sha256);
    assert.equal(installed.asar.sha256, receipt.asar.sha256);
    executable = realpathSync(installed.executable.path);
    asar = realpathSync(installed.asar.path);
    assert.equal(executable, installed.executable.path);
    assert.equal(asar, installed.asar.path);
    assert.equal(
      asar,
      path.join(
        target === "darwin-arm64"
          ? path.resolve(path.dirname(executable), "../Resources")
          : path.join(path.dirname(executable), "resources"),
        "app.asar",
      ),
    );
    installation = installed.installation;
  }
}

async function assertPackageBytes() {
  for (const [file, expectedHash] of [
    [executable, receipt.executable.sha256],
    [asar, receipt.asar.sha256],
  ]) {
    const hash = createHash("sha256");
    for await (const bytes of createReadStream(file)) hash.update(bytes);
    assert.equal(hash.digest("hex"), expectedHash, "verified packaged bytes changed");
  }
}
await assertPackageBytes();
assert.ok(statSync(runnerTemp).isDirectory());
const root = mkdtempSync(path.join(process.platform === "darwin" ? "/tmp" : runnerTemp, strict ? "a24-" : "huhu-rc-"));
const prefix = strict ? "owned-" + presentation + "-" + strictSelection : "credential";
const report = path.resolve("test-results/" + prefix + "-journey.json");
const output = path.resolve("test-results/" + prefix + "-artifacts");
const env = {
  ...process.env,
  HUHU_PACKAGED_EXE: executable,
  HUHU_PACKAGED_RELEASE_CREDENTIAL_ACCEPTANCE: "1",
  HUHU_RELEASE_CREDENTIAL_ROOT: realpathSync(root),
  HUHU_CANDIDATE_GIT_SHA: receipt.commit,
  HUHU_RELEASE_CREDENTIAL_TARGET: target,
  PLAYWRIGHT_JSON_OUTPUT_FILE: report,
  TMPDIR: realpathSync(root),
  TMP: realpathSync(root),
  TEMP: realpathSync(root),
};
delete env.HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE;
delete env.HUHU_PACKAGED_SSH_ACCEPTANCE;
if (strict) {
  const plan = {
    protocol: 1,
    commit: receipt.commit,
    version: receipt.version,
    target,
    presentation,
    selection: strictSelection,
    credentialBackend: "vault",
    asset,
    executable: { path: executable, sha256: receipt.executable.sha256 },
    asarSha256: receipt.asar.sha256,
    installation,
  };
  parseOwnedPackagedPlan(plan, {
    checkout,
    root: realpathSync(root),
    runnerTemp,
    commit: receipt.commit,
    version: receipt.version,
    platform: process.platform,
    arch: process.arch,
  });
  const file = path.join(realpathSync(root), "owned-packaged-plan.json");
  writeFileSync(file, JSON.stringify(plan) + "\n", { flag: "wx", mode: 0o600 });
  Object.assign(env, {
    HUHU_PACKAGED_OWNED_ACCEPTANCE: "1",
    HUHU_PACKAGED_OWNED_ROOT: realpathSync(root),
    HUHU_PACKAGED_OWNED_PLAN: file,
    HUHU_PACKAGED_OWNED_SELECTION: strictSelection,
  });
  if (strictSelection === "stock") delete env.HUHU_PACKAGED_RELEASE_CREDENTIAL_ACCEPTANCE;
}

try {
  mkdirSync("test-results", { recursive: true });
  // The packaged journey must reopen the restored Vault under a fresh profile and authenticate.
  execFileSync(
    process.execPath,
    [
      path.resolve("node_modules/@playwright/test/cli.js"),
      "test",
      "-c",
      "playwright.packaged.config.ts",
      "--workers=1",
      "--forbid-only",
      "--reporter=list,json",
      `--output=${output}`,
      ...(strictSelection === "stock" ? ["--grep-invert", "CLI 与 HTTP MCP"] : ["-g", "CLI 与 HTTP MCP"]),
    ],
    { env, stdio: "inherit" },
  );
  const originalReport = JSON.parse(readFileSync(report, "utf8"));
  verifyCandidateReport(originalReport, strictSelection === "stock" ? "package-stock" : "credentials", checkout);
  const cases = [];
  if (strict) {
    const walk = (suite) => {
      for (const spec of suite.specs ?? [])
        cases.push({ titleSha256: createHash("sha256").update(spec.title).digest("hex"), passed: true, retry: 0 });
      for (const child of suite.suites ?? []) walk(child);
    };
    for (const suite of originalReport.suites) walk(suite);
  }
  await assertPackageBytes();
  if (strict) assert.equal(await ownedFileDigest(asset.path), asset.sha256);
  writeFileSync(
    strict ? "test-results/" + prefix + "-native.json" : "test-results/release-credential-native.json",
    JSON.stringify(
      {
        target,
        commit: receipt.commit,
        version: receipt.version,
        executableSha256: receipt.executable.sha256,
        asarSha256: receipt.asar.sha256,
        hostedRunner: true,
        backend: "vault",
        ...(strict && {
          presentation,
          assetSha256: asset.sha256,
          selection: strictSelection,
          cases,
          exactOriginalReporter: true,
          actualRunningIdentityVerified: true,
        }),
        passed: strictSelection === "stock" ? 6 : 1,
        skipped: 0,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  // The strict lane retains this owned root until its outer owned supervisor verifies drainage.
  if (!strict) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
}
