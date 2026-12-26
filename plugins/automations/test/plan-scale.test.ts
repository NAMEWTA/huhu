import { execFileSync } from "node:child_process";
import { closeSync, copyFileSync, fsyncSync, mkdirSync, mkdtempSync, openSync, statSync, writeFileSync } from "node:fs";
import { cpus, release, totalmem } from "node:os";
import path from "node:path";
import type { Occurrence, PlanRef } from "@huhu/contracts";
import { AUTOMATION_DATABASE_PATH } from "@huhu/vault";
import { expect, test } from "vitest";
import { directory, open } from "./plan-runtime-fixture.js";
import {
  dueTime,
  occurrenceId,
  pendingIndex,
  pendingPlan,
  planId,
  seed,
  seedHistory,
  seedPlans,
  type Runtime,
} from "./plan-scale-seed.js";
import { profile } from "./plan-scale-profile.js";

const full = process.env["HUHU_PLAN_SCALE"] === "full";
const count = full ? 1000 : 16;
const total = full ? 100_000 : 256;
const limit = full ? 20 : 4;
const repeats = full ? 20 : 3;
const cli = process.env["HUHU_SQLITE_SCAN_CLI"];
type Page = { ids: string[]; nextCursor: string | null };

async function list(env: Runtime, filters: object = {}): Promise<Page> {
  const result = (await env.call("list", { limit, ...filters })) as { plans: PlanRef[]; nextCursor: string | null };
  return { ids: result.plans.map((plan) => plan.planId), nextCursor: result.nextCursor };
}

async function history(env: Runtime, plan: string | undefined, cursor?: string): Promise<Page> {
  const result = (await env.call("history", { limit, ...(plan && { planId: plan }), ...(cursor && { cursor }) })) as {
    occurrences: Occurrence[];
    nextCursor: string | null;
  };
  return { ids: result.occurrences.map((row) => row.occurrenceId), nextCursor: result.nextCursor };
}

function summary(samples: number[]) {
  const sorted = samples.toSorted((a, b) => a - b);
  const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1]!;
  return { samplesMs: samples, p50Ms: percentile(0.5), p95Ms: percentile(0.95) };
}

test("profile counts repeated cached SQL exactly once per execution without patching the shared statement", async () => {
  const root = directory();
  const env = await open(root);
  const plan = await env.create();
  const sql = "SELECT plan_id FROM plans WHERE plan_id = ?";
  const database = env.runtime.plans.database;
  const cached = database.read((db) => db.prepare(sql))!;
  const get = cached.get;
  const read = () => database.read((db) => db.prepare(sql).get(plan.planId)?.["plan_id"]);

  for (let pass = 0; pass < 2; pass++) {
    const observed = await profile(env, path.join(root, AUTOMATION_DATABASE_PATH), undefined, async () => [
      read(),
      read(),
    ]);
    expect(observed.result).toEqual([plan.planId, plan.planId]);
    expect(observed.diagnostics.queries).toMatchObject([{ sql, calls: 2, sqliteResultRows: 2 }]);
    expect(database.read((db) => db.prepare(sql))).toBe(cached);
    expect(cached.get).toBe(get);
    expect(read()).toBe(plan.planId);
  }
});

