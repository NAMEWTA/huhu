import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, it } from "vitest";
import { measureSourceViewOwnership } from "./fixtures/source-view-ownership.mjs";

it("ships the actual code-mode editor on its own user-requested edge without removing direct source", async () => {
  const owners = await measureSourceViewOwnership(build, fileURLToPath(new URL("..", import.meta.url)));
  expect(owners.rich).toEqual({ eager: false, reachable: true });
  expect(owners.direct).toEqual({ eager: false, reachable: true });
});

it("keeps full-source find-panel styles on the actual SourceEditor edge, not the rich stylesheet", () => {
  const read = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
  const global = read("ok/ok-globals.css");
  const source = read("vendor/open-knowledge/app/src/editor/SourceEditor.tsx");
  const owner = read("vendor/open-knowledge/app/src/cmd-f.css");
  expect(global).not.toContain("cmd-f.css");
  expect(source).toMatch(/import ['"]\.\.\/cmd-f\.css['"];/u);
  expect(owner).toContain('@reference "../../../../ok/ok-globals.css";');
  expect(owner).toContain(".source-editor {");
  const code = read("ok/ok-codemirror.css");
  expect(global).not.toContain(".source-editor .cm-editor");
  expect(code).toMatch(/\.source-editor \.cm-editor\s*\{\s*min-height:\s*200px/u);
  expect(code).toMatch(/\.source-editor \.cm-content,\s*\[data-text-doc-editor\] \.cm-content/u);
});
