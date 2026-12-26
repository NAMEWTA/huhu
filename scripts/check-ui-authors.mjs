#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import ts from "typescript";
import { okAliases } from "../packages/editor/build/aliases.mjs";
import {
  alternatives,
  sharedControlNames,
  authoredControls,
  colorValue,
  generatedOkStyles,
  interactionProperty,
  interactionState,
  motionProperty,
  rowButtonLayouts,
  rowContentVariants,
  upstreamReplaySources,
  variableNames,
  visualProperty,
  visualRole,
} from "./ui-author-policy.mjs";

const scriptRoot = path.resolve(import.meta.dirname, "..");
const rendererEntries = ["apps/desktop/src/renderer/main.tsx", "apps/web/src/main.tsx"];
const sourceExtension = /\.(?:tsx?|[cm]?jsx?|css)$/i;
const isAuthor = (file) =>
  /^(?:plugins\/[^/]+\/src\/|packages\/(?:workbench|workbench-app)\/src\/|apps\/desktop\/src\/renderer\/|apps\/web\/src\/)/.test(
    file,
  ) ||
  (file.startsWith("packages/editor/src/") &&
    (!file.endsWith(".css") || file.startsWith("packages/editor/src/vendor/") || file === generatedOkStyles.file));
const isCoreCss = (file) => /^(?:packages\/ui\/src\/styles\/|packages\/workbench\/src\/shell\/)/.test(file);
const slotProperty =
  /^(?:align-self|justify-self|place-self|order|grid-(?:area|column|row)(?:-[\w-]+)?|flex(?:-(?:grow|shrink|basis))?)$/;
const themeAttribute = /^(?:data-(?:theme|mode|density|motion(?:-preference)?)|color-scheme)$/;
const moduleAttribute = /^data-(?:plugin(?:-id)?|module(?:-id)?|active-module|section-id)$/;

const posix = (file) => file.split(path.sep).join("/");
const relativeTo = (root, file) => posix(path.relative(root, file));
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function upstreamDigests(root) {
  const digests = new Map();
  for (const { directory, manifest } of upstreamReplaySources) {
    const file = path.join(root, manifest);
    if (!existsSync(file)) continue;
    const { upstreamCommit, files } = readJson(file);
    if (!/^[a-f0-9]{40}$/.test(upstreamCommit)) throw new Error(`UI08 缺少固定上游提交：${manifest}`);
    for (const { method, upstream, blob, target, sha256: digest } of files) {
      if (method !== "copy" && method !== "patch") continue;
      const name = `${directory}/${target}`;
      if (
        !upstream ||
        !/^[a-f0-9]{40}$/.test(blob) ||
        !/^[a-f0-9]{64}$/.test(digest) ||
        path.posix.normalize(name) !== name ||
        digests.has(name)
      ) {
        throw new Error(`UI08 无法确认重放记录：${manifest} ${target}`);
      }
      digests.set(name, digest);
    }
  }
  return digests;
}

function isGeneratedOkCss(root, bytes, sourceDigest) {
  const source = path.join(root, generatedOkStyles.source);
  if (!sourceDigest || !existsSync(source)) return false;
  const sourceBytes = readFileSync(source);
  if (sha256(sourceBytes) !== sourceDigest) return false;
  const temp = mkdtempSync(path.join(tmpdir(), "huhu-ui-author-ok-css-"));
  try {
    const input = path.join(temp, generatedOkStyles.source);
    const generator = path.join(temp, generatedOkStyles.generator);
    mkdirSync(path.dirname(input), { recursive: true });
    mkdirSync(path.dirname(generator));
    writeFileSync(input, sourceBytes);
    copyFileSync(path.join(scriptRoot, generatedOkStyles.generator), generator);
    const result = spawnSync(process.execPath, [generator], { encoding: "utf8" });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr || result.stdout);
    const generated = readFileSync(path.join(temp, generatedOkStyles.file));
    if (generated.equals(bytes)) return true;
    const formatter = path.join(scriptRoot, "node_modules/oxfmt/bin/oxfmt");
    const formatted = spawnSync(process.execPath, [formatter, "--stdin-filepath", generatedOkStyles.file], {
      cwd: scriptRoot,
      input: generated,
    });
    if (formatted.error) throw formatted.error;
    if (formatted.status !== 0) throw new Error(String(formatted.stderr || formatted.stdout));
    return formatted.stdout.equals(bytes);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function workspacePackages(root) {
  const packages = new Map();
  const plugins = [];
  for (const folder of ["apps", "packages", "plugins"]) {
    const base = path.join(root, folder);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const directory = path.join(base, entry.name);
      const file = path.join(directory, "package.json");
      if (existsSync(file)) {
        const manifest = readJson(file);
        packages.set(manifest.name, { directory, exports: manifest.exports });
      }
      const plugin = path.join(directory, "huhu-plugin.json");
      if (folder === "plugins" && existsSync(plugin)) plugins.push(readJson(plugin));
    }
  }
  return { packages, plugins };
}

