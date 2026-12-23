import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  OccurrenceDetailSchema,
  PlanDetailSchema,
  PlanMutationResultSchema,
  type CapabilityResult,
  type KnowledgeCapabilityOutput,
  type PlanRef,
} from "@huhu/contracts";
import { AutomationCheckpoints } from "@huhu/kernel";
import { afterEach, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import {
  extractionGroups,
  archiveModel,
  archiveScope,
  archiveSources,
  archiveView,
  day,
  otherScope,
} from "./fixtures/archive-schedule.js";
import { durableWait } from "./fixtures/durable-wait.js";

const start = Date.parse("2026-12-01T00:00:00.000Z");
const iso = (elapsed: number) => new Date(start + elapsed).toISOString();
const minute = 60_000;
const hour = 60 * minute;
const deadline = durableWait(45_000);
const poll = { timeout: durableWait(10_000) };
const ref = ({ planId, revision }: PlanRef) => ({ planId, expectedRevision: revision });
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;
type Options = { count: number; other?: boolean; empty?: boolean; budget?: boolean };

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function scenario(root: string, options: Options) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
  // Drive the real scheduler one heartbeat at a time. Network, abort and shutdown timers stay real.
  const scheduler: { current?: PlanScheduler } = {};
  vi.spyOn(PlanScheduler.prototype, "start").mockImplementation(function (this: PlanScheduler) {
    scheduler.current = this;
  });
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "desktop");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const ids = await archiveSources(vaultPath, {
    count: options.count,
    other: !!options.other,
    padded: !!options.budget,
  });
  const model = await archiveModel(!options.empty, !!options.budget);
  let engine: RunningEngine | undefined;
  const open = async () => {
    delete scheduler.current;
    engine = await boot({
      vaultPath,
      desktopUserData,
      moduleCredentialProtection: new TestProtection(desktopUserData),
    });
    await expect.poll(() => !!scheduler.current, poll).toBe(true);
  };
  const close = async () => {
    try {
      await engine?.shutdown();
    } finally {
      await model.close();
    }
  };
  const call = async <T>(capability: string, input: object, intentKey?: string) => {
    const answer = (await engine!.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
      ...(intentKey && { intentKey }),
    })) as CapabilityResult<T>;
    if (!answer.ok) throw new Error(capability + " " + JSON.stringify(answer.error));
    return answer.data;
  };
  const summary = async () => {
    const result = await call<KnowledgeCapabilityOutput<"knowledge.jobs.plan">>("knowledge.jobs.plan", {
      stage: "consolidate",
    });
    expect(result.schedulerAvailable).toBe(true);
    if (!result.plan) throw new Error("missing consolidation plan");
    return result.plan;
  };
  const plan = async () => {
    const current = await summary();
    const detail = PlanDetailSchema.parse(await call("automations.plans.read", { planId: current.planId }));
    expect(current).toMatchObject({ revision: detail.revision, nextAt: detail.nextAt });
    return detail;
  };
  const mutate = async (action: string, input: object) =>
    PlanMutationResultSchema.parse(await call("automations.plans." + action, { intentId: randomUUID(), ...input }));
  const change = async (action: string, input: object) => {
    const result = await mutate(action, input);
    if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
    return result.plan;
  };
  const view = (scope = archiveScope) => archiveView(vaultPath, scope);
  const enable = async () => {
    const updated = await change("update", { ...ref(await plan()), patch: { "trigger.every": 60 } });
    const enabled = await change("resume", ref(updated));
    await expect.poll(() => view().clock, poll).toEqual({ since: iso(0) });
    return enabled;
  };
  const tick = async (elapsed: number) => {
    vi.setSystemTime(start + elapsed);
    await scheduler.current!.tick();
  };
  const jobs = async (planId?: string) =>
    (
      await call<KnowledgeCapabilityOutput<"knowledge.jobs.list">>("knowledge.jobs.list", {
        stage: "consolidate",
        ...(planId && { planId }),
      })
    ).jobs;
  const detail = async (occurrenceId: string) =>
    OccurrenceDetailSchema.parse(await call("automations.plans.readOccurrence", { occurrenceId }));
  const read = (jobId: string) => call<Job>("knowledge.jobs.read", { jobId });
  const run = async (input: object, key: string = randomUUID()) => {
    const result = await call<KnowledgeCapabilityOutput<"knowledge.jobs.run">>("knowledge.jobs.run", input, key);
    if (result.state === "blocked") throw new Error(result.reason);
    await scheduler.current!.tick();
    expect(result.occurrenceId).toBe(result.runId);
    return result.occurrenceId;
  };
  const extract = async (sourceIds: string[]) => {
    const before = model.extractions.length;
    const groups = options.empty ? [sourceIds] : extractionGroups(sourceIds);
    for (const group of groups) {
      const id = await run({ stage: "extract", sourceIds: group });
      const job = await read(id);
      expect(job, JSON.stringify(job)).toMatchObject({ state: options.empty ? "no-op" : "committed" });
      expect(model.extractions.at(-1)).toHaveLength(group.length);
    }
    expect(model.extractions).toHaveLength(before + groups.length);
    return model.extractions.slice(before).flat();
  };
  const check = async (
    job: Job,
    plan: PlanRef,
    trigger: "scheduled" | "manual",
    state: "completed" | "no-change" | "failed",
  ) => {
    const occurrenceId = job.jobId;
    expect(job).toMatchObject({ occurrenceId, planId: plan.planId, planRevision: plan.revision, trigger });
    expect(await call("knowledge.jobs.read", { jobId: occurrenceId, planId: plan.planId })).toEqual(job);
    const record = await detail(occurrenceId);
    expect(job.actualAt).toBe(record.occurrence.actualAt);
    expect(job.scheduledFor).toBe(
      record.occurrence.timing.trigger === "scheduled" ? record.occurrence.timing.scheduledFor : null,
    );
    if (job.batchId) {
      expect(record.effects[0]?.batch).toEqual({
        id: job.batchId,
        completedAt: job.completedAt,
        operations: job.maintenance!.changes.length,
        modelCalls: job.maintenance!.usage.calls,
      });
    }
    expect(record).toMatchObject({
      occurrence: { occurrenceId, timing: { trigger }, plan: { planId: plan.planId, revision: plan.revision }, state },
      effects: [
        { state: state === "failed" ? "failed" : "completed", domainRef: { kind: "knowledge-run", id: occurrenceId } },
      ],
    });
  };
  const scheduled = async (elapsed: number, enabled: PlanRef) => {
    const before = new Set((await jobs()).map((job) => job.jobId));
    await tick(elapsed);
    // Missed slots have no domain execution. Require exactly one new business result.
    const executed = (await jobs()).filter((job) => !before.has(job.jobId) && job.maintenance);
    expect(executed).toHaveLength(1);
    const job = executed[0]!;
    expect(job.updatedAt).toBe(iso(elapsed));
    expect((await detail(job.jobId)).occurrence.timing).toMatchObject({
      trigger: "scheduled",
      scheduledFor: iso(elapsed),
    });
    await check(
      job,
      enabled,
      "scheduled",
      job.state === "blocked" ? "failed" : job.state === "no-op" ? "no-change" : "completed",
    );
    return job;
  };
  try {
    await open();
    expect(await plan()).toMatchObject({ intent: "paused", scheduleSummary: "每 1 小时" });
    await call("knowledge.model.configure", {
      enabled: true,
      expectedRevision: null,
      endpoint: model.endpoint,
      model: "archive-fixture",
      maintenanceDailyTokens: options.budget ? 10_000 : 48_000,
      maintenanceBatchSize: 6,
    });
    return {
      model,
      ids,
      view,
      plan,
      summary,
      detail,
      mutate,
      change,
      tick,
      jobs,
      read,
      run,
      extract,
      enable,
      check,
      scheduled,
      call,
      zone(name: string) {
        vi.spyOn(scheduler.current!.plans, "timeZone").mockReturnValue(name);
      },
      async restart() {
        await engine!.shutdown();
        await open();
      },
      async [Symbol.asyncDispose]() {
        await close();
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

test(
  "W08 paused for 48h, both manual entries share one batch and replay leaves the schedule unchanged",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-manual-"));
    await using f = await scenario(dir.path, { count: 5 });
    const paused = await f.plan();
    await f.extract(f.ids);
    await f.tick(2 * day);
    expect(await f.jobs()).toEqual([]);
    expect(f.view().clock).toBeNull();
    expect(f.model.batches).toHaveLength(0);

    const key = randomUUID();
    const first = await f.run({ stage: "consolidate" }, key);
    const job = await f.read(first);
    expect(job).toMatchObject({ state: "no-op", maintenance: { usage: { calls: 1 } } });
    await f.check(job, paused, "manual", "no-change");
    const complete = f.view();
    expect(complete.clock?.completed).toBe(iso(2 * day));
    expect(job).toMatchObject({
      batchId: expect.stringMatching(/^[a-f0-9]{64}$/),
      completedAt: iso(2 * day),
      lastSuccessfulAt: iso(2 * day),
    });
    expect(complete.consumed).toHaveLength(5);
    expect(await f.run({ stage: "consolidate" }, key)).toBe(first);
    await f.tick(2 * day + hour);
    const second = await f.mutate("runNow", ref(paused));
    if (second.outcome !== "admitted") throw new Error(JSON.stringify(second));
    await f.tick(2 * day + hour);
    const repeat = await f.read(second.occurrence.occurrenceId);
    expect(repeat.jobId).not.toBe(first);
    expect(repeat).toMatchObject({ state: "no-op", maintenance: { usage: { calls: 0, chargedTokens: 0 } } });
    expect(repeat).toMatchObject({ completedAt: null, lastSuccessfulAt: iso(2 * day) });
    await f.check(repeat, paused, "manual", "no-change");
    expect((await f.summary()).lastSuccessfulAt).toBe(iso(2 * day));
    expect(await f.jobs()).toHaveLength(2);
    expect(await f.plan()).toMatchObject({ intent: "paused", revision: paused.revision, nextAt: paused.nextAt });
    expect(f.model.batches).toHaveLength(1);
    expect(f.model.batches.flat().sort()).toEqual(f.model.extractions.flat().sort());
    expect(f.view()).toEqual(complete);
  },
  deadline,
);

test(
  "W08 T+23:59 waits, T+24:00 consumes five distinct roots once despite another scope, plan and clock rollback",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-time-"));
    await using f = await scenario(dir.path, { count: 5, other: true });
    const primary = await f.extract(f.ids.slice(0, 5));
    await f.extract(f.ids.slice(5));
    const enabled = await f.enable();
    f.zone("Asia/Taipei");
    const initial = f.view();
    expect(initial.consumed).toEqual([]);
    expect(await f.scheduled(day - minute, enabled)).toMatchObject({
      state: "no-op",
      maintenance: { reason: "waiting-time", attempt: 0, usage: { calls: 0 } },
    });
    expect(f.view()).toEqual(initial);
    expect(f.model.batches).toEqual([]);
    f.zone("America/Los_Angeles");
    expect(await f.scheduled(day, enabled)).toMatchObject({ state: "no-op", maintenance: { usage: { calls: 1 } } });
    const published = f.view();
    expect(published.clock).toEqual({ since: iso(0), completed: iso(day) });
    expect(published.consumed).toHaveLength(5);
    expect(f.view(otherScope)).toMatchObject({ clock: { since: iso(0) }, consumed: [] });
    expect(f.model.batches).toHaveLength(1);
    expect(f.model.batches.flat().sort()).toEqual(primary.sort());
    const user = await f.change("createUser", {
      actionId: "notes.knowledge.run",
      target: { kind: "knowledge-stage", id: "consolidate" },
      trigger: { kind: "interval", every: 60, unit: "seconds" },
      intent: "enabled",
      params: {},
    });
    expect(user.planId).not.toBe(enabled.planId);
    await f.tick(day - hour);
    await f.tick(day + minute);
    await f.tick(day + minute);
    const userPlan = PlanDetailSchema.parse(await f.call("automations.plans.read", { planId: user.planId }));
    const userResult = await f.read(userPlan.lastOccurrence!.occurrenceId);
    // Both scopes must wait. Atlas is cooling down and Boreal still has only one root.
    expect(userResult).toMatchObject({
      state: "no-op",
      maintenance: { reason: expect.stringMatching(/^waiting-(time|sessions)$/), usage: { calls: 0 } },
    });
    await f.check(userResult, user, "scheduled", "no-change");
    expect(userResult).toMatchObject({ lastSuccessfulAt: null, completedAt: null, batchId: null });
    expect(await f.jobs(user.planId)).toEqual([userResult]);
    const builtin = await f.jobs(enabled.planId);
    expect(builtin.length).toBeGreaterThan(1);
    expect(builtin.every((job) => job.planId === enabled.planId)).toBe(true);
    expect(builtin[0]).toMatchObject({ completedAt: null, lastSuccessfulAt: iso(day) });
    await expect(f.call("knowledge.jobs.read", { jobId: userResult.jobId, planId: enabled.planId })).rejects.toThrow(
      "NOT_FOUND",
    );
    await f.restart();
    expect(f.view()).toEqual(published);
    expect(f.model.batches).toHaveLength(1);
    expect(f.model.extractions.map((batch) => batch.length)).toEqual([2, 2, 1, 1]);
    expect((await f.summary()).lastSuccessfulAt).toBe(iso(day));
    expect(await f.jobs(user.planId)).toEqual([userResult]);
  },
  deadline,
);

test(
  "W08 four completed sessions plus a replay wait, the fifth empty extraction completes without model or page writes",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-roots-"));
    await using f = await scenario(dir.path, { count: 5, empty: true });
    await f.extract(f.ids.slice(0, 4));
    const enabled = await f.enable();
    const initial = f.view();
    expect(await f.scheduled(day, enabled)).toMatchObject({
      state: "no-op",
      maintenance: { reason: "waiting-sessions", attempt: 0, usage: { calls: 0 } },
    });
    expect(f.view()).toEqual(initial);
    await f.extract(f.ids.slice(4));
    const pages = f.view().pages;
    const complete = await f.scheduled(day + minute, enabled);
    expect(complete).toMatchObject({ state: "no-op", maintenance: { attempt: 1, usage: { calls: 0 } } });
    const published = f.view();
    expect(published.clock?.completed).toBe(iso(day + minute));
    expect(complete).toMatchObject({ completedAt: iso(day + minute), lastSuccessfulAt: iso(day + minute) });
    expect(published.consumed).toHaveLength(5);
    expect(published.pages).toEqual(pages);
    expect(await f.scheduled(2 * day + minute, enabled)).toMatchObject({
      state: "no-op",
      completedAt: null,
      lastSuccessfulAt: iso(day + minute),
      maintenance: { reason: "no-material", attempt: 0, usage: { calls: 0 } },
    });
    expect(f.view()).toEqual(published);
    expect(f.model.extractions.map((batch) => batch.length)).toEqual([4, 1]);
    expect(f.model.batches).toEqual([]);
  },
  deadline,
);

