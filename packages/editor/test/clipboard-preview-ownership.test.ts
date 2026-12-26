import { fileURLToPath } from "node:url";
import { build } from "vite";
import { beforeAll, expect, it } from "vitest";
import { clipboardPreviewOwners } from "./fixtures/clipboard-preview-ownership.mjs";

let owners: Awaited<ReturnType<typeof clipboardPreviewOwners>>;
beforeAll(async () => {
  owners = await clipboardPreviewOwners(build, fileURLToPath(new URL("..", import.meta.url)));
});

for (const name of ["tiptap", "code", "jsxBlock", "jsxInline", "drag", "table", "trailing"] as const) {
  it("keeps the real picture-copy capture without native source clipboard in " + name, () => {
    expect(owners[name].entry).toBe(true);
    expect(owners[name].imageListener).toBe(true);
    expect(owners[name].codemirror).toEqual([]);
    expect(owners[name].sourceClipboard).toBe(false);
  });
}

for (const name of ["tree", "properties", "lintEdit"] as const) {
  it("keeps source-only preview transaction annotations out of " + name, () => {
    expect(owners[name].entry).toBe(true);
    expect(owners[name].codemirror).toEqual([]);
  });
}

it("links the original rich PM clipboard and the original native clipboard, image capture and CodeMirror on their actual owners", () => {
  expect(owners.tiptap.wysiwyg).toBe(true);
  expect(owners.source).toMatchObject({ entry: true, imageListener: true, sourceClipboard: true });
  expect(owners.source.codemirror).toEqual(expect.arrayContaining(["@codemirror/state", "@codemirror/view"]));
});
