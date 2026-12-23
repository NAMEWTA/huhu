import { expect, test } from "@playwright/test";
import { clickMotion } from "../../../../tests/e2e/helpers/ux-motion-evidence.js";
import { openUxMotionApp, readUxMotionCounts } from "../../../../tests/e2e/helpers/ux-motion-vault.js";
import { call, engineReady } from "../../../../tests/e2e/knowledge/session-slow-bridge.js";

declare global {
  interface Window {
    __dateSegmentOptions?: { reuse: boolean; reads: number; calls: number; options: WeakMap<object, object> };
  }
}

test("比较首次打开任务时各日期分段读取格式选项的次数和反馈耗时", async () => {
  const info = test.info();
  if (!process.env["HUHU_UX12_DESKTOP_APP"]) throw new Error("HUHU_UX12_DESKTOP_APP must point to the prepared build");
  const { app, page, close } = await openUxMotionApp();
  try {
    await engineReady(page);
    expect((await readUxMotionCounts(page)).tasks).toBe(1000);
    const win = await app.browserWindow(page);
    await win.evaluate((window) => window.setContentSize(1280, 800));
    await call(page, "settings.update", {
      patch: { appearance: { theme: "apple", mode: "light", motion: "system", density: "default", fontSize: 14 } },
    });
    await page.reload();
    await engineReady(page);
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await page.getByTestId("task-nav-next").click();
    const rows = page.getByTestId("task-row");
    await expect(rows).toHaveCount(1000);
    const visited = new Set<string>();
    const samples = [];
    for (let index = 0; index < 36; index++) {
      const row = rows.nth(index);
      const id = await row.getAttribute("data-task-id");
      if (!id || visited.has(id)) throw new Error("Expected a previously unopened task");
      visited.add(id);
      const reuse = index % 4 === 1 || index % 4 === 2;
      await page.evaluate((reuse) => {
        window.__dateSegmentOptions = { reuse, reads: 0, calls: 0, options: new WeakMap() };
      }, reuse);
      const selector = '[data-testid="task-detail"][data-detail-task-id=' + JSON.stringify(id) + "]";
      const open = await clickMotion(page, row.getByTestId("task-open"), { label: "open", feedback: { selector } });
      const detail = page.locator(selector);
      for (const [fieldId, count] of [["task-due", 3]] as const) {
        const field = detail.getByTestId(fieldId);
        await expect(field.locator('[data-segment][contenteditable="true"]')).toHaveCount(count);
        await expect(field.locator("[data-date-trigger]")).toHaveCount(1);
      }
      const { reads, calls } = await page.evaluate(() => {
        const { reads, calls } = window.__dateSegmentOptions!;
        return { reads, calls };
      });
      expect(reads).toBeGreaterThanOrEqual(3);
      expect(calls).toBeGreaterThan(0);
      if (reuse) expect(calls).toBeLessThan(reads);
      else expect(calls).toBe(reads);
      await clickMotion(page, page.getByTestId("detail-close"), {
        label: "close",
        feedback: { selector, absent: true },
      });
      if (index >= 4) samples.push({ id, reuse, reads, calls, feedbackMs: open.feedbackMs });
    }
    console.log("DATE_SEGMENT_OPTIONS", JSON.stringify(samples));
    await info.attach("date-segment-options", { body: JSON.stringify(samples), contentType: "application/json" });
  } finally {
    await close();
  }
});
