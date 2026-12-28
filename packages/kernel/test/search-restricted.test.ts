import {
  linkSync,
  fstatSync,
  lstatSync,
  openSync,
  utimesSync,
  mkdtempDisposableSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { VaultIndex } from "@huhu/vault";
import * as storage from "@huhu/vault";
import { expect, test, vi } from "vitest";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    openSync: vi.fn(fs.openSync),
    lstatSync: vi.fn(fs.lstatSync),
    fstatSync: vi.fn(fs.fstatSync),
  };
});
import { GatewayAudit } from "../src/index.js";
import {
  cli,
  expected,
  fixture,
  policy,
  rare,
  rates,
  verifiedRule,
  verify,
  wide,
} from "./search-restricted-fixture.js";

const workspace = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-restricted-"));

// The native path primitive must still inspect the current root and the
// admitted ordinary file on every search identity check, including warm calls.
test("检索身份逐次通过原生实际路径查询并保留普通文件核验", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const target = f.docs[0]!;
  const absolute = path.join(dir.path, target.path);
  const guard = f.gate.guard(cli);
  const native = vi.spyOn(storage, "resolveSearchIdentityPath");
  native.mockClear();
  vi.mocked(lstatSync).mockClear();
  for (let n = 0; n < 2; n++) {
    const identity = guard.searchIdentity(target.path);
    expect(identity).toMatchObject({ realRelative: target.path, dynamic: false });
    if (!identity) throw new Error("预期获准的普通文件");
    expect(identity.stat.isFile()).toBe(true);
    expect(identity.stat.nlink).toBe(1n);
  }
  expect(native.mock.calls.map(([file]) => file)).toEqual([absolute, dir.path, absolute, dir.path]);
  expect(vi.mocked(lstatSync).mock.calls.filter(([, options]) => options?.bigint)).toHaveLength(2);
});

test("检索身份观察到文件或根失败后不以第二次查询绕过拒绝", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const target = f.docs[0]!.path;
  const file = path.join(dir.path, target);
  const guard = f.gate.guard(cli);
  const resolve = vi.spyOn(storage, "resolveSearchIdentityPath").mockClear();
  const stat = vi.mocked(lstatSync).mockClear();
  const fail = (): never => {
    throw new Error("synthetic lookup failure");
  };
  try {
    resolve.mockImplementationOnce(fail);
    expect(guard.searchIdentity(target)).toBe(false);
    expect(resolve.mock.calls).toEqual([[file]]);
    resolve.mockClear().mockReturnValueOnce(file).mockImplementationOnce(fail);
    expect(guard.searchIdentity(target)).toBe(false);
    expect(resolve.mock.calls).toEqual([[file], [dir.path]]);
    expect(stat.mock.calls.filter(([, options]) => options?.bigint)).toHaveLength(0);
    resolve.mockClear();
    expect(guard.searchIdentity(target)).toMatchObject({ realRelative: target, dynamic: false });
    expect(resolve.mock.calls).toEqual([[file], [dir.path]]);
  } finally {
    resolve.mockRestore();
  }
});

test.each(["current", "externalRestricted", "permits", "allowUnregistered"] as const)(
  "静态修订不变，%s 在评分后撤权时整页失效",
  async (callback) => {
    using dir = workspace();
    await using f = await fixture(dir.path);
    for (const [position, term] of [
      [21, rare],
      [21, wide],
      [0, wide],
    ] as const) {
      const target = f.docs[position]!;
      const state = policy(50);
      let permitted = true;
      const check = () => {
        queueMicrotask(() => {
          permitted = false;
        });
        return permitted;
      };
      if (callback === "allowUnregistered") state.allowUnregistered = (path) => path !== target.path || check();
      else {
        const rule = verifiedRule(f.vault, target.path);
        if (callback === "externalRestricted") rule.externalRestricted = () => !check();
        else rule[callback] = check;
        state.paths = [...state.paths, rule];
      }
      f.config.state = state;
      const result = await f.call("cli", term);
      expect(permitted).toBe(false);
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      expect(JSON.stringify(result)).not.toContain(target.path);
      verify(
        await f.call("cli", term),
        expected(
          f.docs.slice(0, 50).filter((doc) => doc !== target),
          term,
        ),
      );
    }
  },
);

