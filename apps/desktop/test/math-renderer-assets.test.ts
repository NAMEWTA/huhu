import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../../packages/editor");
const source = (file: string) => readFileSync(path.join(root, file), "utf8");
test("ordinary editor CSS does not unconditionally charge the formula typesetter", () => {
  expect(source("src/editor.css")).not.toContain("katex/dist/katex.min.css");
  expect(source("src/math/katex.css").split("\n").slice(0, 2)).toEqual([
    "@layer theme, tokens, base, vendor, components, shell, modules;",
    '@import "katex/dist/katex.min.css" layer(vendor);',
  ]);
  expect(source("src/math/katex-renderer.mjs")).toContain('import "./katex.css";');
});
test("both real existing async formula renderers load the CSS facade, without intercepting its package import", async () => {
  const { mathRendererTarget } = await import("../../../packages/editor/build/math-renderer-assets.mjs");
  const facade = path.join(root, "src/math/katex-renderer.mjs").replaceAll("\\", "/");
  for (const file of ["components/Math.tsx", "extensions/MathInlineView.tsx"]) {
    const rel = "src/vendor/open-knowledge/app/src/editor/" + file;
    expect(source(rel)).toMatch(/await import\(['"]katex['"]\)/);
    expect(mathRendererTarget(root, "katex", path.join(root, rel))).toBe(facade);
    expect(mathRendererTarget(root, "katex", path.join(root, rel) + "?v=actual")).toBe(facade);
  }
  expect(mathRendererTarget(root, "katex", facade)).toBeNull();
  expect(mathRendererTarget(root, "katex", path.join(root, "src/rich/OkRoot.tsx"))).toBeNull();
  expect(mathRendererTarget(root, "katex/dist/katex.min.css", facade)).toBeNull();
  expect(source("vite.harness.config.ts")).toContain("mathRendererAssets(__dirname)");
  expect(readFileSync(path.join(root, "../../scripts/workbench-vite-options.ts"), "utf8")).toContain(
    "mathRendererAssets(editorRoot)",
  );
});