function runtimeExport(exports, subpath) {
  const entry = typeof exports === "string" ? (subpath === "." ? exports : undefined) : exports?.[subpath];
  if (!entry || typeof entry === "string") return entry;
  return entry.browser ?? entry.import ?? entry.default;
}

function sourceFile(target) {
  const stem = target.replace(/\.[cm]?jsx?$/, "");
  return [
    target,
    stem + ".ts",
    stem + ".tsx",
    stem + ".js",
    stem + ".jsx",
    path.join(target, "index.ts"),
    path.join(target, "index.tsx"),
  ].find((file) => sourceExtension.test(file) && !file.endsWith(".d.ts") && existsSync(file));
}

function importsOf(source, file) {
  const imports = [];
  if (file.endsWith(".css")) {
    source.walkAtRules((rule) => {
      if (rule.name !== "import" && rule.name !== "reference") return;
      const reference = /^\s*(?:url\(\s*)?["']([^"']+)["']/.exec(rule.params)?.[1];
      if (reference) imports.push(reference);
    });
  } else {
    function visit(node) {
      if (
        (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) ||
        (ts.isExportDeclaration(node) && !node.isTypeOnly)
      ) {
        if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier))
          imports.push(node.moduleSpecifier.text);
      }
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      )
        imports.push(node.arguments[0].text);
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return imports;
}

export function readAuthorSources(root, entries = rendererEntries) {
  root = path.resolve(root);
  const { packages, plugins } = workspacePackages(root);
  const editorRoot = path.join(root, "packages/editor");
  const aliases = existsSync(path.join(editorRoot, "tsconfig.vendor.json")) ? okAliases(editorRoot) : [];
  const upstream = upstreamDigests(root);
  const professional = new Set();
  const sources = new Map();
  const pending = entries.map((entry) => path.resolve(root, entry));
  while (pending.length > 0) {
    const absolute = pending.pop();
    const file = relativeTo(root, absolute);
    if (!file || file.startsWith("../") || file.split("/").includes("node_modules") || sources.has(file)) continue;
    const bytes = readFileSync(absolute);
    const digest = upstream.get(file);
    if (
      (digest && sha256(bytes) === digest) ||
      (file === generatedOkStyles.file && isGeneratedOkCss(root, bytes, upstream.get(generatedOkStyles.source)))
    )
      professional.add(file);
    const text = bytes.toString("utf8");
    const source = file.endsWith(".css")
      ? postcss.parse(text, { from: file })
      : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    sources.set(file, source);
    for (const reference of importsOf(source, file)) {
      let target;
      if (reference.startsWith(".")) target = path.resolve(path.dirname(absolute), reference.split("?")[0]);
      else {
        const alias = aliases.find(({ find }) => find.test(reference));
        if (alias) target = reference.replace(alias.find, alias.replacement).split("?")[0];
        else {
          const match = /^(@[^/]+\/[^/]+|[^/]+)(.*)$/.exec(reference.replace(/(\.css)\?url$/, "$1"));
          const pkg = match && packages.get(match[1]);
          const entry = pkg && runtimeExport(pkg.exports, match[2] ? "." + match[2] : ".");
          if (typeof entry === "string") target = path.resolve(pkg.directory, entry);
        }
      }
      const dependency = target && sourceFile(target);
      if (dependency) pending.push(dependency);
    }
  }
  return { sources, plugins, professional };
}

