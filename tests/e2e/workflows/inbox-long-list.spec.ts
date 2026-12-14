import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function tabToPreview(page: Page, expected: Locator, key: "Tab" | "Shift+Tab") {
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(key);
    if (await page.locator('[data-testid="capture-item"]:focus').count()) break;
  }
  await expect(expected).toBeFocused();
  await expect(expected).toBeInViewport();
}

test("UX08 千条收集的三密度滚轮、顺序键盘、批选与尾行返焦", async () => {
  test.setTimeout(180_000);
  const { app, page, close } = await openUxMotionApp();
  try {
    const native = await app.browserWindow(page);
    await engineReady(page);
    expect((await readUxMotionCounts(page)).inbox).toBe(1000);
    for (const density of ["compact", "default", "touch"]) {
      await test.step(density, async () => {
        await native.evaluate((win) => win.setContentSize(1280, 800));
        await call(page, "settings.update", { patch: { appearance: { density, motion: "reduced" } } });
        await page.reload();
        await engineReady(page);
        await expect(page.locator("html")).toHaveAttribute("data-density", density);
        await enterMotionModule(page, "收件箱");
        const pane = page.getByTestId("inbox-pane");
        const list = pane.getByRole("tabpanel").locator(".hu-resource-list");
        const preview = (position: number) => list.locator(`[role=listitem][aria-posinset="${position}"]`).getByTestId("capture-item");
        await expect(preview(1)).toBeInViewport();
        await expect(pane.getByRole("tab", { name: /待处理/ })).toHaveText("待处理1000");
        expect(await list.getByTestId("capture-item").count()).toBeLessThan(100);
        const boundary = Number(await list.locator(".inbox-capture-block").first().getByRole("listitem").last().getAttribute("aria-posinset"));
        await preview(boundary).focus();
        await tabToPreview(page, preview(boundary + 1), "Tab");
        await tabToPreview(page, preview(boundary), "Shift+Tab");
        const firstCheck = list.locator('[aria-posinset="1"]').getByRole("checkbox");
        await firstCheck.check();
        await list.hover();
        await expect
          .poll(async () => {
            const gap = await list.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight);
            if (gap > 2) await page.mouse.wheel(0, gap + 300);
            return gap;
          })
          .toBeLessThanOrEqual(2);
        await expect(preview(1000)).toBeInViewport();
        const tail = list.getByRole("listitem").last();
        await expect(tail).toHaveAttribute("aria-setsize", "1000");
        const id = await tail.locator("[data-record-id]").getAttribute("data-record-id");
        if (!id) throw new Error("末行缺少记录 ID");
        const original = await preview(1000).elementHandle();
        if (!original) throw new Error("末行缺少原触发控件");
        await expect(tail.getByRole("checkbox")).toHaveAccessibleName(/选择收集记录 UX12 收件/);
        await expect(preview(1000)).toHaveAccessibleName(/UX12 收件/);
        await tail.getByRole("checkbox").check();
        await expect(pane.getByText("已选 2 条")).toBeVisible();
        await preview(1000).click();
        await expect(pane.locator(`[data-layer="active"] article[data-detail-capture-id="${id}"]`)).toBeVisible();
        // 820 时外壳已收起导航，收件面板仍有完整的双栏宽度。
        await native.evaluate((win) => win.setContentSize(820, 800));
        await expect(page.getByRole("navigation", { name: "功能图标栏" })).toHaveCount(0);
        await expect(pane).toHaveAttribute("data-layout", "split");
        await native.evaluate((win) => {
          win.setMinimumSize(760, 600);
          win.setContentSize(760, 800);
        });
        await expect(pane).toHaveAttribute("data-layout", "stack");
        await pane.getByTestId("inbox-pane-back").click();
        await expect.poll(() => original.evaluate((button) => document.activeElement === button)).toBe(true);
        await original.dispose();
        await expect(preview(1000)).toBeFocused();
        await expect(preview(1000)).toBeInViewport();
        await tabToPreview(page, preview(999), "Shift+Tab");
      });
    }

    const access = await createWebAccess(page, await startLocalHost(page), "UX08 深链");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await connectWebWorkbench(web, access.link);
      const middle = (500).toString(36);
      await web.goto(new URL(`/inbox/cap-uxmotion${middle}`, access.origin).href);
      const pane = web.getByTestId("inbox-pane");
      await expect(pane.getByRole("heading", { name: "UX12 收件 500", exact: true })).toBeVisible();
      await pane.getByTestId("inbox-pane-back").click();
      const trigger = pane.locator(`[data-record-id="cap-uxmotion${middle}"]`).getByTestId("capture-item");
      await expect(trigger).toBeFocused();
      await expect(trigger).toBeInViewport();
      const search = pane.getByPlaceholder("搜索收集内容…");
      await search.fill("UX12 收件 999");
      await expect(pane.getByRole("tabpanel").getByTestId("capture-item")).toHaveCount(1);
      await search.clear();
      await expect(pane.getByRole("tab", { name: /待处理/ })).toHaveText("待处理1000");
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
