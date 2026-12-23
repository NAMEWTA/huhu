import { builtinPluginMeta } from "../../packages/contracts/src/builtin-plugin-meta.js";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";
import { workbenchViteOptions } from "../../scripts/workbench-vite-options.js";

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
        input: { index: "src/main/index.ts", engine: "../engine/src/main.ts", serve: "../engine/src/serve.ts" },
        // 原生模块和协议库由桌面运行时加载，工作区源码编入各自入口。
        external: [
          "electron",
          "@napi-rs/keyring",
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
    ...workbenchViteOptions(resolve(import.meta.dirname, "../..")),
    root: "src/renderer",
    build: {
      outDir: "out/renderer",
      minify: true,
      cssMinify: true,
      // electron-vite sets renderer target to Electron's Chromium version, causing Lightning CSS to
      // fold animation-timeline into the animation shorthand, which Chromium 152 rejects.
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4"],
      rollupOptions: { input: "src/renderer/index.html" },
    },
  },
});
