import { loadConfigFromFile as loadElectronConfig } from "electron-vite";
import { resolve } from "node:path";
import { loadConfigFromFile as loadWebConfig, type ConfigEnv } from "vite";
import { expect, test, vi } from "vitest";
import { okAliases } from "../../../packages/editor/build/aliases.mjs";
import type { workbenchViteOptions } from "../../../scripts/workbench-vite-options.js";

const desktopRoot = resolve(import.meta.dirname, "..");
const editorRoot = resolve(desktopRoot, "../../packages/editor");
const production: ConfigEnv = { command: "build", mode: "production" };

async function expectSharedOptions(config: ReturnType<typeof workbenchViteOptions>) {
  expect(config.resolve?.alias).toEqual(okAliases(editorRoot));
  expect(config.css?.postcss).toMatchObject({ plugins: [expect.objectContaining({ postcssPlugin: "huhu-ok-scope" })] });
  const plugins = (await Promise.all(config.plugins ?? [])).flat();
  expect(plugins).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: "huhu-offline-emoji", generateBundle: expect.any(Function) }),
      expect.objectContaining({ name: "pdfjs-viewer-assets", writeBundle: expect.any(Function) }),
      expect.objectContaining({ name: "@rolldown/plugin-babel" }),
      expect.objectContaining({ name: "vite:react-babel" }),
      expect.objectContaining({ name: "vite-plugin-lingui-load-catalog" }),
      expect.objectContaining({ name: "@tailwindcss/vite:scan" }),
    ]),
  );
  expect(process.env.LINGUI_CONFIG).toBe(resolve(editorRoot, "lingui.config.ts"));
}

test("Vite 和 electron-vite 从仓库根加载同一套编辑器与本地资源规则", async () => {
  vi.stubEnv("LINGUI_CONFIG", undefined);
  try {
    const web = await loadWebConfig(production, resolve(desktopRoot, "vite.config.ts"), desktopRoot);
    if (!web) throw new Error("Web 构建配置未加载");
    await expectSharedOptions(web.config);

    delete process.env.LINGUI_CONFIG;
    const electron = await loadElectronConfig(production, resolve(desktopRoot, "electron.vite.config.ts"), desktopRoot);
    if (!electron.config.renderer) throw new Error("桌面渲染构建配置未加载");
    await expectSharedOptions(electron.config.renderer);
  } finally {
    vi.unstubAllEnvs();
  }
});
