import { chromium, expect, test, type WebSocketRoute } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openOwnedApp } from "../helpers/launch.js";
import { createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
test("A17 独立 Web 深链登录、断连恢复与返回原目标，主动重登保留草稿", async () => {
  test.setTimeout(180_000);
  const file = "重连样本.md";
  const desktop = await openOwnedApp({}, (dir) => writeFileSync(join(dir, file), "# 断线演练\n\n保存的原文\n"));
  try {
    await engineReady(desktop.page);
    await desktop.page.getByTestId("rail-module-settings").click();
    await desktop.page.getByTestId("settings-nav-editor").click();
    const autosave = desktop.page.getByRole("switch", { name: "自动保存" });
    if (await autosave.isChecked()) await autosave.click();
    await expect(autosave).not.toBeChecked();
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A17 连接夹具");
    const browser = await chromium.launch({ headless: true });
    try {
      const web = await browser.newPage({
        viewport: { width: 375, height: 760 },
        hasTouch: true,
        reducedMotion: "reduce",
      });
      const deep = new URL("/notes/" + encodeURIComponent(file), access.origin);
      const key = new URLSearchParams(new URL(access.link).hash.slice(1)).get("key")!;
      let pair: { client: WebSocketRoute; server: WebSocketRoute } | undefined;
      let offline = false;
      await web.routeWebSocket(/\/ws\/events(?:\?|$)/, (client) => {
        if (offline) return client.close();
        pair = { client, server: client.connectToServer() };
      });
      const disconnect = async () => {
        offline = true;
        const old = pair!;
        pair = undefined;
        await old.client.close();
        await old.server.close();
      };
      const field = web.getByLabel("网页访问密钥", { exact: true });
      const login = async () => {
        await expect(field).toBeVisible();
        await expect(web.getByRole("button", { name: /打开资料库|新建资料库|导入资料库/ })).toHaveCount(0);
        await field.fill(key);
        await field.press("Enter");
        await engineReady(web);
        await expect(web).toHaveURL(deep.href);
      };
      await web.goto(deep.href);
      await login();
      const editor = web.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(editor).toContainText("保存的原文");
      await web.reload();
      await expect(editor).toContainText("保存的原文");
      await expect(web).toHaveURL(deep.href);
      await editor.click();
      await web.keyboard.press("ControlOrMeta+End");
      await web.keyboard.insertText("本页末稿");
      await web.getByRole("button", { name: "退出登录", exact: true }).click();
      const logout = web.getByRole("dialog", { name: "退出 Web 工作台？" });
      await expect(logout.getByRole("radio")).toHaveCount(3);
      await logout.getByRole("button", { name: "取消", exact: true }).click();
      await expect(web.getByRole("button", { name: "退出登录", exact: true })).toBeFocused();
      await disconnect();
      const retry = web.getByRole("button", { name: "重新连接", exact: true });
      await expect(retry).toBeVisible();
      await expect(web.getByRole("button", { name: "重启引擎" })).toHaveCount(0);
      await expect(editor).toContainText("本页末稿");
      offline = false;
      await retry.click();
      await expect(retry).toBeHidden();
      await expect(editor).toContainText("本页末稿");
      await expect(web).toHaveURL(deep.href);
      await disconnect();
      await web.getByRole("button", { name: "重新登录", exact: true }).click();
      await expect(field).toBeVisible();
      await expect(editor).toHaveCount(0);
      await expect(web).toHaveURL(deep.href);
      expect(
        await web.evaluate(() =>
          Object.keys(localStorage).some(
            (k) => k.startsWith("huhu:web-draft:") && localStorage.getItem(k)?.includes("本页末稿"),
          ),
        ),
      ).toBe(true);
      offline = false;
      await login();
      await expect(editor).not.toContainText("本页末稿");
      await web.getByTestId("note-draft-restore").click();
      await expect(editor).toContainText("本页末稿");
    } finally {
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
