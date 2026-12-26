// The vendor declaration build remains the first phase. In the second phase
// these genuine compiler runs precede, never replace, the original serial
// package typechecks (including their tests and the independent server).
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expectedTypeProjects, verifyTypeCoverage } from "./check-type-project-coverage.mjs";

const require = createRequire(import.meta.url);
const tsc = require.resolve("typescript/lib/tsc.js");

export function supplementalProjects(tracked) {
  return expectedTypeProjects(tracked)
    .map(({ config }) => config)
    .filter((config) => config === "tsconfig.json" || /^plugins\/[^/]+\/tsconfig\.(?:engine|ui)\.json$/u.test(config));
}

export function compileProject(root, config, capture) {
  const child = spawnSync(
    process.execPath,
    [tsc, "--noEmit", "--pretty", "false", "--project", path.join(root, config)],
    {
      cwd: root,
      shell: false,
      stdio: capture ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
      encoding: "utf8",
    },
  );
  if (capture) capture((child.stdout ?? "") + (child.stderr ?? ""));
  if (child.error) throw child.error;
  // A signal or missing exit status is not a successful compiler result.
  return child.status ?? 1;
}

export function runSupplemental(root, projects, run = compileProject) {
  for (const config of projects) {
    console.log("TypeScript:", config);
    const status = run(root, config);
    if (status !== 0) return status;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = process.cwd();
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const membership = verifyTypeCoverage(root, tracked, { requireWorkspaceInventory: true });
  if (!membership.passed) {
    console.error(
      JSON.stringify(
        {
          projects: membership.projects.filter(({ missing, invalid }) => missing.length || invalid.length),
          workspaceMembership: membership.workspaceMembership,
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  } else {
    const own = membership.workspaceMembership;
    console.log("TypeScript directly owned roots:", own.included, "/", own.expected);
    console.log("Upstream editor tests without direct typecheck (not certified):", own.upstreamTests.missing.length);
    process.exitCode = runSupplemental(root, supplementalProjects(tracked));
  }
}
