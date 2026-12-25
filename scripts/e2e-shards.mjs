import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const testDir = "tests/e2e";
const shardCount = 4;
const platforms = ["windows-2022", "macos-26", "ubuntu-22.04"];
const currentPlaywright = "1.65.0";
const matchPattern = "**/*.@(spec|test).?(c|m)[jt]s?(x)";
const extensions = new Set([".js", ".ts", ".mjs", ".mts", ".cjs", ".cts", ".jsx", ".tsx", ".mjsx", ".mtsx", ".cjsx", ".ctsx"]);
const sha = (value) => createHash("sha256").update(value).digest("hex");
const stableSort = (values) => [...values].sort();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = (message) => {
  throw new Error(message);
};

export function isOrdinaryE2ESpec(file) {
  const parts = file.split("/");
  return (
    !parts.slice(0, -1).some((part) => part.toLowerCase() === "packaged" || part === "node_modules") &&
    extensions.has(path.posix.extname(file)) &&
    /\.(?:spec|test)\.[cm]?[jt]sx?$/i.test(file)
  );
}

function canonicalSpecs(files) {
  if (!Array.isArray(files)) fail("E2E inventory must be an array");
  const seen = new Set(), insensitive = new Set();
  for (const file of files) {
    if (
      typeof file !== "string" ||
      !/^[A-Za-z0-9_.\/-]+$/.test(file) ||
      file.split("/").some((part) => !part || part === "." || part === "..") ||
      !isOrdinaryE2ESpec(file)
    ) fail("Unsupported or non-ordinary E2E spec: " + file);
    if (seen.has(file) || insensitive.has(file.toLowerCase())) fail("Duplicate or case-colliding E2E spec: " + file);
    seen.add(file);
    insensitive.add(file.toLowerCase());
  }
  return stableSort(seen);
}

function serverSpec(file) {
  return /^workflows\/linux-server-/i.test(file);
}

function domain(file) {
  const parts = file.split("/");
  if (serverSpec(file)) return "linux-server";
  if (parts.length === 1) return "root";
  if (parts[0] === "workflows") return "workflows/" + parts.at(-1).split("-")[0].split(".")[0];
  return parts[0];
}

export function validateShardPlan(specs, plan) {
  const expected = canonicalSpecs(specs);
  if (
    plan?.schema !== 1 ||
    plan.algorithm !== "whole-file-domain-stratified-v1" ||
    plan.workers !== 1 ||
    !equal(plan.specs, expected) ||
    plan.shards?.length !== shardCount
  ) fail("Unexpected E2E partition envelope");
  const assigned = [];
  for (const [i, shard] of plan.shards.entries()) {
    if (shard.number !== i + 1 || shard.workers !== 1 || !shard.specs?.length) fail("Missing, empty or parallel shard");
    const paths = canonicalSpecs(shard.specs);
    if (!equal(paths, shard.specs)) fail("Shard file order differs");
    if (shard.requiresServerArchive !== paths.some(serverSpec)) fail("Linux server archive obligation differs");
    if (i !== shardCount - 1 && paths.some(serverSpec)) fail("Linux server archive specs escaped their dedicated shard");
    assigned.push(...paths);
  }
  // Reject both repeated and missing specs, including duplicated paths inside a single shard.
  if (!equal(canonicalSpecs(assigned), expected)) fail("Shard union differs from the complete ordinary inventory");
}

export function planShards(files) {
  const specs = canonicalSpecs(files);
  const groups = new Map();
  const buckets = Array.from({ length: shardCount }, () => []);
  for (const file of specs) {
    if (serverSpec(file)) {
      buckets[shardCount - 1].push(file);
      continue;
    }
    const key = domain(file);
    const members = groups.get(key) || [];
    members.push(file);
    groups.set(key, members);
  }
  // Stable across machines: whole files, byte-order domain names, deterministic
  // smallest bucket, rotating tie-break. Counts are a balancing heuristic,
  // never an assumed execution-time estimate. All archive-consuming tests
  // remain together on the fourth runner.
  let cursor = 0;
  for (const key of stableSort(groups.keys())) {
    for (const file of groups.get(key)) {
      const least = Math.min(...buckets.map((value) => value.length));
      for (let offset = 0; offset < shardCount; offset++) {
        const index = (cursor + offset) % shardCount;
        if (buckets[index].length !== least) continue;
        buckets[index].push(file);
        cursor = (index + 1) % shardCount;
        break;
      }
    }
  }
  const plan = {
    schema: 1,
    algorithm: "whole-file-domain-stratified-v1",
    workers: 1,
    specs,
    shards: buckets.map((files, i) => ({
      number: i + 1,
      workers: 1,
      requiresServerArchive: files.some(serverSpec),
      specs: stableSort(files),
    })),
  };
  validateShardPlan(specs, plan);
  return plan;
}

