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
    const dictionary = JSON.parse(init.arguments[0].value);
    return dictionary && typeof dictionary === "object" && !Array.isArray(dictionary) ? dictionary : null;
  } catch {
    return null;
  }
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
  return {
    name: "huhu-editor-catalog-keyspace",
    apply: "build",
    enforce: "post",
    transform: {
      filter: { id: /[/\\](?:en|zh-Hans)[/\\]messages\.po$/ },
      async handler(source, id) {
        const file = normalize(id);
        if (file !== en && file !== zh) return;
        const dictionary = catalog((code) => this.parse(code), source);
        if (!dictionary) return;
        const keys = Object.keys(dictionary);
        if (file === en) {
          return {
            // Lingui can merge run-time messages into its English object. Snapshot keys before handing it out.
            code: `${source}\nexport const ${keysExport}=/*#__PURE__*/Object.freeze(/*#__PURE__*/Object.keys(messages));`,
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
        const values = JSON.stringify(JSON.stringify(Object.values(dictionary)));
        return {
          code: `import {${keysExport} as keys} from "../en/messages.po";const values=JSON.parse(${values});export const messages=Object.fromEntries(keys.map((id,i)=>[id,values[i]]));`,
          map: null,
        };
      },
    },
  };
}
