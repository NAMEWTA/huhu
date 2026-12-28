import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem, treeSettled } from "../helpers/tree.js";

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
    await source
      .locator(".cm-line")
      .filter({ hasText: /^真实可编辑正文甲乙$/u })
      .click();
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

type SourceStyleWitness = { code: number; panel: number; input: number; unreadable: number; stylesheetLinks: number };

async function firstSourceStyleWitness(page: Page, arm: boolean): Promise<SourceStyleWitness> {
  return page.evaluate((observe) => {
    const read = () => {
      let code = 0;
      let panel = 0;
      let input = 0;
      let unreadable = 0;
      const links = new Set<string>();
      function walk(rules: CSSRuleList, href: string | null): void {
        for (const rule of Array.from(rules)) {
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText.includes(".cm-ySelectionCaret") &&
            rule.selectorText.includes(".ok-root")
          )
            code++;
          if (rule instanceof CSSStyleRule && rule.selectorText.includes(".source-editor")) {
            const isPanel =
              rule.selectorText.includes(".cm-panel.cm-search") && rule.style.getPropertyValue("display") === "flex";
            const isInput =
              rule.selectorText.includes("input.cm-textfield") && rule.style.getPropertyValue("height") === "32px";
            if (isPanel) panel++;
            if (isInput) input++;
            if ((isPanel || isInput) && href) links.add(href);
          }
          if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules, href);
        }
      }
      const locationUrl = new URL(document.URL);
      const baseUrl = new URL(document.baseURI);
      for (const sheet of Array.from(document.styleSheets)) {
        if (sheet.href) {
          const href = new URL(sheet.href, baseUrl);
          // Electron's huhu-app registered protocol may have a different
          // WHATWG origin string. Use the same scheme/host identity as the
          // existing access-skin and renderer network witnesses.
          if (
            href.protocol !== locationUrl.protocol ||
            href.host !== locationUrl.host ||
            href.username ||
            href.password ||
            href.search ||
            href.hash
          ) {
            unreadable++;
            continue;
          }
        }
        try {
          walk(sheet.cssRules, sheet.href);
        } catch {
          unreadable++;
        }
      }
      return { code, panel, input, unreadable, stylesheetLinks: links.size };
    };
    if (observe) {
      const root = document.querySelector('[data-testid="markdown-editor"]');
      if (!root || root.querySelector(".source-editor .cm-content")) throw new Error("not a cold rich editor");
      document.documentElement.removeAttribute("data-a14-cm-first-css");
      const watcher = new MutationObserver(() => {
        if (!root.querySelector(".source-editor .cm-content[contenteditable=true]")) return;
        document.documentElement.setAttribute("data-a14-cm-first-css", JSON.stringify(read()));
        watcher.disconnect();
      });
      watcher.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["contenteditable"] });
    }
    return read();
  }, arm);
}

