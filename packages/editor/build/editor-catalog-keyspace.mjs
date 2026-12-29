import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const normalize = (id) => id.replaceAll("\\", "/");
const field = "huhuEditorCatalogKeyspace";
const keysExport = "__huhuEditorCatalogKeys";

// These controls choose descriptors from local msg tables. CodeBlockView and
// RawMdxFallbackFrame import theirs from code-block-languages and severity.
// Review both ends on source changes. No generated IDs or chunk names are pinned.
const descriptorTables = [
  "components/NewItemDialog.tsx",
  "components/PropertyWidgets.tsx",
  "editor/bubble-menu/BlockTypeSelector.tsx",
  "editor/bubble-menu/ImageAlignButtons.tsx",
  "editor/bubble-menu/InlineFormatButtons.tsx",
  "editor/extensions/CodeBlockView.tsx",
  "editor/extensions/RawMdxFallbackFrame.tsx",
  "editor/extensions/code-block-languages.ts",
  "editor/registry/block-labels.ts",
  "editor/slash-command/SlashCommandMenu.tsx",
  "editor/slash-command/component-items.tsx",
  "editor/slash-command/embed-starter-items.tsx",
  "editor/table-controls/TableCellHandles.tsx",
  "editor/utils/severity.ts",
];
// Non-macro owners activate, preload, subscribe or supply the provider. An
// added consumer of the dictionary (including enumeration) needs a new review.
const localeOwners = [
  "packages/editor/src/host/explorer.tsx",
  "packages/editor/src/host/hosted-editor-locale.ts",
  "packages/editor/src/host/locale-catalog-loaders.ts",
  "packages/editor/src/host/use-editor-language.ts",
  "plugins/notes/src/ui/useKnowledgeLocale.ts",
];

function sourceDigest(files, source) {
  const texts = files.map((file) => [file, source(file)?.replaceAll("\r\n", "\n")]);
  return createHash("sha256").update(JSON.stringify(texts)).digest("hex");
}

function descriptorId(node) {
  if (node?.type !== "ObjectExpression" || !node.leadingComments?.some((c) => c.value.trim() === "* i18n")) return;
  if (node.properties.some((p) => p.type !== "ObjectProperty" || p.computed)) return;
  const ids = node.properties.filter((p) => (p.key.name ?? p.key.value) === "id");
  if (ids.length === 1 && ids[0].value.type === "StringLiteral") return ids[0].value.value;
}

