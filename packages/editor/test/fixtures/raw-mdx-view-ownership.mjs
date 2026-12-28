import path from "node:path";
import { emittedOwnershipChunks } from "./vite-ownership-output.mjs";
import { existsSync, statSync } from "node:fs";
import { okAliases } from "../../build/aliases.mjs";
/**
 * @param {typeof import("vite").build} build
 * @param {string} root
 */
export async function observeRawMdxOwners(build, root) {
  const vendor = path.join(root, "src/vendor/open-knowledge/app/src/editor");
  const keys = {
    rich: path.join(root, "src/rich/RichMarkdownEditor.tsx"),
    raw: path.join(vendor, "extensions/raw-mdx-fallback.ts"),
    field: path.join(vendor, "components/CodeMirrorPropInput.tsx"),
  };
  const local = [
    ...Object.values(keys),
    path.join(vendor, "TiptapEditor.tsx"),
    path.join(vendor, "mount-promise.ts"),
    ...[
      "extensions/shared.ts",
      "extensions/RawMdxFallbackCMView.tsx",
      "extensions/RawMdxFallbackFrame.tsx",
      "extensions/raw-mdx-view-owner.tsx",
      "extensions/raw-mdx-view-runtime.ts",
      "extensions/raw-mdx-text-change.ts",
      "extensions/nested-cm-extensions.ts",
      "markdown-code-languages.ts",
    ].map((s) => path.join(vendor, s)),
  ];
  const allow = new Set(local);
  const aliases = okAliases(root);
  /**
   * @param {string} id
   * @param {string} par
   */
  function resolve(id, par) {
    let file = path.isAbsolute(id) ? id : undefined;
    if (!file && id.startsWith(".")) file = path.resolve(path.dirname(par), id);
    if (!file) {
      for (const alias of aliases) {
        if (alias.find.test(id)) {
          file = id.replace(alias.find, alias.replacement);
          break;
        }
      }
    }
    if (!file) return undefined;
    const nodext = file.replace(/\.[cm]?js$/u, "");
    return [file, ...[".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"].map((e) => nodext + e)].find(
      (x) => existsSync(x) && statSync(x).isFile(),
    );
  }
  const res = await build({
    root,
    configFile: false,
    envFile: false,
    logLevel: "silent",
    publicDir: false,
    plugins: [
      {
        name: "real-raw-ownership",
        enforce: "pre",
        resolveId(id, par) {
          if (!par && Object.values(keys).includes(path.normalize(id))) return id;
          const found = par && resolve(id, par);
          return found && allow.has(path.normalize(found)) ? path.normalize(found) : { id, external: true };
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: keys,
        preserveEntrySignatures: "strict",
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "[name]-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(res);
  const chunkMap = new Map(chunks.map((x) => [x.fileName, x]));
  const targetFile = path.join(vendor, "extensions/RawMdxFallbackCMView.tsx");
  /** @param {ReturnType<typeof emittedOwnershipChunks>[number]} x */
  const hasTarget = (x) =>
    Object.keys(x.modules)
      .map((x) => path.normalize(x))
      .includes(path.normalize(targetFile));
  const target = chunks.filter(hasTarget);
  const [targetChunk] = target;
  if (target.length !== 1 || targetChunk === undefined)
    throw Error("real raw editing view must be emitted exactly once");
  /**
   * @param {ReturnType<typeof emittedOwnershipChunks>[number]} s
   * @param {boolean} dynamic
   */
  const walk = (s, dynamic) => {
    const q = [s];
    /** @type {Set<string>} */
    const seen = new Set();
    while (q.length) {
      const c = q.pop();
      if (c === undefined) throw Error("Missing queued raw editor chunk");
      if (seen.has(c.fileName)) continue;
      seen.add(c.fileName);
      for (const n of [...c.imports, ...(dynamic ? c.dynamicImports : [])]) {
        const next = chunkMap.get(n);
        if (next !== undefined) q.push(next);
      }
    }
    return seen;
  };
  return Object.fromEntries(
    Object.entries(keys).map(([id, entry]) => {
      const head = chunks.find((x) => x.facadeModuleId && path.normalize(x.facadeModuleId) === path.normalize(entry));
      if (!head) throw Error("missing product entry");
      return [
        id,
        { static: walk(head, false).has(targetChunk.fileName), reachable: walk(head, true).has(targetChunk.fileName) },
      ];
    }),
  );
}
