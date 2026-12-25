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
import {
  captureScaleStep,
  inventory,
  prefix,
  prefixFailures,
  requireScaleSteps,
  schedule,
  sha256,
  summarize,
  treeBudgetMs,
} from "./scale-baseline.ts";

const [mode, layer, profile = "fresh"] = process.argv.slice(2);
assert(
  (mode === "aa" || mode === "diagnostic") &&
    (layer === "copied" || layer === "settled") &&
    (profile === "fresh" || profile === "reuse"),
  "Expected: aa|diagnostic copied|settled [fresh|reuse]",
);
const hc = process.env.HUHU_HOMECLI_HC_BIN;
assert(process.platform !== "win32" && hc && existsSync(hc), "Fixed prefix requires POSIX and HUHU_HOMECLI_HC_BIN");
const base = path.resolve("temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants");
const source = process.env.HUHU_SCALE_SEED;
if (source)
  assert(/^run-[A-Za-z0-9]{6}$/.test(source), "HUHU_SCALE_SEED must name a previous run in the evidence directory");
mkdirSync(base, { recursive: true });
const run = mkdtempSync(path.join(base, "run-"));
const seed = source ? path.join(base, source) : run;
/**
 * @param {string} file
 * @returns {unknown}
 */
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
/**
 * Decoded JSON objects, never arrays or primitives. The callers still check
 * each required result field against its actual expected type.
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
 * @param {unknown} value
 * @param {string} context
 * @returns {Record<string, unknown>}
 */
function record(value, context) {
  if (!isRecord(value)) throw new Error("Invalid actual " + context);
  return value;
}
/**
 * @param {unknown} value
 * @param {string} context
 * @returns {unknown[]}
 */
function rows(value, context) {
  if (!Array.isArray(value)) throw new Error("Missing actual " + context);
  return value;
}
const plan = schedule(mode === "diagnostic");
/** @typedef {{id:string,arm:string,treeMs:number|null,failure:string|null,prefixMs:number|null,prefixFailures?:string[]}} Sample */
/** @type {Sample[]} */
const samples = plan.map(({ id, arm }) => ({ id, arm, treeMs: null, failure: "not started", prefixMs: null }));
const initialSummary = {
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
  hc: sha256(readFileSync(hc)),
  node: process.version,
  platform: process.platform,
  started: new Date().toISOString(),
};
/** @type {typeof initialSummary & {digest?:string,abort?:string}} */
const summary = initialSummary;
function publish() {
  writeFileSync(path.join(run, "summary.json"), JSON.stringify({ ...summary, groups: summarize(samples) }, null, 2));
}
console.log("[P01]", run);
publish();

// Recheck local headroom between serial E2E invocations. Lead still owns the
// shared slot, host-wide preflight and monitoring while a child is running.
/**
 * @param {string} dir
 * @param {string} scratch
 */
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

/**
 * @param {string} dir
 * @param {"prefix" | "seed" | "aa" | "diagnostic"} phase
 * @param {string} scratch
 * @param {string} profileDir
 */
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
    const privatePath = path.join(scratch, key);
    env[key] = privatePath;
    mkdirSync(privatePath, { recursive: true });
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
      HUHU_HOMECLI_HC_BIN: hc,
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
  const report = record(read(json), "Playwright report");
  assert.deepEqual(report.errors, []);
  const specs = rows(report.suites, "report suites").flatMap((suite) =>
    rows(record(suite, "report suite").specs, "suite specs"),
  );
  /** @type {Parameters<typeof prefixFailures>[0]} */
  const records = specs.flatMap((item) => {
    const spec = record(item, "report spec");
    const title = spec.title;
    if (typeof title !== "string") throw new Error("Missing actual Playwright spec title");
    return rows(spec.tests, "spec tests").flatMap((test) =>
      rows(record(test, "report test").results, "test results").map((item) => {
        const result = record(item, "test result");
        if (typeof result.status !== "string") throw new Error("Missing actual Playwright result status");
        const error = result.error == null ? undefined : record(result.error, "test error");
        const stack = error?.stack;
        if (stack !== undefined && typeof stack !== "string") throw new Error("Invalid actual Playwright error stack");
        return {
          title,
          status: result.status,
          ...(stack === undefined ? {} : { error: { stack } }),
          errors: rows(result.errors, "result errors"),
        };
      }),
    );
  });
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
  const inventoryDigest = record(read(path.join(seed, "inventory.json")), "seed inventory").digest;
  assert(typeof inventoryDigest === "string", "Missing actual seed digest");
  assert.match(inventoryDigest, /^[a-f0-9]{64}$/);
  summary.digest = inventoryDigest;
  for (const row of samples) {
    const dir = path.join(run, row.id);
    mkdirSync(dir);
    const scratch = mkdtempSync(path.join(work, "case-"));
    const profileDir = profile === "fresh" ? path.join(scratch, "profile") : path.join(work, row.arm);
    row.failure = "interrupted";
    publish();
    const measured = captureScaleStep(() => {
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
    });
    if (!measured.ok) row.failure = String(measured.error);
    const sampled = captureScaleStep(() => {
      const file = path.join(dir, "sample.json");
      if (existsSync(file)) {
        const sample = record(read(file), "scale sample");
        if (sample.treeMs !== null && typeof sample.treeMs !== "number")
          throw new Error("Invalid actual scale sample tree time");
        if (sample.failure != null && typeof sample.failure !== "string")
          throw new Error("Invalid actual scale sample failure");
        row.treeMs = sample.treeMs;
        if (measured.ok) row.failure = sample.failure ?? row.failure;
      }
    });
    if (!sampled.ok && measured.ok) row.failure = String(sampled.error);
    const published = captureScaleStep(publish);
    requireScaleSteps(measured, sampled, published);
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
      samples.every((s) => s.treeMs !== null && s.treeMs <= treeBudgetMs),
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
