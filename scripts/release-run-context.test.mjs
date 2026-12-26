import assert from "node:assert/strict";
import test from "node:test";
import { requireReleaseRun } from "./release-run-context.ts";

const commit = "1".repeat(40);
const version = "0.0.24";
const tag = "refs/tags/v" + version;
const linux = { platform: "linux", arch: "x64" };
const baseline = {
  GITHUB_ACTIONS: "true",
  RUNNER_ENVIRONMENT: "github-hosted",
  GITHUB_REPOSITORY: "NAMEWTA/huhu",
  GITHUB_JOB: "package",
  GITHUB_SHA: commit,
  GITHUB_WORKFLOW_SHA: commit,
  GITHUB_RUN_ID: "9876543210",
  GITHUB_RUN_ATTEMPT: "2",
  GITHUB_REF: tag,
  GITHUB_REF_NAME: "v" + version,
  GITHUB_EVENT_NAME: "push",
  GITHUB_WORKFLOW_REF: "NAMEWTA/huhu/.github/workflows/release.yml@" + tag,
  RUNNER_OS: "Linux",
  RUNNER_ARCH: "X64",
  HUHU_RELEASE_TARGET: "linux-x64",
};
test("actual release context admits only the matching target of each disposable hosted job", () => {
  for (const [job, target, platform, arch, os, runnerArch] of [
    ["package", "linux-x64", "linux", "x64", "Linux", "X64"],
    ["package", "darwin-arm64", "darwin", "arm64", "macOS", "ARM64"],
    ["package", "win32-x64", "win32", "x64", "Windows", "X64"],
    ["linux-server", "server-linux-amd64", "linux", "x64", "Linux", "X64"],
    ["release", "release-assets", "linux", "x64", "Linux", "X64"],
  ]) {
    const env = { ...baseline, GITHUB_JOB: job, HUHU_RELEASE_TARGET: target, RUNNER_OS: os, RUNNER_ARCH: runnerArch };
    assert.equal(requireReleaseRun(env, { platform, arch }, commit, version, job, target).target, target);
  }
});
test("branch dispatch may test a package but not create a release", () => {
  const ref = "refs/heads/qualification";
  const env = {
    ...baseline,
    GITHUB_REF: ref,
    GITHUB_REF_NAME: "qualification",
    GITHUB_WORKFLOW_REF: "NAMEWTA/huhu/.github/workflows/release.yml@" + ref,
    GITHUB_EVENT_NAME: "workflow_dispatch",
  };
  assert.equal(requireReleaseRun(env, linux, commit, version, "package", "linux-x64").ref, ref);
  assert.throws(() =>
    requireReleaseRun(
      { ...env, GITHUB_JOB: "release", HUHU_RELEASE_TARGET: "release-assets" },
      linux,
      commit,
      version,
      "release",
      "release-assets",
    ),
  );
});
for (const [field, value] of [
  ["RUNNER_ENVIRONMENT", "self-hosted"],
  ["GITHUB_ACTIONS", "false"],
  ["GITHUB_REPOSITORY", "other/repo"],
  ["GITHUB_JOB", "verify"],
  ["GITHUB_SHA", "2".repeat(40)],
  ["GITHUB_WORKFLOW_SHA", "2".repeat(40)],
  ["GITHUB_WORKFLOW_REF", "NAMEWTA/huhu/.github/workflows/ci.yml@" + tag],
  ["GITHUB_REF", "refs/tags/v0.0.23"],
  ["GITHUB_REF_NAME", "v0.0.23"],
  ["GITHUB_RUN_ATTEMPT", "0"],
  ["GITHUB_RUN_ID", "unknown"],
  ["RUNNER_ARCH", "ARM64"],
  ["RUNNER_OS", "Windows"],
  ["HUHU_RELEASE_TARGET", "server-linux-amd64"],
]) {
  test("release identity fails closed for " + field, () => {
    assert.throws(() =>
      requireReleaseRun({ ...baseline, [field]: value }, linux, commit, version, "package", "linux-x64"),
    );
  });
}
