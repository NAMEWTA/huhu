import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from "node:sqlite";
import {
  AutomationExecutionReceiptSchema,
  AutomationObjectRefSchema,
  EffectSchema,
  OccurrenceSchema,
  PlanOwnerSchema,
  PlanParamsSchema,
  type AutomationExecutionReceipt,
  type Effect,
  type Occurrence,
  type Plan,
  type PlanDefaults,
  type PlanPrincipal,
} from "@huhu/contracts";
import { canonicalJson } from "@huhu/kernel";
import { z } from "zod";
import { slotDueAt } from "./clock.js";
import { planDisplayTitle } from "./plan-title.js";
import type { CurrentPlanSources } from "./plan-records.js";

const frozenSchema = z.strictObject({
  target: AutomationObjectRefSchema,
  params: PlanParamsSchema,
  owner: PlanOwnerSchema,
  commandRevision: z.string().min(1).nullable(),
  wake: z.literal(true).optional(),
});
type FrozenInput = z.infer<typeof frozenSchema>;
export type JournalEntry = { occurrence: Occurrence; frozen: FrozenInput };
type PendingScope = { instance: string; machine: string; actionIds: readonly string[] };
export const automationDigest = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex");
const pending = "state IN ('waiting', 'running', 'unknown')";

export function decodeJournalEntry(row: Record<string, SQLOutputValue>): JournalEntry {
  const occurrence = OccurrenceSchema.parse(JSON.parse(String(row["payload"])));
  const frozen = frozenSchema.parse(JSON.parse(String(row["frozen_input"])));
  if (occurrence.frozenInputRef !== automationDigest(frozen))
    throw new Error("Automation input does not match its reference");
  return { occurrence, frozen };
}

export function journalEntry(db: DatabaseSync, occurrenceId: string): JournalEntry | undefined {
  const row = db.prepare("SELECT payload, frozen_input FROM occurrences WHERE occurrence_id = ?").get(occurrenceId);
  return row && decodeJournalEntry(row);
}

export function insertOccurrence(
  db: DatabaseSync,
  plan: Plan,
  configuration: PlanDefaults,
  commandRevision: string | null,
  principal: PlanPrincipal,
  timing: Occurrence["timing"],
  zone: string,
  now: number,
  disposition?: { state: "missed" | "skipped"; reason: string },
  coalesced = false,
  wake = false,
  operationRef?: string,
): Occurrence | undefined {
  const occurrenceId = randomUUID();
  const frozen: FrozenInput = {
    owner: plan.owner,
    target: plan.target,
    params: configuration.params,
    commandRevision,
    ...(wake && { wake: true as const }),
  };
  const manualKey = timing.trigger === "manual" ? automationDigest([principal, timing.intentId]) : null;
  const occurrence: Occurrence = {
    occurrenceId,
    plan: { planId: plan.planId, revision: plan.revision },
    planTitle: planDisplayTitle(plan),
    actionVersion: plan.actionSnapshot.version,
    definitionVersion: plan.managementKind === "builtin" ? plan.definitionVersion : null,
    createdBy: principal,
    timing,
    effectiveZone: zone,
    actualAt: null,
    frozenInputRef: automationDigest(frozen),
    phase: "claimed",
    state: disposition?.state ?? "waiting",
    reason: disposition?.reason ?? null,
    operationRef: operationRef ?? (manualKey ? `manual-${manualKey}` : `occ-${occurrenceId}`),
  };
  const at = new Date(timing.trigger === "scheduled" ? slotDueAt(timing.scheduledFor) : now).toISOString();
  const added = db
    .prepare(`
    INSERT INTO occurrences (occurrence_id, plan_id, revision, slot_key, manual_key, at, phase, state, operation_ref, frozen_input, coalesced, payload)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `)
    .run(
      occurrenceId,
      plan.planId,
      plan.revision,
      timing.trigger === "scheduled" ? timing.slotKey : null,
      manualKey,
      at,
      occurrence.phase,
      occurrence.state,
      occurrence.operationRef,
      JSON.stringify(frozen),
      Number(coalesced),
      JSON.stringify(occurrence),
    );
  return added.changes ? occurrence : undefined;
}

export function occupiedPlan(db: DatabaseSync, planId: string): boolean {
  return db.prepare(`SELECT 1 FROM occurrences WHERE plan_id = ? AND ${pending} LIMIT 1`).get(planId) !== undefined;
}

export function skipCoalesced(db: DatabaseSync, planId: string): void {
  db.prepare(`
    UPDATE occurrences SET state = 'skipped', payload = json_set(payload, '$.state', 'skipped', '$.reason', 'overlap-coalesced')
    WHERE plan_id = ? AND coalesced = 1 AND phase = 'claimed' AND state = 'waiting'
  `).run(planId);
}

