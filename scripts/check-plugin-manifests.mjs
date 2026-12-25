#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { builtinDependencyOrder, builtinPluginMeta } from "../packages/contracts/src/builtin-plugin-meta.ts";
import { hasCssClassPrefix } from "./check-css-classes.mjs";

import { manifestNativeDictionary } from "./manifest-native-dictionary.mjs";

const root = resolve(import.meta.dirname, "..");
/** @param {string} file */
const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const uiFields = ["commands", "modules", "settingsPages", "homeWidgets"];

// Tasks receipts and the HomeCLI dispatch protocol are private handlers, with
// no public catalog descriptors. Read their actual api.defineCapability calls
// (including aliased helpers) without starting a plugin or copying their names.
/** @param {string} id */
function directCapabilities(id) {
  const dir = resolve(root, "plugins", id, "src/engine");
  /** @type {Map<string, string>} */
  const sources = new Map();
  for (const relative of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!relative.endsWith(".ts")) continue;
    const source = readFileSync(resolve(dir, relative), "utf8");
    sources.set(`plugins/${id}/src/engine/${relative.replaceAll("\\", "/")}`, source);
  }
  return extractDirectCapabilities(id, sources);
}

// Only bind symbols inside the supplied plugin sources. This resolves local constants,
// import aliases and shadowed names without loading a tsconfig, libraries or dependencies.
/**
 * @param {string} id
 * @param {ReadonlyMap<string, string>} sources
 */
