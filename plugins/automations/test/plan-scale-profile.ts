import { execFileSync } from "node:child_process";
import { copyFileSync, rmSync } from "node:fs";
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import { OccurrenceSchema, PlanSchema } from "@huhu/contracts";
import { vi } from "vitest";
import type { Runtime } from "./plan-scale-seed.js";

/** Diagnostic pass only. Replay bound SQL on a private snapshot so SQLite's scanstatus build counts actual loop visits. */
export async function profile<T>(env: Runtime, file: string, cli: string | undefined, run: () => Promise<T>) {
  const copy = file + ".profile";
  const db = env.runtime.plans.database.read((connection) => connection)!;
  if (cli) copyFileSync(file, copy);
  const trace: { sql: string; rows: number; plan: string[] }[] = [];
  const prepare = db.prepare.bind(db);
  // Introspection must not evict production queries from the bounded statement cache.
  const diagnostic = DatabaseSync.prototype.prepare.bind(db);
  // A database-file copy excludes connection-local change tracking. Recreate
  // that schema and replay its transaction boundaries and cleanup on the copy.
  const tempSchema = diagnostic("SELECT sql FROM temp.sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid").all();
  const script = [
    ".bail on",
    ".mode off",
    ...tempSchema.map((row) => String(row["sql"]).replace(/^CREATE /, "CREATE TEMP ") + ";"),
  ];
  const exec = db.exec.bind(db);
  const execSpy = vi.spyOn(db, "exec").mockImplementation((sql) => {
    exec(sql);
    if (cli) script.push(".scanstats off", sql + ";");
  });
  const plans = vi.spyOn(PlanSchema, "parse");
  const occurrences = vi.spyOn(OccurrenceSchema, "parse");
  // PlanConnection reuses native statements across calls and profiling passes.
  // Intercept this pass only, retaining the real receiver for node:sqlite methods and getters.
  const wrappers = new WeakMap<StatementSync, StatementSync>();
  const spy = vi.spyOn(db, "prepare").mockImplementation((...parameters) => {
    const [sql] = parameters;
    const statement = prepare(...parameters);
    const cached = wrappers.get(statement);
    if (cached) return cached;
    const wrapper = new Proxy(statement, {
      get(target, method) {
        if (method !== "all" && method !== "get" && method !== "run") {
          const value: unknown = Reflect.get(target, method, target);
          return typeof value === "function" ? value.bind(target) : value;
        }
        const execute = target[method].bind(target);
        return (...args: SQLInputValue[]) => {
          const result = execute(...args);
          const rows = method === "run" || result === undefined ? 0 : Array.isArray(result) ? result.length : 1;
          if (cli) script.push(".scanstats on", ".print __statement_" + trace.length, target.expandedSQL + ";");
          trace.push({
            sql,
            rows,
            plan: diagnostic("EXPLAIN QUERY PLAN " + sql)
              .all(...args)
              .map((row) => String(row["detail"])),
          });
          return result;
        };
      },
    });
    wrappers.set(statement, wrapper);
    return wrapper;
  });
  try {
    const result = await run();
    let scans: string[][] | undefined;
    if (cli) {
      const output = execFileSync(cli, ["-batch", copy], {
        input: script.join("\n"),
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
      });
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
    const queries = new Map<
      string,
      { sql: string; queryPlan: string[]; calls: number; sqliteResultRows: number; scanLoops: string[][] }
    >();
    trace.forEach((entry, i) => {
      const group = queries.get(entry.sql) ?? {
        sql: entry.sql.trim(),
        queryPlan: entry.plan,
        calls: 0,
        sqliteResultRows: 0,
        scanLoops: [],
      };
      group.calls++;
      group.sqliteResultRows += entry.rows;
      if (scans) group.scanLoops.push(scans[i]!);
      queries.set(entry.sql, group);
    });
    return {
      result,
      diagnostics: {
        planDecodes: plans.mock.calls.length,
        occurrenceDecodes: occurrences.mock.calls.length,
        scanstatus: Boolean(cli),
        queries: [...queries.values()],
      },
    };
  } finally {
    spy.mockRestore();
    execSpy.mockRestore();
    plans.mockRestore();
    occurrences.mockRestore();
    if (cli) rmSync(copy, { force: true });
  }
}
