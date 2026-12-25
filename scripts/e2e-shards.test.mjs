import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { createHash } from "node:crypto";
import path from "node:path";
import { test } from "node:test";
import * as sharding from "./e2e-shards.mjs";
const { aggregatePlatform, collectReceipt, discoverSpecs, isOrdinaryE2ESpec, planShards, validateShardPlan } = sharding;

const root = path.resolve(import.meta.dirname, "..");
const current = [
  "knowledge/alpha.spec.ts",
  "knowledge/beta.spec.ts",
  "agents/a.test.ts",
  "ssh/route.spec.ts",
  "workflows/linux-server-package.spec.ts",
  "workflows/linux-server-deployment.spec.ts",
  "workflows/linux-server-reverse-proxy.spec.ts",
  "workflows/mail.spec.ts",
  "root.spec.ts",
];
const clone = (value) => structuredClone(value);
function id(file) {
  const digest = createHash("sha1").update(file).digest("hex");
  return digest.slice(0, 20) + "-" + digest.slice(20);
}

test("actual checked-out ordinary specs form four nonempty whole-file partitions without packaged journeys", () => {
  const files = discoverSpecs(root);
  const plan = planShards(files);
  validateShardPlan(files, plan);
  assert.equal(plan.shards.length, 4);
  assert.equal(
    plan.shards.reduce((count, part) => count + part.specs.length, 0),
    files.length,
  );
  assert.deepEqual(planShards([...files].reverse()), plan);
  assert(plan.shards.every((part) => part.workers === 1));
  assert(plan.specs.every((file) => !file.startsWith("packaged/")));
  assert.equal(plan.shards.filter((part) => part.requiresServerArchive).length, 1);
  assert(plan.shards[3].specs.includes("workflows/linux-server-package.spec.ts"));
});

test("deterministic source-domain assignment keeps all Linux archive cases together", () => {
  const plan = planShards(current);
  assert.deepEqual(planShards([...current].reverse()), plan);
  assert.deepEqual(
    plan.shards[3].specs.filter((name) => name.startsWith("workflows/linux-server-")),
    current.filter((name) => name.startsWith("workflows/linux-server-")).sort(),
  );
  assert(plan.shards.every((part) => part.specs.length > 0));
  assert.equal(isOrdinaryE2ESpec("packaged/packaged.spec.ts"), false);
  assert.equal(isOrdinaryE2ESpec("new.test.mtsx"), true);
  assert.equal(isOrdinaryE2ESpec("helpers/data.ts"), false);
});

test("spec assignment rejects duplicate, case alias, omitted, foreign, packaged and parallel entries", () => {
  assert.throws(() => planShards([...current, current[0]]));
  assert.throws(() => planShards([...current, "knowledge/Alpha.spec.ts"]));
  assert.throws(() => planShards([...current, "packaged/packaged.spec.ts"]));
  assert.throws(() => planShards([...current, "../foreign.spec.ts"]));
  assert.throws(() => planShards([...current, "name>changes.spec.ts"]));
  const plan = planShards(current);
  for (const change of [
    (next) => next.shards[0].specs.push(next.shards[1].specs[0]),
    (next) => next.shards[0].specs.pop(),
    (next) => next.shards[0].specs.push("foreign.spec.ts"),
    (next) => (next.shards[0].workers = 2),
    (next) => (next.shards[3].requiresServerArchive = false),
  ]) {
    const next = clone(plan);
    change(next);
    assert.throws(() => validateShardPlan(current, next));
  }
});

function report(files, mode) {
  const testDir = path.resolve(root, "tests/e2e");
  return {
    config: {
      version: "1.65.0",
      workers: 1,
      fullyParallel: false,
      forbidOnly: true,
      shard: null,
      rootDir: testDir,
      projects: [
        {
          id: "",
          testDir,
          repeatEach: 1,
          retries: 0,
          testIgnore: ["packaged/**"],
          testMatch: ["**/*.@(spec|test).?(c|m)[jt]s?(x)"],
        },
      ],
    },
    errors: [],
    suites: files.map((file) => ({
      file,
      specs: [
        {
          id: id(file),
          tests: [
            {
              projectId: "",
              expectedStatus: "passed",
              status: mode === "execution" ? "expected" : "skipped",
              results: mode === "execution" ? [{ status: "passed" }] : [],
            },
          ],
        },
      ],
    })),
    stats: {
      expected: mode === "execution" ? files.length : 0,
      unexpected: 0,
      flaky: 0,
      skipped: mode === "execution" ? 0 : files.length,
    },
  };
}

