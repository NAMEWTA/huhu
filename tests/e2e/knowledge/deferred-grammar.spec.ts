import { chromium, expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { observeRendererNetwork, type RendererNetwork } from "../helpers/renderer-network-ledger.js";
import { engineReady } from "./session-slow-bridge.js";

const plain = "正文验证.md";
const named = "语言验证.md";
const source = "示例\n\n```js\nconst count = 3;\n```\n";
const keyword = ".ok-codeblock code .hljs-keyword";

test.use({ trace: "off", video: "off", screenshot: "off" });
test("A14 独立桌面与 Web 普通文稿不取语法包，首次有语言的代码块着色并保留原文", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await openOwnedApp({}, (root) => {
    writeFileSync(path.join(root, plain), "普通正文\n");
    writeFileSync(path.join(root, named), source);
  });
  async function exercise(host: Page, network: RendererNetwork) {
    await host.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(host);
    const editor = host.getByTestId("markdown-editor").locator(".ProseMirror");
    const requests = async () => {
      const { responses } = await network.snapshot();
      return [...responses].reduce(
        (total, [name, count]) => total + (/\/code-block-[\w-]+\.js$/.test(name) ? count : 0),
        0,
      );
    };
    await treeItem(host, plain).click();
    await expect(editor).toHaveText("普通正文", { timeout: 30_000 });
    expect(await requests()).toBe(0);
    await treeItem(host, named).click();
    await expect(editor.locator(keyword)).toHaveText("const", { timeout: 20_000 });
    expect(await requests()).toBe(1);
    await treeItem(host, plain).click();
    await expect(editor).toHaveText("普通正文");
    await treeItem(host, named).click();
    await expect(editor.locator(keyword)).toHaveText("const");
    expect(await requests()).toBe(1);
    expect(readFileSync(path.join(vault, named), "utf8")).toBe(source);
  }
  try {
    const desktop = observeRendererNetwork(page.context(), "desktop", "huhu-app://workbench");
    await desktop.seed(page);
    await engineReady(page);
    await exercise(page, desktop);
    const access = await createWebAccess(page, await startLocalHost(page), "语法验证");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage();
      const remote = observeRendererNetwork(web.context(), "web", access.origin);
      await remote.seed(web);
      await connectWebWorkbench(web, access.link);
      await exercise(web, remote);
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
