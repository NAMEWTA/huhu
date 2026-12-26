import { type PlanMissedPolicy, type PlanSchedule } from "@huhu/contracts";
import { planSlotsAfter, slotDueAt, type PlanSlot } from "./clock.js";

type MissedSelection = { slots: PlanSlot[]; missed: boolean };
export function windowMs(policy: PlanMissedPolicy, heartbeatMs: number): number {
  if (policy.kind === "skip") return heartbeatMs;
  return (policy.kind === "latest-within-grace" ? policy.graceMinutes : policy.windowMinutes) * 60_000;
}

export function selectSlots(
  schedule: PlanSchedule,
  cursor: PlanSlot,
  zone: string,
  now: number,
  policy: PlanMissedPolicy,
  heartbeatMs: number,
  allowedAfter: number,
): MissedSelection {
  const first = slotDueAt(cursor.scheduledFor);
  const floor = Math.max(first, now - windowMs(policy, heartbeatMs), allowedAfter + 1);
  if (floor > now) return { slots: [], missed: first > allowedAfter };
  const inWindow = function* (from: number) {
    for (const slot of planSlotsAfter(schedule, zone, new Date(from - 1))) {
      if (slotDueAt(slot.scheduledFor) > now) break;
      yield slot;
    }
  };
  if (policy.kind === "bounded-window") {
    const slots: PlanSlot[] = [];
    for (const slot of inWindow(floor)) {
      if (slots.length === policy.limit) break;
      slots.push(slot);
    }
    return { slots, missed: first < floor && first > allowedAfter };
  }
  // Search the newest window first so a long offline interval does not enumerate old slots.
  for (let width = 1_000; ; width *= 2) {
    const from = Math.max(floor, now - width);
    let latest: PlanSlot | undefined;
    for (const slot of inWindow(from)) latest = slot;
    if (latest) return { slots: [latest], missed: first > allowedAfter && latest.slotKey !== cursor.slotKey };
    if (from === floor) return { slots: [], missed: first > allowedAfter };
  }
}
