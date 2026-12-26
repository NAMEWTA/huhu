import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { build, normalizePath } from "vite";
import { fixtureChunks } from "./vite-fixture-output.mjs";

const consumer = "plugins/notes/src/ui/explorer/ResourceTree.tsx";

// Use the renderer's Vite linker on the actual consuming component, package exports maps,
// and the complete chains of public re-exports. Unrelated implementation imports stay external;
// no export is stubbed and no renderer, browser, vault, or output directory is created.
/**
 * @param {string} checkout
 */
export async function linkResourceTree(checkout) {
  const root = realpathSync.native(checkout);
  const input = path.join(root, consumer);
  const owners = new Map(
    ["ui", "workbench"].map((name) => {
      const dir = path.join(root, "packages", name);
      /** @type {unknown} */
      const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
      if (
        typeof pkg !== "object" ||
        pkg === null ||
        !("name" in pkg) ||
        typeof pkg.name !== "string" ||
        !("exports" in pkg) ||
        typeof pkg.exports !== "object" ||
        pkg.exports === null ||
        !("." in pkg.exports) ||
        typeof pkg.exports["."] !== "string"
      )
        throw new Error("Missing actual public package entry: " + name);
      return /** @type {[string, string]} */ ([pkg.name, path.join(dir, pkg.exports["."])]);
    }),
  );
  /** @type {Map<string, Set<string>>} */
  const exportsByFile = new Map();
  /** @param {string} id */
  function reexports(id) {
    const cached = exportsByFile.get(id);
    if (cached !== undefined) return cached;
    {
      const file = ts.createSourceFile(id, readFileSync(id, "utf8"), ts.ScriptTarget.Latest, true);
      /** @type {Set<string>} */
      const edges = new Set();
      for (const node of file.statements) {
        if (
          ts.isExportDeclaration(node) &&
          !node.isTypeOnly &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        )
          edges.add(node.moduleSpecifier.text);
      }
      exportsByFile.set(id, edges);
      return edges;
    }
  }
  /**
   * @param {string} file
   */
  const normalize = (file) => path.relative(root, file).split(path.sep).join("/");
  const result = await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "silent",
    resolve: {
      alias: [...owners].map(([name, replacement]) => ({
        find: new RegExp("^" + name + "$"),
        replacement: normalizePath(replacement),
      })),
    },
    build: {
      lib: { entry: input, formats: ["es"], fileName: "notes-tree-link" },
      write: false,
      minify: false,
      reportCompressedSize: false,
      rolldownOptions: {
        treeshake: false,
        external(id, importer, resolved) {
          if (!importer || resolved || path.isAbsolute(id)) return false;
          if (normalize(importer) === consumer) return !owners.has(id);
          if (!id.startsWith(".")) return true;
          return !reexports(importer).has(id);
        },
      },
    },
  });
  const chunks = fixtureChunks(result);
  return {
    entry: chunks.some(
      (chunk) =>
        chunk.isEntry &&
        chunk.facadeModuleId !== null &&
        normalize(chunk.facadeModuleId) === consumer &&
        chunk.exports.includes("ResourceTree"),
    ),
    modules: [...new Set(chunks.flatMap((chunk) => Object.keys(chunk.modules).map(normalize)))].sort(),
  };
}
