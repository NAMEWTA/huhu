// Loaded before the fixture only for the diagnostic process. All calls delegate
// to the original implementation. Timers are inclusive, not additive.
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import { DatabaseSync, StatementSync } from "node:sqlite";
import type { SearchAccess } from "@huhu/vault";
import { vi } from "vitest";
import type { fixture } from "./search-restricted-fixture.js";

type Fixture = Awaited<ReturnType<typeof fixture>>;
const timer = () => ({ calls: 0, ms: 0 });
type Timer = ReturnType<typeof timer>;
function record(target: Timer, elapsed: number) {
  target.ms += elapsed;
  target.calls++;
}
function time<T>(target: Timer, fn: () => T, subset?: Timer) {
  const start = performance.now();
  try {
    return fn();
  } finally {
    const elapsed = performance.now() - start;
    record(target, elapsed);
    if (subset) record(subset, elapsed);
  }
}

const pass = () => ({
  identity: timer(),
  fileRealpath: timer(),
  rootRealpath: timer(),
  identityLstat: timer(),
  nodeIdentityPaths: 0,
  confirmSource: timer(),
  sourceDirectoryResolutions: timer(),
  confirmWithDigest: timer(),
  digest: timer(),
  weakDigest: timer(),
});
type Pass = ReturnType<typeof pass>;

export function counters() {
  return {
    screening: pass(),
    executionCheck: pass(),
    returnCheck: pass(),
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
// Only live on synchronous stacks. A dynamic rule's I/O, a source re-read
// and the separate projection of returned hits must not inflate alias counts.
let identity: Pass | undefined;
let aliasRoot: string | undefined;
let source: { pass: Pass; access: SearchAccess; hashed: boolean } | undefined;

export function observeFiles() {
  vi.doMock("../src/knowledge-path-aliases.js", async (original) => {
    const { createKnowledgePathAliases: create } = await original<typeof import("../src/knowledge-path-aliases.js")>();
    return {
      createKnowledgePathAliases(...args: Parameters<typeof create>) {
        const resolve = create(...args);
        return (...params: Parameters<typeof resolve>) => {
          const previous = aliasRoot;
          aliasRoot = params[3] ? args[0] : undefined;
          try {
            return resolve(...params);
          } finally {
            aliasRoot = previous;
          }
        };
      },
    };
  });
  // Observe the resolver at its definition so internal source checks and exported
  // alias checks are timed once, including when the resolver delegates to Node.
  let resolvingIdentity = false;
  vi.doMock("../../vault/src/search-identity-path.js", async (original) => {
    const vault = await original<Pick<typeof import("@huhu/vault"), "resolveSearchIdentityPath">>();
    return {
      ...vault,
      resolveSearchIdentityPath(absolute: string) {
        if (!active) return vault.resolveSearchIdentityPath(absolute);
        const part =
          aliasRoot === undefined
            ? source?.pass.sourceDirectoryResolutions
            : identity?.[absolute === aliasRoot ? "rootRealpath" : "fileRealpath"];
        const previous = resolvingIdentity;
        resolvingIdentity = true;
        try {
          return time(active.realpath, () => vault.resolveSearchIdentityPath(absolute), part);
        } finally {
          resolvingIdentity = previous;
        }
      },
    };
  });
  vi.doMock("node:crypto", () => ({
    ...crypto,
    createHash(...args: Parameters<typeof crypto.createHash>) {
      const check = source;
      if (!check || args[0] !== "sha256") return crypto.createHash(...args);
      const start = performance.now();
      const hash = crypto.createHash(...args);
      const digest = hash.digest;
      hash.digest = function (this: typeof hash, ...fields: unknown[]) {
        const result = Reflect.apply(digest, this, fields);
        const elapsed = performance.now() - start;
        check.hashed = true;
        record(check.pass.digest, elapsed);
        // Mirror confirmedSourceKey's weak-identity predicate only after
        // observing a real digest. Dynamic checks always have their own cause.
        const { dynamic, stat } = check.access;
        const weak =
          stat.dev === 0n ||
          stat.ino === 0n ||
          stat.birthtimeNs <= 0n ||
          stat.ctimeNs <= 0n ||
          stat.ctimeNs % 1000000n === 0n;
        if (!dynamic && weak) record(check.pass.weakDigest, elapsed);
        return result;
      } as typeof digest;
      return hash;
    },
  }));
  vi.doMock("node:fs", () => ({
    ...fs,
    realpathSync: Object.assign(
      (...args: Parameters<typeof fs.realpathSync>) =>
        active ? time(active.realpath, () => fs.realpathSync(...args)) : fs.realpathSync(...args),
      {
        native: (...args: Parameters<typeof fs.realpathSync.native>) => {
          // The vault resolver already measures the identity path, including its Node implementation.
          if (!active) return fs.realpathSync.native(...args);
          if (resolvingIdentity) {
            if (aliasRoot !== undefined && identity) identity.nodeIdentityPaths++;
            return fs.realpathSync.native(...args);
          }
          return time(active.realpath, () => fs.realpathSync.native(...args));
        },
      },
    ),
    lstatSync(...args: Parameters<typeof fs.lstatSync>) {
      if (!active) return fs.lstatSync(...args);
      const part = aliasRoot === undefined ? undefined : identity?.identityLstat;
      return time(active.lstat, () => fs.lstatSync(...args), part);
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
  return () => {
    vi.doUnmock("../../vault/src/search-identity-path.js");
    vi.doUnmock("node:fs");
    vi.doUnmock("node:crypto");
    vi.doUnmock("../src/knowledge-path-aliases.js");
  };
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
  const { query, confirmedSearchFileKey } = index;
  const confirmations = new WeakMap<SearchAccess, Pass>();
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
    // The handler binds verifyVisibility only after ranking. DispatchResults
    // supplies executing=true and false for the two independent checks. This
    // also captures pre-query screening when the first pass yields.
    const phase =
      "verifyVisibility" in actor && typeof actor.verifyVisibility === "function"
        ? args[1]
          ? stats.executionCheck
          : stats.returnCheck
        : stats.screening;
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
      const previous = identity;
      identity = phase;
      try {
        const bucket = stats[aliases.get(params[0]) ?? "same"];
        const access = time(bucket, () => searchIdentity.apply(snapshot, params), phase.identity);
        if (access) {
          stats.allowed++;
          confirmations.set(access, phase);
        } else stats.denied++;
        return access;
      } finally {
        identity = previous;
      }
    };
    return snapshot;
  };
  gate.project = (...args) => time(stats.project, () => project.apply(gate, args));
  audit.add = (record) => time(stats.audit, () => add.call(audit, record));
  index.query = (...args) => time(stats.index, () => query.apply(index, args));
  index.confirmedSearchFileKey = (path, access) => {
    const phase = confirmations.get(access);
    if (!phase) return confirmedSearchFileKey.call(index, path, access);
    confirmations.delete(access);
    const previous = source;
    const check = { pass: phase, access, hashed: false };
    source = check;
    const start = performance.now();
    try {
      return confirmedSearchFileKey.call(index, path, access);
    } finally {
      const elapsed = performance.now() - start;
      source = previous;
      record(phase.confirmSource, elapsed);
      if (check.hashed) record(phase.confirmWithDigest, elapsed);
    }
  };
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
    Object.assign(index, { query, confirmedSearchFileKey });
  }
}
