import { appendFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { call } from "../knowledge/session-slow-bridge.js";
import type { Walk } from "./ux-module-keyflows.js";

// Leave playback untouched. Sample at event delivery, before the component cancels its entry.
// A delayed Escape after the animation finished is a failed sample, even if the layer closes.
async function interrupt(page: Page, selector: string, event: "Escape" | "Enter" | "resize", action: () => Promise<void>) {
  const probe = await page.locator(selector).evaluateHandle(
    async (element, expected) => {
      const deadline = performance.now() + 2000;
      const findEntry = () => element.getAnimations().find((item) => item.effect instanceof KeyframeEffect && !item.effect.pseudoElement && item.playState === "running" && Number(item.currentTime) >= 95);
      let entry = findEntry();
      while (!entry && element.isConnected && performance.now() < deadline) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        entry = findEntry();
      }
      if (!entry) throw new Error("未捕获约 100ms 的入场动效 " + expected);
      const animation = entry;
      const type = expected === "resize" ? "resize" : "keydown";
      const measure = () => ({
        time: Number(animation.currentTime),
        duration: Number(animation.effect?.getComputedTiming().endTime),
        running: animation.playState === "running",
        content: Boolean(element.textContent?.trim()),
        focusInside: element.contains(document.activeElement),
      });
      let sample: ReturnType<typeof measure> | null = null;
      const record = (input: Event) => {
        if (!sample && input.isTrusted && (!(input instanceof KeyboardEvent) || input.key === expected)) sample = measure();
      };
      window.addEventListener(type, record, true);
      return { read: () => sample, stop: () => window.removeEventListener(type, record, true) };
    },
    event,
    { timeout: 3000 },
  );
  try {
    await action();
    const sample = await probe.evaluate((observer) => observer.read());
    expect(sample, selector).toMatchObject({ running: true, content: true });
    if (!sample) throw new Error("未收到可信输入 " + event);
    expect(sample.time).toBeGreaterThanOrEqual(95);
    expect(sample.time).toBeLessThan(sample.duration);
    if (event === "Escape") expect(sample.focusInside, selector).toBe(true);
    return { event, ...sample };
  } finally {
    await probe.evaluate((observer) => observer.stop());
    await probe.dispose();
  }
}

async function record(walk: Walk, component: string, result: object) {
  const { page, owner, width } = walk;
  const viewport = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, motion: document.documentElement.dataset["motion"] }));
  expect(viewport.scrollWidth).toBe(viewport.width);
  const host = page === owner ? "electron" : width < 820 ? "h5" : "web";
  await appendFile(test.info().outputPath("interruptions.jsonl"), JSON.stringify({ driver: "Playwright", harnessCommit: walk.harnessCommit, retry: test.info().retry, host, width, component, viewport, ...result }) + "\n");
}

async function reverseFive(walk: Walk, component: string, trigger: Locator, selector: string) {
  const { page, press } = walk;
  const samples = [];
  for (let i = 0; i < 5; i++) {
    await press(trigger);
    const sample = await interrupt(page, selector, "Escape", () => page.keyboard.press("Escape"));
    await page.locator(selector).waitFor({ state: "hidden" });
    await expect(trigger).toBeFocused();
    await expect(page.locator("dialog[open], .hu-anchored-popover[data-closing]")).toHaveCount(0);
    samples.push(sample);
  }
  await record(walk, component, { samples });
}

export async function interruptInbox(walk: Walk) {
  const { surface } = walk;
  await reverseFive(walk, "Dialog", surface.getByRole("button", { name: "筛选", exact: true }), 'dialog[data-testid="inbox-filter-dialog"]');
  await reverseFive(walk, "AnchoredPopover", surface.getByRole("button", { name: "收件箱更多操作" }), '.hu-anchored-surface[role="menu"][aria-label="收件箱更多操作"]');
}

async function interruptTabs(walk: Walk) {
  const { page, surface } = walk;
  const history = surface.getByTestId("versioning-nav-history");
  const git = surface.getByTestId("versioning-nav-git");
  const leaving = '.version-surface > [data-layer="leaving"]';
  const samples = [];
  await history.press("Enter");
  for (const trigger of [git, history, git, history, git]) {
    const sample = await interrupt(page, leaving, "Enter", () => trigger.press("Enter"));
    await expect(trigger).toHaveAttribute("aria-pressed", "true");
    samples.push(sample);
  }
  await expect(page.locator(leaving)).toHaveCount(0);
  await expect(git).toBeFocused();
  await expect(surface.getByTestId("git-page")).toBeVisible();
  await record(walk, "CrossfadeSwitch", { samples });
}

