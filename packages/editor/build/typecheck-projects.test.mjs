import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
const normalized = (file) => resolve(file).replaceAll("\\", "/");

function project(name) {
  const config = resolve(root, name);
  const read = ts.readConfigFile(config, ts.sys.readFile);
  assert.equal(read.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, root, undefined, config);
  assert.deepEqual(parsed.errors, []);
  return parsed;
}

test("editor integration tests are typechecked by the strict host project with Vite and vendor aliases", () => {
  const ordinary = project("tsconfig.json");
  const host = project("tsconfig.host.json");
  assert.equal(ordinary.options.strict, true);
  assert.equal(host.options.strict, true);
  assert.equal(host.options.allowImportingTsExtensions, true);
  assert.ok(host.options.types.includes("vite/client"), "local awareness uses Vite's import.meta.hot");
  const ordinaryFiles = new Set(ordinary.fileNames.map(normalized));
  const hostFiles = new Set(host.fileNames.map(normalized));

  for (const name of [
    "test/local-awareness-resume.test.ts",
    "test/compact-agent-highlight.test.tsx",
    "test/page-list-indexes.test.tsx",
    "test/wiki-suggestion-scope.test.tsx",
    "test/rich-file-session.test.tsx",
    "test/compact-link-navigation.test.tsx",
  ]) {
    const file = resolve(root, name);
    assert.equal(ts.sys.fileExists(file), true, name);
    assert.equal(ordinaryFiles.has(normalized(file)), false, name + " must not import vendor source without aliases");
    assert.equal(hostFiles.has(normalized(file)), true, name + " must remain checked with strict host types");
  }

  const importer = resolve(root, "src/host/config-provider.tsx");
  for (const [specifier, target] of [
    ["@/lib/config-context", "src/vendor/open-knowledge/app/src/lib/config-context.ts"],
    ["@inkeep/open-knowledge-core/config/schema", "src/vendor/open-knowledge/core/src/config/schema.ts"],
  ]) {
    const found = ts.resolveModuleName(specifier, importer, host.options, ts.sys).resolvedModule;
    assert.equal(found && normalized(found.resolvedFileName), normalized(resolve(root, target)), specifier);
  }
});

test("A14 live renderer fixtures remain covered by the strict project with their real vendor aliases", () => {
  const ordinary = project("tsconfig.json");
  const host = project("tsconfig.host.json");
  for (const option of ["strict", "noUncheckedIndexedAccess", "exactOptionalPropertyTypes"]) {
    assert.equal(ordinary.options[option], true);
    assert.equal(host.options[option], true);
  }
  const ordinaryFiles = new Set(ordinary.fileNames.map(normalized));
  const hostFiles = new Set(host.fileNames.map(normalized));
  for (const name of [
    "test/clipboard-preview-runtime.test.ts",
    "test/descriptor-placeholder-activation.test.tsx",
    "test/direct-raw-mdx-inflight.test.tsx",
    "test/hosted-editor-language.test.tsx",
    "test/node-property-panel-intent.test.tsx",
    "test/source-overlay-lifetime.test.tsx",
    "test/source-view-admission.test.tsx",
  ]) {
    const file = normalized(resolve(root, name));
    assert.equal(ts.sys.fileExists(file), true, name);
    assert.equal(
      ordinaryFiles.has(file),
      false,
      name + " must not drag aliased vendor types into the ordinary project",
    );
    assert.equal(hostFiles.has(file), true, name + " must receive actual strict semantic checking in its host project");
  }
  const importer = resolve(root, "test/hosted-editor-language.test.tsx");
  for (const [specifier, target] of [
    ["@/editor/full-page-cm-views", "src/vendor/open-knowledge/app/src/editor/full-page-cm-views.ts"],
    ["@inkeep/open-knowledge-core/i18n/locales", "src/vendor/open-knowledge/core/src/i18n/locales.ts"],
  ]) {
    const found = ts.resolveModuleName(specifier, importer, host.options, ts.sys).resolvedModule;
    assert.equal(found && normalized(found.resolvedFileName), normalized(resolve(root, target)), specifier);
  }
});

test("B10 modal focus receives strict host checking against the actual menu and editor module graph", () => {
  const ordinary = project("tsconfig.json");
  const host = project("tsconfig.host.json");
  for (const flag of ["strict", "noUncheckedIndexedAccess", "exactOptionalPropertyTypes"]) {
    assert.equal(ordinary.options[flag], true, flag);
    assert.equal(host.options[flag], true, flag);
  }

  const fixture = normalized(resolve(root, "test/document-modal-focus.test.tsx"));
  assert.equal(ts.sys.fileExists(fixture), true);
  assert.equal(new Set(ordinary.fileNames.map(normalized)).has(fixture), false);
  assert.equal(new Set(host.fileNames.map(normalized)).has(fixture), true);

  const menu = normalized(resolve(root, "src/rich/EditorAssetMenu.tsx"));
  const vendor = "src/vendor/open-knowledge/app/src/";
  function resolvesImportedFile(importer, specifier, expected) {
    const text = ts.sys.readFile(importer);
    assert.equal(typeof text, "string", importer);
    const imports = ts.preProcessFile(text, true, true).importedFiles.map((entry) => entry.fileName);
    assert.ok(imports.includes(specifier), specifier + " must be imported by " + importer);
    const target = ts.resolveModuleName(specifier, importer, host.options, ts.sys).resolvedModule;
    assert.equal(target && normalized(target.resolvedFileName), normalized(resolve(root, expected)), specifier);
  }

  resolvesImportedFile(fixture, "../src/rich/EditorAssetMenu", menu);
  for (const [specifier, target] of [
    ["@/components/ui/dropdown-menu", "components/ui/dropdown-menu.tsx"],
    ["@/editor/active-editor", "editor/active-editor.ts"],
    ["@/editor/plugins/asset-context-menu", "editor/plugins/asset-context-menu.ts"],
    ["@/editor/utils/get-editor-view", "editor/utils/get-editor-view.ts"],
  ]) {
    resolvesImportedFile(menu, specifier, vendor + target);
  }
});
