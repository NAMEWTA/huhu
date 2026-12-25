import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ordinaryCounts = new Map([
  ...["tasks", "native", "standalone-web", "rule", "tools-web", "git", "gateway", "homecli"].map((mode) => [mode, 1]),
  ...["close", "external-agent", "workspace", "dashboard"].map((mode) => [mode, 2]),
  ["web", 4],
  ["web-terminal", 3],
]);

export function verifyCandidateReport(report, mode, checkout = process.cwd()) {
  const historicalCount = mode === "package" ? 6 : (ordinaryCounts.get(mode) ?? 1);
  assert.equal(report.stats.expected, historicalCount);
  for (const name of ["unexpected", "skipped", "flaky"]) assert.equal(report.stats[name], 0, name);
  assert.equal(report.errors.length, 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, mode] = process.argv.slice(2);
  verifyCandidateReport(JSON.parse(readFileSync(file, "utf8")), mode);
}