/** Returns at most one actionable occurrence per plan, preferring reconciliation to sending another input. */
export function pendingOccurrences(
  db: DatabaseSync,
  scope: PendingScope,
  active: readonly string[],
  now: number,
  limit: number,
  waitingActions: readonly string[],
) {
  return db
    .prepare(`
    SELECT o.occurrence_id, o.plan_id, o.payload, o.frozen_input, o.phase, o.state, p.action_id FROM occurrences o JOIN plans p USING (plan_id)
    WHERE o.state IN ('waiting', 'running', 'unknown') AND o.retry_at_ms <= ?
      AND p.vault_instance = ? AND (p.owner_machine IS NULL OR p.owner_machine = ?)
      AND p.action_id IN (SELECT value FROM json_each(?))
      AND p.plan_id NOT IN (SELECT value FROM json_each(?))
      AND (o.phase <> 'claimed' OR p.action_id NOT IN (SELECT value FROM json_each(?)))
      AND NOT EXISTS (
        SELECT 1 FROM occurrences earlier WHERE earlier.plan_id = o.plan_id
          AND earlier.state IN ('waiting', 'running', 'unknown')
          AND (earlier.phase <> 'claimed', -earlier.sequence) > (o.phase <> 'claimed', -o.sequence)
      )
    ORDER BY o.retry_at_ms, o.sequence LIMIT ?
  `)
    .all(
      now,
      scope.instance,
      scope.machine,
      JSON.stringify(scope.actionIds),
      JSON.stringify(active),
      JSON.stringify(waitingActions),
      limit,
    );
}

export function updateOccurrence(db: DatabaseSync, before: Occurrence, next: Occurrence, retryAt = 0): boolean {
  return !!db
    .prepare(`
    UPDATE occurrences SET phase = ?, state = ?, retry_at_ms = ?, payload = ?
    WHERE occurrence_id = ? AND phase = ? AND state = ?
  `)
    .run(
      next.phase,
      next.state,
      retryAt,
      JSON.stringify(OccurrenceSchema.parse(next)),
      before.occurrenceId,
      before.phase,
      before.state,
    ).changes;
}

export const actionReceiptSchema = AutomationExecutionReceiptSchema;

export function acknowledgeOccurrence(
  db: DatabaseSync,
  before: Occurrence,
  receipt: AutomationExecutionReceipt,
  retryAt: number,
): boolean {
  const { outcome, reason, effects, ...summary } = receipt;
  const values = effects ?? [summary];
  const previous = db.prepare("SELECT operation_ref FROM effects WHERE occurrence_id = ?").all(before.occurrenceId);
  const refs = new Set(values.map((effect) => effect.operationRef));
  if (
    previous.length &&
    (previous.length !== refs.size || previous.some((row) => !refs.has(String(row["operation_ref"]))))
  )
    return false;
  const state = receipt.state === "accepted" ? "running" : receipt.state === "partial" ? "completed" : receipt.state;
  const next: Occurrence = {
    ...before,
    phase: "acknowledged",
    state: state === "completed" && outcome ? outcome : state,
    reason: reason ?? null,
  };
  if (!updateOccurrence(db, before, next, retryAt)) return false;
  const save = db.prepare(`
    INSERT INTO effects (effect_id, occurrence_id, operation_ref, payload)
    VALUES (?, ?, ?, ?) ON CONFLICT (effect_id) DO UPDATE SET payload = excluded.payload
  `);
  for (const value of values) {
    const effect: Effect = {
      ...value,
      effectId: automationDigest([before.occurrenceId, value.operationRef]),
      occurrenceId: before.occurrenceId,
    };
    save.run(effect.effectId, before.occurrenceId, value.operationRef, JSON.stringify(EffectSchema.parse(effect)));
  }
  return true;
}

export const historyCursor = z.tuple([z.string(), z.number().int().nonnegative(), z.iso.datetime(), z.string()]);

export function readHistoryPage(
  db: DatabaseSync,
  sources: CurrentPlanSources,
  planId: string | undefined,
  cursor: { upper: number; at: string; id: string } | undefined,
  limit: number,
  actionId?: string,
) {
  const upper =
    cursor?.upper ?? Number(db.prepare("SELECT COALESCE(MAX(sequence), 0) AS max FROM occurrences").get()?.["max"]);
  const where = ["o.sequence <= ?", "p.vault_instance = ?"];
  const args: SQLInputValue[] = [upper, sources.instance];
  if (planId) {
    where.push("o.plan_id = ?");
    args.push(planId);
  }
  if (actionId) {
    where.push("p.action_id = ?");
    args.push(actionId);
  }
  if (sources.actingPlugin) {
    where.push("p.source_plugin = ?");
    args.push(sources.actingPlugin);
  }
  if (sources.external) {
    where.push(
      "json_extract(p.payload, '$.actionSnapshot.externalUse') <> 'none' AND p.action_id NOT IN (SELECT value FROM json_each(?))",
    );
    args.push(JSON.stringify(sources.externalDenied));
  }
  if (cursor) {
    where.push("(o.at, o.occurrence_id) < (?, ?)");
    args.push(cursor.at, cursor.id);
  }
  const rows = db
    .prepare(`
    SELECT o.payload, o.at FROM occurrences o JOIN plans p USING (plan_id)
    WHERE ${where.join(" AND ")}
    ORDER BY o.at DESC, o.occurrence_id DESC LIMIT ?
  `)
    .all(...args, limit + 1);
  const page = rows.slice(0, limit).map((row) => OccurrenceSchema.parse(JSON.parse(String(row["payload"]))));
  const last = page[page.length - 1];
  return {
    occurrences: page,
    next: rows.length > limit && last ? { upper, at: String(rows[limit - 1]?.["at"]), id: last.occurrenceId } : null,
  };
}