function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function discoverSpecs(root) {
  const prefix = testDir + "/";
  const tracked = canonicalSpecs(
    git(root, "ls-files", "-z", "--", testDir)
      .split("\0")
      .filter((file) => file.startsWith(prefix) && isOrdinaryE2ESpec(file.slice(prefix.length)))
      .map((file) => file.slice(prefix.length)),
  );
  const disk = [];
  function walk(relative) {
    const absolute = path.join(root, testDir, relative);
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      if (entry.name.toLowerCase() === "packaged" || entry.name === "node_modules") continue;
      const file = relative ? relative + "/" + entry.name : entry.name;
      if (entry.isSymbolicLink()) fail("Unexpected symlink in ordinary E2E inventory: " + file);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile() && isOrdinaryE2ESpec(file)) disk.push(file);
    }
  }
  walk("");
  const actual = canonicalSpecs(disk);
  if (!equal(actual, tracked)) fail("Git-tracked and actual ordinary E2E inventory differ");
  return actual;
}

function sourceSha(root) {
  const value = git(root, "rev-parse", "HEAD").trim();
  if (!/^[a-f0-9]{40}$/.test(value)) fail("Unable to identify E2E source commit");
  return value;
}

function bindPlan(root) {
  const content = { source: sourceSha(root), ...planShards(discoverSpecs(root)) };
  return { ...content, planSha256: sha(JSON.stringify(content)) };
}
function verifyBoundPlan(root, plan) {
  if (!equal(plan, bindPlan(root))) fail("E2E plan no longer matches the actual checkout");
}
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
}
function pathsFor(plan, shard) {
  if (!Number.isInteger(shard) || shard < 1 || shard > shardCount) fail("Invalid E2E shard number");
  return plan.shards[shard - 1];
}
function compareCases(expected, actual) {
  if (!equal(expected, actual)) fail("Playwright test identity inventory differs");
}
const statuses = new Set(["expected", "unexpected", "flaky", "skipped"]);

export function collectReceipt(report, root, expectedFiles, kind) {
  const config = report?.config;
  const normalized = (file) => path.resolve(file).replaceAll("\\", "/");
  if (
    config?.version !== currentPlaywright || config.workers !== 1 || config.fullyParallel !== false ||
    config.forbidOnly !== true || config.shard !== null || config.projects?.length !== 1 ||
    typeof config.rootDir !== "string" || normalized(config.rootDir) !== normalized(path.resolve(root, testDir))
  ) fail("Unexpected actual Playwright config");
  const project = config.projects[0];
  if (
    typeof project.testDir !== "string" ||
    normalized(project.testDir) !== normalized(path.resolve(root, testDir)) ||
    project.repeatEach !== 1 || project.retries !== 0 ||
    !equal(project.testIgnore, ["packaged/**"]) || !equal(project.testMatch, [matchPattern])
  ) fail("Unexpected actual ordinary Playwright test discovery settings");
  if (!Array.isArray(report.errors) || report.errors.length) fail("Playwright reported global or discovery errors");
  if (!Array.isArray(report.suites)) fail("Absent Playwright source suites");
  const expected = canonicalSpecs(expectedFiles), files = [], cases = [];
  const ids = new Set();
  const counts = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
  let attempted = 0, declaredSkipped = 0;
  function walk(suite, file) {
    const specs = suite.specs ?? [];
    if (!Array.isArray(specs) || (suite.suites && !Array.isArray(suite.suites))) fail("Invalid actual Playwright suite");
    for (const spec of specs) {
      if (!/^[a-f0-9]{20}-[a-f0-9]{20}$/.test(spec.id ?? "") || ids.has(spec.id) || spec.tests?.length !== 1)
        fail("Missing or repeated actual Playwright test identity: " + file);
      const entry = spec.tests[0];
      if (entry.projectId !== project.id || !statuses.has(entry.status)) fail("Unrecognized actual Playwright test");
      ids.add(spec.id);
      cases.push({ file, id: spec.id });
      if (kind === "execution") {
        if (!Array.isArray(entry.results)) fail("Absent actual test execution results");
        if (entry.results.length) {
          if (entry.results.some((result) => !["passed", "failed", "timedOut", "skipped"].includes(result.status)))
            fail("Interrupted or unverified actual test result: " + file);
          if (entry.status === "skipped" && entry.expectedStatus !== "skipped" &&
            entry.results.every((result) => result.status === "skipped"))
            fail("Planned test was not actually executed: " + file);
          attempted++;
        } else if (entry.status === "skipped" && entry.expectedStatus === "skipped") declaredSkipped++;
        else fail("Planned test has no actual result: " + file);
        counts[entry.status]++;
      }
    }
    for (const child of suite.suites ?? []) walk(child, file);
  }
  for (const suite of report.suites) {
    const file = suite.file;
    const before = cases.length;
    if (!expected.includes(file) || files.includes(file)) fail("Unexpected or repeated actual Playwright source: " + file);
    files.push(file);
    walk(suite, file);
    if (cases.length === before) fail("Actual source contains no collected test: " + file);
  }
  if (!equal(stableSort(files), expected) || !cases.length) fail("Actual Playwright file discovery differs from its complete shard");
  cases.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (kind === "execution") {
    if (!report.stats || Object.keys(counts).some((key) => report.stats[key] !== counts[key]))
      fail("Actual Playwright result totals differ");
    if (attempted + declaredSkipped !== cases.length) fail("Incomplete actual Playwright executions");
    return { files: expected, cases, counts, attempted, declaredSkipped, passed: counts.unexpected === 0 && counts.flaky === 0 };
  }
  if (kind !== "discovery" && kind !== "full") fail("Unknown E2E receipt type");
  return { files: expected, cases };
}

