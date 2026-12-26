// Scoped, disposable Linux QA; one original 10k dispatcher A/B diagnostic, no final acceptance.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { platformResources, reason as resourceReason, samplePlatformResources } from "./workbench-admission.mjs";
import { summarize } from "./workbench-a12-e2-summary.mjs";
import { cohorts, summarizeA12, unavailableA12 } from "./workbench-a12-report.mjs";

const e = process.env;
const ref = "refs/heads/qa/workbench-delivery-a12-search-path-qualification-20261225";
const origin = "2a2c6b0857b6f9e8e58fbed681f8a7059e0ec797";
const a = "dc42f6dd0c0cbe7c65aed8ffeb7cb34d9757490f";
const b = "f7d9fd95a88d07b29976e79dd7fbd06c1000259e";
const approved = [
  ".github/workflows/ci.yml",
  ".github/scripts/workbench-admission.mjs",
  ".github/scripts/workbench-owned-command.py",
  ".github/scripts/workbench-platform-probes.mjs",
  ".github/scripts/workbench-a12-e2-summary.mjs",
  ".github/scripts/workbench-a12-report.mjs",
].sort();
const handoff = "cfc7c7ba3ddb0343b71a38b2c654ff1874086507";
const handoffRef = "refs/remotes/origin/handoff/workbench-delivery-2026-12-25";
const driverPath = ".agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/e2";
const driverNames = ["browser.mjs", "editor.mjs", "engine.mjs", "external.mjs", "observations.mjs",
  "packages.mjs", "restricted.mjs", "run.mjs", "search.mjs", "sftp-entry.mjs", "worker.mjs"];
const driverSha256 = "ba5c052f88a3b5b6ef2eae9caa99ebb6dd24a6f8b360117506bc56d0df22f2ac";
const driverBudget = { kind: "explicit-per-run", ramStartGiB: 10, ramStopGiB: 3,
  diskStartGiB: 40, diskStopGiB: 10, diskUsedMax: 0.85, inodeUsedMax: 0.9 };
