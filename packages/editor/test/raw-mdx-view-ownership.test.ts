import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { observeRawMdxOwners } from "./fixtures/raw-mdx-view-ownership.mjs";
test("real broken-MDX editing is available on demand, not through ordinary rich or an unrelated property value diff", async () => {
  const ownership = await observeRawMdxOwners(build, fileURLToPath(new URL("..", import.meta.url)));
  expect(ownership.rich).toEqual({ static: false, reachable: true });
  expect(ownership.raw).toEqual({ static: false, reachable: true });
  expect(ownership.field).toEqual({ static: false, reachable: false });
});
