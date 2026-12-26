import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { root } from "../helpers/launch.js";
import { sampleMotion } from "../helpers/motion-perf.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { motionPoint, uxMotionEvidence, type UxMotionEvidence } from "../helpers/ux-motion-evidence.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { sampleImageWheel } from "../helpers/ux-motion-wheel.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env["HUHU_UX12_MOTION"] !== "1", "UX12 性能证据在专用测量时段采集");
test.setTimeout(720_000);

const viewport = { width: 1280, height: 800 };
const themes = ["light", "dark"] as const;
const imageName = "UX12 原图.png";

async function createScrollImage(page: Page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1024;
    const context = canvas.getContext("2d")!;
    // Distinct bands make the native scroll visible even when a full wheel step fits in a single frame.
    for (let y = 0; y < canvas.height; y += 32) {
      context.fillStyle = "hsl(" + y / 4 + " 60% 50%)";
      context.fillRect(0, y, canvas.width, 32);
    }
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  return Buffer.from(png, "base64");
}

async function runOnDesktop(
  evidence: UxMotionEvidence,
  journey: (page: Page, evidence: UxMotionEvidence) => Promise<void>,
  withImage = false,
) {
  await evidence.capture(async () => {
    const desktop = await openUxMotionApp();
    const { app, page, vault } = desktop;
    try {
      if (withImage) writeFileSync(path.join(vault, imageName), await createScrollImage(page));
      const applicationRoot = path.resolve(process.env["HUHU_UX12_DESKTOP_APP"] ?? root);
      const buildInfo = path.join(applicationRoot, "out", "build-info.json");
      const versions = await app.evaluate(() => ({
        electron: process.versions.electron,
        chromium: process.versions.chrome,
      }));
      evidence.metrics.runtime = {
        ...versions,
        applicationRoot,
        build: existsSync(buildInfo) ? JSON.parse(readFileSync(buildInfo, "utf8")) : null,
      };
      await engineReady(page);
      const count = uxMotionRecordCount;
      evidence.metrics.fixtures = await readUxMotionCounts(page);
      expect(evidence.metrics.fixtures).toEqual({ tasks: count, ledger: count });
      const native = await app.browserWindow(page);
      await native.evaluate((window, size) => window.setContentSize(size.width, size.height), viewport);
      evidence.metrics.runtime["display"] = await app.evaluate(({ BrowserWindow, screen }) => {
        const display = screen.getDisplayMatching(BrowserWindow.getAllWindows()[0]!.getBounds());
        return { displayFrequency: display.displayFrequency, scaleFactor: display.scaleFactor, bounds: display.bounds };
      });
      for (const mode of themes) {
        evidence.start(mode);
        await call(page, "settings.update", {
          patch: { appearance: { theme: "apple", mode, motion: "system", density: "default", fontSize: 14 } },
        });
        await page.reload();
        await engineReady(page);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.bringToFront();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "apple");
        await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
        await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
        await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(viewport);
        evidence.metrics.runtime[mode] = await page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          dpr: devicePixelRatio,
          userAgent: navigator.userAgent,
          input: "mouse",
        }));
        await journey(page, evidence);
      }
    } finally {
      await desktop.close();
    }
  });
}

test("UX12 Electron · 三模块连续切换打断交叉渐变", async () => {
  const testInfo = test.info();
  await runOnDesktop(uxMotionEvidence(testInfo, "electron-module-interruption"), async (page, evidence) => {
    const rail = page.getByRole("navigation", { name: "功能图标栏" });
    const surface = ".shell-page-surface";
    const active = `${surface} > [data-layer="active"]`;
    const leaving = page.locator(`${surface} > [data-layer="leaving"]`);
    const running: boolean[][] = [];
    evidence.observe("interruptedTransitions", running);
    // Mount the three destinations before sampling the navigation transitions.
    for (const module of ["任务", "知识库", "账本", "工作台"]) {
      await enterMotionModule(page, module);
      await expect(leaving).toHaveCount(0);
    }
    const points = await Promise.all(
      ["任务", "知识库", "账本"].map((name) => motionPoint(rail.getByRole("button", { name, exact: true }))),
    );
    await evidence.measure(page, "module-crossfade-interruption", async (record) => {
      const interruptions: boolean[] = [];
      await record(
        sampleMotion(
          page,
          {
            label: "three-modules-with-interruption",
            feedback: { selector: `${active} [data-testid="tasks-module"]` },
            settled: { selector: `${active} [data-testid="ledger-module"]` },
            animations: `${surface} > [data-layer]`,
          },
          async () => {
            for (const [index, point] of points.entries()) {
              if (index > 0)
                interruptions.push(
                  await leaving.evaluateAll((panes) =>
                    panes.some((pane) =>
                      pane.getAnimations().some((animation) => animation.pending || animation.playState === "running"),
                    ),
                  ),
                );
              await page.mouse.click(point.x, point.y);
              if (index < points.length - 1)
                await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
            }
          },
        ),
      );
      running.push(interruptions);
      expect.soft(interruptions, "两次后继输入都应落在上一段动效内").toEqual([true, true]);
      await expect(page.locator(active).getByTestId("ledger-module")).toBeVisible();
      await expect(leaving).toHaveCount(0);
      await enterMotionModule(page, "工作台");
      await expect(leaving).toHaveCount(0);
    });
  });
});

