import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { expectedTypeProjects, verifyTypeCoverage } from "./check-type-project-coverage.mjs";

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "huhu-type-coverage-"));
  const files = [
    "tests/e2e/a.spec.ts",
    "tests/fixtures/fixture.mjs",
    "apps/desktop/test/b.test.tsx",
    "apps/desktop/src/renderer/env.d.ts",
    "scripts/check.d.mts",
    "scripts/prepare.ts",
    "apps/server/scripts/package.mjs",
    "plugins/example/src/engine/engine.ts",
    "plugins/example/src/ui/ui.tsx",
    "plugins/example/test/original.test.ts",
  ];
  const strict = {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noImplicitOverride: true,
    noEmit: true,
  };
  const write = (file, value) => {
    const name = path.join(root, file);
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, typeof value === "string" ? value : JSON.stringify(value));
  };
  for (const name of files) write(name, "export {};\n");
  const rootConfig = {
    compilerOptions: { ...strict, allowJs: true, checkJs: true },
    include: [
      "tests/**/*",
      "apps/desktop/test/**/*",
      "apps/desktop/src/renderer/env.d.ts",
      "scripts/*.ts",
      "scripts/*.mts",
    ],
  };
  write("tsconfig.json", rootConfig);
  write("apps/server/tsconfig.json", {
    compilerOptions: { ...strict, allowJs: true, checkJs: true },
    include: ["scripts"],
  });
  write("plugins/example/tsconfig.json", { compilerOptions: strict, include: ["src", "test"] });
  write("plugins/example/tsconfig.engine.json", { compilerOptions: strict, include: ["src/engine"] });
  write("plugins/example/tsconfig.ui.json", { compilerOptions: strict, include: ["src/ui"] });
  try {
    run({ root, files, write, rootConfig, strict });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("the actual TS configuration parser verifies all root, server and separate plugin source groups", () =>
  fixture(({ root, files }) => {
    const result = verifyTypeCoverage(root, files);
    assert.equal(expectedTypeProjects(files).length, 5);
    assert.equal(result.passed, true);
    assert.equal(result.projects.length, 5);
    assert.equal(result.projects.find((p) => p.config === "tsconfig.json").included, 6);
  }));

test("missing a real root test or desktop path cannot be hidden by a declared include or exclusion", () =>
  fixture(({ root, files, rootConfig, write }) => {
    write("tsconfig.json", { ...rootConfig, exclude: ["tests/**/*"] });
    const result = verifyTypeCoverage(root, files);
    assert.equal(result.passed, false);
    assert.deepEqual(result.projects[0].missing, ["tests/e2e/a.spec.ts", "tests/fixtures/fixture.mjs"]);
    write("tsconfig.json", { ...rootConfig, include: ["tests/**/*", "scripts/*.ts", "scripts/*.mts"] });
    assert.ok(verifyTypeCoverage(root, files).projects[0].missing.includes("apps/desktop/test/b.test.tsx"));
  }));

test("server and explicit root test JavaScript cannot be counted in a project with checking disabled", () =>
  fixture(({ root, files, rootConfig, strict, write }) => {
    write("apps/server/tsconfig.json", {
      compilerOptions: { ...strict, allowJs: true, checkJs: false },
      include: ["scripts"],
    });
    const first = verifyTypeCoverage(root, files);
    assert.equal(first.passed, false);
    assert.ok(first.projects[1].invalid.includes("required:checkJs"));
    write("tsconfig.json", {
      ...rootConfig,
      compilerOptions: { ...rootConfig.compilerOptions, allowJs: false, checkJs: false },
    });
    assert.ok(verifyTypeCoverage(root, files).projects[0].missing.includes("tests/fixtures/fixture.mjs"));
  }));

test("a combined plugin project cannot stand in for its actual independent engine and UI projects", () =>
  fixture(({ root, files }) => {
    fs.rmSync(path.join(root, "plugins/example/tsconfig.engine.json"));
    const result = verifyTypeCoverage(root, files);
    assert.equal(result.passed, false);
    assert.deepEqual(result.projects.find((r) => r.config.endsWith("tsconfig.engine.json")).missing, [
      "plugins/example/src/engine/engine.ts",
    ]);
  }));

test("discovery rejects disabled strict flags and noCheck even if every path is present", () =>
  fixture(({ root, files, rootConfig, write }) => {
    write("tsconfig.json", {
      ...rootConfig,
      compilerOptions: { ...rootConfig.compilerOptions, strict: false, noCheck: true },
    });
    const result = verifyTypeCoverage(root, files);
    assert.equal(result.passed, false);
    assert.ok(result.projects[0].invalid.includes("required:strict"));
    assert.ok(result.projects[0].invalid.includes("forbidden:noCheck"));
  }));

test("a tracked JavaScript implementation sharing its declaration stem is not lost to TS glob precedence", () =>
  fixture(({ root, files, rootConfig, write }) => {
    const implementation = "apps/desktop/test/declaration-twin.mjs";
    const declaration = "apps/desktop/test/declaration-twin.d.mts";
    write(implementation, "export function value() { return 1; }");
    write(declaration, "export declare function value(): number;");
    files.push(implementation, declaration);
    const hidden = verifyTypeCoverage(root, files);
    assert.equal(hidden.passed, false);
    assert.deepEqual(hidden.projects[0].missing, [implementation]);
    write("tsconfig.json", { ...rootConfig, files: [implementation] });
    const explicit = verifyTypeCoverage(root, files);
    assert.equal(explicit.passed, true);
  }));

test("all tracked workspace test JS and fixture sources enter root, including declaration twins", () =>
  fixture(({ root, files, rootConfig, write }) => {
    const extra = [
      "apps/engine/test/fixtures/provider.cjs",
      "apps/engine/test/plugin-manifests.test.mjs",
      "packages/editor/test/fixtures/twin.mjs",
      "packages/editor/test/fixtures/twin.d.mts",
      "packages/editor/src/vendor/fixtures/generate.ts",
      "plugins/example/test/fixtures/provider.cjs",
      "scripts/fixtures/ui-author.mjs",
    ];
    for (const name of extra) {
      write(name, "export {};");
      files.push(name);
    }
    const missing = verifyTypeCoverage(root, files).projects[0].missing;
    assert(extra.every((name) => missing.includes(name)));
    const include = [
      ...rootConfig.include,
      "apps/*/test/**/*.mjs",
      "apps/**/fixtures/**/*",
      "packages/**/fixtures/**/*",
      "plugins/**/fixtures/**/*",
      "scripts/**/fixtures/**/*",
    ];
    write("tsconfig.json", { ...rootConfig, include, files: [extra[2]] });
    const result = verifyTypeCoverage(root, files);
    assert.equal(result.passed, true);
    assert(extra.every((name) => expectedTypeProjects(files)[0].sources.includes(name)));
  }));
