import { appendFile } from "node:fs/promises";
import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const modules = ["notes", "tasks", "inbox", "ledger", "mail", "safe", "homecli", "ssh", "automations", "versioning"];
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
  const desktop = await openApp({}, withPluginChoices(Object.fromEntries(modules.map((id) => [id, true]))));
  const browser = await chromium.launch();
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "输入走查");
    for (const [host, width] of [
      ["electron", 1280],
      ["web", 820],
      ["h5", 320],
      ["h5", 390],
    ] as const) {
      const narrow = width < 820;
      const page = host === "electron" ? desktop.page : await browser.newPage({ locale: "zh-CN", viewport: { width, height: 800 }, hasTouch: true, isMobile: narrow });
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
              const target = narrow ? drawer.getByTestId("drawer-module-" + id) : page.locator('[data-region="rail"] [data-module-id="' + id + '"]');
              if (cdp) {
                await expect(target).toBeVisible();
                await target.scrollIntoViewIfNeeded();
                const box = await target.boundingBox();
                if (!box) throw new Error(key);
                await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
                await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
              } else await activate(page, target, input);
              if (narrow) await expect(drawer).toBeHidden();
              const surface = page.getByTestId(id === "mail" ? "mail-workspace" : id + "-module").filter({ visible: true });
              await expect(surface).toBeVisible();
              await expect(surface).toContainText(/\S/);
              if (!narrow) await expect(target).toHaveAttribute("aria-current", "page");
              const notes = page.getByRole("dialog", { name: "笔记列表" });
              if (narrow && id === "notes") await expect(notes).toBeVisible();
              await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
              await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime)).length)).toBe(0);
              await page.screenshot({ path: info.outputPath(key + ".png") });
              await appendFile(
                info.outputPath("inputs.jsonl"),
                JSON.stringify({ host, width, input, id, document: await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, focus: document.activeElement?.tagName })) }) + "\n",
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
