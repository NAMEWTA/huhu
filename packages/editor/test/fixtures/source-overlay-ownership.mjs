import fs from "node:fs";
import path from "node:path";
import { emittedOwnershipChunks } from "./vite-ownership-output.mjs";

// Trace emitted ESM imports, not a text search. Other application features are external here:
// Raw MDX, JSX property controls and other vendor entries have their own CodeMirror budgets.
/**
 * @param {typeof import("vite").build} build
 * @param {string} editorRoot
 */
export async function measureSourceOverlayOwnership(build, editorRoot) {
  const dir = path.join(editorRoot, "src/rich");
  const names = [
    "RichMarkdownEditor.tsx",
    "InlineFind.tsx",
    "inline-find.ts",
    "remembered-passages.ts",
    "editor-marks.ts",
    "editor-surface.ts",
    "source-view.ts",
    "use-source-view.ts",
    "SourceEditorFrame.tsx",
    "source-overlays.ts",
  ];
  const sources = names.map((name) => path.join(dir, name)).filter((f) => fs.existsSync(f));
  const roots = {
    rich: "RichMarkdownEditor.tsx",
    find: "InlineFind.tsx",
    replace: "inline-find.ts",
    passages: "remembered-passages.ts",
    directSource: "SourceEditorFrame.tsx",
  };
  /**
   * @param {string} id
   * @param {string | undefined} [importer]
   */
  const match = (id, importer) => {
    if (sources.includes(id)) return id;
    if (!id.startsWith(".") || !importer) return;
    const stem = path.resolve(path.dirname(importer), id);
    return sources.find((f) => f === stem || f.replace(/\.tsx?$/u, "") === stem);
  };
  const input = Object.fromEntries(Object.entries(roots).map(([name, file]) => [name, path.join(dir, file)]));
  const result = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      {
        name: "source-overlay-owner",
        enforce: "pre",
        resolveId(id, importer) {
          return match(id, importer);
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input,
        preserveEntrySignatures: "strict",
        external(id, importer) {
          return !match(id, importer);
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "overlay-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  /**
   * @param {string} entry
   * @param {boolean} includeDynamic
   */
  function runtime(entry, includeDynamic) {
    const first = chunks.find((c) => c.facadeModuleId === entry);
    if (!first) throw new Error("Missing emitted source overlay entry");
    const queue = [first.fileName];
    /** @type {Set<string>} */
    const seen = new Set();
    while (queue.length) {
      const id = queue.pop();
      if (id === undefined) throw new Error("Missing queued source-overlay asset");
      if (seen.has(id)) continue;
      seen.add(id);
      const c = byName.get(id);
      if (c) queue.push(...c.imports, ...(includeDynamic ? c.dynamicImports : []));
    }
    return [...seen].filter((id) => id.startsWith("@codemirror/")).sort();
  }
  return Object.fromEntries(
    Object.entries(input).map(([name, entry]) => [
      name,
      { eager: runtime(entry, false), reachable: runtime(entry, true) },
    ]),
  );
}
