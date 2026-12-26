import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const note = "知识样式.md";

async function retry(page: Page, access: string, first: "memory" | "wiki") {
  const url = new URL(access);
  url.pathname = "/notes/" + encodeURIComponent(note);
  await page.goto(url.href);
  const root = page.getByTestId("notes-module");
  const editor = root.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
  await expect(editor).toContainText("保留正文", { timeout: 40_000 });
  const tabs = root.getByRole("tablist", { name: "知识库视图" });
  const wiki = tabs.getByRole("tab", { name: /Wiki/ });
  const memory = tabs.getByRole("tab", { name: /记忆/ });
  const panels = root.locator(".notes-kn-wiki, .notes-knowledge-memory");
  const probe = await root.evaluateHandle((element) => {
    const mounted = new Map<string, string>();
    const observer = new MutationObserver(() => {
      for (const selector of [".notes-kn-wiki", ".notes-knowledge-memory"]) {
        const panel = element.querySelector(selector);
        if (!panel || mounted.has(selector)) continue;
        const css = getComputedStyle(panel);
        mounted.set(selector, [css.display, css.flexDirection, css.containerType].join("/"));
      }
    });
    observer.observe(element, { childList: true, subtree: true });
    return { mounted, observer };
  });
  const release = Promise.withResolvers<void>();
  const attempts: string[] = [];
  let skin = "";
  try {
    await page.route(/\.css(?:\?.*)?$/, async (route) => {
      const href = route.request().url();
      if (new URL(href).origin !== url.origin) return route.continue();
      if (href === skin) {
        attempts.push(href);
        await release.promise;
        return route.continue();
      }
      const response = await route.fetch({ maxRedirects: 0 });
      const css = await response.text();
      if (!response.ok() || !css.includes(".notes-kn-wiki-layout") || !css.includes(".notes-kn-source-memories"))
        return route.fulfill({ response });
      skin = href;
      attempts.push(href);
      return route.abort("failed");
    });
    await (first === "memory" ? memory : wiki).click();
    await expect(root.getByRole("alert").filter({ hasText: /样式|preload CSS/i })).toBeVisible();
    expect(attempts).toEqual([skin]);
    await expect(root).toHaveAttribute("data-knowledge-view", "files");
    await expect(editor).toBeEditable();
    await expect(panels).toHaveCount(0);

    // Retry the nested Memory import, or enter Memory after Wiki failed in this same document.
    await memory.click();
    await expect.poll(() => attempts.length).toBe(2);
    await expect(root).toHaveAttribute("data-knowledge-view", "files");
    await expect(editor).toBeEditable();
    await expect(panels).toHaveCount(0);
    expect(await probe.evaluate(({ mounted }) => mounted.size)).toBe(0);
    release.resolve();
    await expect(root.getByTestId("knowledge-memory")).toBeVisible();
    await expect(root).toHaveAttribute("data-knowledge-view", "memory");
    await wiki.click();
    await expect(root.locator(".notes-kn-wiki")).toBeVisible();
    await expect(root).toHaveAttribute("data-knowledge-view", "wiki");
    expect(await probe.evaluate(({ mounted }) => Object.fromEntries(mounted))).toEqual({
      ".notes-knowledge-memory": "flex/column/inline-size",
      ".notes-kn-wiki": "flex/column/inline-size",
    });
    expect(attempts).toEqual([skin, skin]);
    expect(
      await page.evaluate(
        (href) => [...document.styleSheets].filter((sheet) => sheet.href === href && !sheet.disabled).length,
        skin,
      ),
    ).toBe(1);
    await root.getByRole("button", { name: "返回文档" }).click();
    await expect(editor).toContainText("保留正文");
  } finally {
    release.resolve();
    await probe.evaluate(({ observer }) => observer.disconnect());
  }
}

test("A14 Web 知识面板共享样式首开失败，记忆原页重试和 Wiki 跨页恢复均先应用样式再挂载", async ({ browser }) => {
  test.setTimeout(150_000);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => writeFileSync(path.join(vault, note), "# 保留正文\n")),
  );
  try {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    try {
      for (const first of ["memory", "wiki"] as const) {
        const access = await createWebAccess(desktop.page, listener, "知识样式 " + first);
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
        try {
          await retry(page, access.link, first);
        } finally {
          await page.close();
        }
      }
    } finally {
      await stopLocalHost(desktop.page);
    }
  } finally {
    await desktop.close();
  }
});
