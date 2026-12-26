import { readFileSync } from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type Root } from "postcss";
import { expect, test } from "vitest";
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
