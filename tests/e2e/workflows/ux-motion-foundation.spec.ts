import { chromium, expect, test, type Page, type Route } from "@playwright/test";
import path from "node:path";
import { openApp, stubSystemTrash, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function openAppearance(page: Page) {
  await page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true }).click();
  await page.getByTestId("settings-nav-appearance").click();
  return page.getByRole("tablist", { name: "动效", exact: true });
}

async function checkControls(page: Page) {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const appearance = await openAppearance(page);
  const html = page.locator("html");
  const standard = appearance.getByRole("tab", { name: "标准", exact: true });
  const reduced = appearance.getByRole("tab", { name: "减少", exact: true });
  const indicator = appearance.locator(".hu-segmented-indicator");
  await standard.click();
  await expect(html).toHaveAttribute("data-motion-preference", "standard");
  await expect(indicator).toHaveCSS("transition-property", "transform");
  await expect(indicator).toHaveCSS("transition-duration", "0.24s");

  // Mount the page again with an already-selected non-first option.
  await page.getByTestId("settings-nav-data").click();
  await page.getByTestId("settings-nav-appearance").click();
  await expect(standard).toHaveAttribute("aria-selected", "true");
  expect(
    await indicator.evaluate((pill) => {
      const selected = pill.parentElement!.querySelector('[aria-selected="true"]')!;
      const before = pill.getBoundingClientRect();
      const target = selected.getBoundingClientRect();
      return {
        aligned: Math.abs(before.left - target.left) < 1 && Math.abs(before.width - target.width) < 1,
        running: pill.getAnimations().length,
      };
    }),
  ).toEqual({ aligned: true, running: 0 });

  const button = page.getByRole("button", { name: "恢复默认外观", exact: true });
  const skeleton = await page.evaluateHandle(() => {
    const element = document.createElement("div");
    element.className = "hu-skeleton";
    element.style.blockSize = "1rem";
    element.setAttribute("aria-hidden", "true");
    document.body.append(element);
    return element;
  });
  try {
    expect(await skeleton.evaluate((element) => getComputedStyle(element, "::after").animationName)).toBe("hu-skeleton-shimmer");
    await button.hover();
    await page.mouse.down();
    await expect(button).toHaveCSS("scale", "none");
    const coarse = await page.evaluate(() => matchMedia("(any-pointer: coarse)").matches);
    await expect(button).toHaveCSS("height", coarse ? "44px" : "26px");
    await expect(button.locator("svg")).toHaveCSS("width", "14px");
    await expect(button.locator("svg")).toHaveCSS("scale", "0.86");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(html).toHaveAttribute("data-motion", "reduced");
    await expect(button).toHaveCSS("scale", "none");
    await expect(button.locator("svg")).toHaveCSS("scale", "none");
    await expect(button).toHaveCSS("transition-property", "background-color, border-color, color");
    await expect(button).toHaveCSS("transition-duration", "0.08s, 0.08s, 0.08s");
    await page.mouse.move(1, 1);
    await page.mouse.up();
    expect(await skeleton.evaluate((element) => getComputedStyle(element, "::after").animationName)).toBe("none");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await reduced.click();
    await expect(html).toHaveAttribute("data-motion", "reduced");
    await expect(html).toHaveAttribute("data-motion-preference", "reduced");
    await expect(indicator).toHaveCSS("transition-duration", "0s");
    expect(await skeleton.evaluate((element) => getComputedStyle(element, "::after").animationName)).toBe("none");

    await page.getByTestId("settings-nav-editor").click();
    const choice = page.getByRole("switch", { name: "自动保存", exact: true });
    const thumb = choice.locator("span");
    await expect(thumb).toHaveCSS("width", "14px");
    await expect(thumb).toHaveCSS("transition-property", "background-color");
    await expect(thumb).toHaveCSS("transition-duration", "0.08s");
    await choice.hover();
    await page.mouse.down();
    await expect(thumb).toHaveCSS("width", "14px");
    await page.mouse.move(1, 1);
    await page.mouse.up();

    await page.getByTestId("settings-nav-data").click();
    await page.getByRole("tab", { name: "索引与恢复" }).click();
    const hold = Promise.withResolvers<void>();
    const continued = Promise.withResolvers<void>();
    let intercepted = false;
    const interceptReindex = async (route: Route) => {
      const request = route.request();
      if (request.method() !== "POST" || request.postDataJSON()?.capability !== "vault.reindex") {
        await route.fallback();
        return;
      }
      intercepted = true;
      await hold.promise;
      try {
        await route.continue();
      } finally {
        continued.resolve();
      }
    };
    await page.route("**/api/v1/call", interceptReindex);
    const reindex = page.getByTestId("storage-reindex");
    try {
      await reindex.click();
      await expect.poll(() => intercepted).toBe(true);
      const spinner = reindex.locator(".hu-spin");
      await expect(reindex).toHaveAttribute("aria-busy", "true");
      await expect(spinner).toHaveCSS("animation-name", "hu-spinner-pulse");
      const pulse = await spinner.evaluate((element) => {
        const frames = (element.getAnimations()[0]?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
        return frames.map(({ opacity, transform }) => ({ opacity, transform }));
      });
      expect(pulse.some(({ opacity }) => opacity === "0.65")).toBe(true);
      expect(pulse.every(({ transform }) => transform === undefined)).toBe(true);
    } finally {
      hold.resolve();
      if (intercepted) await continued.promise;
      await page.unroute("**/api/v1/call", interceptReindex);
    }
    await expect(reindex).not.toHaveAttribute("aria-busy", "true");
  } finally {
    await skeleton.evaluate((element) => element.remove());
    await skeleton.dispose();
  }
}

test("UX02 桌面保留减动色值和加载反馈，分段首帧直接落位", async () => {
  const desktop = await openApp();
  try {
    await engineReady(desktop.page);
    await checkControls(desktop.page);
  } finally {
    await desktop.close();
  }
});

test("UX02 公开 Web 保留减动色值和加载反馈，分段首帧直接落位", async () => {
  test.setTimeout(90_000);
  const desktop = await openApp();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "共享动效验收");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage();
      await connectWebWorkbench(web, access.link);
      await checkControls(web);
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});

