import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { expectedTypeProjects, verifyTypeProject } from "./check-type-project-coverage.mjs";

const sourceRoot = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(sourceRoot, "package.json"), "utf8"));

test("the public typecheck has two serial phases, including original packages and actual supplemental compilation", () => {
  const phases = pkg.scripts.typecheck.split(" && ");
  assert.deepEqual(phases, [
    'pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types',
    "pnpm run typecheck:source",
  ]);
  assert.equal(
    pkg.scripts["typecheck:source"],
    "node scripts/typecheck-supplemental.mjs && pnpm -r --workspace-concurrency=1 run typecheck",
  );
});

test("actual parsed root project includes every tracked root test config and the implementations paired with declarations", () => {
  const cited = [
    "playwright.config.ts",
    "playwright.vendor.config.ts",
    "playwright.packaged.config.ts",
    "playwright.visual.config.ts",
    "vitest.config.ts",
    "packages/editor/test/fixtures/clipboard-preview-ownership.mjs",
    "packages/editor/test/fixtures/mode-switch-ownership.mjs",
    "packages/editor/test/fixtures/raw-mdx-view-ownership.mjs",
    "packages/editor/test/fixtures/source-overlay-ownership.mjs",
  ];
  const expected = expectedTypeProjects(cited).find(({ config }) => config === "tsconfig.json");
  assert.ok(expected);
  assert.deepEqual(expected.sources, [...cited].sort());
  assert.deepEqual(verifyTypeProject(sourceRoot, expected).missing, []);
});

test("the supplemental compiler discovers distinct public roots and stops at the first actual failing project", async () => {
  // A missing baseline entry must fail as an ordinary assertion, not abort test-file collection.
  const entry = new URL("./typecheck-supplemental.mjs", import.meta.url);
  assert.ok(fs.existsSync(entry), "missing runnable supplemental compiler");
  const { runSupplemental, supplementalProjects } = await import(entry.href);
  const files = [
    "tests/a.ts",
    "apps/server/scripts/server.mjs",
    "plugins/example/src/engine/a.ts",
    "plugins/example/src/ui/a.tsx",
    "plugins/example/test/a.ts",
  ];
  const projects = supplementalProjects(files);
  assert.deepEqual(projects, [
    "tsconfig.json",
    "plugins/example/tsconfig.engine.json",
    "plugins/example/tsconfig.ui.json",
  ]);
  const ran = [];
  assert.equal(
    runSupplemental(sourceRoot, projects, (_root, config) => {
      ran.push(config);
      return ran.length === 2 ? 2 : 0;
    }),
    2,
  );
  assert.deepEqual(ran, projects.slice(0, 2));
});

test("the locked compiler must really reject a bad implementation, not accept inventory alone", async () => {
  const entry = new URL("./typecheck-supplemental.mjs", import.meta.url);
  assert.ok(fs.existsSync(entry), "missing semantic compiler");
  const { compileProject } = await import(entry.href);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "huhu-typecheck-project-"));
  try {
    fs.writeFileSync(
      path.join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { strict: true, types: [], lib: ["ES2023"], skipLibCheck: true, noEmit: true },
        files: ["fixture.ts"],
      }),
    );
    const file = path.join(root, "fixture.ts");
    fs.writeFileSync(file, "export const value: number = 'not a number';\n");
    let diagnostics = "";
    assert.notEqual(
      compileProject(root, "tsconfig.json", (v) => {
        diagnostics += v;
      }),
      0,
    );
    assert.match(diagnostics, /TS2322/);
    diagnostics = "";
    fs.writeFileSync(file, "export const value: number = 4;\n");
    assert.equal(
      compileProject(root, "tsconfig.json", (v) => {
        diagnostics += v;
      }),
      0,
    );
    assert.equal(diagnostics, "");
    assert.deepEqual(fs.readdirSync(root).sort(), ["fixture.ts", "tsconfig.json"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the root test command runs all type gate contract suites once with Node and keeps Vitest", () => {
  const [node, vitest] = pkg.scripts.test.split(" && ");
  assert.equal(vitest, "vitest run");
  const args = node.split(" ");
  assert.deepEqual(args.slice(0, 3), ["node", "--test", "--test-concurrency=1"]);
  for (const file of [
    "scripts/check-type-project-coverage.test.mjs",
    "scripts/typecheck-supplemental.test.mjs",
    "packages/editor/build/typecheck-projects.test.mjs",
  ]) {
    assert.equal(args.filter((arg) => arg === file).length, 1);
  }
});
