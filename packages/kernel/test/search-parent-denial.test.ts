import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import * as kernel from "../src/index.js";
import { cli, expected, fixture, policy, rare, verify, wide } from "./search-restricted-fixture.js";

const workspace = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-denied-parent-"));
const groupDenied = (guard: ReturnType<Awaited<ReturnType<typeof fixture>>["gate"]["guard"]>, parent: string) =>
  (guard as typeof guard & { searchParentDenied?: (parent: string) => boolean }).searchParentDenied?.(parent) === true;

function observeIdentities(f: Awaited<ReturnType<typeof fixture>>) {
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
  return {
    visited,
    restore: () => {
      f.gate.guard = original;
    },
  };
}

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
  const { visited, restore } = observeIdentities(f);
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
    restore();
    await f.index.close();
  }
});

test("重新装载普通动态策略后未确认的旧拒绝组沿原全局次序重新逐文件核验", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const originalQuery = f.index.query;
  const { visited, restore } = observeIdentities(f);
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
    restore();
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
  const { visited, restore } = observeIdentities(f);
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
    restore();
    f.config.selected = oldSelection;
    await f.index.close();
  }
});

test("受管根未登记任何规则时按目录排除，重新授权和动态策略仍逐文件复核", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const first = f.docs[0]!;
  const group = path.posix.dirname(first.path);
  const policyBase = { ...policy(100), paths: [] };
  const query = f.index.query;
  const { visited, restore } = observeIdentities(f);
  try {
    f.config.state = policyBase;
    const guard = f.gate.guard(cli);
    expect(guard.searchIdentity(first.path)).toBe(false);
    expect.soft(groupDenied(guard, group)).toBe(true);
    expect.soft(groupDenied(guard, group.toUpperCase())).toBe(true);
    expect(groupDenied(guard, "Scoped-other/g1")).toBe(false);
    expect(groupDenied(guard, "Scoped/../other")).toBe(false);
    expect(groupDenied(f.gate.guard({ caller: "desktop", subject: "desktop" }), group)).toBe(false);
    visited.length = 0;
    verify(await f.call("cli", wide), expected([], wide));
    expect.soft(visited).toHaveLength(0);
    visited.length = 0;
    f.config.state = { ...policyBase, revision: 2, allowUnregistered: () => true };
    expect(groupDenied(f.gate.guard(cli), group)).toBe(false);
    verify(await f.call("cli", wide), expected([], wide));
    expect(visited).toHaveLength(3 * f.docs.length);
    const rule = policy(100).paths[0]!;
    f.config.state = { ...policyBase, revision: 3, paths: [{ ...rule, path: first.path }] };
    expect(groupDenied(f.gate.guard(cli), group)).toBe(false);
    verify(await f.call("cli", wide), expected([first], wide));
    f.config.state = { ...policyBase, revision: 4, paths: [{ ...rule, path: "Scoped" }] };
    expect(groupDenied(f.gate.guard(cli), group)).toBe(false);
    verify(await f.call("cli", wide), expected(f.docs, wide));
    f.config.state = { ...policyBase, revision: 5 };
    f.index.query = (...args) => {
      const result = query.apply(f.index, args);
      f.config.state = { ...policy(100), revision: 6 };
      return result;
    };
    expect(await f.call("cli", wide)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  } finally {
    restore();
    f.index.query = query;
    await f.index.close();
  }
});

test("普通目录与空规则受管目录共存，发布后仅普通目录保留三轮身份和正文观察", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 200);
  const { visited, restore } = observeIdentities(f);
  try {
    const reads: string[] = [];
    const [first, ...rest] = policy(100).paths;
    const ordinary = f.docs.filter((doc) => path.posix.dirname(doc.path) === first!.path);
    expect(ordinary).toHaveLength(2);
    f.config.state = kernel.publishKnowledgeSearchRules({
      ...policy(100),
      roots: rest.map((rule) => rule.path),
      paths: [],
      allowUnregistered: (relative, _linked, observe) => {
        const bytes = f.vault.files.read(relative, "sha256");
        if (!bytes) return false;
        reads.push(relative);
        observe?.(relative, bytes.sha256);
        return true;
      },
    });
    const guard = f.gate.guard(cli);
    expect(groupDenied(guard, first!.path)).toBe(false);
    expect(groupDenied(guard, rest[0]!.path)).toBe(true);
    verify(await f.call("cli", rare), expected(ordinary, rare));
    const paths = ordinary.map((doc) => doc.path);
    expect(visited).toEqual([...paths, ...paths, ...paths]);
    expect(new Set(reads)).toEqual(new Set(paths));
    for (const name of paths) expect(reads.filter((p) => p === name).length).toBeGreaterThanOrEqual(3);
  } finally {
    restore();
    await f.index.close();
  }
});