test("非命中行在评分后被同内容原子替换，授权不变也拒绝交付旧页", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const target = f.docs[21]!;
  const replacement = path.join(dir.path, "replacement");
  writeFileSync(replacement, target.body);
  let scheduled = false;
  f.config.state.allowUnregistered = (relative) => {
    if (relative === target.path && !scheduled) {
      scheduled = true;
      queueMicrotask(() => renameSync(replacement, path.join(dir.path, relative)));
    }
    return true;
  };
  expect(await f.call("cli", rare)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  expect(scheduled).toBe(true);
  verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
});

test("显式开放、守卫分支、两主体各自的可见语料与合法空集", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  for (const entry of ["cli", "http"] as const) {
    f.config.exposed = false;
    expect(f.guarded.discover(entry).some((def) => def.name === "vault.search")).toBe(false);
    expect(await f.call(entry)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    f.config.exposed = true;
    expect(f.guarded.discover(entry).some((def) => def.name === "vault.search")).toBe(true);
  }
  for (const percent of rates) {
    f.config.state = policy(percent);
    expect(f.gate.guard(cli)).toMatchObject({ active: true, deniesBulk: true });
    for (const query of [wide, rare, "absent"]) {
      const [a, b] = await Promise.all([f.call("cli", query), f.call("http", query)]);
      verify(a, expected(f.docs.slice(0, percent), query));
      verify(b, expected(f.docs.slice(percent), query));
    }
  }
  f.config.state = policy(0);
  const all = expected(f.docs, rare);
  verify(await f.call("desktop", rare), all);
  verify(await f.call("cli", rare, false), all);
  f.config.state = { ...policy(0), paths: [], roots: [] };
  expect(f.gate.guard(cli)).toMatchObject({ active: true, deniesBulk: false });
  verify(await f.call("cli", rare), all);
});

test("对照会拒绝相同集合错序、错分、错字段、少行及错误状态", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const ref = expected(f.docs.slice(0, 50), wide);
  verify(await f.call("cli"), ref);
  const [first, ...rest] = ref.hits;
  for (const hits of [
    [...ref.hits].reverse(),
    [{ ...first!, score: 0 }, ...rest],
    [{ ...first!, id: "task-fake" }, ...rest],
    rest,
  ])
    expect(() => verify({ ok: true, data: { ...ref, hits } }, ref)).toThrow();
  f.config.exposed = false;
  const denied = await f.call("cli");
  expect(() => verify(denied, expected([], wide))).toThrow();
});

test("同大小替换、硬链接、真实路径跨域和恢复均重验，撤权发生在扫描期间", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const first = f.docs[0]!;
  const absolute = path.join(dir.path, first.path);
  const original = expected(f.docs.slice(0, 50), rare);
  const empty = expected([], rare);
  const rule = verifiedRule(f.vault, first.path);
  f.config.state = { ...policy(50), paths: [...policy(50).paths, rule] };
  verify(await f.call("cli", rare), original);
  // Keep the index unchanged. A stale indexed hit must not disclose old bytes.
  writeFileSync(absolute, first.body.replace("project", "changed"));
  verify(await f.call("cli", rare), empty);
  writeFileSync(absolute, first.body);
  const second = path.join(dir.path, "hard.md");
  linkSync(absolute, second);
  verify(await f.call("cli", rare), empty);
  unlinkSync(second);
  verify(await f.call("cli", rare), original);

  if (process.platform !== "win32") {
    unlinkSync(absolute);
    symlinkSync(path.join(dir.path, f.docs[50]!.path), absolute);
    f.config.state = policy(50);
    expect(f.gate.guard(cli).allowPath(first.path)).toBe(false);
    verify(await f.call("cli", rare), empty);
    unlinkSync(absolute);
    writeFileSync(absolute, first.body);
    verify(await f.call("cli", rare), original);
  }

  let changed = false;
  const revoking = {
    ...rule,
    current: () => {
      changed = true;
      f.config.state = { ...policy(0), revision: 2, grants: [] };
      return true;
    },
  };
  f.config.state = { ...policy(50), paths: [...policy(50).paths, revoking] };
  const revoked = await f.call("cli", rare);
  expect(changed).toBe(true);
  expect(revoked).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  expect(JSON.stringify(revoked)).not.toContain(first.path);
  verify(await f.call("cli", rare), empty);
});