// Run after the official macro, before JSX lowering. Verify bindings as well as
// collecting marked descriptors: t(input), an escaped translator or a computed
// ID must not silently disappear from the set of static messages.
function closedBindings(program, reviewed) {
  program.scope.crawl();
  function validReference(ref, name) {
    const parent = ref.parentPath;
    if (name === "Trans") {
      const last = parent.node.attributes?.at(-1);
      return parent.isJSXOpeningElement() && last?.type === "JSXSpreadAttribute" && !!descriptorId(last.argument);
    }
    if (name === "i18n") {
      if (parent.isJSXExpressionContainer() && parent.parentPath.node.name?.name === "i18n") {
        const tag = parent.parentPath.parentPath.node.name;
        if (tag?.type !== "JSXIdentifier") return false;
        const spec = ref.scope.getBinding(tag.name)?.path;
        return (
          spec?.isImportSpecifier() &&
          spec.node.imported.name === "I18nProvider" &&
          spec.parentPath.node.source?.value === "@lingui/react"
        );
      }
      if (!parent.isMemberExpression() || parent.node.computed) return false;
      if (parent.node.property.name === "locale") return true;
      return parent.node.property.name === "_" && validReference(parent, "_");
    }
    // React compares dependency identities. This does not call the translator
    // or expose it to application code. An arbitrary array or lookalike hook can.
    if (name === "_" && parent.isArrayExpression()) {
      const effect = parent.parentPath;
      if (
        !effect.isCallExpression() ||
        effect.node.arguments[1] !== parent.node ||
        !effect.get("callee").isIdentifier()
      )
        return false;
      const binding = effect.scope.getBinding(effect.node.callee.name)?.path;
      return (
        binding?.isImportSpecifier() &&
        binding.node.imported.name === "useEffect" &&
        binding.parentPath.node.source?.value === "react"
      );
    }
    if (!parent.isCallExpression() || parent.node.callee !== ref.node) return false;
    if (name === "_") {
      const [arg] = parent.node.arguments;
      return !!descriptorId(arg) || (reviewed && arg && arg.type !== "ObjectExpression");
    }
    const pattern = parent.parentPath;
    if (name !== "useLingui" || !pattern.isVariableDeclarator() || pattern.node.id.type !== "ObjectPattern")
      return false;
    return pattern.node.id.properties.every((p) => {
      if (p.computed || p.type !== "ObjectProperty" || p.value.type !== "Identifier") return false;
      const binding = pattern.scope.getBinding(p.value.name);
      return ["_", "i18n"].includes(p.key.name) && binding?.referencePaths.every((r) => validReference(r, p.key.name));
    });
  }
  for (const statement of program.node.body) {
    const source = statement.source?.value;
    if (source?.includes("hosted-editor-locale")) return false;
    if (!source?.startsWith("@lingui/") && source !== "#huhu-editor-locale") continue;
    if (statement.type !== "ImportDeclaration") return false;
    if (statement.importKind === "type") continue;
    for (const spec of statement.specifiers) {
      if (spec.importKind === "type") continue;
      const name = spec.imported?.name;
      if (name === "I18nProvider" || (source === "#huhu-editor-locale" && name === "getRequestedLocale")) continue;
      const binding = program.scope.getBinding(spec.local.name);
      if (!binding?.referencePaths.every((ref) => validReference(ref, name))) return false;
    }
  }
  return true;
}

function workbenchUsage(editorRoot) {
  const app = normalize(resolve(editorRoot, "src/vendor/open-knowledge/app/src")) + "/";
  const workspace = normalize(resolve(editorRoot, "../..")) + "/";
  const files = new Set();
  const tables = new Map();
  const ids = new Set();
  let collecting = false;
  let uncertain = false;
  return {
    // Only the workbench registers this Babel visitor. Independent hosts and
    // probes which expose the complete dictionary never supply a usage graph.
    collector: {
      name: "huhu-compiled-editor-messages",
      visitor: {
        ObjectExpression({ node }) {
          if (!collecting || !node.leadingComments?.some((c) => c.value.trim() === "* i18n")) return;
          const id = descriptorId(node);
          if (!id) uncertain = true;
          else ids.add(id);
        },
        Program: {
          exit(program, state) {
            if (!collecting || !state.file.code.includes("@lingui/")) return;
            const file = normalize(state.filename);
            const relative = file.startsWith(app) ? file.slice(app.length) : "";
            const reviewed = descriptorTables.includes(relative);
            if (reviewed) tables.set(relative, state.file.code);
            if (!closedBindings(program, reviewed)) uncertain = true;
            files.add(file);
          },
        },
      },
    },
    reset() {
      collecting = true;
      files.clear();
      tables.clear();
      ids.clear();
      uncertain = false;
    },
    selected(context, catalogs) {
      collecting = false;
      if (uncertain || !ids.size) return;
      if (
        tables.size &&
        sourceDigest(descriptorTables, (name) => tables.get(name)) !==
          "12c47a302ba6632e364b3ffecb6883523bca7f6b9e30766d28d2594b1273d8cd"
      )
        return;
      const runtime = /\/node_modules\/@lingui\/(core|react)\//;
      const owners = new Set(localeOwners.map((name) => workspace + name));
      const provider = normalize(resolve(editorRoot, "src/rich/OkRoot.tsx"));
      const loader = normalize(resolve(editorRoot, "src/host/locale-catalog-loaders.ts"));
      const host = normalize(resolve(editorRoot, "src/host/hosted-editor-locale.ts"));
      for (const id of context.getModuleIds()) {
        const file = normalize(id);
        if (!runtime.test(file) && !catalogs.has(file) && file !== host && file !== loader) continue;
        const info = context.getModuleInfo(id);
        if (!info || info.isEntry) return;
        if (!catalogs.has(file) && info.dynamicImporters.length) return;
        for (const parent of [...info.importers, ...info.dynamicImporters].map(normalize)) {
          if (catalogs.has(file) && parent !== loader) return;
          if (owners.has(parent)) continue;
          // A relative import of the singleton bypasses the macro's inspected bindings.
          if (file === host && parent !== provider) return;
          if (file === loader || (!files.has(parent) && !runtime.test(parent))) return;
        }
      }
      try {
        if (
          sourceDigest(localeOwners, (file) => readFileSync(workspace + file, "utf8")) !==
          "8bdce6a67f7cc2d0fa84c2dd006b47337f18a84e7e6908ede4fbc5e4c73c5e90"
        )
          return;
      } catch {
        return;
      }
      return ids;
    },
  };
}

