import { chromium, expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { root } from "../helpers/launch.js";
import {
  clickMotion,
  uxMotionEvidence,
  type MotionPointer,
  type UxMotionEvidence,
} from "../helpers/ux-motion-evidence.js";
import {
  enterMotionModule,
  sampleDrawerInterruption,
  sampleLedgerChart,
  sampleLedgerOverlays,
  samplePalette,
  sampleTaskCompletion,
} from "../helpers/ux-motion-journeys.js";
import { openUxMotionApp, readUxMotionCounts, uxMotionRecordCount } from "../helpers/ux-motion-vault.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env["HUHU_UX12_MOTION"] !== "1", "UX12 性能证据由 Lead 在专用测量时段采集");
test.setTimeout(720_000);

const desktopViewport = { width: 1280, height: 800 };
const themes = ["light", "dark"] as const;

async function prepareDesktop(desktop: Awaited<ReturnType<typeof openUxMotionApp>>, evidence: UxMotionEvidence) {
  const { app, page } = desktop;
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
  const counts = await readUxMotionCounts(page);
  evidence.metrics.fixtures = counts;
  expect(counts).toEqual({ tasks: uxMotionRecordCount, ledger: uxMotionRecordCount });
}

async function prepareTheme(
  desktop: Page,
  page: Page,
  mode: (typeof themes)[number],
  viewport: typeof desktopViewport,
  pointer: MotionPointer = "mouse",
  reduced = false,
) {
  await call(desktop, "settings.update", {
    patch: { appearance: { theme: "apple", mode, motion: "system", density: "default", fontSize: 14 } },
  });
  // On startup the renderer binds the settings stored in this Vault. A raw RPC does not refresh an open workbench.
  await page.reload();
  await engineReady(page);
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.bringToFront();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "apple");
  await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
  await expect.poll(() => page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(viewport);
  await expect(page.locator("html")).toHaveAttribute("data-motion", reduced ? "reduced" : "full");
  return page.evaluate(
    (input) => ({
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
      theme: document.documentElement.dataset["theme"],
      mode: document.documentElement.dataset["mode"],
      effectiveMotion: document.documentElement.dataset["motion"],
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      userAgent: navigator.userAgent,
      coarsePointer: matchMedia("(pointer: coarse)").matches,
      hover: matchMedia("(hover: hover)").matches,
      input,
    }),
    pointer,
  );
}

async function sampleTaskDetails(page: Page, evidence: UxMotionEvidence) {
  await enterMotionModule(page, "任务");
  const pane = page.getByTestId("task-pane");
  const activeList = pane.locator('.tasks-views > [data-layer="active"]');
  const rows = activeList.getByTestId("task-row");
  const detailSelector = '[data-testid="task-detail"]';
  const detail = pane.getByTestId("task-detail");
  // The title identifies the selected task immediately. Wait for the content fade and pane transition.
  const animations =
    '[data-testid="task-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail), [data-testid="task-detail"] [data-testid="detail-content"]';
  const search = page.getByTestId("task-search");
  await search.fill("任务 998");
  await expect(activeList.locator('[data-page="search"]').getByTitle("任务 998", { exact: true })).toBeInViewport();
  await search.clear();
  await expect(page.getByTestId("task-nav-next")).toHaveAttribute("aria-current", "page");
  await expect(activeList.getByTestId("task-page")).toHaveAttribute("data-page", "next");
  const titles: string[] = [];
  for (const index of [0, 1, 2]) {
    const button = rows.nth(index).getByTestId("task-open");
    await expect(button).toBeVisible();
    const title = await button.getAttribute("title");
    if (!title) throw new Error("UX12 缺少待测任务标题");
    titles.push(title);
  }
  evidence.observe("taskRows", titles);
  await expect(detail).toBeHidden();

  await evidence.measure(page, "task-detail", async (record) => {
    // Visit the same first three rows in display order in the baseline and candidate.
    for (const index of [0, 1, 2]) {
      const trigger = activeList.getByTitle(titles[index]!, { exact: true }).and(activeList.getByTestId("task-open"));
      const id = await trigger.evaluate(
        (node) => node.closest<HTMLElement>('[data-testid="task-row"]')?.dataset["taskId"],
      );
      expect(id).toBeTruthy();
      const selected = `${detailSelector}[data-detail-task-id=${JSON.stringify(id)}]`;
      const writableEditors = `${selected}:has([data-testid="task-body"] .ProseMirror[contenteditable="true"]):has([data-testid="comment-input"] .ProseMirror[contenteditable="true"])`;
      await record(
        clickMotion(page, trigger, {
          label: `task-detail-open-${index}`,
          feedback: { selector: `${selected} [data-testid="detail-title"]`, text: titles[index]! },
          settled: { selector: writableEditors },
          animations,
        }),
      );
      await expect(detail).toHaveAttribute("data-detail-task-id", id!);
      await record(
        clickMotion(page, detail.getByTestId("detail-close"), {
          label: `task-detail-close-${index}`,
          feedback: { selector: selected, absent: true },
          animations,
        }),
      );
      await expect(detail).toBeHidden();
    }
  });
}

type Desktop = Awaited<ReturnType<typeof openUxMotionApp>>;
type Journey = (page: Page, evidence: UxMotionEvidence) => Promise<void>;

async function desktopRun(evidence: UxMotionEvidence, desktop: Desktop, journey: Journey, reduced: boolean) {
  await prepareDesktop(desktop, evidence);
  const { app, page } = desktop;
  const native = await app.browserWindow(page);
  await native.evaluate((window, { width, height }) => window.setContentSize(width, height), desktopViewport);
  evidence.metrics.runtime["display"] = await app.evaluate(({ BrowserWindow, screen }) => {
    const display = screen.getDisplayMatching(BrowserWindow.getAllWindows()[0]!.getBounds());
    return { displayFrequency: display.displayFrequency, scaleFactor: display.scaleFactor, bounds: display.bounds };
  });
  for (const mode of themes) {
    evidence.start(mode);
    evidence.metrics.runtime[mode] = await prepareTheme(page, page, mode, desktopViewport, "mouse", reduced);
    await journey(page, evidence);
  }
}

const desktopJourneys: readonly [string, string, Journey][] = [
  ["electron-baseline", "UX12 Electron baseline · 1,000 tasks open and close detail", sampleTaskDetails],
  [
    "electron-ledger",
    "UX12 Electron · Ledger dialog, anchored popover and chart drill, monthly trend period change",
    async (page, evidence) => {
      await sampleLedgerOverlays(page, evidence, "mouse");
      await sampleLedgerChart(page, evidence);
    },
  ],
  ["electron-task-completion", "UX12 Electron · task completion and five-second departure", sampleTaskCompletion],
  [
    "electron-shell",
    "UX12 Electron · command palette normal open and close, drawer interruption",
    async (page, evidence) => {
      await samplePalette(page, evidence, "normal");
      await sampleDrawerInterruption(page, evidence, "mouse");
    },
  ],
  [
    "electron-palette-reverse",
    "UX12 Electron · command palette 100ms Escape reversal",
    (page, evidence) => samplePalette(page, evidence, "reverse"),
  ],
  [
    "electron-palette-reduced",
    "UX12 Electron · command palette reduced motion",
    (page, evidence) => samplePalette(page, evidence, "reduced"),
  ],
];

for (const [scenario, title, journey] of desktopJourneys) {
  test(title, async () => {
    const testInfo = test.info();
    const evidence = uxMotionEvidence(testInfo, scenario);
    await evidence.capture(async () => {
      const desktop = await openUxMotionApp();
      try {
        await desktopRun(evidence, desktop, journey, scenario === "electron-palette-reduced");
      } finally {
        await desktop.close();
      }
    });
  });
}

for (const { title, viewport, pointer } of [
  { title: "Web 1280", viewport: desktopViewport, pointer: "mouse" },
  { title: "H5 390", viewport: { width: 390, height: 844 }, pointer: "touch" },
] as const) {
  test(`UX12 ${title} · independent Chromium workbench`, async () => {
    const testInfo = test.info();
    const touch = pointer === "touch";
    const evidence = uxMotionEvidence(testInfo, touch ? "web-h5-390" : "web-1280");
    await evidence.capture(async () => {
      const desktop = await openUxMotionApp();
      try {
        await prepareDesktop(desktop, evidence);
        const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "UX12 动效采样");
        const browser = await chromium.launch({ headless: false });
        try {
          evidence.metrics.runtime["web"] = {
            chromium: browser.version(),
            headed: true,
            reportedDisplayHz: process.env["HUHU_UX12_DISPLAY_HZ"] ?? null,
          };
          const page = await browser.newPage({
            viewport,
            isMobile: touch,
            hasTouch: touch,
            deviceScaleFactor: touch ? 2 : 1,
          });
          await connectWebWorkbench(page, access.link);
          for (const mode of themes) {
            evidence.start(mode);
            const observed = await prepareTheme(desktop.page, page, mode, viewport, pointer);
            evidence.metrics.runtime[mode] = observed;
            expect(observed).toMatchObject({ coarsePointer: touch, hover: !touch });
            if (!touch) await sampleTaskDetails(page, evidence);
            await sampleLedgerOverlays(page, evidence, pointer);
          }
        } catch (error) {
          // Retain the original journey failure even if a later close times out.
          evidence.metrics.runtime["journeyFailure"] = error instanceof Error ? error.message : String(error);
          throw error;
        } finally {
          await browser.close();
        }
      } finally {
        await desktop.close();
      }
    });
  });
}
