import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
function selectors(source: string) {
  const result = new Set<string>();
  postcss.parse(source).walkRules((rule) => {
    for (const selector of rule.selectors) result.add(selector);
  });
  return result;
}

test("real Home widget renderers own their private rules and do not acquire either entire plugin stylesheet", () => {
  for (const [plugin, widget, page] of [
    [
      "notes",
      [".notes-home-widget-list", ".notes-home-widget-note", ".notes-home-widget-note > p"],
      ".notes-create-form",
    ],
    [
      "tasks",
      [".tasks-home-widget", ".tasks-home-widget-row", ".tasks-home-widget-task > strong"],
      ".tasks-detail-subsection",
    ],
  ] as const) {
    const read = (file: string) => readFileSync(path.join(root, "plugins", plugin, "src/ui", file), "utf8");
    const full = selectors(read(plugin + ".css"));
    expect(full.has(page)).toBe(true);
    if (plugin === "tasks") {
      expect(full.has(".hu-tw-detail-section")).toBe(false);
      expect(full.has(".tasks-detail-subsection h3")).toBe(true);
    }
    for (const marker of widget) expect(full.has(marker), plugin + " still ships an unrelated surface").toBe(false);
    expect(read("index.tsx")).toContain('import "./' + plugin + '.css"');
    expect(read("widget-entry.ts")).not.toContain(plugin + ".css");
    expect(read("HomeWidget.tsx")).toContain('import "./home-widget.css"');
    const css = read("home-widget.css");
    expect(css.split("\n")[0]).toBe("@layer theme, tokens, base, vendor, components, shell, modules;");
    const own = selectors(css);
    expect(own.has(page)).toBe(false);
    for (const marker of widget) expect(own.has(marker), plugin + " widget missing " + marker).toBe(true);
  }
});
