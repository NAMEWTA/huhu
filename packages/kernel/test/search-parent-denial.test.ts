import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import * as kernel from "../src/index.js";
import { cli, expected, fixture, policy, rare, verify, wide } from "./search-restricted-fixture.js";

const workspace = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-denied-parent-"));
const groupDenied = (guard: ReturnType<Awaited<ReturnType<typeof fixture>>["gate"]["guard"]>, parent: string) =>
  (guard as typeof guard & { searchParentDenied?: (parent: string) => boolean }).searchParentDenied?.(parent) === true;

test("当前祖先逻辑拒绝包含后代具体许可，范围变化后重新检查整个可见语料", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const first = f.docs[0]!;
  const ancestor = path.posix.dirname(first.path);
  try {
    const granted = policy(1).paths[0]!;
    const denied = policy(0);
    f.config.state = { ...denied, paths: [...denied.paths, { ...granted, path: first.path }] };
    const guard = f.gate.guard(cli);
    // More specific admission does not undo the original ancestor denial.
    expect(guard.searchIdentity(first.path)).toBe(false);
    expect(groupDenied(guard, ancestor)).toBe(true);
    expect(groupDenied(guard, ancestor.toUpperCase())).toBe(true);
    verify(await f.call("cli", wide), expected([], wide));
    const allowed = policy(1);
    f.config.state = {
      ...allowed,
      revision: 2,
      paths: [...allowed.paths, { ...granted, path: first.path, state: "withdrawn" }],
    };
    expect(groupDenied(f.gate.guard(cli), ancestor)).toBe(false);
    verify(await f.call("cli", wide), expected(f.docs.slice(1, 2), wide));
    f.config.state = { ...policy(1), revision: 3 };
    verify(await f.call("cli", wide), expected(f.docs.slice(0, 2), wide));
  } finally {
    await f.index.close();
  }
});

test("一般普通编辑不改变已拒绝目录的排名，重新许可时原真实内容核验仍成立", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const changed = f.docs[21]!;
  try {
    f.config.state = policy(1);
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 2), rare));
    // An ordinary editor changes a presently inaccessible source. Its stale
    // row cannot affect the current authorized corpus or later disclosed hit.
    writeFileSync(path.join(dir.path, changed.path), changed.body.replace(changed.marker, "ordinaryfreshmarker"));
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 2), rare));
    f.config.state = { ...policy(50), revision: 2 };
    expect(await f.call("cli", "ordinaryfreshmarker")).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    f.index.refreshPaths([changed.path]);
    const result = await f.call("cli", "ordinaryfreshmarker");
    expect(result).toMatchObject({ ok: true, data: { hits: [{ path: changed.path, title: changed.title }] } });
    const old = await f.call("cli", changed.marker);
    expect(old).toMatchObject({ ok: true, data: { hits: [] } });
  } finally {
    await f.index.close();
  }
});

test("动态普通读证场景不启用静态组裁剪，三次原候选身份核验及真实回读均保留", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const visited: string[] = [];
  const original = f.gate.guard;
  f.gate.guard = (...args) => {
    const guard = original.apply(f.gate, args);
    const identity = guard.searchIdentity;
    guard.searchIdentity = (...params) => {
      visited.push(params[0]);
      return identity(...params);
    };
    return guard;
  };
  try {
    const state = policy(1);
    f.config.state = {
      ...state,
      // A real ordinary read callback; no synthetic grants or mocked bytes.
      allowUnregistered: (relative, _linked, observe) => {
        const bytes = f.vault.files.read(relative, "sha256");
        if (!bytes) return false;
        observe?.(relative, bytes.sha256);
        return true;
      },
    };
    const parent = path.posix.dirname(f.docs.at(-1)!.path);
    expect(groupDenied(f.gate.guard(cli), parent)).toBe(false);
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 2), rare));
    const paths = f.docs.map((doc) => doc.path);
    expect(visited).toEqual([...paths, ...paths, ...paths]);
  } finally {
    f.gate.guard = original;
    await f.index.close();
  }
});