const nativeFormTags = new Set(["button", "input", "select", "textarea"]);

function collectRenderedClasses(source, classes, controls) {
  const localNames = new Map();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !/^@huhu\/ui(?:\/controls)?$/.test(statement.moduleSpecifier.text))
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || statement.importClause.isTypeOnly) continue;
    if (ts.isNamespaceImport(bindings)) {
      for (const name of sharedControlNames) localNames.set(`${bindings.name.text}.${name}`, name);
    } else {
      for (const binding of bindings.elements) {
        const name = (binding.propertyName ?? binding.name).text;
        if (!binding.isTypeOnly && sharedControlNames.has(name)) localNames.set(binding.name.text, name);
      }
    }
  }
  function collect(node, target) {
    if (ts.isConditionalExpression(node)) {
      collect(node.whenTrue, target);
      collect(node.whenFalse, target);
      return;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      collect(node.right, target);
      return;
    }
    if (
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      for (const token of node.text.split(/\s+/)) {
        if (/^[A-Za-z_][\w-]*$/.test(token) && !token.endsWith("-")) {
          classes.add(token);
          target?.add(token);
        }
      }
    } else ts.forEachChild(node, (child) => collect(child, target));
  }
  const attribute = (tag, name) =>
    tag.attributes.properties.find((item) => ts.isJsxAttribute(item) && item.name.getText() === name)?.initializer;
  function attributeText(tag, name) {
    const value = attribute(tag, name);
    return value && ts.isJsxExpression(value) ? value.expression?.text : value?.text;
  }
  function collectClass(tag, target) {
    const value = attribute(tag, "className") ?? attribute(tag, "class");
    if (value) collect(value, target);
  }
  function isRowSibling(node) {
    if (ts.isJsxExpression(node) || ts.isJsxText(node)) return true;
    const tag = ts.isJsxElement(node) ? node.openingElement : node;
    if (!ts.isJsxOpeningElement(tag) && !ts.isJsxSelfClosingElement(tag)) return false;
    const name = tag.tagName.getText();
    if (name === "div" && ts.isJsxElement(node)) return node.children.every(isRowSibling);
    return localNames.has(name) || ["span", "small", "strong", "time"].includes(name);
  }
  function collectWrappers(node, fullRow) {
    // Follow a single action through grouping markup, not through arbitrary page sections.
    // A row may also have adjacent badges or a separate action (e.g. a context menu).
    for (let child = node; child.parent; child = child.parent) {
      const parent = child.parent;
      if (
        ts.isJsxExpression(parent) ||
        ts.isParenthesizedExpression(parent) ||
        ts.isConditionalExpression(parent) ||
        ts.isBinaryExpression(parent) ||
        ts.isJsxFragment(parent)
      )
        continue;
      if (!ts.isJsxElement(parent) || !/^[a-z]/.test(parent.openingElement.tagName.getText())) break;
      const siblings = parent.children.filter(
        (other) => other !== child && !(ts.isJsxText(other) && !other.text.trim()),
      );
      if (siblings.length && (!fullRow || !siblings.every(isRowSibling))) break;
      collectClass(parent.openingElement, controls.wrappers);
      if (siblings.length) break;
    }
  }
  function visit(node, inside = false) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = ts.isJsxElement(node) ? node.openingElement : node;
      const name = tag.tagName.getText();
      const shared = localNames.get(name);
      const summary = name === "summary";
      const direct = shared || nativeFormTags.has(name);
      collectClass(
        tag,
        summary ? controls?.summaries : direct ? controls?.direct : inside ? controls?.contents : undefined,
      );
      if (controls && summary) {
        const parent = node.parent;
        if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText() === "details")
          collectClass(parent.openingElement, controls.wrappers);
        inside = true;
      } else if (controls && shared?.endsWith("Button")) {
        const variant = attributeText(tag, "variant");
        const row = shared === "ContentButton" && rowContentVariants.has(variant);
        if (row || shared !== "ContentButton" || !variant || variant === "text")
          collectWrappers(node, row || rowButtonLayouts.has(attributeText(tag, "layout")));
        inside = true;
      } else if (shared === "ActionListItem") {
        inside = true;
      }
    }
    ts.forEachChild(node, (child) => visit(child, inside));
  }
  visit(source);
}

