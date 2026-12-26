import fs from "node:fs";
import path from "node:path";
import { emittedOwnershipChunks } from "./vite-ownership-output.mjs";

// Link actual locked CodeMirror/Lezer and their transitive packages, not unused import strings.
// These are the clipboard and preview-tab edges of these production components, not all Notes.
/**
 * @param {typeof import("vite").build} build
 * @param {string} root
 */
export async function clipboardPreviewOwners(build, root) {
  const app = path.join(root, "src/vendor/open-knowledge/app/src");
  const dir = path.join(app, "editor");
  const files = {
    tiptap: "editor/TiptapEditor.tsx",
    code: "editor/extensions/CodeBlockView.tsx",
    jsxBlock: "editor/extensions/JsxComponentView.tsx",
    jsxInline: "editor/extensions/JsxInlineView.tsx",
    drag: "editor/extensions/drag-handle.ts",
    table: "editor/extensions/table-insert-controls.ts",
    trailing: "editor/extensions/trailing-affordance.ts",
    tree: "components/FileTree.tsx",
    properties: "components/PropertyPanel.tsx",
    lintEdit: "editor/apply-lint-fix.ts",
    source: "editor/SourceEditor.tsx",
  };
  const input = Object.fromEntries(Object.entries(files).map(([key, file]) => [key, path.join(app, file)]));
  const domain = [
    "clipboard/index.ts",
    "clipboard/rich.ts",
    "clipboard/wysiwyg.ts",
    "clipboard/clipboard-sanitize.ts",
    "clipboard/copy-image.ts",
    "clipboard/source-clipboard.ts",
    "preview-tab-promotion.ts",
    "preview-tab-intent.ts",
  ];
  const known = new Set([...Object.values(input), ...domain.map((file) => path.join(dir, file))].filter(fs.existsSync));
  /**
   * @param {string} id
   * @param {string | undefined} [importer]
   */
  function internal(id, importer) {
    if (known.has(id)) return id;
    const base = id.startsWith("@/")
      ? path.join(app, id.slice(2))
      : importer && id.startsWith(".")
        ? path.resolve(path.dirname(importer), id)
        : undefined;
    if (base) return [base, base + ".ts", base + ".tsx"].find((f) => known.has(f));
  }
  /** @param {string | undefined} id */
  const installed = (id) => typeof id === "string" && id.includes("/node_modules/.pnpm/");
  /** @param {string} id */
  const cm = (id) => /^(?:@codemirror\/|@lezer\/)/u.test(id);
  const out = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [{ name: "clipboard-preview-source-owners", enforce: "pre", resolveId: internal }],
    build: {
      write: false,
      minify: true,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input,
        preserveEntrySignatures: "strict",
        external(id, importer) {
          if (internal(id, importer) || cm(id) || installed(id)) return false;
          return installed(importer) ? id.startsWith("node:") : true;
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "owned-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(out);
  const by = new Map(chunks.map((c) => [c.fileName, c]));
  /** @type {Record<string, { codemirror: string[], entry: boolean, imageListener: boolean, wysiwyg: boolean, sourceClipboard: boolean }>} */
  const results = {};
  for (const [key, entry] of Object.entries(input)) {
    const first = chunks.find((c) => c.facadeModuleId === entry);
    if (!first) throw new Error("Missing clipboard/preview entry " + key);
    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {Set<string>} */
    const emitted = new Set();
    /** @type {Set<string>} */
    const pkgs = new Set();
    const stack = [first.fileName];
    while (stack.length) {
      const id = stack.pop();
      if (id === undefined) throw new Error("Missing queued clipboard/preview asset");
      if (seen.has(id)) continue;
      seen.add(id);
      const c = by.get(id);
      if (!c) {
        if (cm(id)) throw new Error("CodeMirror dependency was external rather than linked: " + id);
        continue;
      }
      for (const [mid, meta] of Object.entries(c.modules)) {
        if (meta.renderedLength <= 0) continue;
        emitted.add(mid);
        const name = mid.match(/\/node_modules\/(@codemirror\/[^/]+)\//u)?.[1];
        if (name) pkgs.add(name);
      }
      stack.push(...c.imports);
    }
    results[key] = {
      codemirror: [...pkgs].sort(),
      entry: emitted.has(entry),
      imageListener: emitted.has(path.join(dir, "clipboard/copy-image.ts")),
      wysiwyg: emitted.has(path.join(dir, "clipboard/wysiwyg.ts")),
      sourceClipboard: emitted.has(path.join(dir, "clipboard/source-clipboard.ts")),
    };
  }
  return results;
}
