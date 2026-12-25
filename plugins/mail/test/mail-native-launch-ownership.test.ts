import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("原 Mail 整组 native 使用同一个私有可重开夹具入口，不直接启动共享 profile 的 Electron", () => {
  const spec = readFileSync(new URL("../../../tests/e2e/workflows/mail.spec.ts", import.meta.url), "utf8");
  expect(spec).toContain("openRestartableOwnedApp as openApp");
  expect(spec.match(/\bawait openApp\(/g)).toHaveLength(19);
  expect(spec).not.toMatch(/\belectron\.launch\(|\bUSER_DATA_ARG\b|\bfirst\.app\.close\(/);
  expect(spec).toContain("await first.park()");
  expect(spec).toContain("await first.reopen()");
});