test("重新装载普通动态策略后未确认的旧拒绝组沿原全局次序重新逐文件核验", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const visited: string[] = [];
  const originalGuard = f.gate.guard;
  const originalQuery = f.index.query;
  f.gate.guard = (...args) => {
    const guard = originalGuard.apply(f.gate, args);
    const identity = guard.searchIdentity;
    guard.searchIdentity = (...params) => {
      visited.push(params[0]);
      return identity(...params);
    };
    return guard;
  };
  try {
    f.config.state = policy(10);
    // A normal authority refresh between ranking and delivery changes its
    // ordinary byte-observation provider, not the recorded grant.
    f.index.query = (...args) => {
      const result = originalQuery.apply(f.index, args);
      f.config.state = {
        ...policy(10),
        allowUnregistered: (relative, _linked, observe) => {
          const bytes = f.vault.files.read(relative, "sha256");
          if (!bytes) return false;
          observe?.(relative, bytes.sha256);
          return true;
        },
      };
      return result;
    };
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 20), rare));
    const paths = f.docs.map((doc) => doc.path);
    expect(visited).toEqual([...paths.slice(0, 20), ...paths, ...paths]);
  } finally {
    f.index.query = originalQuery;
    f.gate.guard = originalGuard;
    await f.index.close();
  }
});

test("权威发布不可变逻辑快照后动态正文读取只用于当前获准文件，保存选择撤销仍即时生效", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const publish = (
    kernel as typeof kernel & {
      publishKnowledgeSearchRules?: (state: ReturnType<typeof policy>) => ReturnType<typeof policy>;
    }
  ).publishKnowledgeSearchRules;
  expect(publish).toBeTypeOf("function");
  if (!publish) throw new Error("缺少权威发布合同");
  const visited: string[] = [];
  const original = f.gate.guard;
  f.gate.guard = (...args) => {
    const guard = original.apply(f.gate, args);
    const identity = guard.searchIdentity;
    guard.searchIdentity = (...params) => {
      visited.push(params[0]);
      return identity(...params);
    };
    return guard;
  };
  const oldSelection = f.config.selected;
  try {
    const reads: string[] = [];
    const plain = {
      ...policy(10),
      allowUnregistered: (
        relative: string,
        _linked: (path: string) => boolean,
        observe?: (path: string, digest: string) => void,
      ) => {
        const bytes = f.vault.files.read(relative, "sha256");
        if (!bytes) return false;
        reads.push(relative);
        observe?.(relative, bytes.sha256);
        return true;
      },
    };
    f.config.state = publish(plain);
    expect(groupDenied(f.gate.guard(cli), path.posix.dirname(f.docs.at(-1)!.path))).toBe(true);
    const admitted = f.docs.slice(0, 20).map((doc) => doc.path);
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 20), rare));
    expect(visited).toEqual([...admitted, ...admitted, ...admitted]);
    expect(reads.length).toBeGreaterThanOrEqual(3 * admitted.length);
    expect(new Set(reads)).toEqual(new Set(admitted));
    // Both current selection and a newly published actual policy are fresh facts.
    f.config.selected = Object.freeze([]);
    visited.length = 0;
    reads.length = 0;
    verify(await f.call("cli", rare), expected([], rare));
    expect(visited).toEqual([]);
    expect(reads).toEqual([]);
    f.config.selected = oldSelection;
    f.config.state = publish({ ...plain, revision: 2, grants: [] });
    verify(await f.call("cli", wide), expected([], wide));
    expect(visited).toEqual([]);
    expect(reads).toEqual([]);
    // A mutable selection cannot use the opt-in proof even for sealed rules.
    f.config.selected = [...oldSelection];
    f.config.state = publish({ ...plain, revision: 3 });
    expect(groupDenied(f.gate.guard(cli), path.posix.dirname(f.docs.at(-1)!.path))).toBe(false);
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 20), rare));
    const paths = f.docs.map((doc) => doc.path);
    expect(visited).toEqual([...paths, ...paths, ...paths]);
  } finally {
    f.gate.guard = original;
    f.config.selected = oldSelection;
    await f.index.close();
  }
});
