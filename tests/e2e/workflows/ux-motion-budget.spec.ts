import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { root } from "../helpers/launch.js";
import { clickMotion, uxMotionEvidence, type UxMotionEvidence } from "../helpers/ux-motion-evidence.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env["HUHU_UX12_MOTION"] !== "1", "UX12 性能证据由 Lead 在专用测量时段采集");
test.setTimeout(360_000);

const desktopViewport = { width: 1280, height: 800 };
const themes = ["light", "dark"] as const;

async function prepareDesktop(desktop: Awaited<ReturnType<typeof openUxMotionApp>>, evidence: UxMotionEvidence) {
  const { app, page } = desktop;
  const applicationRoot = path.resolve(process.env["HUHU_UX12_DESKTOP_APP"] ?? root);
  const buildInfo = path.join(applicationRoot, "out", "build-info.json");
  const versions = await app.evaluate(() => ({ electron: process.versions.electron, chromium: process.versions.chrome }));
  evidence.metrics.runtime = { ...versions, applicationRoot, build: existsSync(buildInfo) ? JSON.parse(readFileSync(buildInfo, "utf8")) : null };
  await engineReady(page);
  const counts = await readUxMotionCounts(page);
  evidence.metrics.fixtures = counts;
  expect(counts).toEqual({ tasks: uxMotionRecordCount, inbox: uxMotionRecordCount, ledger: uxMotionRecordCount });
}

async function prepareTheme(desktop: Page, page: Page, mode: (typeof themes)[number], viewport: typeof desktopViewport) {
  await call(desktop, "settings.update", { patch: { appearance: { theme: "apple", mode, motion: "system", density: "default", fontSize: 14 } } });
  // On startup the renderer binds the settings stored in this Vault. A raw RPC does not refresh an open workbench.
  await page.reload();
  await engineReady(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.bringToFront();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "apple");
  await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
  await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(viewport);
  return page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
    theme: document.documentElement.dataset["theme"],
    mode: document.documentElement.dataset["mode"],
    effectiveMotion: document.documentElement.dataset["motion"],
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    userAgent: navigator.userAgent,
    input: "mouse",
  }));
}

async function sampleTaskDetails(page: Page, evidence: UxMotionEvidence) {
  await page.getByRole("navigation", { name: "功能图标栏" }).getByRole("button", { name: "任务", exact: true }).click();
  const pane = page.getByTestId("task-pane");
  const rows = pane.getByTestId("task-row");
  const detailSelector = '[data-testid="task-detail"]';
  const detail = pane.getByTestId("task-detail");
  const animations = '[data-testid="task-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail)';
  await expect(rows).toHaveCount(uxMotionRecordCount, { timeout: 30_000 });
  await expect(detail).toBeHidden();

  await evidence.measure(page, "task-detail", async (record) => {
    // Visit the same first three rows in display order in the baseline and candidate.
    for (const index of [0, 1, 2]) {
      const row = rows.nth(index);
      const id = await row.getAttribute("data-task-id");
      expect(id).toBeTruthy();
      const selected = `${detailSelector}[data-detail-task-id=${JSON.stringify(id)}]`;
      await record(clickMotion(page, row.getByTestId("task-open"), { label: `task-detail-open-${index}`, feedback: { selector: selected }, animations }));
      await expect(detail).toHaveAttribute("data-detail-task-id", id!);
      await record(clickMotion(page, detail.getByTestId("detail-close"), { label: `task-detail-close-${index}`, feedback: { selector: selected, absent: true }, animations }));
      await expect(detail).toBeHidden();
    }
  });
}

test("UX12 Electron baseline · 1,000 tasks open and close detail", async ({}, testInfo) => {
  const evidence = uxMotionEvidence(testInfo, "electron-baseline");
  await evidence.capture(async () => {
    const desktop = await openUxMotionApp();
    try {
      await prepareDesktop(desktop, evidence);
      const { app, page } = desktop;
      const native = await app.browserWindow(page);
      await native.evaluate((window, { width, height }) => window.setContentSize(width, height), desktopViewport);
      for (const mode of themes) {
        const observed = await prepareTheme(page, page, mode, desktopViewport);
        evidence.metrics.runtime[mode] = observed;
        evidence.start(mode);
        await sampleTaskDetails(page, evidence);
      }
    } finally {
      await desktop.close();
    }
  });
});
