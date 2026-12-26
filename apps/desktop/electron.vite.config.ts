import { builtinPluginMeta } from "../../packages/contracts/src/builtin-plugin-meta.js";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";
import { workbenchViteOptions } from "../../scripts/workbench-vite-options.js";
import { workbenchFontAssetInlineLimit } from "../../scripts/workbench-font-assets.js";
import { rendererGraphOptions } from "../../scripts/renderer-graph-plugin.js";
import { rendererFirstPaint } from "../../scripts/renderer-first-paint.js";

const workspaceRoot = resolve(import.meta.dirname, "../..");
const appRoot = resolve(workspaceRoot, "apps");
const desktopRoot = resolve(appRoot, "desktop");
const shared = workbenchViteOptions(workspaceRoot);
const graph = rendererGraphOptions(workspaceRoot, "dual");
const desktopEntry = resolve(desktopRoot, "src/renderer/desktop.html");

export default defineConfig({
  main: {
    build: {
      // 工作区包是 TS 源码，必须被打进 index.js/engine.js；原生模块在 rollupOptions.external 中单独外部化
      externalizeDeps: {
        exclude: [
          "@huhu/engine",
          ...Object.values(builtinPluginMeta).map(({ packageName }) => packageName),
          "@huhu/editor",
          "@huhu/kernel",
          "@huhu/vault",
          "@huhu/contracts",
          "@huhu/cordis",
          "@huhu/cosmokit",
          "@huhu/cordis-timer",
          "@huhu/ui",
        ],
      },
      outDir: "out/main",
      rollupOptions: {
        input: {
          index: "src/main/index.ts",
          engine: "../engine/src/main.ts",
          serve: "../engine/src/serve.ts",
          "index-reader": "../../packages/vault/src/index/initial-index-worker.ts",
        },
        // 原生模块和协议库由桌面运行时加载，工作区源码编入各自入口。
        external: [
          "electron",
          "@parcel/watcher",
          "koffi",
          "bufferutil",
          "utf-8-validate",
          "cpu-features",
          "ssh2",
          "imapflow",
          "nodemailer/lib/mail-composer",
          "nodemailer/lib/smtp-connection",
        ],
        output: { format: "es", entryFileNames: "[name].js" },
      },
    },
  },
  preload: {
    build: {
      outDir: "out/preload",
      rollupOptions: {
        input: { index: "src/preload/index.ts" },
        output: { format: "cjs", entryFileNames: "[name].cjs" },
      },
    },
  },
  renderer: {
    ...shared,
    root: resolve(desktopRoot, "src/renderer"),
    base: "/",
    publicDir: false,
    plugins: [
      ...(shared.plugins ?? []),
      rendererFirstPaint(workspaceRoot),
      graph.plugin,
      {
        name: "huhu-dual-renderer-build",
        enforce: "post",
        config(config, { command }) {
          if (command !== "build") return;
          // electron-vite's pre preset selects the desktop root, ./ base and Chromium-only target.
          // This production graph must instead be valid for both desktop and browser.
          config.root = appRoot;
          config.base = "/";
          config.envPrefix = "VITE_";
          config.envDir = appRoot;
          const build = (config.build ??= {});
          build.outDir = resolve(desktopRoot, "out/renderer-graph");
          build.emptyOutDir = true;
          build.target = "baseline-widely-available";
          build.modulePreload = { polyfill: true };
          const output = {
            ...(build.rolldownOptions ?? build.rollupOptions),
            input: { desktop: desktopEntry, web: resolve(appRoot, "web/web.html") },
          };
          build.rolldownOptions = output;
          build.rollupOptions = output;
        },
      },
    ],
    worker: graph.worker,
    build: {
      outDir: "out/renderer-graph",
      assetsInlineLimit: workbenchFontAssetInlineLimit,
      minify: true,
      cssMinify: true,
      // electron-vite sets renderer target to Electron's Chromium version, causing Lightning CSS to
      // fold animation-timeline into the animation shorthand, which Chromium 152 rejects.
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
      rollupOptions: { input: desktopEntry },
    },
  },
});