test("同一次外部检索的 499、500、501 条审计，保留最近窗口、失败码和重开顺序", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 100, 498);
  const records = [...f.audit.list()];
  expect(records).toStrictEqual(f.seeds);
  verify(await f.call("desktop", rare), expected(f.docs, rare));
  expect(f.audit.list()).toStrictEqual(records);
  for (const entry of ["cli", "http", "cli", "http"] as const) {
    f.config.exposed = records.length < 500 || entry === "http";
    const result = await f.call(entry, rare);
    if (f.config.exposed) verify(result, expected(entry === "cli" ? f.docs.slice(0, 50) : f.docs.slice(50), rare));
    else expect(result).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    const latest = f.audit.list().at(-1)!;
    expect(latest).toStrictEqual({
      at: expect.any(String),
      entry,
      capability: "vault.search",
      code: f.config.exposed ? "OK" : "CAPABILITY_NOT_EXPOSED",
      ms: expect.any(Number),
    });
    records.push(latest);
    const window = records.slice(-500);
    expect(f.audit.list()).toStrictEqual(window);
    expect(new GatewayAudit(f.file).list()).toStrictEqual(window);
    // 持久化文件按批压缩，窗口溢出时仍须只追加本次审计，不能每次重写。
    const raw = readFileSync(f.file, "utf8");
    expect(
      raw
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    ).toStrictEqual(records);
    expect(raw).not.toContain(rare);
    expect(raw).not.toContain(f.docs[0]!.path);
  }
  while (records.length < 626) {
    const row = { ...records.at(-1)!, ms: records.length };
    f.audit.add(row);
    records.push(row);
  }
  const compacted = records.slice(-500);
  expect(f.audit.list()).toStrictEqual(compacted);
  expect(new GatewayAudit(f.file).list()).toStrictEqual(compacted);
  expect(readFileSync(f.file, "utf8")).toBe(compacted.map((row) => JSON.stringify(row) + "\n").join(""));
});

test.each([
  [0, rare, 50, "current"],
  [21, rare, 50, "replace"],
  [21, wide, 50, "static"],
  [0, wide, 100, "title"],
  [21, wide, 100, "kind"],
  [0, rare, 50, "masked"],
  [0, rare, 50, "callback"],
] as const)("入库源不匹配时在评分前拒绝 %i %s %i %s", async (position, term, percent, mode) => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const target = f.docs[position]!;
  const file = path.join(dir.path, target.path);
  const time = new Date("2026-01-01T00:00:00Z");
  utimesSync(file, time, time);
  if (mode === "kind") writeFileSync(file, "---\nhuhu: {kind: task, id: task-example}\n---\n" + target.body);
  f.index.refreshPaths([target.path]);
  const prior = lstatSync(file, { bigint: true });
  const state = policy(percent);
  const rule = verifiedRule(f.vault, target.path);
  if (mode === "current" || mode === "masked") {
    f.config.state = { ...state, paths: [...state.paths, { ...rule, current: () => false }] };
    verify(
      await f.call("cli", term),
      expected(
        f.docs.slice(0, percent).filter((doc) => doc !== target),
        term,
      ),
    );
  } else {
    f.config.state = state;
    expect((await f.call("cli", term)).ok).toBe(true);
  }
  const content =
    mode === "title"
      ? "---\ntitle: public\ntags: [visible]\n---\ncommon"
      : target.body.replace(target.marker, "x".repeat(target.marker.length));
  const change = () => {
    if (mode === "replace") {
      writeFileSync(file + ".new", content);
      renameSync(file + ".new", file);
    } else writeFileSync(file, content);
    utimesSync(file, time, time);
  };
  let changed = false;
  if (mode === "callback") {
    state.allowUnregistered = (relative) => {
      if (relative === target.path && !changed) {
        changed = true;
        change();
      }
      return true;
    };
  } else change();
  if (mode === "current" || mode === "masked" || mode === "replace") {
    state.paths = [...state.paths, verifiedRule(f.vault, target.path)];
  }
  f.config.state = state;
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  if (mode === "masked") {
    let descriptor: number | undefined;
    vi.mocked(openSync).mockImplementation((p, ...args) => {
      const fd = disk.openSync(p, ...args);
      if (p === file) descriptor = fd;
      return fd;
    });
    vi.mocked(lstatSync).mockImplementation((p, ...args) =>
      p === file && args[0]?.bigint ? prior : disk.lstatSync(p, ...args),
    );
    vi.mocked(fstatSync).mockImplementation((fd, ...args) =>
      fd === descriptor && args[0]?.bigint ? prior : disk.fstatSync(fd, ...args),
    );
  }
  const run = () =>
    mode === "kind"
      ? f.guarded.call(
          "cli",
          { capability: "vault.search", input: { query: term, limit: 5, kind: "note" }, requestId: "kind" },
          undefined,
          cli.subject,
        )
      : f.call("cli", term);
  const prepare = vi.spyOn(DatabaseSync.prototype, "prepare");
  try {
    const result = await run();
    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(JSON.stringify(result)).not.toContain(target.title);
    expect(JSON.stringify(result)).not.toContain(target.path);
    expect(prepare.mock.calls.filter(([sql]) => /bm25\(/i.test(sql))).toEqual([]);
  } finally {
    prepare.mockRestore();
    vi.mocked(lstatSync).mockReset();
    vi.mocked(fstatSync).mockReset();
    vi.mocked(openSync).mockReset();
  }
  if (mode === "callback") expect(changed).toBe(true);
  expect(f.index.refreshPaths([target.path])).toEqual(new Set());
  const fresh = new VaultIndex(dir.path);
  try {
    fresh.refreshPaths(f.docs.slice(0, percent).map((d) => d.path));
    const expectedPage = fresh.query(term, { limit: 5, ...(mode === "kind" && { kind: "note" }) });
    const answer = await run();
    if (!answer.ok) throw new Error(JSON.stringify(answer.error));
    expect(answer.data).toStrictEqual({
      ...expectedPage,
      hits: expectedPage.hits.map((hit) => ({ ...hit, archive: false })),
    });
  } finally {
    await fresh.close();
  }
});

