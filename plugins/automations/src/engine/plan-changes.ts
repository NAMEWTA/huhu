import type { DatabaseSync } from "node:sqlite";

export interface PlanChange {
  kind: "automation-plan" | "automation-occurrence";
  id: string;
  planId: string;
  sourcePlugin: string;
}

/** Connection-local triggers cover domain writes, scheduler batches and effect recovery in the same transaction. */
export function observePlanWrites(db: DatabaseSync) {
  db.exec(`CREATE TEMP TABLE plan_changes (
    kind TEXT NOT NULL, id TEXT NOT NULL, plan_id TEXT NOT NULL,
    PRIMARY KEY (kind, id)
  ) WITHOUT ROWID`);
  const sources = [
    {
      table: "plans",
      kind: "automation-plan",
      id: "plan_id",
      plan: "NEW.plan_id",
      fields: ["payload", "next_at", "suspended", "state"],
    },
    {
      table: "occurrences",
      kind: "automation-occurrence",
      id: "occurrence_id",
      plan: "NEW.plan_id",
      fields: ["payload"],
    },
    {
      table: "effects",
      kind: "automation-occurrence",
      id: "occurrence_id",
      plan: "(SELECT plan_id FROM occurrences WHERE occurrence_id = NEW.occurrence_id)",
      fields: ["payload"],
    },
  ];
  for (const { table, kind, id, plan, fields } of sources) {
    for (const verb of ["INSERT", "UPDATE"]) {
      const when =
        verb === "UPDATE" ? "WHEN " + fields.map((field) => `OLD.${field} IS NOT NEW.${field}`).join(" OR ") : "";
      db.exec(`CREATE TEMP TRIGGER changed_${table}_${verb} AFTER ${verb} ON main.${table}
        ${when} BEGIN
          INSERT INTO plan_changes VALUES ('${kind}', NEW.${id}, ${plan}) ON CONFLICT DO NOTHING;
        END`);
    }
  }
}

/** Only the current physical Vault's rows are visible to its authenticated workbench subscribers. */
export function drainPlanChanges(db: DatabaseSync, instance: string, vaultId: string): PlanChange[] {
  const rows = db
    .prepare(`SELECT c.kind, c.id, c.plan_id AS planId, p.source_plugin AS sourcePlugin
    FROM plan_changes c CROSS JOIN plans p ON p.plan_id = c.plan_id
    WHERE p.vault_instance = ? AND json_extract(p.payload, '$.owner.vaultId') = ?`)
    .all(instance, vaultId);
  db.exec("DELETE FROM plan_changes");
  return rows.map((row) => ({
    kind: row["kind"] === "automation-plan" ? "automation-plan" : "automation-occurrence",
    id: String(row["id"]),
    planId: String(row["planId"]),
    sourcePlugin: String(row["sourcePlugin"]),
  }));
}
