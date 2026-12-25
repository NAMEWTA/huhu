import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("direct Notes stays genuinely editable while a cold source-mode request waits or is cancelled", async ({
  browser,
}) => {
  test.setTimeout(100_000);
  const name = "源码模式首次打开.md";
  const largeName = "直接大文档源码.md";
  const prefix = "大文档源码首次打开";
  const {
    page: desktop,
    vault,
    close,
  } = await openOwnedApp({}, (root) => {
    writeFileSync(path.join(root, name), "真实可编辑正文\n");
    writeFileSync(path.join(root, largeName), prefix + "\n" + "普通段落文字\n".repeat(50_000));
  });
  const context = await browser.newContext({ viewport: { width: 1500, height: 960 } });
  let blocked = 0,
    hold = false;
  let release!: () => void;
  const gate = new Promise<void>((done) => {
    release = done;
  });
  try {
    await expect(desktop.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const { link, origin } = await createWebAccess(desktop, await startLocalHost(desktop), "源码模式首次打开");
    const directUrl = (filename: string) => {
      const url = new URL(link);
      url.pathname = "/notes/" + encodeURIComponent(filename);
      return url.href;
    };
    const page = await context.newPage();
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      // Hold only new first-party JavaScript fetched after the ordinary rich editor is already functional.
      // Match the actual request type instead of assuming a hashed Vite filename or holding saves/IPC.
      if (hold && url.origin === origin && req.resourceType() === "script" && /\.m?js$/u.test(url.pathname)) {
        blocked++;
        await gate;
      }
      await route.continue();
    });
    await page.goto(directUrl(name));
    const editor = page.getByTestId("markdown-editor");
    const rich = editor.locator(".ProseMirror[contenteditable=true]").first();
    const toolbar = page.getByTestId("note-toolbar"),
      sourceTab = toolbar.getByRole("tab", { name: "源码", exact: true });
    const liveTab = toolbar.getByRole("tab", { name: "实时预览", exact: true });
    await expect(rich).toHaveText("真实可编辑正文", { timeout: 40_000 });
    await expect(rich).toBeVisible();
    await rich.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("甲");
    hold = true;
    await sourceTab.click();
    const loading = page.getByText("正在打开源码编辑器，当前视图仍可使用。", { exact: true });
    await expect(loading).toBeVisible();
    await expect.poll(() => blocked).toBeGreaterThan(0);
    await expect(rich).toBeVisible();
    await expect(editor.locator(".cm-content")).toHaveCount(0);
    await rich.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("乙");
    await page
      .getByRole("status")
      .filter({ hasText: "正在打开源码编辑器，当前视图仍可使用。" })
      .getByRole("button", { name: "取消" })
      .click();
    await expect(loading).toBeHidden();
    await expect(rich).toHaveText("真实可编辑正文甲乙");
    await sourceTab.click();
    await expect(loading).toBeVisible();
    hold = false;
    release();
    const source = editor.locator(".cm-content[contenteditable=true]");
    await expect(source).toContainText("真实可编辑正文甲乙");
    await expect(source).toBeVisible();
    await source.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("丙");
    await liveTab.click();
    await expect(rich).toHaveText("真实可编辑正文甲乙丙");
    await expect.poll(() => readFileSync(path.join(vault, name), "utf8")).toContain("真实可编辑正文甲乙丙");
    // No warm JS/module registry: a separate browsing context must enter the actual source
    // control for a large document, not a rich placeholder, and can make a real edit there.
    const fresh = await browser.newContext({ viewport: { width: 1500, height: 960 } });
    try {
      const large = await fresh.newPage();
      await large.goto(directUrl(largeName));
      const cm = large.getByTestId("markdown-editor").locator(".cm-content[contenteditable=true]");
      await expect(cm).toBeVisible({ timeout: 40_000 });
      await expect(cm.locator(".cm-line").first()).toHaveText(prefix);
      await cm.locator(".cm-line").first().click();
      await large.keyboard.press("Home");
      await large.keyboard.insertText("初");
      await expect(cm.locator(".cm-line").first()).toHaveText("初" + prefix);
    } finally {
      await fresh.close();
    }
  } finally {
    hold = false;
    release();
    await context.close().finally(close);
  }
});
