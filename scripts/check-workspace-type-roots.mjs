import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const typed = /\.[cm]?tsx?$/u;
const workspacePath = /^((?:apps|packages|plugins|vendor)\/[^/]+|examples\/plugins\/[^/]+)\//u;
const workspaceManifest = /^((?:apps|packages|plugins|vendor)\/[^/]+|examples\/plugins\/[^/]+)\/package\.json$/u;
const upstreamTest = (file) =>
  file.startsWith("packages/editor/src/vendor/open-knowledge/") &&
  /(?:\.test\.tsx?|\.test-helper\.ts|\.type-tests\.ts)$/u.test(file);
const rootSource = (file) => !file.includes("/") || file.startsWith("tests/") || file.startsWith("scripts/");
const rootOwnedWorkspaceSource = (file) =>
  file.startsWith("apps/desktop/test/") ||
  /^packages\/editor\/test\/(?:e2e|probes)\//u.test(file) ||
  /(?:^|\/)(?:fixtures|test-fixtures|__fixtures__)\//u.test(file);
const relative = (root, file) => path.relative(root, file).split(path.sep).join("/");
const ordinary = "tsc --noEmit -p tsconfig.json";
const declaration = "tsc -p tsconfig.json";
const editor =
  "node --test build/typecheck-projects.test.mjs && tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.vendor.json && node build/check-host-types.mjs";
const rootTypecheck =
  'pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types && pnpm run typecheck:source';
const sourceTypecheck = "node scripts/typecheck-supplemental.mjs && pnpm -r --workspace-concurrency=1 run typecheck";

function readScripts(root, file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).scripts ?? {};
  } catch {
    return {};
  }
}

function readDirectRoots(root, config, policy) {
  const filename = path.join(root, config);
  const raw = ts.readConfigFile(filename, ts.sys.readFile);
  if (raw.error) return { config, files: new Set(), invalid: [config + ":config-not-readable"] };
  const parsed = ts.parseJsonConfigFileContent(raw.config, ts.sys, path.dirname(filename), {}, filename);
  const invalid = [];
  const required =
    policy === "vendor-declaration"
      ? ["strict", "declaration", "emitDeclarationOnly"]
      : policy === "editor-vendor"
        ? ["strict", "noEmit"]
        : ["strict", "noUncheckedIndexedAccess", "exactOptionalPropertyTypes", "noImplicitOverride", "noEmit"];
  for (const option of required) {
    if (parsed.options[option] !== true) invalid.push(config + ":required:" + option);
  }
  if (policy === "vendor-declaration" && parsed.options.noEmit !== false)
    invalid.push(config + ":required:emit-declarations");
  if (parsed.options.noCheck === true) invalid.push(config + ":forbidden:noCheck");
  invalid.push(...parsed.errors.map((error) => config + ":TS" + error.code));
  return { config, files: new Set(parsed.fileNames.map((name) => relative(root, name))), invalid };
}

/**
 * Independent direct root coverage of every tracked typed application/package
 * source. A file merely reachable through an import is not a root. Only
 * projects invoked by the retained public typecheck are eligible.
 * Upstream editor test snapshots are explicitly reported separately: their
 * existing vendor-test runtime path is not a direct semantic typecheck claim.
 */
export function verifyWorkspaceTypeRoots(root, tracked, { requireWorkspaceInventory = false } = {}) {
  const inventory = new Set(tracked);
  if (!inventory.has("package.json")) {
    return {
      applicable: false,
      passed: !requireWorkspaceInventory,
      expected: 0,
      included: 0,
      missing: [],
      invalid: requireWorkspaceInventory ? ["root:missing-package-manifest"] : [],
      projects: [],
      upstreamTests: { expected: 0, directlyIncluded: 0, missing: [] },
    };
  }
  const typedPaths = [...inventory]
    .filter((file) => typed.test(file) && (rootSource(file) || workspacePath.test(file)))
    .sort();
  const upstream = typedPaths.filter(upstreamTest);
  const expected = typedPaths.filter((file) => !upstreamTest(file));
  const bases = new Set([...inventory].map((file) => workspaceManifest.exec(file)?.[1]).filter(Boolean));
  for (const file of expected) {
    const base = workspacePath.exec(file)?.[1];
    if (base) bases.add(base);
  }
  const scripts = readScripts(root, "package.json");
  const invalid = [];
  if (scripts.typecheck !== rootTypecheck || scripts["typecheck:source"] !== sourceTypecheck)
    invalid.push("root:unverified-typecheck-caller");
  const declarations = [["tsconfig.json", "strict"]];
  for (const base of [...bases].sort()) {
    const manifest = base + "/package.json";
    if (!inventory.has(manifest)) {
      invalid.push(base + ":missing-package-manifest");
      continue;
    }
    const scripts = readScripts(root, manifest);
    if (base === "packages/editor") {
      if (scripts.typecheck !== editor) invalid.push(base + ":unverified-typecheck-caller");
      declarations.push([base + "/tsconfig.json", "strict"]);
      declarations.push([base + "/tsconfig.host.json", "strict"]);
      declarations.push([base + "/tsconfig.vendor.json", "editor-vendor"]);
    } else if (base.startsWith("vendor/")) {
      if (scripts.typecheck !== declaration || scripts["build:types"] !== declaration)
        invalid.push(base + ":unverified-typecheck-caller");
      declarations.push([base + "/tsconfig.json", "vendor-declaration"]);
    } else {
      const command = base === "apps/server" ? declaration : ordinary;
      if (scripts.typecheck !== command) invalid.push(base + ":unverified-typecheck-caller");
      declarations.push([base + "/tsconfig.json", "strict"]);
    }
  }
  const projects = declarations.map(([config, policy]) => readDirectRoots(root, config, policy));
  for (const project of projects) {
    if (!inventory.has(project.config)) invalid.push(project.config + ":not-tracked");
    invalid.push(...project.invalid);
  }
  const owners = (file) => {
    const base = workspacePath.exec(file)?.[1];
    return projects.filter(({ config }) =>
      config === "tsconfig.json"
        ? rootSource(file) || rootOwnedWorkspaceSource(file)
        : base !== undefined && config.startsWith(base + "/"),
    );
  };
  const included = (file) => owners(file).some((project) => project.files.has(file));
  const missing = expected.filter((file) => !included(file));
  const upstreamMissing = upstream.filter((file) => !included(file));
  return {
    applicable: true,
    expected: expected.length,
    included: expected.length - missing.length,
    missing,
    invalid,
    projects: projects.map(({ config, files, invalid }) => ({ config, directRootFiles: files.size, invalid })),
    upstreamTests: {
      expected: upstream.length,
      directlyIncluded: upstream.length - upstreamMissing.length,
      missing: upstreamMissing,
    },
    passed: missing.length === 0 && invalid.length === 0,
  };
}
