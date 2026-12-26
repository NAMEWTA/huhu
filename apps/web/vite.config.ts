import { resolve } from "node:path";
import { defineConfig } from "vite";
import { workbenchViteOptions } from "../../scripts/workbench-vite-options.js";
import { workbenchFontAssetInlineLimit } from "../../scripts/workbench-font-assets.js";
import { rendererGraphOptions } from "../../scripts/renderer-graph-plugin.js";
import { rendererFirstPaint } from "../../scripts/renderer-first-paint.js";

const workspaceRoot = resolve(import.meta.dirname, "../..");
const shared = workbenchViteOptions(workspaceRoot);
const graph = rendererGraphOptions(workspaceRoot, "web");
export default defineConfig({
  ...shared,
  root: import.meta.dirname,
  // 深链使用相同 HTML，静态资源仍从分享服务的根路径加载。
  base: "/",
  publicDir: false,
  plugins: [...(shared.plugins ?? []), rendererFirstPaint(workspaceRoot), graph.plugin],
  worker: graph.worker,
  build: {
    outDir: "out/renderer-graph",
    assetsInlineLimit: workbenchFontAssetInlineLimit,
    emptyOutDir: true,
    minify: true,
    cssMinify: true,
    cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
    rollupOptions: { input: resolve(import.meta.dirname, "web.html") },
  },
});
