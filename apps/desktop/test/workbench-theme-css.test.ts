import { readFileSync } from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type Root } from "postcss";
import { expect, test } from "vitest";
import okScopePlugin from "../../../packages/editor/build/ok-scope-plugin.mjs";
import workbenchThemeCss from "../../../scripts/workbench-theme-css.mjs";

const root = path.resolve(import.meta.dirname, "../../..");
const file = path.join(root, "packages/ui/src/styles/themes.generated.css");
const run = async (input: string, from = file) =>
  (await postcss([workbenchThemeCss(root)]).process(input, { from })).css;

// Expand every comma-list back into its exact original selectors and compare
// the property cascade separately in each layer/media context (including no-JS).
function declarations(css: string) {
  const matrix = new Map<string, Map<string, [string, boolean]>>();
  function visit(container: Root | AtRule, context: string[]) {
    container.each((rule) => {
      if (rule.type === "atrule" && rule.nodes) {
        visit(rule, [...context, rule.name + " " + rule.params]);
        return;
      }
      if (rule.type !== "rule") return;
      for (const selector of rule.selectors) {
        const key = JSON.stringify([context, selector]);
        const row = matrix.get(key) ?? new Map<string, [string, boolean]>();
        for (const n of rule.nodes) if (n.type === "decl") row.set(n.prop, [n.value, !!n.important]);
        matrix.set(key, row);
      }
    });
  }
  visit(postcss.parse(css), []);
  return [...matrix.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, props]) => ({ name, props: [...props.entries()].sort(([a], [b]) => a.localeCompare(b)) }));
}

test("all shipped theme selectors, declaration values, priority and fallback media survive coalescing", async () => {
  const original = readFileSync(file, "utf8"),
    output = await run(original);
  const before = declarations(original);
  expect(before.some(({ name }) => name.includes("prefers-color-scheme") && name.includes(":root:not"))).toBe(true);
  expect(declarations(output)).toEqual(before);
  expect(Buffer.byteLength(output)).toBeLessThan(Buffer.byteLength(original));
  expect(await run(output)).toBe(output);
  expect(await run(original, path.join(root, "plugins/example/src/themes.generated.css"))).toBe(original);
});

test("workbench access and module palettes together preserve the public theme in every mode", async () => {
  const original = readFileSync(file, "utf8");
  const part = async (name: string) => {
    // Recreate the inlined @import with its original owner, as in Vite.
    const from = path.join(root, "packages/ui/src/styles/style-parts", name);
    const sheet = postcss.parse("@layer theme, tokens, base, vendor, components, shell, modules;", { from });
    sheet.append(postcss.parse(original, { from: file }));
    return (await postcss([workbenchThemeCss(root)]).process(sheet, { from })).css;
  };
  const base = await part("workbench-appearance.css");
  const modules = await part("workbench-module-palette.css");
  expect(declarations(await part("workbench-module-palette.css?url"))).toEqual(declarations(modules));
  expect(declarations(await part("workbench-module-palette.css?transform-only"))).toEqual(declarations(modules));
  expect(base).toContain("--tag-4-text:");
  expect(base).toContain("--terminal-surface:");
  for (const key of ["--term-ansi-13", "--syntax-type", "--tag-3-bg", "--diff-add-bg"]) {
    expect(base).not.toContain(key + ":");
    expect(modules).toContain(key + ":");
  }
  const initialKeys = new Set(declarations(base).flatMap((row) => row.props.map(([prop]) => prop)));
  const additionalKeys = declarations(modules).flatMap((row) => row.props.map(([prop]) => prop));
  expect(additionalKeys.filter((key) => initialKeys.has(key))).toEqual([]);
  expect(declarations(base + modules)).toEqual(declarations(original));
  expect(declarations(modules + base)).toEqual(declarations(original));
  expect(declarations(await part("workbench-external.css"))).toEqual(declarations(original));
});

