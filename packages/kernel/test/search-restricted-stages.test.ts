import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, test, vi } from "vitest";
import { counters, observe, observeFiles } from "./search-restricted-stages.js";

const restoreFiles = observeFiles();
afterAll(restoreFiles);
const { expected, fixture, policy, rare, verifiedRule, verify } = await import("./search-restricted-fixture.js");

test("已预热的排序语句按调用归属计数，实际授权复核与冷分区复制独立计量", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-stage-sample-"));
  await using f = await fixture(dir.path);
  try {
    const measure = async (visible: number) => {
      const stats = counters();
      const result = await observe(f, stats, new Map(), () => f.call("cli", rare));
      verify(result, expected(f.docs.slice(0, visible), rare));
      return stats;
    };
    // Prepare the partial partition and ranking statement entirely outside an observation.
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
    const first = await measure(50);
    const second = await measure(50);
    verify(await f.call("cli", rare), expected(f.docs.slice(0, 50), rare));
    for (const sample of [first, second]) {
      expect(sample.rank.calls).toBe(1);
      expect(sample.copyRead.calls).toBe(0);
      expect(sample.insert.calls).toBe(0);
      expect(sample.allowed).toBe(150);
      expect(sample.denied).toBe(0);
      expect(sample.deniedParentGroups).toBe(3);
      expect(sample.deniedByParentCoverage).toBe(150);
      expect(sample.allowed + sample.denied + sample.deniedByParentCoverage).toBe(300);
      for (const pass of [sample.screening, sample.executionCheck, sample.returnCheck]) {
        expect(pass.identity.calls).toBe(50);
        expect(pass.fileRealpath.calls).toBe(50);
        expect(pass.rootRealpath.calls).toBe(50);
        expect(pass.identityLstat.calls).toBe(50);
        const localWindows =
          process.platform === "win32" &&
          ["x64", "arm64"].includes(process.arch) &&
          /^[a-z]:\\/i.test(dir.path) &&
          !process.permission;
        expect(pass.nodeIdentityPaths).toBe(localWindows ? 0 : 100);
        expect(pass.confirmSource.calls).toBe(50);
      }
      // The hit also goes through two independent output projections.
      expect(sample.realpath.calls).toBeGreaterThan(300);
    }

    f.config.state = policy(10);
    const cold = await measure(10);
    const warm = await measure(10);
    expect([cold.rank.calls, warm.rank.calls]).toEqual([1, 1]);
    expect([cold.copiedRows, warm.copiedRows]).toEqual([10, 0]);
    expect([cold.insert.calls, warm.insert.calls]).toEqual([10, 0]);

    f.config.state = policy(100);
    const full = await measure(100);
    expect([full.rank.calls, full.insert.calls, full.allowed, full.denied, full.deniedByParentCoverage]).toEqual([
      1, 0, 300, 0, 0,
    ]);
    f.config.state = policy(0);
    const empty = await measure(0);
    expect([empty.rank.calls, empty.insert.calls, empty.allowed, empty.denied, empty.deniedByParentCoverage]).toEqual([
      0, 0, 0, 0, 300,
    ]);
    expect(empty.deniedParentGroups).toBe(12);
  } finally {
    await f.index.close();
  }
});

test("分片首筛在 query 前完成，零命中仍有三轮独立的文件与根目录核验", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-stage-sliced-"));
  await using f = await fixture(dir.path, 300);
  f.config.state = policy(100);
  const stats = counters();
  const query = f.index.query;
  let beforeQuery = -1;
  f.index.query = (...args) => {
    beforeQuery = stats.screening.identity.calls;
    return query.apply(f.index, args);
  };
  try {
    const result = await observe(f, stats, new Map(), () => f.call("cli", "absent"));
    verify(result, expected(f.docs, "absent"));
    expect(beforeQuery).toBe(300);
    for (const pass of [stats.screening, stats.executionCheck, stats.returnCheck]) {
      expect(pass.fileRealpath.calls).toBe(300);
      expect(pass.rootRealpath.calls).toBe(300);
      expect(pass.identityLstat.calls).toBe(300);
      expect(pass.confirmSource.calls).toBe(300);
      expect(pass.identity.ms).toBeGreaterThanOrEqual(pass.fileRealpath.ms + pass.rootRealpath.ms);
    }
  } finally {
    f.index.query = query;
    await f.index.close();
  }
});

test("只统计源核验真实计算的摘要，区分弱身份和动态授权，排除回调内部读盘", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-stage-digest-"));
  await using f = await fixture(dir.path);
  const fs = await import("node:fs");
  const { lstatSync, fstatSync } = fs;
  // Apply the same coarse clock to the path and both descriptor observations.
  const coarse = <T extends ReturnType<typeof lstatSync>>(stat: T) => {
    if (stat?.isFile() && "ctimeNs" in stat) Object.assign(stat, { ctimeNs: 0n });
    return stat;
  };
  const pathStat = vi.spyOn(fs, "lstatSync").mockImplementation((...args) => coarse(lstatSync(...args)));
  const fdStat = vi.spyOn(fs, "fstatSync").mockImplementation((...args) => coarse(fstatSync(...args)));
  try {
    for (const mode of ["weak", "dynamic", "provided"]) {
      const state = policy(1);
      if (mode === "dynamic") state.paths = [...state.paths, verifiedRule(f.vault, f.docs[0]!.path)];
      if (mode === "provided") {
        state.allowUnregistered = (relative, _linked, report) => {
          const current = f.vault.files.read(relative, "sha256");
          if (!current?.sha256) return false;
          report?.(relative, current.sha256);
          return true;
        };
      }
      f.config.state = state;
      const stats = counters();
      const result = await observe(f, stats, new Map(), () => f.call("cli", "absent"));
      verify(result, expected(f.docs.slice(0, 1), "absent"));
      for (const pass of [stats.screening, stats.executionCheck, stats.returnCheck]) {
        const resolutions = mode === "weak" ? 1 : 2;
        const digests = mode === "provided" ? 0 : 1;
        expect(pass.fileRealpath.calls).toBe(resolutions);
        expect(pass.rootRealpath.calls).toBe(resolutions);
        expect(pass.identityLstat.calls).toBe(resolutions);
        expect(pass.confirmSource.calls).toBe(1);
        expect(pass.confirmWithDigest.calls).toBe(digests);
        expect(pass.sourceDirectoryResolutions.calls).toBe(6 * digests);
        expect(pass.digest.calls).toBe(digests);
        expect(pass.weakDigest.calls).toBe(mode === "weak" ? 1 : 0);
        expect(pass.confirmWithDigest.ms).toBeGreaterThanOrEqual(pass.digest.ms);
      }
    }
  } finally {
    pathStat.mockRestore();
    fdStat.mockRestore();
    await f.index.close();
  }
});
