import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const name = "窄栏示例.md";

async function exercise(page: Page, host: string) {
  const bar = page.getByTestId("note-toolbar");
  const select = bar.getByRole("combobox", { name: "编辑模式" });
  const editor = page.getByTestId("markdown-editor");
  await expect(editor.locator(".ProseMirror")).toContainText("示例正文");
  await expect(select).toBeVisible();
  await expect(select).toHaveValue("live");
  const bounds = await select.evaluate(async (control: HTMLSelectElement) => {
    await document.fonts.ready;
    const css = getComputedStyle(control);
    const arrow = getComputedStyle(control, "::picker-icon");
    const px = (value: string) => Number.parseFloat(value) || 0;
    const icon = CSS.supports("appearance", "base-select")
      ? px(arrow.width) + px(arrow.marginInlineEnd) + px(css.columnGap)
      : 0;
    const canvas = document.createElement("canvas").getContext("2d")!;
    canvas.font = css.font || css.fontSize + " " + css.fontFamily;
    const label = Math.max(...Array.from(control.options, (option) => canvas.measureText(option.text).width));
    const toolbar = control.closest<HTMLElement>("[data-testid=note-toolbar]")!;
    const controls = [...toolbar.querySelectorAll<HTMLElement>("button, select")].filter((el) => el.offsetWidth);
    return {
      width: control.offsetWidth,
      height: control.offsetHeight,
      free: control.clientWidth - px(css.paddingInlineStart) - px(css.paddingInlineEnd) - icon,
      label,
      coarse: matchMedia("(pointer: coarse)").matches,
      overflow: toolbar.scrollWidth - toolbar.clientWidth,
      covered: controls.filter((el) => {
        const r = el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).length,
    };
  });
  await test.info().attach(host, { body: JSON.stringify(bounds), contentType: "application/json" });
  expect.soft(bounds.free, host).toBeGreaterThanOrEqual(Math.ceil(bounds.label));
  expect.soft(bounds.width, host).toBeGreaterThanOrEqual(44);
  expect.soft(bounds.height, host).toBeGreaterThanOrEqual(bounds.coarse ? 44 : 28);
  expect.soft(bounds.overflow, host).toBeLessThanOrEqual(1);
  expect.soft(bounds.covered, host).toBe(0);
  if (host === "web-touch-320") {
    expect(bounds.coarse).toBe(true);
    await select.tap();
    await select.getByRole("option", { name: "阅读" }).tap();
    await expect(editor.getByTestId("notes-reading-pane")).toContainText("示例正文");
    await select.tap();
    await select.getByRole("option", { name: "预览" }).tap();
    await expect(editor.locator(".ProseMirror")).toBeEditable();
  }
  for (const [key, mode, label] of [
    ["ArrowDown", "preview", "阅读"],
    ["ArrowDown", "source", "源码"],
    ["Home", "live", "实时预览"],
  ] as const) {
    await select.press("Space");
    await page.keyboard.press(key);
    await page.keyboard.press("Enter");
    await expect(select).toHaveValue(mode);
    await expect(select).toHaveAttribute("title", label);
    await expect(editor).toHaveAttribute("data-editor-mode", mode);
    const body =
      mode === "preview"
        ? editor.getByTestId("notes-reading-pane")
        : editor.locator(mode === "source" ? ".source-editor .cm-content" : ".ProseMirror");
    await expect(body).toBeVisible();
    await expect(body).toContainText("示例正文");
  }
  await expect(editor.locator(".ProseMirror")).toContainText("示例正文");
}

test("A16 窄屏笔记的模式名与箭头不重叠，键盘可在三种模式间切换", async ({ browser }) => {
  test.setTimeout(100_000);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => writeFileSync(join(vault, name), "示例正文\n")),
  );
  let web: Page | undefined;
  let serving = false;
  await withFixtureCleanup(async () => {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    serving = true;
    const access = await createWebAccess(desktop.page, listener, "窄屏模式");
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, name).click();
    await expect(desktop.page.getByTestId("note-toolbar")).toBeVisible();
    const window = await desktop.app.browserWindow(desktop.page);
    await window.evaluate((win) => {
      win.setMinimumSize(1, 1);
      win.setContentSize(300, 800);
    });
    await expect.poll(() => desktop.page.evaluate(() => innerWidth)).toBe(300);
    await exercise(desktop.page, "desktop-300");
    web = await browser.newPage({ viewport: { width: 320, height: 740 }, hasTouch: true });
    const url = new URL(access.link);
    url.pathname = "/notes/" + encodeURIComponent(name);
    await web.goto(url.href);
    await exercise(web, "web-touch-320");
  }, [
    ["关闭测试页", () => web?.close()],
    ["停止临时服务", () => (serving ? stopLocalHost(desktop.page) : undefined)],
    ["关闭测试桌面", () => desktop.close()],
  ]);
});