test("入库源静态热查询不复读正文，弱身份仅核本路径，授权回调摘要不跨文档", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const doc = f.docs[0]!;
  const file = path.join(dir.path, doc.path);
  const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
  verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
  vi.mocked(openSync).mockClear();
  verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
  expect(vi.mocked(openSync).mock.calls.filter(([p]) => String(p).endsWith(".md"))).toEqual([]);
  const weak = Object.assign(disk.lstatSync(file, { bigint: true }), { ino: 0n });
  vi.mocked(lstatSync).mockImplementation((p, ...args) =>
    p === file && args[0]?.bigint ? weak : disk.lstatSync(p, ...args),
  );
  try {
    const result = await f.call("cli", rare);
    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(
      vi
        .mocked(openSync)
        .mock.calls.filter(([p]) => String(p).endsWith(".md"))
        .map(([p]) => p),
    ).toEqual([file]);
  } finally {
    vi.mocked(lstatSync).mockReset();
  }
  f.config.state.allowUnregistered = (relative, _linked, observe) => {
    const live = f.vault.files.read(relative, "sha256")!;
    observe?.(relative, live.sha256);
    observe?.("other.md", "different");
    return true;
  };
  vi.mocked(openSync).mockClear();
  verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
  expect(vi.mocked(openSync).mock.calls.filter(([p]) => String(p).endsWith(".md"))).toEqual([]);
  f.config.state.allowUnregistered = (relative, _linked, observe) => {
    if (relative === doc.path) {
      observe?.(relative, "a");
      observe?.(relative, "b");
    }
    return true;
  };
  expect(await f.call("cli", rare)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
});

