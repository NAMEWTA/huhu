import { writeFileSync } from "node:fs";
import path from "node:path";
import type { Plugin, UserConfig, Rolldown } from "vite";
import { offlineEmojiAssetPaths } from "../packages/editor/build/offline-emoji.mjs";
import { PDFJS_VIEWER_ASSET_DIRS, pdfjsViewerAssetRoot } from "./pdfjs-viewer-assets.js";
import {
  listRendererFiles,
  projectRendererAssets,
  rendererGraphModuleSource,
  type RendererGraphNode,
  type RendererProjectionOptions,
} from "./renderer-projection.mjs";

/** Vite's actual emitted chunk graph, including child worker outputs. The graph itself stays private. */
export function rendererGraphOptions(
  workspaceRoot: string,
  host: "dual" | "web",
): { plugin: Plugin; worker: NonNullable<UserConfig["worker"]> } {
  const graph: Record<string, RendererGraphNode> = Object.create(null);
  const seen = new Set<string>();
  const root = path.resolve(workspaceRoot, "apps", host === "dual" ? "desktop" : "web");
  const graphRoot = path.join(root, "out", "renderer-graph");
  const source = (id: string) => rendererGraphModuleSource(workspaceRoot, id);
  const record = (bundle: Rolldown.OutputBundle, worker: boolean) => {
    for (const file of Object.values(bundle)) {
      if (!worker) seen.add(file.fileName);
      const metadata = file.viteMetadata;
      if (file.type === "chunk") {
        graph[file.fileName] = {
          modules: file.moduleIds.map(source),
          imports: file.imports,
          dynamicImports: file.dynamicImports,
          assets: [...new Set([...(metadata?.importedCss ?? []), ...(metadata?.importedAssets ?? [])])],
        };
      } else if (metadata && !graph[file.fileName]) {
        graph[file.fileName] = {
          modules: [],
          imports: [],
          dynamicImports: [],
          assets: [...metadata.importedCss, ...metadata.importedAssets],
        };
      }
    }
  };
  const capture = (worker: boolean): Plugin => ({
    name: worker ? "huhu-renderer-worker-graph" : "huhu-renderer-graph",
    apply: "build",
    enforce: "post",
    ...(worker
      ? {
          generateBundle: {
            order: "post",
            handler(_output, bundle) {
              record(bundle, true);
            },
          },
        }
      : {
          writeBundle(_output, bundle) {
            record(bundle, false);
          },
          closeBundle() {
            if (seen.size === 0) return;
            // Only child worker outputs emitted by the final parent bundle are live.
            for (const name of Object.keys(graph)) if (!seen.has(name)) delete graph[name];
            const entries =
              host === "dual"
                ? { desktop: "desktop/src/renderer/desktop.html", web: "web/web.html" }
                : { web: "web.html" };
            const runtimeAssets = [
              ...offlineEmojiAssetPaths.map((file) => file.slice(1)),
              ...PDFJS_VIEWER_ASSET_DIRS.flatMap((dir) =>
                listRendererFiles(path.join(pdfjsViewerAssetRoot(workspaceRoot), dir)).map((file) => `${dir}/${file}`),
              ),
            ];
            const options: RendererProjectionOptions = {
              graphRoot,
              graph,
              entries,
              web: path.resolve(workspaceRoot, host === "dual" ? "apps/web/dist" : "apps/web/out/standalone"),
              runtimeAssets,
              ...(host === "dual"
                ? { desktop: path.join(root, "out/renderer"), packedDesktop: path.join(root, "dist/renderer") }
                : {}),
            };
            writeFileSync(
              path.join(graphRoot, "renderer-graph.json"),
              JSON.stringify({ graph, entries, runtimeAssets }, null, 2),
            );
            projectRendererAssets(options);
          },
        }),
  });
  return { plugin: capture(false), worker: { plugins: () => [capture(true)] } };
}