const qa = fs.realpathSync.native(process.cwd());
const fail = (message) => Object.assign(new Error(message), { admissionReason: message });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (cwd, ...args) => execFileSync("git", args, {
  cwd, encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "pipe"],
}).trim();
const clean = (cwd) => !git(cwd, "status", "--porcelain", "--untracked-files=normal");
const head = (cwd) => git(cwd, "rev-parse", "HEAD");
const changes = (left, right) => git(qa, "diff", "--name-only", "--no-renames", left, right).split("\n").filter(Boolean).sort();
function requirePaths(left, right, expected) {
  if (JSON.stringify(changes(left, right)) !== JSON.stringify([...expected].sort()))
    throw fail("pinned commit differs outside its exact allowed paths");
}
function parent(child, expected) {
  if (git(qa, "show", "-s", "--format=%P", child) !== expected)
    throw fail("pinned single-parent relation unverified");
}
const report = {
  purpose: "one same-runner 10k A/B pair, eligibility controls and separate final stage counts; not final acceptance",
  handoff, driverSha256,
  origin, a, b,
  candidate: e.GITHUB_SHA,
  run: e.GITHUB_RUN_ID,
  attempt: e.GITHUB_RUN_ATTEMPT,
  thresholds: { startMemoryGiB: 10, startVolumeGiB: 40, stopMemoryGiB: 3, consecutiveLow: 2,
    stopVolumeGiB: 10, maximumUsedPercent: 85, maximumInodePercent: 90, sampleIntervalMs: 4000 },
  stages: [],
};
let own, publicDir, product, scratch, storeBase, driver;
let verifiedHierarchy, previousOomCounters;
let hardStopped = false;
let interrupted = false;
let stopCurrent;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  hardStopped = true;
  interrupted = true;
  stopCurrent?.("runner interrupted");
});
function checkQa() {
  if (head(qa) !== e.GITHUB_SHA || !clean(qa))
    throw fail("QA checkout changed or contains non-ignored files");
}
function checkProduct(expected) {
  checkQa();
  const records = git(qa, "worktree", "list", "--porcelain").split(/\n\n/u);
  if (!records.some((record) => record.split("\n")[0] === "worktree " + qa))
    throw fail("QA worktree registration unverified");
  if (!expected) {
    if (records.length !== 1 || fs.existsSync(product))
      throw fail("unexpected worktree count or product directory already exists");
    return;
  }
  if (records.length !== 2 ||
      !records.some((record) => {
        const lines = record.split("\n");
        return lines[0] === "worktree " + product && lines[1] === "HEAD " + expected && lines.includes("detached");
      }) ||
      fs.realpathSync.native(product) !== product || head(product) !== expected || !clean(product))
    throw fail("exact detached product worktree, SHA or clean tree unverified");
}
function validate() {
  if (
    e.GITHUB_ACTIONS !== "true" || e.GITHUB_EVENT_NAME !== "push" || e.GITHUB_REF !== ref ||
    e.GITHUB_REPOSITORY?.toLowerCase() !== "namewta/huhu" || e.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.platform !== "linux" || process.arch !== "x64" || e.RUNNER_OS !== "Linux" || e.RUNNER_ARCH !== "X64" ||
    e.HUHU_ADMISSION_RUNNER_LABEL !== "ubuntu-22.04" || !e.ImageOS || !e.ImageVersion ||
    !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "") || !/^\d+$/.test(e.GITHUB_RUN_ID ?? "") ||
    !/^\d+$/.test(e.GITHUB_RUN_ATTEMPT ?? "") || !path.isAbsolute(e.RUNNER_TEMP ?? "") ||
    fs.realpathSync.native(e.GITHUB_WORKSPACE) !== qa
  ) throw fail("exact hosted QA context unverified");
  checkQa();
  parent(e.GITHUB_SHA, b);
  parent(b, a);
  parent(a, origin);
  requirePaths(b, e.GITHUB_SHA, approved);
  requirePaths(origin, a, ["packages/kernel/test/search-path-syntax-parent.test.ts","packages/kernel/test/search-path-policy-parity.test.ts"]);
  requirePaths(a, b, ["packages/kernel/src/search-path-syntax.ts"]);
  // Only the already-fetched, exact public handoff commit is eligible.
  if (git(qa, "rev-parse", "--is-shallow-repository") !== "false" ||
      git(qa, "cat-file", "-t", handoff) !== "commit" ||
      git(qa, "cat-file", "-t", "f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5") !== "commit")
    throw fail("fixed driver Git history unverified");
  git(qa, "merge-base", "--is-ancestor", handoff, handoffRef);
  const entries = git(qa, "ls-tree", handoff + ":" + driverPath).split("\n");
  const expectedEntries = entries.map((row) => {
    const match = /^100644 blob [a-f0-9]{40}\t([a-z0-9-]+\.mjs)$/.exec(row);
    if (!match) throw fail("fixed driver tree contains an unexpected entry type");
    return match[1];
  });
  if (JSON.stringify(expectedEntries) !== JSON.stringify(driverNames))
    throw fail("fixed 11-file driver inventory differs");
  report.workflowOnlyPaths = approved;
  report.ancestry = [origin, a, b, e.GITHUB_SHA];
  report.runner = { release: os.release(), imageOS: e.ImageOS, imageVersion: e.ImageVersion,
    node: process.version, sqlite: process.versions.sqlite };
}
function initDirectory(mode) {
  const base = fs.realpathSync.native(e.RUNNER_TEMP);
  own = path.join(base, `huhu-a12-e2-pair-${e.GITHUB_RUN_ID}-${e.GITHUB_RUN_ATTEMPT}`);
  publicDir = path.join(own, "public");
  product = path.join(own, "product");
  scratch = path.join(own, "scratch");
  driver = path.join(scratch, "e2");
  storeBase = path.join(own, "pnpm-store");
  if (mode === "--preflight") {
    fs.mkdirSync(own, { mode: 0o700 });
    fs.mkdirSync(publicDir, { mode: 0o700 });
  }
  for (const directory of [own, publicDir]) {
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory)
      throw fail("owned output directory is not canonical");
  }
  if (mode === "--run") {
    if (fs.readdirSync(own).some((entry) => entry !== "public"))
      throw fail("stale private data in owned run directory");
    const prior = JSON.parse(fs.readFileSync(path.join(publicDir, "summary.json"), "utf8"));
    if (prior.candidate !== e.GITHUB_SHA || prior.run !== e.GITHUB_RUN_ID || prior.attempt !== e.GITHUB_RUN_ATTEMPT ||
        prior.status !== "initial admission passed; not verification")
      throw fail("initial admission record unverified for this run");
    const preflightSample = JSON.parse(fs.readFileSync(path.join(publicDir, "runner-periodic-probe.json"), "utf8"));
    verifiedHierarchy = hierarchy(preflightSample.linuxHierarchy, preflightSample.oomCounters);
    if (!initialFloor(preflightSample)) throw fail("saved initial periodic resource proof unqualified");
    previousOomCounters = preflightSample.oomCounters;
    fs.mkdirSync(scratch, { mode: 0o700 });
    fs.mkdirSync(storeBase, { mode: 0o700 });
  }
  e.HUHU_QA_REPORT_DIR = own;
  e.HUHU_QA_PUBLIC_DIR = publicDir;
  e.HUHU_QA_PRODUCT_DIR = product;
  e.HUHU_QA_SCRATCH_DIR = scratch;
  e.HUHU_QA_E2_DRIVER_DIR = driver;
  e.npm_config_store_dir = storeBase;
  e.TMPDIR = scratch;
  e.TMP = scratch;
  e.TEMP = scratch;
  checkProduct(null);
}
function checkDriver() {
  const names = fs.readdirSync(driver).filter((name) => name.endsWith(".mjs")).sort();
  if (fs.realpathSync.native(driver) !== driver || JSON.stringify(names) !== JSON.stringify(driverNames))
    throw fail("fixed driver directory or inventory changed");
  const hashes = Object.fromEntries(names.map((name) => {
    const file = path.join(driver, name);
    if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file)
      throw fail("fixed driver file identity changed");
    return [name, digest(fs.readFileSync(file))];
  }));
  if (digest(JSON.stringify(hashes)) !== driverSha256) throw fail("fixed driver SHA-256 mismatch");
  return hashes;
}
function copyDriver() {
  fs.mkdirSync(driver, { mode: 0o700 });
  for (const name of driverNames) {
    const bytes = execFileSync("git", ["show", handoff + ":" + driverPath + "/" + name],
      { cwd: qa, timeout: 15_000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    fs.writeFileSync(path.join(driver, name), bytes, { mode: 0o600, flag: "wx" });
  }
  report.driver = { source: handoff, files: checkDriver(), sha256: driverSha256 };
}
const writePublic = (name, value) => fs.writeFileSync(path.join(publicDir, name), JSON.stringify(value, null, 2) + "\n");
const persist = () => writePublic("summary.json", report);
// Admission keeps exact canonical paths privately for periodic comparison. The
// artifact includes role names, device/accounting counters, not absolute paths.
function redactAdmission(sample) {
  return {
    ...sample,
    volumes: {
      ...sample.volumes,
      observed: sample.volumes.observed.map((volume) => ({
        ...volume,
        paths: volume.paths.map(({ resolvedParent: _privatePath, ...row }) => row),
      })),
    },
  };
}
// The original driver cannot read the actual kernel cgroup root's absent
// memory limits. Qualify only when independent outer sampling proves each
// non-root controller and both OOM counters, with no disabled/hidden level.
function hierarchy(detail, counters) {
  if (detail?.namespace?.verified !== true ||
      detail.cgroupScope !== "verified process membership through mounted hierarchy root" ||
      !Array.isArray(detail.cgroups) || !detail.cgroups.length)
    throw fail("complete outer cgroup hierarchy not established");
  const rows = detail.cgroups;
  const root = Math.max(...rows.map((row) => row.depth));
  const proof = [];
  if (!Number.isSafeInteger(root) || root < 0) throw fail("invalid outer cgroup depth");
  for (let depth = 0; depth <= root; depth++) {
    const group = rows.filter((row) => row.depth === depth);
    if (depth === root) {
      if (group.length !== 1 || group[0].version !== 2 || group[0].status !== "visible-root-no-limit-files" ||
          !Array.isArray(group[0].absent) || !["memory.high", "memory.max"].every((name) => group[0].absent.includes(name)) ||
          group[0].absent.some((name) => !["memory.high", "memory.max", "memory.current"].includes(name)))
        throw fail("the only absent memory limits must be the actual fully visible root");
      proof.push({ depth, status: group[0].status, absent: group[0].absent });

      continue;
    }
    if (group.length !== 2 || !["oom", "oom_kill"].every((key) => /^\d+$/.test(counters[depth + ":" + key] ?? "")))
      throw fail("non-root cgroup memory or OOM evidence missing");
    for (const name of ["memory.high", "memory.max"]) {
      const row = group.find((entry) => entry.name === name);
      if (!row || row.version !== 2 || !Number.isFinite(row.usedGiB) || row.usedGiB < 0 ||
          !(row.limitGiB === null || (Number.isFinite(row.limitGiB) && row.limitGiB >= 0)))
        throw fail("non-root cgroup limit value not proved");
      proof.push({ depth, name, limitGiB: row.limitGiB });
    }
  }
  if (!/^\d+$/.test(counters.host ?? "")) throw fail("host OOM counter missing");
  return { rootDepth: root, limits: proof };
}
// Reproduce the original driver's mount-selection rule, then verify that
// exact view is the full root view already audited by the outer resource guard.
// A different subtree mount cannot be normalized to a root-only exception.
function proveDriverMount(expected) {
  const read = (file) => fs.readFileSync(file, "utf8").trim();
  const own = read("/proc/self/cgroup").split("\n").find((line) => line.startsWith("0::"))?.slice(3);
  const unescape = (value) => value.replace(/\\(\d{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
  if (!own || !own.startsWith("/") || own.split("/").includes(".."))
    throw fail("original driver unified membership is unverified");
  for (const line of read("/proc/self/mountinfo").split("\n")) {
    const [info, tail] = line.split(" - ");
    if (!tail?.startsWith("cgroup2 ")) continue;
    const fields = info.split(" ");
    const root = unescape(fields[3]), mount = unescape(fields[4]);
    const relative = path.posix.relative(root, own);
    if (relative === ".." || relative.startsWith("../")) continue;
    if (root !== "/") throw fail("original driver would select a hidden subtree mount");
    const base = fs.realpathSync.native(mount);
    let current = path.join(base, relative);
    if (!read(path.join(current, "cgroup.procs")).split(/\s+/u).includes(String(process.pid)))
      throw fail("original driver view cannot prove actual process membership");
    let depth = 0;
    for (;;) {
      const row = expected.limits.filter((item) => item.depth === depth);
      if (current === base) {
        if (depth !== expected.rootDepth || row.length !== 1 || !row[0].absent)
          throw fail("original driver selected root does not match outer proof");
        for (const name of row[0].absent) {
          try {
            fs.lstatSync(path.join(current, name));
            throw fail("root memory file absence changed");
          } catch (error) {
            if (error?.code !== "ENOENT") throw error;
          }
        }
        return;
      }
      if (depth >= expected.rootDepth || !/^\d+$/.test(read(path.join(current, "memory.current"))))
        throw fail("original driver would lack a non-root current counter");
      for (const name of ["memory.high", "memory.max"]) {
        const raw = read(path.join(current, name));
        const limit = raw === "max" ? null : /^\d+$/.test(raw) ? Number(BigInt(raw)) / 1024 ** 3 : undefined;
        if (row.find((item) => item.name === name)?.limitGiB !== limit || limit === undefined)
          throw fail("original driver non-root quota differs from outer proof");
      }
      const parent = path.dirname(current);
      if (parent === current) throw fail("original driver hierarchy root unreachable");
      current = parent;
      depth++;
    }
  }
  throw fail("original driver cgroup2 mount missing");
}
function verifiedSample(preflight) {
  const sample = samplePlatformResources(preflight);
  const observed = hierarchy(sample.linuxHierarchy, sample.oomCounters);
  proveDriverMount(observed);
  if (!verifiedHierarchy) verifiedHierarchy = observed;
  if (JSON.stringify(observed) !== JSON.stringify(verifiedHierarchy))
    throw fail("outer cgroup levels or limits changed");
  if (previousOomCounters && !sameOom(previousOomCounters, sample.oomCounters))
    throw fail("native OOM counter changed across stages or tool setup");
  previousOomCounters = sample.oomCounters;
  return sample;
}
function admission(name) {
  const sample = platformResources();
  writePublic(name + "-admission.json", redactAdmission(sample));
  if (!sample.qualified) throw fail("actual initial resource floor not established");
  return sample;
}
const initialFloor = (sample) => sample.availableGiB >= 10 && sample.diskQualified &&
  sample.volumes.every((volume) => volume.freeGiB >= 40);
const sameOom = (before, after) => {
  const keys = Object.keys(before);
  return keys.length === Object.keys(after).length && keys.every((key) => before[key] === after[key]);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const safeToken = (token) => /^[A-Za-z0-9_./:,@=+-]+$/.test(token);
const linuxOutcomes = new Set([
  "child-exit", "stop-requested", "cgroup-changed", "live-descendant", "drain-unconfirmed",
  "interrupted-before-launch", "setup-failed", "supervision-error", "late-descendant",
]);
function readReceipt(file, exit) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (value.protocol !== 1 || !linuxOutcomes.has(value.outcome) || value.exitCode !== exit?.code ||
      !Number.isSafeInteger(value.reaped) || value.reaped < 0 ||
      typeof value.drained !== "boolean" ||
      (value.rootExitCode !== null && !Number.isSafeInteger(value.rootExitCode)) ||
      (value.outcome === "child-exit" &&
        (!value.drained || value.rootExitCode === null ||
          value.exitCode !== (value.rootExitCode < 0 ? 128 - value.rootExitCode : value.rootExitCode))) ||
      (value.outcome !== "child-exit" && value.exitCode !== 124 && value.exitCode !== 125))
    throw fail("owned Linux supervision and drain receipt unverified");
  return { outcome: value.outcome, rootExitCode: value.rootExitCode, exitCode: value.exitCode,
    reaped: value.reaped, drained: value.drained };
}
function stages() {
  const items = [
    { name: "create-product", before: null, after: b, args: ["git", "worktree", "add", "--detach", product, b],
      seconds: 120 },
    { name: "pnpm-version", before: b, after: b, args: ["pnpm", "--version"], seconds: 60 },
    { name: "pnpm-store", before: b, after: b, args: ["pnpm", "store", "path", "--store-dir=" + storeBase], seconds: 60 },
    { name: "frozen-install", before: b, after: b,
      args: ["pnpm", "install", "--frozen-lockfile", "--store-dir=" + storeBase], seconds: 40 * 60 },
    { name: "vitest-version", before: b, after: b, args: ["pnpm","exec","vitest","--version"], seconds: 60 },
  ];
  const move = (name, before, after) => items.push({
    name, before, after, args: ["git", "switch", "--detach", after], seconds: 120,
  });
  const measure = (side, sha, label) => items.push({
    name: label, side, label, before: sha, after: sha, seconds: 12 * 60,
    args: ["node", path.join(driver, "run.mjs"), "--root", product, "--phase", "dispatcher",
      "--label", label, "--power", "unknown", "--idle", "shared", "--timeout-sec", "600",
      "--resource-budget", "10,3,40,10"],
  });
  const tests = (label, sha, selection) => {
    for (const cohort of selection) {
      const name = label + "-" + cohort.key;
      items.push({
        name, before: sha, after: sha, cohort, seconds: cohort.key === "stage-cost" ? 17 * 60 : 5 * 60,
        args: ["pnpm", "exec", "vitest", "run", cohort.file, "--maxWorkers=1", "--minWorkers=1",
          "--reporter=default", "--reporter=json",
          "--reporter=" + path.join(qa, ".github/scripts/workbench-a12-report.mjs"),
          "--outputFile.json=" + path.join(own, name + ".json")],
        privateReport: path.join(own, name + ".json"),
        receiptFile: path.join(own, name + "-vitest-receipt.json"),
      });
    }
  };
  move("switch-a", b, a);
  measure("A", a, "a12a");
  move("switch-b", a, b);
  measure("B", b, "a12b");
  move("switch-a-tests", b, a);
  tests("a", a, cohorts.filter((c) => ["syntax-parent","policy-parity"].includes(c.key)));
  move("switch-b-tests", a, b);
  tests("b", b, cohorts.filter((c) => c.key !== "stage-cost"));
  tests("b", b, cohorts.filter((c) => c.key === "stage-cost"));
  return items;
}
function configureStore(log) {
  const actual = fs.readFileSync(log, "utf8").trim();
  const relative = path.relative(storeBase, actual);
  if (!path.isAbsolute(actual) || /[\r\n]/.test(actual) || relative === ".." || relative.startsWith("../") ||
      path.isAbsolute(relative) || fs.realpathSync.native(storeBase) !== storeBase)
    throw fail("actual pnpm store not under owned store directory");
  e.HUHU_QA_PNPM_STORE_PATH = actual;
  report.dependencyStore = { owned: true, actualPathDigest: digest(actual) };
}
const tiers = [0, 1, 10, 50, 100];
const groups = ["rare", "wide", "miss", "prefix", "multi", "boundary", "wide1", "wide200"];
const sampleNames = new Set(["dispatcher.fixture", "control.revoked", "control.http.wide",
  "control.http.rare", "control.notExposed"]);
for (const pct of tiers) {
  sampleNames.add("control.members." + pct);
  sampleNames.add("dispatch." + pct + ".firstAfterPolicy.rare");
  for (const kind of groups) {
    sampleNames.add("dispatch." + pct + ".warmup." + kind);
    sampleNames.add("dispatch." + pct + ".hot." + kind);
  }
}
const statuses = new Set(["ok", "failed", "timeout", "skipped"]);
const validNumber = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const reasonCategories = new Set(["not-reached", "deadline", "resource-floor", "operation-over-budget",
  "audit-did-not-advance", "audit-physical-did-not-advance", "score-order-or-cutoff", "revoke-leak",
  "outside-visible-corpus", "independent-score-rank-or-fields", "confirm-cleanup", "confirm-tree-exit",
  "checkout-changed", "driver-changed", "interrupted", "unexpected-error"]);
function allowedReason(reason) {
  return reasonCategories.has(reason) ? reason : reason ? "other" : null;
}
function sideReport(stage) {
  const prefix = new RegExp("^" + stage.label + "-[0-9TZ]+-[0-9a-f]{8}$");
  const names = fs.readdirSync(driver).filter((name) => prefix.test(name));
  if (names.length !== 1) throw fail("exact fresh driver report directory is not unique");
  const directory = path.join(driver, names[0]);
  const file = path.join(directory, "report.json");
  if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync.native(directory) !== directory ||
      !fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file || fs.statSync(file).size > 16 * 1024 * 1024)
    throw fail("original report path or size unverified");
  return fs.readFileSync(file, "utf8");
}
function partial(raw, stage) {
  const value = JSON.parse(raw);
  if (value.sha !== stage.before || value.id?.startsWith(stage.label + "-") !== true ||
      value.schema !== 2 || value.experiment !== "A01-E2-calibrated" ||
      JSON.stringify(value.phases) !== '["dispatcher"]' ||
      !Array.isArray(value.stages) || value.stages.length !== 1 ||
      !Array.isArray(value.stages[0].samples))
    throw fail("original side report identity unverified");
  const st = value.stages[0];
  if (st.name !== "dispatcher") throw fail("unexpected original phase");
  const rows = st.samples.map((sample) => ({
    name: sampleNames.has(sample.name) ? sample.name : "unplanned",
    status: statuses.has(sample.status) ? sample.status : "unverified",
    reason: allowedReason(sample.reason),
    ...(validNumber(sample.ms) && { ms: sample.ms }),
    ...(validNumber(sample.wallMs) && { wallMs: sample.wallMs }),
    ...(validNumber(sample.verifyMs) && { verifyMs: sample.verifyMs }),
    ...(Number.isInteger(sample.meta?.n) && sample.meta.n >= 0 && sample.meta.n <= 5 && { ordinal: sample.meta.n }),
  }));
  const counts = Object.fromEntries([...statuses, "unverified"].map((status) =>
    [status, rows.filter((row) => row.status === status).length]));
  const hotByTier = tiers.map((pct) => {
    const hot = rows.filter((row) => row.name.startsWith("dispatch." + pct + ".hot."));
    const values = hot.filter((row) => row.status === "ok" && validNumber(row.ms)).map((row) => row.ms).sort((x,y) => x-y);
    return { pct, attempts: hot.length, valid: values.length, p95Ms: values[Math.ceil(values.length * 0.95) - 1] ?? null };
  });
  return { value, sanitized: { side: stage.side, product: stage.before, planned: 255,
    rawReportSha256: digest(raw), status: ["complete", "partial", "failed", "running"].includes(value.state) ? value.state : "unverified",
    reason: allowedReason(value.stopped), cases: rows, counts, hotByTier } };
}
function qualifyDriver(value) {
  const st = value.stages[0];
  if (value.checkoutHash !== digest(product) || value.lockfile !== report.lockfile ||
      digest(JSON.stringify(value.driver)) !== driverSha256 ||
      JSON.stringify(value.resourceBudget) !== JSON.stringify(driverBudget) || value.timeoutSecondsPerWorker !== 600 ||
      value.host?.platform !== "linux" || value.host.arch !== "x64" || value.host.release !== os.release() ||
      value.host.node !== process.version || value.host.sqlite !== process.versions.sqlite ||
      value.host.cpu !== os.cpus()[0]?.model || value.host.threads !== os.cpus().length ||
      value.host.total !== os.totalmem() || value.host.powerReported !== "unknown" || value.host.idleReported !== "shared")
    throw fail("inner original driver environment, source or budget differs");
  const finite = verifiedHierarchy.limits.filter((row) => typeof row.name === "string" && row.limitGiB !== null)
    .map(({ depth, name }) => depth + ":" + name).sort();
  const inner = [value.host.start, st.start, st.end, value.end];
  for (const [index, row] of inner.entries()) {
    const limits = row?.limitSamples;
    if (!row || row.memorySource !== "MemAvailable" || row.cgroupStatus !== "partially-visible" ||
        !Array.isArray(limits) || JSON.stringify(limits.map(({ depth, name }) => depth + ":" + name).sort()) !== JSON.stringify(finite) ||
        limits.some((lim) => !validNumber(lim.remaining)) ||
        !validNumber(row.available) || row.available < (index < 2 ? 10 : 3) * 1024 ** 3 ||
        !Array.isArray(row.volumes) || row.volumes.length === 0 ||
        row.volumes.some((v) => !validNumber(v.free) || v.free < (index < 2 ? 40 : 10) * 1024 ** 3 ||
          !validNumber(v.usedRatio) || v.usedRatio > 0.85 || !validNumber(v.inodeRatio) || v.inodeRatio > 0.9))
      throw fail("inner resource/finite hierarchy evidence is not covered by the verified root-only exception");
  }
  if (!validNumber(st.minAvailable) || st.minAvailable < 3 * 1024 ** 3 ||
      !validNumber(st.minVolumeFree) || st.minVolumeFree < 10 * 1024 ** 3)
    throw fail("inner retained resource minimum crossed the floor");
  return { innerCgroupStatus: "partially-visible", qualification: "full outer same-cgroup memory and OOM proof; only actual root has absent limit files",
    hierarchy: verifiedHierarchy, minAvailableBytes: st.minAvailable, minVolumeFreeBytes: st.minVolumeFree };
}
function observeSide(stage, record, qualify) {
  const raw = sideReport(stage);
  const { value, sanitized } = partial(raw, stage);
  const summaryName = stage.name + "-observations.json";
  writePublic(summaryName, sanitized);
  record.results = { observations: summaryName, counts: sanitized.counts, hotByTier: sanitized.hotByTier,
    rawReportSha256: sanitized.rawReportSha256 };
  if (!qualify) return false;
  const resourceProof = qualifyDriver(value);
  let summary;
  try {
    summary = summarize(raw, stage.side);
  } catch {
    // Invalid substantive result cannot qualify the pair, but a fully
    // resource-qualified, drained, clean A may be followed by an independent B.
    record.reason = "original side did not establish all strict 255-case invariants";
    return false;
  }
  writePublic(stage.name + "-qualified.json", { ...summary, resourceProof });
  record.result = { ...summary, resourceProof };
  return true;
}

// Numeric private stage data is a separate, instrumented workload. Never mix it into the original 255 timings.
const diagnosticBase = () => path.join(product, "temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search");
function diagnosticDirectories() {
  const folder = diagnosticBase();
  if (!fs.existsSync(folder)) return [];
  if (!fs.lstatSync(folder).isDirectory() || fs.realpathSync.native(folder) !== folder) throw fail("diagnostic root is not canonical");
  return fs.readdirSync(folder).sort();
}
function loadStageTimings(previous, exact) {
  const base = diagnosticBase(), entries = diagnosticDirectories();
  const added = entries.filter((name) => !previous.includes(name));
  if (added.length !== 1 || previous.some((name) => !entries.includes(name)) ||
      !/^stages-[a-zA-Z0-9]{6}$/.test(added[0])) throw fail("unambiguous fresh stage dataset missing");
  const dir = path.join(base, added[0]);
  if (fs.realpathSync.native(dir) !== dir || !fs.lstatSync(dir).isDirectory()) throw fail("diagnostic directory is not canonical");
  const input = (name, max) => {
    const file = path.join(dir, name), info = fs.lstatSync(file);
    if (!info.isFile() || info.nlink !== 1 || info.size > max || info.size < 1 || fs.realpathSync.native(file) !== file)
      throw fail("diagnostic file type or size unverified");
    return fs.readFileSync(file, "utf8");
  };
  const manifest = JSON.parse(input("manifest.json", 65536));
  const raw = input("samples.ndjson", 16 * 1024 * 1024), rows = raw.trimEnd().split("\n").map((line) => JSON.parse(line));
  const table = JSON.parse(input("scenarios.json", 65536));
  const labels = ["audit-boundary", "closed", "no-gate", "no-bulk-denial", ...[0,1,10,50,100].map((n) => "visible-" + n),
    "more-rules", "current-bytes", "mcp-principal", "desktop-owner", "aliases"];
  const same = (x,y) => JSON.stringify(x) === JSON.stringify(y);
  const finite = (n) => Number.isFinite(n) && n >= 0;
  if (manifest.commit !== exact || manifest.mode !== "stages" || manifest.root !== product ||
      manifest.node !== process.version || manifest.sqlite !== process.versions.sqlite ||
      manifest.plan?.size !== 10000 || manifest.plan?.samples !== 5 || manifest.plan?.warmups !== 1 ||
      manifest.plan?.limit !== 5 || manifest.plan?.seedRecords !== 498 ||
      !Array.isArray(table) || !same(table.map((row) => row.label), labels) ||
      rows[0]?.count !== 10000 || !/^[a-f0-9]{64}$/.test(rows[0]?.seedHash ?? "") ||
      rows.at(-1)?.completed !== true || rows.filter((row) => Object.hasOwn(row, "completed")).length !== 1)
    throw fail("instrumented dataset source, plan or completion unverified");
  const archive = input("corpus.json", 4 * 1024 * 1024), seedHash = digest(archive);
  const uninstrumented = report.stages.find((s) => s.side === "B")?.result;
  if (rows[0].seedHash !== seedHash || uninstrumented?.corpusSha256 !== seedHash)
    throw fail("instrumented ten-thousand document seed differs from the qualified original B corpus");
  const sourceFiles = ["pnpm-lock.yaml", "packages/vault/src/index/search.ts", "packages/vault/src/index/vault-index.ts",
    "packages/kernel/src/dispatcher.ts", "packages/kernel/src/gateway-audit.ts", "packages/kernel/src/knowledge-access.ts",
    "packages/kernel/src/capabilities/vault.ts", "packages/kernel/test/search-restricted-fixture.ts",
    "packages/kernel/test/search-restricted-stages.ts", "packages/kernel/test/search-restricted-perf.test.ts"];
  if (!same(Object.keys(manifest.hashes).sort(), [...sourceFiles].sort()) ||
      sourceFiles.some((name) => digest(fs.readFileSync(path.join(product,name))) !== manifest.hashes[name]))
    throw fail("instrumented product or probe source mismatch");
  const samples = rows.filter((row) => Object.hasOwn(row,"id")), byId = new Map(samples.map((row) => [row.id,row]));
  const words = ["benchfixture00000000", "common", "absent"];
  if (samples.length !== labels.length * words.length * 6 || samples.length !== byId.size ||
      samples.some((row) => row.verified !== true || !finite(row.ms)) ||
      labels.some((l) => words.some((q) => [0,1,2,3,4,5].some((n) => !byId.has(l + "-" + q + "-" + n)))))
    throw fail("missing duplicate or failed stage cases");
  const counters = ["guards", "index", "project", "same", "different", "early", "realpath", "lstat",
    "projectionPaths", "current", "rank", "copyRead", "create", "insert", "audit", "append", "rewrite"];
  const result = [];
  for (const pct of [0,1,10,50,100]) {
    for (const [j,q] of words.entries()) {
      for (let n=0; n<6; n++) {
        const datum = byId.get("visible-" + pct + "-" + q + "-" + n), stats = datum.stats;
        if (datum.query !== q || datum.warmup !== (n === 0) || datum.entry !== "cli" ||
            !stats || stats.allowed !== 3*pct*100 || stats.denied !== 3*(10000-pct*100) ||
            stats.realpath.calls < 2 * stats.allowed || stats.lstat.calls < stats.allowed ||
            !stats.allowed && stats.realpath.calls !== 0 ||
            counters.some((k) => !Number.isSafeInteger(stats[k]?.calls) || stats[k].calls < 0 || !finite(stats[k].ms)))
          throw fail("stage membership, counters or times do not match the full live request");
        result.push({pct, kind:["rare","wide","miss"][j],n,warmup:datum.warmup,elapsedMs:datum.ms,
          allowed:stats.allowed,denied:stats.denied,
          measurements:Object.fromEntries(counters.map((k)=>[k,{calls:stats[k].calls,inclusiveMs:stats[k].ms}]))});
      }
    }
  }
  return {source:exact, seedHash, matchesOriginalBSideCorpus:true, privateDatasetSha256:digest(raw),
    sourceSha256:{...manifest.hashes,"packages/kernel/src/search-path-syntax.ts":digest(fs.readFileSync(path.join(product,"packages/kernel/src/search-path-syntax.ts")))},
    verifiedAllCases:samples.length, publishedCases:result.length, result,
    scope:"Real 10k on-disk Dispatcher, separate from A/B. All timing probes are inclusive; do not add timers. Realpath file and root are combined. Diagnostic timing is not end-to-end qualification."};
}

async function runStage(stage) {
  let diagnosticBefore;
  const record = {
    name: stage.name, before: stage.before, expectedAfter: stage.after,
    side: stage.side ?? null, selection: stage.side ? "original dispatcher (255)" : stage.cohort?.file ?? null,
    status: "not run", at: new Date().toISOString(),
  };
  report.stages.push(record);
  persist();
  if (hardStopped || interrupted) {
    record.reason = "hard stop or interruption";
    persist();
    return;
  }
  const log = path.join(own, stage.name + ".log");
  const stopFile = path.join(own, stage.name + ".stop");
  const supervisorFile = path.join(own, stage.name + "-supervisor.json");
  const samples = path.join(publicDir, stage.name + "-resources.jsonl");
  const sampleRecord = (value, kind) => fs.appendFileSync(samples, JSON.stringify({ kind, at: new Date().toISOString(), ...value }) + "\n");
  let child, timer, killTimer, previous, preflight, exit, childError;
  let exited = false, reason, low = 0;
  const kill = (why) => {
    if (reason) return;
    reason = why;
    hardStopped = true;
    if (child?.pid && !exited) {
      try {
        fs.writeFileSync(stopFile, why, { flag: "wx" });
      } catch {
        // Parent death is covered by the existing Linux subreaper protocol.
        process.exit(1);
      }
      killTimer = setTimeout(() => {
        if (exited) return;
        record.status = "failed";
        record.reason = why;
        record.cleanup = "owned drain unconfirmed; hosted job teardown required";
        report.status = "incomplete";
        try { persist(); } finally { process.exit(1); }
      }, 7000);
    }
    sampleRecord({ reason: why }, "hard-stop");
  };
  try {
    checkProduct(stage.before);
    if (stage.before && report.lockfile &&
        digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml"))) !== report.lockfile)
      throw fail("frozen product lockfile changed between revisions");
    if (stage.side) {
      checkDriver();
      if (fs.readdirSync(driver).some((name) => name.startsWith(stage.label + "-")))
        throw fail("unexpected prior side report");
    }
    if (stage.cohort) {
      if (report.vitest !== "3.2.7" ||
          JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
        throw fail("actual pinned Vitest version unverified before test");
      if (fs.existsSync(stage.privateReport) || fs.existsSync(stage.receiptFile))
        throw fail("unexpected previous private test report or receipt");
      record.testSourceSha256 = digest(fs.readFileSync(path.join(product, stage.cohort.file)));
    }
    if (stage.cohort?.key === "stage-cost") diagnosticBefore = diagnosticDirectories();
    if (!stage.args.every(safeToken)) throw fail("unexpected owned command token");
    preflight = admission(stage.name);
    previous = verifiedSample(preflight);
    sampleRecord(previous, "before");
    if (!initialFloor(previous)) throw fail("immediate resource floor not established");
    const fd = fs.openSync(log, "wx");
    try {
      child = spawn("python3", [path.join(qa, ".github/scripts/workbench-owned-command.py"), ...stage.args], {
        cwd: stage.before ? product : qa,
        env: { ...e, HUHU_QA_STOP_FILE: stopFile, HUHU_QA_SUPERVISOR_FILE: supervisorFile,
          HUHU_QA_SUPERVISOR_PARENT_PID: String(process.pid),
          HUHU_RESTRICTED_PERF: stage.cohort?.key === "stage-cost" ? "stages" : "",
          ...(stage.cohort && {
            HUHU_QA_CASE_FILE: stage.cohort.file, HUHU_QA_CASE_STAGE: stage.name, HUHU_QA_CASE_SHA: stage.before,
            HUHU_QA_VITEST_RECEIPT: stage.receiptFile,
          }),
        },
        detached: true,
        stdio: ["ignore", fd, fd],
      });
    } finally { fs.closeSync(fd); }
    const done = new Promise((resolve) => {
      child.once("error", (error) => { childError = error; exited = true; resolve(); });
      child.once("close", (code, signal) => { exit = { code, signal }; exited = true; resolve(); });
    });
    stopCurrent = kill;
    const started = performance.now();
    let lastSample = started;
    record.status = "running";
    persist();
    const tick = () => {
      if (exited || reason) return;
      const now = performance.now();
      try {
        if (now - started >= stage.seconds * 1000) return kill("owned stage deadline");
        if (now - lastSample > 5000) return kill("resource sample scheduling gap exceeded 5 s");
        lastSample = now;
        const current = verifiedSample(preflight);
        sampleRecord(current, "running");
        if (performance.now() - now > 5000) return kill("resource sample missed hard-stop interval");
        if (!current.diskQualified) return kill("relevant volume crossed hard limit");
        if (!sameOom(previous.oomCounters, current.oomCounters)) return kill("native OOM counter changed");
        previous = current;
        low = current.availableGiB < 3 ? low + 1 : 0;
        if (low >= 2) return kill("two consecutive effective memory samples below 3 GiB");
        timer = setTimeout(tick, Math.max(0, 4000 - (performance.now() - now)));
      } catch { kill("runtime resource observation unverified"); }
    };
    timer = setTimeout(tick, 4000);
    await done;
    record.wallMs = performance.now() - started;
    clearTimeout(timer);
    clearTimeout(killTimer);
    record.exit = exit ?? null;
    if (!childError && !exit?.signal && Number.isInteger(exit?.code))
      record.supervisor = readReceipt(supervisorFile, exit);
    const final = verifiedSample(preflight);
    sampleRecord(final, "after");
    if (reason || !final.diskQualified || !sameOom(previous.oomCounters, final.oomCounters) ||
        (low >= 1 && final.availableGiB < 3))
      throw fail(reason ?? "final resource/OOM hard stop");
    if (childError || exit?.signal || !Number.isInteger(exit?.code) || exit.code >= 124 ||
        record.supervisor?.outcome !== "child-exit")
      throw fail("owned stage abnormal exit or supervision loss");
    // Even a true assertion failure requires the exact complete product
    // checkout and a normal owned child exit. No stale reports can qualify.
    checkProduct(stage.after);
    record.observedAfter = stage.after;
    if (stage.side) {
      checkDriver();
      try {
        const qualified = observeSide(stage, record, exit.code === 0);
        record.status = qualified ? "passed" : "incomplete";
        if (exit.code !== 0) {
          record.reason = "original side returned nonzero";
          const value = JSON.parse(sideReport(stage));
          if (value.stopped || value.retainedScratch || value.supervisorError)
            throw fail("original side resource, cleanup or supervision stop");
        }
      } catch (error) {
        record.status = "incomplete";
        record.reason = resourceReason(error);
        hardStopped = true;
      }
    } else if (stage.cohort) {
      // Missing/malformed JSON or any red cannot establish an equivalence pass.
      // Continue independent cohorts only because the owned child drained,
      // resource observations passed, and the precise product remains clean.
      try {
        record.tests = summarizeA12(
          stage.privateReport, log, stage.receiptFile, product, stage.name, stage.before,
          stage.cohort, false, exit.code,
        );
      } catch {
        record.tests = unavailableA12(log, stage.cohort);
      }
      record.status = record.tests.verdict;
      record.reason = record.tests.reason;
      writePublic(stage.name + "-cases.json", record.tests);
      if (stage.cohort.key === "stage-cost" && record.status === "passed") {
        const details = loadStageTimings(diagnosticBefore, stage.before);
        writePublic("b-stage-timings.json", details);
        record.cost = { artifact: "b-stage-timings.json", fullCount: details.verifiedAllCases, visibleCount: details.publishedCases };
      }
    } else {
      if (exit.code !== 0) throw fail("owned setup or git command failed");
      if (stage.name === "pnpm-version") {
        if (fs.readFileSync(log, "utf8").trim() !== "12.10.1") throw fail("pinned pnpm version unverified");
        report.pnpm = "12.10.1";
      }
      if (stage.name === "pnpm-store") configureStore(log);
      if (stage.name === "vitest-version") {
        const actual = fs.readFileSync(log, "utf8").trim();
        if (!/^vitest\/3\.2\.7(?: +[^\r\n]+)?$/.test(actual) ||
            JSON.parse(fs.readFileSync(path.join(product, "node_modules/vitest/package.json"), "utf8")).version !== "3.2.7")
          throw fail("executed and installed Vitest versions differ from 3.2.7");
        report.vitest = "3.2.7";
      }
      if (stage.name === "frozen-install") {
        if (!e.HUHU_QA_PNPM_STORE_PATH || !fs.existsSync(path.join(product, "node_modules/.modules.yaml")) ||
            !fs.existsSync(path.join(product, "packages/vault/node_modules/tsx/dist/loader.mjs")))
          throw fail("actual frozen dependency installation unverified");
        report.lockfile = digest(fs.readFileSync(path.join(product, "pnpm-lock.yaml")));
      }
      record.status = "passed";
    }
  } catch (error) {
    record.status = child ? "failed" : "blocked";
    record.reason = resourceReason(error);
    hardStopped = true;
    if (child && !exited) {
      kill(record.reason);
      const limit = Date.now() + 9000;
      while (!exited && Date.now() < limit) await sleep(100);
      if (!exited) {
        record.cleanup = "owned subreaper did not confirm exit";
        try { persist(); } finally { process.exit(1); }
      }
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(killTimer);
    stopCurrent = undefined;
    if (stage.side && exited && !record.results) {
      try { observeSide(stage, record, false); } catch { /* No trusted side report is visible. */ }
    }
    persist();
    console.log(stage.name, record.status, record.reason ?? "");
  }
}
try {
  validate();
  const mode = process.argv[2];
  if (mode !== "--preflight" && mode !== "--run") throw fail("unexpected QA entry");
  initDirectory(mode);
  if (mode === "--preflight") {
    const initial = admission("runner");
    const at = performance.now();
    const sample = verifiedSample(initial);
    writePublic("runner-periodic-probe.json", sample);
    if (performance.now() - at > 5000 || !initialFloor(sample)) throw fail("periodic initial resource floor unverified");
    report.status = "initial admission passed; not verification";
  } else {
    if (process.versions.node.split(".")[0] !== "24") throw fail("pinned Node major unverified");
    copyDriver();
    for (const stage of stages()) await runStage(stage);
    if (!hardStopped && !interrupted) checkProduct(b);
    const complete = !hardStopped && !interrupted && report.stages.length === stages().length &&
      report.stages.every((stage) => stage.status === "passed");
    const left = report.stages.find((stage) => stage.side === "A")?.result;
    const right = report.stages.find((stage) => stage.side === "B")?.result;
    const equal = (x,y) => JSON.stringify(x) === JSON.stringify(y);
    const pairDrained = ["A","B"].every((side) => { const item = report.stages.find((stage) => stage.side === side); return item?.status === "passed" && item.supervisor?.drained === true; });
    const comparable = !!(pairDrained && left && right && left.product === a && right.product === b &&
      left.inputDigest === right.inputDigest && left.driverSha256 === right.driverSha256 &&
      left.corpusSha256 === right.corpusSha256 && left.diskCorpusSha256 === right.diskCorpusSha256 &&
      left.checkoutHash === right.checkoutHash && left.lockfile === right.lockfile &&
      equal(left.versions, right.versions) && equal(left.sourceBudget, right.sourceBudget) &&
      equal(left.resourceProof.hierarchy, right.resourceProof.hierarchy));
    report.pair = { comparable, pairedRuns: comparable ? 1 : 0, evidenceType: "single AB diagnostic; no long-term gain or acceptance",
      targetP95Ms: 25, BWithinTarget: comparable ? right.ratioP95WithinTarget && right.allKindsWithinTarget : null,
      ...(comparable && { inputDigest: left.inputDigest, hot: left.reports.map((row, i) => ({
        pct: row.pct, A: row.hot.p95, B: right.reports[i].hot.p95,
        perKind: row.perKind.map((kind, k) => ({ kind: kind.kind, A: kind.p95, B: right.reports[i].perKind[k].p95 })),
      })) }) };
    report.fullQualificationStagesComplete = complete;
    report.status = !complete ? "incomplete qualification; use individual recorded side and cohort status" : !comparable ? "incomplete or non-comparable pair" :
      report.pair.BWithinTarget ? "qualified single pair; B hot target met in this pair only" :
        "qualified single pair; performance target unmet";
    report.ownedWorktreeDisposition = "ephemeral hosted runner teardown, no other worktree touched";
    if (!complete || !comparable || !report.pair.BWithinTarget) process.exitCode = 1;
  }
} catch (error) {
  report.status = "blocked";
  report.reason = resourceReason(error);
  console.error(report.reason);
  process.exitCode = 1;
} finally {
  if (publicDir) {
    try { persist(); } catch { process.exitCode = 1; }
  }
}
