import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  createReadStream,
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

// This wrapper is only for a disposable GitHub-hosted release runner. Linux uses
// the exact AppImage, fresh D-Bus session and existing accept-linux-candidate.sh.
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
assert.ok(process.platform === "darwin" || process.platform === "win32");
const target = process.platform === "darwin" ? "darwin-arm64" : "win32-x64";
assert.equal(process.env.RUNNER_OS, process.platform === "darwin" ? "macOS" : "Windows");
assert.equal(process.arch, process.platform === "darwin" ? "arm64" : "x64");
const checkout = process.cwd();
const receipt = JSON.parse(readFileSync(`test-results/release-packaging-${target}.json`, "utf8"));
assert.equal(receipt.target, target);
assert.equal(receipt.commit, process.env.GITHUB_SHA);
assert.equal(receipt.commit, execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim());
const executable = realpathSync(path.resolve(checkout, receipt.executable.path));
const asar = realpathSync(path.resolve(checkout, receipt.asar.path));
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
assert.ok(statSync(realpathSync(process.env.RUNNER_TEMP)).isDirectory());
const root = mkdtempSync(path.join(process.platform === "darwin" ? "/tmp" : process.env.RUNNER_TEMP, "huhu-rc-"));
const report = path.resolve("test-results/credential-journey.json");
const output = path.resolve("test-results/credential-artifacts");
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

let restoreMac = false;
let previousDefault;
let previousList;
let keychain;
const security = (...args) => {
  try {
    return execFileSync("/usr/bin/security", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    // Never echo the synthetic keychain password (or native command output).
    throw new Error("disposable CI keychain operation failed: " + args[0]);
  }
};
const quotedPaths = (value) =>
  value
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const match = /^\s*"([^"]+)"\s*$/u.exec(line);
      assert.ok(match, "could not establish the isolated keychain configuration");
      return match[1];
    });
try {
  if (process.platform === "darwin") {
    previousDefault = quotedPaths(security("default-keychain", "-d", "user"));
    previousList = quotedPaths(security("list-keychains", "-d", "user"));
    assert.equal(previousDefault.length, 1, "runner default keychain unavailable");
    assert.ok(previousList.length > 0, "runner keychain search list unavailable");
    keychain = path.join(realpathSync(root), "huhu-ci.keychain-db");
    const password = randomUUID();
    // Only a fresh runner profile and a newly-created synthetic test keychain.
    // No user's actual Keychain is accessed; neither credentials nor password are logged.
    security("create-keychain", "-p", password, keychain);
    restoreMac = true;
    security("unlock-keychain", "-p", password, keychain);
    security("list-keychains", "-d", "user", "-s", keychain);
    security("default-keychain", "-d", "user", "-s", keychain);
    assert.deepEqual(quotedPaths(security("default-keychain", "-d", "user")), [keychain]);
    assert.deepEqual(quotedPaths(security("list-keychains", "-d", "user")), [keychain]);
    env.HUHU_RELEASE_CREDENTIAL_KEYCHAIN = keychain;
  }
  mkdirSync("test-results", { recursive: true });
  // The unchanged real journey itself must save/reopen the synthetic native credential;
  // unavailable platform storage means a failed job, not a skipped success.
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
      "-g",
      "CLI 与 HTTP MCP",
    ],
    { env, stdio: "inherit" },
  );
  verifyCandidateReport(JSON.parse(readFileSync(report, "utf8")), "credentials", checkout);
  await assertPackageBytes();
  writeFileSync(
    "test-results/release-credential-native.json",
    JSON.stringify(
      {
        target,
        commit: receipt.commit,
        version: receipt.version,
        executableSha256: receipt.executable.sha256,
        asarSha256: receipt.asar.sha256,
        hostedRunner: true,
        backend: process.platform === "darwin" ? "temporary-keychain" : "disposable-runner-credential-manager",
        passed: 1,
        skipped: 0,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  if (restoreMac) {
    // Restore the disposable runner's original configuration even on test failure.
    // Failure to restore is a gate failure; runner disposal is not a success signal.
    try {
      security("list-keychains", "-d", "user", "-s", ...previousList);
      security("default-keychain", "-d", "user", "-s", ...previousDefault);
    } finally {
      security("delete-keychain", keychain);
    }
  }
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
}
