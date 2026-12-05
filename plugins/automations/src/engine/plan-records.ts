import type { DatabaseSync, SQLOutputValue, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { AutomationPlanSummarySchema, EffectSchema, OccurrenceSchema, PlanMutationResultSchema, PlanSchema, type AutomationObjectRef, type Plan, type PlanListInputSchema } from "@huhu/contracts";
import { slotDueAt, type PlanSlot } from "./clock.js";

type Summary = z.infer<typeof AutomationPlanSummarySchema>;
type ListInput = z.infer<typeof PlanListInputSchema>;
type MutationResult = z.infer<typeof PlanMutationResultSchema>;
type Receipt = Exclude<MutationResult, { outcome: "not-accepted" }>;

export type PlanRecord = {
  plan: Plan;
  nextAt: string | null;
  slotKey: string | null;
  scheduleZone: string | null;
  suspended: boolean;
  state: Summary["state"];
};
export type CurrentPlanSources = {
  instance: string;
  machineId: string;
  actingPlugin: string | null;
  external: boolean;
  readOnly: boolean;
  actions: ReadonlyArray<readonly [id: string, version: string]>;
  definitions: ReadonlyArray<readonly [id: string, version: string]>;
  connections: readonly string[];
  externalDenied: readonly string[];
};

const recordColumns = "payload, next_at, next_slot_key, schedule_zone, suspended, state";
const decodePlanRecord = (row: Record<string, SQLOutputValue>): PlanRecord => ({
  plan: PlanSchema.parse(JSON.parse(String(row["payload"]))),
  nextAt: z.iso.datetime().nullable().parse(row["next_at"]),
  slotKey: z.string().nullable().parse(row["next_slot_key"]),
  scheduleZone: z.string().nullable().parse(row["schedule_zone"]),
  suspended: row["suspended"] === 1,
  state: AutomationPlanSummarySchema.shape.state.parse(row["state"]),
});

export function getPlan(database: DatabaseSync, id: string): PlanRecord | undefined {
  const row = database.prepare(`SELECT ${recordColumns} FROM plans WHERE plan_id = ?`).get(id);
  return row && decodePlanRecord(row);
}

export function getBuiltinPlan(database: DatabaseSync, id: string, scopeKey: string, object: AutomationObjectRef): PlanRecord | undefined {
  const row = database
    .prepare(`
    SELECT ${recordColumns} FROM plans
    WHERE management_kind = 'builtin' AND definition_id = ? AND scope_key = ? AND object_kind = ? AND object_id = ?
  `)
    .get(id, scopeKey, object.kind, object.id);
  return row && decodePlanRecord(row);
}

export function readPlanPage(database: DatabaseSync, input: ListInput, key: { at: string; id: string } | undefined, sources: CurrentPlanSources): PlanRecord[] {
  const where = ["vault_instance = ?"];
  const args: SQLInputValue[] = [sources.instance];
  if (input.state !== "retired") where.push("state <> 'retired'");
  if (sources.external) {
    where.push("json_extract(payload, '$.actionSnapshot.externalUse') <> 'none' AND action_id NOT IN (SELECT value FROM json_each(?))");
    args.push(JSON.stringify(sources.externalDenied));
  }
  const equal = (column: string, value: string | undefined) => {
    if (value !== undefined) {
      where.push(`${column} = ?`);
      args.push(value);
    }
  };
  equal("source_plugin", sources.actingPlugin ?? undefined);
  equal("source_plugin", input.sourcePlugin);
  equal("object_kind", input.sourceObject?.kind);
  equal("object_id", input.sourceObject?.id);
  equal("action_id", input.actionId);
  equal("management_kind", input.managementKind);
  if (input.query) {
    where.push("instr(search_text, ?) > 0");
    args.push(input.query.toLowerCase());
  }
  if (key) {
    where.push("(created_at, plan_id) < (?, ?)");
    args.push(key.at, key.id);
  }
  if (input.state === "retired") where.push("state = 'retired'");
  else if (input.state) {
    where.push(`CASE
      WHEN ? OR (owner_machine IS NOT NULL AND owner_machine <> ?)
        OR (owner_connection IS NOT NULL AND owner_connection NOT IN (SELECT value FROM json_each(?)))
        OR NOT EXISTS (SELECT 1 FROM json_each(?) WHERE value ->> 0 = action_id AND value ->> 1 = action_version)
        OR (management_kind = 'builtin' AND NOT EXISTS (SELECT 1 FROM json_each(?) WHERE value ->> 0 = definition_id AND value ->> 1 = definition_version))
        OR (${retiredObjectPredicate})
      THEN 'blocked'
      ELSE state
    END = ?`);
    args.push(Number(sources.readOnly), sources.machineId, JSON.stringify(sources.connections), JSON.stringify(sources.actions), JSON.stringify(sources.definitions), input.state);
  }
  return database
    .prepare(`
    SELECT ${recordColumns} FROM plans
    WHERE ${where.join(" AND ")}
    ORDER BY created_at DESC, plan_id DESC LIMIT ?
  `)
    .all(...args, input.limit + 1)
    .map(decodePlanRecord);
}

const retiredObjectPredicate = `management_kind = 'user' AND EXISTS (
  SELECT 1 FROM plans AS retired
  WHERE retired.vault_instance = plans.vault_instance
    AND retired.source_plugin = plans.source_plugin
    AND retired.object_kind = plans.object_kind AND retired.object_id = plans.object_id
    AND (retired.owner_machine IS NULL OR retired.owner_machine IS plans.owner_machine)
    AND retired.state = 'retired' AND retired.management_kind = 'builtin'
)`;

export function hasRetiredSourceObject(database: DatabaseSync, plan: Plan): boolean {
  if (plan.managementKind !== "user") return false;
  return (
    database
      .prepare(`
    SELECT 1 FROM plans
    WHERE vault_instance = ? AND source_plugin = ? AND object_kind = ? AND object_id = ?
      AND (owner_machine IS NULL OR owner_machine IS ?) AND state = 'retired' AND management_kind = 'builtin'
    LIMIT 1
  `)
      .get(plan.createdBy[0], plan.source.plugin, plan.source.object.kind, plan.source.object.id, plan.owner.scope === "vault" ? null : plan.owner.machineId) !== undefined
  );
}

const argsForPlan = ({ plan, nextAt, slotKey, scheduleZone, suspended, state }: PlanRecord) => {
  const owner = plan.owner;
  return [
    plan.revision,
    plan.actionSnapshot.version,
    plan.managementKind === "builtin" ? plan.definitionVersion : null,
    plan.intent,
    state,
    nextAt,
    nextAt === null ? null : slotDueAt(nextAt),
    slotKey,
    scheduleZone,
    Number(suspended),
    [plan.actionSnapshot.title, plan.source.plugin, plan.source.object.kind, plan.source.object.id, plan.actionId].join("\n").toLowerCase(),
    JSON.stringify(PlanSchema.parse(plan)),
    owner.scope,
  ] as const;
};

export function insertPlan(database: DatabaseSync, record: PlanRecord): void {
  const { plan } = record;
  const owner = plan.owner;
  database
    .prepare(`
    INSERT INTO plans (revision, action_version, definition_version, intent, state, next_at, next_at_ms, next_slot_key, schedule_zone, suspended, search_text, payload, owner_scope,
      plan_id, management_kind, vault_instance, source_plugin, object_kind, object_id, action_id, definition_id, scope_key, owner_machine, owner_connection, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
    .run(
      ...argsForPlan(record),
      plan.planId,
      plan.managementKind,
      plan.createdBy[0],
      plan.source.plugin,
      plan.source.object.kind,
      plan.source.object.id,
      plan.actionId,
      plan.managementKind === "builtin" ? plan.definitionId : null,
      plan.managementKind === "builtin" ? plan.scopeKey : null,
      owner.scope === "vault" ? null : owner.machineId,
      owner.scope === "connection" ? owner.connectionId : null,
      plan.createdAt,
    );
}

export function replacePlan(database: DatabaseSync, expectedRevision: string, record: PlanRecord): void {
  const { plan } = record;
  const changed = database
    .prepare(`
    UPDATE plans SET revision = ?, action_version = ?, definition_version = ?, intent = ?, state = ?, next_at = ?, next_at_ms = ?, next_slot_key = ?, schedule_zone = ?, suspended = ?, search_text = ?, payload = ?, owner_scope = ?
    WHERE plan_id = ? AND revision = ?
  `)
    .run(...argsForPlan(record), plan.planId, expectedRevision);
  if (!changed.changes) throw new Error("Plan revision changed inside the write transaction");
  database
    .prepare(`
    UPDATE occurrences SET state = 'cancelled', payload = json_set(payload, '$.state', 'cancelled', '$.reason', 'plan-revision-changed')
    WHERE plan_id = ? AND revision = ? AND phase = 'claimed' AND state = 'waiting'
  `)
    .run(plan.planId, expectedRevision);
}

export function advanceSchedule(database: DatabaseSync, plan: Plan, slot: PlanSlot | null, scheduleZone: string | null): void {
  database
    .prepare(`
    UPDATE plans SET next_at = ?, next_at_ms = ?, next_slot_key = ?, schedule_zone = ?, suspended = 0, state = ?
    WHERE plan_id = ? AND revision = ? AND intent = 'enabled' AND state IN ('scheduled', 'finished')
  `)
    .run(slot?.scheduledFor ?? null, slot ? slotDueAt(slot.scheduledFor) : null, slot?.slotKey ?? null, scheduleZone, slot ? "scheduled" : "finished", plan.planId, plan.revision);
}

const receiptPlanId = (result: Receipt) => (result.outcome === "completed" ? result.plan.planId : result.occurrence.plan.planId);

export function readIntent(database: DatabaseSync, principal: string, id: string): { planId: string; digest: string; result: Receipt } | undefined {
  const row = database.prepare("SELECT plan_id, request_digest, result FROM intents WHERE principal = ? AND intent_id = ?").get(principal, id);
  if (!row) return undefined;
  const result = PlanMutationResultSchema.parse(JSON.parse(String(row["result"])));
  if (result.outcome === "not-accepted" || receiptPlanId(result) !== row["plan_id"]) throw new Error("Invalid persisted plan intent");
  return { planId: receiptPlanId(result), digest: z.string().parse(row["request_digest"]), result };
}

export function saveIntent(database: DatabaseSync, principal: string, id: string, digest: string, admitted: Receipt): Receipt {
  const result = PlanMutationResultSchema.parse(admitted);
  if (result.outcome === "not-accepted") throw new Error("Cannot save an unaccepted plan intent");
  database.prepare("INSERT INTO intents (principal, intent_id, request_digest, plan_id, result) VALUES (?, ?, ?, ?, ?)").run(principal, id, digest, receiptPlanId(result), JSON.stringify(result));
  return result;
}

export function latestPlanOccurrence(database: DatabaseSync, planId: string): Summary["lastOccurrence"] {
  const row = database.prepare("SELECT occurrence_id, state, at FROM occurrences WHERE plan_id = ? ORDER BY at DESC, occurrence_id DESC LIMIT 1").get(planId);
  return row ? AutomationPlanSummarySchema.shape.lastOccurrence.parse({ occurrenceId: row["occurrence_id"], state: row["state"], at: row["at"] }) : null;
}

export function readPlanOccurrence(database: DatabaseSync, id: string) {
  const row = database.prepare("SELECT payload FROM occurrences WHERE occurrence_id = ?").get(id);
  if (!row) return null;
  const occurrence = OccurrenceSchema.parse(JSON.parse(String(row["payload"])));
  const effects = database
    .prepare("SELECT payload FROM effects WHERE occurrence_id = ? ORDER BY effect_id")
    .all(id)
    .map((entry) => EffectSchema.parse(JSON.parse(String(entry["payload"]))));
  return { occurrence, effects };
}
