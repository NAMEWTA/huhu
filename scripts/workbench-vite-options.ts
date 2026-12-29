import linguiMacro from "@lingui/babel-plugin-lingui-macro";
import { lingui } from "@lingui/vite-plugin";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import type { UserConfig } from "vite";
import { okAliases } from "../packages/editor/build/aliases.mjs";
import { editorCatalogKeyspace } from "../packages/editor/build/editor-catalog-keyspace.mjs";
import { mathRendererAssets } from "../packages/editor/build/math-renderer-assets.mjs";
import { offlineEmojiAssets } from "../packages/editor/build/offline-emoji.mjs";
import okScopePlugin from "../packages/editor/build/ok-scope-plugin.mjs";
import { createPdfjsViewerAssetsPlugin } from "./pdfjs-viewer-assets.js";
import workbenchThemeCss from "./workbench-theme-css.mjs";
import { workbenchAccessPreloads } from "./workbench-access-preloads.js";
import { workbenchNotoFonts } from "./workbench-noto-fonts.js";

/** 用调用者提供的仓库根定位配置与依赖，支持 Vite 和 electron-vite 的配置打包。 */
export function workbenchViteOptions(workspaceRoot: string): Pick<UserConfig, "css" | "plugins" | "resolve"> {
  const editorRoot = resolve(workspaceRoot, "packages/editor");
  const configPath = resolve(editorRoot, "lingui.config.ts");
  const catalogs = editorCatalogKeyspace(editorRoot);
  process.env.LINGUI_CONFIG ??= configPath;
  const aliases = okAliases(editorRoot);
  // Only the workbench projection uses the hosted API surface. Independent
  // editor integrations and the upstream test suite still use the full API.
  const api = aliases.find(({ find }) => find.test("@inkeep/open-knowledge-core/schemas/api"));
  if (!api) throw new Error("Missing Open Knowledge API schema entry");
  api.replacement = resolve(editorRoot, "src/host/hosted-api-schemas.ts");
  return {
    // OK 的 Tailwind 产出由 okScopePlugin 限定到 .ok-root 和 vendor.ok-* 子层。
    plugins: [
      react(),
      workbenchAccessPreloads(workspaceRoot),
      workbenchNotoFonts(workspaceRoot),
      mathRendererAssets(editorRoot),
      offlineEmojiAssets(),
      createPdfjsViewerAssetsPlugin(workspaceRoot),
      babel({
        // 除 OK 上游外，宿主的脚注提示和文档加载提示也使用 Lingui 宏。
        include: [
          /(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]vendor[\\/]open-knowledge[\\/][^?]+\.[jt]sx?(?:$|\?)/,
          /(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]rich[\\/](?:OkRoot|RichMarkdownEditor)\.tsx(?:$|\?)/,
        ],
        plugins: [linguiMacro, catalogs.api!.collect],
        presets: [],
      } as never),
      lingui({ configPath }),
      catalogs,
      tailwindcss(),
    ],
    css: { postcss: { plugins: [okScopePlugin(), workbenchThemeCss(workspaceRoot)] } },
    // Only the desktop/dual-web/standalone-web workbench builds use selected-first catalogs.
    // The package import map still supplies complete synchronous English for independent hosts.
    resolve: {
      alias: [
        { find: /^#huhu-editor-locale$/u, replacement: resolve(editorRoot, "src/host/hosted-editor-locale.ts") },
        ...aliases,
      ],
    },
  };
}