// Only the last compound receives the declaration. A control can also own its
// descendants (e.g. a disclosure marker), never siblings or :has()/:not() arguments.
function isSubject(node, includeDescendants = false) {
  for (let current = node; current.parent; current = current.parent) {
    if (current !== node && current.type === "pseudo" && [":not", ":has"].includes(current.value)) return false;
    const after = current.parent.nodes.slice(current.parent.index(current) + 1);
    if (
      after.some(
        (next) => next.type === "combinator" && (!includeDescendants || (next.value !== ">" && next.value !== " ")),
      )
    )
      return false;
  }
  return true;
}

function matchesClass(node, names) {
  if (node.type !== "class" && !(node.type === "attribute" && node.attribute === "class")) return false;
  return node.value?.split(/\s+/).some((name) => names?.has(name));
}

function isSummary(node) {
  return node.type === "tag" && node.value === "summary";
}

function paintsActionState({ nodes, targets }, controls) {
  // Static selectors also target classless native disclosure controls.
  if (nodes.some((node) => isSummary(node) && isSubject(node))) return true;
  if (targets.some((node) => matchesClass(node, controls?.summaries))) return true;
  if (!nodes.some(interactionState)) return false;
  // Native disclosure state is on details, while the trigger and its marker
  // are descendants. Adjacent actions and controls inside :has() are independent.
  for (const node of nodes) {
    if (interactionState(node)) continue;
    if (isSummary(node) || matchesClass(node, controls?.summaries) || matchesClass(node, controls?.contents)) {
      if (isSubject(node, true)) return true;
    }
    if (node.type !== "tag" || node.value !== "button" || node.parent.parent.type !== "root") continue;
    const after = node.parent.nodes.slice(node.parent.index(node) + 1);
    const links = after.filter((part) => part.type === "combinator");
    if (links.length && links.every((link) => link.value === ">" || link.value === " ") && after.some(interactionState))
      return true;
  }
  const ownState = targets.some(interactionState);
  if (!ownState) return false;
  return targets.some((node) => {
    if (interactionState(node)) return false;
    if (node.type === "tag") return node.value === "details";
    if (node.type === "attribute" && node.attribute === "data-row-actions") return true;
    return matchesClass(node, controls?.wrappers);
  });
}

