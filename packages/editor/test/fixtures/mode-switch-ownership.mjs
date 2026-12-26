import fs from "node:fs";
import path from "node:path";
import { emittedOwnershipChunks } from "./vite-ownership-output.mjs";

// Compile the real callers and the mode-switch implementation. Other editor branches have
// separate owners; this graph deliberately makes no assertion about their CodeMirror usage.
/**
 * @param {typeof import("vite").build} build
 * @param {string} root
 */
export async function traceModeSwitchOwners(build, root) {
  const src = path.join(root, "src");
  const app = path.join(src, "vendor/open-knowledge/app/src");
  const dir = path.join(app, "editor");
  const input = {
    rich: path.join(src, "rich/RichMarkdownEditor.tsx"),
    tiptap: path.join(dir, "TiptapEditor.tsx"),
    bubble: path.join(dir, "bubble-menu/ViewInSourceBubbleButton.tsx"),
    source: path.join(dir, "SourceEditor.tsx"),
  };
  const owner = path.join(dir, "mode-switch-landing.ts");
  const feedback = path.join(dir, "plugins/landing-flash-source.ts");
  const known = [...Object.values(input), owner, feedback, path.join(dir, "mode-switch-anchor.ts")].filter((f) =>
    fs.existsSync(f),
  );
  /**
   * @param {string} id
   * @param {string | undefined} [importer]
   */
  const resolve = (id, importer) => {
    if (known.includes(id)) return id;
    const stem = id.startsWith("@/")
      ? path.join(app, id.slice(2))
      : id.startsWith(".") && importer
        ? path.resolve(path.dirname(importer), id)
        : undefined;
    return stem && known.find((f) => f === stem || f.replace(/\.tsx?$/u, "") === stem);
  };
  const result = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [{ name: "native-mode-switch-owners", enforce: "pre", resolveId: resolve }],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input,
        preserveEntrySignatures: "strict",
        external: (id, importer) => !resolve(id, importer),
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "landing-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  /** @type {Record<string, { packages: string[], nativeFlash: boolean, entryRendered: boolean }>} */
  const owners = {};
  for (const [name, rootFile] of Object.entries(input)) {
    const first = chunks.find((c) => c.facadeModuleId === rootFile);
    if (!first) throw new Error("Mode-switch entry was not emitted: " + name);
    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {Set<string>} */
    const mods = new Set();
    const queue = [first.fileName];
    while (queue.length) {
      const id = queue.pop();
      if (id === undefined) throw new Error("Missing queued mode-switch asset");
      if (seen.has(id)) continue;
      seen.add(id);
      const c = byName.get(id);
      if (c) {
        for (const [source, info] of Object.entries(c.modules)) {
          if (info.renderedLength > 0) mods.add(source);
        }
        queue.push(...c.imports);
      }
    }
    owners[name] = {
      packages: [...seen].filter((x) => x.startsWith("@codemirror/")).sort(),
      nativeFlash: mods.has(feedback),
      entryRendered: mods.has(rootFile),
    };
  }
  return owners;
}
