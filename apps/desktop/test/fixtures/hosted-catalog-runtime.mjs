import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fixtureChunks, withoutQuery } from "./vite-fixture-output.mjs";

const observe = `
import { createHash } from "node:crypto";
const api = await import(process.argv[1]), profile = process.argv[2];
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const frame = () => { const m = api.i18n.messages; return { locale: api.i18n.locale || null, count: Object.keys(m).length, keys: digest(Object.keys(m)), values: digest(m) }; };
const first = frame(), steps=[];
if (profile === "cold-zh-en" || profile === "cold-en-zh") {
  const pair = profile === "cold-zh-en" ? ["zh-Hans","en"] : ["en","zh-Hans"];
  await Promise.all(pair.map(api.dynamicActivate)); steps.push(frame());
} else {
  for (const l of ["zh-Hans","en","zh-Hant","fr","zh-Hans"]) { await api.dynamicActivate(l); steps.push(frame()); }
  await api.dynamicActivate("en");
  api.i18n.load("en",{"1":["runtime addition"],"runtime-editor-extension":["external"]}); steps.push(frame());
  await api.dynamicActivate("zh-Hans"); steps.push(frame());
}
process.stdout.write(JSON.stringify({first,steps}));
`;

/**
 * @param {{build: typeof import("vite").build, root: string, editorRoot: string,
 * compiler: import("vite").Plugin[], keyspace: import("vite").Plugin[],
 * aliases: NonNullable<import("vite").UserConfig["resolve"]>["alias"], tempParent?: string}} options
 */
export async function compareHostedCatalogRuntime({
  build,
  root,
  editorRoot,
  compiler,
  keyspace,
  aliases,
  tempParent = tmpdir(),
}) {
  const temp = mkdtempSync(join(tempParent, "huhu-hosted-i18n-"));
  try {
    const legacyBase = resolve(editorRoot, "src/vendor/open-knowledge/app/src/lib");
    /**
     * @param {string} name
     * @param {string} code
     */
    const probe = (name, code) => {
      const f = join(temp, name + ".mjs");
      writeFileSync(f, code);
      return f;
    };
    const entries = {
      legacy: probe(
        "legacy-probe",
        `export { i18n } from ${JSON.stringify(join(legacyBase, "i18n.ts"))}; export {dynamicActivate} from ${JSON.stringify(join(legacyBase, "activate-locale.ts"))};`,
      ),
      hosted: probe("hosted-probe", 'export { i18n, dynamicActivate } from "#huhu-editor-locale";'),
    };
    /**
     * @param {string} name
     * @param {string} input
     * @param {import("vite").Plugin[]} plugins
     */
    async function one(name, input, plugins) {
      const outDir = join(temp, name);
      const result = await build({
        root,
        configFile: false,
        envDir: false,
        publicDir: false,
        logLevel: "silent",
        cacheDir: join(temp, "vite-cache-" + name),
        plugins,
        resolve: aliases === undefined ? {} : { alias: aliases },
        build: {
          outDir,
          emptyOutDir: false,
          modulePreload: false,
          reportCompressedSize: false,
          write: true,
          minify: true,
          rolldownOptions: {
            input,
            preserveEntrySignatures: "strict",
            output: { format: "es", entryFileNames: "entry.mjs", chunkFileNames: "assets/[name]-[hash].mjs" },
          },
        },
      });
      const chunks = fixtureChunks(result);
      const by = new Map(chunks.map((c) => [c.fileName, c]));
      const entry = chunks.find((x) => x.isEntry);
      /**
       * @param {string} locale
       */
      function find(locale) {
        const path = resolve(editorRoot, "src/vendor/open-knowledge/app/src/locales", locale, "messages.po").replaceAll(
          "\\",
          "/",
        );
        const set = chunks.filter((c) =>
          Object.keys(c.modules).some((id) => withoutQuery(id).replaceAll("\\", "/") === path),
        );
        const [dictionary] = set;
        if (set.length !== 1 || !dictionary) throw new Error("missing or duplicated real dictionary: " + locale);
        return dictionary;
      }
      const en = find("en"),
        zh = find("zh-Hans");
      if (!entry || en === zh) throw new Error("missing entry or merged language catalogs");
      /** @param {Array<(typeof chunks)[number]>} items */
      function closure(items) {
        /** @type {Set<string>} */
        const set = new Set();
        const stack = items.map((c) => c.fileName);
        while (stack.length) {
          const id = stack.pop();
          if (id === undefined) throw Error("Missing queued hosted locale asset");
          if (set.has(id)) continue;
          set.add(id);
          const c = by.get(id);
          if (!c) throw Error("missing emitted import");
          stack.push(...c.imports);
        }
        return set;
      }
      /** @param {Iterable<string>} set */
      const bytes = (set) =>
        [...set].reduce((v, id) => {
          const chunk = by.get(id);
          if (!chunk) throw Error("missing emitted import");
          return v + gzipSync(chunk.code, { level: 9 }).byteLength;
        }, 0);
      const scenarios = Object.fromEntries(
        ["normal", "cold-zh-en", "cold-en-zh"].map((profile) => [
          profile,
          JSON.parse(
            execFileSync(
              process.execPath,
              ["--input-type=module", "-e", observe, pathToFileURL(join(outDir, entry.fileName)).href, profile],
              { encoding: "utf8", timeout: 15000, maxBuffer: 64 * 1024 },
            ),
          ),
        ]),
      );
      return {
        initial: bytes(closure([entry])),
        englishFiles: closure([entry, en]).size,
        chineseFiles: closure([entry, zh]).size,
        selectedEnglish: bytes(closure([entry, en])),
        selectedChinese: bytes(closure([entry, zh])),
        startsEnglish: closure([entry]).has(en.fileName),
        chineseNeedsEnglish: closure([zh]).has(en.fileName),
        scenarios,
      };
    }
    const shipping = [...compiler, ...keyspace];
    return {
      legacy: await one("legacy", entries.legacy, shipping),
      hosted: await one("hosted", entries.hosted, shipping),
      official: await one("official", entries.hosted, compiler),
    };
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}
