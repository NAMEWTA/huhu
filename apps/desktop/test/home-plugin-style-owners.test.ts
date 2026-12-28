import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
function selectors(entry: string) {
  const result = new Set<string>();
  const visited = new Set<string>();
  function inspect(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const sheet = postcss.parse(readFileSync(file, "utf8"), { from: file });
    sheet.walkRules((rule) => {
      for (const selector of rule.selectors) result.add(selector);
    });
    sheet.walkAtRules("import", (node) => {
      const target = /^["\x27](\.[^"\x27]+)["\x27]/.exec(node.params)?.[1];
      if (!target) throw new Error("Unsupported widget stylesheet import: " + node.params);
      inspect(path.resolve(path.dirname(file), target));
    });
  }
  inspect(entry);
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
    const file = (name: string) => path.join(root, "plugins", plugin, "src/ui", name);
    const read = (name: string) => readFileSync(file(name), "utf8");
    const full = selectors(file(plugin + ".css"));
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
    expect(css.split(/\r?\n/u)[0]).toBe("@layer theme, tokens, base, vendor, components, shell, modules;");
    const own = selectors(file("home-widget.css"));
    expect(own.has(page)).toBe(false);
    for (const marker of widget) expect(own.has(marker), plugin + " widget missing " + marker).toBe(true);
  }
});
