import { connectWebWorkbench, createWebAccess, startLocalHost } from "./helpers/public-workbench.js";
import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "./helpers/launch.js";
import { sampleMotion, traceMotion } from "./helpers/motion-perf.js";
import { openModuleFromDrawer } from "./helpers/workbench-navigation.js";
import { call as engineCall, engineReady } from "./knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * 0.95) - 1)] ?? 0;

const motionOutput = path.resolve(import.meta.dirname, "../../temp/skills-hub/dev/stage1-motion-perf");
const motionImage = "mo11-shared.png";
const motionPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const motionRepetitions = 20;
const motionBudgets = { firstFeedbackP95Ms: 100, slowFrameMs: 33.4, slowFramesPct: 5, longTaskMs: 50, longTasks: 0 };

function prepareMotionVault(vault: string, recordCount: number) {
  writeFileSync(path.join(vault, motionImage), motionPng);
  const folder = path.join(vault, "采样笔记");
  mkdirSync(folder, { recursive: true });
  for (let i = 0; i < recordCount; i++) writeFileSync(path.join(folder, "样本" + i + ".md"), "# 样本" + i + "\n");
}

type MotionSample = Awaited<ReturnType<typeof sampleMotion>>;
type MotionAction = Parameters<typeof sampleMotion>[1];
type MotionJourney = ReturnType<typeof motionJourneys>[number];