test("UX02 用户在退场途中开启减动时收件箱直接落位，任务 Toast 保持 80ms 淡变", async () => {
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ inbox: true, tasks: true }));
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await engineReady(page);
    await stubSystemTrash(app, path.join(vault, ".huhu", "motion-trash"));
    for (const title of ["保留条目", "动画退场"]) await call(page, "inbox.capture", { title, body: title });
    await call(page, "tasks.create", { title: "检查淡变提示" });
    const rail = page.locator('[data-region="rail"]');
    await rail.getByRole("button", { name: "收件箱", exact: true }).click();
    await page.getByRole("button", { name: "动画退场的操作", exact: true }).click();
    await page.getByRole("button", { name: "删除 动画退场", exact: true }).click();

    // Pause just the actual row animation so the media change can interrupt it deterministically.
    const probe = await page.evaluateHandle(() => {
      const animate = Element.prototype.animate;
      let frames: ComputedKeyframe[] | undefined;
      Element.prototype.animate = function (keyframes, options) {
        const animation = animate.call(this, keyframes, options);
        if (this.matches(".hu-collapsible-row[data-collapse-detached]")) {
          frames = (animation.effect as KeyframeEffect).getKeyframes();
          animation.pause();
          animation.currentTime = 60;
        }
        return animation;
      };
      return { frames: () => frames, restore: () => (Element.prototype.animate = animate) };
    });
    try {
      await page.getByTestId("inbox-delete-dialog").getByRole("button", { name: "移到系统回收站" }).click();
      await expect
        .poll(() => probe.evaluate((animation) => animation.frames()?.map(({ scale, opacity }) => ({ scale: String(scale).split(" ").at(-1), opacity: Number(opacity) }))))
        .toEqual([
          { scale: "1", opacity: 1 },
          { scale: "0", opacity: 0 },
        ]);
      const frames = await probe.evaluate((animation) => animation.frames());
      expect(frames?.every((frame) => !("height" in frame) && !("width" in frame))).toBe(true);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.getByTestId("capture-item").filter({ hasText: "动画退场" })).toHaveCount(0);
      await expect(page.getByTestId("capture-item").filter({ hasText: "保留条目" })).toBeVisible();
    } finally {
      await probe.evaluate((animation) => {
        animation.restore();
      });
      await probe.dispose();
    }

    await rail.getByRole("button", { name: "任务", exact: true }).click();
    const task = page.getByTestId("task-row").filter({ hasText: "检查淡变提示" });
    await task.getByTestId("task-status").click();
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "检查淡变提示" });
    await expect(toast).toBeVisible();
    await expect(toast).toHaveCSS("transition-property", "opacity");
    await expect(toast).toHaveCSS("transition-duration", "0.08s");
    await toast.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(task.getByTestId("task-status")).toHaveAttribute("data-status", "open");
  } finally {
    await close();
  }
});
