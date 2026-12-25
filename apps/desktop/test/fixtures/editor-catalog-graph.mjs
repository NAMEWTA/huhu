import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { fixtureFirstOutput } from "./vite-fixture-output.mjs";

const usage = `
 import { createHash } from "node:crypto";
 const api=await import(process.argv[1]), profile=process.argv[2];
 const sha=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex"), states=[];
 function record() { const {locale,messages}=api.inspect();
 states.push({locale,count:Object.keys(messages).length,keys:sha(Object.keys(messages)),messages:sha(messages)}); }
 record();
 if(profile==="amend-en") { api.amend(); record(); }
 if(profile==="race") { await Promise.all([api.activate("zh-Hans"),api.activate("en")]); record(); }
 for(const lang of ["zh-Hans","en","fr","zh-Hans"]) { await api.activate(lang); record(); }
 process.stdout.write(JSON.stringify(states));
`;

/**
 * @param {string} path
 */
const portable = (path) => normalize(path).replaceAll("\\", "/");
const rootEntry = `
 import {i18n} from "@/lib/i18n";
 import {dynamicActivate} from "@/lib/activate-locale";
 export const inspect=()=>({locale:i18n.locale,messages:i18n.messages});
 export const activate=dynamicActivate;
 export const amend=()=>i18n.load("en",{"1":["runtime addition"], "temporary-key":["extension"]});
`;

/** Only the real two catalogs and the real locale owners are linked. Emit to a unique directory, then run native ESM. */
/**
 * @param {{build: typeof import("vite").build, root: string, editorRoot: string,
 * compiler: import("vite").Plugin[], keyspace: import("vite").Plugin[],
 * aliases: NonNullable<import("vite").UserConfig["resolve"]>["alias"], tempParent?: string}} options
 */
export async function compareEditorCatalogGraphs({
  build,
  root,
  editorRoot,
  compiler,
  keyspace,
  aliases,
  tempParent = tmpdir(),
}) {
  const temp = mkdtempSync(join(tempParent, "huhu-editor-locale-"));
  try {
    const input = join(temp, "probe.mjs");
    writeFileSync(input, rootEntry);
    /**
     * @param {string} label
     * @param {import("vite").Plugin[]} plugins
     */
    async function one(label, plugins) {
      const outDir = join(temp, label);
      const result = await build({
        root,
        configFile: false,
        envFile: false,
        publicDir: false,
        logLevel: "silent",
        cacheDir: join(temp, "cache-" + label),
        plugins,
        resolve: aliases === undefined ? {} : { alias: aliases },
        build: {
          outDir,
          emptyOutDir: false,
          modulePreload: false,
          target: "es2022",
          minify: true,
          write: true,
          rolldownOptions: {
            input,
            preserveEntrySignatures: "strict",
            output: { format: "es", entryFileNames: "entry.mjs", chunkFileNames: "assets/[name]-[hash].mjs" },
          },
        },
      });
      const output = fixtureFirstOutput(result);
      const chunks = output.filter((file) => file.type === "chunk");
      const byName = new Map(chunks.map((file) => [file.fileName, file]));
      /**
       * @param {string} locale
       */
      const catalogue = (locale) =>
        chunks.find((file) =>
          Object.keys(file.modules).some(
            (id) =>
              portable(relative(editorRoot, id)) === `src/vendor/open-knowledge/app/src/locales/${locale}/messages.po`,
          ),
        );
      const en = catalogue("en"),
        zh = catalogue("zh-Hans"),
        entry = chunks.find((chunk) => chunk.isEntry);
      if (!en || !zh || !entry || en === zh) throw Error("Expected distinct emitted English/Chinese catalog ownership");
      /** @param {...(typeof chunks)[number]} start */
      function closure(...start) {
        /** @type {Set<string>} */
        const seen = new Set();
        /** @param {string} name */
        function visit(name) {
          if (seen.has(name)) return;
          const node = byName.get(name);
          if (!node) throw Error("Missing reachable catalog fixture chunk");
          seen.add(name);
          node.imports.forEach(visit);
        }
        start.forEach((chunk) => visit(chunk.fileName));
        return seen;
      }
      const cold = closure(entry),
        selected = closure(entry, zh);
      if (!cold.has(en.fileName) || cold.has(zh.fileName))
        throw Error("English fallback must be synchronous; Chinese must remain selected");
      /** @param {Iterable<string>} files */
      const sumGzip = (files) =>
        [...files].reduce((sum, name) => {
          const chunk = byName.get(name);
          if (!chunk) throw Error("Missing reachable catalog fixture chunk");
          return sum + gzipSync(chunk.code, { level: 9 }).byteLength;
        }, 0);
      const scenarios = Object.fromEntries(
        ["normal", "amend-en", "race"].map((scenario) => [
          scenario,
          JSON.parse(
            execFileSync(
              process.execPath,
              ["--input-type=module", "-e", usage, pathToFileURL(resolve(outDir, entry.fileName)).href, scenario],
              { encoding: "utf8" },
            ),
          ),
        ]),
      );
      return {
        chineseDependsOnEnglish: closure(zh).has(en.fileName),
        initial: sumGzip(cold),
        selectedChinese: sumGzip(selected),
        chineseChunk: sumGzip([zh.fileName]),
        scenarios,
      };
    }
    const control = await one("official", compiler),
      workbench = await one("shipping", [...compiler, ...keyspace]);
    return { control, workbench };
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}

// Exercise valid future catalog shapes without changing the checked-in PO files.
/**
 * @param {string} editorRoot
 * @param {string} shape
 * @returns {import("vite").Plugin}
 */
export function catalogShapeFixture(editorRoot, shape) {
  const base = resolve(editorRoot, "src/vendor/open-knowledge/app/src/locales");
  const en = portable(join(base, "en/messages.po")),
    zh = portable(join(base, "zh-Hans/messages.po"));
  return {
    name: "test-editor-compiled-catalog-shape",
    load(id) {
      const file = portable(id);
      if (file !== en && file !== zh) return;
      const values =
        file === en
          ? { a: ["EN A"], z: ["EN Z"] }
          : shape === "keys"
            ? { b: ["ZH B"], z: ["ZH Z"] }
            : shape === "order"
              ? { z: ["ZH Z"], a: ["ZH A"] }
              : { a: ["ZH A"], z: ["ZH Z"] };
      const body = "export const messages=JSON.parse(" + JSON.stringify(JSON.stringify(values)) + ");";
      return file === en && shape === "different-export" ? body + "export const marker=1;" : body;
    },
  };
}
