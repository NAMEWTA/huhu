// One explicitly authorized non-release QA ref. Never qualifies final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";

const source = "619869305d915367dc2c1cf361bfcbd86b486d09";
const qaRef = "refs/heads/qa/workbench-delivery-w12-platform-probes";
const win = process.platform === "win32";
const e = process.env;
const guardError = (message) => Object.assign(new Error(message), { admissionReason: message });
const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15_000 }).trim();
const reportDir = path.resolve("test-results/platform-probes");
const publicDir = path.join(reportDir, "public");
const report = {
  purpose: "targeted native platform probes, not full verification",
  source,
  candidate: e.GITHUB_SHA,
  label: e.HUHU_ADMISSION_RUNNER_LABEL,
  os: os.release(),
  thresholds: {
    startMemoryGiB: 10,
    startVolumeGiB: 40,
    stopMemoryGiB: 3,
    consecutiveLow: 2,
    stopVolumeGiB: 10,
    maximumUsedPercent: 85,
    maximumInodePercent: 90,
    sampleIntervalMs: 4000,
  },
  stages: [],
};
const allowed = new Set([
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-owned-command.ps1",
  ".github/scripts/workbench-owned-command.py",
]);
function validate() {
  if (
    e.GITHUB_ACTIONS !== "true" ||
    e.GITHUB_EVENT_NAME !== "push" ||
    e.GITHUB_REF !== qaRef ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" ||
    e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.arch !== "x64" ||
    e.RUNNER_ARCH !== "X64" ||
    !(win
      ? e.RUNNER_OS === "Windows" && e.HUHU_ADMISSION_RUNNER_LABEL === "windows-2022"
      : process.platform === "linux" && e.RUNNER_OS === "Linux" && e.HUHU_ADMISSION_RUNNER_LABEL === "ubuntu-22.04") ||
    !e.ImageOS ||
    !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== fs.realpathSync.native(process.cwd()) ||
    git("rev-parse", "HEAD") !== e.GITHUB_SHA ||
    git("rev-parse", "HEAD^") !== source ||
    git("diff", "--name-only", source, "HEAD")
      .split("\n")
      .some((p) => !allowed.has(p.trim())) ||
    git("status", "--porcelain", "--untracked-files=no")
  )
    throw guardError("unverified exact QA context, checkout or product source");
  report.runner = { imageOS: e.ImageOS, imageVersion: e.ImageVersion, node: process.version };
}
function persist() {
  fs.writeFileSync(path.join(publicDir, "summary.json"), JSON.stringify(report, null, 2) + "\n");
}
function admission(label) {
  const sample = platformResources();
  fs.writeFileSync(path.join(publicDir, label + "-admission.json"), JSON.stringify(sample, null, 2) + "\n");
  console.log(
    label,
    "admission",
    JSON.stringify({
      qualified: sample.qualified,
      memory: sample.memory.availableGiB,
      volumes: sample.volumes.observed.map((v) => ({ id: v.volumeId, qualified: v.qualified })),
      unverifiedVolumes: sample.volumes.unverified,
    }),
  );
  if (!sample.qualified) throw guardError("real initial resource floor not established");
  return sample;
}
const stages = [];
function unit(name, file) {
  stages.push({
    name,
    after: ["install"],
    seconds: 20 * 60,
    args: [
      "exec",
      "vitest",
      "run",
      file,
      "--maxWorkers=1",
      "--minWorkers=1",
      "--reporter=default",
      "--reporter=json",
      "--outputFile.json=test-results/platform-probes/" + name + ".json",
    ],
    report: "vitest",
  });
}
stages.push({ name: "install", seconds: 40 * 60, args: ["install", "--frozen-lockfile"] });
if (win) {
  stages.push({ name: "build", after: ["install"], seconds: 45 * 60, args: ["build"] });
  stages.push({
    name: "chromium",
    after: ["install"],
    seconds: 25 * 60,
    args: ["exec", "playwright", "install", "chromium"],
  });
  stages.push({
    name: "mail-native-a04",
    after: ["build", "chromium"],
    seconds: 75 * 60,
    args: ["e2e", "tests/e2e/workflows/mail.spec.ts", "--workers=1", "--reporter=list,json"],
    report: "playwright",
    env: { PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(reportDir, "mail-native-a04.json") },
  });
  unit("windows-package", "packages/vault/test/package.test.ts");
  unit("windows-operations", "packages/vault/test/operations.test.ts");
  unit("windows-s1-pipe", "plugins/homecli/test/remote-task-dispatch.test.ts");
} else {
  unit("linux-s1-af-unix", "plugins/homecli/test/remote-task-dispatch.test.ts");
  unit("linux-server-ipv6", "packages/kernel/test/server.test.ts");
  unit("linux-public-host-ipv6", "packages/kernel/test/public-host-config.test.ts");
  unit("linux-knowledge-jobs", "plugins/notes/test/knowledge-jobs.engine.test.ts");
}
function summarizeTests(stage) {
  if (!stage.report) return undefined;
  const value = JSON.parse(fs.readFileSync(path.join(reportDir, stage.name + ".json"), "utf8"));
  const result =
    stage.report === "vitest"
      ? {
          passed: value.numPassedTests,
          failed: value.numFailedTests,
          skipped: value.numPendingTests,
          todo: value.numTodoTests ?? 0,
          total: value.numTotalTests,
        }
      : {
          passed: value.stats.expected,
          failed: value.stats.unexpected + value.stats.flaky,
          skipped: value.stats.skipped,
          todo: 0,
          total: value.stats.expected + value.stats.unexpected + value.stats.flaky + value.stats.skipped,
        };
  if (
    Object.values(result).some((x) => !Number.isSafeInteger(x) || x < 0) ||
    result.total !== result.passed + result.failed + result.skipped + result.todo
  )
    throw guardError("original per-test report incomplete");
  // Publish names/status/duration only. Raw reporter payloads, traces, stderr,
  // synthetic authentication data and fixture Vaults stay on this ephemeral runner.
  const cases = [];
  if (stage.report === "vitest") {
    for (const file of value.testResults ?? [])
      for (const item of file.assertionResults ?? [])
        cases.push({
          file: path.relative(process.cwd(), file.name),
          name: item.fullName,
          status: item.status,
          duration: item.duration ?? null,
        });
  } else {
    function collect(suite) {
      for (const spec of suite.specs ?? [])
        for (const test of spec.tests ?? [])
          cases.push({
            file: spec.file,
            line: spec.line,
            name: spec.title,
            status: test.status,
            outcomes: (test.results ?? []).map(({ status, duration }) => ({ status, duration })),
          });
      for (const child of suite.suites ?? []) collect(child);
    }
    for (const suite of value.suites ?? []) collect(suite);
  }
  if (cases.length !== result.total) throw guardError("per-test case count differs from original summary");
  fs.writeFileSync(path.join(publicDir, stage.name + "-cases.json"), JSON.stringify({ result, cases }, null, 2) + "\n");
  return result;
}
let hardStopped = false;
let stopCurrent;
let interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    interrupted = true;
    hardStopped = true;
    stopCurrent?.("runner interrupted");
  });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nativeToken = (token) => /^[A-Za-z0-9_.\/:,@=+-]+$/.test(token);
