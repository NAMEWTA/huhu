import { expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test("U03 快捷操作归焦、捕获草稿及编辑模式互斥", async () => {
  const desktop = await openApp({}, withPluginChoices({ inbox: true, tasks: true }));
  const { page } = desktop;
  try {
    await engineReady(page);
    const trigger = page.getByTestId("home-quick");
    const menu = page.getByRole("menu", { name: "快捷操作" });
    await trigger.click();
    await expect(menu.getByRole("menuitem", { name: "快速捕获" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "新建任务" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await menu.getByRole("menuitem", { name: "快速捕获" }).click();
    const field = page.getByRole("textbox", { name: "快速捕获内容" });
    await field.fill("U03 未提交");
    await field.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Control+Shift+n");
    await expect(field).toHaveValue("U03 未提交");
    await field.press("Escape");
    await page.getByTestId("home-customize").click();
    await expect(trigger).toHaveCount(0);
    await expect(page.getByTestId("home-dashboard-save")).toBeDisabled();
    await page.getByRole("button", { name: "取消编辑", exact: true }).click();
    await expect(trigger).toBeVisible();
  } finally {
    await desktop.close();
  }
});
