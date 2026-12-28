import { randomUUID } from "node:crypto";
import {
  type BigIntStats,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempDisposableSync,
  realpathSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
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
  native.mockReset();
  js.mockReset();
  stat.mockReset();
}

function nativeFailures(absolute: string, root: string) {
  return [
    () =>
      native.mockImplementationOnce(() => {
        throw new Error("unavailable");
      }),
    () => native.mockReturnValueOnce(absolute.toLowerCase()),
    () => native.mockReturnValueOnce(absolute).mockReturnValueOnce(root + path.sep),
  ];
}

function listing(root: string) {
  const relative = "Scoped/g1/note.md";
  const absolute = path.join(root, relative);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, "current");
  const allowed = vi.fn(() => true);
  const state = { ...policy(1), allowUnregistered: allowed };
  const gate = new KnowledgeAccessGate(
    root,
    () => state,
    () => ["scope-examplea"],
  );
  const notes = (file = relative) => gate.project(cli, "notes.list", undefined, [{ path: file }]);
  const tree = (file = relative) =>
    gate.project(cli, "vault.indexSnapshot", undefined, { entries: [{ type: "file", path: file }] });
  return { relative, absolute, allowed, gate, notes, tree };
}

test("列表的每次交付都重新解析普通文件与库根，重新检查文件身份和动态授权", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-list-delivery-"));
  const root = realpathSync.native(dir.path);
  const { notes, tree, relative, absolute, allowed } = listing(root);
  const files = [{ type: "file", path: relative }];
  for (const permitted of [true, false, true]) {
    allowed.mockReturnValue(permitted);
    allowed.mockClear();
    clearPhysical();
    expect(notes()).toEqual(permitted ? [{ path: relative }] : []);
    expect(tree()).toEqual({ entries: permitted ? files : [] });
    expect(allowed).toHaveBeenCalledTimes(2);
    const visits = [[absolute], [root], [absolute], [root]];
    const local = process.platform === "win32" && localRoot(root);
    expect(native.mock.calls).toEqual(local ? visits : []);
    expect(js.mock.calls).toEqual(local ? [] : visits);
    expect(stat.mock.calls.filter(([, option]) => option?.bigint)).toEqual([
      [absolute, { bigint: true }],
      [absolute, { bigint: true }],
    ]);
  }
});

test("列表两轮间增加硬链接或替换为越权目录时不能沿用旧结论", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-list-replace-"));
  const root = realpathSync.native(dir.path);
  const { notes, tree, relative, absolute } = listing(root);
  expect(notes()).toHaveLength(1);
  const duplicate = path.join(root, "other.md");
  linkSync(absolute, duplicate);
  expect(notes()).toEqual([]);
  expect(tree()).toEqual({ entries: [] });
  unlinkSync(duplicate);
  expect(notes()).toHaveLength(1);
  const hidden = path.join(root, "Scoped", "g100");
  mkdirSync(hidden);
  writeFileSync(path.join(hidden, "note.md"), "restricted");
  const junction = path.dirname(absolute);
  renameSync(junction, junction + "-old");
  symlinkSync(hidden, junction, process.platform === "win32" ? "junction" : "dir");
  expect(notes(relative)).toEqual([]);
  expect(tree(relative)).toEqual({ entries: [] });
});

test("目录、原始路径和其他能力保留原解析，列表观察不完整时仍由原解析复核", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-list-objects-"));
  const root = realpathSync.native(dir.path);
  const { notes, gate, relative, absolute } = listing(root);
  const folders = { entries: [{ path: "Scoped/g1", type: "dir" }] };
  const row = { path: relative };
  clearPhysical();
  expect(gate.project(cli, "vault.indexSnapshot", undefined, folders)).toEqual(folders);
  expect(gate.project(cli, "notes.read", undefined, row)).toEqual(row);
  expect(gate.project(cli, "notes.list", undefined, [relative])).toEqual([relative]);
  expect(notes("Scoped/./g1/note.md")).toHaveLength(1);
  expect(native.mock.calls).toEqual([]);
  if (process.platform !== "win32" || !localRoot(root)) return;
  for (const simulate of nativeFailures(absolute, root)) {
    clearPhysical();
    simulate();
    expect(notes()).toEqual([row]);
    expect(native).toHaveBeenCalled();
    expect(js.mock.calls).toEqual([[absolute], [root]]);
  }
});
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

// Test roots below are already resolved. Windows UNC and device paths
// deliberately retain the general resolver even when their spelling is exact.
const localRoot = (root: string) => path.sep === "/" || /^[a-z]:\\/i.test(root);

