import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";
import { measureSourceViewOwnership } from "./fixtures/source-view-ownership.mjs";

it("ships the actual code-mode editor on its own user-requested edge without removing direct source", async () => {
  const owners = await measureSourceViewOwnership(build, fileURLToPath(new URL("..", import.meta.url)));
  expect(owners.rich).toEqual({ eager: false, reachable: true });
  expect(owners.direct).toEqual({ eager: false, reachable: true });
});