function pnpmQuery(...args) {
  if (!args.every(nativeToken)) throw guardError("unexpected command token");
  return execFileSync(win ? e.ComSpec : "pnpm", win ? ["/d", "/s", "/c", "pnpm " + args.join(" ")] : args, {
    encoding: "utf8",
    timeout: 15_000,
    windowsHide: true,
  }).trim();
}
function sameOomCounters(before, now) {
  const keys = Object.keys(before);
  return keys.length === Object.keys(now).length && keys.every((key) => now[key] === before[key]);
}
async function runStage(stage) {
  const record = {
    name: stage.name,
    status: "not run",
    command: ["pnpm", ...stage.args],
    at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (
    hardStopped ||
    interrupted ||
    stage.after?.some((name) => report.stages.find((r) => r.name === name)?.status !== "passed")
  ) {
    record.reason = hardStopped ? "resource hard stop / interruption" : "failed prerequisite";
    persist();
    return;
  }
  let child;
  let timer;
  let killTimer;
  let hardStopReason;
  let exited = false;
  let exitResult;
  let low = 0;
  let preflight;
  let previous;
  const log = path.join(reportDir, stage.name + ".log");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const stopFile = path.join(reportDir, stage.name + ".stop");
  const recordSample = (value, kind) =>
    fs.appendFileSync(samples, JSON.stringify({ at: new Date().toISOString(), kind, ...value }) + "\n");
  const kill = (reason) => {
    if (hardStopReason) return;
    hardStopReason = reason;
    hardStopped = true;
    recordSample({ reason }, "hard-stop");
    console.error(stage.name, reason);
    if (!child?.pid) return;
    fs.writeFileSync(stopFile, reason);
    // A Windows wrapper owns a private KillOnJobClose job. Linux watches the
    // stop file and drains stable pidfd identities; never signal a reused PGID.
    killTimer = setTimeout(() => {
      if (exited) return;
      if (win) child.kill("SIGKILL");
      else {
        record.status = "failed";
        record.reason = hardStopReason;
        record.cleanup = "owned wrapper did not confirm drain; hosted job teardown required";
        report.status = "incomplete: resource stop cleanup unconfirmed";
        persist();
        // Parent death requests the wrapper's own subreaper cleanup. End the
        // isolated hosted job rather than run another stage or signal unknown PIDs.
        process.exit(1);
      }
    }, 7000);
  };
  try {
    if (!stage.args.every(nativeToken)) throw guardError("unexpected stage argument");
    preflight = admission(stage.name);
    previous = samplePlatformResources(preflight);
    recordSample(previous, "before");
    if (previous.availableGiB < 10 || !previous.diskQualified || previous.volumes.some((v) => v.freeGiB < 40))
      throw guardError("immediate resource recheck below initial floor");
    const fd = fs.openSync(log, "w");
    let error;
    try {
      const commandEnv = { ...e, ...stage.env };
      const args = win
        ? ["-NoProfile", "-NonInteractive", "-File", path.resolve(".github/scripts/workbench-owned-command.ps1")]
        : [path.resolve(".github/scripts/workbench-owned-command.py"), ...stage.args];
      if (win) commandEnv.HUHU_QA_FIXED_COMMAND = "pnpm " + stage.args.join(" ");
      commandEnv.HUHU_QA_STOP_FILE = stopFile;
      child = spawn(win ? "pwsh" : "python3", args, {
        env: commandEnv,
        cwd: process.cwd(),
        detached: !win,
        windowsHide: true,
        stdio: ["ignore", fd, fd],
      });
    } finally {
      fs.closeSync(fd);
    }
    const done = new Promise((resolve) => {
      child.once("error", (err) => {
        error = err;
        exited = true;
        resolve();
      });
      child.once("exit", (code, signal) => {
        exitResult = { code, signal };
        exited = true;
        resolve();
      });
    });
    stopCurrent = kill;
    const started = performance.now();
    let lastSample = started;
    record.status = "running";
    persist();
    const tick = () => {
      if (exited || hardStopReason) return;
      const at = performance.now();
      try {
        if (at - started >= stage.seconds * 1000) return kill("original scoped stage deadline");
        if (at - lastSample > 5000) return kill("resource sample scheduling gap exceeded 5 s");
        lastSample = at;
        const current = samplePlatformResources(preflight);
        recordSample(current, "running");
        if (performance.now() - at > 5000) return kill("resource sample missed hard-stop interval");
        if (!current.diskQualified) return kill("actual relevant volume crossed hard limit");
        if (!sameOomCounters(previous.oomCounters, current.oomCounters))
          return kill("native OOM counter changed; stop owned process tree");
        previous = current;
        low = current.availableGiB < 3 ? low + 1 : 0;
        if (low >= 2) return kill("two consecutive effective memory samples below 3 GiB");
        timer = setTimeout(tick, Math.max(0, 4000 - (performance.now() - at)));
      } catch (error) {
        kill("resource observation unavailable: " + resourceReason(error));
      }
    };
    timer = setTimeout(tick, 4000);
    await done;
    clearTimeout(timer);
    clearTimeout(killTimer);
    // The Linux wrapper reports success only after its own pidfd subreaper
    // verifies all descendants drained. Never probe/kill a numeric PGID after exit.
    // 124/125 are the wrappers' owned-tree stop/supervision results, and
    // signal-shaped exits also cannot prove a normal completed stage. Do not
    // start another independent slot even if later resource samples look good.
    if (
      error ||
      exitResult?.signal ||
      exitResult?.code === 124 ||
      exitResult?.code === 125 ||
      (typeof exitResult?.code === "number" && exitResult.code >= 128)
    ) {
      hardStopped = true;
      hardStopReason ??= "owned stage supervision stop or abnormal exit";
    }
    const final = samplePlatformResources(preflight);
    recordSample(final, "after");
    if (!final.diskQualified || !sameOomCounters(previous.oomCounters, final.oomCounters)) {
      hardStopped = true;
      hardStopReason ??= "final resource/OOM observation crossed hard stop";
    }
    record.exit = exitResult;
    record.status = hardStopReason || error || exitResult?.code !== 0 ? "failed" : "passed";
    if (hardStopReason || error) record.reason = hardStopReason ?? resourceReason(error);
    if (stage.report) {
      try {
        record.tests = summarizeTests(stage);
        if (
          record.status === "passed" &&
          (!record.tests.passed || record.tests.failed || record.tests.skipped || record.tests.todo)
        ) {
          record.status = "incomplete";
          record.reason = "original test report contains skipped, failed, todo or zero passed";
        }
      } catch (failure) {
        if (record.status === "passed") record.status = "incomplete";
        record.testReportReason = "original structured report absent, incomplete or unreadable";
      }
    }
    if (git("status", "--porcelain", "--untracked-files=no")) {
      hardStopped = true;
      record.status = "failed";
      record.reason = "tracked product/workflow changed during stage; preserve evidence";
    }
  } catch (error) {
    record.status = child ? "failed" : "blocked";
    record.reason = resourceReason(error);
    hardStopped = true;
    if (child && !exited) {
      kill(record.reason);
      const limit = Date.now() + 9000;
      while (!exited && Date.now() < limit) await sleep(100);
      if (!exited) record.cleanup = "owned wrapper did not confirm exit";
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    persist();
    console.log(stage.name, record.status, record.reason ?? "", record.exit ?? "");
  }
}

try {
  validate();
  fs.mkdirSync(publicDir, { recursive: true });
  if (process.argv[2] === "--preflight") {
    const initial = admission("runner");
    const at = performance.now();
    const sample = samplePlatformResources(initial);
    fs.writeFileSync(path.join(publicDir, "runner-periodic-probe.json"), JSON.stringify(sample, null, 2) + "\n");
    if (
      performance.now() - at > 5000 ||
      sample.availableGiB < 10 ||
      !sample.diskQualified ||
      sample.volumes.some((v) => v.freeGiB < 40)
    )
      throw guardError("periodic guard cannot establish initial floors in 5 s");
    report.status = "initial admission passed; not verification";
  } else if (process.argv[2] === "--run") {
    if (process.versions.node.split(".")[0] !== "24" || pnpmQuery("--version") !== "12.10.1")
      throw guardError("Node/pnpm version differs from locked project baseline");
    if (win) {
      const directory = path.join(e.RUNNER_TEMP, "huhu");
      fs.mkdirSync(directory, { recursive: true });
      e.TEMP = e.TMP = fs.realpathSync.native(directory);
    }
    const store = pnpmQuery("store", "path");
    if (!path.isAbsolute(store) || /[\r\n]/.test(store)) throw guardError("pnpm actual store path unverified");
    e.HUHU_QA_PNPM_STORE_PATH = store;
    for (const stage of stages) await runStage(stage);
    report.status = report.stages.every((s) => s.status === "passed")
      ? "scoped commands and original per-test reports passed; not final acceptance"
      : "incomplete";
    if (report.stages.some((s) => s.status !== "passed")) process.exitCode = 1;
  } else throw guardError("unknown platform probe mode");
} catch (error) {
  report.status = "blocked";
  report.reason = resourceReason(error);
  process.exitCode = 1;
  console.error(report.reason);
} finally {
  if (fs.existsSync(publicDir)) persist();
}
