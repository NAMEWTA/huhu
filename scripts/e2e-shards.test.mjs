import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { test } from "node:test";
import {
  aggregatePlatform,
  collectReceipt,
  discoverSpecs,
  isOrdinaryE2ESpec,
  planShards,
  validateShardPlan,
} from "./e2e-shards.mjs";

const root = path.resolve(import.meta.dirname, "..");
const current = [
  "knowledge/alpha.spec.ts", "knowledge/beta.spec.ts", "agents/a.test.ts", "ssh/route.spec.ts",
  "workflows/linux-server-package.spec.ts", "workflows/linux-server-deployment.spec.ts",
  "workflows/linux-server-reverse-proxy.spec.ts", "workflows/mail.spec.ts", "root.spec.ts",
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
  assert.equal(plan.shards.reduce((count, part) => count + part.specs.length, 0), files.length);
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
      version: "1.65.0", workers: 1, fullyParallel: false, forbidOnly: true, shard: null, rootDir: testDir,
      projects: [{ id: "", testDir, repeatEach: 1, retries: 0, testIgnore: ["packaged/**"], testMatch: ["**/*.@(spec|test).?(c|m)[jt]s?(x)"] }],
    },
    errors: [],
    suites: files.map((file) => ({
      file, specs: [{
        id: id(file), tests: [{
          projectId: "", expectedStatus: "passed", status: mode === "execution" ? "expected" : "skipped",
          results: mode === "execution" ? [{ status: "passed" }] : [],
        }],
      }],
    })),
    stats: { expected: mode === "execution" ? files.length : 0, unexpected: 0, flaky: 0, skipped: mode === "execution" ? 0 : files.length },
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
    schema: 1, kind, shard, source: plan.source, planSha256: plan.planSha256, workers: 1,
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
    files: current.length, cases: current.length,
    counts: { expected: current.length, unexpected: 0, flaky: 0, skipped: 0 }, passed: true,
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
