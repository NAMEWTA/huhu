import {
  linkSync,
  mkdtempDisposableSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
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
