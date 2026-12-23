import type { Occurrence, Plan } from "@huhu/contracts";
import { automationDigest } from "../src/engine/plan-journal.js";
import { getPlan, insertPlan } from "../src/engine/plan-records.js";
import { baseTime, first, minute, open } from "./plan-runtime-fixture.js";

export type Runtime = Awaited<ReturnType<typeof open>>;
export const seed = 241209;
export const instant = (ms: number) => new Date(ms).toISOString();
export const dueTime = baseTime + minute;
export const planId = (index: number) => "p-" + String(index).padStart(6, "0");
export const occurrenceId = (index: number) => "o-" + String(index).padStart(8, "0");
export const pendingPlan = 2;
export const pendingIndex = (size: number) => (pendingPlan - (seed % size) + size) % size;

export async function seedPlans(env: Runtime, size: number) {
  const sample = await env.create({ kind: "once", at: instant(dueTime) });
  return env.runtime.plans.database.write((db) => {
    const original = getPlan(db, sample.planId)!.plan;
    if (original.managementKind !== "user") throw new Error("Expected a user plan");
    db.exec("DELETE FROM intents; DELETE FROM plans");
    const plans: Plan[] = [];
    for (let index = 0; index < size; index++) {
      // One active source and one suspended source with a persisted action snapshot.
      const plugin = index % 2 === 0 ? "fixture" : "offline";
      const actionId = plugin + ".record";
      const paused = index % 4 === 0 && index !== 0;
      const at = instant(index === 0 || index === pendingPlan ? dueTime : dueTime + 86_400_000);
      const plan: Plan = {
        ...original,
        planId: planId(index),
        revision: "revision-" + index,
        source: { plugin, object: first },
        actionId,
        actionSnapshot: { ...original.actionSnapshot, actionId, pluginId: plugin },
        trigger: { kind: "once", at },
        intent: paused ? "paused" : "enabled",
      };
      const nextAt = paused || index === pendingPlan ? null : at;
      insertPlan(db, {
        plan,
        nextAt,
        slotKey: nextAt,
        scheduleZone: null,
        suspended: false,
        state: paused ? "paused" : nextAt ? "scheduled" : "finished",
      });
      plans.push(plan);
    }
    return plans;
  });
}

export function seedHistory(env: Runtime, plans: Plan[], total: number) {
  // Row ordinal determines the time and tie-break ID. Descending ordinal is an independent paging oracle.
  const idsByPlan = new Map<string, string[]>();
  const ids: string[] = [];
  env.runtime.plans.database.write((db) => {
    const statement = db.prepare(`INSERT INTO occurrences
      (occurrence_id, plan_id, revision, slot_key, at, phase, state, operation_ref, frozen_input, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const frozen = { owner: plans[0]!.owner, target: first, params: {}, commandRevision: null };
    const frozenInput = JSON.stringify(frozen);
    const frozenInputRef = automationDigest(frozen);
    for (let i = 0; i < total; i++) {
      const plan = plans[(i + seed) % plans.length]!;
      const pending = i === pendingIndex(plans.length);
      const at = instant(pending ? dueTime : baseTime - total * 1000 + Math.floor(i / 8) * 1000);
      const id = occurrenceId(i);
      const row: Occurrence = {
        occurrenceId: id,
        plan: { planId: plan.planId, revision: plan.revision },
        actionVersion: plan.actionSnapshot.version,
        definitionVersion: null,
        timing: { trigger: "scheduled", slotKey: id, scheduledFor: at },
        effectiveZone: "UTC",
        createdBy: [plan.createdBy[0], "scheduler", "automations"],
        phase: "claimed",
        state: pending ? "waiting" : i % 3 === 0 ? "missed" : "skipped",
        reason: pending ? null : "fixture-history",
        operationRef: "operation-" + id,
        actualAt: null,
        frozenInputRef,
      };
      statement.run(
        id,
        plan.planId,
        plan.revision,
        id,
        at,
        row.phase,
        row.state,
        row.operationRef,
        frozenInput,
        JSON.stringify(row),
      );
      const perPlan = idsByPlan.get(plan.planId) ?? [];
      perPlan.push(id);
      idsByPlan.set(plan.planId, perPlan);
      ids.push(id);
    }
  });
  const newest = occurrenceId(pendingIndex(plans.length));
  function sorted(list: string[]) {
    const rest = list.filter((id) => id !== newest).reverse();
    return list.includes(newest) ? [newest, ...rest] : rest;
  }
  return { global: sorted(ids), single: sorted(idsByPlan.get(planId(pendingPlan))!) };
}
