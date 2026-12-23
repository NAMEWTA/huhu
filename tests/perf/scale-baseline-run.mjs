// Lead only, from repo root after the original strict spec. Each child fully
// exits before the next Playwright invocation. No nested runners or servers.
// export HUHU_HOMECLI_HC_BIN="$(command -v hc)"
// node tests/perf/scale-baseline-run.mjs aa copied
// HUHU_SCALE_SEED=run-xxxxxx node tests/perf/scale-baseline-run.mjs diagnostic settled
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inventory, prefix, prefixFailures, schedule, sha256, summarize, treeBudgetMs } from "./scale-baseline.ts";

const [mode, layer, profile = "fresh"] = process.argv.slice(2);
assert(
  ["aa", "diagnostic"].includes(mode) && ["copied", "settled"].includes(layer) && ["fresh", "reuse"].includes(profile),
  "Expected: aa|diagnostic copied|settled [fresh|reuse]",
);
assert(
  process.platform !== "win32" && existsSync(process.env.HUHU_HOMECLI_HC_BIN ?? ""),
  "Fixed prefix requires POSIX and HUHU_HOMECLI_HC_BIN",
);
const base = path.resolve("temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants");
const source = process.env.HUHU_SCALE_SEED;
if (source)
  assert(/^run-[A-Za-z0-9]{6}$/.test(source), "HUHU_SCALE_SEED must name a previous run in the evidence directory");
mkdirSync(base, { recursive: true });
const run = mkdtempSync(path.join(base, "run-"));
const seed = source ? path.join(base, source) : run;
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const plan = schedule(mode === "diagnostic");
const samples = plan.map(({ id, arm }) => ({ id, arm, treeMs: null, failure: "not started", prefixMs: null }));
const summary = {
  mode,
  layer,
  profile,
  seed,
  treeBudgetMs,
  prefix,
  samples,
  harnessCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  desktopBuild: read("apps/desktop/out/build-info.json"),
  desktopOut: inventory("apps/desktop/out").digest,
  lock: sha256(readFileSync("pnpm-lock.yaml")),
  hc: sha256(readFileSync(process.env.HUHU_HOMECLI_HC_BIN)),
  node: process.version,
  platform: process.platform,
  started: new Date().toISOString(),
};
function publish() {
  writeFileSync(path.join(run, "summary.json"), JSON.stringify({ ...summary, groups: summarize(samples) }, null, 2));
}
console.log("[P01]", run);
publish();

// Recheck local headroom between serial E2E invocations. Lead still owns the
// shared slot, host-wide preflight and monitoring while a child is running.
function checkHeadroom(dir, scratch) {
  for (const volume of [dir, scratch, "node_modules", "apps/desktop/out"]) {
    const fs = statfsSync(volume);
    assert(
      fs.bavail * fs.bsize >= 40 * 1024 ** 3 &&
        fs.blocks - fs.bfree <= (fs.bavail * 85) / 15 &&
        fs.ffree >= fs.files * 0.1,
      `Disk or inode limit: ${volume}`,
    );
  }
  if (process.platform !== "linux") return;
  const minimum = 20 * 1024 ** 3;
  assert(
    Number(readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s*(\d+)/m)?.[1]) * 1024 >= minimum,
    "Low MemAvailable",
  );
  const group = readFileSync("/proc/self/cgroup", "utf8").match(/^0::(\/.*)$/m)?.[1];
  if (!group) return;
  const root = "/sys/fs/cgroup";
  for (let current = path.join(root, group); current.startsWith(root + "/"); current = path.dirname(current)) {
    for (const key of ["memory.high", "memory.max"]) {
      const file = path.join(current, key);
      if (!existsSync(file)) continue;
      const limit = readFileSync(file, "utf8").trim();
      if (limit !== "max")
        assert(
          Number(limit) - Number(readFileSync(path.join(current, "memory.current"), "utf8")) >= minimum,
          `Low headroom: ${file}`,
        );
    }
  }
}

