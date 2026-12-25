import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { expected, fixture, policy, rare, verify } from "./search-restricted-fixture.js";
import { counters, observe } from "./search-restricted-stages.js";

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
