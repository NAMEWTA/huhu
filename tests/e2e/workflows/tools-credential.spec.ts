import { chromium, test, expect, type Page } from "@playwright/test";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { browserBinary } from "../ssh/workbench.js";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

async function openTools(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
  await openModuleFromDrawer(page, "工具");
  const tools = page.getByTestId("tools-module");
  await expect(tools).toBeVisible();
  return {
    tools,
    field: tools.getByLabel("DeepSeek API Key"),
    action: (name: string) => tools.getByRole("button", { name, exact: true }),
  };
}
test("工具凭据只显式保存，并发变更不覆盖，重开后可以移除", async () => {
  test.setTimeout(120_000);
  const fixture = await openRestartableOwnedApp({}, withPluginChoices({ tools: true }));
  try {
    const { page } = fixture;
    const { tools, field, action } = await openTools(page);
    await expect(tools).toContainText("未保存密钥");
    await field.fill("fixture-first");
    await action("保存到资料库").click();
    await expect(field).toHaveValue("");
    await expect(tools).toContainText("当前资料库已保存密钥");
    const state = (target: Page) => call<{ revision: string; state: string }>(target, "tools.deepseek.read", {});
    const first = await state(page);
    expect(first.state).toBe("configured");
    await field.fill("fixture-draft");
    const listener = await startLocalHost(page);
    const browser = await chromium.launch(browserBinary ? { executablePath: browserBinary } : {});
    let external: { revision: string; state: string };
    try {
      const access = await createWebAccess(page, listener, "工具凭据复验");
      const web = await browser.newPage({ viewport: { width: 390, height: 568 }, hasTouch: true });
      await connectWebWorkbench(web, access.link);
      const second = await openTools(web);
      await expect(second.tools).toContainText("当前资料库已保存密钥");
      await expect(second.field).toHaveValue("");
      await second.field.fill("fixture-from-other-window");
      await expect(second.tools).toContainText("默认 Git 同步会携带密钥");
      await expect.poll(() => second.tools.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      await second.action("替换已保存密钥").tap();
      await expect(second.field).toHaveValue("");
      await expect(second.tools).toContainText("当前资料库已保存密钥");
      external = await state(page);
      expect(external.revision).not.toBe(first.revision);
    } finally {
      await browser.close();
      await stopLocalHost(page);
    }
    await expect(action("确认使用新版本")).toBeVisible();
    await expect(action("替换已保存密钥")).toHaveCount(0);
    await expect(field).toHaveValue("fixture-draft");
    expect((await state(page)).revision).toBe(external.revision);
    await action("确认使用新版本").click();
    await action("替换已保存密钥").click();
    await expect(field).toHaveValue("");
    const replaced = await state(page);
    expect(replaced.state).toBe("configured");
    expect(replaced.revision).not.toBe(external.revision);
    await fixture.park();
    const next = await fixture.reopen();
    const reopened = await openTools(next.page);
    await expect(reopened.field).toHaveValue("");
    await expect(reopened.tools).toContainText("当前资料库已保存密钥");
    expect(await state(next.page)).toEqual(replaced);
    await reopened.action("移除已保存密钥").click();
    await reopened.action("确认移除").click();
    await expect(reopened.tools).toContainText("未保存密钥");
    expect((await state(next.page)).state).toBe("unconfigured");
  } finally {
    await fixture.close();
  }
});
