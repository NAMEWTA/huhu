#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { builtinPluginMeta } from "../packages/contracts/src/builtin-plugin-meta.ts";
import { hasCssClassPrefix } from "./check-css-classes.mjs";

const root = resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const uiFields = ["commands", "modules", "settingsPages", "homeWidgets"];

// Tasks receipts and the HomeCLI dispatch protocol are private handlers, with
// no public catalog descriptors. Read their actual api.defineCapability calls
// (including aliased helpers) without starting a plugin or copying their names.
function directCapabilities(id) {
  const dir = resolve(root, "plugins", id, "src/engine");
  const result = [];
  for (const relative of readdirSync(dir, { recursive: true })) {
    if (!relative.endsWith(".ts")) continue;
    const source = readFileSync(resolve(dir, relative), "utf8");
    if (!source.includes("defineCapability")) continue;
    const file = ts.createSourceFile(relative, source, ts.ScriptTarget.Latest);
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "defineCapability") {
        const definition = node.arguments[0];
        const options = definition && ts.isCallExpression(definition) && definition.arguments[0];
        if (options && ts.isObjectLiteralExpression(options)) {
          const name = options.properties.find((prop) => ts.isPropertyAssignment(prop) && prop.name.getText(file) === "name");
          if (name && ts.isStringLiteralLike(name.initializer)) result.push({ plugin: id, id: name.initializer.text });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }
  return result;
}

// Use Vite's in-memory module runner to read the real TS/TSX exports. No server,
// optimizer, on-disk bundle, vault, plugin activation or renderer is needed.
export async function readDeclarations() {
  const { createRunnableDevEnvironment, resolveConfig } = await import("vite");
  const config = await resolveConfig(
    {
      root,
      configFile: false,
      envDir: false,
      logLevel: "error",
      // Styles are checked by check-css-classes. No CSS output is emitted here.
      plugins: [
        {
          name: "manifest-styles",
          enforce: "pre",
          resolveId(id) {
            if (/\.css(?:\?|$)/.test(id)) return "\0manifest-style";
          },
          load(id) {
            if (id === "\0manifest-style") return "export default ''";
          },
        },
      ],
      environments: { ssr: { consumer: "server", resolve: { noExternal: [/^@(?:huhu|xterm)\//], mainFields: ["module", "main"] }, optimizeDeps: { noDiscovery: true, include: [] } } },
    },
    "serve",
  );
  const environment = createRunnableDevEnvironment("ssr", config, { hot: false });
  try {
    await environment.init();
    const load = (file) => environment.runner.import(resolve(root, file));
    const { builtinEnginePlugins } = await load("apps/engine/src/builtin-engine-registry.ts");
    const { builtinUiModules, BuiltinUiRegistry } = await load("packages/workbench-app/src/builtin-ui-registry.ts");
    const { createUiStore } = await load("packages/workbench/src/index.ts");
    const { default: desktop } = await load("apps/desktop/electron.vite.config.ts");
    const ui = builtinUiModules(new BuiltinUiRegistry(), createUiStore(), null, () => false);
    const directories = readdirSync(resolve(root, "plugins"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name);
    return {
      manifests: Object.fromEntries(directories.map((id) => [id, readJson(`plugins/${id}/huhu-plugin.json`)])),
      packages: Object.fromEntries(directories.map((id) => [id, readJson(`plugins/${id}/package.json`).name])),
      excluded: desktop.main.build.externalizeDeps.exclude.filter((name) => name.startsWith("@huhu/plugin-")),
      prefixes: Object.values(builtinPluginMeta)
        .map(({ cssPrefix }) => cssPrefix)
        .filter((prefix) => hasCssClassPrefix(prefix + "probe")),
      engine: builtinEnginePlugins.map(({ meta, capabilities, homeWidget }) => ({
        id: meta.id,
        capabilities: [...capabilities.map(({ plugin, name }) => ({ plugin, id: name })), ...directCapabilities(meta.id)],
        homeWidgets: homeWidget ? [{ plugin: homeWidget.definition.owner, id: homeWidget.definition.id }] : [],
      })),
      ui: ui.map(({ id, contributions }) => ({
        id,
        ...Object.fromEntries(uiFields.map((field) => [field, (contributions[field] ?? []).map(({ id, plugin }) => ({ id, plugin }))])),
      })),
    };
  } finally {
    await environment.close();
  }
}

export function checkPluginManifests({ manifests, packages, excluded, prefixes, engine, ui }, report = console.error) {
  let status = 0;
  const fail = (issue) => {
    status = 1;
    report(issue);
  };
  function compare(label, expected, actual) {
    if (!Array.isArray(actual)) return fail(`${label}: expected an array`);
    for (const [side, values] of [
      ["source", expected],
      ["declared", actual],
    ]) {
      const seen = new Set();
      for (const value of values) {
        if (seen.has(value)) fail(`${label}: duplicate ${side} ${value}`);
        seen.add(value);
      }
    }
    for (const value of expected) if (!actual.includes(value)) fail(`${label}: missing ${value}`);
    for (const value of actual) if (!expected.includes(value)) fail(`${label}: extra ${value}`);
  }
  const ids = Object.keys(builtinPluginMeta);
  const metadata = Object.values(builtinPluginMeta);
  compare("plugins", ids, Object.keys(manifests));
  compare(
    "engine registry",
    ids,
    engine.map(({ id }) => id),
  );
  compare(
    "UI registry",
    ids,
    ui.map(({ id }) => id),
  );
  compare(
    "externalizeDeps.exclude",
    metadata.map(({ packageName }) => packageName),
    excluded,
  );
  compare(
    "CSS prefixes",
    metadata.map(({ cssPrefix }) => cssPrefix),
    prefixes,
  );
  for (const meta of metadata) {
    const { id } = meta;
    const manifest = manifests[id];
    const backend = engine.find((entry) => entry.id === id);
    const frontend = ui.find((entry) => entry.id === id);
    if (!manifest) fail(`${id}: missing manifest`);
    if (!manifest || !backend || !frontend) continue;
    if (!frontend.modules.some((module) => module.id === id)) fail(`${id}.modules: missing builtin UI component ${id}`);
    if (packages[id] !== meta.packageName) fail(`${id}.packageName: expected ${meta.packageName}`);
    if (manifest.id !== id || manifest.origin !== "builtin") fail(`${id}: invalid builtin manifest identity`);
    if (meta.hasBackgroundGuards && meta.activation !== "vault-open") fail(`${id}.activation: background guards require vault-open`);
    for (const field of ["activation", "defaultEnabled"]) {
      if (manifest[field] !== meta[field]) fail(`${id}.${field}: expected ${meta[field]}, got ${manifest[field]}`);
    }
    compare(`${id}.optionalDeps`, meta.optionalDeps, manifest.optionalDeps === undefined ? [] : manifest.optionalDeps);
    const contributions = manifest.contributes ?? {};
    const names = (field, entries) =>
      entries.map((entry) => {
        if (entry.plugin !== id) fail(`${id}.${field}: ${entry.id} owned by ${entry.plugin}`);
        return entry.id;
      });
    compare(`${id}.capabilities`, names("capabilities", backend.capabilities), contributions.capabilities);
    compare(`${id}.engine.homeWidgets`, names("homeWidgets", backend.homeWidgets), contributions.homeWidgets === undefined ? [] : contributions.homeWidgets);
    for (const field of uiFields) compare(`${id}.${field}`, names(field, frontend[field]), contributions[field] === undefined ? [] : contributions[field]);
  }
  return status;
}

if (import.meta.main) {
  const declarations = await readDeclarations();
  process.exitCode = checkPluginManifests(declarations);
  if (!process.exitCode) console.log(`check-plugin-manifests: ${declarations.engine.length} builtins, ${declarations.engine.flatMap(({ capabilities }) => capabilities).length} capabilities, no drift`);
}
