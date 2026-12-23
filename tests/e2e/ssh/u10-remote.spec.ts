import { expect, test, type Page } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall, sshSidebar } from "./workbench.js";

async function configure(page: Page, port: number, name: string) {
  await desktopCall(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ purpose: "password", action: "replace", value: "fixture" }],
  });
}

test("U10 窄屏菜单、拒绝与重新核对、编辑取消和分栏回焦", async () => {
  const server = await startFakeSsh({ password: "fixture" });
  try {
    const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
    try {
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await configure(page, server.port, "窄屏测试主机");
      await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
      const module = page.getByTestId("ssh-module");
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 820,
        deviceScaleFactor: 1,
        mobile: false,
      });
      const sidebar = await sshSidebar(page);
      const row = sidebar.getByRole("button", { name: /^窄屏测试主机 127/ });
      await row.press("Shift+F10");
      await expect(page.getByRole("menuitem", { name: "连接", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(row).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(module.getByRole("button", { name: "主机目录", exact: true })).toBeFocused();
      expect(server.conns).toHaveLength(0);

      await module.getByRole("button", { name: "连接", exact: true }).click();
      const trust = page.getByTestId("hostkey-dialog");
      await expect(trust.getByRole("button", { name: "取消连接", exact: true })).toBeFocused();
      await expect(trust).toContainText("fixture@127.0.0.1:" + server.port);
      await expect(trust).toContainText(server.fingerprint);
      expect(await trust.locator(".ssh-key-details").evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(
        true,
      );
      await trust.getByRole("button", { name: "拒绝并取消" }).click();
      await expect(module.getByRole("alert")).toContainText("已拒绝主机指纹");
      await expect(module.getByTestId("terminal-view")).toHaveCount(0);
      await expect(module.locator(".ssh-module-status")).toContainText("0 个连接");
      await module.getByRole("button", { name: "重新连接", exact: true }).click();
      await expect(trust).toContainText(server.fingerprint);
      await trust.getByRole("button", { name: "信任并连接" }).click();

      const session = module.locator(".ssh-connection-workspace:visible");
      await expect(session.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      const views = session.getByRole("tablist", { name: "会话视图" });
      await expect(views.getByRole("tab")).toHaveText(["Shell", "并排", "SFTP"]);
      await session.getByRole("button", { name: "连接信息" }).click();
      await page.getByRole("group", { name: "连接信息" }).getByRole("button", { name: "主机概况" }).click();
      await expect(session.locator(".ssh-host-details")).toContainText(server.fingerprint);
      await session.getByTestId("ssh-host-edit").click();
      const editor = page.getByTestId("ssh-host-dialog");
      await expect(editor.locator('input[name="name"]')).toBeFocused();
      await editor.locator('input[name="user"]').fill("changed");
      await expect(editor.getByTestId("ssh-host-save")).toBeDisabled();
      await editor.getByRole("button", { name: "取消", exact: true }).click();
      await expect(session.getByTestId("ssh-host-edit")).toBeFocused();
      await expect(session.locator(".ssh-host-details")).toContainText("fixture");
      await session.getByRole("button", { name: "返回会话文件" }).click();
      await expect(session).toHaveAttribute("data-view", "files");
      const toggle = views.getByRole("tab", { name: "并排" });
      await toggle.click();
      const panel = session.getByRole("dialog", { name: "SSH 面板" });
      await expect(panel.getByTestId("files-path")).toHaveText("/home/test");
      await expect(session.getByRole("dialog", { name: "SSH 面板" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      expect(server.conns).toHaveLength(2);
      const previous = await session.getAttribute("data-connection");
      server.conns.at(-1)!.end();
      await expect(module.getByTestId("terminal-view")).toHaveCount(0);
      await module.getByRole("button", { name: "重新连接", exact: true }).click();
      await expect(session.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      await expect(session).not.toHaveAttribute("data-connection", previous!);
      await expect(trust).toBeHidden();
      expect(server.conns).toHaveLength(3);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
});

test("U10 从已连接恢复终端、文件目录和传输入口，同机分栏分别关闭", async () => {
  const server = await startFakeSsh({ password: "fixture" });
  server.fs.dirs.add("/home/test/work");
  const other = await startFakeSsh({ password: "fixture" });
  try {
    const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
    try {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1420, 900));
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
      await configure(page, server.port, "A 会话");
      await configure(page, other.port, "B 目录");
      const remote = page.getByRole("button", { name: "远程连接", exact: true }).first();
      await remote.click();
      const module = page.getByTestId("ssh-module");
      const sidebar = await sshSidebar(page);
      await sidebar
        .getByRole("button", { name: /^A 会话 127/ })
        .first()
        .click();
      await module.getByRole("button", { name: "连接", exact: true }).click();
      await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接" }).click();
      const session = module.locator(".ssh-connection-workspace:visible");
      const views = session.getByRole("tablist", { name: "会话视图" });
      const terminal = session.getByTestId("terminal-view");
      await expect(terminal).toHaveAttribute("data-state", "open");
      const connection = (await session.getAttribute("data-connection"))!;
      const shell = (await session.locator(".ssh-terminal-pane").getAttribute("data-session-id"))!;
      const connected = sidebar.getByRole("navigation", { name: "已连接" });
      const link = connected.getByRole("button").first();
      await expect(link).toHaveAttribute("data-session-id", shell);
      await views.getByRole("tab", { name: "Shell", exact: true }).click();
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("pending-u10");
      await expect(terminal.locator(".xterm-rows")).toContainText("pending-u10");
      await views.getByRole("tab", { name: "SFTP" }).click();
      const files = session.getByTestId("files-panel");
      await files.getByRole("button", { name: "work", exact: true }).click();
      await expect(files.getByTestId("files-path")).toHaveText("/home/test/work");
      const attachment = session.locator('[data-panel="files"]');
      await expect(attachment).toHaveAttribute("data-file-session-id", /.+/);
      const fileId = (await attachment.getAttribute("data-file-session-id"))!;
      const channels = server.sftpChannels().opened;
      await views.getByRole("tab", { name: "并排" }).click();
      const separator = session.getByRole("separator", { name: "调整面板宽度" });
      await separator.press("Home");
      await expect(separator).toHaveAttribute("aria-valuenow", "220");
      await session.getByRole("tablist", { name: "右侧面板" }).getByRole("tab", { name: "监控" }).click();
      await expect(session.getByTestId("ssh-monitor-sidebar")).toBeVisible();
      await sidebar.getByRole("button", { name: "设置", exact: true }).click();
      await module.getByRole("button", { name: "返回会话" }).click();
      await expect(session).toHaveAttribute("data-view", "split");
      const transfers = session.getByRole("button", { name: "会话操作", exact: true });
      await transfers.click();
      await page.getByRole("menuitem", { name: "传输中心", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "传输中心" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(transfers).toBeFocused();
      await sidebar
        .getByRole("button", { name: /^B 目录 127/ })
        .first()
        .click();
      await expect(module.getByRole("heading", { name: "B 目录" })).toBeVisible();
      await page.getByRole("button", { name: "任务", exact: true }).first().click();
      await expect(module).toBeHidden();
      await remote.click();
      await sidebar.getByRole("textbox", { name: "搜索主机、地址、备注" }).fill("无匹配");
      await link.click();
      await expect(session).toHaveAttribute("data-connection", connection);
      await expect(session.locator(".ssh-terminal-pane")).toHaveAttribute("data-session-id", shell);
      await expect(terminal.locator(".xterm-rows")).toContainText("pending-u10");
      await expect(attachment).toHaveAttribute("data-file-session-id", fileId);
      await expect(files.getByTestId("files-path")).toHaveText("/home/test/work");
      expect(server.conns).toHaveLength(1);
      expect(server.sftpChannels().opened).toBe(channels);

      await session.getByRole("button", { name: "会话操作", exact: true }).press("ArrowDown");
      await page.getByRole("menuitem", { name: "向右分栏" }).click();
      await expect(connected.getByRole("button")).toHaveCount(2);
      await connected.locator('[data-session-id="' + shell + '"]').click();
      await expect(session.locator('[data-focused="true"]')).toHaveAttribute("data-session-id", shell);
      await views.getByRole("tab", { name: "Shell", exact: true }).click();
      const second = (await session.locator(".ssh-terminal-pane").last().getAttribute("data-session-id"))!;
      expect(second).not.toBe(shell);
      await connected.locator('[data-session-id="' + second + '"]').click();
      await views.getByRole("tab", { name: "并排" }).click();
      await sidebar.getByRole("button", { name: "清空搜索" }).click();
      await sidebar
        .getByRole("button", { name: /^B 目录 127/ })
        .first()
        .click();
      await expect(module.getByRole("heading", { name: "B 目录" })).toBeVisible();
      const focused = session.locator('.ssh-terminal-pane[data-focused="true"]');
      await connected.locator('[data-session-id="' + shell + '"]').click();
      await expect(focused).toHaveAttribute("data-session-id", shell);
      await expect(session).toHaveAttribute("data-view", "terminal");
      await expect(focused.locator(".xterm-rows")).toContainText("pending-u10");
      await connected.locator('[data-session-id="' + second + '"]').click();
      await expect(focused).toHaveAttribute("data-session-id", second);
      await expect(session).toHaveAttribute("data-view", "split");
      await focused.getByRole("button", { name: /关闭 Shell/ }).click();
      await page.getByTestId("ssh-end-session").getByRole("button", { name: "关闭终端", exact: true }).click();
      await expect(connected.getByRole("button")).toHaveCount(1);
      await expect(link).toHaveAttribute("data-session-id", shell);
      await expect(terminal).toHaveAttribute("data-state", "open");
      await sidebar
        .getByRole("button", { name: /^B 目录 127/ })
        .first()
        .click();
      await module.getByRole("button", { name: "连接", exact: true }).click();
      const secondTrust = page.getByTestId("hostkey-dialog");
      await expect(secondTrust).toContainText(other.fingerprint);
      await secondTrust.getByRole("button", { name: "仅本次信任" }).click();
      await expect(terminal).toHaveAttribute("data-state", "open");
      const otherConnection = (await session.getAttribute("data-connection"))!;
      expect(otherConnection).not.toBe(connection);
      await connected.locator('[data-session-id="' + shell + '"]').click();
      await expect(session).toHaveAttribute("data-connection", connection);
      await module.getByTestId("ssh-session-tab").filter({ hasText: "A 会话" }).hover();
      const closeTab = module.getByRole("button", { name: "关闭 A 会话", exact: true });
      const hostId = (await closeTab.getAttribute("data-close-tab"))!;
      await closeTab.click();
      const confirmation = page.getByRole("dialog", { name: "关闭「A 会话」？" });
      await expect(confirmation).toContainText("结束 1 个运行中的终端");
      const added = await desktopCall<{ id: string }>(page, "ssh.shells.open", { hostId });
      await confirmation.getByRole("button", { name: "关闭", exact: true }).filter({ hasText: "关闭" }).click();
      await expect(module.getByRole("alert").filter({ hasText: "请重新核对" })).toBeVisible();
      const live = await desktopCall<{ id: string; state: string }[]>(page, "ssh.shells.list", { hostId });
      expect(
        live
          .filter(({ state }) => state === "running")
          .map(({ id }) => id)
          .sort(),
      ).toEqual([shell, added.id].sort());
      await expect(session).toHaveAttribute("data-connection", connection);
      await session.getByRole("button", { name: "断开连接", exact: true }).click();
      await page.getByTestId("ssh-end-session").getByRole("button", { name: "断开并结束终端" }).click();
      await expect(connected.getByRole("button")).toHaveCount(1);
      await expect(session.getByTestId("terminal-view")).toHaveCount(0);
      await expect(module.getByRole("button", { name: "重新连接", exact: true })).toBeVisible();
      await connected.getByRole("button", { name: /B 目录/ }).click();
      await expect(session).toHaveAttribute("data-connection", otherConnection);
      await expect(terminal).toHaveAttribute("data-state", "open");
      expect(other.conns).toHaveLength(1);
    } finally {
      await close();
    }
  } finally {
    await other.close();
    await server.close();
  }
});