function readPlanDirectory(root, dir) {
  const plan = readJson(path.join(dir, "plan.json"));
  verifyBoundPlan(root, plan);
  const assignment = readJson(path.join(dir, "assignment.json"));
  const shard = pathsFor(plan, assignment.shard);
  const list = fs.readFileSync(path.join(dir, "files.txt"), "utf8");
  if (list !== shard.specs.join("\n") + "\n" || assignment.planSha256 !== plan.planSha256)
    fail("E2E shard's file-only Playwright list changed");
  return { plan, shard };
}

function checkReceipt(plan, receipt, kind, number) {
  if (
    receipt?.schema !== 1 || receipt.kind !== kind || receipt.source !== plan.source ||
    receipt.planSha256 !== plan.planSha256 || receipt.shard !== number || receipt.workers !== 1
  ) fail("Cross-source or mislabelled E2E receipt");
  const expected = number === 0 ? plan.specs : pathsFor(plan, number).specs;
  if (!equal(receipt.files, expected) || !Array.isArray(receipt.cases) || !receipt.cases.length) fail("E2E receipt file set incomplete");
  const seen = new Set(), files = new Set();
  for (const row of receipt.cases) {
    if (!expected.includes(row.file) || !/^[a-f0-9]{20}-[a-f0-9]{20}$/.test(row.id ?? "") || seen.has(row.id))
      fail("Repeated, foreign or unrecognized E2E test identity");
    seen.add(row.id);
    files.add(row.file);
  }
  if (!equal(stableSort(files), expected)) fail("E2E receipt missing an actual specimen test");
  if (kind === "execution") {
    const { counts, attempted, declaredSkipped, passed } = receipt;
    if (
      !counts || Object.keys(counts).sort().join(",") !== [...statuses].sort().join(",") ||
      Object.values(counts).some((n) => !Number.isSafeInteger(n) || n < 0) ||
      Object.values(counts).reduce((n, count) => n + count, 0) !== receipt.cases.length ||
      !Number.isSafeInteger(attempted) || !Number.isSafeInteger(declaredSkipped) || attempted < 0 || declaredSkipped < 0 ||
      attempted + declaredSkipped !== receipt.cases.length || declaredSkipped > counts.skipped ||
      passed !== (counts.unexpected === 0 && counts.flaky === 0)
    ) fail("Unverified actual execution totals");
  }
}

const canonicalCases = (rows) => [...rows].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

