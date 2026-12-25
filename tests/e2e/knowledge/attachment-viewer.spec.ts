import { chromium, expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const photo = "B10-合成图.svg";
const script = "B10-只定位.cmd";
const note = "B10-原文.md";
const zip = "B10-空归档.zip";
const noteText =
  "# B10 原文\n\n" +
  Array.from({ length: 48 }, (_, i) => "保留原文位置 " + i + "。").join("\n\n") +
  "\n\n![静态原图](/" +
  photo +
  ")\n";
const zipBytes = Buffer.from("504b0506000000000000000000000000000000000000", "hex");
const graphic =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#173644"/><circle cx="600" cy="450" r="180" fill="#c5aa66"/></svg>';
const scriptText = "rem B10 synthetic text; this fixture is not executed\r\n";
function prepare(vault: string) {
  writeFileSync(path.join(vault, photo), graphic, { flag: "wx" });
  writeFileSync(path.join(vault, script), scriptText, { flag: "wx" });
  writeFileSync(path.join(vault, note), noteText, { flag: "wx" });
  writeFileSync(path.join(vault, zip), zipBytes, { flag: "wx" });
}
async function enter(page: Page) {
  await engineReady(page);
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(treeItem(page, photo)).toBeVisible();
}
async function viewer(page: Page, resize: (w: number, h: number) => Promise<void>) {
  const row = treeItem(page, photo),
    dialog = page.getByTestId("notes-image-viewer"),
    surface = dialog.getByTestId("notes-image-surface"),
    aside = dialog.getByTestId("notes-image-aside"),
    info = dialog.getByTestId("notes-image-info");
  await row.focus();
  await row.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect
    .poll(() =>
      dialog.getByTestId("file-image").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1200, 900]);
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText(photo);
  await expect(info).toContainText("1,200 × 900 px");
  const imageBounds = await surface.boundingBox(),
    detailsBounds = await aside.boundingBox();
  expect(detailsBounds!.x).toBeGreaterThanOrEqual(imageBounds!.x + imageBounds!.width - 1);
  await expect(surface).toHaveJSProperty("scrollLeft", 0);
  await dialog.getByRole("button", { name: "查看原图", exact: true }).click();
  await expect(surface).toHaveAttribute("data-original", "true");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect.poll(() => surface.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "适应窗口", exact: true }).click();
  await expect(surface).not.toHaveAttribute("data-original", /.*/);
  await resize(390, 640);
  await expect(info).not.toHaveAttribute("open", /.*/);
  await info.locator("summary").click();
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText("1,200 × 900 px");
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await resize(1280, 850);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(row).toBeFocused();
  // The current file remains the selected tab: clicking that exact row again is a real new open intent.
  await row.press("Enter");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "返回图片目录", exact: true }).click();
  const thumb = page.locator('[data-image-tile][data-image-path="' + photo + '"]');
  await expect(thumb).toBeFocused();
  await thumb.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(thumb).toBeFocused();
}
async function documentViewer(page: Page) {
  await treeItem(page, note).click();
  const doc = page.getByTestId("note-document"),
    rich = doc.getByTestId("markdown-editor").locator(".ProseMirror");
  const image = rich.getByTestId("image-slot").locator("img");
  await expect(image).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1200);
  const savedDom = await rich.elementHandle();
  const savedImage = await image.boundingBox();
  const tabs = page.getByTestId("document-tabs");
  const count = await tabs.getByRole("tab").count();
  await image.click({ button: "right" });
  await page
    .getByRole("menu", { name: "资源操作：" + photo })
    .getByRole("menuitem", { name: "打开", exact: true })
    .click();
  const dialog = page.getByTestId("notes-image-viewer");
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => dialog.getByTestId("file-image").evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(1200);
  await expect(tabs.getByRole("tab")).toHaveCount(count);
  await expect(tabs.getByRole("tab", { name: "B10-原文", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  expect(await savedDom!.evaluate((el) => el.isConnected)).toBe(true);
  const reopened = await image.boundingBox();
  expect(Math.abs(reopened!.y - savedImage!.y)).toBeLessThanOrEqual(2);
  await expect(rich).toBeFocused();
  // The same actual link opens again, without changing document/scroll/draft or adding a tab.
  await image.click({ button: "right" });
  await page
    .getByRole("menu", { name: "资源操作：" + photo })
    .getByRole("menuitem", { name: "打开", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await expect(tabs.getByRole("tab")).toHaveCount(count);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(rich).toBeFocused();
  expect(await savedDom!.evaluate((el) => el.isConnected)).toBe(true);
  await savedDom!.dispose();
}
test("B10 照片信息侧栏与脚本定位，真实桌面和独立 Web 只用合成静态文件", async () => {
  test.setTimeout(150_000);
  const desktop = await openApp({}, withPluginChoices({ notes: true }, prepare));
  try {
    const resize = async (width: number, height: number) => {
      await desktop.app.evaluate(
        ({ BrowserWindow }, [width, height]) => {
          const win = BrowserWindow.getAllWindows()[0]!;
          win.setMinimumSize(320, 500);
          win.setContentSize(width, height);
        },
        [width, height] as const,
      );
      await expect.poll(() => desktop.page.evaluate(() => innerWidth)).toBe(width);
    };
    await resize(1280, 850);
    await enter(desktop.page);
    await viewer(desktop.page, resize);
    await documentViewer(desktop.page);
    // Keep the real renderer→preload→native host path, but never open or execute the ordinary .cmd fixture.
    await desktop.app.evaluate(({ shell }) => {
      const events: string[] = [];
      Object.assign(globalThis, { __b10HostActions: events });
      shell.showItemInFolder = (target) => {
        events.push("reveal:" + target.split(/[\\/]/).at(-1));
      };
      shell.openPath = async (target) => {
        events.push("open:" + target.split(/[\\/]/).at(-1));
        return "B10 fixture does not open external applications";
      };
    });
    await treeItem(desktop.page, script).click();
    const center = desktop.page.getByTestId("file-unknown");
    await expect(center).toBeVisible();
    await expect(center).toContainText(script);
    const action = center.getByRole("button", { name: "在系统文件管理器中显示", exact: true });
    await expect(action).toHaveCount(1);
    await expect(
      desktop.page.locator(
        '[data-testid="file-toolbar"] [data-testid="file-open-external"], [data-testid="file-size-footer"]',
      ),
    ).toHaveCount(0);
    await action.click();
    await expect
      .poll(() =>
        desktop.app.evaluate(() => (globalThis as typeof globalThis & { __b10HostActions: string[] }).__b10HostActions),
      )
      .toEqual(["reveal:" + script]);
    await treeItem(desktop.page, zip).click();
    const archive = desktop.page.getByTestId("file-unknown");
    await expect(archive.getByRole("button", { name: "用系统应用打开", exact: true })).toHaveCount(1);
    await archive.getByRole("button", { name: "用系统应用打开", exact: true }).click();
    await expect
      .poll(() =>
        desktop.app.evaluate(() => (globalThis as typeof globalThis & { __b10HostActions: string[] }).__b10HostActions),
      )
      .toEqual(["reveal:" + script, "open:" + zip]);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "B10 静态图片夹具");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, access.link);
      await enter(web);
      await viewer(web, (width, height) => web.setViewportSize({ width, height }));
      await documentViewer(web);
      await treeItem(web, script).click();
      const empty = web.getByTestId("file-unknown");
      await expect(empty).toBeVisible();
      await expect(empty.getByRole("button", { name: "复制相对路径", exact: true })).toBeVisible();
      await expect(web.getByTestId("file-open-external")).toHaveCount(0);
    } finally {
      await browser.close();
    }
    expect(readFileSync(path.join(desktop.vault, photo), "utf8")).toBe(graphic);
    expect(readFileSync(path.join(desktop.vault, script), "utf8")).toBe(scriptText);
    expect(readFileSync(path.join(desktop.vault, note), "utf8")).toBe(noteText);
    expect(readFileSync(path.join(desktop.vault, zip))).toEqual(zipBytes);
  } finally {
    await desktop.close();
  }
});
