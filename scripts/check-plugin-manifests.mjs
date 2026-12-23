#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { builtinDependencyOrder, builtinPluginMeta } from "../packages/contracts/src/builtin-plugin-meta.ts";
import { hasCssClassPrefix } from "./check-css-classes.mjs";

const root = resolve(import.meta.dirname, "..");
const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const uiFields = ["commands", "modules", "settingsPages", "homeWidgets"];

// Tasks receipts and the HomeCLI dispatch protocol are private handlers, with
// no public catalog descriptors. Read their actual api.defineCapability calls
// (including aliased helpers) without starting a plugin or copying their names.
function directCapabilities(id) {
  const dir = resolve(root, "plugins", id, "src/engine");
  const sources = new Map();
  for (const relative of readdirSync(dir, { recursive: true })) {
    if (!relative.endsWith(".ts")) continue;
    const source = readFileSync(resolve(dir, relative), "utf8");
    sources.set(`plugins/${id}/src/engine/${relative.replaceAll("\\", "/")}`, source);
  }
  return extractDirectCapabilities(id, sources);
}

// Only bind symbols inside the supplied plugin sources. This resolves local constants,
// import aliases and shadowed names without loading a tsconfig, libraries or dependencies.
export function extractDirectCapabilities(id, sources) {
  const options = { noLib: true, types: [], noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler };
  const host = ts.createCompilerHost(options);
  const files = new Map(Array.from(sources, ([name, text]) => [resolve(root, name), ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)]));
  host.getSourceFile = (name) => files.get(resolve(root, name));
  host.fileExists = (name) => files.has(resolve(root, name));
  host.readFile = (name) => host.getSourceFile(name)?.text;
  const program = ts.createProgram([...files.keys()], options, host);
  const checker = program.getTypeChecker();
  const result = [];
  // Descriptor-backed bindings are already counted by the registry. Undefined
  // means the registration is ambiguous and must fail the offline check.
  const bound = Symbol("catalog descriptor");
  function declaration(node) {
    const symbol = ts.isShorthandPropertyAssignment(node.parent) ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    if (!symbol) return;
    return (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol).valueDeclaration;
  }
  function kernelHelper(node) {
    const decl = checker.getSymbolAtLocation(node)?.declarations?.[0];
    if (decl && ts.isImportSpecifier(decl) && decl.parent.parent.parent.moduleSpecifier.text === "@huhu/kernel") return (decl.propertyName ?? decl.name).text;
  }
  function value(node, seen = new Set()) {
    if (!node || seen.has(node)) return;
    seen.add(node);
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return value(node.expression, seen);
    if (!ts.isIdentifier(node)) return node;
    const decl = declaration(node);
    if (decl && ts.isVariableDeclaration(decl) && decl.parent.flags & ts.NodeFlags.Const) return value(decl.initializer, seen);
    // SSH registers a pair returned by a factory. Follow the selected tuple
    // member back to its binding rather than ignoring identifier arguments.
    if (decl && ts.isBindingElement(decl) && ts.isArrayBindingPattern(decl.parent)) {
      const init = decl.parent.parent.initializer;
      const factory = init && ts.isCallExpression(init) && declaration(init.expression);
      if (factory && ts.isFunctionDeclaration(factory) && factory.body) {
        const returns = factory.body.statements.filter(ts.isReturnStatement);
        const tuple = returns.length === 1 && value(returns[0].expression, seen);
        if (tuple && ts.isArrayLiteralExpression(tuple)) return value(tuple.elements[decl.parent.elements.indexOf(decl)], seen);
      }
    }
    return node;
  }
  function literal(node) {
    const text = value(node);
    if (text && ts.isStringLiteralLike(text)) return text.text;
  }
  function objectName(object) {
    if (!object || !ts.isObjectLiteralExpression(object)) return;
    // Last assignment wins. An unknown computed key or spread after it can change the name.
    for (const prop of object.properties.toReversed()) {
      if (ts.isSpreadAssignment(prop)) {
        const source = value(prop.expression);
        if (source && ts.isIdentifier(source)) {
          const param = declaration(source);
          if (param && ts.isParameter(param) && param.type && ts.isTypeReferenceNode(param.type) && kernelHelper(param.type.typeName) === "CapabilityDescriptor") return bound;
        }
        return objectName(source);
      }
      const key = ts.isComputedPropertyName(prop.name) ? literal(prop.name.expression) : prop.name.text;
      if (key === undefined) return;
      if (key === "name") return literal(ts.isShorthandPropertyAssignment(prop) ? prop.name : prop.initializer);
    }
  }
  function registration(argument) {
    const definition = value(argument);
    if (!definition) return;
    if (ts.isConditionalExpression(definition)) {
      const left = registration(definition.whenTrue);
      if (left === registration(definition.whenFalse)) return left;
      return;
    }
    if (!ts.isCallExpression(definition)) return objectName(definition);
    const helper = definition.expression;
    const type = declaration(helper)?.type;
    const name = kernelHelper(helper) ?? (type && ts.isTypeQueryNode(type) && kernelHelper(type.exprName));
    if (name === "bindCapability") return bound;
    if (name === "defineCapability" || helper.text === "defineCapability") return objectName(value(definition.arguments[0]));
  }
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const method = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isElementAccessExpression(callee) ? literal(callee.argumentExpression) : undefined;
      if (method === "defineCapability") {
        const name = registration(node.arguments[0]);
        if (!name) {
          const file = node.getSourceFile();
          const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
          throw new Error(`${file.fileName}:${line + 1}: cannot statically resolve api.defineCapability name`);
        }
        if (name !== bound) result.push({ plugin: id, id: name });
      }
    }
    ts.forEachChild(node, visit);
  }
  for (const file of files.values()) visit(file);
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
  const dependencies = ids.map((id) => {
    const { dependsOn = [] } = manifests[id] ?? {};
    compare(`${id}.dependsOn`, builtinPluginMeta[id].dependsOn, dependsOn);
    return { id, dependsOn: Array.isArray(dependsOn) ? dependsOn : [] };
  });
  try {
    builtinDependencyOrder(dependencies);
  } catch (error) {
    fail(error.message);
  }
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
