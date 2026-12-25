import { randomUUID } from "node:crypto";
import { type BigIntStats, lstatSync, mkdtempDisposableSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { searchFileKey } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { KnowledgeAccessGate } from "../src/knowledge-access.js";
import { cli, expected, fixture, policy, verify, wide } from "./search-restricted-fixture.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

const native = vi.mocked(realpathSync.native);
const js = vi.mocked(realpathSync);
const stat = vi.mocked(lstatSync);
function clearPhysical() {
  native.mockClear();
  js.mockClear();
  stat.mockClear();
}
function resolutions(mock: typeof native | typeof js, from: number) {
  return mock.mock.calls.slice(from).map(([input], i) => {
    const result = mock.mock.results[from + i];
    expect(result?.type).toBe("return");
    return [input, result?.value];
  });
}
function projectionTrace(gate: KnowledgeAccessGate, ordinaryEvents?: string[]) {
  const project = gate.project;
  const phases: {
    js: ReturnType<typeof resolutions>;
    native: ReturnType<typeof resolutions>;
    stats: { path: unknown; key: string }[];
    events: string[];
    result: unknown;
  }[] = [];
  gate.project = (...args) => {
    const a = js.mock.calls.length;
    const b = native.mock.calls.length;
    const c = stat.mock.calls.length;
    const e = ordinaryEvents?.length ?? 0;
    const result = project.apply(gate, args);
    phases.push({
      js: resolutions(js, a),
      native: resolutions(native, b),
      stats: stat.mock.calls.slice(c).flatMap(([input, options], i) => {
        if (!options?.bigint) return [];
        const observed = stat.mock.results[c + i];
        if (observed?.type !== "return") return [];
        const item = observed.value as BigIntStats | undefined;
        return item?.isFile() ? [{ path: input, key: searchFileKey(item) }] : [];
      }),
      events: ordinaryEvents?.slice(e) ?? [],
      result,
    });
    return result;
  };
  return {
    phases,
    restore: () => {
      gate.project = project;
    },
  };
}

test("真实受限搜索两次返回投影仅对普通POSIX命中采用独立native文件与根观察", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-projected-hit-native-"));
  const root = realpathSync.native(dir.path);
  await using f = await fixture(root);
  try {
    f.config.state = policy(100);
    const request = () => ({ capability: "vault.search", input: { query: wide, limit: 200 }, requestId: randomUUID() });
    const reference = await f.plain.call("cli", request(), undefined, cli.subject);
    expect(reference.ok).toBe(true);
    if (!reference.ok) throw new Error("普通参照索引查询失败");
    const result = reference.data as { hits: { path: string }[]; indexing: boolean };
    expect(result.hits.map(({ path }) => path)).toEqual(f.docs.map(({ path }) => path));
    const paths = f.docs.map((doc) => path.join(root, doc.path));
    const expectedStat = paths.map((absolute) => ({
      path: absolute,
      key: searchFileKey(lstatSync(absolute, { bigint: true })),
    }));
    const pairs = paths.flatMap((absolute) => [
      [absolute, absolute],
      [root, root],
    ]);
    const identityPaths: string[] = [];
    const prior = f.gate.guard;
    f.gate.guard = (...args) => {
      const guard = prior.apply(f.gate, args);
      const check = guard.searchIdentity;
      guard.searchIdentity = (...input) => {
        identityPaths.push(input[0]);
        return check(...input);
      };
      return guard;
    };
    const trace = projectionTrace(f.gate);
    clearPhysical();
    try {
      // Real Dispatcher and the same 100-authorized-row corpus, not a simulated
      // check. Run twice so no earlier root, file key or authorization can
      // serve as evidence for a new request.
      const all = f.docs.map(({ path }) => path);
      for (let round = 0; round < 2; round++) {
        identityPaths.length = 0;
        trace.phases.length = 0;
        expect(await f.guarded.call("cli", request(), undefined, cli.subject)).toEqual(reference);
        expect(identityPaths).toEqual([...all, ...all, ...all]);
        expect(trace.phases).toHaveLength(2);
        for (const phase of trace.phases) {
          expect(phase.result).toEqual(reference.data);
          expect(phase.stats).toEqual(expectedStat);
          expect(phase.native).toEqual(path.sep === "/" ? pairs : []);
          expect(phase.js).toEqual(path.sep === "/" ? [] : pairs);
        }
      }
    } finally {
      trace.restore();
      f.gate.guard = prior;
    }
  } finally {
    await f.index.close();
  }
});