function cssDiagnostics(sources, plugins) {
  const coreTokens = new Set();
  const controlClasses = new Map();
  const domain = (file) => file.split("/").slice(0, 2).join("/");
  const pluginClasses = new Set();
  const sharedClasses = new Set();
  const identities = new Set(plugins.flatMap((plugin) => [plugin.id, ...(plugin.contributes?.modules ?? [])]));
  const titles = new Set(plugins.map((plugin) => plugin.title));
  const rules = [];
  for (const [file, sheet] of sources) {
    if (!file.endsWith(".css")) {
      const key = domain(file);
      if (!controlClasses.has(key))
        controlClasses.set(key, { direct: new Set(), contents: new Set(), wrappers: new Set(), summaries: new Set() });
      collectRenderedClasses(
        sheet,
        file.startsWith("plugins/") ? pluginClasses : sharedClasses,
        isAuthor(file) ? controlClasses.get(key) : undefined,
      );
      continue;
    }
    if (isCoreCss(file))
      sheet.walkDecls(/^--/, ({ prop }) => {
        coreTokens.add(prop);
      });
    sheet.walkRules((rule) => {
      if (rule.parent?.type === "atrule" && /keyframes$/i.test(rule.parent.name)) return;
      let groups = [{ nodes: [], targets: [], inherits: true }];
      for (let ancestor = rule; ancestor; ancestor = ancestor.parent) {
        if (ancestor.type !== "rule") continue;
        const selectors = selectorParser()
          .astSync(ancestor.selector)
          .nodes.map((selector) => {
            const nodes = [];
            selector.walk((node) => {
              if (!["class", "attribute", "tag", "pseudo", "nesting"].includes(node.type)) return;
              nodes.push(node);
              if (
                ancestor === rule &&
                node.type === "class" &&
                file.startsWith("plugins/") &&
                !node.value.startsWith("hu-")
              )
                pluginClasses.add(node.value);
            });
            const targets = nodes.filter((node) => isSubject(node));
            return { nodes, targets, inherits: targets.some((node) => node.type === "nesting") };
          });
        // Keep selector-list arms independent. A nested &:hover targets the parent,
        // whereas a nested descendant has its own subject.
        groups = groups.flatMap((child) =>
          selectors.map((parent) => ({
            nodes: parent.nodes.concat(child.nodes),
            targets: child.inherits ? parent.targets.concat(child.targets) : child.targets,
            inherits: child.inherits && parent.inherits,
          })),
        );
      }
      rules.push({ file, rule, groups });
    });
  }
  const output = [];
  const report = (file, node, boundary) => {
    output.push({
      file,
      line: node.source.start.line,
      column: node.source.start.column,
      boundary,
      alternative: alternatives[boundary],
    });
  };
  const moduleIds = [...identities];
  const isPluginClass = (value) => {
    if (
      moduleIds.some((id) =>
        [id, "hu-" + id, "hu-module-" + id].some((prefix) => value === prefix || value.startsWith(prefix + "-")),
      )
    )
      return true;
    return pluginClasses.has(value) && !sharedClasses.has(value) && !authoredControls.test(value);
  };
  function paintsControl(node, file) {
    const matches =
      node.type === "tag"
        ? nativeFormTags.has(node.value)
        : node.type === "class" &&
          (controlClasses.get(domain(file))?.direct.has(node.value) || node.value.startsWith("hu-swipe-row-delete"));
    return matches && isSubject(node);
  }
  const isControl = (node) => {
    if (!authoredControls.test(node.type === "class" ? node.value : node.attribute)) return false;
    // Neither an excluded badge nor a button inside :has() receives this declaration.
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (parent.type === "pseudo" && [":not", ":has"].includes(parent.value)) return false;
    }
    return true;
  };
  for (const { file, rule, groups } of rules) {
    if (isCoreCss(file)) {
      if (!(rule.nodes ?? []).some((node) => node.type === "decl" && !slotProperty.test(node.prop))) continue;
      const nodes = groups.flatMap(({ nodes }) =>
        nodes.some((node) => isControl(node) || (isSummary(node) && isSubject(node, true))) ? nodes : [],
      );
      const pluginId = nodes.some(
        (node) =>
          node.type === "attribute" &&
          moduleAttribute.test(node.attribute) &&
          (identities.has(node.value) || node.value === undefined),
      );
      const pluginClass = nodes.some(
        (node) =>
          (node.type === "class" || (node.type === "attribute" && node.attribute === "class")) &&
          node.value?.split(/\s+/).some(isPluginClass),
      );
      const pageTitle = nodes.some(
        (node) =>
          node.type === "attribute" &&
          ["aria-label", "title", "data-page-title"].includes(node.attribute) &&
          titles.has(node.value),
      );
      if (pluginId || pluginClass || pageTitle)
        report(
          file,
          rule,
          pluginId ? "plugin-id-in-core" : pluginClass ? "plugin-class-in-core" : "page-title-in-core",
        );
      continue;
    }
    if (!isAuthor(file)) continue;
    const nodes = groups.flatMap((group) => group.nodes);
    if (nodes.some((node) => node.type === "attribute" && themeAttribute.test(node.attribute))) {
      report(file, rule, "theme-branch");
      continue;
    }
    const control = nodes.some(isControl);
    const styledControl = nodes.some((node) => paintsControl(node, file));
    const controls = controlClasses.get(domain(file));
    const actionState = groups.some((group) => paintsActionState(group, controls));
    const focusSelector = /:focus(?:-visible|-within)?\b/.test(rule.selector);
    rule.each((declaration) => {
      if (declaration.type !== "decl") return;
      const { value } = declaration;
      const prop = declaration.prop.startsWith("--") ? declaration.prop : declaration.prop.toLowerCase();
      if (prop.startsWith("--") && coreTokens.has(prop)) report(file, declaration, "token-redefinition");
      else if (
        (focusSelector && /^outline(?:-width)?$/.test(prop) && /\b[\d.]+(?:px|rem|em)\b/.test(value)) ||
        (control && !slotProperty.test(prop)) ||
        (styledControl && visualProperty.test(prop)) ||
        (actionState && (visualProperty.test(prop) || interactionProperty.test(prop)))
      )
        report(file, declaration, "shared-control-override");
      else if (
        motionProperty.test(prop) ||
        (prop.startsWith("--") &&
          variableNames(value).some((name) => name.startsWith("motion-") || name.startsWith("ease-")))
      )
        report(file, declaration, "private-motion");
      else if (colorValue.test(value) && (visualProperty.test(prop) || prop.startsWith("--")))
        report(file, declaration, "literal-color");
      else if (prop.startsWith("--") && variableNames(value).some((name) => visualRole.test(name)))
        report(file, declaration, "private-visual-alias");
    });
  }
  for (const [file, sheet] of sources) {
    if (file.endsWith(".css") && isAuthor(file) && !isCoreCss(file))
      sheet.walkAtRules(/^(?:-webkit-)?keyframes$/, (node) => report(file, node, "private-motion"));
  }
  return output;
}

