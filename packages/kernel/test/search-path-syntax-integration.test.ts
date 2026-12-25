import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeRelPath } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { expected, fixture, verify } from "./search-restricted-fixture.js";

vi.mock("@huhu/vault", async (original) => {
  const vault = await original<typeof import("@huhu/vault")>();
  return { ...vault, normalizeRelPath: vi.fn(vault.normalizeRelPath) };
});

test("真实 Dispatcher 每个新检索只复用本次路径纯语法，不跨请求复用", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-syntax-"));
  await using f = await fixture(dir.path);
  const normalize = vi.mocked(normalizeRelPath);
  normalize.mockClear();
  // No hit means the ordinary returned-row path checks do not add unrelated
  // normalization calls. Ranking still depends on the entire visible corpus.
  const ref = expected(f.docs.slice(0, 50), "absent");
  const count = (relative: string) => normalize.mock.calls.filter(([value]) => value === relative).length;
  for (let n = 1; n <= 2; n++) {
    verify(await f.call("cli", "absent"), ref);
    expect(count(f.docs[0]!.path)).toBe(n);
    expect(count(f.docs[99]!.path)).toBe(n);
  }
});
