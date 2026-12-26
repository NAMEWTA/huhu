import path from "node:path";
import { fixtureChunks, withoutQuery } from "./vite-fixture-output.mjs";

/**
 * @param {{build: typeof import("vite").build, editorRoot: string,
 * compiler: import("vite").Plugin[], keyspace: import("vite").Plugin[],
 * aliases: NonNullable<import("vite").UserConfig["resolve"]>["alias"]}} options
 */
export async function measureHostedCatalogEdges({ build, editorRoot, compiler, keyspace, aliases }) {
  const src = path.join(editorRoot, "src"),
    vendor = path.join(src, "vendor/open-knowledge");
  const inputs = { root: path.join(src, "rich/OkRoot.tsx"), explorer: path.join(src, "host/explorer.tsx") };
  const names = new Set([
    "OkRoot",
    "explorer",
    "use-editor-language",
    "editor-language-notice",
    "hosted-editor-locale",
    "legacy-editor-locale",
    "locale-catalog-loaders",
    "activate-locale",
    "i18n",
    "resolve-locale",
    "locales",
  ]);
  /**
   * @param {string} id
   */
  const keep = (id) => {
    const f = id.replaceAll("\\", "/");
    if (
      f === "#huhu-editor-locale" ||
      f === "@/lib/i18n" ||
      f === "@/lib/activate-locale" ||
      f.startsWith("@inkeep/open-knowledge-core/i18n/")
    )
      return true;
    if (f === "../en/messages.po") return true;
    if (/(?:^|\/)locales\/(?:en|zh-Hans)\/messages\.po(?:\?lingui)?$/u.test(f)) return true;
    return (f.startsWith(".") || path.isAbsolute(id)) && names.has(path.basename(f).replace(/\.[cm]?[jt]sx?$/u, ""));
  };
  const result = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [...compiler, ...keyspace],
    resolve: aliases === undefined ? {} : { alias: aliases },
    build: {
      write: false,
      minify: true,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: inputs,
        preserveEntrySignatures: "strict",
        external: (id) => !keep(id),
        output: { format: "es", entryFileNames: "[name].mjs", chunkFileNames: "assets/[name]-[hash].mjs" },
      },
    },
  });
  const chunks = fixtureChunks(result);
  const by = new Map(chunks.map((c) => [c.fileName, c]));
  /**
   * @param {string} x
   */
  const normalize = (x) => x.replaceAll("\\", "/");
  /**
   * @param {string} locale
   */
  function dictionary(locale) {
    const expected = normalize(path.join(vendor, "app/src/locales", locale, "messages.po"));
    const out = chunks.filter((c) => Object.keys(c.modules).some((id) => normalize(withoutQuery(id)) === expected));
    const [dictionary] = out;
    if (out.length !== 1 || !dictionary) throw new Error("expected a single real compiled dictionary for " + locale);
    return dictionary;
  }
  const en = dictionary("en"),
    zh = dictionary("zh-Hans");
  if (en === zh) throw new Error("both dictionaries shipped as one chunk");
  /** @param {(typeof chunks)[number]} start */
  function files(start, all = false) {
    const q = [start.fileName];
    /** @type {Set<string>} */
    const v = new Set();
    while (q.length) {
      const f = q.pop();
      if (f === undefined) throw new Error("Missing queued hosted catalog asset");
      if (v.has(f)) continue;
      v.add(f);
      const c = by.get(f);
      if (c) for (const dep of [...c.imports, ...(all ? c.dynamicImports : [])]) if (by.has(dep)) q.push(dep);
    }
    return v;
  }
  const hosts = Object.fromEntries(
    Object.entries(inputs).map(([name, f]) => {
      const e = chunks.find((c) => c.facadeModuleId && normalize(c.facadeModuleId) === normalize(f));
      if (!e) throw new Error("missing actual " + name);
      return [
        name,
        {
          eagerEnglish: files(e).has(en.fileName),
          eagerChinese: files(e).has(zh.fileName),
          canRequestEnglish: files(e, true).has(en.fileName),
          canRequestChinese: files(e, true).has(zh.fileName),
        },
      ];
    }),
  );
  return { hosts, chineseNeedsEnglish: files(zh).has(en.fileName) };
}
