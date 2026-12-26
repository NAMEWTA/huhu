import { chromium, expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { engineReady, call } from "../knowledge/session-slow-bridge.js";
import { browserBinary } from "../ssh/workbench.js";

test.use({ trace: "off", video: "off", screenshot: "off" });
const note = "山雀调查";
const tag = "生境";
const task = "复核样方";
const fixture = () =>
  openApp(
    {},
    withPluginChoices({ notes: true, tasks: true }, (vault) => {
      writeFileSync(join(vault, note + ".md"), "---\ntags: [生境]\n---\n# 山雀调查\n\n松林北侧的巢箱\n");
      writeFileSync(join(vault, "其他样本.md"), "---\ntags: [其他]\n---\n# 其他样本\n");
    }),
  );

async function exercise(page: Page, narrow: boolean, taskId: string) {
  const toggle = page.getByTestId("search-toggle");
  const dialog = page.getByTestId("palette-dialog");
  const field = dialog.getByRole("combobox", { name: "搜索模块、命令和内容" });
  const rows = dialog.getByTestId("palette-item");
  const open = async () => {
    if (narrow) await toggle.tap();
    else await toggle.click();
    await expect(field).toBeFocused();
    expect(await dialog.evaluate((d) => d.matches(":modal"))).toBe(true);
  };
  await open();
  await expect(dialog).toHaveCSS("display", "flex");
  await expect
    .poll(async () =>
      dialog.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          rect.width <= 640 &&
          Math.abs(rect.x + rect.width / 2 - innerWidth / 2) <= 1
        );
      }),
    )
    .toBe(true);
  await field.fill(">");
  await expect(rows.first()).toBeVisible();
  await expect(dialog.locator('[data-testid="palette-item"]:not([data-group="command"])')).toHaveCount(0);
  if (narrow) {
    await page.setViewportSize({ width: 375, height: 395 });
    await expect
      .poll(async () =>
        dialog.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          const input = node.querySelector("input")!.getBoundingClientRect();
          return (
            rect.top >= 0 &&
            rect.bottom <= innerHeight &&
            input.y >= 0 &&
            input.bottom <= innerHeight &&
            node.scrollWidth <= node.clientWidth
          );
        }),
      )
      .toBe(true);
    await field.press("End");
    await expect(rows.last()).toHaveAttribute("aria-selected", "true");
    await expect(rows.last()).toBeInViewport();
    await page.setViewportSize({ width: 375, height: 800 });
  }
  await field.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(toggle).toBeFocused();

  await open();
  await field.fill("#" + tag);
  await expect(rows.first()).toContainText("#" + tag);
  await field.press("Enter");
  await expect(dialog).toHaveCount(0);
  const tags = page.getByRole("group", { name: "按标签筛选文件" });
  await expect(tags.getByRole("button", { name: tag, exact: true })).toHaveAttribute("aria-pressed", "true");
  const notes = page.locator('[data-testid="note-item"]:visible,[data-testid="file-item"]:visible');
  await expect(notes.filter({ hasText: note })).toBeVisible();
  await expect(notes.filter({ hasText: "其他样本" })).toHaveCount(0);
  if (narrow) {
    await page.keyboard.press("Escape");
    await expect(tags).toBeHidden();
  }

  await open();
  await field.fill("@山");
  await expect(rows.first()).toContainText(note);
  await field.press("Enter");
  await expect(page.getByTestId("markdown-editor").locator(".ProseMirror:visible").first()).toContainText(
    "松林北侧的巢箱",
  );
  await open();
  await field.fill("@");
  await expect(rows.first()).toContainText(note);
  await field.fill(":" + task);
  await expect(rows.first()).toContainText(task);
  await field.press("Enter");
  await expect(dialog).toHaveCount(0);
  const detail = page.getByTestId("task-detail");
  await expect(detail).toHaveAttribute("data-detail-task-id", taskId);
  await expect(detail.getByTestId("detail-title")).toHaveValue(task);
}
for (const narrow of [false, true]) {
  test("Q2-A 命令面板通过真实标签、最近访问及待办定位 · " + (narrow ? "375px 触控 Web" : "桌面"), async () => {
    const app = await fixture();
    try {
      await engineReady(app.page);
      const { id } = await call<{ id: string }>(app.page, "tasks.create", { title: task });
      if (!narrow) return await exercise(app.page, false, id);
      const listener = await startLocalHost(app.page);
      const browser = await chromium.launch(browserBinary ? { executablePath: browserBinary } : {});
      try {
        const access = await createWebAccess(app.page, listener, "测试命令面板");
        const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
        await connectWebWorkbench(page, access.link);
        await exercise(page, true, id);
      } finally {
        await browser.close();
        await stopLocalHost(app.page);
      }
    } finally {
      await app.close();
    }
  });
}