test("SourceEditor owns its search-panel stylesheet before the first real source view, in desktop and Web", async ({
  browser,
}) => {
  test.setTimeout(100_000);
  const name = "源码样式首次打开.md";
  const original = "普通富文本文稿";
  const { page: desktop, close } = await openOwnedApp({}, (root) =>
    writeFileSync(path.join(root, name), original + "\n"),
  );
  const context = await browser.newContext({ viewport: { width: 1500, height: 960 } });
  try {
    await expect(desktop.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const { link } = await createWebAccess(desktop, await startLocalHost(desktop), "源码样式首次打开");
    await desktop.getByRole("button", { name: "知识库" }).first().click();
    await treeSettled(desktop);
    await treeItem(desktop, name).click();
    const verify = async (page: Page) => {
      const editor = page.getByTestId("markdown-editor");
      const rich = editor.locator(".ProseMirror[contenteditable=true]").first();
      await expect(rich).toHaveText(original, { timeout: 40_000 });
      const cold = await firstSourceStyleWitness(page, true);
      expect(cold).toEqual({ code: 0, panel: 0, input: 0, unreadable: 0, stylesheetLinks: 0 });
      const toolbar = page.getByTestId("note-toolbar");
      await toolbar.getByRole("tab", { name: "源码", exact: true }).click();
      const cm = editor.locator(".source-editor .cm-content[contenteditable=true]");
      await expect(cm).toContainText(original);
      await expect(cm).toBeVisible();
      await expect.poll(() => page.getAttribute("html", "data-a14-cm-first-css")).not.toBeNull();
      const first = JSON.parse((await page.getAttribute("html", "data-a14-cm-first-css"))!) as SourceStyleWitness;
      expect(first.unreadable).toBe(0);
      expect(first.code).toBe(1);
      expect(first.panel).toBeGreaterThan(0);
      expect(first.input).toBeGreaterThan(0);
      expect(first.stylesheetLinks).toBeGreaterThan(0);
      await cm.click();
      await page.keyboard.press("End");
      await page.keyboard.insertText("甲");
      await expect(cm).toContainText(original + "甲");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(cm).not.toContainText("甲");
      await toolbar.getByRole("tab", { name: "实时预览", exact: true }).click();
      await expect(rich).toHaveText(original);
    };
    await verify(desktop);
    const web = await context.newPage();
    const url = new URL(link);
    url.pathname = "/notes/" + encodeURIComponent(name);
    await web.goto(url.href);
    await verify(web);
  } finally {
    await context.close().finally(close);
  }
});

test("A14 Web retries failed CodeMirror CSS before mounting source and preserves edits made while waiting", async ({
  browser,
}) => {
  test.setTimeout(100_000);
  const name = "源码样式重试.md";
  const desktop = await openOwnedApp({}, (root) => writeFileSync(path.join(root, name), "正文保留\n"));
  const release = Promise.withResolvers<void>();
  let web: Page | undefined;
  let listening = false;
  try {
    await expect(desktop.page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const listener = await startLocalHost(desktop.page);
    listening = true;
    const { link } = await createWebAccess(desktop.page, listener, "源码样式重试");
    const url = new URL(link);
    url.pathname = "/notes/" + encodeURIComponent(name);
    const page = (web = await browser.newPage({ viewport: { width: 1500, height: 960 } }));
    await page.goto(url.href);
    const editor = page.getByTestId("markdown-editor");
    const rich = editor.locator(".ProseMirror[contenteditable=true]").first();
    await expect(rich).toHaveText("正文保留", { timeout: 40_000 });
    expect((await firstSourceStyleWitness(page, true)).code).toBe(0);
    const requests: string[] = [];
    await page.route(/\.css(?:\?.*)?$/u, async (route) => {
      const href = route.request().url();
      if (new URL(href).origin !== url.origin) return route.continue();
      if (requests[0] === href) {
        requests.push(href);
        await release.promise;
        return route.continue();
      }
      const response = await route.fetch({ maxRedirects: 0 });
      if (!response.ok() || !(await response.text()).includes(".cm-ySelectionCaret"))
        return route.fulfill({ response });
      requests.push(href);
      return route.abort("failed");
    });
    await page.getByTestId("note-toolbar").getByRole("tab", { name: "源码", exact: true }).click();
    const failure = page.getByRole("alert").filter({ hasText: "未能加载源码编辑器。当前文档仍可使用。" });
    await expect(failure).toBeVisible();
    expect(requests).toHaveLength(1);
    await expect(editor.locator(".cm-content")).toHaveCount(0);
    await rich.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("甲");
    await failure.getByRole("button", { name: "重试", exact: true }).click();
    await expect.poll(() => requests.length).toBe(2);
    await expect(rich).toHaveText("正文保留甲");
    await expect(editor.locator(".cm-content")).toHaveCount(0);
    release.resolve();
    const source = editor.locator(".source-editor .cm-content[contenteditable=true]");
    await expect(source).toContainText("正文保留甲");
    await expect.poll(() => page.getAttribute("html", "data-a14-cm-first-css")).not.toBeNull();
    const first = JSON.parse((await page.getAttribute("html", "data-a14-cm-first-css"))!) as SourceStyleWitness;
    expect(first.code).toBe(1);
    expect(first.panel).toBeGreaterThan(0);
    expect(requests).toEqual([requests[0], requests[0]]);
    await source.locator(".cm-line").filter({ hasText: "正文保留甲" }).click();
    await page.keyboard.press("End");
    await page.keyboard.insertText("乙");
    await expect.poll(() => readFileSync(path.join(desktop.vault, name), "utf8")).toContain("正文保留甲乙");
  } finally {
    release.resolve();
    try {
      await web?.close();
    } finally {
      try {
        if (listening) await stopLocalHost(desktop.page);
      } finally {
        await desktop.close();
      }
    }
  }
});
