import { connectWebWorkbench, createWebAccess, startLocalHost } from "./helpers/public-workbench.js";
import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OperationLog, SemanticRepository, VaultFiles } from "../../packages/vault/src/index.js";
import { openApp, withPluginChoices } from "./helpers/launch.js";
import { sampleMotion, traceMotion } from "./helpers/motion-perf.js";
import { openModuleFromDrawer } from "./helpers/workbench-navigation.js";
import { call as engineCall, engineReady } from "./knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * 0.95) - 1)] ?? 0;

const motionOutput = path.resolve(import.meta.dirname, "../../temp/skills-hub/dev/stage1-motion-perf");
const motionImage = "mo11-shared.png";
const motionPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const motionRepetitions = 20;
const motionBudgets = { firstFeedbackP95Ms: 100, slowFrameMs: 33.4, slowFramesPct: 5, longTaskMs: 50, longTasks: 0 };

function prepareMotionVault(vault: string, recordCount: number) {
  writeFileSync(path.join(vault, motionImage), motionPng);
  mkdirSync(path.join(vault, "Inbox"), { recursive: true });
  const files = new VaultFiles(vault);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(vault, ".huhu", "mo11-fixture-ops")));
  for (let index = 0; index < recordCount; index++) {
    const fields = { title: `动效采样收集 ${index}`, source: "quick", status: "pending", createdAt: new Date(Date.UTC(2026, 0, 1, 0, -index)).toISOString() };
    const { step } = repo.prepareCreate("capture", fields, `样本正文 ${index}，用于打开原记录并检查终态。`, `cap-motion${index.toString(36)}`);
    writeFileSync(path.join(vault, step.path), step.bytes);
  }
}

type MotionSample = Awaited<ReturnType<typeof sampleMotion>>;
type MotionAction = Parameters<typeof sampleMotion>[1];
type MotionJourney = ReturnType<typeof motionJourneys>[number];

