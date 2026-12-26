import { chromium, expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";

async function localShortcutJourney(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "邮件", exact: true }).first().click();
  await expect(page.getByTestId("mail-no-accounts")).toBeVisible();
  const trigger = page.getByRole("button", { name: "搜索邮件", exact: true });
  const search = page.getByRole("dialog", { name: "搜索已缓存邮件", exact: true });
  const query = search.getByRole("combobox", { name: "主题、联系人或正文" });
  const globalSearch = page.getByTestId("command-palette");

  for (const key of ["/", "Control+Shift+F", "ControlOrMeta+k"]) {
    await trigger.focus();
    await trigger.press(key);
    await expect(search).toBeVisible();
    await expect(query).toBeFocused();
    await expect(globalSearch).toBeHidden();

    await query.fill("");
    await query.press("/");
    await expect(query).toHaveValue("/");
    await query.press("Control+Shift+F");
    await expect(search).toBeVisible();
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("/");
    await expect(globalSearch).toBeHidden();

    await page.keyboard.press("Escape");
    await expect(search).toBeHidden();
    await expect(trigger).toBeFocused();
  }

  await page.getByRole("button", { name: "邮件设置", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "邮件设置", exact: true });
  await expect(settings).toBeVisible();
  for (const key of ["/", "Control+Shift+F", "ControlOrMeta+k"]) {
    await page.keyboard.press(key);
    await expect(settings).toBeVisible();
    await expect(search).toBeHidden();
    await expect(globalSearch).toBeHidden();
  }
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();

  // A retained Mail tab must not claim the shell key after ordinary navigation.
  await page.getByRole("button", { name: "工作台", exact: true }).first().click();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(globalSearch).toBeVisible();
  await expect(search).toBeHidden();
  await globalSearch.getByRole("combobox").press("Escape");
  await expect(globalSearch).toBeHidden();
}

test("A21 三种邮件搜索快捷键仅归前台并保持输入、对话和全局优先级：实际桌面和独立 Web", async () => {
  test.setTimeout(150_000);
  const desktop = await openApp({}, withPluginChoices({ mail: true }));
  try {
    await desktop.page.setViewportSize({ width: 1280, height: 900 });
    await localShortcutJourney(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A21 快捷键空资料库");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, access.link);
      await localShortcutJourney(web);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
