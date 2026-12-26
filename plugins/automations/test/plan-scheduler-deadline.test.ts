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

test("提前唤醒后新建的计划仍由原定心跳领取，提交耗时不会挤出窗口", async () => {
  const env = await open();
  const early = await env.create(once(1700));
  try {
    const now = clock(env);
    await vi.advanceTimersByTimeAsync(1800);
    expect(await env.history(early.planId)).toMatchObject([{ state: "completed" }]);
    const trigger = once(1900);
    const later = await env.create(trigger, second);
    const writes = vi.spyOn(env.runtime.plans.database, "write");
    now.mockImplementation(() => new Date(Date.now() + (writes.mock.results[0]?.type === "return" ? 250 : 0)));
    const checkedAt: number[] = [];
    env.callbacks.preflight.mockImplementationOnce(async () => {
      checkedAt.push(Date.now() - baseTime);
      return { kind: "skipped", reason: "task-completed" };
    });
    await vi.advanceTimersByTimeAsync(199);
    expect(writes).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    // Wait through 2700 ms too. A shifted heartbeat would have recorded a missed occurrence by then.
    await vi.advanceTimersByTimeAsync(701);
    expect(await env.history(later.planId)).toMatchObject([
      { timing: { scheduledFor: trigger.at }, state: "skipped", reason: "task-completed" },
    ]);
    expect(checkedAt).toEqual([2000]);
    expect(vi.getTimerCount()).toBe(1);
    expect(env.failures).toEqual([]);
  } finally {
    env.runtime.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});

test("心跳延误多个周期只扫描一次，恢复后仍对齐原定节奏", async () => {
  const env = await open();
  const ticks = vi.spyOn(env.runtime, "tick");
  try {
    clock(env);
    // Simulate the first timer actually running at monotonic time 5250 instead of 1000.
    vi.spyOn(performance, "now").mockImplementation(() => Date.now() - baseTime + 4250);
    await vi.advanceTimersByTimeAsync(1749);
    expect(ticks).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(ticks).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);
    expect(env.failures).toEqual([]);
  } finally {
    env.runtime.stop();
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});

test("空闲时维持原心跳，近邻计划独立到期，慢动作不推迟下一跳", async () => {
  const env = await open();
  const early = await env.create(once(2150));
  const later = await env.create(once(2450), second);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  env.callbacks.execute.mockImplementationOnce(async (_input, { occurrence }) => {
    await held;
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
    release();
    await vi.advanceTimersByTimeAsync(549);
    expect(await env.history(early.planId)).toMatchObject([{ state: "completed" }]);
    expect(ticks).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(ticks).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(450);
    expect(ticks).toHaveBeenCalledTimes(5);
    expect(vi.getTimerCount()).toBe(1);
    env.runtime.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(ticks).toHaveBeenCalledTimes(5);
    expect(vi.getTimerCount()).toBe(0);
    expect(env.failures).toEqual([]);
  } finally {
    release();
    env.runtime.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});
