import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Demarcate the transport boundary without collapsing the four provider
// launch plans, intent checks, capability probes or adapter identities.
test.each(["codex", "claude", "pi", "agy"])("%s uses the one authenticated provider channel", (provider) => {
  const load = (file: string) => readFileSync(new URL("../src/engine/" + file + ".ts", import.meta.url), "utf8");
  const driver = load(provider + "-dispatch");
  const sources = provider === "codex" ? [driver, load("codex-control")] : [driver];
  expect(driver).toContain('from "./provider-control.js"');
  expect(driver).toContain("implements ControlledProviderDriver");
  expect(driver).toContain("authenticate(");
  expect(driver).toContain("controlResponse(");
  for (const source of sources) {
    expect(source).not.toMatch(/function (?:controlResponse|authenticate)\b|createHmac\(/u);
  }
});
