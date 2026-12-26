import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { expected, fixture, policy, rare, verify } from "./search-restricted-fixture.js";

type Fixture = Awaited<ReturnType<typeof fixture>>;

// Observe an actual turn after an identity has been accepted, not a yield
// before the loop or after it has already scanned the complete corpus.
async function duringFirstPass(f: Fixture, change: () => void) {
  const original = f.gate.guard;
  const visits: string[] = [];
  let atTurn = 0;
  f.gate.guard = (...args) => {
    const guard = original.apply(f.gate, args);
    const identity = guard.searchIdentity;
    guard.searchIdentity = (...input) => {
      const access = identity(...input);
      visits.push(input[0]);
      if (visits.length === 1)
        setImmediate(() => {
          atTurn = visits.length;
          change();
        });
      return access;
    };
    return guard;
  };
  try {
    const result = await f.call("cli", rare);
    await new Promise<void>((resolve) => setImmediate(resolve));
    return { result, visits, atTurn };
  } finally {
    f.gate.guard = original;
  }
}

test("真实受限初选中途可处理其他工作，仍按原顺序完整核验三轮及截断外文档", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-turn-"));
  await using f = await fixture(dir.path, 600);
  f.config.state = policy(100);
  const { result, visits, atTurn } = await duringFirstPass(f, () => {});
  verify(result, expected(f.docs, rare));
  const names = f.docs.map((d) => d.path);
  expect(visits).toEqual([...names, ...names, ...names]);
  expect(atTurn).toBeGreaterThan(0);
  expect(atTurn).toBeLessThan(names.length);
});

test.each(["policy", "tool", "rewrite", "index", "dynamic"] as const)(
  "受限初选中途变化 %s 不可交付旧语料",
  async (mode) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-turn-"));
    await using f = await fixture(dir.path, 600);
    f.config.state = policy(100);
    const { result, atTurn } = await duringFirstPass(f, () => {
      if (mode === "policy") f.config.state = policy(10);
      if (mode === "dynamic") f.config.state = { ...policy(100), allowUnregistered: () => true };
      if (mode === "tool") f.config.exposed = false;
      if (mode === "index") f.index.refreshPaths([f.docs[0]!.path]);
      if (mode === "rewrite") {
        // Replace an already observed non-hit without notifying the watcher.
        const other = f.docs[1]!;
        writeFileSync(path.join(dir.path, other.path), "replacement without an index event");
      }
    });
    expect(atTurn).toBeGreaterThan(1);
    expect(atTurn).toBeLessThan(f.docs.length);
    expect(result).toMatchObject({
      ok: false,
      error: { code: mode === "tool" ? "CAPABILITY_NOT_EXPOSED" : "NOT_FOUND" },
    });
    expect(result).not.toHaveProperty("data");
  },
);

test("含动态正文授权的初选不跨事件循环边界", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-turn-"));
  await using f = await fixture(dir.path, 600);
  f.config.state = { ...policy(100), allowUnregistered: () => true };
  const { result, atTurn } = await duringFirstPass(f, () => {});
  verify(result, expected(f.docs, rare));
  expect(atTurn).toBeGreaterThanOrEqual(f.docs.length);
});
