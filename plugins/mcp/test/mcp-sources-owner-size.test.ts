import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// The old root must actually fail this first assertion, not an import of a
// file that does not yet exist in the tests-only revision.
test("MCP source workspace has bounded presentation ownership", () => {
  const lines = (file: string) =>
    readFileSync(new URL("../src/ui/" + file, import.meta.url), "utf8").split("\n").length - 1;
  expect(lines("McpSourcesPanel.tsx")).toBeLessThanOrEqual(950);
  expect(lines("McpSourcesWorkspace.tsx")).toBeLessThanOrEqual(450);
});