test("原普通回调与实际字节核对仍按命中顺序执行，非标准根和非检索保留原解析", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-projected-hit-callback-"));
  const root = realpathSync.native(dir.path);
  await using f = await fixture(root);
  const events: string[] = [];
  const configured = policy(100);
  f.config.state = {
    ...configured,
    paths: configured.paths.map((rule) => ({
      ...rule,
      permits: (purpose, scopeAllowed, owner) => {
        events.push(`permit:${rule.path}:${purpose}:${owner}`);
        return scopeAllowed(rule.scope);
      },
    })),
    allowUnregistered: (relative, _linked, observe) => {
      events.push(`ordinary:${relative}:${!!observe}`);
      const file = f.vault.files.read(relative, "sha256");
      if (!file) return false;
      observe?.(relative, file.sha256);
      return true;
    },
  };
  try {
    const trace = projectionTrace(f.gate, events);
    try {
      const current = await f.call("cli", wide);
      verify(current, expected(f.docs, wide));
      if (!current.ok) throw new Error("普通动态文件检索失败");
      const hits = f.docs.slice(0, 5);
      const deliveryEvents = hits.flatMap((doc) => [
        `permit:${path.posix.dirname(doc.path)}:recall:false`,
        `ordinary:${doc.path}:false`,
      ]);
      expect(trace.phases).toHaveLength(2);
      for (const phase of trace.phases) {
        expect(phase.events).toEqual(deliveryEvents);
        expect(phase.result).toEqual(current.data);
      }
      const identityEvents = f.docs.flatMap((doc) => [
        `permit:${path.posix.dirname(doc.path)}:recall:false`,
        `ordinary:${doc.path}:true`,
      ]);
      // Three full live identity visits, plus two original hit-only
      // projections, preserve their existing global/callback order.
      expect(events).toEqual([
        ...identityEvents,
        ...identityEvents,
        ...deliveryEvents,
        ...identityEvents,
        ...deliveryEvents,
      ]);

      // A normal trailing separator means the native root text is not exact.
      // Prove the original resolver executes, without inventing file mutations
      // or drawing a new authorization conclusion from prior observations.
      const rawRoot = root + path.sep;
      const fallback = new KnowledgeAccessGate(
        rawRoot,
        () => policy(100),
        () => f.config.selected,
      );
      const expectedJs = hits.flatMap((doc) => {
        const absolute = path.join(root, doc.path);
        return [
          [absolute, absolute],
          [rawRoot, root],
        ];
      });
      const fallbackTrace = projectionTrace(fallback);
      try {
        clearPhysical();
        expect(fallback.project(cli, "vault.search", undefined, current.data, true)).toEqual(current.data);
        expect(fallbackTrace.phases[0]?.js).toEqual(expectedJs);
        expect(fallbackTrace.phases[0]?.stats.map(({ path }) => path)).toEqual(
          hits.map((doc) => path.join(root, doc.path)),
        );
      } finally {
        fallbackTrace.restore();
      }

      // The ordinary non-search path still uses the original JS resolver.
      const generic = new KnowledgeAccessGate(
        root,
        () => policy(100),
        () => f.config.selected,
      );
      const doc = hits[0]!;
      const actualAbsolute = path.join(root, doc.path);
      const actual = { path: doc.path, text: doc.body };
      const nonSearchTrace = projectionTrace(generic);
      try {
        clearPhysical();
        expect(generic.project(cli, "vault.readFile", undefined, actual)).toEqual(actual);
        expect(nonSearchTrace.phases[0]?.js).toEqual([
          [actualAbsolute, actualAbsolute],
          [root, root],
        ]);
        expect(nonSearchTrace.phases[0]?.native).toEqual([]);
      } finally {
        nonSearchTrace.restore();
      }
    } finally {
      trace.restore();
    }
  } finally {
    await f.index.close();
  }
});
