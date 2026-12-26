import { resolve } from "node:path";
import { build, type Plugin } from "vite";
import { expect, test } from "vitest";
import { workbenchViteOptions } from "../../../scripts/workbench-vite-options.js";
import { catalogShapeFixture, compareEditorCatalogGraphs } from "./fixtures/editor-catalog-graph.mjs";

const root = resolve(import.meta.dirname, "../../.."),
  editorRoot = resolve(root, "packages/editor");
async function inputs() {
  const shared = workbenchViteOptions(root),
    plugins = (await Promise.all(shared.plugins ?? [])).flat(2);
  const catalog = (p: unknown): p is Plugin => !!p && typeof p === "object" && "name" in p;
  const actual = plugins.filter(catalog);
  return {
    aliases: shared.resolve?.alias,
    compiler: actual.filter((p) => p.name.startsWith("vite-plugin-lingui-")),
    keyspace: actual.filter((p) => p.name === "huhu-editor-catalog-keyspace"),
  };
}
test("selected Chinese reuses the already required English key space without losing translations or English first paint", async () => {
  const options = await inputs();
  expect(options.compiler.some((p) => p.name === "vite-plugin-lingui-load-catalog")).toBe(true);
  const { control, workbench } = await compareEditorCatalogGraphs({ build, root, editorRoot, ...options });
  const normal = workbench.scenarios.normal;
  expect(normal.map((s: { locale: string }) => s.locale)).toEqual(["en", "zh-Hans", "en", "fr", "zh-Hans"]);
  expect(normal[0].count).toBeGreaterThan(4000);
  expect(normal[0].messages).not.toBe(normal[1].messages);
  expect(normal[0].messages).toBe(normal[3].messages);
  expect(workbench.scenarios["amend-en"][1].count).toBe(normal[0].count + 2);
  expect(workbench.scenarios["amend-en"][2]).toEqual(normal[1]);
  expect(workbench.scenarios.race[1].locale).toBe("en");
  expect(workbench.scenarios).toEqual(control.scenarios);
  expect(workbench.initial).toBeLessThanOrEqual(control.initial + 512);
  expect(control.selectedChinese - workbench.selectedChinese).toBeGreaterThan(20_000);
  expect(workbench.chineseDependsOnEnglish).toBe(true);
}, 30_000);

test("a differing key, order, or compiler export keeps the independent complete Chinese catalog", async () => {
  const options = await inputs();
  for (const shape of ["keys", "order", "different-export"]) {
    const { control, workbench } = await compareEditorCatalogGraphs({
      build,
      root,
      editorRoot,
      ...options,
      compiler: [catalogShapeFixture(editorRoot, shape)],
    });
    expect(workbench.scenarios, shape).toEqual(control.scenarios);
    expect(workbench.chineseDependsOnEnglish, shape).toBe(false);
  }
}, 30_000);
