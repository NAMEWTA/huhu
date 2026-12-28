import { expect, test, type Locator } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { resizeDesktopWorkbench } from "../helpers/workbench-appearance-matrix.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const parts = [
  ["files", "文件结构"],
  ["index", "索引与恢复"],
  ["export", "导出与迁移"],
  ["rules", "存储规则"],
] as const;
const file = "普通资料库里的长中文文件名用来确认窄屏重排和焦点回读.md";
const document = "# 布局回读\n\n仅使用隔离测试资料库。\n";

async function measure(root: Locator) {
  return root.evaluate((owner) => {
    if (!(owner instanceof HTMLElement)) return null;
    const allocationBox = owner.closest<HTMLElement>(".shell-settings-content");
    const region = owner.closest<HTMLElement>('[data-settings-page] > [role="region"][tabindex="0"]');
    const module = owner.closest<HTMLElement>('[data-testid="settings-module"]');
    const stage = owner.querySelector<HTMLElement>(":scope > .hu-crossfade:not([data-transition])");
    const pane = stage?.querySelector<HTMLElement>(":scope > [data-layer=active]");
    const content = pane?.firstElementChild;
    if (!allocationBox || !region || !module || !stage || !pane || !(content instanceof HTMLElement)) return null;
    const box = (node: HTMLElement) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    };
    const style = getComputedStyle(allocationBox);
    return {
      part: pane.dataset.pane,
      viewport: innerWidth,
      height: innerHeight,
      ratio: devicePixelRatio,
      allocation: allocationBox.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      scroll: box(region),
      workspace: box(module),
      owner: box(owner),
      stage: box(stage),
      pane: box(pane),
      content: box(content),
      rootRem: parseFloat(getComputedStyle(owner.ownerDocument.documentElement).fontSize),
      overflow: pane.scrollWidth - pane.clientWidth,
      outerScroll: getComputedStyle(region).overflowY,
      cards: [...content.querySelectorAll<HTMLElement>(":scope > section")].map(box),
    };
  });
}

test("四个存储分区重排与回读：测量过渡后的真实包含块、索引卡与原文件", async () => {
  const info = test.info();
  test.setTimeout(120_000);
  const { app, close, page, vault } = await openApp({}, (vault) => writeFileSync(path.join(vault, file), document));
  const samples: NonNullable<Awaited<ReturnType<typeof measure>>>[] = [];
  try {
    await engineReady(page);
    await resizeDesktopWorkbench(app, page, 1600, 950);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
    await page.getByTestId("settings-nav-data").click();
    const root = page.getByTestId("settings-storage");
    await expect(root).toBeVisible();
    for (const [width, height, wide, zoom] of [
      [1600, 950, true, 1],
      [390, 740, false, 1],
      [320, 568, false, 2],
      [1600, 950, true, 1],
    ] as const) {
      await resizeDesktopWorkbench(app, page, width, height, zoom);
      for (const [key, name] of parts) {
        const tab = root.getByRole("tab", { name, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await expect(tab).toBeFocused();
        await expect.poll(async () => (await measure(root))?.part).toBe(key);
        const value = (await measure(root))!;
        samples.push(value);
        expect(value.viewport).toBe(width);
        expect(value.allocation).toBeGreaterThan(200);
        expect(value.allocation > 40 * value.rootRem).toBe(wide);
        for (const box of [value.owner, value.stage, value.pane, value.content])
          expect(Math.abs(box.width - value.allocation), key + " real content width").toBeLessThanOrEqual(2);
        expect(value.overflow, key + " horizontal spill").toBeLessThanOrEqual(2);
        expect(["auto", "scroll", "overlay"]).toContain(value.outerScroll);
        expect(Math.abs(value.scroll.x - value.workspace.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(value.scroll.width - value.workspace.width)).toBeLessThanOrEqual(1);
        expect(value.scroll.width + 1).toBeGreaterThanOrEqual(value.allocation);
        if (key === "files") {
          await root.getByTestId("storage-file").filter({ hasText: file }).click();
          await expect(root.getByTestId("storage-preview")).toContainText("仅使用隔离测试资料库");
          const origin = root.locator("code[title]").filter({ hasText: file });
          await origin.focus();
          await expect(origin).toBeFocused();
          expect(await origin.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(2);
        }
        if (key === "index") {
          const [first, second, boundary] = value.cards;
          expect(value.cards).toHaveLength(3);
          expect(Math.abs(boundary!.width - value.content.width)).toBeLessThanOrEqual(2);
          if (wide) {
            expect(Math.abs(first!.y - second!.y)).toBeLessThanOrEqual(2);
            expect(second!.x - first!.x).toBeGreaterThan(first!.width);
            expect(Math.abs(first!.width - second!.width)).toBeLessThanOrEqual(2);
          } else {
            expect(second!.y).toBeGreaterThan(first!.y + first!.height - 1);
            expect(Math.abs(first!.width - value.content.width)).toBeLessThanOrEqual(2);
          }
          expect(boundary!.y).toBeGreaterThan(second!.y + second!.height - 1);
          await expect(root.getByTestId("storage-pending-ops")).toBeVisible();
        }
        if (key === "rules") await expect(root.getByTestId("storage-rules")).toContainText("恢复文件");
        if (key === "export") {
          await expect(root.getByTestId("storage-export")).toBeVisible();
          await expect(root.getByTestId("storage-import")).toBeVisible();
          await expect(root.locator(".data-backup-actions")).toHaveCount(0);
        }
      }
    }
    await expect(root.getByText("已列出的受管文件", { exact: true })).toBeVisible();
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(document);
  } finally {
    try {
      await info.attach("b14-storage-geometry.json", {
        body: JSON.stringify(samples),
        contentType: "application/json",
      });
    } finally {
      await close();
    }
  }
});