function invoke(dir, phase, scratch, profileDir) {
  checkHeadroom(dir, scratch);
  const before = phase === "prefix";
  const json = path.join(dir, phase + ".json");
  // perf.spec.ts uses process.env directly, including the history roots and
  // USER_DATA_ARG under tmpdir(). Keep them private even for the prefix.
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (/^(HC_|HUHU_|ELECTRON_RENDERER_URL)/.test(key) && key !== "HUHU_ACCEPTANCE_DBUS_ADDRESS") delete env[key];
  for (const key of [
    "HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "XDG_CACHE_HOME",
    "CODEX_HOME",
    "CLAUDE_CONFIG_DIR",
    "PI_CODING_AGENT_DIR",
    "PI_CODING_AGENT_SESSION_DIR",
    "ANTIGRAVITY_CLI_HOME",
  ]) {
    env[key] = path.join(scratch, key);
    mkdirSync(env[key], { recursive: true });
  }
  const args = [
    "node_modules/@playwright/test/cli.js",
    "test",
    before ? "tests/e2e/perf.spec.ts" : "tests/e2e/perf-scale-baseline.spec.ts",
  ];
  if (before) args.push("-g", prefix.join("|"));
  args.push(
    "--workers=1",
    "--retries=0",
    "--trace=off",
    "--reporter=list,json",
    "--output",
    path.join(dir, phase + "-results"),
  );
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: {
      ...env,
      TMPDIR: scratch,
      PLAYWRIGHT_JSON_OUTPUT_FILE: json,
      HUHU_HOMECLI_HC_BIN: process.env.HUHU_HOMECLI_HC_BIN,
      HUHU_HOMECLI_ISOLATED_CORE: "1",
      HUHU_PERF_STRICT: "1",
      HUHU_SCALE_BASELINE: phase,
      HUHU_SCALE_DIR: dir,
      HUHU_SCALE_SEED_DIR: seed,
      HUHU_SCALE_LAYER: layer,
      HUHU_SCALE_PROFILE: profileDir,
      HUHU_SCALE_DIGEST: summary.digest,
    },
  });
  if (result.error) throw result.error;
  const report = read(json);
  assert.deepEqual(report.errors, []);
  const specs = report.suites.flatMap((s) => s.specs);
  const records = specs.flatMap((spec) =>
    spec.tests.flatMap((t) =>
      t.results.map((r) => ({ title: spec.title, status: r.status, error: r.error, errors: r.errors })),
    ),
  );
  const failures = before ? prefixFailures(records) : [];
  if (!before)
    assert.deepEqual(
      records.map((r) => r.status),
      ["passed"],
    );
  assert.equal(
    result.status,
    failures.length ? 1 : 0,
    `${phase} stopped (${result.signal ?? result.status}), see ${json}`,
  );
  return failures;
}

const work = mkdtempSync(path.join(tmpdir(), "huhu-p01-"));
try {
  if (!source) invoke(run, "seed", work, "");
  summary.digest = read(path.join(seed, "inventory.json")).digest;
  assert.match(summary.digest, /^[a-f0-9]{64}$/);
  for (const row of samples) {
    const dir = path.join(run, row.id);
    mkdirSync(dir);
    const scratch = mkdtempSync(path.join(work, "case-"));
    const profileDir = profile === "fresh" ? path.join(scratch, "profile") : path.join(work, row.arm);
    row.failure = "interrupted";
    publish();
    try {
      if (row.arm === "after") {
        const start = performance.now();
        try {
          row.prefixFailures = invoke(dir, "prefix", mkdtempSync(path.join(scratch, "prefix-")), "");
        } finally {
          row.prefixMs = performance.now() - start;
        }
      }
      invoke(dir, mode, scratch, profileDir);
      row.failure = row.prefixFailures?.length ? "Prefix budget exceeded: " + row.prefixFailures.join(", ") : null;
    } catch (error) {
      row.failure = String(error);
      throw error; // Never relabel a missing or failed prefix as an independent launch.
    } finally {
      const file = path.join(dir, "sample.json");
      if (existsSync(file)) {
        const sample = read(file);
        row.treeMs = sample.treeMs;
        row.failure = sample.failure ?? row.failure;
      }
      publish();
    }
    rmSync(scratch, { recursive: true });
  }
  // Collect the whole interleave even if a timing budget is exceeded. A
  // diagnostic replay includes extra probes and never enters the A/A result.
  assert.equal(inventory("apps/desktop/out").digest, summary.desktopOut, "Desktop build changed during sampling");
  assert(
    samples.every((s) => s.treeMs !== null && s.failure === null),
    "P01 missing or invalid samples",
  );
  if (mode === "aa")
    assert(
      samples.every((s) => s.treeMs <= treeBudgetMs),
      "P01 tree budget exceeded",
    );
} catch (error) {
  summary.abort = String(error);
  throw error;
} finally {
  publish();
  console.log("[P01]", run, summarize(samples));
  rmSync(work, { recursive: true, force: true });
}