test.each([false, true])(
  "W08 daily budget after six resumes only the seventh after restart (late extraction %s)",
  async (late) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-budget-"));
    await using f = await scenario(dir.path, { count: late ? 8 : 7, budget: true });
    await f.extract(f.ids.slice(0, 4));
    await f.extract(f.ids.slice(4, 7));
    const frozenRefs = f.model.extractions.flat().sort();
    const { hits } = await f.call<KnowledgeCapabilityOutput<"knowledge.search">>("knowledge.search", {
      view: "memory",
      query: "*",
      scope: archiveScope,
      reviewOnly: true,
    });
    const candidate = hits.find((hit) => hit.trust.status === "candidate")!;
    const active = await f.call<KnowledgeCapabilityOutput<"memory.review">>(
      "memory.review",
      { ref: candidate.ref, expectedRevision: candidate.revision, action: "accept" },
      randomUUID(),
    );
    const readActive = () => f.call("knowledge.read", { ref: active.ref });
    expect(await readActive()).toMatchObject({ trust: { status: "active" } });
    const enabled = await f.enable();
    const initial = f.view();
    expect(Object.keys(initial.pages).length).toBeGreaterThan(0);
    const blocked = await f.scheduled(day, enabled);
    expect(blocked).toMatchObject({
      state: "blocked",
      batchId: expect.any(String),
      completedAt: null,
      lastSuccessfulAt: null,
      maintenance: {
        attempt: 0,
        reason: "daily-budget",
        retryAt: iso(2 * day),
        usage: { calls: 1, dailyLimit: 10_000 },
      },
    });
    const pending = f.view();
    expect(pending.staged).toHaveLength(1);
    expect(pending).toEqual({ ...initial, staged: pending.staged });
    expect(f.model.batches.map((batch) => batch.length)).toEqual([6]);
    await f.restart();
    expect(await f.read(blocked.jobId)).toEqual(blocked);
    if (late) await f.extract(f.ids.slice(7));
    const waiting = f.view();
    expect(waiting.consumed).toEqual([]);
    expect(waiting.clock).toEqual(initial.clock);
    expect(waiting.staged).toEqual(pending.staged);
    expect(await f.scheduled(2 * day - minute, enabled)).toMatchObject({
      state: "no-op",
      maintenance: { reason: "waiting-retry", usage: { calls: 0 } },
    });
    expect(f.view()).toEqual(waiting);
    expect(f.model.batches).toHaveLength(1);
    const resumed = await f.scheduled(2 * day, enabled);
    expect(resumed).toMatchObject({
      batchId: blocked.batchId,
      completedAt: iso(2 * day),
      lastSuccessfulAt: iso(2 * day),
    });
    expect(resumed).toMatchObject({
      state: "committed",
      maintenance: { attempt: 1, usage: { calls: 1, chargedTokens: 40 } },
    });
    expect(f.model.batches.map((batch) => batch.length)).toEqual([6, 1]);
    expect(f.model.batches.flat().sort()).toEqual(frozenRefs);
    const published = f.view();
    expect(published.staged).toEqual([]);
    expect(published.consumed).toHaveLength(7);
    expect(published.clock?.completed).toBe(iso(2 * day));
    expect(Object.keys(published.pages).some((file) => file.endsWith("/_index.md"))).toBe(true);
    await f.restart();
    expect(await f.read(resumed.jobId)).toEqual(resumed);
    expect(await readActive()).toMatchObject({ ref: active.ref, trust: { status: "active" } });
    await f.tick(2 * day + hour);
    expect(f.view()).toEqual(published);
    expect(f.model.batches).toHaveLength(2);
  },
  deadline,
);

