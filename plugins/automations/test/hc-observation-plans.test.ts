import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { HcObservationTarget } from "@huhu/contracts";
import { VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { ObservationPlans, type ObservationStatus } from "../src/engine/observations.js";
import { planReminderOccurrenceId, type ReminderDeliveries } from "../src/engine/reminder-deliveries.js";

const signal = new AbortController().signal;
const box: HcObservationTarget = { kind: "hc-session", id: "same-view-id", machineId: "box-id", coreId: "hub", processGeneration: "box-generation" };
const lab: HcObservationTarget = { ...box, machineId: "lab-id", processGeneration: "lab-generation" };
const intent = (x: number) => `99a8f41b-b5e3-45da-89f9-00000000000${x}`;

test("HC observation retargets later occurrences, pauses, and stays deleted after restart", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-hc-observation-"));
  const time = { current: Date.parse("2026-11-30T10:00:00Z") };
  const advance = () => {
    time.current += 1500;
  };
  const pending = new Map<string, { occurrenceId: string; state: "completed"; acceptedAt: string }>();
  function occurrenceId(planId: string, revision: string, scheduledFor: string) {
    return planReminderOccurrenceId({ planId, revision, scheduledFor });
  }
  const deliveries = {
    readPlanOccurrence: (id: string) => pending.get(id),
    async activatePlanReminder(input: { planId: string; revision: string; scheduledFor: string }) {
      const id = occurrenceId(input.planId, input.revision, input.scheduledFor);
      pending.set(id, { occurrenceId: id, state: "completed", acceptedAt: new Date(time.current).toISOString() });
    },
  } as unknown as ReminderDeliveries;
  let status: ObservationStatus = "running";
  let enabled = true;
  const observe = vi.fn(async (_target: unknown) => status);
  const rules = { withRuleConfiguration: <T>(fn: () => T | Promise<T>): Promise<T> => Promise.resolve(fn()) };
  const open = () =>
    new ObservationPlans(
      new VaultFiles(root),
      { vaultId: "vault", machineId: "engine-device" },
      rules,
      () => deliveries,
      observe,
      () => new Date(time.current),
      () => undefined,
      () => enabled,
    );
  const setting = { title: "远端状态", target: box, everySeconds: 1, condition: { kind: "change" as const }, repeat: false, stopAtTerminal: false, effect: "notification" as const };
  const store = open();
  try {
    const created = await store.create({ ...setting, intentId: intent(1) }, signal);
    await store.tick();
    expect(observe).toHaveBeenLastCalledWith(box, expect.any(AbortSignal));
    advance();
    status = "waiting_input";
    await store.tick();
    const old = store.read(created.planId)!.lastOccurrence!;
    expect(pending.has(old.occurrenceId)).toBe(true);
    const updated = await store.update({ ...setting, target: lab, intentId: intent(2), planId: created.planId, expectedRevision: created.revision }, signal);
    expect(updated.lastOccurrence?.occurrenceId).toBe(old.occurrenceId);
    advance();
    await store.tick();
    expect(observe).toHaveBeenLastCalledWith(lab, expect.any(AbortSignal));
    enabled = false;
    advance();
    observe.mockClear();
    await store.tick();
    expect(observe).not.toHaveBeenCalled();
    expect(store.read(updated.planId)?.availability).toMatchObject({ state: "blocked" });
    enabled = true;
    const paused = await store.change({ change: "set-intent", intent: "paused", intentId: intent(3), planId: updated.planId, expectedRevision: updated.revision }, signal);
    await store.tick();
    expect(observe).not.toHaveBeenCalled();
    await store.change({ change: "delete", intentId: intent(4), planId: paused.planId, expectedRevision: paused.revision }, signal);
    await store.close();
    const restored = open();
    try {
      await restored.tick();
      expect(restored.list()).toEqual([]);
      expect(restored.configuration(paused.planId)).toBeNull();
      expect(observe).not.toHaveBeenCalled();
      expect(pending.has(old.occurrenceId)).toBe(true);
    } finally {
      await restored.close();
    }
  } finally {
    await store.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("已退役的会话目标保留计划并要求重建，其他观察继续执行", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-observation-cutover-"));
  const files = new VaultFiles(root);
  const now = () => new Date("2026-11-30T10:00:00Z");
  const observe = vi.fn(async (_target: unknown): Promise<ObservationStatus> => "running");
  const deliveries = { readPlanOccurrence: () => undefined } as unknown as ReminderDeliveries;
  const rules = { withRuleConfiguration: async <T>(fn: () => T | Promise<T>) => fn() };
  const store = new ObservationPlans(
    files,
    { vaultId: "vault", machineId: "device" },
    rules,
    () => deliveries,
    observe,
    now,
    () => undefined,
  );
  const file = files.abs("automations/observation-plans.json");
  try {
    const retired = {
      planId: "observation-retired",
      revision: "old-revision",
      title: "原会话观察",
      target: { kind: "agent-session", id: "old-session", originalBinding: "preserve" },
      everySeconds: 1,
      condition: { kind: "change" },
      repeat: false,
      stopAtTerminal: false,
      effect: "notification",
      createdAt: now().toISOString(),
      updatedAt: now().toISOString(),
      nextAt: now().toISOString(),
      intent: "enabled",
      stopped: false,
      machineId: "device",
      status: null,
      since: null,
      alerted: false,
      lastOccurrenceId: null,
    };
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify([retired]));
    const setting = { title: "现有 HC 会话", target: box, everySeconds: 1, condition: { kind: "change" as const }, repeat: false, stopAtTerminal: false, effect: "notification" as const };
    await store.create({ ...setting, intentId: intent(1) }, signal);
    await store.tick();
    expect(observe).toHaveBeenCalledExactlyOnceWith(box, expect.any(AbortSignal));
    expect(store.read(retired.planId)).toMatchObject({ availability: { state: "blocked", reason: "target-unavailable", detail: expect.stringContaining("重新创建") }, nextAt: null });
    expect(store.configuration(retired.planId)).toBeNull();
    await expect(store.change({ change: "set-intent", intent: "enabled", intentId: intent(2), planId: retired.planId, expectedRevision: retired.revision }, signal)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(JSON.parse(await readFile(file, "utf8"))[0]).toEqual(retired);
  } finally {
    await store.close();
    await rm(root, { recursive: true, force: true });
  }
});
