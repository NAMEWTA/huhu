import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const layers = "@layer theme, tokens, base, vendor, components, shell, modules;";
const read = (file: string) => readFileSync(path.resolve(root, file), "utf8");

function styleRules(entry: string, seen = new Set<string>()): Set<string> {
  const rules = new Set<string>();
  if (seen.has(entry)) return rules;
  seen.add(entry);
  const css = postcss.parse(read(entry), { from: entry });
  css.walkRules((rule) => {
    for (const selector of rule.selectors) rules.add(selector);
  });
  css.walkAtRules("import", (rule) => {
    const source = /^["'](\.[^"']+)["']/.exec(rule.params)?.[1];
    if (source) for (const item of styleRules(path.join(path.dirname(entry), source), seen)) rules.add(item);
  });
  return rules;
}

const wb = "packages/workbench/src/";
const owners = [
  [wb + "home/HomeModule.tsx", "home-page.css", [".shell-activity-marker", ".shell-home-scroll", ".hu-home-content"]],
  [wb + "home/FocusCard.tsx", "focus-card.css", [".shell-timer-display", ".hu-timer-buttons"]],
  [wb + "home/HabitsCard.tsx", "habit-list.css", [".shell-habit-row", ".shell-habit-row:last-child"]],
  [wb + "settings/VaultPage.tsx", "vault-summary.css", [".shell-metric-grid"]],
  [wb + "settings/StoragePage.tsx", "storage.css", [".hu-storage-local-tabs .hu-segmented-alt"]],
  [wb + "gateway/GatewayModule.tsx", "gateway.css", [".shell-plugin-large-icon", ".shell-desktop-action-grid"]],
  ["plugins/ssh/src/ui/HomeWidget.tsx", "home-widget.css", [".shell-inbox-bullet"]],
] as const;

test("only the actual destination imports the private geometry; the shared chrome and font still load immediately", () => {
  const global = new Set([...styleRules("packages/ui/src/styles/index.css"), ...styleRules(wb + "shell/shell.css")]);
  for (const [file, style, selectors] of owners) {
    for (const selector of selectors) expect(global.has(selector), file + ": " + selector).toBe(false);
    expect(read(file)).toContain('import "./' + style + '";');
    const stylesheet = path.join(path.dirname(file), style);
    expect(read(stylesheet).split("\n")[0]).toBe(layers);
    for (const selector of selectors) expect(styleRules(stylesheet).has(selector), style + ": " + selector).toBe(true);
  }
  for (const required of [".shell-window-titlebar", ".shell-window-titlebar-content", ".rail", ".hu-select"])
    expect(global.has(required), required).toBe(true);
  expect(read("packages/ui/src/styles/index.css")).toContain(
    '@import "@fontsource-variable/jetbrains-mono/wght.css" layer(base);',
  );
});
