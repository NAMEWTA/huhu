import { mkdtemp, rm } from "node:fs/promises";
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
  const advance = () => { time.current += 1500; };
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
  const open = () => new ObservationPlans(new VaultFiles(root), { vaultId: "vault", machineId: "engine-device" }, rules, () => deliveries, observe, () => new Date(time.current), () => undefined, () => enabled);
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
    } finally { await restored.close(); }
  } finally { await store.close(); await rm(root, { recursive: true, force: true }); }
});