test("actual Playwright JSON must cover the precise selected files and use the original one-worker configuration", () => {
  const files = ["agents/a.test.ts", "root.spec.ts"];
  const list = report(files, "discovery");
  assert.equal(collectReceipt(list, root, files, "discovery").cases.length, 2);
  assert.equal(collectReceipt(report(files, "execution"), root, files, "execution").passed, true);
  for (const change of [
    (next) => (next.config.workers = 2),
    (next) => (next.config.shard = { current: 1, total: 4 }),
    (next) => next.suites.pop(),
    (next) => (next.suites[0].file = "foreign.spec.ts"),
    (next) => (next.suites[1].specs[0].id = next.suites[0].specs[0].id),
    (next) => next.errors.push({ message: "global discovery failure" }),
  ]) {
    const next = clone(list);
    change(next);
    assert.throws(() => collectReceipt(next, root, files, "discovery"));
  }
  const missing = report(files, "execution");
  missing.suites[0].specs[0].tests[0].results = [];
  assert.throws(() => collectReceipt(missing, root, files, "execution"));
  const interrupted = report(files, "execution");
  interrupted.suites[0].specs[0].tests[0].results = [{ status: "interrupted" }];
  assert.throws(() => collectReceipt(interrupted, root, files, "execution"));
  const skipped = report(files, "execution");
  skipped.suites[0].specs[0].tests[0] = { projectId: "", expectedStatus: "skipped", status: "skipped", results: [] };
  skipped.stats.expected--;
  skipped.stats.skipped++;
  assert.equal(collectReceipt(skipped, root, files, "execution").declaredSkipped, 1);
});

test("four shard receipts must match every unsharded discovered test ID, not merely the file count", () => {
  const plan = { ...planShards(current), source: "a".repeat(40), planSha256: "b".repeat(64) };
  const receipt = (kind, shard, files) => ({
    schema: 1,
    kind,
    shard,
    source: plan.source,
    planSha256: plan.planSha256,
    workers: 1,
    ...collectReceipt(report(files, kind), root, files, kind),
  });
  const proof = {
    full: receipt("full", 0, plan.specs),
    shards: plan.shards.map((part) => ({
      discovery: receipt("discovery", part.number, part.specs),
      execution: receipt("execution", part.number, part.specs),
    })),
  };
  assert.deepEqual(aggregatePlatform(plan, proof), {
    files: current.length,
    cases: current.length,
    counts: { expected: current.length, unexpected: 0, flaky: 0, skipped: 0 },
    passed: true,
  });
  for (const change of [
    (next) => next.shards.pop(),
    (next) => (next.shards[1].discovery.planSha256 = "c".repeat(64)),
    (next) => (next.shards[1].execution.cases[0].id = id("different")),
    (next) => {
      next.shards[1].discovery.cases[0].id = next.shards[0].discovery.cases[0].id;
      next.shards[1].execution.cases[0].id = next.shards[0].execution.cases[0].id;
    },
    (next) => (next.full.cases[0].id = id("different")),
  ]) {
    const next = clone(proof);
    change(next);
    assert.throws(() => aggregatePlatform(plan, next));
  }
});

