import path from "node:path";
import { emittedOwnershipChunks } from "./vite-ownership-output.mjs";
/**
 * @param {typeof import("vite").build} build
 * @param {string} editorRoot
 */
export async function measurePreviewModalOwnership(build, editorRoot) {
  const base = path.join(editorRoot, "src/vendor/open-knowledge/app/src/editor");
  const inputs = {
    "code-preview-owner": path.join(base, "extensions/CodeBlockView.tsx"),
    "jsx-preview-owner": path.join(base, "extensions/JsxComponentView.tsx"),
  };
  const heavy = path.join(base, "components/CodePreviewEditModal.tsx");
  return measureOptionalEditorOwner(build, editorRoot, inputs, heavy, [
    path.join(base, "components/DeferredCodePreviewEditModal.tsx"),
  ]);
}

/**
 * @param {typeof import("vite").build} build
 * @param {string} editorRoot
 */
export async function measurePropertyPanelOwnership(build, editorRoot) {
  const base = path.join(editorRoot, "src/vendor/open-knowledge/app/src/editor");
  const cases = ["JsxComponentView", "JsxInlineView", "MathInlineView"];
  const inputs = Object.fromEntries(cases.map((name) => [name, path.join(base, "extensions", name + ".tsx")]));
  const panel = path.join(base, "components/PropPanel.tsx");
  const field = path.join(base, "components/CodeMirrorPropInput.tsx");
  const gate = path.join(base, "components/NodePropertyPanel.tsx");
  const panels = await measureOptionalEditorOwner(build, editorRoot, inputs, panel, [gate, field]);
  const languageFields = await measureOptionalEditorOwner(build, editorRoot, inputs, field, [gate, panel]);
  return { panels, languageFields };
}

/**
 * @param {typeof import("vite").build} build
 * @param {string} editorRoot
 * @param {Record<string, string>} inputs
 * @param {string} heavy
 * @param {string[]} via
 */
async function measureOptionalEditorOwner(build, editorRoot, inputs, heavy, via) {
  /** @param {string} x */
  const asPath = (x) => x.replace(/\?[\s\S]*$/u, "").replaceAll("\\", "/");
  const nodes = new Set([...Object.values(inputs), heavy, ...via].map(asPath));
  const selected = new Set([...nodes].map((x) => path.basename(x, ".tsx")));
  const result = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      reportCompressedSize: false,
      modulePreload: false,
      rolldownOptions: {
        input: inputs,
        preserveEntrySignatures: "strict",
        external(id) {
          if (nodes.has(asPath(id))) return false;
          if (id.startsWith(".") && selected.has(path.basename(id).replace(/\.[jt]sx?$/u, ""))) return false;
          return true; // Deliberately measure these real import owners, not unrelated third-party packages.
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "chunk-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((x) => [x.fileName, x]));
  /**
   * @param {string} entry
   * @param {boolean} dynamic
   */
  function closure(entry, dynamic) {
    const queue = [entry];
    /** @type {Set<string>} */
    const seen = new Set();
    while (queue.length) {
      const next = queue.pop();
      if (next === undefined) throw new Error("Missing queued optional editor asset");
      if (seen.has(next)) continue;
      seen.add(next);
      const chunk = byName.get(next);
      if (chunk)
        for (const k of [...chunk.imports, ...(dynamic ? chunk.dynamicImports : [])]) if (byName.has(k)) queue.push(k);
    }
    return seen;
  }
  const target = chunks
    .filter((x) => Object.keys(x.modules).some((id) => asPath(id) === asPath(heavy)))
    .map((x) => x.fileName);
  const [targetName] = target;
  if (target.length !== 1 || targetName === undefined)
    throw new Error("the real optional editor module must appear exactly once");
  return Object.fromEntries(
    Object.entries(inputs).map(([name, file]) => {
      const e = chunks.find((x) => x.facadeModuleId && asPath(x.facadeModuleId) === asPath(file));
      if (!e) throw new Error("missing real preview owner " + name);
      return [
        name,
        {
          initiallyLoaded: closure(e.fileName, false).has(targetName),
          presentAfterRequest: closure(e.fileName, true).has(targetName),
        },
      ];
    }),
  );
}
