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

test("compact editor integration tests are typechecked by the actual strict aliased host project", () => {
  const ordinary = project("tsconfig.json");
  const host = project("tsconfig.host.json");
  assert.equal(ordinary.options.strict, true);
  assert.equal(host.options.strict, true);
  assert.equal(host.options.allowImportingTsExtensions, true);
  const ordinaryFiles = new Set(ordinary.fileNames.map(normalized));
  const hostFiles = new Set(host.fileNames.map(normalized));

  for (const name of [
    "test/compact-agent-highlight.test.tsx",
    "test/page-list-indexes.test.tsx",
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
