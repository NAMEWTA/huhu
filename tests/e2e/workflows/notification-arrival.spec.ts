import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { PlanMutationResultSchema } from "../../../packages/contracts/src/index.js";
import {
  webKeyLink,
  type AccessKeyCreateResult,
  type PublicHostStatus,
} from "../../../packages/contracts/src/public-host.js";
import { NotificationStore, type Notification } from "../../../packages/kernel/src/notifications.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { rmTree } from "../helpers/launch.js";
import { connectWebWorkbench, engineCall } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

test("A18 通知胶囊只为实时新未读轻摆，首行原生滚动与把手单向上滑互不干扰", async ({ browser }) => {
  test.setTimeout(90000);
  const root = mkdtempSync(path.join(tmpdir(), "huhu-notice-arrival-"));
  const vaultPath = path.join(root, "fixture");
  const device = path.join(root, "device");
  mkdirSync(device);
  seedPluginPreferences(vaultPath, { automations: true, tasks: true });
  const notices = new NotificationStore(path.join(vaultPath, ".huhu", "notifications.ndjson"));
  for (let n = 0; n < 18; n++) notices.create({ module: "tasks", title: "核对条目 " + n });
  const engine = await boot({
    vaultPath,
    desktopUserData: device,
    create: true,
    moduleCredentialProtection: new TestProtection(device),
    webAssetsDir: path.resolve(import.meta.dirname, "../../../apps/web/dist"),
  });
  try {
    const status = await engineCall<PublicHostStatus>(engine, "host.configure", {
      enabled: true,
      bind: "127.0.0.1",
      port: 0,
    });
    const key = await engineCall<AccessKeyCreateResult>(engine, "access.keys.create", {
      name: "通知轻摆",
      purpose: "web",
    });
    const link = webKeyLink(status, key.token);
    if (!link) throw new Error("缺少本机 Web 测试入口");
    const page = await browser.newPage({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 720 },
      reducedMotion: "no-preference",
    });
    try {
      await page.addInitScript(() => {
        const recordSwing = (e: AnimationEvent) => {
          if (
            !(e.target instanceof Element) ||
            !e.target.closest('[data-testid="bell"]') ||
            e.animationName !== "shell-state-settle"
          )
            return;
          const data = document.documentElement.dataset;
          const key = e.type === "animationstart" ? "bellSwings" : "bellSettled";
          data[key] = String(Number(data[key] ?? 0) + 1);
        };
        document.addEventListener("animationstart", recordSwing, true);
        document.addEventListener("animationend", recordSwing, true);
      });
      await connectWebWorkbench(page, link);
      const bell = page.getByTestId("bell");
      const panel = page.getByTestId("notification-panel");
      const swings = () => page.evaluate(() => Number(document.documentElement.dataset["bellSwings"] ?? 0));
      await expect(bell).toHaveAccessibleName("通知，18 条未读");
      await bell.tap();
      await expect(panel).toBeVisible();
      await panel.evaluate(async (node) => {
        await Promise.allSettled(node.getAnimations({ subtree: true }).map((a) => a.finished));
      });
      expect(await swings()).toBe(0);
      const body = panel.locator(".hu-slide-drawer-body");
      const rect = (await body.boundingBox())!;
      expect(await body.evaluate((node) => node.scrollTop)).toBe(0);
      const session = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0, y = 0) =>
        session.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchStart" || type === "touchMove" ? [{ x, y }] : [],
        });
      const y = rect.y + rect.height * 0.7;
      await touch("touchStart", 195, y);
      for (const up of [20, 50, 85, 120]) await touch("touchMove", 195, y - up);
      await touch("touchEnd");
      await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      await expect(panel).toBeVisible();
      const handle = (await panel.locator("[data-top-drag-handle]").boundingBox())!;
      const hx = handle.x + handle.width / 2,
        hy = handle.y + handle.height / 2;
      await touch("touchStart", hx, hy);
      await touch("touchMove", hx + 125, hy - 63);
      await expect(panel).not.toHaveAttribute("data-dragging", "");
      await touch("touchEnd");
      await expect(panel).toBeVisible();
      await touch("touchStart", hx, hy);
      await touch("touchMove", hx, hy - 71);
      await expect(panel).toHaveAttribute("data-dragging", "");
      await touch("touchCancel");
      await expect(panel).not.toHaveAttribute("data-dragging", "");
      await expect
        .poll(async () => (await panel.locator("[data-top-drag-handle]").boundingBox())?.y)
        .toBeCloseTo(handle.y, 0);
      await touch("touchStart", hx, hy);
      await touch("touchMove", hx, hy - 80);
      await touch("touchEnd");
      await expect(panel).toBeHidden();
      await expect(bell).toBeFocused();
      await session.detach();
      const list = () => engineCall<Notification[]>(engine, "notifications.list", {});
      expect((await list()).filter((row) => !row.read)).toHaveLength(18);
      const saved = PlanMutationResultSchema.parse(
        await engineCall(engine, "automations.plans.createUser", {
          actionId: "automations.reminder.notify",
          target: { kind: "vault", id: engine.vault.id },
          trigger: { kind: "interval", every: 24, unit: "hours" },
          params: { text: "核对提醒", mode: "notification" },
          intent: "enabled",
          intentId: randomUUID(),
        }),
      );
      if (saved.outcome !== "completed") throw new Error("未能创建测试提醒");
      const receipt = PlanMutationResultSchema.parse(
        await engineCall(engine, "automations.plans.runNow", {
          planId: saved.plan.planId,
          expectedRevision: saved.plan.revision,
          intentId: randomUUID(),
        }),
      );
      expect(receipt.outcome).toBe("admitted");
      await expect(bell).toHaveAccessibleName("通知，19 条未读", { timeout: 15000 });
      await expect.poll(swings).toBe(1);
      await expect(page.locator("html")).toHaveAttribute("data-bell-settled", "1");
      await expect(bell.locator("[data-bell-arrival]")).toHaveCount(0);
      expect(await swings()).toBe(1);
      const [fresh] = await list();
      expect(fresh?.read).toBe(false);
      await page.reload();
      await engineReady(page);
      await expect(bell).toHaveAccessibleName("通知，19 条未读");
      await bell.tap();
      await expect(panel.getByTestId("notice-item")).toHaveCount(19);
      expect(await swings()).toBe(0);
      await panel.getByRole("button", { name: "关闭通知" }).tap();
      await expect(panel).toBeHidden();
      expect((await list())[0]).toEqual(fresh);
    } finally {
      await page.close();
    }
  } finally {
    await engine.shutdown();
    rmTree(root);
  }
});
