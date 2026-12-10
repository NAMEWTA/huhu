import { execFileSync } from "node:child_process";
import { copyFileSync, rmSync } from "node:fs";
import type { SQLInputValue } from "node:sqlite";
import { OccurrenceSchema, PlanSchema } from "@huhu/contracts";
import { vi } from "vitest";
import type { Runtime } from "./plan-scale-seed.js";

/** Diagnostic pass only. Replay bound SQL on a private snapshot so SQLite's scanstatus build counts actual loop visits. */
export async function profile<T>(env: Runtime, file: string, cli: string | undefined, run: () => Promise<T>) {
  const copy = file + ".profile";
  const db = env.runtime.plans.database.read((connection) => connection)!;
  if (cli) copyFileSync(file, copy);
  const trace: { sql: string; bound: string; rows: number; plan: string[] }[] = [];
  const prepare = db.prepare.bind(db);
  const plans = vi.spyOn(PlanSchema, "parse");
  const occurrences = vi.spyOn(OccurrenceSchema, "parse");
  const spy = vi.spyOn(db, "prepare").mockImplementation((sql) => {
    const statement = prepare(sql);
    for (const method of ["all", "get", "run"] as const) {
      const execute = statement[method].bind(statement);
      Object.defineProperty(statement, method, {
        value: (...args: SQLInputValue[]) => {
          const result = execute(...args);
          const rows = method === "run" || result === undefined ? 0 : Array.isArray(result) ? result.length : 1;
          trace.push({
            sql,
            bound: statement.expandedSQL,
            rows,
            plan: prepare("EXPLAIN QUERY PLAN " + sql)
              .all(...args)
              .map((row) => String(row["detail"])),
          });
          return result;
        },
      });
    }
    return statement;
  });
  try {
    const result = await run();
    let scans: string[][] | undefined;
    if (cli) {
      const script = [".bail on", ".mode off", ".scanstats on", "BEGIN;", ...trace.flatMap((entry, index) => [".print __statement_" + index, entry.bound + ";"]), "ROLLBACK;"].join("\n");
      const output = execFileSync(cli, ["-batch", copy], { input: script, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
      scans = output
        .split(/^__statement_\d+\s*$/m)
        .slice(1)
        .map((block) =>
          block
            .split("\n")
            .filter((line) => /[|` ]--/.test(line))
            .map((line) => line.trimEnd()),
        );
      if (scans.length !== trace.length) throw new Error("Missing scanstatus statements");
    }
    const queries = new Map<string, { sql: string; queryPlan: string[]; calls: number; sqliteResultRows: number; scanLoops: string[][] }>();
    trace.forEach((entry, i) => {
      const group = queries.get(entry.sql) ?? { sql: entry.sql.trim(), queryPlan: entry.plan, calls: 0, sqliteResultRows: 0, scanLoops: [] };
      group.calls++;
      group.sqliteResultRows += entry.rows;
      if (scans) group.scanLoops.push(scans[i]!);
      queries.set(entry.sql, group);
    });
    return { result, diagnostics: { planDecodes: plans.mock.calls.length, occurrenceDecodes: occurrences.mock.calls.length, scanstatus: Boolean(cli), queries: [...queries.values()] } };
  } finally {
    spy.mockRestore();
    plans.mockRestore();
    occurrences.mockRestore();
    if (cli) rmSync(copy, { force: true });
  }
}