const witnessPlan = { source: "a".repeat(40), ...planShards(current), planSha256: "b".repeat(64) };
const ordinaryEnv = {
  GITHUB_ACTIONS: "true",
  RUNNER_ENVIRONMENT: "github-hosted",
  GITHUB_JOB: "verify",
  GITHUB_SHA: witnessPlan.source,
  GITHUB_RUN_ID: "12345",
  GITHUB_RUN_ATTEMPT: "2",
  GITHUB_REPOSITORY: "NAMEWTA/huhu",
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "push",
  GITHUB_WORKFLOW_REF: "NAMEWTA/huhu/.github/workflows/ci.yml@refs/heads/main",
  GITHUB_WORKFLOW_SHA: "e".repeat(40),
};
const nativeWitnesses = [
  ["windows-2022", "Windows", "X64", "win32", "x64", "10.0.20348"],
  ["macos-26", "macOS", "ARM64", "darwin", "arm64", "25.1.0"],
  ["ubuntu-22.04", "Linux", "X64", "linux", "x64", "6.8.0"],
];
function runnerFixture(index = 0, shard = 2) {
  const [label, runnerOs, runnerArch, platform, arch, release] = nativeWitnesses[index];
  return {
    label,
    shard,
    env: {
      ...ordinaryEnv,
      RUNNER_OS: runnerOs,
      RUNNER_ARCH: runnerArch,
      HUHU_E2E_PLATFORM: label,
      HUHU_E2E_SHARD: String(shard),
    },
    actual: { platform, arch, release, node: "24.18.1", memoryBytes: index === 1 ? 7 * 1024 ** 3 : 16 * 1024 ** 3 },
  };
}
test("ordinary runner proof identifies the same run attempt and real native platform for all twelve shards", () => {
  const run = sharding.ordinaryRunIdentity(witnessPlan.source, "e2e-coverage", {
    ...ordinaryEnv,
    GITHUB_JOB: "e2e-coverage",
  });
  for (let i = 0; i < nativeWitnesses.length; i++) {
    for (let shard = 1; shard <= 4; shard++) {
      const f = runnerFixture(i, shard);
      const meta = sharding.matrixRunnerMetadata(witnessPlan, shard, f.env, f.actual);
      const hash = sharding.verifyMatrixRunner(witnessPlan, meta, run, f.label, shard);
      assert.match(hash, /^[a-f0-9]{64}$/);
      sharding.verifyReceiptRunner({ runnerSha256: hash }, hash);
    }
  }
});
test("ordinary runner proof rejects wrong source, real host, runner profile, job and every cross-attempt or cross-shard receipt", () => {
  const f = runnerFixture();
  for (const patch of [
    { GITHUB_SHA: "c".repeat(40) },
    { GITHUB_JOB: "release" },
    { RUNNER_ENVIRONMENT: "self-hosted" },
    { GITHUB_EVENT_NAME: "schedule" },
    { GITHUB_WORKFLOW_REF: "NAMEWTA/huhu/.github/workflows/release.yml@refs/heads/main" },
    { HUHU_E2E_SHARD: "3" },
    { RUNNER_OS: "Linux" },
    { RUNNER_ARCH: "ARM64" },
  ])
    assert.throws(() => sharding.matrixRunnerMetadata(witnessPlan, f.shard, { ...f.env, ...patch }, f.actual));
  for (const actual of [{ platform: "linux" }, { arch: "arm64" }, { node: "23.1.0" }])
    assert.throws(() => sharding.matrixRunnerMetadata(witnessPlan, f.shard, f.env, { ...f.actual, ...actual }));
  const meta = sharding.matrixRunnerMetadata(witnessPlan, f.shard, f.env, f.actual);
  for (const mutate of [
    (x) => (x.run.attempt = "1"),
    (x) => (x.run.runId = "99999"),
    (x) => (x.run.source = "c".repeat(40)),
    (x) => (x.run.workflowRef = "foreign workflow"),
    (x) => (x.run.repository = "elsewhere/repo"),
    (x) => (x.label = "macos-26"),
    (x) => (x.shard = 1),
    (x) => (x.workers = 2),
    (x) => (x.arch = "arm64"),
    (x) => (x.planSha256 = "c".repeat(64)),
    (x) => (x.runnerEnvironment = "self-hosted"),
  ]) {
    const wrong = clone(meta);
    mutate(wrong);
    assert.throws(() => sharding.verifyMatrixRunner(witnessPlan, wrong, meta.run, f.label, f.shard));
  }
  const hash = sharding.verifyMatrixRunner(witnessPlan, meta, meta.run, f.label, f.shard);
  const other = runnerFixture(1);
  const otherMeta = sharding.matrixRunnerMetadata(witnessPlan, other.shard, other.env, other.actual);
  const otherHash = sharding.verifyMatrixRunner(witnessPlan, otherMeta, meta.run, other.label, other.shard);
  assert.throws(() => sharding.verifyReceiptRunner({ runnerSha256: otherHash }, hash));
  assert.throws(() => sharding.verifyReceiptRunner({}, hash));
  assert.throws(() => sharding.verifyReceiptRunner({}, undefined));
});