test.each(["committed", "no-op", "dead-letter"] as const)(
  "W08 recover the same occurrence after losing the automation receipt immediately after publication (%s)",
  async (expected) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-receipt-"));
    await using f = await scenario(dir.path, { count: 5 });
    await f.extract(f.ids);
    const plan = await f.plan();
    if (expected === "committed") {
      const { hits } = await f.call<KnowledgeCapabilityOutput<"knowledge.search">>("knowledge.search", {
        view: "memory",
        query: "*",
        scope: archiveScope,
        reviewOnly: true,
      });
      const candidate = hits.find((hit) => hit.trust.status === "candidate")!;
      await f.call(
        "memory.review",
        { ref: candidate.ref, expectedRevision: candidate.revision, action: "accept" },
        randomUUID(),
      );
    }
    const original = AutomationCheckpoints.prototype.run;
    let interrupted: string | undefined;
    const failure = vi.spyOn(AutomationCheckpoints.prototype, "run").mockImplementation(function (
      this: AutomationCheckpoints,
      context,
      perform,
    ) {
      if (context.occurrence.plan.planId !== plan.planId || interrupted) return original.call(this, context, perform);
      return original.call(this, context, async () => {
        await perform();
        interrupted = context.occurrence.occurrenceId;
        throw new Error("fault between domain publication and automation acknowledgement");
      });
    });
    const failed = expected === "dead-letter";
    const id = await f.run({ stage: "consolidate", ...(failed && { budget: { maxTokens: 100 } }) });
    failure.mockRestore();
    expect(interrupted).toBe(id);
    expect(await f.detail(id)).toMatchObject({ occurrence: { phase: "dispatched", state: "unknown" }, effects: [] });
    const published = f.view();
    const completedAt = failed ? null : iso(0);
    expect(published.consumed).toHaveLength(failed ? 0 : 5);
    expect(published.clock?.completed ?? null).toBe(completedAt);
    const job = await f.read(id);
    expect(job).toMatchObject({ state: expected, maintenance: { usage: { calls: failed ? 0 : 1 } } });
    await f.restart();
    await f.tick(minute);
    expect(f.view()).toEqual(published);
    expect(f.model.batches).toHaveLength(failed ? 0 : 1);
    expect(await f.jobs()).toHaveLength(1);
    await f.check(job, plan, "manual", failed ? "failed" : expected === "no-op" ? "no-change" : "completed");
    expect(job).toMatchObject({ completedAt, lastSuccessfulAt: completedAt, batchId: expect.any(String) });
    expect((await f.summary()).lastSuccessfulAt).toBe(completedAt);
    await f.tick(2 * minute);
    expect((await f.detail(id)).effects).toHaveLength(1);
  },
  deadline,
);