export function extractDirectCapabilities(id, sources) {
  const options = {
    noLib: true,
    types: [],
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const host = ts.createCompilerHost(options);
  const files = new Map(
    Array.from(sources, ([name, text]) => [
      resolve(root, name),
      ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true),
    ]),
  );
  host.getSourceFile = (name) => files.get(resolve(root, name));
  host.fileExists = (name) => files.has(resolve(root, name));
  host.readFile = (name) => files.get(resolve(root, name))?.text;
  const program = ts.createProgram([...files.keys()], options, host);
  const checker = program.getTypeChecker();
  const result = [];
  // Descriptor-backed bindings are already counted by the registry. Undefined
  // means the registration is ambiguous and must fail the offline check.
  const bound = Symbol("catalog descriptor");
  /** @param {ts.Node} node */
  function declaration(node) {
    const symbol = ts.isShorthandPropertyAssignment(node.parent)
      ? checker.getShorthandAssignmentValueSymbol(node.parent)
      : ts.isExportSpecifier(node.parent)
        ? checker.getExportSpecifierLocalTargetSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
    if (!symbol) return;
    return (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol).valueDeclaration;
  }
  function kernelNamespace(node) {
    const source = ts.skipOuterExpressions(node);
    if (!ts.isIdentifier(source)) return false;
    const decl = checker.getSymbolAtLocation(source)?.declarations?.[0];
    return decl && ts.isNamespaceImport(decl) && decl.parent.parent.moduleSpecifier.text === "@huhu/kernel";
  }
  function kernelHelper(node) {
    if (ts.isPropertyAccessExpression(node) && kernelNamespace(node.expression)) return node.name.text;
    const decl = checker.getSymbolAtLocation(node)?.declarations?.[0];
    if (decl && ts.isImportSpecifier(decl) && decl.parent.parent.parent.moduleSpecifier.text === "@huhu/kernel")
      return (decl.propertyName ?? decl.name).text;
  }
  function identityCall(node) {
    return ts.isCallExpression(node) && kernelHelper(ts.skipOuterExpressions(node.expression)) === "defineCapability";
  }
  function value(node, kind = "definition", seen = new Set()) {
    if (!node || seen.has(node)) return;
    seen.add(node);
    node = ts.skipOuterExpressions(node);
    if (!ts.isIdentifier(node)) return node;
    const decl = declaration(node);
    // An array binding cannot prove which definition a factory actually returned.
    if (decl && ts.isBindingElement(decl) && ts.isArrayBindingPattern(decl.parent)) return;
    if (decl && ts.isVariableDeclaration(decl) && decl.parent.flags & ts.NodeFlags.Const) {
      const initial = value(decl.initializer, kind, seen);
      if (
        kind === "definition" &&
        initial &&
        (ts.isObjectLiteralExpression(initial) || ts.isConditionalExpression(initial) || identityCall(initial)) &&
        !stableDefinition(decl, initial)
      )
        return;
      return initial;
    }
    return node;
  }
  function literal(node) {
    // A computed key can reference the very object whose uses we are checking.
    const text = value(node, "literal");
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
          if (
            param &&
            ts.isParameter(param) &&
            param.type &&
            ts.isTypeReferenceNode(param.type) &&
            kernelHelper(param.type.typeName) === "CapabilityDescriptor"
          )
            return bound;
        }
        return objectName(source);
      }
      const key = propertyName(prop.name);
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
    const helper = ts.skipOuterExpressions(definition.expression);
    const type = declaration(helper)?.type;
    const name = kernelHelper(helper) ?? (type && ts.isTypeQueryNode(type) && kernelHelper(type.exprName));
    if (name === "bindCapability") return bound;
    if (identityCall(definition)) return objectName(value(definition.arguments[0]));
  }
  // Index value references before following aliases. A use in a nested function
  // may precede the binding in source order, and equal spellings can shadow it.
  const identifiers = new Map();
  const methods = [];
  const sourceCalls = [];
  const registrations = new Set();
  function collect(node) {
    if (
      (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) ||
      ts.isTypeOnlyImportOrExportDeclaration(node)
    )
      return;
    if (ts.isIdentifier(node)) {
      if (!identifiers.has(node.text)) identifiers.set(node.text, []);
      identifiers.get(node.text).push(node);
    } else if (ts.isCallExpression(node)) {
      sourceCalls.push(node);
    } else if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node) ||
      ts.isObjectBindingPattern(node) ||
      (ts.isObjectLiteralExpression(node) && ts.isAssignmentTarget(node))
    ) {
      methods.push(node);
    }
    ts.forEachChild(node, collect);
  }
  function references(binding) {
    return (identifiers.get(binding.name.text) ?? []).filter(
      (ref) => ref !== binding.name && declaration(ref) === binding,
    );
  }
  function localConst(decl) {
    return (
      ts.isVariableDeclaration(decl) &&
      !!(decl.parent.flags & ts.NodeFlags.Const) &&
      !(ts.getCombinedModifierFlags(decl) & ts.ModifierFlags.Export)
    );
  }
  function outer(node) {
    while (ts.isOuterExpression(node.parent) && node.parent.expression === node) node = node.parent;
    return node;
  }
  function fail(node, message = "cannot verify api.defineCapability reference") {
    const file = node.getSourceFile();
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
    throw new Error(`${file.fileName}:${line + 1}: ${message}`);
  }
  function localBinding(binding) {
    if (!ts.isIdentifier(binding.name)) return false;
    if (ts.isBindingElement(binding))
      return !binding.initializer && !binding.dotDotDotToken && localConst(binding.parent.parent);
    return localConst(binding);
  }
  function followBinding(binding) {
    if (!localBinding(binding)) fail(binding);
    const uses = references(binding);
    if (!uses.length) fail(binding);
    for (const ref of uses) followMethod(ref);
  }
  function followMethod(ref) {
    const expression = outer(ref);
    const parent = expression.parent;
    if (ts.isCallExpression(parent) && parent.expression === expression) registrations.add(parent);
    else if (localConst(parent) && parent.initializer === expression) followBinding(parent);
    else fail(ref);
  }
  function propertyName(name) {
    return ts.isComputedPropertyName(name) ? literal(name.expression) : name.text;
  }
  function apiReceiver(node, seen = new Set()) {
    if (!node || seen.has(node)) return false;
    seen.add(node);
    const receiver = ts.skipOuterExpressions(node);
    if (!ts.isIdentifier(receiver)) return false;
    if (receiver.text === "api") return true;
    const decl = declaration(receiver);
    if (!decl) return false;
    if (decl.type && ts.isTypeReferenceNode(decl.type) && kernelHelper(decl.type.typeName) === "HuhuApi") return true;
    return localConst(decl) && apiReceiver(decl.initializer, seen);
  }
  function inspectMethod(node) {
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const key = ts.isPropertyAccessExpression(node) ? node.name.text : literal(node.argumentExpression);
      if (key === undefined && apiReceiver(node.expression)) fail(node);
      if (key === "defineCapability" && !kernelNamespace(node.expression)) followMethod(node);
      return;
    }
    const binding = ts.isObjectBindingPattern(node);
    const source = binding ? node.parent.initializer : node.parent.right;
    if (source && kernelNamespace(source)) return;
    for (const element of binding ? node.elements : node.properties) {
      const key = element.propertyName ?? element.name;
      if (!key) continue;
      const name = propertyName(key);
      if (name === undefined && apiReceiver(source)) fail(element);
      if (name !== "defineCapability") continue;
      if (!binding) fail(element);
      followBinding(element);
    }
  }

  const isDataProperty = (prop) => ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop);
  function ownDataProperty(object, key) {
    if (!ts.isObjectLiteralExpression(object) || key === undefined || key === "__proto__") return false;
    // A later spread or computed accessor can override an earlier data property.
    for (const prop of object.properties.toReversed()) {
      if (ts.isSpreadAssignment(prop)) return false;
      const name = propertyName(prop.name);
      if (name === undefined) return false;
      if (name === key) return isDataProperty(prop);
    }
    return false;
  }

  // Even a read can rewrite the name through a getter. Follow the original
  // object through aliases and the kernel's identity helper.
  function stableDefinition(binding, initial, seen = new Set()) {
    if (!localBinding(binding) || seen.has(binding)) return false;
    seen.add(binding);
    function safeUse(ref) {
      const expression = outer(ref);
      const parent = expression.parent;
      if (ts.isVariableDeclaration(parent) && parent.initializer === expression)
        return stableDefinition(parent, initial, seen);
      if (ts.isCallExpression(parent) && parent.arguments[0] === expression)
        return registrations.has(parent) || (identityCall(parent) && safeUse(parent));
      if (ts.isSpreadAssignment(parent))
        return (
          !ts.isAssignmentTarget(expression) &&
          ts.isObjectLiteralExpression(initial) &&
          initial.properties.every(isDataProperty)
        );
      if (
        (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) &&
        parent.expression === expression
      ) {
        const key = ts.isPropertyAccessExpression(parent) ? parent.name.text : literal(parent.argumentExpression);
        if (!ownDataProperty(initial, key)) return false;
        const access = outer(parent);
        const use = access.parent;
        return (
          !ts.isAssignmentTarget(access) &&
          !ts.isDeleteExpression(use) &&
          !(ts.isCallExpression(use) && use.expression === access) &&
          !ts.isTaggedTemplateExpression(use)
        );
      }
      return false;
    }
    return references(binding).every(safeUse);
  }
  for (const file of files.values()) collect(file);
  for (const node of methods) inspectMethod(node);
  // Discovering all uses of an alias at its declaration must not reorder registrations.
  for (const call of sourceCalls) {
    if (!registrations.has(call)) continue;
    const name = registration(call.arguments[0]);
    if (!name) fail(call, "cannot statically resolve api.defineCapability name");
    if (name !== bound) result.push({ plugin: id, id: name });
  }
  return result;
}

