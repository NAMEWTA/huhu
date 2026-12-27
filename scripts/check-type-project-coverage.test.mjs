import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { expectedTypeProjects, verifyTypeCoverage, verifyTypeProject } from "./check-type-project-coverage.mjs";
import { repositoryFiles } from "./repository-files.mjs";

test("large Git inventories preserve every indexed path and only include untracked sources on request", (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "huhu-inventory-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (args, input) => execFileSync("git", args, { cwd, input, encoding: "utf8" });
  git(["init", "-q"]);
  const blob = git(["hash-object", "-w", "--stdin"], "").trim();
  const paths = Array.from({ length: 10000 }, (_, i) => `apps/${"a".repeat(98)}/${String(i).padStart(4, "0")}.ts`);
  paths.push("plugins/最后 一项.tsx");
  assert.ok(Buffer.byteLength(paths.join("\0")) > 1024 * 1024);
  git(["update-index", "-z", "--index-info"], paths.map((name) => `100644 ${blob}\t${name}\0`).join(""));
  fs.writeFileSync(path.join(cwd, ".git", "info", "exclude"), "generated.css\n");
  fs.writeFileSync(path.join(cwd, "generated.css"), "");
  fs.writeFileSync(path.join(cwd, "draft.css"), "");
  assert.deepEqual(repositoryFiles(cwd), paths);
  assert.deepEqual(repositoryFiles(cwd, { includeUntracked: true }).sort(), [...paths, "draft.css"].sort());
});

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

test("workspace configuration and editor browser and probe entrypoints have direct root ownership", () =>
  fixture(({ root, files, rootConfig, write }) => {
    const owned = [
      "vitest.workspace.ts",
      "packages/editor/test/e2e/browser.spec.ts",
      "packages/editor/test/probes/probe.ts",
    ];
    for (const source of owned) {
      files.push(source);
      write(source, "export {};\n");
    }
    const missing = verifyTypeCoverage(root, files).projects[0].missing;
    assert(owned.every((source) => missing.includes(source)));
    write("tsconfig.json", {
      ...rootConfig,
      include: [
        ...rootConfig.include,
        "vitest.workspace.ts",
        "packages/editor/test/e2e/**/*",
        "packages/editor/test/probes/**/*",
      ],
    });
    assert.equal(verifyTypeCoverage(root, files).passed, true);
  }));

test("a real workspace source cannot pass through transitive imports or an unexecuted compiler project", () =>
  fixture(({ root, files, strict, write }) => {
    const manifests = [
      [
        "package.json",
        {
          typecheck:
            'pnpm --workspace-concurrency=1 --filter "./vendor/*" run build:types && pnpm run typecheck:source',
          "typecheck:source":
            "node scripts/typecheck-supplemental.mjs && pnpm -r --workspace-concurrency=1 run typecheck",
        },
      ],
      ["apps/desktop/package.json", { typecheck: "tsc --noEmit -p tsconfig.json" }],
      ["apps/server/package.json", { typecheck: "tsc -p tsconfig.json" }],
      ["plugins/example/package.json", { typecheck: "tsc --noEmit -p tsconfig.json" }],
      ["packages/example/package.json", { typecheck: "tsc --noEmit -p tsconfig.json" }],
    ];
    for (const [name, scripts] of manifests) {
      files.push(name);
      write(name, { scripts });
    }
    files.push(
      "tsconfig.json",
      "apps/desktop/tsconfig.json",
      "apps/server/tsconfig.json",
      "plugins/example/tsconfig.json",
      "plugins/example/tsconfig.engine.json",
      "plugins/example/tsconfig.ui.json",
      "packages/example/tsconfig.json",
      "packages/example/tsconfig.unused.json",
    );
    write("apps/desktop/tsconfig.json", { compilerOptions: strict, include: ["src"] });
    const app = "packages/example/src/main.ts";
    const orphan = "packages/example/scripts/prepare.ts";
    files.push(app, orphan);
    write(app, 'import "../scripts/prepare.js";\nexport {};\n');
    write(orphan, "export const value = 1;\n");
    write("packages/example/tsconfig.json", { compilerOptions: strict, include: ["src"] });
    // An unexecuted config cannot qualify the file, even if it would list it.
    write("packages/example/tsconfig.unused.json", { compilerOptions: strict, include: ["scripts"] });
    const excluded = verifyTypeCoverage(root, files, { requireWorkspaceInventory: true });
    assert.equal(excluded.passed, false);
    assert(excluded.workspaceMembership.missing.includes(orphan));
    write("packages/example/tsconfig.json", { compilerOptions: strict, include: ["src", "scripts"] });
    assert.equal(verifyTypeCoverage(root, files, { requireWorkspaceInventory: true }).passed, true);
    write("packages/example/package.json", { scripts: { typecheck: "echo passed" } });
    const bypass = verifyTypeCoverage(root, files, { requireWorkspaceInventory: true });
    assert.equal(bypass.passed, false);
    assert(bypass.workspaceMembership.invalid.includes("packages/example:unverified-typecheck-caller"));
    write("packages/example/package.json", { scripts: { typecheck: "tsc --noEmit -p tsconfig.json" } });
    files.splice(files.indexOf("packages/example/package.json"), 1);
    assert(
      verifyTypeCoverage(root, files, { requireWorkspaceInventory: true }).workspaceMembership.invalid.includes(
        "packages/example:missing-package-manifest",
      ),
    );
  }));