test("入库源不可见项变化不影响当前主体，移走和同域链接不能授权旧行", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const a = f.docs[0]!;
  const file = path.join(dir.path, a.path);
  writeFileSync(file, "not allowed");
  verify(await f.call("http", wide), expected(f.docs.slice(50), wide));
  expect(await f.call("cli", rare)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  unlinkSync(file);
  verify(await f.call("cli", rare), expected(f.docs.slice(1, 50), rare));
  if (process.platform !== "win32") {
    symlinkSync(path.join(dir.path, f.docs[2]!.path), file);
    expect(await f.call("cli", rare)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    f.index.refreshPaths([a.path]);
    verify(await f.call("cli", rare), expected(f.docs.slice(1, 50), rare));
  }
});

test("受限检索逐次核对祖先目录链接，撤回后不再复用旧命中和评分", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const first = f.docs[0]!;
  const file = path.join(dir.path, first.path);
  const folder = path.dirname(file);
  const parked = path.join(dir.path, path.posix.dirname(f.docs[50]!.path), "moved");
  const guard = f.gate.guard(cli);
  const visible = f.docs.slice(0, 50);
  const rest = visible.slice(1);
  const check = async (docs: typeof visible) => {
    // 第二篇始终可见，用它的单命中分值核对参与 BM25 的文档数。
    for (const term of [rare, f.docs[1]!.marker]) verify(await f.call("cli", term), expected(docs, term));
  };
  expect(guard.searchIdentity(first.path)).toMatchObject({ realRelative: first.path });
  await check(visible);

  // 保留原件与索引，只将第一篇的父目录移入另一授权范围，再从原处链接过去。
  renameSync(folder, parked);
  symlinkSync(parked, folder, process.platform === "win32" ? "junction" : "dir");
  try {
    expect(lstatSync(folder).isSymbolicLink()).toBe(true);
    expect(lstatSync(file).isFile()).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(first.body);
    expect(guard.allowPath(first.path)).toBe(false);
    expect(guard.searchIdentity(first.path)).toBe(false);
    await check(rest);
  } finally {
    unlinkSync(folder);
    renameSync(parked, folder);
  }
  expect(guard.searchIdentity(first.path)).toMatchObject({ realRelative: first.path });
  await check(visible);

  const state = policy(50);
  f.config.state = {
    ...state,
    revision: 2,
    paths: state.paths.map((rule) =>
      rule.path === path.posix.dirname(first.path) ? { ...rule, state: "withdrawn" } : rule,
    ),
  };
  expect(f.gate.guard(cli).searchIdentity(first.path)).toBe(false);
  await check(rest);
  f.config.state = { ...policy(50), revision: 3 };
  await check(visible);
});

test.each(["cli", "http"] as const)("S3 %s 只关搜索工具，在途读取失效且审计拒绝，重新开放后恢复", async (entry) => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const page = expected(entry === "cli" ? f.docs.slice(0, 50) : f.docs.slice(50), wide);
  verify(await f.call(entry), page);
  let queued = false;
  f.config.state.allowUnregistered = () => {
    if (!queued) {
      queued = true;
      queueMicrotask(() => {
        f.config.exposed = false;
      });
    }
    return true;
  };
  const answer = await f.call(entry);
  expect(queued).toBe(true);
  expect(answer).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  expect(answer).not.toHaveProperty("data");
  expect(f.audit.list().at(-1)).toMatchObject({ entry, capability: "vault.search", code: "CAPABILITY_NOT_EXPOSED" });
  f.config.exposed = true;
  verify(await f.call(entry), page);
});

test("相同可见语料按当前主体和政策描述隔离评分分区，仍逐次核验权限", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  const state = policy(50);
  // Both admitted subjects see precisely the same ordinary corpus in this
  // fixture. Their private partition keys must nevertheless differ.
  f.config.state = {
    ...state,
    grants: state.grants.map((grant) => ({ ...grant, scope: state.grants[0]!.scope })),
  };
  const query = vi.spyOn(f.index, "query");
  const ref = expected(f.docs.slice(0, 50), wide);
  const run = async (entry: "cli" | "http") => {
    const guard = f.gate.guard(f.actor(entry));
    verify(await f.call(entry, wide), ref);
    const options = query.mock.calls.at(-1)?.[1];
    expect(options?.allow).toBeTypeOf("function");
    expect(options?.scopeKey).toBe(JSON.stringify([entry, guard.policyStamp]));
    expect(options?.policyStamp).toBe(guard.stamp);
    return { scope: options?.scopeKey, policy: options?.policyStamp };
  };
  try {
    const first = await run("cli");
    expect(await run("cli")).toEqual(first);
    const other = await run("http");
    expect(other.scope).not.toBe(first.scope);
    f.config.state = { ...f.config.state, revision: 2 };
    const next = await run("cli");
    expect(next.scope).toBe(first.scope);
    expect(next.policy).not.toBe(first.policy);
    f.config.state = { ...policy(0), revision: 3 };
    verify(await f.call("cli", wide), expected([], wide));
  } finally {
    query.mockRestore();
  }
});