function motionJourneys(page: Page, inboxLayout: "split" | "stack", resize: (width: number) => Promise<void>, recordCount: number) {
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  const enter = (name: string) => rail.getByRole("button", { name, exact: true }).click();
  const tabs = page.getByTestId("workbench-tabs");
  const tab = (name: string) => tabs.getByRole("tab", { name, exact: true });
  const inbox = page.getByTestId("inbox-pane");
  const inboxBody = '[data-layer="active"] > article[data-detail-capture-id] .inbox-knowledge-inbox-detail-title';
  const inboxAnimations = '[data-testid="inbox-pane"] > :is(.hu-master-detail-master, .hu-master-detail-detail)';
  const catalogTile = page.locator(`[data-image-tile][data-image-path="${motionImage}"]`);
  const image = page.getByTestId("file-image").and(page.locator(`[data-image-path="${motionImage}"]`));
  const backToImages = page.getByRole("button", { name: "返回图片目录", exact: true });
  const imageAnimations = "[data-shared-image], .notes-image-pane, .notes-image-catalog-pane";
  const imageDetailSelector = `.notes-image-pane:not([hidden]) [data-image-path="${motionImage}"][data-image-cover]`;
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
    await expect.poll(() => locator.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), point)).toBe(true);
    return sampleMotion(page, probe, () => page.mouse.click(point.x, point.y));
  };
  const absent = (selector: string) => ({ selector, absent: true });
  const heading = (text: string) => ({ selector: `[data-testid="inbox-pane"] .hu-master-detail-detail:not([inert]) ${inboxBody}`, text });

  return [
    {
      name: "inbox-three-records",
      references: ["02", "16"],
      setup: async () => {
        await resize(inboxLayout === "split" ? 1100 : 640);
        if (inboxLayout === "split") await enter("收件箱");
        else await openModuleFromDrawer(page, "收件箱");
        await expect(inbox).toHaveAttribute("data-layout", inboxLayout);
        await expect(inbox.getByRole("tab", { name: /待处理/ })).toHaveText(`待处理${recordCount}`);
        await expect(inbox.getByRole("tabpanel").getByTestId("capture-item").first()).toBeVisible();
        if (inboxLayout === "split") {
          const first = inbox.locator('[data-record-id="cap-motion0"] [data-testid="capture-item"]');
          if ((await inbox.locator(inboxBody).textContent())?.trim() !== "动效采样收集 0") await first.click();
          await expect(inbox.locator(inboxBody)).toHaveText("动效采样收集 0");
        } else {
          if ((await inbox.getAttribute("data-detail")) === "open") await inbox.getByTestId("inbox-pane-back").click();
          // The list displays the oldest record first. Reveal its pinned last
          // row before sampling so the virtual window mounts records 1 and 2.
          const last = inbox.getByRole("tabpanel").locator('[data-record-id="cap-motion0"]').getByTestId("capture-item");
          await last.scrollIntoViewIfNeeded();
          await expect(last).toBeInViewport();
        }
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const index of [1, 2, 0]) {
          const title = `动效采样收集 ${index}`;
          const record = inbox
            .getByTestId("capture-item")
            .filter({ hasText: title })
            .and(inbox.locator(`[data-record-id="cap-motion${index}"] [data-testid="capture-item"]`));
          const feedback = inboxLayout === "stack" ? { selector: '[data-testid="inbox-pane"][data-detail="open"] .hu-master-detail-back' } : heading(title);
          steps.push(await click({ label: `inbox-open-${index}`, feedback, settled: heading(title), animations: inboxAnimations }, record));
          await expect(inbox.locator(inboxBody)).toHaveText(title);
          if (inboxLayout === "stack") {
            const list = { selector: '[data-testid="inbox-pane"][data-detail="closed"] .hu-master-detail-master:not([inert])' };
            steps.push(await click({ label: `inbox-back-${index}`, feedback: list, animations: inboxAnimations }, inbox.getByTestId("inbox-pane-back")));
            await expect(record).toBeFocused();
          }
        }
        return steps;
      },
      terminal: () => inbox.getAttribute("data-detail").then((detail) => ({ layout: inboxLayout, detail, ...(inboxLayout === "split" && { selectedTitle: "动效采样收集 0" }) })),
    },
    {
      name: "shared-image-roundtrip",
      references: ["02", "16"],
      setup: async () => {
        await resize(640);
        await openModuleFromDrawer(page, "知识库");
        const drawer = page.getByRole("dialog", { name: "笔记列表", exact: true });
        // On the Web, route hydration opens the list or restores the image.
        // Wait for that result before interacting with either destination.
        if (inboxLayout === "stack") await expect.poll(async () => (await drawer.isVisible()) || (await image.isVisible())).toBe(true);
        else if (!(await image.isVisible()) && !(await drawer.isVisible())) {
          await page.getByTestId("notes-module").getByRole("button", { name: "笔记列表", exact: true }).click();
          await expect(drawer).toBeVisible();
        }
        if (await drawer.isVisible()) {
          const tree = drawer.getByTestId("notes-resource-tree");
          const row = tree.getByRole("treeitem", { name: motionImage, exact: true });
          await row.focus();
          await row.press("Enter");
          await expect(drawer).toBeHidden();
        }
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
      },
      run: async () => {
        const steps = [await click({ label: "image-back", feedback: { selector: `[data-image-tile][data-image-path="${motionImage}"]` }, settled: absent("[data-shared-image]"), animations: imageAnimations }, backToImages)];
        await expect(catalogTile).toBeFocused();
        steps.push(await click({ label: "image-open", feedback: { selector: imageDetailSelector }, settled: absent("[data-shared-image]"), animations: imageAnimations }, catalogTile));
        await expect(image).toHaveAttribute("alt", motionImage);
        await expect(image).toBeVisible();
        return steps;
      },
      terminal: async () => ({ path: await image.getAttribute("data-image-path"), overlayCount: await page.locator("[data-shared-image]").count() }),
    },
    {
      name: "three-workbench-tabs",
      references: ["03"],
      setup: async () => {
        await resize(1000);
        for (const name of ["任务", "收件箱", "工作台"]) await enter(name);
        await expect(tab("工作台")).toHaveAttribute("aria-selected", "true");
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const [name, id] of [
          ["任务", "tasks"],
          ["收件箱", "inbox"],
          ["工作台", "home"],
        ] as const) {
          const destination = tab(name);
          const active = `.shell-page-surface > [data-layer="active"][data-pane="${id}"]`;
          steps.push(
            await click(
              {
                label: `tab-${id}`,
                feedback: { selector: `[id=${JSON.stringify(await destination.getAttribute("id"))}][aria-selected="true"]` },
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
      terminal: async () => ({ tab: await tabs.getByRole("tab", { selected: true }).innerText(), leaving: await page.locator('.shell-page-surface > [data-layer="leaving"]').count() }),
    },
    {
      name: "home-flip-and-drag",
      references: ["12", "14"],
      setup: async () => {
        await resize(640);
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
          const steps = [await click({ label: "home-flip-open", feedback: { selector: `${face}[data-flipped] .hu-dashboard-flip-trigger` }, animations }, flip)];
          await expect(catalog.locator(`${face} .hu-dashboard-flip-back`)).not.toHaveAttribute("inert");
          steps.push(await click({ label: "home-flip-back", feedback: { selector: `${face}:not([data-flipped]) .hu-dashboard-flip-trigger` }, animations }, flip));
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
      terminal: async () => ({ catalogOpen: await catalog.isVisible(), sorting: await board.locator("[data-sortable-lifted]").count(), editing: await board.getByRole("button", { name: "取消编辑", exact: true }).isVisible() }),
    },
    {
      name: "navigation-and-notification-drawers",
      references: ["06"],
      setup: async () => {
        await expect(page.getByTestId("workbench-nav-button")).toBeVisible();
        await expect(page.getByTestId("bell")).toBeVisible();
      },
      run: async () => {
        const steps: MotionSample[] = [];
        for (const [trigger, id, closeName, side] of [
          ["workbench-nav-button", "workbench-drawer", "关闭", "left"],
          ["bell", "notification-panel", "关闭通知", "right"],
        ] as const) {
          const drawer = `[data-testid="${id}"]`;
          const animations = drawer;
          steps.push(await click({ label: `${id}-open`, feedback: { selector: `${drawer}[open]` }, animations }, page.getByTestId(trigger)));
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
    longTaskCount: samples.flat().reduce((total, step) => total + step.longTasks.filter(({ cause }) => cause !== "gc").length, 0),
    gcLongTaskCount: samples.flat().reduce((total, step) => total + step.longTasks.filter(({ cause }) => cause === "gc").length, 0),
    samples,
  };
}

test("mo11 交互动效首反馈 P95、慢帧占比与长任务预算", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(900_000);
  mkdirSync(motionOutput, { recursive: true });
  const metricsFile = path.join(motionOutput, "metrics.json");
  const runs: { fixture: string; recordCount: number; host: string; platform: string; electron: string | null; chromium: string; zoom: number; journeys: unknown[] }[] = [];
  const metrics = {
    gitCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: motionOutput, encoding: "utf8" }).trim(),
    targetHz: 60,
    repetitions: motionRepetitions,
    budgets: motionBudgets,
    method: {
      firstFeedback: "可信 pointerdown 到旅程首步指定可见反馈的首个请求动画帧",
      frameWindow: "逐步记录输入至可见终态且相关动画停止，额外一帧确认终态",
      longTasks: "Chromium trace 中渲染主线程在采样窗内重叠的 RunTask；其中 MajorGC/MinorGC 占时 ≥80% 的任务记为 gc，单列为 gcLongTaskCount，不计入动效自身长任务预算，因果归属可查同路径 trace",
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
      await expect.poll(() => motionEnvironment(page)).toMatchObject({ prefersReducedMotion, effectiveMotion: prefersReducedMotion ? "reduced" : "full" });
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
      const reduced = { environment: await motionEnvironment(page), terminal: await journey.terminal(), steps: reducedSteps };
      expect(reduced.environment).toMatchObject({ prefersReducedMotion: true, effectiveMotion: "reduced" });
      expect(reduced.terminal).toEqual(normalTerminal);
      const screenshot = path.join(motionOutput, `${prefix}-${journey.name}-reduced.png`);
      await page.screenshot({ path: screenshot });
      info.journeys.push({ name: journey.name, references: journey.references, environment, trace, warmTrace, ...summary, normalTerminal, reduced: { ...reduced, screenshot } });
      await setSystemMotion(false);

      const label = `${prefix}/${journey.name}`;
      expect.soft(summary.firstFeedbackP95Ms, `${label} 首次反馈 P95`).toBeLessThanOrEqual(motionBudgets.firstFeedbackP95Ms);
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
        withPluginChoices({ inbox: true }, (vault) => prepareMotionVault(vault, recordCount)),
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
        await sampleHost(page, motionJourneys(page, "split", desktopResize, recordCount), { fixture, recordCount, host: "electron", platform: process.platform, ...versions, journeys: [] });

        const browser = await chromium.launch();
        try {
          const web = await browser.newPage({ viewport: { width: 640, height: 900 } });
          await connectWebWorkbench(web, access.link);
          const webResize = (width: number) => web.setViewportSize({ width, height: 900 });
          await sampleHost(web, motionJourneys(web, "stack", webResize, recordCount), { fixture, recordCount, host: "web", platform: process.platform, electron: null, chromium: browser.version(), zoom: 1, journeys: [] });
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
