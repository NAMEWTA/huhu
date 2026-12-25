// @vitest-environment jsdom
import { expect, test } from "vitest";
import { terminalDisplay } from "../src/ui/TerminalPreferences.js";

test("terminal defaults inherit the workbench, explicit Mono uses the bundled face, and local choices survive", () => {
  const prefs = {
    font: "system",
    size: 16,
    weight: "bold",
    line: 1.2,
    spacing: 1,
    scrollback: 7000,
    bell: true,
  } as const;
  const common = { lineHeight: 1.2, letterSpacing: 1, scrollback: 7000, fontWeight: "bold", fontSize: 16 };
  expect(terminalDisplay(prefs)).toEqual(common);
  expect(terminalDisplay({ ...prefs, font: "monospace" })).toEqual({ ...common, fontFamily: "monospace" });
  expect(terminalDisplay({ ...prefs, font: "JetBrains Mono" })).toEqual({
    ...common,
    fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace',
  });
  for (const font of ["Cascadia Code", "Iosevka"] as const) {
    expect(terminalDisplay({ ...prefs, font })).toEqual({ ...common, fontFamily: `"${font}", monospace` });
  }
  expect(terminalDisplay({ ...prefs, size: 13 })).not.toHaveProperty("fontSize");
});
