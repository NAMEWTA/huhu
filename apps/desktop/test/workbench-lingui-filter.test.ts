import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BuildEnvironment, resolveConfig } from "vite";
import { expect, test } from "vitest";
import desktop from "../electron.vite.config.js";

const root = resolve(import.meta.dirname, "../../..");
const vendor = "packages/editor/src/vendor/open-knowledge/app/src";
const macroFiles = [
  `${vendor}/comments/store.ts`,
  `${vendor}/comments/CommentBubbleButton.tsx`,
  "packages/editor/src/rich/OkRoot.tsx",
  "packages/editor/src/rich/RichMarkdownEditor.tsx",
];

test("桌面渲染器生产构建压缩 JS 和 CSS", () => {
  expect(desktop.renderer?.build).toMatchObject({ minify: true, cssMinify: true });
});

test("工作台只对 OK 源码和两个宿主宏入口执行 Lingui 转换", async () => {
  const config = await resolveConfig({ configFile: false, plugins: desktop.renderer?.plugins ?? [] }, "build");
  const environment = new BuildEnvironment("client", config);
  const babel = config.plugins.find((plugin) => plugin.name === "@rolldown/plugin-babel");
  if (!babel || typeof babel.transform !== "object") throw new Error("未加载 Babel 转换钩子");
  await babel.applyToEnvironment?.(environment);
  const { filter, handler } = babel.transform;
  if (!filter?.id || typeof filter.id !== "object" || !("include" in filter.id))
    throw new Error("未配置 Lingui 文件过滤");
  const { include } = filter.id as { include: RegExp[] };
  const matches = (id: string) => include.some((pattern) => pattern.test(id));
  const transform = (id: string) => handler.call({ environment } as never, readFileSync(id, "utf8"), id);
  for (const path of macroFiles) {
    expect(matches("/repo/" + path), path).toBe(true);
    expect(matches("D:\\repo\\" + path.replaceAll("/", "\\") + "?v=1"), path).toBe(true);
    const result = await transform(resolve(root, path));
    if (!result || typeof result !== "object") throw new Error("未转换宏文件 " + path);
    expect(result.code, path).toContain("@lingui/");
    expect(result.code, path).not.toMatch(/@lingui\/(?:core|react)\/macro/);
  }
  for (const path of [
    "apps/web/src/main.tsx",
    "packages/editor/src/rich/EditorAssetMenu.tsx",
    "packages/editor/src/rich/OkRoot.test.tsx",
    "packages/editor/src/vendor/open-knowledge-copy/app/src/index.ts",
    "packages/editor/test/host-feedback.test.tsx",
    `${vendor}/globals.css`,
    `${vendor}/locales/zh-Hans/messages.po`,
  ]) {
    expect(matches("/repo/" + path), path).toBe(false);
    expect(matches("D:\\repo\\" + path.replaceAll("/", "\\")), path).toBe(false);
  }
  expect(await transform(resolve(root, "packages/editor/src/rich/EditorAssetMenu.tsx"))).toBeUndefined();
});
