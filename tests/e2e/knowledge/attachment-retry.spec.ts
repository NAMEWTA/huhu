import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

test("B10 解码失败后键盘重读同一图片，原窗可缩放且退出回到原树行", async () => {
  const photo = "B10-重新读取.svg";
  const graphic =
    '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480"><rect width="720" height="480" fill="#264968"/></svg>';
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (root) => writeFileSync(path.join(root, photo), graphic, { flag: "wx" })),
  );
  try {
    await page.setViewportSize({ width: 1280, height: 850 });
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const row = treeItem(page, photo);
    await row.focus();
    let reads = 0;
    await page.route("**/api/v1/call", async (route) => {
      const data = route.request().postDataJSON() as { capability?: string; input?: { path?: string } } | null;
      if (data?.capability !== "vault.readBinary" || data.input?.path !== photo) return route.continue();
      if (++reads !== 1) return route.continue();
      // Only damage the first response. Chromium decodes both the broken bytes and the unmodified retry.
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        response,
        json: { ...body, data: { ...body.data, base64: Buffer.from("<svg").toString("base64") } },
      });
    });
    await row.press("Enter");
    const dialog = page.getByTestId("notes-image-viewer");
    const surface = dialog.getByTestId("notes-image-surface");
    const original = dialog.getByRole("button", { name: "查看原图", exact: true });
    await expect(surface.getByRole("alert")).toContainText("文件已损坏或格式不受支持");
    await expect(original).toBeDisabled();
    const first = await dialog.elementHandle();
    const retry = surface.getByRole("button", { name: "重新读取", exact: true });
    await retry.focus();
    await retry.press("Enter");
    await expect
      .poll(() =>
        surface.getByTestId("file-image").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
      )
      .toEqual([720, 480]);
    expect(reads).toBe(2);
    expect(await first.evaluate((el) => el.isConnected && el.matches("dialog[open]"))).toBe(true);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(surface).toBeFocused();
    await original.click();
    await expect(surface).toHaveAttribute("data-original", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(row).toBeFocused();
    expect(readFileSync(path.join(vault, photo), "utf8")).toBe(graphic);
  } finally {
    await close();
  }
});
