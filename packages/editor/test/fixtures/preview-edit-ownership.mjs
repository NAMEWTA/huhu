import path from "node:path";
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

async function measureOptionalEditorOwner(build, editorRoot, inputs, heavy, via) {
  const nodes = new Set([...Object.values(inputs), heavy, ...via]);
  const selected = new Set([...nodes].map((x) => path.basename(x, ".tsx")));
  const asPath = (x) => x.split("?")[0].replaceAll("\\", "/");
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
          if (nodes.has(id)) return false;
          if (id.startsWith(".") && selected.has(path.basename(id).replace(/\.[jt]sx?$/u, ""))) return false;
          return true; // Deliberately measure these real import owners, not unrelated third-party packages.
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "chunk-[hash].js" },
      },
    },
  });
  const chunks = (Array.isArray(result) ? result : [result]).flatMap((x) => x.output).filter((x) => x.type === "chunk");
  const byName = new Map(chunks.map((x) => [x.fileName, x]));
  function closure(entry, dynamic) {
    const queue = [entry],
      seen = new Set();
    while (queue.length) {
      const next = queue.pop();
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
  if (target.length !== 1) throw new Error("the real optional editor module must appear exactly once");
  return Object.fromEntries(
    Object.entries(inputs).map(([name, file]) => {
      const e = chunks.find((x) => x.facadeModuleId && asPath(x.facadeModuleId) === asPath(file));
      if (!e) throw new Error("missing real preview owner " + name);
      return [
        name,
        {
          initiallyLoaded: closure(e.fileName, false).has(target[0]),
          presentAfterRequest: closure(e.fileName, true).has(target[0]),
        },
      ];
    }),
  );
}
