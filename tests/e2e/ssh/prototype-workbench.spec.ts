import { expect, test } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp } from "../helpers/launch.js";
import { desktopCall, sshSetting, sshSidebar } from "./workbench.js";

test("SSH 未连接时只有主机目录，连接后分栏、关闭终端和独立文件保留各自租约", async () => {
  const server = await startFakeSsh({ password: "pw" });
  const { app, page, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1420, 830));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "ssh.hosts.configure", {
      name: "保真验收",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    const sidebar = await sshSidebar(page);
    await expect(sidebar.getByRole("button", { name: "设置", exact: true })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: "端口转发", exact: true })).toHaveCount(0);
    await expect(module.getByRole("tab")).toHaveCount(0);
    await expect(module.getByRole("heading", { name: "连接信息", exact: true })).toBeVisible();
    await expect(module.getByTestId("ssh-route").getByRole("listitem").locator("strong")).toHaveText(["Engine", "保真验收"]);

    await module.getByRole("button", { name: "连接", exact: true }).click();
    await expect(module.getByTestId("ssh-session-tab")).toHaveCount(1);
    const trust = page.getByTestId("hostkey-dialog");
    await expect(trust.getByRole("button", { name: "取消连接", exact: true })).toBeFocused();
    await trust.getByRole("button", { name: "信任并连接", exact: true }).click();

    const terminal = module.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const panel = module.getByRole("complementary", { name: "文件与隧道" });
    const files = panel.getByTestId("files-panel");
    const separator = panel.getByRole("separator", { name: "调整面板宽度" });
    await separator.focus();
    await separator.press("End");
    await expect(separator).toHaveAttribute("aria-valuenow", "640");
    await separator.press("Home");
    await expect(separator).toHaveAttribute("aria-valuenow", "280");

    await module.getByRole("button", { name: "分栏", exact: true }).click();
    await page.getByRole("button", { name: "向右分栏", exact: true }).click();
    await expect(terminal).toHaveCount(2);
    await module
      .getByRole("button", { name: /关闭 Shell/ })
      .first()
      .click();
    await expect(terminal).toHaveCount(1);
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await module.getByRole("button", { name: /关闭 Shell/ }).click();
    await expect(module.getByRole("button", { name: "打开新终端", exact: true })).toBeVisible();

    await files.getByRole("button", { name: "在新页签打开独立文件视图", exact: true }).click();
    await expect(module.getByTestId("ssh-session-tab")).toHaveCount(2);
    await expect(module.getByTestId("ssh-independent-files")).toContainText("原连接在线");
    await module.getByRole("tab", { name: "保真验收", exact: true }).click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await module.getByRole("button", { name: "断开", exact: true }).click();
    await module.getByRole("tab", { name: /^文件 · / }).click();
    await expect(module.getByTestId("ssh-independent-files")).toContainText("原连接已断开");
  } finally {
    await close();
    await server.close();
  }
});

test("SSH 窄容器主机目录有独立开关并可按 Escape 关闭", async () => {
  const { app, page, close } = await openApp();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(820, 660));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    const drawer = module.getByRole("button", { name: "主机目录", exact: true });
    await expect(drawer).toHaveAttribute("aria-expanded", "false");
    const sidebar = await sshSidebar(page);
    await expect(sidebar).toBeVisible();
    await sidebar.getByPlaceholder("搜索主机、地址、备注").focus();
    await page.keyboard.press("Escape");
    await expect(sidebar).toBeHidden();
    await expect(drawer).toBeFocused();
    await page.keyboard.press("Control+k");
    const commands = page.getByRole("dialog", { name: "SSH 命令" });
    await expect(commands.getByRole("button", { name: "打开传输中心", exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("SSH 设置分别保存主机使用范围和 CLI 配置管理权", async () => {
  const { page, close } = await openApp();
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "授权主机",
      host: "grant.example.test",
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await sshSetting(page, "授权");
    const ssh = page.getByTestId("ssh-module");
    await ssh.getByRole("button", { name: "选择授权主机", exact: true }).click();
    const use = page.getByRole("dialog", { name: "使用选定主机", exact: true });
    await use.getByRole("checkbox", { name: "授权主机", exact: true }).check();
    await use.getByRole("button", { name: "保存授权", exact: true }).click();
    await expect(use).toBeHidden();
    await ssh.getByRole("button", { name: "授予管理权", exact: true }).click();
    const manage = page.getByRole("dialog", { name: "授予 Vault SSH 配置管理权", exact: true });
    await manage.getByRole("combobox", { name: "授权主体", exact: true }).selectOption("cli");
    await manage.getByRole("button", { name: "保存授权", exact: true }).click();
    await expect(manage).toBeHidden();
    expect(await desktopCall(page, "gateway.get")).toMatchObject({
      toolAccess: { resources: { "ssh.hosts": [hostId], "ssh.management": [{ subject: "cli", expiresOn: null }] } },
    });

    await ssh.getByRole("button", { name: "撤销 CLI 的管理权", exact: true }).click();
    const revoke = page.getByRole("dialog", { name: "撤销 Vault SSH 配置管理权", exact: true });
    await revoke.getByRole("button", { name: "确认撤销", exact: true }).click();
    await expect(revoke).toBeHidden();
    expect(await desktopCall(page, "gateway.get")).toMatchObject({ toolAccess: { resources: { "ssh.hosts": [hostId], "ssh.management": [] } } });
  } finally {
    await close();
  }
});
