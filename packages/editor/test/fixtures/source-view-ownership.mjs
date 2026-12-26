import path from "node:path";

export async function measureSourceViewOwnership(build, editorRoot) {
  const src = path.join(editorRoot, "src");
  const rich = path.join(src, "rich/RichMarkdownEditor.tsx");
  const direct = path.join(src, "source/SourceMarkdownEditor.tsx");
  const heavy = path.join(src, "vendor/open-knowledge/app/src/editor/SourceEditor.tsx");
  const islands = [
    rich,
    direct,
    heavy,
    path.join(src, "rich/SourceEditorFrame.tsx"),
    path.join(src, "rich/source-view.ts"),
    path.join(src, "rich/use-source-view.ts"),
  ];
  const ids = new Set(islands);
  const find = new Map(islands.map((f) => [path.basename(f).replace(/\.[jt]sx?$/u, ""), f]));
  const graph = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      {
        name: "actual-source-view-owner",
        enforce: "pre",
        resolveId(id) {
          if (id === "@/editor/SourceEditor") return heavy;
          if (id.startsWith(".")) return find.get(path.basename(id).replace(/\.[jt]sx?$/u, "")) ?? null;
          return null;
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: { rich, direct },
        preserveEntrySignatures: "strict",
        external(id) {
          if (ids.has(id) || id === "@/editor/SourceEditor") return false;
          if (id.startsWith(".") && find.has(path.basename(id).replace(/\.[jt]sx?$/u, ""))) return false;
          return true;
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "source-[hash].js" },
      },
    },
  });
  const chunks = (Array.isArray(graph) ? graph : [graph]).flatMap((x) => x.output).filter((x) => x.type === "chunk");
  const by = new Map(chunks.map((c) => [c.fileName, c]));
  const same = (a, b) => a?.split("?")[0].replaceAll("\\", "/") === b.replaceAll("\\", "/");
  const actual = chunks.filter((c) => Object.keys(c.modules).some((id) => same(id, heavy)));
  if (actual.length !== 1) throw new Error("expected one actual Markdown SourceEditor");
  function seen(root, dynamic) {
    const first = chunks.find((c) => same(c.facadeModuleId, root));
    if (!first) throw new Error("missing real editor entry");
    const q = [first.fileName],
      visited = new Set();
    while (q.length) {
      const key = q.pop();
      if (visited.has(key)) continue;
      visited.add(key);
      const c = by.get(key);
      if (c) q.push(...c.imports, ...(dynamic ? c.dynamicImports : []));
    }
    return visited.has(actual[0].fileName);
  }
  return Object.fromEntries(
    Object.entries({ rich, direct }).map(([k, v]) => [k, { eager: seen(v, false), reachable: seen(v, true) }]),
  );
}