test("actual aggregate CLI requires all twelve proofs from one attempt and a successful ordinary verify matrix", () => {
  const source = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const bare = { source, ...planShards(discoverSpecs(root)) };
  const plan = { ...bare, planSha256: createHash("sha256").update(JSON.stringify(bare)).digest("hex") };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "huhu-matrix-proof-"));
  const env = {
    ...ordinaryEnv,
    GITHUB_SHA: source,
    GITHUB_JOB: "e2e-coverage",
    HUHU_ORDINARY_VERIFY_RESULT: "success",
  };
  const write = (file, row) => fs.writeFileSync(file, JSON.stringify(row));
  const representative = (files) => files.map((file) => ({ file, id: id(file) }));
  let oneExecution, anotherMetadata, firstName;
  try {
    for (let index = 0; index < nativeWitnesses.length; index++) {
      for (let number = 1; number <= 4; number++) {
        const f = runnerFixture(index, number);
        const runner = sharding.matrixRunnerMetadata(plan, number, { ...f.env, GITHUB_SHA: source }, f.actual);
        const runnerSha256 = sharding.verifyMatrixRunner(plan, runner, runner.run, f.label, number);
        const name = "e2e-proof-" + source + "-" + f.label + "-" + number + "-a2";
        const folder = path.join(dir, name);
        fs.mkdirSync(folder);
        write(path.join(folder, "plan.json"), plan);
        write(path.join(folder, "runner.json"), runner);
        const part = plan.shards[number - 1];
        const common = { schema: 1, source, planSha256: plan.planSha256, workers: 1, runnerSha256 };
        const cases = representative(part.specs);
        write(path.join(folder, "discovery.json"), {
          ...common,
          kind: "discovery",
          shard: number,
          files: part.specs,
          cases,
        });
        const execution = {
          ...common,
          kind: "execution",
          shard: number,
          files: part.specs,
          cases,
          counts: { expected: cases.length, unexpected: 0, flaky: 0, skipped: 0 },
          attempted: cases.length,
          declaredSkipped: 0,
          passed: true,
        };
        write(path.join(folder, "execution.json"), execution);
        if (number === 1)
          write(path.join(folder, "full.json"), {
            ...common,
            kind: "full",
            shard: 0,
            files: plan.specs,
            cases: representative(plan.specs),
          });
        if (index === 0 && number === 1) {
          firstName = name;
          oneExecution = execution;
        }
        if (index === 1 && number === 1) anotherMetadata = runnerSha256;
      }
    }
    const invoke = (patch = {}) =>
      spawnSync(process.execPath, [path.join(root, "scripts/e2e-shards.mjs"), "aggregate", dir], {
        cwd: root,
        env: { ...process.env, ...env, ...patch },
        encoding: "utf8",
      });
    const good = invoke();
    assert.ifError(good.error);
    assert.equal(good.status, 0, good.stderr);
    const result = JSON.parse(good.stdout);
    assert.equal(result.run.attempt, "2");
    assert.equal(
      Object.values(result.runners).reduce((n, rows) => n + rows.length, 0),
      12,
    );
    assert(Object.values(result.platforms).every((p) => p.passed && p.files === plan.specs.length));
    assert.equal(invoke({ HUHU_ORDINARY_VERIFY_RESULT: "failure" }).status, 1);
    const proof = path.join(dir, firstName);
    const runnerFile = path.join(proof, "runner.json");
    const saved = JSON.parse(fs.readFileSync(runnerFile, "utf8"));
    write(runnerFile, { ...saved, run: { ...saved.run, attempt: "1" } });
    assert.notEqual(invoke().status, 0);
    write(runnerFile, saved);
    const executionFile = path.join(proof, "execution.json");
    write(executionFile, { ...oneExecution, runnerSha256: anotherMetadata });
    assert.notEqual(invoke().status, 0);
    write(executionFile, oneExecution);
    fs.renameSync(proof, proof.replace(/-a2$/, "-a1"));
    assert.notEqual(invoke().status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