test(
  "seeded SQLite plan directory, stable history pages and restart recovery",
  async () => {
    const root = directory();
    let env = await open(root);
    const file = path.join(root, AUTOMATION_DATABASE_PATH);
    const plans = await seedPlans(env, count);
    const sqlite = env.runtime.plans.database.read(
      (db) => db.prepare("SELECT sqlite_source_id() AS source").get()!["source"],
    );
    if (full && !cli)
      throw new Error("Set HUHU_SQLITE_SCAN_CLI to a matching SQLite shell built with ENABLE_STMT_SCANSTATUS");
    if (cli) {
      const build = execFileSync(
        cli,
        [":memory:", "SELECT sqlite_source_id(), sqlite_compileoption_used('ENABLE_STMT_SCANSTATUS');"],
        { encoding: "utf8" },
      ).trim();
      expect(build).toBe(sqlite + "|1");
    }
    const emptyHistory = await profile(env, file, cli, () => list(env));
    const oracle = seedHistory(env, plans, total);
    const counters = () =>
      env.runtime.plans.database.read((db) =>
        db
          .prepare(`SELECT
    (SELECT count(*) FROM plans) AS plans, (SELECT count(*) FROM occurrences) AS occurrences,
    (SELECT count(*) FROM occurrences WHERE state IN ('waiting','running','unknown')) AS pending`)
          .get(),
      );
    expect(counters()).toEqual({ plans: count, occurrences: total, pending: 1 });
    const baseline = file + ".seed";
    copyFileSync(file, baseline);
    const scenarios: { name: string; fetch: (runtime: Runtime) => Promise<Page>; expected: string[] }[] = [
      {
        name: "directory",
        fetch: (runtime) => list(runtime),
        expected: plans
          .map((plan) => plan.planId)
          .reverse()
          .slice(0, limit),
      },
      {
        name: "combined-filter",
        fetch: (runtime) =>
          list(runtime, { sourcePlugin: "fixture", state: "paused", managementKind: "user", query: "record" }),
        expected: plans
          .filter((plan) => plan.source.plugin === "fixture" && plan.intent === "paused")
          .reverse()
          .slice(0, limit)
          .map((plan) => plan.planId),
      },
    ];
    for (const [scope, expected] of Object.entries(oracle)) {
      const plan = scope === "single" ? planId(pendingPlan) : undefined;
      let cursor: string | undefined;
      const deep = Math.max(2, Math.ceil(expected.length / limit) - 1);
      for (let offset = 0; offset < expected.length; offset += limit) {
        const next: string | undefined = cursor;
        const fetch = (runtime: Runtime): Promise<Page> => history(runtime, plan, next);
        const page = await fetch(env);
        const ids = expected.slice(offset, offset + limit);
        expect(page.ids).toEqual(ids);
        const index = offset / limit;
        if (index === 0 || index === 1 || index === deep)
          scenarios.push({ name: scope + "-" + index, fetch, expected: ids });
        expect(Boolean(page.nextCursor)).toBe(offset + limit < expected.length);
        cursor = page.nextCursor ?? undefined;
      }
    }
    const metrics = new Map<string, number[]>();
    const diagnostics: Record<string, unknown> = { directoryWithoutHistory: emptyHistory.diagnostics };
    const record = (key: string, elapsed: number) => {
      const samples = metrics.get(key) ?? [];
      samples.push(elapsed);
      metrics.set(key, samples);
    };
    const flush = () => env.runtime.plans.database.read((db) => db.exec("PRAGMA shrink_memory"));
    for (const scenario of scenarios) {
      const observed = await profile(env, file, cli, () => scenario.fetch(env));
      expect(observed.result.ids).toEqual(scenario.expected);
      diagnostics[scenario.name] = { returned: observed.result.ids.length, ...observed.diagnostics };
      if (scenario.name === "directory") {
        expect(observed.diagnostics.planDecodes).toBe(emptyHistory.diagnostics.planDecodes);
        expect(observed.diagnostics.planDecodes).toBeLessThanOrEqual(limit + 1);
        expect(observed.diagnostics.occurrenceDecodes).toBe(0);
      }
    }
    for (let sample = 0; sample < repeats; sample++) {
      for (const scenario of scenarios) {
        flush();
        for (const cache of ["cold", "warm"]) {
          const start = performance.now();
          const page = await scenario.fetch(env);
          record(scenario.name + "." + cache, performance.now() - start);
          expect(page.ids).toEqual(scenario.expected);
        }
      }
    }

    const restore = async () => {
      await env.close();
      const copyStart = performance.now();
      copyFileSync(baseline, file);
      // The first production COMMIT would otherwise flush dirty fixture pages
      // from the entire restored snapshot as part of its measured latency.
      const fd = openSync(file, "r+");
      try {
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      const start = performance.now();
      env = await open(root, { at: dueTime });
      return { copyAndSyncMs: start - copyStart, reopenMs: performance.now() - start };
    };
    const verifyRecovery = async () => {
      expect(counters()).toEqual({ plans: count, occurrences: total + 1, pending: 0 });
      const delivered = env.callbacks.execute.mock.calls.map(([, { occurrence }]) => occurrence);
      expect(delivered.map((o) => o.plan.planId).sort()).toEqual([planId(0), planId(pendingPlan)]);
      expect(delivered.find((o) => o.plan.planId === planId(pendingPlan))?.occurrenceId).toBe(
        occurrenceId(pendingIndex(count)),
      );
      for (const row of delivered)
        expect(await env.detail(row.occurrenceId)).toMatchObject({
          occurrence: { state: "completed" },
          effects: [{ operationRef: row.operationRef }],
        });
      await env.tick();
      expect(env.callbacks.execute).toHaveBeenCalledTimes(2);
    };
    await restore();
    const recovery = await profile(env, file, cli, () => env.runtime.tick());
    diagnostics["recovery"] = recovery.diagnostics;
    if (full) {
      const selection = recovery.diagnostics.queries.find(({ sql }) => sql.includes("ORDER BY next_at_ms, plan_id"));
      const visits = selection?.scanLoops.flat().filter((line) => /(?:SCAN|SEARCH) plans\b/.test(line));
      expect(visits?.length, "SQLite must report visits to the plan table or its indexes").toBeGreaterThan(0);
      // The fixture has one due plan, no suspended plans and no time-zone changes.
      const visited = visits!.reduce((sum, line) => sum + Number(line.trim().split(/\s+/).at(-1)), 0);
      expect(visited, "recovery visited plans unrelated to this tick").toBe(1);
    }
    await verifyRecovery();
    for (let i = 0; i < repeats; i++) {
      for (const cache of ["cold", "warm"]) {
        const { copyAndSyncMs, reopenMs } = await restore();
        record("fixtureCopyAndSync", copyAndSyncMs);
        if (cache === "warm") {
          // Prime the relevant B-trees through production selectors on the unchanged snapshot.
          await list(env);
          await history(env, planId(pendingPlan));
          await history(env, undefined);
        } else flush();
        const start = performance.now();
        await env.runtime.tick();
        const tickMs = performance.now() - start;
        record("recovery." + cache, tickMs);
        if (cache === "cold") record("reopenAndRecover", reopenMs + tickMs);
        await verifyRecovery();
      }
    }
    await env.close();
    const report = {
      commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      seed,
      os: process.platform + " " + release(),
      arch: process.arch,
      cpu: cpus()[0]?.model,
      logicalCPUs: cpus().length,
      memoryBytes: totalmem(),
      node: process.version,
      sqlite,
      datasetBytes: statSync(baseline).size,
      plans: count,
      occurrences: total,
      initiallyPending: 1,
      due: 1,
      limit,
      repeats,
      conditions:
        "Single dispatcher request. SQLite page cache released before cold reads, immediate repeat warm. OS cache retained. Recovery starts from an identical fsynced snapshot. Copy and sync are timed separately. Warm recovery primes directory and history before the tick.",
      correctness: {
        globalIdsChecked: oracle.global.length,
        singlePlanIdsChecked: oracle.single.length,
        recoveredEffects: 2,
        repeatTickAdditionalEffects: 0,
      },
      metrics: Object.fromEntries([...metrics].map(([key, samples]) => [key, summary(samples)])),
      diagnostics,
    };
    const output = process.env["HUHU_PLAN_SCALE_OUTPUT"];
    if (output || full) {
      const parent = path.resolve(import.meta.dirname, "../../../temp/skills-hub/dev/plan-scale");
      if (!output) mkdirSync(parent, { recursive: true });
      const dest = output ?? path.join(mkdtempSync(path.join(parent, "run-")), "report.json");
      writeFileSync(dest, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
      console.info("SQLite plan benchmark:", dest);
    }
  },
  full ? 3_600_000 : 60_000,
);