// Use Vite's in-memory module runner to read the real TS/TSX exports. No server,
// optimizer, on-disk bundle, vault, plugin activation or renderer is needed.
/** @param {(stage: string) => void} [observeStage] */
export async function readDeclarations(observeStage = () => {}) {
  observeStage("vite-import");
  const { createRunnableDevEnvironment, resolveConfig } = await import("vite");
  observeStage("vite-config");
  const config = await resolveConfig(
    {
      root,
      configFile: false,
      envDir: false,
      logLevel: "error",
      // Styles are checked by check-css-classes. No CSS output is emitted here.
      plugins: [
        manifestNativeDictionary(root),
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
      environments: {
        ssr: {
          consumer: "server",
          resolve: { noExternal: [/^@(?:huhu|xterm)\//], mainFields: ["module", "main"] },
          optimizeDeps: { noDiscovery: true, include: [] },
        },
      },
    },
    "serve",
  );
  observeStage("environment-create");
  const environment = createRunnableDevEnvironment("ssr", config, { hot: false });
  let declarationsComplete = false;
  try {
    observeStage("environment-init");
    await environment.init();
    /** @param {string} file */
    const load = (file) => environment.runner.import(resolve(root, file));
    observeStage("engine-registry");
    const { builtinEnginePlugins } = await load("apps/engine/src/builtin-engine-registry.ts");
    observeStage("ui-registry");
    const { builtinUiModules, BuiltinUiRegistry } = await load("packages/workbench-app/src/builtin-ui-registry.ts");
    observeStage("workbench-store");
    const { createUiStore } = await load("packages/workbench/src/index.ts");
    observeStage("desktop-config");
    const { default: desktop } = await load("apps/desktop/electron.vite.config.ts");
    observeStage("ui-construct");
    const ui = builtinUiModules(new BuiltinUiRegistry(), createUiStore(), null, () => false);
    observeStage("manifest-inventory");
    const directories = readdirSync(resolve(root, "plugins"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name);
    const declarations = {
      manifests: Object.fromEntries(directories.map((id) => [id, readJson(`plugins/${id}/huhu-plugin.json`)])),
      packages: Object.fromEntries(directories.map((id) => [id, readJson(`plugins/${id}/package.json`).name])),
      excluded: desktop.main.build.externalizeDeps.exclude.filter((name) => name.startsWith("@huhu/plugin-")),
      prefixes: Object.values(builtinPluginMeta)
        .map(({ cssPrefix }) => cssPrefix)
        .filter((prefix) => hasCssClassPrefix(prefix + "probe")),
      engine: builtinEnginePlugins.map(({ meta, capabilities, homeWidget }) => ({
        id: meta.id,
        capabilities: [
          ...capabilities.map(({ plugin, name }) => ({ plugin, id: name })),
          ...directCapabilities(meta.id),
        ],
        homeWidgets: homeWidget ? [{ plugin: homeWidget.definition.owner, id: homeWidget.definition.id }] : [],
      })),
      ui: ui.map(({ id, contributions }) => ({
        id,
        ...Object.fromEntries(
          uiFields.map((field) => [field, (contributions[field] ?? []).map(({ id, plugin }) => ({ id, plugin }))]),
        ),
      })),
    };
    declarationsComplete = true;
    return declarations;
  } finally {
    // Preserve the last actual failed setup stage when the body did not complete.
    if (declarationsComplete) observeStage("environment-close");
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
    if (meta.hasBackgroundGuards && meta.activation !== "vault-open")
      fail(`${id}.activation: background guards require vault-open`);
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
    compare(
      `${id}.engine.homeWidgets`,
      names("homeWidgets", backend.homeWidgets),
      contributions.homeWidgets === undefined ? [] : contributions.homeWidgets,
    );
    for (const field of uiFields)
      compare(
        `${id}.${field}`,
        names(field, frontend[field]),
        contributions[field] === undefined ? [] : contributions[field],
      );
  }
  return status;
}

if (import.meta.main) {
  const declarations = await readDeclarations();
  process.exitCode = checkPluginManifests(declarations);
  if (!process.exitCode)
    console.log(
      `check-plugin-manifests: ${declarations.engine.length} builtins, ${declarations.engine.flatMap(({ capabilities }) => capabilities).length} capabilities, no drift`,
    );
}
