import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const retired = new Set([
  "hu-health-check",
  "hu-health-hero",
  "hu-health-notification",
  "hu-plugin-detail-top",
  "shell-date-help-grid",
  "shell-desktop-layer",
  "shell-desktop-layer-grid",
  "shell-health-check-icon",
  "shell-health-orb",
  "shell-home-footnote",
  "shell-home-grid",
  "shell-home-main-column",
  "shell-home-side-column",
  "shell-knowledge-inline-check",
  "shell-permission-tags",
  "shell-task-open",
]);
// Each branch must *positively require* a retired class: a negative pseudo, a
// live alternative in a comma-list, or an unknown ownership is not evidence.
function exclusivelyHistorical(selector: string) {
  return selectorParser()
    .astSync(selector)
    .nodes.every((branch) => branch.nodes.some((node) => node.type === "class" && retired.has(node.value)));
}
test("global entry no longer ships rules whose every alternative belonged to a removed view", () => {
  const extra: string[] = [];
  const visited = new Set<string>();
  function inspect(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const sheet = postcss.parse(read(file), { from: file });
    sheet.walkRules((rule) => {
      if (exclusivelyHistorical(rule.selector)) extra.push(file + ":" + rule.source?.start?.line);
    });
    sheet.walkAtRules("import", (node) => {
      const target = /^["\x27](\.[^"\x27]+)["\x27]/.exec(node.params)?.[1];
      if (target) inspect(path.join(path.dirname(file), target));
    });
  }
  for (const file of [
    "packages/ui/src/styles/components/core.css",
    "packages/ui/src/styles/components/feedback.css",
    "packages/workbench/src/shell/shell.css",
  ])
    inspect(file);
  expect(extra).toEqual([]);
  expect(exclusivelyHistorical(".live:not(.shell-home-grid)")).toBe(false);
  expect(exclusivelyHistorical(".shell-home-grid, .live")).toBe(false);
});
test("the active replacement views still have each visible layout in their actual stylesheet", () => {
  for (const [renderer, style, marker] of [
    ["home/Dashboard.tsx", "home/dashboard.css", "hu-dashboard"],
    ["settings/AboutPage.tsx", "settings/about.css", "shell-about-hero"],
    ["plugins/PluginCenterModule.tsx", "plugins/plugin-center.css", "shell-plugin-mini-icon"],
    ["health/HealthModule.tsx", "health/health.css", "shell-diagnostic-inbox"],
  ] as const) {
    const prefix = "packages/workbench/src/";
    expect(read(prefix + renderer)).toContain(marker);
    let owns = false;
    postcss.parse(read(prefix + style)).walkRules((rule) => {
      for (const branch of selectorParser().astSync(rule.selector).nodes)
        if (branch.nodes.some((n) => n.type === "class" && n.value === marker)) owns = true;
    });
    expect(owns, marker).toBe(true);
  }
});