// Leave space for the executable, config and quoting within the Windows UTF-16 command limit.
function* lintBatches(files) {
  let batch = [];
  let length = 0;
  for (const file of files) {
    const cost = file.length + 3;
    if (batch.length && length + cost > 24000) {
      yield batch;
      batch = [];
      length = 0;
    }
    batch.push(file);
    length += cost;
  }
  if (batch.length) yield batch;
}

function javascriptDiagnostics(root, files) {
  if (files.length === 0) return [];
  const temp = mkdtempSync(path.join(tmpdir(), "huhu-ui-author-config-"));
  try {
    const config = path.join(temp, "oxlint.json");
    writeFileSync(
      config,
      JSON.stringify({
        jsPlugins: ["lint-shared-layout.mjs", "lint-ui-authors.mjs"].map((file) =>
          path.join(scriptRoot, "scripts", file),
        ),
        categories: { correctness: "off" },
        rules: { "huhu-shared-layout/use-shared-layout": "error", "huhu-ui-authors/author-boundaries": "error" },
      }),
    );
    const oxlint = path.join(scriptRoot, "node_modules/oxlint/bin/oxlint");
    const diagnostics = [];
    for (const batch of lintBatches(files)) {
      const result = spawnSync(process.execPath, [oxlint, "-c", config, "--format", "json", ...batch], {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      if (![0, 1].includes(result.status) || !result.stdout.trim()) throw new Error(result.stderr || result.stdout);
      const lint = JSON.parse(result.stdout);
      if (lint.number_of_files !== batch.length)
        throw new Error(`UI08 只扫描了 ${lint.number_of_files}/${batch.length} 个生产界面脚本`);
      diagnostics.push(...lint.diagnostics);
    }
    return diagnostics.map(({ code, filename, labels, message }) => {
      const boundary =
        /^\[([\w-]+)\]/.exec(message)?.[1] ??
        (code === "huhu-shared-layout(use-shared-layout)"
          ? message.includes("hu-card")
            ? "card-layout"
            : "page-layout"
          : undefined);
      if (!boundary || !labels[0]?.span) throw new Error(`无法定位 UI08 诊断 ${filename} ${code} ${message}`);
      const { line, column } = labels[0].span;
      return {
        file: relativeTo(root, path.resolve(root, filename)),
        line,
        column,
        boundary,
        alternative: alternatives[boundary],
      };
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function checkUiAuthors(root, entries) {
  const { sources, plugins, professional } = readAuthorSources(root, entries);
  const authoredSources = new Map([...sources].filter(([file]) => !professional.has(file)));
  const files = [...authoredSources.keys()].filter((file) => !file.endsWith(".css") && isAuthor(file));
  return [...javascriptDiagnostics(root, files), ...cssDiagnostics(authoredSources, plugins)].sort(
    (a, b) =>
      a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column || a.boundary.localeCompare(b.boundary),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const diagnostics = checkUiAuthors(process.cwd());
  for (const { file, line, column, boundary, alternative } of diagnostics)
    console.error(`${file}:${line}:${column} [${boundary}] 请使用 ${alternative}。`);
  process.exitCode = diagnostics.length ? 1 : 0;
}
