import { execFileSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { keyflows, prepareHomecli, prepareKeyflowVault } from "../helpers/ux-module-keyflows.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const modules = ["notes", "tasks", "ledger", "mail", "safe", "homecli", "ssh", "automations", "versioning"] as const;
const environments = [
  ["electron", 1280],
  ["web", 820],
  ["h5", 320],
  ["h5", 390],
] as const;
const choices = Object.fromEntries(modules.map((id) => [id, true]));
const inputs = ["keyboard", "mouse", "touch"] as const;
type Input = (typeof inputs)[number];

async function activate(page: Page, target: Locator, input: Input) {
  await expect(target).toBeVisible();
  if (input === "mouse") return target.click();
  if (input === "touch") return target.tap();
  for (let i = 0; i < 160; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) {
      await page.keyboard.press("Enter");
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("Tab 未到达 " + target.toString());
}

test("UX12 工作台逐模块输入走查", async ({ browserName: _browserName }, info) => {
  test.skip(process.env["HUHU_UX_WALK"] !== "1", "由 Lead 在候选制品逐项取证");
  test.setTimeout(900000);
  const desktop = await openApp({}, withPluginChoices(choices));
  const browser = await chromium.launch();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "输入走查");
    for (const [host, width] of environments) {
      const narrow = width <= 820;
      const page =
        host === "electron"
          ? desktop.page
          : await browser.newPage({
              locale: "zh-CN",
              viewport: { width, height: 800 },
              hasTouch: true,
              isMobile: narrow,
            });
      if (host === "electron") {
        const win = await desktop.app.browserWindow(page);
        await win.evaluate((native, w) => native.setContentSize(w, 800), width);
      } else await connectWebWorkbench(page, access.link);
      await page.bringToFront();
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      for (const input of inputs) {
        const cdp = host === "electron" && input === "touch" ? await page.context().newCDPSession(page) : undefined;
        if (cdp) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
        try {
          for (const id of modules) {
            const key = [host, width, input, id].join("-");
            await test.step(key, async () => {
              const drawer = page.getByTestId("workbench-drawer");
              if (narrow) await activate(page, page.getByTestId("workbench-nav-button"), input);
              const target = narrow
                ? drawer.getByTestId("rail-module-" + id)
                : page.locator('[data-region="rail"] [data-module-id="' + id + '"]');
              if (cdp) {
                await expect(target).toBeVisible();
                await target.scrollIntoViewIfNeeded();
                const box = await target.boundingBox();
                if (!box) throw new Error(key);
                await cdp.send("Input.dispatchTouchEvent", {
                  type: "touchStart",
                  touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
                });
                await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
              } else await activate(page, target, input);
              if (narrow) await expect(drawer).toBeHidden();
              const surface = page
                .getByTestId(id === "mail" ? "mail-workspace" : id + "-module")
                .filter({ visible: true });
              await expect(surface).toBeVisible();
              await expect(surface).toContainText(/\S/);
              if (!narrow) await expect(target).toHaveAttribute("aria-current", "page");
              const notes = page.getByRole("dialog", { name: "笔记列表" });
              if (narrow && id === "notes") await expect(notes).toBeVisible();
              await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
              await expect
                .poll(() =>
                  page.evaluate(
                    () =>
                      document
                        .getAnimations()
                        .filter(
                          (animation) =>
                            animation.playState === "running" &&
                            Number.isFinite(animation.effect?.getComputedTiming().endTime),
                        ).length,
                  ),
                )
                .toBe(0);
              await page.screenshot({ path: info.outputPath(key + ".png") });
              await appendFile(
                info.outputPath("inputs.jsonl"),
                JSON.stringify({
                  host,
                  width,
                  input,
                  id,
                  document: await page.evaluate(() => ({
                    width: innerWidth,
                    scrollWidth: document.documentElement.scrollWidth,
                    focus: document.activeElement?.tagName,
                  })),
                }) + "\n",
              );
              if (narrow && id === "notes") {
                if (input === "keyboard") await page.keyboard.press("Escape");
                else await activate(page, notes.getByRole("button", { name: "关闭", exact: true }), input);
                await expect(notes).toBeHidden();
              }
            });
          }
        } finally {
          if (cdp) await cdp.detach();
        }
      }
      if (page !== desktop.page) await page.close();
    }
  } finally {
    await browser.close();
    await desktop.close();
  }
});