test(
  "W08 an admitted checkpoint without a published result stays unknown even with an earlier success",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-unconfirmed-"));
    await using f = await scenario(dir.path, { count: 5 });
    await f.extract(f.ids);
    const previous = await f.run({ stage: "consolidate" });
    const before = f.view();
    expect(before.clock?.completed).toBe(iso(0));
    await f.tick(minute);
    const original = AutomationCheckpoints.prototype.run;
    const fault = vi.spyOn(AutomationCheckpoints.prototype, "run").mockImplementationOnce(function (
      this: AutomationCheckpoints,
      context,
    ) {
      return original.call(this, context, async () => {
        throw new Error("interrupted before publication");
      });
    });
    const id = await f.run({ stage: "consolidate" });
    fault.mockRestore();
    expect(id).not.toBe(previous);
    await f.restart();
    await f.tick(2 * minute);
    expect(await f.detail(id)).toMatchObject({ occurrence: { state: "unknown", phase: "dispatched" }, effects: [] });
    expect(await f.read(id)).toMatchObject({
      state: "retry",
      reason: "SOURCE_PENDING_RECONCILIATION",
      completedAt: null,
      batchId: null,
      lastSuccessfulAt: iso(0),
    });
    expect(f.view()).toEqual(before);
    expect(f.model.batches).toHaveLength(1);
  },
  deadline,
);

test(
  "W08 a source-limited archive consumes only that source and cannot advance the whole plan's success time",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-partial-"));
    await using f = await scenario(dir.path, { count: 5 });
    await f.extract(f.ids);
    const id = await f.run({ stage: "consolidate", sourceIds: f.ids.slice(0, 1), scope: archiveScope });
    const partial = await f.read(id);
    expect(partial).toMatchObject({
      batchId: expect.any(String),
      completedAt: null,
      lastSuccessfulAt: null,
      maintenance: { usage: { calls: 1 } },
    });
    expect(f.view().consumed).toHaveLength(1);
    expect(f.view().clock).toBeNull();
    expect((await f.summary()).lastSuccessfulAt).toBeNull();
    await f.tick(minute);
    const full = await f.read(await f.run({ stage: "consolidate" }));
    expect(full).toMatchObject({ completedAt: iso(minute), lastSuccessfulAt: iso(minute) });
    expect(full.batchId).not.toBe(partial.batchId);
    expect(f.view().consumed).toHaveLength(5);
    expect(f.model.batches.flat().sort()).toEqual(f.model.extractions.flat().sort());
  },
  deadline,
);
