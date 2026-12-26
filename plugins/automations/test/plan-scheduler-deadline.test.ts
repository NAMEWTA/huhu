import { expect, test, vi } from "vitest";
import { baseTime, completedReceipt, open, second } from "./plan-runtime-fixture.js";

const once = (ms: number) => ({ kind: "once", at: new Date(baseTime + ms).toISOString() }) as const;

function clock(env: Awaited<ReturnType<typeof open>>) {
  // Advance only the scheduler's clock and timers. Creation and all claims use the actual SQLite store.
  vi.useFakeTimers({
    now: baseTime,
    toFake: ["Date", "performance", "setInterval", "clearInterval", "setTimeout", "clearTimeout"],
  });
  const now = vi.spyOn(env.runtime.plans, "now").mockImplementation(() => new Date());
  env.runtime.start();
  env.runtime.start();
  return now;
}

test.each([250, 1001])("单心跳提前领取临近计划，提交消耗 %i ms 后仍按原窗口复核", async (cost) => {
  const env = await open();
  const trigger = once(1100);
  const plan = await env.create(trigger);
  env.callbacks.preflight.mockResolvedValue({ kind: "skipped", reason: "task-completed" });
  const writes = vi.spyOn(env.runtime.plans.database, "write");
  try {
    const now = clock(env);
    // Charge the simulated latency only once the first real claim transaction has returned.
    now.mockImplementation(() => new Date(Date.now() + (writes.mock.results[0]?.type === "return" ? cost : 0)));
    await vi.advanceTimersByTimeAsync(1099);
    expect(writes).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(901);
    const withinWindow = cost === 250;
    expect(await env.history(plan.planId)).toMatchObject([
      {
        timing: { trigger: "scheduled", scheduledFor: trigger.at },
        state: withinWindow ? "skipped" : "missed",
        reason: withinWindow ? "task-completed" : "outside-schedule-window",
      },
    ]);
    expect(env.callbacks.preflight).toHaveBeenCalledTimes(withinWindow ? 1 : 0);
    expect(env.callbacks.execute).not.toHaveBeenCalled();
    expect(env.failures).toEqual([]);
  } finally {
    env.runtime.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

test("空闲时维持原心跳，近邻计划独立到期，慢动作不推迟下一跳", async () => {
  const env = await open();
  const early = await env.create(once(2150));
  const later = await env.create(once(2450), second);
  const held = Promise.withResolvers<void>();
  env.callbacks.execute.mockImplementationOnce(async (_input, { occurrence }) => {
    await held.promise;
    return completedReceipt(occurrence);
  });
  const ticks = vi.spyOn(env.runtime, "tick");
  try {
    clock(env);
    await vi.advanceTimersByTimeAsync(2149);
    expect(ticks).toHaveBeenCalledTimes(2);
    expect(env.callbacks.execute).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(env.callbacks.execute.mock.calls[0]?.[1].occurrence.plan.planId).toBe(early.planId);
    await vi.advanceTimersByTimeAsync(299);
    expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await env.history(later.planId)).toMatchObject([{ state: "completed" }]);
    expect(env.callbacks.execute).toHaveBeenCalledTimes(2);
    held.resolve();
    await vi.advanceTimersByTimeAsync(999);
    expect(await env.history(early.planId)).toMatchObject([{ state: "completed" }]);
    expect(ticks).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(1);
    env.runtime.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(ticks).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
    expect(env.failures).toEqual([]);
  } finally {
    held.resolve();
    env.runtime.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});