/** Only recognize the official compiler's single data export; never run catalog code in the build process. */
function catalog(parse, code) {
  const body = parse(code).body;
  const statement = body.length === 1 && body[0];
  const declaration = statement?.type === "ExportNamedDeclaration" && statement.declaration;
  if (
    declaration?.type !== "VariableDeclaration" ||
    declaration.kind !== "const" ||
    declaration.declarations.length !== 1
  )
    return null;
  const { id, init } = declaration.declarations[0];
  if (
    id?.type !== "Identifier" ||
    id.name !== "messages" ||
    init?.type !== "CallExpression" ||
    init.optional ||
    init.arguments.length !== 1 ||
    init.callee?.type !== "MemberExpression" ||
    init.callee.computed ||
    init.callee.optional ||
    init.callee.object?.type !== "Identifier" ||
    init.callee.object.name !== "JSON" ||
    init.callee.property?.type !== "Identifier" ||
    init.callee.property.name !== "parse" ||
    init.arguments[0]?.type !== "Literal" ||
    typeof init.arguments[0].value !== "string"
  )
    return null;
  try {
    const text = init.arguments[0].value;
    const dictionary = JSON.parse(text);
    // Only reserialize canonical data. A numeric edge such as -0 must never change through stringify.
    if (JSON.stringify(dictionary) !== text) return null;
    return dictionary && typeof dictionary === "object" && !Array.isArray(dictionary) ? dictionary : null;
  } catch {
    return null;
  }
}

// Keep ICU arrays, plurals, placeholders and untranslated values exactly as compiled.
// Object.fromEntries also defines own data properties for IDs such as "__proto__".
function messagesFromKeys(dictionary) {
  const values = JSON.stringify(JSON.stringify(Object.values(dictionary)));
  return `const values=JSON.parse(${values});export const messages=Object.fromEntries(keys.map((id,i)=>[id,values[i]]));`;
}

function literalText(node) {
  if (node?.type === "Literal") return node.value;
  if (node?.type === "TemplateLiteral" && !node.expressions.length) return node.quasis[0].value.cooked;
}

// renderChunk runs after discovery of all lazy imports, before asset hashes.
// Only touch the two exact data literals produced by our own transform.
function pruneCatalog(parse, code, full, ids) {
  const keys = Object.keys(full);
  const kept = keys.filter((key) => ids.has(key));
  if (!kept.length || kept.length === keys.length) return;
  const declarations = parse(code).body.flatMap((s) => (s.type === "VariableDeclaration" ? s.declarations : []));
  const [split, json] = declarations.map((d) => d.init);
  const keyText = split?.callee?.object;
  const valueText = json?.arguments?.[0];
  if (
    split?.callee?.property?.name !== "split" ||
    literalText(split.arguments[0]) !== " " ||
    literalText(keyText) !== keys.join(" ") ||
    json?.callee?.object?.name !== "JSON" ||
    json.callee.property?.name !== "parse" ||
    literalText(valueText) !== JSON.stringify(Object.values(full))
  )
    return;
  return {
    code:
      code.slice(0, keyText.start) +
      JSON.stringify(kept.join(" ")) +
      code.slice(keyText.end, valueText.start) +
      JSON.stringify(JSON.stringify(kept.map((id) => full[id]))) +
      code.slice(valueText.end),
    map: null,
  };
}

