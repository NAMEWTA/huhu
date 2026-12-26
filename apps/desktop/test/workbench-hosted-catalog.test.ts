import { resolve } from "node:path";
import { build, parseSync, type Plugin } from "vite";
import { expect, test } from "vitest";
import { editorCatalogKeyspace } from "../../../packages/editor/build/editor-catalog-keyspace.mjs";
import { okAliases } from "../../../packages/editor/build/aliases.mjs";
import { workbenchViteOptions } from "../../../scripts/workbench-vite-options.js";
import { compareHostedCatalogRuntime } from "./fixtures/hosted-catalog-runtime.mjs";
import { measureHostedCatalogEdges } from "./fixtures/hosted-catalog-ownership.mjs";

test("both real workbench editor hosts can load exactly the selected complete catalog, not English as a hidden dependency of Chinese", async () => {
  const root = resolve(import.meta.dirname, "../../.."),
    editorRoot = resolve(root, "packages/editor");
  const options = workbenchViteOptions(root);
  const plugins = (await Promise.all(options.plugins ?? []))
    .flat(2)
    .filter((p): p is Plugin => !!p && typeof p === "object" && "name" in p);
  const actual = await measureHostedCatalogEdges({
    build,
    editorRoot,
    compiler: plugins.filter((p) => p.name.startsWith("vite-plugin-lingui-")),
    keyspace: plugins.filter((p) => p.name === "huhu-editor-catalog-keyspace"),
    aliases: options.resolve?.alias,
  });
  const selected = { eagerEnglish: false, eagerChinese: false, canRequestEnglish: true, canRequestChinese: true };
  expect(actual).toEqual({ hosts: { root: selected, explorer: selected }, chineseNeedsEnglish: false });
  const standalone = await measureHostedCatalogEdges({
    build,
    editorRoot,
    compiler: plugins.filter((p) => p.name.startsWith("vite-plugin-lingui-")),
    keyspace: plugins.filter((p) => p.name === "huhu-editor-catalog-keyspace"),
    aliases: okAliases(editorRoot),
  });
  const original = { ...selected, eagerEnglish: true };
  expect(standalone).toEqual({ hosts: { root: original, explorer: original }, chineseNeedsEnglish: true });
}, 30_000);

test("the hosted real compiler links only the selected full dictionary while standalone English, fallback aliases, amendments and both cold races survive", async () => {
  const root = resolve(import.meta.dirname, "../../.."),
    editorRoot = resolve(root, "packages/editor"),
    options = workbenchViteOptions(root);
  const plugins = (await Promise.all(options.plugins ?? []))
    .flat(2)
    .filter((p): p is Plugin => !!p && typeof p === "object" && "name" in p);
  const { legacy, hosted, official } = await compareHostedCatalogRuntime({
    build,
    root,
    editorRoot,
    aliases: options.resolve?.alias,
    compiler: plugins.filter((p) => p.name.startsWith("vite-plugin-lingui-")),
    keyspace: plugins.filter((p) => p.name === "huhu-editor-catalog-keyspace"),
  });
  expect(legacy.startsEnglish).toBe(true);
  expect(legacy.scenarios.normal.first.locale).toBe("en");
  expect(legacy.scenarios.normal.first.count).toBeGreaterThan(4000);
  expect(hosted.startsEnglish).toBe(false);
  expect(hosted.chineseNeedsEnglish).toBe(false);
  expect(hosted.scenarios.normal.first.locale).toBeNull();
  for (const profile of ["normal", "cold-zh-en", "cold-en-zh"]) {
    expect(hosted.scenarios[profile].steps).toEqual(legacy.scenarios[profile].steps);
  }
  expect(hosted.scenarios.normal.steps.map((row: { locale: string }) => row.locale)).toEqual([
    "zh-Hans",
    "en",
    "zh-Hant",
    "fr",
    "zh-Hans",
    "en",
    "zh-Hans",
  ]);
  expect(hosted.scenarios.normal.steps[0].count).toBe(legacy.scenarios.normal.first.count);
  expect(hosted.scenarios["cold-zh-en"].steps[0].locale).toBe("en");
  expect(hosted.scenarios["cold-en-zh"].steps[0].locale).toBe("zh-Hans");
  expect(legacy.selectedChinese - hosted.selectedChinese).toBeGreaterThan(40_000);
  // A budget on this isolated owner is not the full Notes budget. Keep cold English near its legacy envelope as well.
  expect(hosted.selectedEnglish).toBeLessThanOrEqual(legacy.selectedEnglish + 2048);
  // Compare identical hosted entries with and without the build transform. Each step records
  // the language, count and ordered digests of all keys and compiled values, including ICU arrays.
  expect(hosted.scenarios).toEqual(official.scenarios);
  expect(hosted.englishFiles).toBe(official.englishFiles);
  expect(hosted.chineseFiles).toBe(official.chineseFiles);
  expect(official.selectedChinese - hosted.selectedChinese).toBeGreaterThan(4096);
  expect(official.selectedEnglish - hosted.selectedEnglish).toBeGreaterThan(4096);
}, 30_000);

test("ambiguous IDs, non-round-tripping numbers and other compiler exports are left intact", async () => {
  const editorRoot = resolve(import.meta.dirname, "../../../packages/editor");
  const { transform } = editorCatalogKeyspace(editorRoot);
  if (!transform || typeof transform === "function") throw Error("expected a filtered catalog transform");
  const context = { parse: (code: string) => parseSync("messages.js", code).program };
  for (const path of ["en/messages.po", "zh-Hans/messages.po?lingui"]) {
    const id = resolve(editorRoot, "src/vendor/open-knowledge/app/src/locales", path);
    const compile = (json: string, suffix = "") =>
      Reflect.apply(transform.handler, context, [
        "export const messages=JSON.parse(" + JSON.stringify(json) + ");" + suffix,
        id,
      ]);
    const valid = JSON.stringify({ a: ["abc"], b: [["n", "plural", { one: ["#"], other: ["# items"] }]] });
    expect(await compile(valid)).toMatchObject({ code: expect.any(String) });
    for (const json of ['{"two words":["message"]}', '{"fraction":[-0]}', "{}", "[]"])
      expect(await compile(json), json).toBeUndefined();
    expect(await compile(valid, "export const metadata=1;")).toBeUndefined();
  }
});
