import type { DatabaseSync } from "node:sqlite";
import { DOMAIN_AUTOMATION_ACTIONS } from "@huhu/contracts";
import { decodeJournalEntry, pendingOccurrences, type JournalEntry } from "./plan-journal.js";
import { getPlan } from "./plan-records.js";
import { notesWriter, type NotesExecutions } from "./plan-scheduler-deadline.js";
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

// Keep knowledge writes claimed while Wiki or consolidation owns the Notes
// queue. Inspection bypasses that queue. Wiki has only one heartbeat to start.
export function pendingPlanWork(
  db: DatabaseSync,
  plans: PlanService,
  scope: ReturnType<PlanService["executionScope"]> & { actionIds: string[] },
  active: ReadonlyMap<string, AbortSignal | undefined>,
  executions: NotesExecutions,
  now: number,
  free: number,
  onError: ((error: unknown) => void) | undefined,
) {
  const { wiki, knowledge } = DOMAIN_AUTOMATION_ACTIONS;
  const compiler = plans.registry.getAction(wiki);
  const stages = plans.registry.getAction(knowledge);
  const busy = (signal: AbortSignal) => executions.has(signal) || [...active.values()].includes(signal);
  const queued = stages?.origin === "builtin" && stages.pluginId === "notes";
  const wikiSignal = notesWriter(compiler);
  const wikiBusy = wikiSignal !== undefined && busy(wikiSignal);
  const turn = queued ? executions.yielded.get(stages.signal) : undefined;
  const waiting = new Set<string>();
  if (queued && !wikiBusy && busy(stages.signal)) waiting.add(knowledge);
  let deferred = turn;
  let entries: Array<{ entry: JournalEntry; actionId: string; writer: AbortSignal | undefined }> = [];
  const excluded = [...active.keys()];
  // 连接错误在派发前整批上抛。只隔离本轮解码失败的计划，不改变其原始状态或重新发送。
  while (entries.length < free) {
    const remaining = free - entries.length;
    const rows = pendingOccurrences(db, scope, excluded, now, remaining, [...waiting]);
    for (const row of rows) {
      const planId = String(row.plan_id);
      const occurrenceId = String(row.occurrence_id);
      excluded.push(planId);
      const actionId = String(row.action_id);
      try {
        const entry = decodeJournalEntry(row);
        if (
          entry.occurrence.occurrenceId !== occurrenceId ||
          entry.occurrence.plan.planId !== planId ||
          entry.occurrence.state !== row.state ||
          entry.occurrence.phase !== row.phase
        )
          throw new Error("计划执行记录标识不一致");
        const action = actionId === wiki ? compiler : actionId === knowledge ? stages : undefined;
        const writer = entry.occurrence.phase === "claimed" ? notesWriter(action, entry.frozen.target) : undefined;
        if (writer || (queued && actionId === knowledge && entry.occurrence.phase === "claimed")) {
          const plan = getPlan(db, planId)?.plan;
          if (plan?.planId !== planId || plan.actionId !== actionId) throw new Error("写入计划标识不一致");
        }
        entries.push({ entry, actionId, writer });
      } catch (cause) {
        if (cause instanceof Error && "code" in cause && String(cause.code).startsWith("ERR_SQLITE")) throw cause;
        onError?.(Object.assign(new Error("无法核验计划执行记录 " + occurrenceId, { cause }), { occurrenceId }));
      }
    }
    // A corrupt entry cannot reserve the writer. A refill may reveal a
    // short-lived Wiki slot even after we found a consolidation in this tick.
    if (queued && !waiting.has(wiki) && (wikiBusy || entries.some((item) => item.writer))) {
      // Preserve journal order among stages. A frequent consolidation must
      // not take every heartbeat ahead of an already waiting manual index.
      const stage = (item: (typeof entries)[number]) =>
        item.actionId === knowledge && item.entry.occurrence.phase === "claimed";
      const oldest = entries.find(stage);
      const urgent = entries.find((item) => item.writer && item.actionId === wiki);
      const id = oldest?.entry.occurrence.occurrenceId;
      // The first Wiki gets its short start window. A recurring Wiki must
      // yield the next free turn to the very occurrence it displaced.
      if (id) {
        waiting.add(knowledge);
        const reserve = wikiBusy || (urgent && id === turn);
        if (reserve) waiting.add(wiki);
        const leader = reserve ? oldest : (urgent ?? oldest);
        deferred = wikiBusy || leader === urgent ? id : undefined;
        entries = entries.filter((item) => {
          if (stage(item)) return !wikiBusy && item === leader;
          return !(reserve && item.writer && item.actionId === wiki);
        });
      }
    }
    if (rows.length < remaining) break;
  }
  if (queued) {
    if (deferred) executions.yielded.set(stages.signal, deferred);
    else executions.yielded.delete(stages.signal);
  }
  return entries;
}
