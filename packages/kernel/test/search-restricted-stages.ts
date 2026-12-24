// Loaded before the fixture only for the diagnostic process. All calls delegate
// to the original implementation. Timers are inclusive, not additive.
import * as fs from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { vi } from "vitest";
import type { fixture } from "./search-restricted-fixture.js";

type Fixture = Awaited<ReturnType<typeof fixture>>;
const timer = () => ({ calls: 0, ms: 0 });
function time<T>(target: ReturnType<typeof timer>, fn: () => T) {
  const start = performance.now();
  try {
    return fn();
  } finally {
    target.ms += performance.now() - start;
    target.calls++;
  }
}

export function counters() {
  return {
    guards: timer(),
    actors: new Set<string>(),
    project: timer(),
    index: timer(),
    audit: timer(),
    same: timer(),
    different: timer(),
    early: timer(),
    allowed: 0,
    denied: 0,
    realpath: timer(),
    lstat: timer(),
    rules: timer(),
    comparisons: 0,
    current: timer(),
    prepare: timer(),
    create: timer(),
    transaction: timer(),
    close: timer(),
    scan: timer(),
    scanRows: 0,
    scanBytes: 0,
    insert: timer(),
    insertBytes: 0,
    rank: timer(),
    append: timer(),
    rewrite: timer(),
    auditBytes: 0,
  };
}
type Stats = ReturnType<typeof counters>;
let active: Stats | undefined;
let auditFile: string | undefined;

export function observeFiles() {
  vi.doMock("node:fs", () => ({
    ...fs,
    realpathSync: Object.assign(
      (...args: Parameters<typeof fs.realpathSync>) =>
        active ? time(active.realpath, () => fs.realpathSync(...args)) : fs.realpathSync(...args),
      {
        native: (...args: Parameters<typeof fs.realpathSync.native>) =>
          active ? time(active.realpath, () => fs.realpathSync.native(...args)) : fs.realpathSync.native(...args),
      },
    ),
    lstatSync(...args: Parameters<typeof fs.lstatSync>) {
      return active ? time(active.lstat, () => fs.lstatSync(...args)) : fs.lstatSync(...args);
    },
    appendFileSync(...args: Parameters<typeof fs.appendFileSync>) {
      if (!active || args[0] !== auditFile) return fs.appendFileSync(...args);
      active.auditBytes += Buffer.byteLength(args[1]);
      return time(active.append, () => fs.appendFileSync(...args));
    },
    writeFileSync(...args: Parameters<typeof fs.writeFileSync>) {
      if (
        !active ||
        !auditFile ||
        typeof args[0] !== "string" ||
        !args[0].startsWith(auditFile + ".") ||
        !args[0].endsWith(".tmp")
      )
        return fs.writeFileSync(...args);
      active.auditBytes += Buffer.byteLength(args[1]);
      return time(active.rewrite, () => fs.writeFileSync(...args));
    },
  }));
}

// Array.map in guard() preserves the subclass. Count actual rule-filter visits
// (not grants, root checks or an estimate of rules times visible rows).
class ObservedRules<T> extends Array<T> {
  override filter<S extends T>(predicate: (value: T, index: number, array: T[]) => value is S, thisArg?: unknown): S[];
  override filter(predicate: (value: T, index: number, array: T[]) => unknown, thisArg?: unknown): T[];
  override filter(predicate: (value: T, index: number, array: T[]) => unknown, thisArg?: unknown): T[] {
    const stats = active;
    if (!stats) return super.filter(predicate, thisArg);
    return time(stats.rules, () =>
      super.filter((value, i, array) => {
        stats.comparisons++;
        return predicate.call(thisArg, value, i, array);
      }),
    );
  }
}

const bytes = (values: unknown[]) =>
  values.reduce<number>((n, field) => n + (typeof field === "string" ? Buffer.byteLength(field) : 0), 0);

function observeSql(stats: Stats) {
  const proto = DatabaseSync.prototype;
  const { prepare, exec, close } = proto;
  proto.exec = function (this: DatabaseSync, sql: string) {
    return time(sql.startsWith("CREATE VIRTUAL TABLE docs") ? stats.create : stats.transaction, () =>
      exec.call(this, sql),
    );
  };
  proto.close = function (this: DatabaseSync) {
    return time(stats.close, () => close.call(this));
  };
  proto.prepare = function (this: DatabaseSync, ...args: Parameters<typeof prepare>) {
    const statement = time(stats.prepare, () => prepare.apply(this, args));
    const sql = args[0];
    if (sql.startsWith("SELECT path, kind, title, entity_id, ftitle")) {
      const iterate = statement.iterate.bind(statement);
      Object.defineProperty(statement, "iterate", {
        value: function* (...fields: SQLInputValue[]) {
          const rows = iterate(...fields);
          let done = false;
          try {
            while (true) {
              const step = time(stats.scan, () => rows.next());
              if (step.done) {
                done = true;
                return;
              }
              stats.scanRows++;
              stats.scanBytes += bytes(Object.values(step.value));
              yield step.value;
            }
          } finally {
            if (!done) rows.return?.();
          }
        },
      });
    } else if (sql.startsWith("INSERT INTO docs(")) {
      const run = statement.run.bind(statement);
      Object.defineProperty(statement, "run", {
        value: (...fields: SQLInputValue[]) => {
          stats.insertBytes += bytes(fields);
          return time(stats.insert, () => run(...fields));
        },
      });
    } else if (sql.includes("bm25(docs")) {
      const all = statement.all.bind(statement);
      Object.defineProperty(statement, "all", {
        value: (...fields: SQLInputValue[]) => time(stats.rank, () => all(...fields)),
      });
    }
    return statement;
  };
  return () => Object.assign(proto, { prepare, exec, close });
}

export type Alias = "same" | "different" | "early";

export async function observe<T>(f: Fixture, stats: Stats, aliases: Map<string, Alias>, run: () => Promise<T>) {
  const { gate, audit, index, config } = f;
  const { guard, project } = gate;
  const { add } = audit;
  const { query } = index;
  const previous = config.state;
  const paths = ObservedRules.from(previous.paths, (rule) => {
    const check = rule.current;
    return check ? { ...rule, current: () => time(stats.current, check) } : rule;
  });
  config.state = { ...previous, paths };
  gate.guard = (actor) => {
    stats.actors.add(JSON.stringify([actor.caller, actor.subject]));
    const snapshot = time(stats.guards, () => guard.call(gate, actor));
    const allow = snapshot.allowPath;
    snapshot.allowPath = (...args) => {
      const ok = time(stats[aliases.get(args[0]) ?? "same"], () => allow(...args));
      if (ok) stats.allowed++;
      else stats.denied++;
      return ok;
    };
    return snapshot;
  };
  gate.project = (...args) => time(stats.project, () => project.apply(gate, args));
  audit.add = (record) => time(stats.audit, () => add.call(audit, record));
  index.query = (...args) => time(stats.index, () => query.apply(index, args));
  let restore: (() => void) | undefined;
  try {
    restore = observeSql(stats);
    auditFile = f.file;
    active = stats;
    return await run();
  } finally {
    active = undefined;
    auditFile = undefined;
    restore?.();
    config.state = previous;
    Object.assign(gate, { guard, project });
    audit.add = add;
    index.query = query;
  }
}
