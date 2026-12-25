import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { verifyWorkspaceTypeRoots } from "./check-workspace-type-roots.mjs";

const source = /\.[cm]?[jt]sx?$/u;
const typed = /\.[cm]?tsx?$/u;
const javascript = /\.[cm]?jsx?$/u;
const relative = (root, file) => path.relative(root, file).split(path.sep).join("/");

export function expectedTypeProjects(files) {
  const tracked = [...new Set(files)].sort();
  const project = (config, accepts) => ({ config, sources: tracked.filter(accepts) });
  const ambient = new Set([
    "apps/desktop/src/renderer/env.d.ts",
    "apps/desktop/src/renderer/vite-url.d.ts",
    "apps/desktop/src/main/assets.d.ts",
  ]);
  const workspaceTestJs = (f) => /^(?:apps|packages|plugins)\/[^/]+\/tests?\//u.test(f) && javascript.test(f);
  const workspaceFixture = (f) =>
    /^(?:apps|packages|plugins|scripts)\//u.test(f) &&
    /(?:^|\/)(?:fixtures|test-fixtures|__fixtures__)\//u.test(f) &&
    source.test(f);
  const rootSource = (f) =>
    (!f.includes("/") && /(?:^|\.)config\.[cm]?tsx?$/u.test(f)) ||
    f === "vitest.workspace.ts" ||
    (/^packages\/editor\/test\/(?:e2e|probes)\//u.test(f) && source.test(f)) ||
    workspaceTestJs(f) ||
    workspaceFixture(f) ||
    ((f.startsWith("tests/") || f.startsWith("apps/desktop/test/")) && source.test(f)) ||
    (/^scripts\/[^/]+$/u.test(f) && typed.test(f)) ||
    ambient.has(f);
  const projects = [
    project("tsconfig.json", rootSource),
    project("apps/server/tsconfig.json", (f) => f.startsWith("apps/server/") && source.test(f)),
  ];
  const plugins = [
    ...new Set(tracked.map((f) => /^plugins\/([^/]+)\/src\/(?:engine|ui)\//u.exec(f)?.[1]).filter(Boolean)),
  ];
  for (const plugin of plugins) {
    const base = `plugins/${plugin}`;
    projects.push(
      project(
        base + "/tsconfig.json",
        (f) => (f.startsWith(base + "/src/") || f.startsWith(base + "/test/")) && typed.test(f),
      ),
    );
    for (const group of ["engine", "ui"])
      projects.push(
        project(
          base + "/tsconfig." + group + ".json",
          (f) => f.startsWith(base + "/src/" + group + "/") && source.test(f),
        ),
      );
  }
  return projects.filter((p) => p.sources.length > 0);
}

/** This checks actual TypeScript root-file discovery, not compiler diagnostics. */
export function verifyTypeProject(root, { config, sources }) {
  const file = path.join(root, config);
  const raw = ts.readConfigFile(file, ts.sys.readFile);
  if (raw.error)
    return { config, expected: sources.length, included: 0, missing: sources, invalid: ["config-not-readable"] };
  const parsed = ts.parseJsonConfigFileContent(raw.config, ts.sys, path.dirname(file), {}, file);
  const actual = new Set(parsed.fileNames.map((name) => relative(root, name)));
  const missing = sources.filter((name) => !actual.has(name));
  const invalid = [];
  for (const option of [
    "strict",
    "noUncheckedIndexedAccess",
    "exactOptionalPropertyTypes",
    "noImplicitOverride",
    "noEmit",
  ])
    if (parsed.options[option] !== true) invalid.push("required:" + option);
  if (parsed.options.noCheck === true) invalid.push("forbidden:noCheck");
  if (sources.some((name) => javascript.test(name))) {
    for (const option of ["allowJs", "checkJs"])
      if (parsed.options[option] !== true) invalid.push("required:" + option);
  }
  if (parsed.errors.length) invalid.push(...parsed.errors.map((error) => "TS" + error.code));
  return { config, expected: sources.length, included: sources.length - missing.length, missing, invalid };
}

export function verifyTypeCoverage(root, files, options = {}) {
  const rows = expectedTypeProjects(files).map((project) => verifyTypeProject(root, project));
  assert.ok(
    rows.some((r) => r.config === "tsconfig.json") && rows.some((r) => r.config === "apps/server/tsconfig.json"),
    "root and server source coverage required",
  );
  const workspaceMembership = verifyWorkspaceTypeRoots(root, files, options);
  return {
    projects: rows,
    workspaceMembership,
    passed: workspaceMembership.passed && rows.every((row) => row.missing.length === 0 && row.invalid.length === 0),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = process.cwd();
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\u0000")
    .filter(Boolean);
  const result = verifyTypeCoverage(root, files, { requireWorkspaceInventory: true });
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
}
