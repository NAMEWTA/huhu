import { randomUUID } from "node:crypto";
import { DOMAIN_AUTOMATION_ACTIONS, PlanMutationResultSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { durableIO } from "../../../tests/fixtures/durable-vault.js";
import { NotesExecutions, notesWriter } from "../src/engine/plan-scheduler-deadline.js";
import {
  admitted,
  baseTime,
  builtinAction,
  completedReceipt,
  directory,
  everyMinute,
  first,
  open,
  request,
  second,
} from "./plan-runtime-fixture.js";

const wiki = DOMAIN_AUTOMATION_ACTIONS.wiki;
const knowledge = DOMAIN_AUTOMATION_ACTIONS.knowledge;

test.each([
  { actionId: wiki, override: undefined, expected: 120_000, expire: false },
  { actionId: wiki, override: undefined, expected: 120_000, expire: true },
  { actionId: knowledge, override: undefined, expected: 30_000, expire: true },
  { actionId: knowledge, stage: "index", override: undefined, expected: 30_000, expire: true },
  { actionId: knowledge, stage: "consolidate", override: undefined, expected: 120_000, expire: false },
  { actionId: knowledge, stage: "consolidate", override: undefined, expected: 120_000, expire: true },
  { actionId: knowledge, stage: "consolidate", override: 4_000, expected: 4_000, expire: true },
  { actionId: wiki, override: 4_000, expected: 4_000, expire: true },
])(
  "execution (%#) of $actionId gets $expected ms with expiry $expire and independent preflight and inspection",
  durableIO,
  async ({ actionId, stage, override, expected, expire }) => {
    const target = stage ? { kind: "knowledge-stage", id: stage } : first;
    const env = await open(directory(), {
      builtinPluginId: "notes",
      action: {
        ...builtinAction,
        actionId,
        redeliver: "never",
        selectors: builtinAction.selectors.map((s) => ({ ...s, kind: target.kind })),
      },
      ...(override !== undefined && { actionTimeoutMs: override }),
    });
    if (stage)
      env.callbacks.verifyObject.mockImplementation((_, ref) =>
        ref.kind === target.kind && ref.id === target.id ? "allowed" : "not-owned",
      );
    const plan = await env.create(everyMinute, target);
    const occurrence = admitted(await env.run(request(plan)));
    const limits: number[] = [];
    const aborted: boolean[] = [];
    const standard = override ?? 30_000;
    const original = AbortSignal.timeout;
    const timers: { ms: number; timer: AbortController }[] = [];
    const deadline = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      if (ms !== standard && ms !== 120_000) return original(ms);
      const timer = new AbortController();
      timers.push({ ms, timer });
      return timer.signal;
    });
    try {
      env.callbacks.preflight.mockImplementationOnce(async () => {
        limits.push(timers.at(-1)!.ms);
        return { kind: "ready", safeSummary: "Ready" };
      });
      env.callbacks.execute.mockImplementationOnce(async (_, context) => {
        const current = timers.at(-1)!;
        limits.push(current.ms);
        // Let the scheduler attach its cancellation listener before a deadline expires.
        await new Promise<void>((resolve) => setImmediate(resolve));
        for (const { ms, timer } of timers) if (ms <= 50_000) timer.abort();
        aborted.push(context.signal.aborted);
        if (expire && current.ms > 50_000) {
          current.timer.abort();
          aborted.push(context.signal.aborted);
        }
        context.assertAdmissible();
        return completedReceipt(context.occurrence);
      });
      await env.tick();
      const outcome = (await env.detail(occurrence.occurrenceId)).occurrence;
      expect(outcome.operationRef).toBe(occurrence.operationRef);
      expect(limits).toEqual([standard, expected]);
      expect(aborted).toEqual(expected > 50_000 ? (expire ? [false, true] : [false]) : [true]);
      if (!expire) {
        expect(outcome.state).toBe("completed");
        expect(env.callbacks.inspect).not.toHaveBeenCalled();
      } else {
        expect(outcome).toMatchObject({ state: "unknown", reason: "delivery-unconfirmed" });
        env.callbacks.inspect.mockImplementationOnce(async () => {
          limits.push(timers.at(-1)!.ms);
          return { kind: "unknown", reason: "not-yet-visible" };
        });
        env.set(baseTime + 2000);
        await env.tick();
        expect(limits).toEqual([standard, expected, standard]);
        expect(env.callbacks.inspect).toHaveBeenCalledTimes(1);
        expect(env.callbacks.inspect.mock.calls[0]?.[0]).toBe(occurrence.operationRef);
        expect((await env.detail(occurrence.occurrenceId)).occurrence.operationRef).toBe(occurrence.operationRef);
      }
      expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
    } finally {
      deadline.mockRestore();
    }
  },
);

