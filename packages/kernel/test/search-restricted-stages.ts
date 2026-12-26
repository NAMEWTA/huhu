// Loaded before the fixture only for the diagnostic process. All calls delegate
// to the original implementation. Timers are inclusive, not additive.
import * as fs from "node:fs";
import { DatabaseSync, StatementSync } from "node:sqlite";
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
    parentProof: timer(),
    deniedParentGroups: 0,
    deniedByParentCoverage: 0,
    realpath: timer(),
    lstat: timer(),
    projectionPaths: timer(),
    current: timer(),
    prepare: timer(),
    create: timer(),
    transaction: timer(),
    close: timer(),
    copyRead: timer(),
    copiedRows: 0,
    copiedBytes: 0,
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
    return time(stats.prepare, () => prepare.apply(this, args));
  };
  // Observe execution, not statement creation. A warm statement may predate this
  // sample (or all instrumentation). Never install a wrapper on an instance.
  const statements = StatementSync.prototype;
  const { all, get, run } = statements;
  statements.all = function (this: StatementSync, ...fields: unknown[]) {
    const call = () => Reflect.apply(all, this, fields) as ReturnType<typeof all>;
    return this.sourceSQL.includes("bm25(docs") ? time(stats.rank, call) : call();
  };
  statements.get = function (this: StatementSync, ...fields: unknown[]) {
    const call = () => Reflect.apply(get, this, fields) as ReturnType<typeof get>;
    if (this.sourceSQL !== "SELECT * FROM docs WHERE rowid = ?") return call();
    const row = time(stats.copyRead, call);
    if (row) {
      stats.copiedRows++;
      stats.copiedBytes += bytes(Object.values(row));
    }
    return row;
  };
  statements.run = function (this: StatementSync, ...fields: unknown[]) {
    const call = () => Reflect.apply(run, this, fields) as ReturnType<typeof run>;
    if (!this.sourceSQL.startsWith("INSERT INTO docs(")) return call();
    stats.insertBytes += bytes(fields);
    return time(stats.insert, call);
  };
  return () => {
    Object.assign(statements, { all, get, run });
    Object.assign(proto, { prepare, exec, close });
  };
}

export type Alias = "same" | "different" | "early";

export async function observe<T>(f: Fixture, stats: Stats, aliases: Map<string, Alias>, run: () => Promise<T>) {
  if (active) throw new Error("Search stage observations must run serially");
  const { gate, audit, index, config } = f;
  const { guard, project } = gate;
  const { add } = audit;
  const { query } = index;
  const previous = config.state;
  const paths = previous.paths.map((rule) => {
    const check = rule.current;
    return check
      ? { ...rule, current: (...args: Parameters<typeof check>) => time(stats.current, () => check.apply(rule, args)) }
      : rule;
  });
  config.state = { ...previous, paths };
  // The corpus is the original synthetic fixture, not the live guard's
  // conclusion. Report group proofs and physical calls separately.
  const parentSizes = new Map<string, number>();
  for (const doc of f.docs) {
    const parent = doc.path.slice(0, doc.path.lastIndexOf("/"));
    parentSizes.set(parent, (parentSizes.get(parent) ?? 0) + 1);
  }
  gate.guard = (...args) => {
    const [actor] = args;
    stats.actors.add(JSON.stringify([actor.caller, actor.subject]));
    const snapshot = time(stats.guards, () => guard.apply(gate, args));
    const groupSnapshot = snapshot as typeof snapshot & { searchParentDenied?: (parent: string) => boolean };
    const parentProof = groupSnapshot.searchParentDenied;
    if (parentProof) {
      groupSnapshot.searchParentDenied = (parent) => {
        const denied = time(stats.parentProof, () => parentProof(parent));
        if (denied) {
          stats.deniedParentGroups++;
          stats.deniedByParentCoverage += parentSizes.get(parent) ?? 0;
        }
        return denied;
      };
    }
    const { allowPath, searchIdentity } = snapshot;
    snapshot.allowPath = (...params) => time(stats.projectionPaths, () => allowPath.apply(snapshot, params));
    snapshot.searchIdentity = (...params) => {
      const access = time(stats[aliases.get(params[0]) ?? "same"], () => searchIdentity.apply(snapshot, params));
      if (access) stats.allowed++;
      else stats.denied++;
      return access;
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