test("命中投影按次重查动态授权、硬链接和越权父目录，不交付部分排名", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-projection-change-"));
  const root = realpathSync.native(dir.path);
  const { gate, relative, absolute, allowed } = listing(root);
  const sibling = "public.md";
  writeFileSync(path.join(root, sibling), "visible");
  const page = {
    indexing: false,
    hits: [sibling, relative].map((path) => ({ path, kind: "note", title: path, score: 1, archive: false })),
  };
  const project = () => gate.project(cli, "vault.search", undefined, page, true);
  expect(project()).toEqual(page);
  allowed.mockReturnValueOnce(true).mockReturnValueOnce(false);
  expect(project).toThrow("资料不存在或不可访问");
  expect(project()).toEqual(page);

  const duplicate = path.join(root, "duplicate.md");
  linkSync(absolute, duplicate);
  expect(project).toThrow("资料不存在或不可访问");
  unlinkSync(duplicate);
  expect(project()).toEqual(page);

  const hidden = path.join(root, "Scoped", "g100");
  mkdirSync(hidden);
  writeFileSync(path.join(hidden, "note.md"), "restricted");
  const parent = path.dirname(absolute);
  renameSync(parent, parent + "-old");
  symlinkSync(hidden, parent, process.platform === "win32" ? "junction" : "dir");
  clearPhysical();
  expect(project).toThrow("资料不存在或不可访问");
  expect(js.mock.calls).toContainEqual([absolute]);
  expect(js.mock.calls).toContainEqual([root]);
});

test.each(["EIO", "EACCES", "hardlink", "symlink"])(
  "首次命中状态为 %s 时拒绝整页，不借第二次正常状态交付",
  (failure) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-projection-stat-"));
    const root = realpathSync.native(dir.path);
    const { gate, relative, absolute } = listing(root);
    const page = { indexing: false, hits: [{ path: relative }] };
    const record = lstatSync(absolute, { bigint: true });
    clearPhysical();
    stat.mockImplementationOnce(() => {
      if (failure === "hardlink") return Object.assign(record, { nlink: 2n });
      if (failure === "symlink") return Object.assign(record, { isFile: () => false, isSymbolicLink: () => true });
      throw Object.assign(new Error(failure), { code: failure });
    });
    const project = () => gate.project(cli, "vault.search", undefined, page, true);
    expect(project).toThrow("资料不存在或不可访问");
    expect(stat.mock.calls).toEqual([[absolute, { bigint: true }]]);
    expect(project()).toEqual(page);
  },
);

test("设备根与网络根的检索投影沿用原解析，不向外部路径发出请求", () => {
  if (process.platform !== "win32") return;
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-root-kind-"));
  const root = realpathSync.native(dir.path);
  const { relative, absolute } = listing(root);
  const page = { indexing: false, hits: [{ path: relative }] };
  for (const spelling of [path.toNamespacedPath(root), String.raw`\\example.invalid\fixture`]) {
    const gate = new KnowledgeAccessGate(
      spelling,
      () => policy(1),
      () => ["scope-examplea"],
    );
    clearPhysical();
    js.mockReturnValueOnce(absolute).mockReturnValueOnce(root);
    native.mockImplementation(() => {
      throw new Error("unexpected native lookup");
    });
    try {
      expect(gate.project(cli, "vault.search", undefined, page, true)).toEqual(page);
      expect(native).not.toHaveBeenCalled();
      expect(js.mock.calls).toEqual([[path.join(spelling, relative)], [spelling]]);
      expect(stat.mock.calls).toEqual([[absolute, { bigint: true }]]);
    } finally {
      clearPhysical();
    }
  }
});

test("普通检索命中的原生解析异常或拼写不一致时重新核对文件和根", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-projection-fallback-"));
  const root = realpathSync.native(dir.path);
  const { gate, relative, absolute } = listing(root);
  const page = { indexing: false, hits: [{ path: relative }] };
  if (!localRoot(root)) {
    clearPhysical();
    expect(gate.project(cli, "vault.search", undefined, page, true)).toEqual(page);
    expect(native).not.toHaveBeenCalled();
    expect(js.mock.calls).toEqual([[absolute], [root]]);
    return;
  }
  for (const simulate of nativeFailures(absolute, root)) {
    clearPhysical();
    simulate();
    expect(gate.project(cli, "vault.search", undefined, page, true)).toEqual(page);
    expect(native).toHaveBeenCalledWith(absolute);
    expect(js.mock.calls).toEqual([[absolute], [root]]);
  }
});

test("真实受限搜索两次返回投影对普通命中独立核对原生文件与根路径", async () => {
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
          expect(phase.native).toEqual(localRoot(root) ? pairs : []);
          expect(phase.js).toEqual(localRoot(root) ? [] : pairs);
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