async function writingPlans() {
  const other = "notes.other";
  const env = await open(directory(), {
    action: { ...builtinAction, actionId: wiki, redeliver: "never" },
    builtinPluginId: "notes",
    actionIds: () => [wiki, knowledge, other],
    concurrency: 2,
  });
  for (const actionId of [knowledge, other]) {
    env.scoped.registerAction({ ...builtinAction, actionId }, env.callbacks);
  }
  const create = async (actionId: string, target = first) => {
    const result = PlanMutationResultSchema.parse(
      await env.call("createUser", {
        ...env.draft(everyMinute, target),
        actionId,
        intentId: randomUUID(),
      }),
    );
    if (result.outcome !== "completed") throw new Error(result.outcome);
    return admitted(await env.run(request(result.plan)));
  };
  return { env, create, other };
}

test(
  "a busy Wiki leaves knowledge jobs cancellable, lets an unrelated plan run and preserves the waiting intent",
  { timeout: 20_000 },
  async () => {
    const { env, create, other } = await writingPlans();
    const busy = await create(wiki);
    const waiting = await create(knowledge);
    const independent = await create(other);
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const executed: string[] = [];
    env.callbacks.execute.mockImplementation(async (_, { occurrence }) => {
      executed.push(occurrence.occurrenceId);
      if (occurrence.occurrenceId === busy.occurrenceId) await barrier;
      return completedReceipt(occurrence);
    });
    const read = async (id: string) => (await env.detail(id)).occurrence;
    const running = env.runtime.tick();
    try {
      await expect.poll(() => read(independent.occurrenceId), { timeout: 4000 }).toMatchObject({ state: "completed" });
      expect(await read(waiting.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed", actualAt: null });
      const cancelled = await create(knowledge, second);
      await env.tick();
      expect(await read(cancelled.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed" });
      expect(env.scoped.cancelOccurrence(cancelled.occurrenceId)).toBe(true);
      expect(await read(cancelled.occurrenceId)).toMatchObject({ state: "cancelled", reason: "source-cancelled" });
      expect(executed.sort()).toEqual([busy.occurrenceId, independent.occurrenceId].sort());
    } finally {
      release();
      await running;
    }
    await env.tick();
    expect(await read(waiting.occurrenceId)).toMatchObject({ state: "completed", operationRef: waiting.operationRef });
    expect(executed).toHaveLength(3);
    expect(executed[2]).toBe(waiting.occurrenceId);
    expect(env.callbacks.inspect).not.toHaveBeenCalled();
  },
);

test("同轮先到的索引不会挤掉 Wiki 的单心跳窗口，已派发回执仍可查", { timeout: 20_000 }, async () => {
  const skip = { kind: "skip" } as const;
  const grace = { kind: "latest-within-grace", graceMinutes: 60 } as const;
  const env = await open(directory(), {
    action: { ...builtinAction, actionId: wiki, missed: { allowed: [skip], default: skip } },
    builtinPluginId: "notes",
    actionIds: () => [wiki, knowledge],
  });
  env.scoped.registerAction(
    { ...builtinAction, actionId: knowledge, redeliver: "never", missed: { allowed: [grace], default: grace } },
    env.callbacks,
  );
  const once = (ms: number) => ({ kind: "once", at: new Date(baseTime + ms).toISOString() }) as const;
  const stage = async (ms: number, target: typeof first) => {
    const created = PlanMutationResultSchema.parse(
      await env.call("createUser", {
        ...env.draft(once(ms), target),
        actionId: knowledge,
        intentId: randomUUID(),
      }),
    );
    if (created.outcome !== "completed") throw new Error(created.outcome);
    return created.plan;
  };
  const earlier = await stage(120_000, first);
  const unknown = admitted(await env.run(request(earlier)));
  env.callbacks.execute.mockRejectedValueOnce(new Error("result not observed"));
  await env.tick();
  expect((await env.detail(unknown.occurrenceId)).occurrence.state).toBe("unknown");
  const indexing = await stage(59_900, second);
  const publishing = await env.create(once(60_000));
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  env.callbacks.execute.mockImplementation(async (_, { occurrence }) => {
    if (occurrence.plan.planId === publishing.planId) await barrier;
    return completedReceipt(occurrence);
  });
  env.set(baseTime + 60_000);
  const running = env.runtime.tick();
  try {
    await expect.poll(async () => (await env.history(publishing.planId))[0]?.state, { timeout: 4000 }).toBe("running");
    expect((await env.history(indexing.planId))[0]).toMatchObject({ phase: "claimed", state: "waiting" });
    expect(env.callbacks.inspect.mock.calls[0]?.[0]).toBe(unknown.operationRef);
    env.set(baseTime + 92_000);
    await env.tick();
    expect(env.callbacks.inspect).toHaveBeenCalledTimes(2);
    expect(env.callbacks.inspect.mock.calls[1]?.[0]).toBe(unknown.operationRef);
    expect((await env.history(indexing.planId))[0]?.state).toBe("waiting");
  } finally {
    release();
    await running;
  }
  await env.tick();
  expect((await env.history(publishing.planId))[0]?.state).toBe("completed");
  expect((await env.history(indexing.planId))[0]?.state).toBe("completed");
  expect(env.callbacks.execute.mock.calls.map(([, { occurrence }]) => occurrence.plan.planId)).toEqual([
    earlier.planId,
    publishing.planId,
    indexing.planId,
  ]);
});

test.each(["frozen", "state", "plan"])(
  "损坏的 Wiki 输入 %s 保持原号隔离，不占用后续索引的派发位",
  { timeout: 20_000 },
  async (damage) => {
    const env = await open(directory(), {
      action: { ...builtinAction, actionId: wiki },
      builtinPluginId: "notes",
      actionIds: () => [wiki, knowledge],
    });
    env.scoped.registerAction({ ...builtinAction, actionId: knowledge }, env.callbacks);
    const broken = admitted(await env.run(request(await env.create())));
    const result = PlanMutationResultSchema.parse(
      await env.call("createUser", {
        ...env.draft(everyMinute, second),
        actionId: knowledge,
        intentId: randomUUID(),
      }),
    );
    if (result.outcome !== "completed") throw new Error(result.outcome);
    const healthy = admitted(await env.run(request(result.plan)));
    const db = env.runtime.plans.database;
    const sql =
      damage === "plan"
        ? "UPDATE plans SET payload='{}' WHERE plan_id=(SELECT plan_id FROM occurrences WHERE occurrence_id=?)"
        : damage === "state"
          ? "UPDATE occurrences SET payload=json_set(payload,'$.state','cancelled','$.reason','source-cancelled') WHERE occurrence_id=?"
          : "UPDATE occurrences SET frozen_input=json_set(frozen_input,'$.target.id','mismatch') WHERE occurrence_id=?";
    db.write((conn) => conn.prepare(sql).run(broken.occurrenceId));
    await env.runtime.tick();
    expect(env.failures).toContainEqual(expect.objectContaining({ occurrenceId: broken.occurrenceId }));
    expect(env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence.occurrenceId)).toEqual([
      healthy.occurrenceId,
    ]);
    expect(
      db.read(
        (conn) => conn.prepare("SELECT state FROM occurrences WHERE occurrence_id=?").get(broken.occurrenceId)?.state,
      ),
    ).toBe("waiting");
    expect((await env.detail(healthy.occurrenceId)).occurrence.state).toBe("completed");
  },
);

test("Wiki 超时后的收尾只占用原写入队列，原号回查和无关计划继续推进", { timeout: 20_000 }, async () => {
  const { env, create, other } = await writingPlans();
  const blocked = await create(wiki);
  const controller = new AbortController();
  const original = AbortSignal.timeout;
  const deadline = vi
    .spyOn(AbortSignal, "timeout")
    .mockImplementation((ms) => (ms === 120_000 ? controller.signal : original(ms)));
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const executed = () => env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence.operationRef);
  env.callbacks.execute.mockImplementationOnce(async (_input, ctx) => {
    await new Promise<void>((resolve) => setImmediate(resolve));
    controller.abort();
    // The domain must finish an in-progress durable receipt even after cancellation.
    await barrier;
    ctx.signal.throwIfAborted();
    return completedReceipt(ctx.occurrence);
  });
  const read = async (id: string) => (await env.detail(id)).occurrence;
  try {
    await env.tick();
    expect(await read(blocked.occurrenceId)).toMatchObject({
      state: "unknown",
      phase: "dispatched",
      operationRef: blocked.operationRef,
    });
    const waiting = await create(knowledge);
    const cancelled = await create(knowledge, second);
    const independent = await create(other);
    env.set(baseTime + 2_000);
    await env.tick();
    expect(await read(waiting.occurrenceId)).toMatchObject({
      state: "waiting",
      phase: "claimed",
      actualAt: null,
      operationRef: waiting.operationRef,
    });
    expect(env.scoped.cancelOccurrence(cancelled.occurrenceId)).toBe(true);
    expect(await read(cancelled.occurrenceId)).toMatchObject({ state: "cancelled" });
    expect(await read(independent.occurrenceId)).toMatchObject({ state: "completed" });
    expect(env.callbacks.inspect.mock.calls[0]?.[0]).toBe(blocked.operationRef);
    expect(executed()).toEqual([blocked.operationRef, independent.operationRef]);
    release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    env.set(baseTime + 4_000);
    await env.tick();
    expect(await read(blocked.occurrenceId)).toMatchObject({ state: "unknown", operationRef: blocked.operationRef });
    expect(env.callbacks.inspect.mock.calls.map(([ref]) => ref)).toEqual([blocked.operationRef, blocked.operationRef]);
    expect(await read(waiting.occurrenceId)).toMatchObject({ state: "completed", operationRef: waiting.operationRef });
    expect(executed()).toEqual([blocked.operationRef, independent.operationRef, waiting.operationRef]);
  } finally {
    release();
    deadline.mockRestore();
  }
});

test("Wiki 写入占用按登记实例计数，重新登记不继承旧操作", { timeout: 20_000 }, async () => {
  const { env } = await writingPlans();
  const writes = new NotesExecutions();
  const action = env.runtime.plans.registry.getAction(knowledge)!;
  const target = { kind: "knowledge-stage", id: "consolidate" };
  expect(notesWriter(action, target)).toBe(action.signal);
  expect(notesWriter({ ...action, pluginId: "fixture" }, target)).toBeUndefined();
  expect(notesWriter({ ...action, origin: "external" }, target)).toBeUndefined();
  expect(notesWriter(action, { ...target, kind: "unrelated" })).toBeUndefined();
  expect(notesWriter(action, { ...target, id: "index" })).toBeUndefined();
  const current = () => env.runtime.plans.registry.getAction(wiki)!;
  const hold = () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    writes.track(current(), gate, first);
    return async () => {
      release();
      await gate;
    };
  };
  const old = current().signal;
  const previous = hold();
  expect(writes.has(old)).toBe(true);
  await env.manager.disable(env.source.id);
  expect(old.aborted).toBe(true);
  expect(await env.manager.enable(env.source.id)).toBe("active");
  await vi.waitFor(() => expect(current()).toBeDefined());
  const next = current().signal;
  expect(next).not.toBe(old);
  expect(writes.has(next)).toBe(false);
  const a = hold();
  const b = hold();
  await previous();
  expect(writes.has(old)).toBe(false);
  expect(writes.has(next)).toBe(true);
  await b();
  expect(writes.has(next)).toBe(true);
  await a();
  expect(writes.has(next)).toBe(false);
});

async function scheduledKnowledge() {
  const other = "notes.other";
  const env = await open(directory(), {
    action: {
      ...builtinAction,
      actionId: knowledge,
      selectors: builtinAction.selectors.map((s) => ({ ...s, kind: "knowledge-stage" })),
      redeliver: "never",
    },
    builtinPluginId: "notes",
    actionIds: () => [knowledge, other, wiki],
    concurrency: 2,
  });
  env.callbacks.verifyObject.mockImplementation((_, target) =>
    target.kind === "knowledge-stage" || target.id === first.id ? "allowed" : "not-owned",
  );
  env.scoped.registerAction({ ...builtinAction, actionId: other }, env.callbacks);
  return { env, other };
}

test.each([false, true])(
  "整理在同轮和后续心跳均保留原索引意图，无关计划仍可执行，先调度 Wiki %s",
  { timeout: 30_000 },
  async (withWiki) => {
    const { env, other } = await scheduledKnowledge();
    const stage = async (id: string) =>
      admitted(await env.run(request(await env.create(everyMinute, { kind: "knowledge-stage", id }))));
    const busy = await stage("consolidate");
    const index = await stage("index");
    const create = async (actionId: string) => {
      const result = PlanMutationResultSchema.parse(
        await env.call("createUser", {
          ...env.draft(everyMinute),
          actionId,
          intentId: randomUUID(),
        }),
      );
      if (result.outcome !== "completed") throw new Error(result.outcome);
      return admitted(await env.run(request(result.plan)));
    };
    if (withWiki) env.scoped.registerAction({ ...builtinAction, actionId: wiki }, env.callbacks);
    const publishing = withWiki ? await create(wiki) : undefined;
    const separate = await create(other);
    let firstWave = withWiki;
    let started = false;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    env.callbacks.execute.mockImplementation(async (_, { occurrence }) => {
      if (occurrence.occurrenceId === busy.occurrenceId) {
        started = true;
        if (!firstWave) await barrier;
      }
      return completedReceipt(occurrence);
    });
    const read = async (id: string) => (await env.detail(id)).occurrence;
    if (publishing) {
      await env.tick();
      expect(await read(publishing.occurrenceId)).toMatchObject({ state: "completed" });
      expect(await read(separate.occurrenceId)).toMatchObject({ state: "completed" });
      for (const job of [index, busy]) {
        expect(await read(job.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed", actualAt: null });
      }
    }
    firstWave = false;
    const running = env.runtime.tick();
    try {
      await expect.poll(() => started, { timeout: 4000 }).toBe(true);
      expect(await read(index.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed", actualAt: null });
      await expect.poll(() => read(separate.occurrenceId), { timeout: 4000 }).toMatchObject({ state: "completed" });
      await env.tick();
      expect(await read(index.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed", actualAt: null });
    } finally {
      release();
      await running;
    }
    await env.tick();
    expect(await read(index.occurrenceId)).toMatchObject({ state: "completed", operationRef: index.operationRef });
    expect(
      env.callbacks.execute.mock.calls.filter(([, ctx]) => ctx.occurrence.operationRef === index.operationRef),
    ).toHaveLength(1);
  },
);

test("每秒整理仍按领取顺序让更早的索引执行，跨心跳不换号或重复", { timeout: 30_000 }, async () => {
  const { env } = await scheduledKnowledge();
  const target = (id: string) => ({ kind: "knowledge-stage", id });
  const recurring = await env.create({ kind: "interval", every: 1, unit: "seconds" }, target("consolidate"));
  const earlier = admitted(await env.run(request(await env.create(everyMinute, target("index")))));
  for (let tick = 1; tick <= 3; tick++) {
    env.set(baseTime + 1_000 * tick);
    await env.tick();
  }
  const executed = env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence);
  expect(executed[0]?.operationRef).toBe(earlier.operationRef);
  expect(executed.filter((entry) => entry.operationRef === earlier.operationRef)).toHaveLength(1);
  expect(executed.some((entry) => entry.plan.planId === recurring.planId)).toBe(true);
  expect((await env.detail(earlier.occurrenceId)).occurrence).toMatchObject({
    state: "completed",
    operationRef: earlier.operationRef,
  });
});

test.each(["preflight", "execution"])("整理 %s 失败后，提取只等待原任务收尾", { timeout: 30_000 }, async (phase) => {
  const { env } = await scheduledKnowledge();
  const stage = async (id: string) =>
    admitted(await env.run(request(await env.create(everyMinute, { kind: "knowledge-stage", id }))));
  const busy = await stage("consolidate");
  const waiting = await stage("extract");
  const read = async (id: string) => (await env.detail(id)).occurrence;
  const controller = new AbortController();
  const original = AbortSignal.timeout;
  const deadline = vi
    .spyOn(AbortSignal, "timeout")
    .mockImplementation((ms) => (ms === 120_000 ? controller.signal : original(ms)));
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  if (phase === "preflight") {
    env.callbacks.preflight.mockRejectedValueOnce(new Error("unavailable"));
  } else {
    env.callbacks.execute.mockImplementationOnce(async (_, ctx) => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      controller.abort();
      await barrier;
      ctx.signal.throwIfAborted();
      return completedReceipt(ctx.occurrence);
    });
  }
  try {
    await env.tick();
    if (phase === "execution") {
      expect(await read(busy.occurrenceId)).toMatchObject({
        state: "unknown",
        phase: "dispatched",
        operationRef: busy.operationRef,
      });
      await env.tick();
    } else {
      expect(await read(busy.occurrenceId)).toMatchObject({ state: "failed", reason: "preflight-unavailable" });
    }
    expect(await read(waiting.occurrenceId)).toMatchObject({ state: "waiting", phase: "claimed", actualAt: null });
  } finally {
    release();
    deadline.mockRestore();
  }
  await new Promise<void>((resolve) => setImmediate(resolve));
  await env.tick();
  expect(await read(waiting.occurrenceId)).toMatchObject({ state: "completed", operationRef: waiting.operationRef });
  expect(env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence.operationRef)).toEqual(
    phase === "execution" ? [busy.operationRef, waiting.operationRef] : [waiting.operationRef],
  );
});

test(
  "每秒 Wiki 保留首次窗口，下一次空闲必须归还同一个索引，随后 Wiki 仍按原计划运行",
  { timeout: 30_000 },
  async () => {
    const { env } = await scheduledKnowledge();
    const skip = { kind: "skip" } as const;
    env.scoped.registerAction(
      {
        ...builtinAction,
        actionId: wiki,
        missed: { allowed: [skip], default: skip },
        overlap: "skip",
        redeliver: "never",
      },
      env.callbacks,
    );
    const result = PlanMutationResultSchema.parse(
      await env.call("createUser", {
        ...env.draft({ kind: "interval", every: 1, unit: "seconds" }),
        actionId: wiki,
        intentId: randomUUID(),
      }),
    );
    if (result.outcome !== "completed") throw new Error(result.outcome);
    const earlier = admitted(
      await env.run(request(await env.create(everyMinute, { kind: "knowledge-stage", id: "index" }))),
    );
    const executed = () => env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence);
    env.set(baseTime + 1_000);
    await env.tick();
    expect(executed().map((entry) => entry.plan.planId)).toEqual([result.plan.planId]);
    expect((await env.detail(earlier.occurrenceId)).occurrence).toMatchObject({
      state: "waiting",
      phase: "claimed",
      actualAt: null,
    });
    env.set(baseTime + 2_000);
    await env.tick();
    expect(executed().map((entry) => entry.plan.planId)).toEqual([result.plan.planId, earlier.plan.planId]);
    expect(executed()[1]?.operationRef).toBe(earlier.operationRef);
    expect((await env.detail(earlier.occurrenceId)).occurrence).toMatchObject({
      state: "completed",
      operationRef: earlier.operationRef,
    });
    for (const delay of [3000, 4000]) {
      env.set(baseTime + delay);
      await env.tick();
    }
    expect(executed().filter((entry) => entry.operationRef === earlier.operationRef)).toHaveLength(1);
    expect(
      executed()
        .slice(2)
        .some((entry) => entry.plan.planId === result.plan.planId),
    ).toBe(true);
  },
);

test("Wiki 运行中到达的索引不能被后续 Wiki 连续补位，回读保留原号", { timeout: 30_000 }, async () => {
  const { env, create } = await writingPlans();
  const active = await create(wiki);
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  env.callbacks.execute.mockImplementationOnce(async (_, ctx) => {
    await barrier;
    return completedReceipt(ctx.occurrence);
  });
  const executed = () => env.callbacks.execute.mock.calls.map(([, ctx]) => ctx.occurrence.operationRef);
  const running = env.runtime.tick();
  try {
    await expect.poll(executed, { timeout: 4000 }).toEqual([active.operationRef]);
    const queued = await create(knowledge);
    const newer = await create(wiki, second);
    await env.tick();
    expect(executed()).toEqual([active.operationRef]);
    for (const job of [queued, newer]) {
      expect((await env.detail(job.occurrenceId)).occurrence).toMatchObject({
        state: "waiting",
        phase: "claimed",
        actualAt: null,
      });
    }
    release();
    await running;
    await env.tick();
    expect(executed()).toEqual([active.operationRef, queued.operationRef]);
    await env.tick();
    expect(executed()).toEqual([active.operationRef, queued.operationRef, newer.operationRef]);
  } finally {
    release();
    await running;
  }
});
