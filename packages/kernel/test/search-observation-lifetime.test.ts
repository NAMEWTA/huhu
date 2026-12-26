import { lstatSync, mkdtempDisposableSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { cli, expected, fixture, policy, rare, rates, verify, wide } from "./search-restricted-fixture.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

const workspace = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-observation-"));
const documents = 200;

test("普通许可及未许可文档逐次访问当前真实路径，保留原生查询次数与顺序", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, documents);
  try {
    const native = vi.mocked(realpathSync.native);
    const stat = vi.mocked(lstatSync);
    for (const percent of rates) {
      f.config.state = policy(percent);
      const guard = f.gate.guard(cli);
      const count = (documents * percent) / 100;
      native.mockClear();
      stat.mockClear();
      for (const [i, doc] of f.docs.entries()) {
        const identity = guard.searchIdentity(doc.path);
        if (i < count) {
          expect(identity).toMatchObject({ realRelative: doc.path, dynamic: false });
          if (!identity) throw new Error("普通文档未获当前身份");
          expect(identity.stat.isFile()).toBe(true);
        } else expect(identity).toBe(false);
      }
      const nativeInputs = f.docs.slice(0, count).flatMap((doc) => [path.join(dir.path, doc.path), dir.path]);
      expect(native.mock.calls.map(([file]) => file)).toEqual(nativeInputs);
      const canonicalFiles = native.mock.results.filter((_, i) => i % 2 === 0).map((result) => result.value);
      expect(stat.mock.calls.filter(([, options]) => options?.bigint).map(([file]) => file)).toEqual(canonicalFiles);
    }
  } finally {
    await f.index.close();
  }
});

test("普通文档在真实搜索入口中保持三次完整授权覆盖、冷暖排名及授权更新，仅明确否定组可不逐文件", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, documents);
  const visited: { path: string; allowed: boolean }[] = [];
  const refusedParents: string[] = [];
  const originalGuard = f.gate.guard;
  f.gate.guard = (...args) => {
    const guard = originalGuard.apply(f.gate, args);
    const groupGuard = guard as typeof guard & { searchParentDenied?: (parent: string) => boolean };
    const group = groupGuard.searchParentDenied;
    if (group) {
      groupGuard.searchParentDenied = (parent) => {
        const denied = group(parent);
        if (denied) refusedParents.push(parent);
        return denied;
      };
    }
    const original = guard.searchIdentity;
    guard.searchIdentity = (...params) => {
      const result = original.apply(guard, params);
      visited.push({ path: params[0], allowed: result !== false });
      return result;
    };
    return guard;
  };
  try {
    for (const [revision, percent] of [...rates, 50, 1, 0].entries()) {
      f.config.state = { ...policy(percent), revision: revision + 1 };
      const count = (documents * percent) / 100;
      const allowed = f.docs.slice(0, count).map((doc) => ({ path: doc.path, allowed: true }));
      const denied = f.docs.slice(count);
      const parent = (relative: string) => path.posix.dirname(relative);
      const deniedGroups = [...new Set(denied.map((doc) => parent(doc.path)))];
      // Independently derive the partition of the original real fixture.
      // A group proof never stands for a current allowed or uncertain file.
      expect(f.docs.filter((doc) => deniedGroups.includes(parent(doc.path)))).toEqual(denied);
      for (const query of [wide, rare, wide]) {
        visited.length = 0;
        refusedParents.length = 0;
        verify(await f.call("cli", query), expected(f.docs.slice(0, count), query));
        expect(visited).toEqual([...allowed, ...allowed, ...allowed]);
        expect(refusedParents).toEqual([...deniedGroups, ...deniedGroups, ...deniedGroups]);
        expect(visited.length + 3 * denied.length).toBe(3 * documents);
      }
    }
  } finally {
    f.gate.guard = originalGuard;
    await f.index.close();
  }
});

type Observe = (relative: string, sha256: string) => void;

test("同一普通文档的动态读回执在单次核验内共用观察函数，下一次核验独立", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, documents);
  try {
    const [target, other] = f.docs;
    if (!target || !other) throw new Error("缺少测试文档");
    const digest = f.vault.files.read(target.path, "sha256")!.sha256;
    const otherDigest = f.vault.files.read(other.path, "sha256")!.sha256;
    const receipts: { name: string; observe?: Observe | undefined }[] = [];
    const current = (name: string) => (observe?: Observe) => {
      receipts.push({ name, observe });
      const file = f.vault.files.read(target.path, "sha256")!;
      observe?.(target.path, file.sha256);
      return file.sha256 === digest;
    };
    const state = policy(50);
    const source = state.paths[0]!;
    f.config.state = {
      ...state,
      paths: [
        ...state.paths,
        { ...source, path: target.path, current: current("first") },
        { ...source, path: target.path, current: current("second") },
      ],
      allowUnregistered: (relative, _linked, observe) => {
        const file = f.vault.files.read(relative, "sha256")!;
        receipts.push({ name: "ordinary", observe });
        observe?.(relative, file.sha256);
        return true;
      },
    };
    const guard = f.gate.guard(cli);
    for (let i = 0; i < 2; i++) {
      expect(guard.searchIdentity(target.path)).toMatchObject({ dynamic: true, sha256: digest });
      expect(guard.searchIdentity(other.path)).toMatchObject({ dynamic: true, sha256: otherDigest });
    }
    expect(receipts.map(({ name }) => name)).toEqual(["first", "second", "ordinary", "first", "second", "ordinary"]);
    expect(receipts.every(({ observe }) => typeof observe === "function")).toBe(true);
    expect(receipts[0]?.observe).toBe(receipts[1]?.observe);
    expect(receipts[3]?.observe).toBe(receipts[4]?.observe);
    expect(new Set([receipts[0]?.observe, receipts[2]?.observe, receipts[3]?.observe, receipts[5]?.observe]).size).toBe(
      4,
    );
  } finally {
    await f.index.close();
  }
});
