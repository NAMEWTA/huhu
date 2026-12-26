import type { DatabaseSync } from "node:sqlite";
import type { PlanService } from "./plan-service.js";

const batchSize = 64;

/** Keep all 64 claim/recovery slots. The extra indexed row is a timer hint only. */
export function scheduledPlans(
  db: DatabaseSync,
  scope: ReturnType<PlanService["executionScope"]> & { actionIds: string[] },
  activeActions: string[],
  zone: string,
  now: number,
  before: number,
) {
  return db
    .prepare(`
      SELECT plan_id, next_at_ms, 0 AS upcoming FROM (
        SELECT plan_id, next_at_ms FROM (
          SELECT plan_id, next_at_ms FROM plans
          WHERE next_at_ms <= :now AND suspended = 0 AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:selected))
          UNION
          SELECT plan_id, next_at_ms FROM plans
          WHERE suspended = 1 AND next_at_ms IS NOT NULL AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
            AND (owner_connection IS NULL OR owner_connection IN (SELECT value FROM json_each(:connections)))
          UNION
          SELECT plan_id, next_at_ms FROM plans INDEXED BY plans_wall_clock
          WHERE schedule_zone < :zone AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
          UNION
          SELECT plan_id, next_at_ms FROM plans INDEXED BY plans_wall_clock
          WHERE schedule_zone > :zone AND vault_instance = :instance
            AND (owner_machine IS NULL OR owner_machine = :machine) AND action_id IN (SELECT value FROM json_each(:activeActions))
        ) ORDER BY next_at_ms, plan_id LIMIT :limit
      )
      UNION ALL
      SELECT NULL, next_at_ms, 1 FROM (
        SELECT next_at_ms FROM plans INDEXED BY plans_due
        WHERE :before > :now AND next_at_ms > :now AND next_at_ms < :before
          AND vault_instance = :instance
          AND suspended = 0 AND intent = 'enabled' AND state = 'scheduled'
          AND (schedule_zone IS NULL OR schedule_zone = :zone)
          AND (owner_machine IS NULL OR owner_machine = :machine)
          AND (owner_connection IS NULL OR owner_connection IN (SELECT value FROM json_each(:connections)))
          AND action_id IN (SELECT value FROM json_each(:activeActions))
        ORDER BY next_at_ms, plan_id LIMIT 1
      )
      ORDER BY upcoming DESC, next_at_ms, plan_id
    `)
    .all({
      now,
      before,
      zone,
      instance: scope.instance,
      machine: scope.machine,
      selected: JSON.stringify(scope.actionIds),
      activeActions: JSON.stringify(activeActions),
      connections: JSON.stringify(scope.connections),
      limit: batchSize,
    });
}