test.each([
  '[data-theme="alpha"] { --field: red; } [data-theme="alpha"][data-mode="dark"] { --field: blue; }',
  '[data-theme="alpha"] { --field: red; --field: blue; } [data-theme="beta"] { --field: blue; }',
  '[data-theme="alpha"] { --field: red !important; } [data-theme="beta"] { --field: red; }',
  '[data-theme="alpha"] { --field: red; } @media (forced-colors: active) { :root { --field: red; } } [data-theme="beta"] { --field: red; }',
  '[data-theme="alpha"] .nested { --field: red; } [data-theme="beta"] { --field: red; }',
])("unknown or potentially overlapping generated cascade stays byte-for-byte unchanged: %s", async (rules) => {
  // Ensure a real, profitable common group exists: rejection must not pass
  // merely because the adversarial sample is too small to be worth rewriting.
  const shared = "--common-proof: " + "a".repeat(180) + ";";
  const positive = '[data-theme="first"] { ' + shared + ' } [data-theme="second"] { ' + shared + " }";
  const css = "@layer theme { " + positive + rules + " }";
  expect(await run(css)).toBe(css);
});

const editor = path.join(root, "packages/editor/src");
const globals = path.join(editor, "ok/ok-globals.css");
const tokenMap = path.join(editor, "rich/token-map.css");

test("editor root defaults are removed only under the synchronous higher-priority host mapping", async () => {
  const layer = "vendor.ok-rules";
  const fixture = `@layer vendor.ok-rules {
    .ok-root { --background: red; --syntax-type: blue; --unknown: gray; color-scheme: light; }
    .ok-root { --background: green !important; }
    .ok-root, .companion { --background: purple; }
    .dark:where(.ok-root, .ok-root *) { --background: orange; }
    .ok-root [data-slot="kbd"] { --muted-foreground: pink; }
    @supports (display: grid) { .ok-root { --foreground: white; } }
  }
  @layer vendor.ok-utilities { .ok-root { --background: silver; } }`;
  const result = await postcss([workbenchThemeCss(root)]).process(fixture, { from: globals });
  expect(result.messages).toContainEqual(expect.objectContaining({ type: "dependency", file: tokenMap }));
  expect(result.css).not.toContain("red;");
  expect(result.css).not.toContain("blue;");
  expect(result.css).toContain("@layer " + layer);
  expect(result.css).toContain("color-scheme: light");
  expect(result.css).toContain("--unknown: gray");
  for (const value of ["green !important", "purple", "orange", "pink", "white", "silver"]) {
    expect(result.css).toContain(value);
  }
  expect(await run(fixture, path.join(editor, "other/ok-globals.css"))).toBe(fixture);
});

test("all hosted editor entries load the mapping and keep the actual scoped root values", async () => {
  for (const entry of ["rich/index.ts", "rich/CommentsPanelHost.tsx", "host/explorer.tsx"]) {
    const source = readFileSync(path.join(editor, entry), "utf8");
    expect(source, entry).toMatch(/^import "(?:\.\/|\.\.\/rich\/)token-map\.css";$/mu);
  }

  const globalsCss = readFileSync(globals, "utf8");
  const hostCss = readFileSync(tokenMap, "utf8");
  const scoped = await postcss([okScopePlugin()]).process(globalsCss, { from: globals });
  const hosted = await postcss([okScopePlugin(), workbenchThemeCss(root)]).process(globalsCss, { from: globals });
  const rows = (text: string, layer: string) => {
    const props = new Map<string, string>();
    for (const node of postcss.parse(text).nodes) {
      if (node.type !== "atrule" || node.name !== "layer" || node.params !== layer) continue;
      for (const rule of node.nodes ?? []) {
        if (rule.type !== "rule" || rule.selector !== ".ok-root") continue;
        for (const decl of rule.nodes) if (decl.type === "decl" && !decl.important) props.set(decl.prop, decl.value);
      }
    }
    return props;
  };
  const original = rows(scoped.css, "vendor.ok-rules");
  const trimmed = rows(hosted.css, "vendor.ok-rules");
  const higher = rows(hostCss, "vendor.ok-host");
  expect(original.has("--background")).toBe(true);
  expect(trimmed.has("--background")).toBe(false);
  expect(trimmed.has("--ok-tree-problem-warning")).toBe(true);
  expect(new Map([...trimmed, ...higher])).toEqual(new Map([...original, ...higher]));
  expect(Buffer.byteLength(hosted.css)).toBeLessThan(Buffer.byteLength(scoped.css));
});
