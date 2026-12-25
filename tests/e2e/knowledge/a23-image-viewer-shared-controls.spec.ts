import { chromium, expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

// Same fixed synthetic picture geometry as the original B10 fixture, in a separate A23 Vault.
const photo = "A23-合成图.svg";
const graphic =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#173644"/><circle cx="600" cy="450" r="180" fill="#c5aa66"/></svg>';
const prepare = (vault: string) => writeFileSync(path.join(vault, photo), graphic, { flag: "wx" });

async function verifySharedImageViewer(page: Page, resize: (width: number, height: number) => Promise<unknown>) {
  await resize(1280, 850);
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1280);
  await engineReady(page);
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  const row = treeItem(page, photo);
  await expect(row).toBeVisible();
  await row.focus();
  await row.press("Enter");
  const dialog = page.getByTestId("notes-image-viewer");
  const surface = dialog.getByTestId("notes-image-surface");
  const info = dialog.getByTestId("notes-image-info");
  const summary = info.locator("summary");
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(dialog.getByTestId("file-image")).toHaveAttribute("alt", photo);
  await expect
    .poll(() =>
      dialog.getByTestId("file-image").evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
    )
    .toEqual([1200, 900]);
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText(photo);
  await expect(info).toContainText("1,200 × 900 px");
  await expect(dialog).toHaveAttribute("data-dialog-layout", "media-viewer");
  const body = dialog.locator(":scope > .hu-modal-body");
  await expect(body).toHaveCSS("padding", "0px");
  await expect(body).toHaveCSS("overflow", "hidden");
  await expect(surface).toBeFocused();
  await expect(surface).toHaveCSS("outline-style", "solid");
  await expect(surface).toHaveCSS("outline-offset", "-2px");
  await expect(summary).toHaveClass("hu-disclosure-summary");

  // Compact native disclosure: actual pointer open, actual keyboard close/reopen, visible details and focus.
  await resize(390, 640);
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(390);
  await expect(info).not.toHaveAttribute("open", /.*/);
  await summary.click();
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText("1,200 × 900 px");
  await summary.press("Enter");
  await expect(info).not.toHaveAttribute("open", /.*/);
  await summary.press("Enter");
  await expect(info).toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  await expect(info).toContainText("1,200 × 900 px");
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(page.locator("dialog[open]")).toHaveCount(1);

  // The shared media layout must retain the ordinary return-focus behavior.
  await resize(1280, 850);
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1280);
  await expect(row).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(row).toBeFocused();
}

test("A23 共享图片Dialog布局、焦点和原生Summary：独立桌面旅程", async () => {
  test.setTimeout(90_000);
  const desktop = await openOwnedApp({}, withPluginChoices({ notes: true }, prepare));
  try {
    const resize = async (width: number, height: number) =>
      desktop.app.evaluate(
        ({ BrowserWindow }, [width, height]) => {
          const win = BrowserWindow.getAllWindows()[0]!;
          win.setMinimumSize(320, 500);
          win.setContentSize(width, height);
        },
        [width, height] as const,
      );
    await verifySharedImageViewer(desktop.page, resize);
    expect(readFileSync(path.join(desktop.vault, photo), "utf8")).toBe(graphic);
  } finally {
    await desktop.close();
  }
});

test("A23 共享图片Dialog布局、焦点和原生Summary：独立 Web 旅程", async () => {
  test.setTimeout(90_000);
  const desktop = await openOwnedApp({}, withPluginChoices({ notes: true }, prepare));
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A23 共享图片样式夹具");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, access.link);
      await verifySharedImageViewer(web, (width, height) => web.setViewportSize({ width, height }));
    } finally {
      await browser.close();
    }
    expect(readFileSync(path.join(desktop.vault, photo), "utf8")).toBe(graphic);
  } finally {
    await desktop.close();
  }
});
