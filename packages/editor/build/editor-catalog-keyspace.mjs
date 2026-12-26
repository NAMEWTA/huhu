import { resolve } from "node:path";

const normalize = (id) => id.replaceAll("\\", "/");
const field = "huhuEditorCatalogKeyspace";
const keysExport = "__huhuEditorCatalogKeys";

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
  return {
    name: "huhu-editor-catalog-keyspace",
    apply: "build",
    enforce: "post",
    transform: {
      filter: { id: /[/\\](?:en|zh-Hans)[/\\]messages\.po(?:\?lingui)?$/ },
      async handler(source, id) {
        const file = normalize(id);
        if (file !== en && file !== zh && file !== hostedZh) return;
        const dictionary = catalog((code) => this.parse(code), source);
        if (!dictionary) return;
        const keys = Object.keys(dictionary);
        if (file === en || file === hostedZh) {
          // Separate IDs from repeated text for compression, without pruning a single dynamic
          // lookup or fetching an index. Leave unsupported IDs to Lingui instead of escaping them.
          if (!keys.length || keys.some((key) => key.includes(" "))) return;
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