async function interruptDrawer(walk: Walk) {
  const { page, press } = walk;
  const trigger = page.getByTestId("workbench-nav-button");
  const drawer = page.getByTestId("workbench-drawer");
  await reverseFive(walk, "SlideDrawer", trigger, 'dialog[data-testid="workbench-drawer"]');
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-motion", "full");
  for (const source of ["prefers-reduced-motion", "settings.update"]) {
    const reduce = (enabled: boolean) =>
      source === "settings.update" ? call(walk.owner, source, { patch: { appearance: { motion: enabled ? "reduced" : "system" } } }) : page.emulateMedia({ reducedMotion: enabled ? "reduce" : "no-preference" });
    await press(trigger);
    const probe = await drawer.evaluateHandle(async (node) => {
      const motion = node.getAnimations().find((a) => a.effect instanceof KeyframeEffect && !a.effect.pseudoElement && a.playState === "running");
      if (!motion) throw new Error("抽屉未开始播放");
      await motion.ready;
      const start = Number(motion.startTime);
      const duration = Number(motion.effect?.getComputedTiming().endTime);
      let elapsed: number | null = null;
      const html = document.documentElement;
      const observer = new MutationObserver(() => {
        if (html.dataset["motion"] === "reduced") elapsed ??= Number(document.timeline.currentTime) - start;
      });
      observer.observe(html, { attributeFilter: ["data-motion"] });
      return { read: () => ({ elapsed, duration, transform: getComputedStyle(node).transform }), stop: () => observer.disconnect() };
    });
    try {
      await reduce(true);
      await expect(html).toHaveAttribute("data-motion", "reduced");
      await expect(html).toHaveAttribute("data-motion-preference", source === "settings.update" ? "reduced" : "system");
      await expect(drawer).toHaveCSS("transform", "none");
      await expect(drawer.getByTestId("drawer-module-versioning")).toBeFocused();
      const sample = await probe.evaluate((observer) => observer.read());
      expect(sample.elapsed).toBeGreaterThanOrEqual(0);
      expect(sample.elapsed).toBeLessThan(sample.duration);
      await record(walk, source, sample);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(trigger).toBeFocused();
    } finally {
      await probe.evaluate((observer) => observer.stop());
      await probe.dispose();
      await reduce(false);
    }
    await expect(html).toHaveAttribute("data-motion", "full");
  }
}

export async function interruptVersioning(walk: Walk, row: Locator, diff: Locator) {
  const { page, surface, owner, width, capture } = walk;
  const pane = surface.getByTestId("git-page").locator(".hu-master-detail");
  const rail = page.getByRole("navigation", { name: "功能图标栏" });
  const nav = page.getByTestId("workbench-nav-button");
  const desktop = page === owner;
  // Native Electron stops at 820. Use the same explicit renderer emulation as t3-ui-05-workspaces.
  const cdp = desktop ? await page.context().newCDPSession(page) : undefined;
  const resize = async (next: number) => {
    if (cdp) await cdp.send("Emulation.setDeviceMetricsOverride", { width: next, height: 800, deviceScaleFactor: 1, mobile: false });
    else await page.setViewportSize({ width: next, height: 800 });
  };
  const layouts: object[] = [];
  const check = async (next: number) => {
    const narrow = next < 820;
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(next);
    if (narrow) {
      await expect(nav).toBeVisible();
      await expect(rail).toHaveCount(0);
    } else await expect(rail).toBeVisible();
    await expect(pane).toHaveAttribute("data-layout", narrow ? "stack" : "split");
    await expect(row).toHaveAttribute("aria-current", "true");
    await expect(diff).toBeVisible();
    await expect(diff).toContainText("第二版正文");
    const geometry = await pane.evaluate((root) => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      layout: root.getAttribute("data-layout"),
      pane: root.getBoundingClientRect().width,
      diff: root.querySelector(".hu-review-diff")!.getBoundingClientRect().width,
    }));
    expect(geometry.scrollWidth).toBe(next);
    if (narrow) expect(geometry.diff).toBeGreaterThanOrEqual(geometry.pane - 4);
    layouts.push(geometry);
  };
  try {
    await check(width);
    await interruptTabs(walk);
    await resize(1280);
    await check(1280);
    await surface.getByTestId("versioning-nav-history").press("Enter");
    const sample = await interrupt(page, '.version-surface > [data-layer="leaving"]', "resize", () => resize(390));
    await expect(surface.getByTestId("file-history")).toBeVisible();
    await surface.getByTestId("versioning-nav-git").press("Enter");
    await expect(surface.locator('.version-surface > [data-layer="leaving"]')).toHaveCount(0);
    await check(390);
    await capture("切换时从 1280 缩到 390 后仍能读同一提交", { sample, viewport: desktop ? "CDP renderer override" : "Chromium viewport" });
    await interruptDrawer(walk);
    const back = pane.getByRole("button", { name: "返回提交历史", exact: true });
    await walk.press(back);
    await expect(row).toBeFocused();
    await reverseFive(walk, "MasterDetailPane", row, '[data-testid="git-page"] .hu-master-detail-detail');
    await walk.press(row);
    await expect(diff).toBeVisible();
    for (const next of [819, 820, width]) {
      await resize(next);
      await check(next);
    }
    await record(walk, "breakpoints", { method: desktop ? "CDP renderer override" : "Chromium viewport", layouts, sample });
  } finally {
    if (cdp) {
      try {
        await cdp.send("Emulation.clearDeviceMetricsOverride");
      } finally {
        await cdp.detach();
      }
    } else await resize(width);
  }
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
}
