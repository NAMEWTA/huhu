import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";
import { measureSourceOverlayOwnership } from "./fixtures/source-overlay-ownership.mjs";

it("keeps real source decorations reachable, not in the ordinary rich search/remembered-passage owners", async () => {
  const owners = await measureSourceOverlayOwnership(build, fileURLToPath(new URL("..", import.meta.url)));
  const cm = ["@codemirror/state", "@codemirror/view"];
  for (const owner of [owners.rich, owners.find, owners.replace, owners.passages]) expect(owner.eager).toEqual([]);
  expect(owners.rich.reachable).toEqual(cm);
  expect(owners.directSource).toEqual({ eager: cm, reachable: cm });
});
