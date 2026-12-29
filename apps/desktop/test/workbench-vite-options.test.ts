import { loadConfigFromFile as loadElectronConfig } from "electron-vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadConfigFromFile as loadWebConfig, type ConfigEnv } from "vite";
import { expect, test, vi } from "vitest";
import { okAliases } from "../../../packages/editor/build/aliases.mjs";
import type { workbenchViteOptions } from "../../../scripts/workbench-vite-options.js";

const desktopRoot = resolve(import.meta.dirname, "..");
const editorRoot = resolve(desktopRoot, "../../packages/editor");
const webRoot = resolve(desktopRoot, "../web");
const production: ConfigEnv = { command: "build", mode: "production" };

async function expectSharedOptions(config: ReturnType<typeof workbenchViteOptions>) {
  const aliases = okAliases(editorRoot);
  const api = aliases.find(({ find }) => find.test("@inkeep/open-knowledge-core/schemas/api"));
  if (!api) throw new Error("缺少编辑器 API 入口");
  expect(api.replacement).toBe(resolve(editorRoot, "src/vendor/open-knowledge/core/src/schemas/api/index.ts"));
  api.replacement = resolve(editorRoot, "src/host/hosted-api-schemas.ts");
  expect(config.resolve?.alias).toEqual([
    { find: /^#huhu-editor-locale$/u, replacement: resolve(editorRoot, "src/host/hosted-editor-locale.ts") },
    ...aliases,
  ]);
  expect(config.css?.postcss).toMatchObject({
    plugins: [
      expect.objectContaining({ postcssPlugin: "huhu-ok-scope" }),
      expect.objectContaining({ postcssPlugin: "huhu-compact-generated-theme" }),
    ],
  });
  const plugins = (await Promise.all(config.plugins ?? [])).flat();
  expect(plugins).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: "huhu-offline-emoji", generateBundle: expect.any(Function) }),
      expect.objectContaining({ name: "pdfjs-viewer-assets", writeBundle: expect.any(Function) }),
      expect.objectContaining({ name: "@rolldown/plugin-babel" }),
      expect.objectContaining({ name: "vite:react-babel" }),
      expect.objectContaining({ name: "vite-plugin-lingui-load-catalog" }),
      expect.objectContaining({ name: "huhu-editor-catalog-keyspace" }),
      expect.objectContaining({ name: "@tailwindcss/vite:scan" }),
    ]),
  );
  expect(process.env.LINGUI_CONFIG).toBe(resolve(editorRoot, "lingui.config.ts"));
}

test("Vite 和 electron-vite 从仓库根加载同一套编辑器与本地资源规则", async () => {
  vi.stubEnv("LINGUI_CONFIG", undefined);
  try {
    const web = await loadWebConfig(production, resolve(webRoot, "vite.config.ts"), webRoot);
    if (!web) throw new Error("Web 构建配置未加载");
    await expectSharedOptions(web.config);
    expect(web.config.root).toBe(webRoot);
    expect(resolve(webRoot, web.config.build!.outDir!)).toBe(resolve(webRoot, "out/renderer-graph"));
    const webHtml = readFileSync(resolve(webRoot, "web.html"), "utf8");
    expect(webHtml).toContain('src="./src/main.tsx"');
    expect(webHtml).toContain("@layer theme, tokens, base, vendor, components, shell, modules;");
    expect(webHtml).toMatch(/\bframe-src 'self'(?:;|")/);
    expect(webHtml).toMatch(/\bconnect-src 'self'(?:;|")/);

    delete process.env.LINGUI_CONFIG;
    const electron = await loadElectronConfig(production, resolve(desktopRoot, "electron.vite.config.ts"), desktopRoot);
    if (!electron.config.renderer) throw new Error("桌面渲染构建配置未加载");
    await expectSharedOptions(electron.config.renderer);
    const desktopHtml = readFileSync(resolve(desktopRoot, "src/renderer/desktop.html"), "utf8");
    expect(desktopHtml).toContain("<!-- huhu-first-paint -->");
    expect(webHtml).toContain("<!-- huhu-first-paint -->");
    expect(desktopHtml).toMatch(/\bframe-src huhu-preview:(?:;|")/);
  } finally {
    vi.unstubAllEnvs();
  }
});