function motionJourneys(page: Page, layout: "split" | "stack", resize: (width: number) => Promise<void>) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  const enter = (name: string) => rail.getByRole("button", { name, exact: true }).click();
  const tabs = page.getByTestId("workbench-tabs");
  const tab = (name: string) => tabs.getByRole("tab", { name, exact: true });
  const catalogTile = page.locator(`[data-image-tile][data-image-path="${motionImage}"]`);
  const image = page.getByTestId("file-image").and(page.locator(`[data-image-path="${motionImage}"]`));
  const backToImages = page.getByRole("button", { name: "返回图片目录", exact: true });
  const imageAnimations = '[data-shared-image], .notes-image-pane, [data-testid="notes-image-viewer"]';
  const imageDetailSelector = `dialog[open][data-testid="notes-image-viewer"] [data-testid="notes-image-surface"] [data-image-path="${motionImage}"][data-image-cover]`;
  const board = page.getByTestId("home-dashboard");
  const catalog = page.getByRole("dialog", { name: "添加卡片", exact: true });
  const flip = catalog.getByRole("button", { name: "查看 专注 的参数", exact: true });
  const sortItems = board.locator(".hu-dashboard-tile[data-sortable-id]");
  // A person's click is only the trusted pointer events. Locator.click() also runs Playwright's actionability and
  // hit-target scripts in the renderer, inside the sampled window, so the target is located first and the bare
  // events are sent to its centre; the probe's feedback state still proves the click reached it.
  const click = async (probe: MotionAction, locator: Locator) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${probe.label}: 目标没有可点击的区域`);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    // A finishing transition can still cover the page; wait, outside the sampled window, until the target takes the hit.
    await expect
      .poll(() => locator.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), point))
      .toBe(true);
    return sampleMotion(page, probe, () => page.mouse.click(point.x, point.y));
  };
  const absent = (selector: string) => ({ selector, absent: true });

  return [
    {
      name: "shared-image-roundtrip",
      references: ["02", "16"],
      setup: async () => {
        await resize(640);
        await expect(rail).toBeHidden();
        // The previous trial can end with the native dialog still modal. Its background is inert.
        if (!(await image.isVisible())) await openModuleFromDrawer(page, "知识库");
        const drawer = page.getByRole("dialog", { name: "笔记列表", exact: true });
        // On the Web, route hydration can also restore the current catalog.
        // Wait for that result before interacting with either destination.
        if (layout === "stack")
          await expect
            .poll(
              async () => (await drawer.isVisible()) || (await image.isVisible()) || (await catalogTile.isVisible()),
            )
            .toBe(true);
        else if (!(await image.isVisible()) && !(await drawer.isVisible()) && !(await catalogTile.isVisible())) {
          await page.getByTestId("notes-module").getByRole("button", { name: "笔记列表", exact: true }).click();
          await expect(drawer).toBeVisible();
        }
        if (await drawer.isVisible()) {
          const tree = drawer.getByTestId("notes-resource-tree");
          const row = tree.getByRole("treeitem", { name: motionImage, exact: true });
          await row.focus();
          await row.press("Enter");
          await expect(drawer).toBeHidden();
        } else if (!(await image.isVisible())) {
          await catalogTile.click();
        }
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
        await expect(page.locator("[data-shared-image]")).toHaveCount(0);
      },
      run: async () => {
        const steps = [
          await click(
            {
              label: "image-back",
              // The catalog stays mounted behind the modal. Measure its first visible exit frame,
              // then require the selected tile in the foreground with no pending shared image.
              feedback: { selector: 'dialog[open][data-testid="notes-image-viewer"][data-closing]', opacityBelow: 1 },
              settled: {
                selector: `:root:not(:has(dialog[open][data-testid="notes-image-viewer"], [data-shared-image])) [data-image-tile][data-image-path="${motionImage}"]`,
              },
              animations: imageAnimations,
            },
            backToImages,
          ),
        ];
        await expect(catalogTile).toBeFocused();
        await expect(catalogTile).toBeInViewport();
        steps.push(
          await click(
            {
              label: "image-open",
              feedback: { selector: imageDetailSelector },
              settled: absent("[data-shared-image]"),
              animations: imageAnimations,
            },
            catalogTile,
          ),
        );
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect(image).toBeVisible();
        await expect(page.locator("dialog[open]")).toHaveCount(1);
        await expect(page.getByTestId("notes-image-surface")).toBeFocused();
        return steps;
      },
      terminal: async () => ({
        path: await image.getAttribute("data-image-path"),
        overlayCount: await page.locator("[data-shared-image]").count(),
      }),
    },
    {
      name: "three-workbench-tabs",
      references: ["03"],
      setup: async () => {
        // Close the last image outside its sample so the next journey can really target the shell.
        if (await backToImages.isVisible()) {
          await backToImages.click();
          await expect(catalogTile).toBeFocused();
          await expect(page.locator("[data-shared-image]")).toHaveCount(0);
        }
        await resize(1000);
        await expect(rail).toBeVisible();
        for (const name of ["任务", "知识库", "工作台"]) await enter(name);
        await expect(tab("工作台")).toHaveAttribute("aria-selected", "true");
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const [name, id] of [
          ["任务", "tasks"],
          ["知识库", "notes"],
          ["工作台", "home"],
        ] as const) {
          const destination = tab(name);
          const active = `.shell-page-surface > [data-layer="active"][data-pane="${id}"]`;
          steps.push(
            await click(
              {
                label: `tab-${id}`,
                feedback: {
                  selector: `[id=${JSON.stringify(await destination.getAttribute("id"))}][aria-selected="true"]`,
                },
                settled: absent('.shell-page-surface > [data-layer="leaving"]'),
                animations: ".shell-page-surface > .hu-crossfade-pane",
              },
              destination,
            ),
          );
          await expect(page.locator(active)).toBeVisible();
        }
        return steps;
      },
      terminal: async () => ({
        tab: await tabs.getByRole("tab", { selected: true }).innerText(),
        leaving: await page.locator('.shell-page-surface > [data-layer="leaving"]').count(),
      }),
    },
    {
      name: "home-flip-and-drag",
      references: ["12", "14"],
      setup: async () => {
        await resize(640);
        await expect(rail).toBeHidden();
        await openModuleFromDrawer(page, "工作台");
        await expect(page.getByTestId("home-customize")).toBeEnabled();
      },
      run: async () => {
        await page.getByTestId("home-customize").click();
        const cancel = board.getByRole("button", { name: "取消编辑", exact: true });
        try {
          await board.getByRole("button", { name: "添加卡片", exact: true }).click();
          const face = ".hu-dashboard-catalog-card:has(.hu-dashboard-flip-trigger[aria-label='查看 专注 的参数'])";
          const animations = `${face} .hu-dashboard-flip-inner`;
          const steps = [
            await click(
              {
                label: "home-flip-open",
                feedback: { selector: `${face}[data-flipped] .hu-dashboard-flip-trigger` },
                animations,
              },
              flip,
            ),
          ];
          await expect(catalog.locator(`${face} .hu-dashboard-flip-back`)).not.toHaveAttribute("inert");
          steps.push(
            await click(
              {
                label: "home-flip-back",
                feedback: { selector: `${face}:not([data-flipped]) .hu-dashboard-flip-trigger` },
                animations,
              },
              flip,
            ),
          );
          await expect(flip).toHaveAttribute("aria-pressed", "false");
          await catalog.getByRole("button", { name: "关闭", exact: true }).click();
          await expect(catalog).toBeHidden();
          const first = sortItems.nth(0);
          const second = sortItems.nth(1);
          const firstId = await first.getAttribute("data-sortable-id");
          const secondId = await second.getAttribute("data-sortable-id");
          const handle = first.locator("[data-sortable-handle]");
          await handle.scrollIntoViewIfNeeded();
          const from = (await handle.boundingBox())!;
          const original = (await first.boundingBox())!;
          const target = (await second.boundingBox())!;
          const y = from.y + from.height / 2;
          const drop = y + target.y + target.height / 2 - original.y - original.height / 2 + 12;
          expect(drop, "目标排序行应在采样视口内").toBeLessThan(await page.evaluate(() => innerHeight - 20));
          steps.push(
            await sampleMotion(
              page,
              {
                label: "home-drag-one-row",
                feedback: { selector: `[data-sortable-id="${firstId}"][data-sortable-lifted]` },
                settled: absent("[data-sortable-lifted]"),
                animations: ".hu-dashboard-tile[data-sortable-id]",
              },
              async () => {
                const x = from.x + from.width / 2;
                await page.mouse.move(x, y);
                await page.mouse.down();
                try {
                  await page.mouse.move(x, y + 12);
                  await expect(board.locator("[data-sortable-lifted]")).toHaveCount(1);
                  await page.mouse.move(x, drop, { steps: 5 });
                } finally {
                  await page.mouse.up();
                }
              },
            ),
          );
          await expect(first).toHaveAttribute("data-sortable-id", secondId!);
          await expect(second).toHaveAttribute("data-sortable-id", firstId!);
          return steps;
        } finally {
          if (await catalog.isVisible()) await catalog.getByRole("button", { name: "关闭", exact: true }).click();
          if (await cancel.isVisible()) await cancel.click();
        }
      },
      terminal: async () => ({
        catalogOpen: await catalog.isVisible(),
        sorting: await board.locator("[data-sortable-lifted]").count(),
        editing: await board.getByRole("button", { name: "取消编辑", exact: true }).isVisible(),
      }),
    },
    {
      name: "navigation-rail",
      references: ["06"],
      setup: async () => {
        await resize(1000);
        await expect(rail).toBeVisible();
        await expect(page.getByTestId("workbench-nav-button")).toHaveAttribute("aria-expanded", "false");
      },
      run: async () => {
        const steps: MotionSample[] = [];
        const nav = page.getByTestId("workbench-nav-button");
        for (const expanded of [true, false]) {
          steps.push(
            await click(
              {
                label: expanded ? "rail-expand" : "rail-collapse",
                feedback: { selector: `[data-testid="workbench-nav-button"][aria-expanded="${expanded}"]` },
                animations: ".hu-app",
              },
              nav,
            ),
          );
        }
        return steps;
      },
      terminal: async () => ({
        navigationExpanded: await page.getByTestId("workbench-nav-button").getAttribute("aria-expanded"),
      }),
    },
    {
      name: "navigation-and-notification-island",
      references: ["06"],
      setup: async () => {
        await resize(640);
        await expect(rail).toBeHidden();
        await expect(page.getByTestId("workbench-nav-button")).toBeVisible();
        await expect(page.getByTestId("bell")).toBeVisible();
      },
      run: async () => {
        const steps: MotionSample[] = [];
        // A modal drawer owns the pointer until its own close button dismisses it.
        for (const [trigger, id, closeName, side] of [
          ["workbench-nav-button", "workbench-drawer", "关闭", "left"],
          ["bell", "notification-panel", "关闭通知", "top"],
        ] as const) {
          const drawer = `[data-testid="${id}"]`;
          const animations = drawer;
          steps.push(
            await click(
              { label: `${id}-open`, feedback: { selector: `${drawer}[open]` }, animations },
              page.getByTestId(trigger),
            ),
          );
          await expect(page.getByTestId(id)).toHaveAttribute("data-side", side);
          steps.push(
            await click(
              {
                label: `${id}-close`,
                feedback: { selector: `[data-testid="${trigger}"][aria-expanded="false"]` },
                settled: absent(`${drawer}[open]`),
                animations,
              },
              page.getByTestId(id).getByRole("button", { name: closeName, exact: true }),
            ),
          );
          await expect(page.getByTestId(trigger)).toBeFocused();
        }
        return steps;
      },
      terminal: async () => ({
        openDrawers: await page.locator("dialog.hu-slide-drawer[open]").count(),
        notificationExpanded: await page.getByTestId("bell").getAttribute("aria-expanded"),
        navigationExpanded: await page.getByTestId("workbench-nav-button").getAttribute("aria-expanded"),
      }),
    },
  ];
}

async function motionEnvironment(page: Page) {
  return page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    dpr: devicePixelRatio,
    theme: document.documentElement.dataset.theme ?? null,
    mode: document.documentElement.dataset.mode ?? null,
    motionPreference: document.documentElement.dataset.motionPreference ?? null,
    effectiveMotion: document.documentElement.dataset.motion ?? null,
    prefersReducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    userAgent: navigator.userAgent,
    input: "mouse",
  }));
}

function summarizeMotion(trials: MotionSample[][], longTasks: Awaited<ReturnType<typeof traceMotion>>) {
  const steps = trials.flat();
  const feedback = trials.map((sample) => sample[0]!.feedbackMs).sort((left, right) => left - right);
  const frames = steps.flatMap(({ frameGapsMs }) => frameGapsMs);
  expect(feedback).toHaveLength(motionRepetitions);
  expect(frames.length).toBeGreaterThan(0);
  const slow = frames.filter((gap) => gap > motionBudgets.slowFrameMs).length;
  const samples = trials.map((trial) => trial.map((step) => ({ ...step, longTasks: longTasks(step) })));
  return {
    firstFeedbackP50Ms: feedback[Math.ceil(feedback.length / 2) - 1]!,
    firstFeedbackP95Ms: p95(feedback),
    frameCount: frames.length,
    slowFrameCount: slow,
    slowFramesPct: (100 * slow) / frames.length,
    longTaskCount: samples
      .flat()
      .reduce((total, step) => total + step.longTasks.filter(({ cause }) => cause !== "gc").length, 0),
    gcLongTaskCount: samples
      .flat()
      .reduce((total, step) => total + step.longTasks.filter(({ cause }) => cause === "gc").length, 0),
    samples,
  };
}

test("mo11 交互动效首反馈 P95、慢帧占比与长任务预算", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(900_000);
  mkdirSync(motionOutput, { recursive: true });
  const metricsFile = path.join(motionOutput, "metrics.json");
  const runs: {
    fixture: string;
    recordCount: number;
    host: string;
    platform: string;
    electron: string | null;
    chromium: string;
    zoom: number;
    journeys: unknown[];
  }[] = [];
  const metrics = {
    gitCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: motionOutput, encoding: "utf8" }).trim(),
    targetHz: 60,
    repetitions: motionRepetitions,
    budgets: motionBudgets,
    method: {
      firstFeedback: "可信 pointerdown 到旅程首步指定可见反馈的首个请求动画帧",
      frameWindow: "逐步记录输入至可见终态且相关动画停止，额外一帧确认终态",
      longTasks:
        "Chromium trace 中渲染主线程在采样窗内重叠的 RunTask；其中 MajorGC/MinorGC 占时 ≥80% 的任务记为 gc，单列为 gcLongTaskCount，不计入动效自身长任务预算，因果归属可查同路径 trace",
    },
    runs,
  };

  async function sampleHost(page: Page, journeys: MotionJourney[], info: (typeof runs)[number]) {
    runs.push(info);
    const prefix = `${info.fixture}-${info.host}`;
    page.setDefaultTimeout(20_000);
    await page.emulateMedia({ colorScheme: "light" });
    const setSystemMotion = async (prefersReducedMotion: boolean) => {
      await page.emulateMedia({ reducedMotion: prefersReducedMotion ? "reduce" : "no-preference" });
      await expect
        .poll(() => motionEnvironment(page))
        .toMatchObject({ prefersReducedMotion, effectiveMotion: prefersReducedMotion ? "reduced" : "full" });
    };
    // Start from a real media-query change on hosts with either system preference.
    const initial = await motionEnvironment(page);
    await setSystemMotion(!initial.prefersReducedMotion);
    if (!initial.prefersReducedMotion) await setSystemMotion(false);
    await page.bringToFront();
    const warmTrace = path.join(motionOutput, `${prefix}-warmup.trace.json`);
    await traceMotion(page, warmTrace, true, async () => {
      for (const journey of journeys) {
        await test.step(`${prefix} 预热 ${journey.name}`, async () => {
          await journey.setup();
          await journey.run();
        });
      }
    });
    for (const journey of journeys) {
      await journey.setup();
      const environment = await motionEnvironment(page);
      expect(environment).toMatchObject({ prefersReducedMotion: false, effectiveMotion: "full" });
      const trace = path.join(motionOutput, `${prefix}-${journey.name}.trace.json`);
      const trials: MotionSample[][] = [];
      const longTasks = await traceMotion(page, trace, false, async () => {
        for (let run = 0; run < motionRepetitions; run++) trials.push(await journey.run());
      });
      const summary = summarizeMotion(trials, longTasks);
      const normalTerminal = await journey.terminal();

      await setSystemMotion(true);
      await journey.setup();
      const reducedSteps = await journey.run();
      const reduced = {
        environment: await motionEnvironment(page),
        terminal: await journey.terminal(),
        steps: reducedSteps,
      };
      expect(reduced.environment).toMatchObject({ prefersReducedMotion: true, effectiveMotion: "reduced" });
      expect(reduced.terminal).toEqual(normalTerminal);
      const screenshot = path.join(motionOutput, `${prefix}-${journey.name}-reduced.png`);
      await page.screenshot({ path: screenshot });
      info.journeys.push({
        name: journey.name,
        references: journey.references,
        environment,
        trace,
        warmTrace,
        ...summary,
        normalTerminal,
        reduced: { ...reduced, screenshot },
      });
      await setSystemMotion(false);

      const label = `${prefix}/${journey.name}`;
      expect
        .soft(summary.firstFeedbackP95Ms, `${label} 首次反馈 P95`)
        .toBeLessThanOrEqual(motionBudgets.firstFeedbackP95Ms);
      expect.soft(summary.slowFramesPct, `${label} 慢帧占比`).toBeLessThan(motionBudgets.slowFramesPct);
      expect.soft(summary.longTaskCount, `${label} >50ms 主线程长任务`).toBe(motionBudgets.longTasks);
    }
  }

  try {
    for (const [fixture, recordCount] of [
      ["small", 3],
      ["large", 1_000],
    ] as const) {
      const desktop = await openApp(
        {},
        withPluginChoices({}, (vault) => prepareMotionVault(vault, recordCount)),
      );
      try {
        const { app, page } = desktop;
        await engineReady(page);
        await engineCall(page, "settings.update", { patch: { appearance: { mode: "light", motion: "system" } } });
        const access = await createWebAccess(page, await startLocalHost(page), "动效采样");
        const versions = await app.evaluate(({ BrowserWindow }) => ({
          electron: process.versions.electron,
          chromium: process.versions.chrome,
          zoom: BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor(),
        }));
        const desktopResize = (width: number) =>
          app.evaluate(({ BrowserWindow }, value) => {
            const win = BrowserWindow.getAllWindows()[0]!;
            win.setMinimumSize(640, 720);
            win.setContentSize(value, 900);
          }, width);
        await sampleHost(page, motionJourneys(page, "split", desktopResize), {
          fixture,
          recordCount,
          host: "electron",
          platform: process.platform,
          ...versions,
          journeys: [],
        });

        const browser = await chromium.launch();
        try {
          const web = await browser.newPage({ viewport: { width: 640, height: 900 } });
          await connectWebWorkbench(web, access.link);
          const webResize = (width: number) => web.setViewportSize({ width, height: 900 });
          await sampleHost(web, motionJourneys(web, "stack", webResize), {
            fixture,
            recordCount,
            host: "web",
            platform: process.platform,
            electron: null,
            chromium: browser.version(),
            zoom: 1,
            journeys: [],
          });
        } finally {
          await browser.close();
        }
      } finally {
        await desktop.close();
      }
    }
  } finally {
    const pending = `${metricsFile}.${process.pid}.tmp`;
    writeFileSync(pending, JSON.stringify(metrics, null, 2) + "\n");
    renameSync(pending, metricsFile);
    await testInfo.attach("stage1-motion-metrics", { path: metricsFile, contentType: "application/json" });
  }
});
