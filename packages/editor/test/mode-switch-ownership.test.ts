import { fileURLToPath } from "node:url";
import { build } from "vite";
import { beforeAll, expect, it } from "vitest";
import { traceModeSwitchOwners } from "./fixtures/mode-switch-ownership.mjs";

let owners: Awaited<ReturnType<typeof traceModeSwitchOwners>>;
beforeAll(async () => {
  owners = await traceModeSwitchOwners(build, fileURLToPath(new URL("..", import.meta.url)));
});

for (const name of ["rich", "tiptap", "bubble"] as const) {
  it("keeps native source landing out of the eager " + name + " caller", () => {
    expect(owners[name]).toEqual({ entryRendered: true, nativeFlash: false, packages: [] });
  });
}

it("renders the original CodeMirror flash and landing in the direct source owner", () => {
  expect(owners.source.entryRendered).toBe(true);
  expect(owners.source.nativeFlash).toBe(true);
  expect(owners.source.packages).toEqual(expect.arrayContaining(["@codemirror/state", "@codemirror/view"]));
});
