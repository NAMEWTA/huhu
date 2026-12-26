import { lstatSync, mkdtempDisposableSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeRelPath } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { expected, fixture, policy, verify } from "./search-restricted-fixture.js";

vi.mock("@huhu/vault", async (original) => {
  const vault = await original<typeof import("@huhu/vault")>();
  return { ...vault, normalizeRelPath: vi.fn(vault.normalizeRelPath) };
});

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

test("真实 Dispatcher 每个新检索只复用本次路径纯语法，不跨请求复用", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-syntax-"));
  await using f = await fixture(dir.path);
  const normalize = vi.mocked(normalizeRelPath);
  const native = vi.mocked(realpathSync.native);
  const stat = vi.mocked(lstatSync);
  // The entire last bucket is denied in the original 50% ordinary fixture.
  // A new query must re-establish each independent group denial, NOT visit
  // the skipped child in order to prove syntax memoization.
  const denied = f.docs[99]!.path;
  const firstOfDeniedGroup = f.docs[50]!.path;
  const parent = path.posix.dirname(denied);
  const absolute = path.join(dir.path, denied);
  const proofs: boolean[] = [];
  const visited: string[] = [];
  const original = f.gate.guard;
  f.gate.guard = (...args) => {
    const guard = original.apply(f.gate, args);
    const prove = guard.searchParentDenied;
    guard.searchParentDenied = (candidate) => {
      const result = prove(candidate);
      if (candidate === parent) proofs.push(result);
      return result;
    };
    const identity = guard.searchIdentity;
    guard.searchIdentity = (...params) => {
      visited.push(params[0]);
      return identity(...params);
    };
    return guard;
  };
  const count = (relative: string) => normalize.mock.calls.filter(([value]) => value === relative).length;
  const order = (visible: number) => {
    const paths = f.docs.slice(0, visible).map((doc) => doc.path);
    return [...paths, ...paths, ...paths];
  };
  const noPhysicalDenied = () => {
    expect(native.mock.calls.filter(([value]) => value === absolute)).toHaveLength(0);
    expect(stat.mock.calls.filter(([value]) => value === absolute)).toHaveLength(0);
  };
  const clearPhysical = () => {
    native.mockClear();
    stat.mockClear();
  };
  normalize.mockClear();
  clearPhysical();
  try {
    // No hit means returned-row checks add no unrelated normalization calls.
    // The complete visible corpus still determines the original rank.
    const ref = expected(f.docs.slice(0, 50), "absent");
    for (let n = 1; n <= 2; n++) {
      visited.length = 0;
      verify(await f.call("cli", "absent"), ref);
      expect(count(f.docs[0]!.path)).toBe(n);
      expect(count(denied)).toBe(0);
      expect(proofs).toEqual(Array.from({ length: n * 3 }, () => true));
      expect(visited).toEqual(order(50));
      noPhysicalDenied();
      clearPhysical();
    }

    // The same dispatcher and newly loaded real policy now admit the last
    // bucket. A cached denial, old physical result, or cross-query descriptor
    // would fail this exact full-order and live identity comparison.
    f.config.state = policy(100);
    visited.length = 0;
    verify(await f.call("cli", "absent"), expected(f.docs, "absent"));
    expect(proofs).toEqual([true, true, true, true, true, true, false]);
    expect(count(f.docs[0]!.path)).toBe(3);
    expect(count(firstOfDeniedGroup)).toBe(1);
    expect(visited).toEqual(order(100));
    const physical = native.mock.calls.map(([value]) => value);
    const positions = physical.flatMap((value, i) => (value === absolute ? [i] : []));
    expect(positions).toHaveLength(3);
    expect(positions.map((i) => physical[i + 1])).toEqual([dir.path, dir.path, dir.path]);
    expect(stat.mock.calls.filter(([value, options]) => value === absolute && options?.bigint)).toHaveLength(3);

    f.config.state = policy(50);
    visited.length = 0;
    clearPhysical();
    verify(await f.call("cli", "absent"), ref);
    expect(proofs).toEqual([true, true, true, true, true, true, false, true, true, true]);
    expect(count(f.docs[0]!.path)).toBe(4);
    expect(count(firstOfDeniedGroup)).toBe(1);
    expect(visited).toEqual(order(50));
    noPhysicalDenied();
  } finally {
    f.gate.guard = original;
    await f.index.close();
  }
});