export function aggregatePlatform(plan, proof) {
  if (!Array.isArray(proof.shards) || proof.shards.length !== shardCount) fail("Incomplete platform shard receipts");
  checkReceipt(plan, proof.full, "full", 0);
  const all = [];
  let passed = true;
  const counts = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
  for (const [index, { discovery, execution }] of proof.shards.entries()) {
    const number = index + 1;
    checkReceipt(plan, discovery, "discovery", number);
    checkReceipt(plan, execution, "execution", number);
    compareCases(canonicalCases(discovery.cases), canonicalCases(execution.cases));
    all.push(...discovery.cases);
    for (const key of statuses) counts[key] += execution.counts[key];
    passed &&= execution.passed;
  }
  if (new Set(all.map((row) => row.id)).size !== all.length) fail("A Playwright test entered multiple shards");
  compareCases(canonicalCases(proof.full.cases), canonicalCases(all));
  return { files: plan.specs.length, cases: all.length, counts, passed };
}

function prepare(root, shard, output) {
  const plan = bindPlan(root);
  const part = pathsFor(plan, shard);
  fs.mkdirSync(output);
  writeJson(path.join(output, "plan.json"), plan);
  writeJson(path.join(output, "assignment.json"), { shard, planSha256: plan.planSha256 });
  fs.writeFileSync(path.join(output, "files.txt"), part.specs.join("\n") + "\n", { flag: "wx" });
  if (process.env.GITHUB_OUTPUT)
    fs.appendFileSync(process.env.GITHUB_OUTPUT, "server_archive=" + part.requiresServerArchive + "\n");
  console.log(JSON.stringify({ source: plan.source, planSha256: plan.planSha256, files: part.specs.length, shard, workers: 1 }));
}

function observe(root, dir, mode, file) {
  if (!["full", "discovery", "execution"].includes(mode)) fail("Unknown E2E observation");
  const { plan, shard } = readPlanDirectory(root, dir);
  if (mode === "full" && shard.number !== 1) fail("Only shard one records original unsharded discovery");
  const result = collectReceipt(readJson(file), root, mode === "full" ? plan.specs : shard.specs, mode);
  const receipt = { schema: 1, kind: mode, source: plan.source, planSha256: plan.planSha256, shard: mode === "full" ? 0 : shard.number, workers: 1, ...result };
  checkReceipt(plan, receipt, mode, receipt.shard);
  if (mode === "execution") {
    const discovery = readJson(path.join(dir, "discovery.json"));
    checkReceipt(plan, discovery, "discovery", shard.number);
    compareCases(canonicalCases(discovery.cases), canonicalCases(receipt.cases));
  }
  writeJson(path.join(dir, mode + ".json"), receipt);
  console.log(JSON.stringify({ source: receipt.source, kind: mode, files: receipt.files.length, cases: receipt.cases.length, workers: 1, counts: receipt.counts }));
  if (mode === "execution" && !receipt.passed) process.exitCode = 1;
}

function aggregate(root, dir) {
  const plan = bindPlan(root);
  const names = [];
  const results = {};
  for (const platform of platforms) {
    const shards = [];
    let full;
    for (let shard = 1; shard <= shardCount; shard++) {
      const name = "e2e-proof-" + plan.source + "-" + platform + "-" + shard;
      names.push(name);
      const proof = path.join(dir, name);
      if (!equal(readJson(path.join(proof, "plan.json")), plan)) fail("Cross-source E2E plan");
      if (shard === 1) full = readJson(path.join(proof, "full.json"));
      shards.push({ discovery: readJson(path.join(proof, "discovery.json")), execution: readJson(path.join(proof, "execution.json")) });
    }
    results[platform] = aggregatePlatform(plan, { full, shards });
  }
  if (!equal(stableSort(fs.readdirSync(dir)), stableSort(names))) fail("Unexpected E2E proof artifacts");
  console.log(JSON.stringify({ source: plan.source, planSha256: plan.planSha256, workers: 1, platforms: results }));
  if (Object.values(results).some((result) => !result.passed)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [mode, first, second, third] = process.argv.slice(2);
  const root = process.cwd();
  if (mode === "prepare" && first && second && !third) prepare(root, Number(first), second);
  else if (mode === "observe" && first && second && third) observe(root, first, second, third);
  else if (mode === "aggregate" && first && !second && !third) aggregate(root, first);
  else fail("Usage: e2e-shards.mjs prepare <1-4> <directory> | observe <directory> <full|discovery|execution> <json> | aggregate <directory>");
}