test("the editor Find public declaration and its separately resolved implementation are both direct strict roots", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const editor = "packages/editor";
  const exports = JSON.parse(fs.readFileSync(path.join(root, editor, "package.json"), "utf8")).exports;
  const entry = exports["./editor-find-shortcut"];
  assert.equal(entry.types, "./src/host/editor-find-shortcut.d.ts");
  assert.equal(entry.default, "./src/host/editor-find-shortcut.ts");
  const types = path.join(editor, entry.types).split(path.sep).join("/");
  const runtime = path.join(editor, entry.default).split(path.sep).join("/");
  const consumer = path.join(root, "plugins/notes/src/ui/viewers/PdfView.tsx");
  const notesConfig = path.join(root, "plugins/notes/tsconfig.json");
  const notes = ts.readConfigFile(notesConfig, ts.sys.readFile);
  assert.equal(notes.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(notes.config, ts.sys, path.dirname(notesConfig), {}, notesConfig);
  assert.deepEqual(parsed.errors, []);
  const imported = ts.preProcessFile(fs.readFileSync(consumer, "utf8"), true, true).importedFiles;
  assert(imported.some(({ fileName }) => fileName === "@huhu/editor/editor-find-shortcut"));
  const resolved = ts.resolveModuleName(
    "@huhu/editor/editor-find-shortcut",
    consumer,
    parsed.options,
    ts.sys,
  ).resolvedModule;
  assert(resolved, "the real Notes public package types must resolve");
  assert.equal(fs.realpathSync(resolved.resolvedFileName), fs.realpathSync(path.join(root, types)));

  const read = (file) =>
    ts.createSourceFile(file, fs.readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
  const typesSource = read(types);
  const runtimeSource = read(runtime);
  const declaration = typesSource.statements.find(ts.isFunctionDeclaration);
  const statement = runtimeSource.statements.find(ts.isVariableStatement);
  assert(declaration && declaration.name?.text === "matchesEditorFind");
  assert(statement);
  assert(ts.getModifiers(declaration)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword));
  assert(ts.getModifiers(statement)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword));
  const implementation = statement.declarationList.declarations.find(
    ({ name }) => name.getText() === "matchesEditorFind",
  );
  assert(implementation?.initializer && ts.isArrowFunction(implementation.initializer));
  const signature = (node) => ({
    parameters: node.parameters.map((parameter) => ({
      name: parameter.name.getText(),
      type: parameter.type?.getText(),
    })),
    returns: node.type?.getText(),
  });
  assert.deepEqual(signature(declaration), {
    parameters: [{ name: "event", type: "KeyboardEvent" }],
    returns: "boolean",
  });
  assert.deepEqual(signature(implementation.initializer), signature(declaration));

  const membership = verifyTypeProject(root, {
    config: "packages/editor/tsconfig.host.json",
    sources: [types, runtime],
  });
  assert.deepEqual(membership.invalid, []);
  assert.deepEqual(membership.missing, []);
  assert.equal(membership.included, 2);
});
