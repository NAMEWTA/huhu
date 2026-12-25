import assert from "node:assert/strict";

type Environment = Record<string, string | undefined>;
type ReleaseJob = "package" | "linux-server" | "release";
type ActualHost = { platform: string; arch: string };

export function requireReleaseRun(
  env: Environment,
  host: ActualHost,
  commit: string,
  version: string,
  job: ReleaseJob,
  target: string,
) {
  assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.RUNNER_ENVIRONMENT, "github-hosted");
  assert.equal(env.GITHUB_REPOSITORY?.toLowerCase(), "namewta/huhu");
  assert.equal(env.GITHUB_JOB, job);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.equal(env.GITHUB_SHA, commit);
  assert.equal(env.GITHUB_WORKFLOW_SHA, commit);
  assert.match(version, /^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/u);
  assert.match(env.GITHUB_RUN_ID ?? "", /^[1-9][0-9]*$/u);
  assert.match(env.GITHUB_RUN_ATTEMPT ?? "", /^[1-9][0-9]*$/u);
  const ref = env.GITHUB_REF;
  const releaseTag = "refs/tags/v" + version;
  assert.ok(
    ref === releaseTag ||
      (job !== "release" && env.GITHUB_EVENT_NAME === "workflow_dispatch" && /^refs\/heads\/.+/u.test(ref ?? "")),
    "not the release version or a non-publishing branch dispatch",
  );
  assert.ok(env.GITHUB_EVENT_NAME === "push" || env.GITHUB_EVENT_NAME === "workflow_dispatch");
  assert.equal(env.GITHUB_WORKFLOW_REF, env.GITHUB_REPOSITORY + "/.github/workflows/release.yml@" + ref);
  assert.equal(env.GITHUB_REF_NAME, ref?.replace(/^refs\/(?:heads|tags)\//u, ""));
  const expected = {
    "linux-x64": ["linux", "x64", "Linux", "X64"],
    "darwin-arm64": ["darwin", "arm64", "macOS", "ARM64"],
    "win32-x64": ["win32", "x64", "Windows", "X64"],
    "server-linux-amd64": ["linux", "x64", "Linux", "X64"],
    "release-assets": ["linux", "x64", "Linux", "X64"],
  };
  assert.ok(Object.hasOwn(expected, target));
  assert.equal(env.HUHU_RELEASE_TARGET, target);
  assert.ok(
    job === "package"
      ? ["linux-x64", "darwin-arm64", "win32-x64"].includes(target)
      : target === (job === "release" ? "release-assets" : "server-linux-amd64"),
  );
  assert.deepEqual(
    [host.platform, host.arch, env.RUNNER_OS, env.RUNNER_ARCH],
    expected[target as keyof typeof expected],
  );
  return { commit, version, target, job, runId: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT, ref };
}