// Keep the empty-Vault input matrix independent. Each environment gets its own disposable
// business data and one live workbench. Each module can also be selected and rerun alone.
for (const [host, width] of environments) {
  test.describe(`UX12 工作台逐模块输入走查 · 关键流程 ${host}-${width}`, () => {
    test.skip(process.env["HUHU_UX_WALK"] !== "1", "由 Lead 在候选制品逐项取证");
    let desktop: Awaited<ReturnType<typeof openApp>>;
    let browser: Browser | undefined;
    let page: Page;
    let harnessCommit: string;
    const narrow = width <= 820;
    test.beforeAll(async () => {
      test.setTimeout(90_000);
      harnessCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      desktop = await openApp({}, withPluginChoices(choices, prepareKeyflowVault));
      await engineReady(desktop.page);
      if (host === "electron") {
        page = desktop.page;
        const win = await desktop.app.browserWindow(page);
        await win.evaluate((native, w) => native.setContentSize(w, 800), width);
      } else {
        const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "关键流程走查");
        browser = await chromium.launch();
        page = await browser.newPage({
          locale: "zh-CN",
          viewport: { width, height: 800 },
          hasTouch: true,
          isMobile: narrow,
        });
        await connectWebWorkbench(page, access.link);
      }
      await page.bringToFront();
      await page.emulateMedia({ reducedMotion: "no-preference" });
      page.setDefaultTimeout(15_000);
    });
    test.afterAll(async () => {
      try {
        await browser?.close();
      } finally {
        await desktop?.close();
      }
    });

    test("首页欢迎卡、编辑看板与删除习惯后撤销", async ({ browserName: _browserName }, info) => {
      const home = page.getByTestId("home-module");
      const press = (control: Locator) => (narrow ? control.tap() : control.click());
      const dismiss = home.getByRole("button", { name: "关闭欢迎卡片" });
      await press(dismiss);
      await expect(dismiss).toHaveCount(0);
      await press(home.getByTestId("home-customize"));
      await press(page.getByRole("button", { name: "添加卡片", exact: true }));
      await press(page.getByRole("button", { name: "添加 习惯", exact: true }));
      await press(page.getByTestId("home-dashboard-save"));
      const card = home.getByTestId("card-habits");
      await card.getByLabel("新习惯").fill("午间散步");
      await press(card.getByRole("button", { name: "添加", exact: true }));
      const row = card.getByTestId("habit-row");
      await expect(row).toContainText("午间散步");
      await press(row.getByRole("checkbox"));
      await expect(row.getByRole("checkbox")).toBeChecked();
      await press(row.getByRole("button"));
      await expect(row).toHaveCount(0);
      await press(
        page
          .locator("[data-sonner-toast]")
          .filter({ hasText: "已移除「午间散步」" })
          .getByRole("button", { name: "撤销" }),
      );
      await expect(row.getByRole("checkbox")).toBeChecked();
      await expect(row).toContainText("午间散步");
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(host + "-" + width + "-undo.png") });
      await page.reload();
      await engineReady(page);
      await expect(home).toBeVisible();
      await expect(dismiss).toHaveCount(0);
      await expect(row.getByRole("checkbox")).toBeChecked();
    });

    for (const id of modules) {
      test(id, async ({ browserName: _browserName }, info) => {
        test.setTimeout(120_000);
        const key = [host, width, id].join("-");
        const press = (control: Locator) => (narrow ? control.tap() : control.click());
        const observations: object[] = [];
        const capture = async (step: string, result: object) => {
          const screenshot = `${key}-${observations.length + 1}.png`;
          await page.screenshot({ path: info.outputPath(screenshot) });
          observations.push({ step, result, screenshot, width: await page.evaluate(() => innerWidth) });
        };
        const runtime = await page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          dpr: devicePixelRatio,
          userAgent: navigator.userAgent,
          coarse: matchMedia("(pointer: coarse)").matches,
          noHover: matchMedia("(hover: none)").matches,
        }));
        expect(runtime.width).toBe(width);
        if (narrow) expect(runtime).toMatchObject({ coarse: true, noHover: true });
        if (id === "homecli") await prepareHomecli(desktop.page, desktop.vault);
        const drawer = page.getByTestId("workbench-drawer");
        if (narrow) await press(page.getByTestId("workbench-nav-button"));
        await press(
          narrow
            ? drawer.getByTestId("rail-module-" + id)
            : page.locator(`[data-region="rail"] [data-module-id="${id}"]`),
        );
        if (narrow) await expect(drawer).toBeHidden();
        const surface = page.getByTestId(id === "mail" ? "mail-workspace" : id + "-module").filter({ visible: true });
        await expect(surface).toBeVisible();
        await expect(page.locator('.shell-page-surface > [data-layer="leaving"]')).toHaveCount(0);
        // Count delivered events only inside the flow, without saving keystrokes or field values.
        const input = await page.evaluateHandle(() => {
          const counts = { keyboard: 0, mouse: 0, touch: 0 };
          const key = (event: KeyboardEvent) => {
            if (event.isTrusted) counts.keyboard++;
          };
          const pointer = (event: PointerEvent) => {
            if (event.isTrusted && (event.pointerType === "mouse" || event.pointerType === "touch"))
              counts[event.pointerType]++;
          };
          window.addEventListener("keydown", key, true);
          window.addEventListener("pointerdown", pointer, true);
          return {
            finish() {
              window.removeEventListener("keydown", key, true);
              window.removeEventListener("pointerdown", pointer, true);
              return counts;
            },
          };
        });
        let completed = false;
        try {
          await keyflows[id]({
            page,
            surface,
            owner: desktop.page,
            vault: desktop.vault,
            width,
            harnessCommit,
            press,
            capture,
          });
          await expect
            .poll(() => page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]))
            .toEqual([width, width]);
          expect(observations.length).toBeGreaterThan(0);
          completed = true;
        } finally {
          const events = await input.evaluate((counter) => counter.finish());
          await input.dispose();
          const entry = {
            driver: "Playwright",
            harnessCommit,
            host,
            width,
            id,
            runtime,
            retry: info.retry,
            completed,
            events,
            observations,
          };
          await appendFile(info.outputPath("keyflows.jsonl"), JSON.stringify(entry) + "\n");
        }
      });
    }
  });
}