/**
 * Canonical unqualified catalogs serve standalone callers with synchronous English fallback.
 * Workbench-only selected-language entries use Lingui's official ?lingui form instead; no English values are needed there.
 * Share only the compiler-proven equal key order. Dictionaries, translations and activation remain independent.
 */
export function editorCatalogKeyspace(editorRoot) {
  const localeRoot = resolve(editorRoot, "src/vendor/open-knowledge/app/src/locales");
  const en = normalize(resolve(localeRoot, "en/messages.po"));
  const zh = normalize(resolve(localeRoot, "zh-Hans/messages.po"));
  const hostedZh = zh + "?lingui";
  const usage = workbenchUsage(editorRoot);
  const compiled = new Map();
  let selected;
  return {
    name: "huhu-editor-catalog-keyspace",
    apply: "build",
    enforce: "post",
    api: { collect: usage.collector },
    buildStart() {
      usage.reset();
      compiled.clear();
      selected = undefined;
    },
    renderStart() {
      const english = compiled.get(en);
      const chinese = compiled.get(hostedZh);
      if (!english || !chinese || compiled.has(zh)) return;
      if (JSON.stringify(Object.keys(english)) !== JSON.stringify(Object.keys(chinese))) return;
      selected = usage.selected(this, compiled);
    },
    renderChunk(code, chunk) {
      if (!selected || chunk.moduleIds.length !== 1) return;
      const full = compiled.get(normalize(chunk.moduleIds[0]));
      if (full) return pruneCatalog((source) => this.parse(source), code, full, selected);
    },
    transform: {
      filter: { id: /[/\\](?:en|zh-Hans)[/\\]messages\.po(?:\?lingui)?$/ },
      async handler(source, id) {
        const file = normalize(id);
        if (file !== en && file !== zh && file !== hostedZh) return;
        const dictionary = catalog((code) => this.parse(code), source);
        if (!dictionary) return;
        const keys = Object.keys(dictionary);
        if (file === zh) compiled.set(zh, dictionary);
        if (file === en || file === hostedZh) {
          // Separate IDs from repeated text. Leave unsupported IDs to Lingui.
          if (!keys.length || keys.some((key) => key.includes(" "))) return;
          compiled.set(file, dictionary);
          const ids = JSON.stringify(keys.join(" "));
          const code = `const keys=${ids}.split(" ");${messagesFromKeys(dictionary)}`;
          if (file === hostedZh) return { code, map: null };
          return {
            // Lingui can merge run-time messages into English. The original key list stays immutable.
            code: `${code}\nexport const ${keysExport}=/*#__PURE__*/Object.freeze(keys);`,
            map: null,
            meta: { [field]: keys },
          };
        }
        const fallback = await this.resolve("../en/messages.po", id);
        if (!fallback || fallback.external || normalize(fallback.id) !== en) return;
        this.addWatchFile(fallback.id);
        const originalKeys = (await this.load({ id: fallback.id })).meta[field];
        // Changed compiler output, extra translations, or different order? Keep the complete original catalog.
        if (
          !Array.isArray(originalKeys) ||
          originalKeys.length !== keys.length ||
          keys.some((key, i) => key !== originalKeys[i])
        )
          return;
        return {
          code: `import {${keysExport} as keys} from "../en/messages.po";${messagesFromKeys(dictionary)}`,
          map: null,
        };
      },
    },
  };
}
