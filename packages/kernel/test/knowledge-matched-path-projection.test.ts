import { archiveSegments } from "@huhu/contracts";
import { lstatSync, mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { cli, expected, fixture, policy, verifiedRule, verify, wide } from "./search-restricted-fixture.js";

vi.mock("@huhu/contracts", async (original) => {
  const contracts = await original<typeof import("@huhu/contracts")>();
  return { ...contracts, archiveSegments: vi.fn(contracts.archiveSegments) };
});
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

test.each([50, 100] as const)(
  "%s%% 普通目录已有匹配规则时不再分类，每次索引候选仍真正刷新物理名与文件身份",
  async (coverage) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-matched-rule-owner-"));
    await using f = await fixture(dir.path, 100);
    try {
      const admitted = f.docs.slice(0, coverage);
      for (const sourceDirectories of [["Scoped"], [null]] as const) {
        f.config.state = { ...policy(coverage), sourceDirectories };
        const guard = f.gate.guard(cli);
        vi.mocked(archiveSegments).mockClear();
        vi.mocked(realpathSync.native).mockClear();
        vi.mocked(lstatSync).mockClear();
        const actual: string[] = [];
        for (let round = 0; round < 3; round++) {
          for (const doc of f.docs) {
            const current = guard.searchIdentity(doc.path);
            if (current === false) continue;
            expect(current.realRelative).toBe(doc.path);
            expect(current.stat.isFile()).toBe(true);
            expect(current.stat.nlink).toBe(1n);
            expect(current.dynamic).toBe(false);
            actual.push(doc.path);
          }
        }
        expect(actual).toEqual(Array.from({ length: 3 }, () => admitted.map((doc) => doc.path)).flat());
        expect(vi.mocked(realpathSync.native).mock.calls.map(([file]) => file)).toEqual(
          Array.from({ length: 3 }, () =>
            admitted.flatMap((doc) => [path.join(dir.path, doc.path), dir.path]),
          ).flat(),
        );
        expect(vi.mocked(lstatSync).mock.calls.filter(([, opts]) => opts?.bigint)).toHaveLength(3 * coverage);
        expect(vi.mocked(archiveSegments)).not.toHaveBeenCalled();

        // The real dispatcher still performs full visible-source verification
        // and its two delivery projections, including the ordinary miss.
        verify(await f.call("cli", "absent"), expected(admitted, "absent"));
        verify(await f.call("cli", wide), expected(admitted, wide));
      }
    } finally {
      await f.index.close();
    }
  },
);

test("匹配路径仍执行每次原动态文件检查，普通外部编辑与重新取得授权不被缓存", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-matched-live-rule-"));
  await using f = await fixture(dir.path);
  try {
    const target = f.docs[0]!;
    const state = policy(100);
    const real = verifiedRule(f.vault, target.path);
    const observations: boolean[] = [];
    f.config.state = {
      ...state,
      sourceDirectories: [null],
      paths: [
        ...state.paths,
        {
          ...real,
          current: () => {
            const result = real.current?.() ?? false;
            observations.push(result);
            return result;
          },
        },
      ],
    };
    const guard = f.gate.guard(cli);
    vi.mocked(archiveSegments).mockClear();
    expect(guard.searchIdentity(target.path)).toMatchObject({ realRelative: target.path, dynamic: true });
    expect(guard.searchIdentity(target.path)).toMatchObject({ realRelative: target.path, dynamic: true });
    writeFileSync(path.join(dir.path, target.path), target.body + "ordinary modification\n");
    expect(guard.searchIdentity(target.path)).toBe(false);
    writeFileSync(path.join(dir.path, target.path), target.body);
    expect(guard.searchIdentity(target.path)).toMatchObject({ realRelative: target.path, dynamic: true });
    expect(observations).toEqual([true, true, false, true]);
    expect(vi.mocked(archiveSegments)).not.toHaveBeenCalled();

    f.config.state = { ...policy(0), sourceDirectories: [null] };
    expect(f.gate.guard(cli).searchIdentity(target.path)).toBe(false);
  } finally {
    await f.index.close();
  }
});

test("无匹配路径仍应用原来源分类，已有匹配子树仍拒绝整组操作", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-unmatched-live-rule-"));
  await using f = await fixture(dir.path);
  try {
    const other = "Unregistered/ordinary.md";
    mkdirSync(path.join(dir.path, "Unregistered"));
    writeFileSync(path.join(dir.path, other), "ordinary note\n");
    f.config.state = { ...policy(100), sourceDirectories: ["Unregistered"] };
    vi.mocked(archiveSegments).mockClear();
    expect(f.gate.guard(cli).searchIdentity(other)).toBe(false);
    expect(vi.mocked(archiveSegments)).toHaveBeenCalledWith("unregistered/ordinary.md");

    f.config.state = { ...policy(100), sourceDirectories: ["Elsewhere"] };
    expect(f.gate.guard(cli).searchIdentity(other)).toMatchObject({ realRelative: other, dynamic: false });
    expect(f.gate.guard(cli).allowPath("Scoped/g1", "recall", true)).toBe(false);
    f.config.state = { ...policy(100), available: false, sourceDirectories: ["Elsewhere"] };
    expect(f.gate.guard(cli).searchIdentity(f.docs[0]!.path)).toBe(false);
  } finally {
    await f.index.close();
  }
});
