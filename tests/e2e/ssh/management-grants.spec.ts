import { expect, test } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "./workbench.js";

test("SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "settings.update", { patch: { dateTime: { zone: "Asia/Taipei" } } });
    await page.reload();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { id } = await desktopCall<{ id: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "管理授权测试",
    });
    await page.getByRole("button", { name: "MCP 管理", exact: true }).first().click();
    const section = page.getByRole("region", { name: "Vault SSH 配置管理权" });
    const grant = section.getByRole("button", { name: "授予管理权" });
    const dialog = page.getByRole("dialog", { name: "授予 SSH 配置管理权" });
    const save = dialog.getByRole("button", { name: "保存管理授权" });
    await grant.click();
    await desktopCall(page, "gateway.update", { capability: "ssh.hosts.list", exposed: true });
    await expect(dialog.getByRole("alert")).toContainText("授权策略已变化");
    await expect(save).toBeDisabled();
    await dialog.getByRole("button", { name: "取消" }).click();

    await grant.click();
    await dialog.getByLabel("主体", { exact: true }).selectOption(`mcp:${id}`);
    await dialog.getByRole("button", { name: "选择到期日" }).click();
    const today = page.locator("[data-current-day=true]");
    const date = await today.getAttribute("data-calendar-date");
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await today.click();
    await save.click();
    const entry = section
      .getByRole("list", { name: "Vault SSH 配置管理权" })
      .getByRole("listitem")
      .filter({ hasText: "管理授权测试" });
    const end = new Date(Date.parse(date! + "T00:00:00Z") + 86_400_000);
    await expect(entry).toContainText(
      "本库时间 " + end.getUTCFullYear() + "年" + (end.getUTCMonth() + 1) + "月" + end.getUTCDate() + "日 08:00 失效",
    );
    await expect(entry).toContainText("有效");
    expect(await desktopCall(page, "gateway.get")).toMatchObject({
      toolAccess: { resources: { "ssh.management": [{ subject: `mcp:${id}`, expiresOn: date }] } },
    });

    await entry.getByRole("button", { name: /撤销.*管理授权测试/ }).click();
    const revoke = page.getByRole("dialog", { name: "撤销 SSH 配置管理权" });
    await expect(revoke.getByRole("button", { name: "取消" })).toBeFocused();
    await revoke.getByRole("button", { name: "确认撤销" }).click();
    await expect(entry).toHaveCount(0);
    await section.getByRole("button", { name: "恢复管理权" }).click();
    await expect(entry).toContainText("有效");
  } finally {
    await close();
  }
});