test("UX12 Electron · 账本总览卡片真实拖拽重排", async () => {
  const testInfo = test.info();
  await runOnDesktop(uxMotionEvidence(testInfo, "electron-sortable"), async (page, evidence) => {
    await enterMotionModule(page, "账本");
    await page.getByTestId("ledger-nav-overview").click();
    await page.getByRole("button", { name: "调整总览卡片" }).click();
    const dialog = page.getByRole("dialog", { name: "调整总览卡片" });
    const list = dialog.getByRole("list", { name: "总览卡片顺序" });
    const rows = list.locator(":scope > [data-sortable-id]");
    const order = () => rows.evaluateAll((items) => items.map((item) => item.getAttribute("data-sortable-id")));
    const original = await order();
    const [first, second] = original;
    if (!first || !second) throw new Error("缺少两张能重排的真实账本卡片");
    const source = list.locator(`[data-sortable-id=${JSON.stringify(first)}]`);
    const target = list.locator(`[data-sortable-id=${JSON.stringify(second)}]`);
    const selector = 'dialog[open] .hu-sortable-list[aria-label="总览卡片顺序"]';
    await evidence.measure(page, "ledger-sortable-pointer", async (record) => {
      const start = await motionPoint(source.locator("[data-sortable-handle]"));
      const box = (await target.boundingBox())!;
      const dropY = box.y + box.height * 0.8;
      await page.mouse.move(start.x, start.y);
      await record(
        sampleMotion(
          page,
          {
            label: "lift-drag-and-drop",
            feedback: { selector: `${selector} [data-sortable-lifted]` },
            settled: {
              selector: `${selector}:not([data-sortable-sorting]):has(> [data-sortable-id=${JSON.stringify(first)}]:nth-child(2))`,
            },
            animations: `${selector} > [data-sortable-id]`,
          },
          async () => {
            await page.mouse.down();
            try {
              await page.mouse.move(start.x, start.y + 10);
              await expect(source).toHaveAttribute("data-sortable-lifted", "");
              await page.mouse.move(start.x, dropY, { steps: 6 });
            } finally {
              await page.mouse.up();
            }
          },
        ),
      );
      await expect.poll(order).toEqual([second, first, ...original.slice(2)]);
      await source.locator('[data-sortable-move="up"]').click();
      await expect.poll(order).toEqual(original);
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});

test("UX12 Electron · 知识库原图原生滚动到底和回顶", async () => {
  const testInfo = test.info();
  await runOnDesktop(
    uxMotionEvidence(testInfo, "electron-image-original"),
    async (page, evidence) => {
      const detail = page.getByRole("region", { name: `${imageName} 图片详情` });
      if (!(await detail.isVisible()) && !(await page.getByTestId("notes-module").isVisible()))
        await enterMotionModule(page, "知识库");
      await treeSettled(page);
      const row = treeItem(page, imageName);
      await expect(detail.or(row).filter({ visible: true }).first()).toBeVisible();
      const restored = await detail.isVisible();
      if (!restored) await row.click();
      await expect(detail).toBeVisible();
      const viewer = page.getByTestId("notes-image-viewer");
      const back = viewer.getByRole("button", { name: "返回图片目录" });
      const info = viewer.getByTestId("notes-image-info");
      const img = detail.getByTestId("file-image");
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      await expect(detail).toBeFocused();
      await expect(detail).toHaveCSS("overflow-y", "auto");
      await expect(page.locator("html")).toHaveCSS("view-transition-name", "none");
      await expect
        .poll(() => img.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]))
        .toEqual([720, 1024]);
      await expect(info).toContainText("720 × 1,024 px");
      await viewer.getByRole("button", { name: "查看原图" }).click();
      await expect(detail).toHaveAttribute("data-original", "true");
      await expect(img).toHaveCSS("height", "1024px");
      await expect(img).toHaveCSS("width", "720px");
      const fit = viewer.getByRole("button", { name: "适应窗口" });
      const range = await detail.evaluate((node) => node.scrollHeight - node.clientHeight);
      expect(range).toBeGreaterThan(0);
      expect(range).toBeLessThanOrEqual(640);
      evidence.observe("imageScroll", {
        input: "可信滚轮",
        restored,
        range,
        presentation: "可信 wheel 派发，原图和滚动位置同步位移的首次渲染及呈现",
      });
      await detail.hover();
      await evidence.measure(page, "image-original-wheel", async (record) => {
        await record(sampleImageWheel(page, detail, "image-scroll-down", 1));
        await expect(img).toHaveCSS("opacity", "1");
        await expect(back).toBeInViewport();
        await expect(info.locator("summary")).toBeInViewport();
        await expect(fit).toBeInViewport();
        await record(sampleImageWheel(page, detail, "image-scroll-up", -1));
        await expect(img).toHaveCSS("opacity", "1");
        await expect.poll(() => detail.evaluate((node) => node.scrollTop)).toBe(0);
      });
      await fit.click();
      await expect(detail).not.toHaveAttribute("data-original", /.*/);
      await expect.poll(() => detail.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
      await back.click();
      await expect(page.locator(`[data-image-tile][data-image-path="${imageName}"]`)).toBeFocused();
      await expect(page.locator("[data-shared-image]")).toHaveCount(0);
    },
    true,
  );
});
