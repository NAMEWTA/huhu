import { expect, test } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { controlledMenu, desktopCall, fileMore, sshSetting, sshSidebar } from "./workbench.js";

test("SSH 未连接时只有主机目录，连接后分栏、关闭终端和独立文件保留各自租约", async () => {
  const server = await startFakeSsh({ password: "pw" });
  const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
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
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    const sidebar = await sshSidebar(page);
    await expect(sidebar.getByRole("button", { name: "设置", exact: true })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: "端口转发", exact: true })).toHaveCount(0);
    await expect(module.getByRole("tab")).toHaveCount(0);
    await expect(module.getByRole("heading", { name: "连接信息", exact: true })).toBeVisible();
    await expect(module.getByTestId("ssh-route").getByRole("listitem").locator("strong")).toHaveText([
      "服务端",
      "保真验收",
    ]);

    await module.getByRole("button", { name: "连接", exact: true }).click();
    await expect(module.getByTestId("ssh-session-tab")).toHaveCount(1);
    const trust = page.getByTestId("hostkey-dialog");
    await expect(trust.getByRole("button", { name: "取消连接", exact: true })).toBeFocused();
    await trust.getByRole("button", { name: "信任并连接", exact: true }).click();

    const terminal = module.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const panel = module.getByRole("complementary", { name: "SSH 面板" });
    const files = panel.getByTestId("files-panel");
    const separator = panel.getByRole("separator", { name: "调整面板宽度" });
    await separator.focus();
    await expect(module.locator(".ssh-session-bar:visible")).toHaveCSS("height", "36px");
    await expect(separator).toHaveAttribute("aria-valuenow", "350");
    await separator.press("End");
    await expect(separator).toHaveAttribute("aria-valuenow", "560");
    await separator.press("Home");
    await expect(separator).toHaveAttribute("aria-valuenow", "220");

    await module.getByRole("button", { name: "会话操作", exact: true }).click();
    await page.getByRole("menuitem", { name: "向右分栏", exact: true }).click();
    await expect(terminal).toHaveCount(2);
    await module
      .getByRole("button", { name: /关闭 Shell/ })
      .first()
      .click();
    await page.getByTestId("ssh-end-session").getByRole("button", { name: "关闭终端", exact: true }).click();
    await expect(terminal).toHaveCount(1);
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await module.getByRole("button", { name: /关闭 Shell/ }).click();
    await page.getByTestId("ssh-end-session").getByRole("button", { name: "关闭终端", exact: true }).click();
    await expect(module.getByRole("button", { name: "打开新终端", exact: true })).toBeVisible();

    await fileMore(files, "在新页签打开独立文件视图");
    await expect(module.getByTestId("ssh-session-tab")).toHaveCount(2);
    await expect(module.getByTestId("ssh-independent-files")).toContainText("原连接在线");
    await module.getByRole("tab", { name: "保真验收", exact: true }).click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await module.getByRole("button", { name: "断开连接", exact: true }).click();
    const disconnect = page.getByTestId("ssh-end-session");
    await expect(disconnect).toContainText("断开会关闭本连接的文件会话");
    await disconnect.getByRole("button", { name: "确认断开", exact: true }).click();
    await expect(disconnect).toBeHidden();
    await module.getByRole("tab", { name: "文件 · 保真验收", exact: true }).click();
    await expect(module.getByTestId("ssh-independent-files")).toContainText("原连接已断开");
  } finally {
    await close();
    await server.close();
  }
});

test("P05 抽屉高度、菜单回焦与独立文件页签", async () => {
  const server = await startFakeSsh({ password: "pw" });
  for (let index = 0; index < 14; index++)
    server.fs.files.set(`/home/test/item-${String(index).padStart(2, "0")}.txt`, Buffer.from("x"));
  server.fs.dirs.add("/home/test/work");
  const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await desktopCall(page, "ssh.hosts.configure", {
      name: "抽屉验收",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(module.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    const panel = module.getByRole("complementary", { name: "SSH 面板" });
    const files = panel.getByTestId("files-panel");
    await expect(files.getByRole("button", { name: "item-00.txt", exact: true })).toBeVisible();

    // 默认宽度与键盘调宽后，文件列表都应占面板高度的至少 75%。
    const separator = panel.getByRole("separator", { name: "调整面板宽度" });
    const geometry: Record<string, unknown>[] = [];
    for (const width of [350, 366]) {
      if (width === 366) await separator.press("ArrowLeft");
      await expect(separator).toHaveAttribute("aria-valuenow", String(width));
      const measured = await files.evaluate((element) => {
        const list = element.querySelector(".ssh-file-list")!;
        const visible = (selector: string) => element.querySelector(selector) !== null;
        return {
          drawer: element.closest("aside")!.getBoundingClientRect().width,
          panel: element.clientHeight,
          list: list.clientHeight,
          scrolls: list.scrollHeight > list.clientHeight,
          noise: visible("[role='search']") || visible(".ssh-file-batch") || visible(".ssh-files-notices"),
        };
      });
      expect(measured.drawer).toBeGreaterThanOrEqual(width - 2);
      expect(measured.drawer).toBeLessThanOrEqual(width + 2);
      expect(measured.noise).toBe(false);
      expect(measured.list / measured.panel).toBeGreaterThanOrEqual(0.75);
      geometry.push({ width, ...measured, ratio: measured.list / measured.panel });
    }
    await test
      .info()
      .attach("p05-drawer-geometry", { body: JSON.stringify(geometry, null, 2), contentType: "application/json" });

    // 单行工具栏保留单一 Tab 入口，混合输入设备也须提供 44px 触摸目标。
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    const toolbar = files.getByRole("toolbar", { name: "远端文件操作" });
    for (const name of ["上传", "新建文件夹", "搜索", "书签", "更多"]) {
      const control = toolbar.getByRole("button", { name, exact: true });
      await expect(control).toHaveAttribute("title", name);
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(coarse ? 44 : 28);
      expect(box.height).toBeLessThanOrEqual(coarse ? 44 : 32);
      expect(box.width).toBeGreaterThanOrEqual(coarse ? 44 : 24);
    }
    await expect(toolbar.locator("button[tabindex='0']")).toHaveCount(1);
    expect(await toolbar.evaluate((element) => element.getBoundingClientRect().height)).toBeLessThanOrEqual(
      coarse ? 46 : 40,
    );
    await expect(files.getByRole("button", { name: "后退", exact: true })).toBeDisabled();
    await expect(files.getByRole("navigation", { name: "远端路径导航" })).toBeVisible();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");

    // 更多菜单：ArrowDown 打开并进入第一项，位于视口内，Esc 关闭并回焦触发器。
    const more = toolbar.getByRole("button", { name: "更多", exact: true });
    await more.focus();
    await page.keyboard.press("ArrowDown");
    const menu = await controlledMenu(more);
    await expect(menu).toHaveAccessibleName("更多");
    await expect(menu.getByRole("menuitem", { name: "新建文件", exact: true })).toBeFocused();
    const bounds = (await menu.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1280);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(800);
    await expect(menu.getByRole("menuitemcheckbox", { name: "显示隐藏文件", exact: true })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // 抽屉绑定了活动 Shell，目录跟随可用；默认偏好只开了 Shell → 文件一个方向，菜单显示混合态而不是未勾选。
    const follow = menu.getByRole("menuitemcheckbox", { name: "终端与目录跟随", exact: true });
    await expect(follow).toBeEnabled();
    await expect(follow).toHaveAttribute("aria-checked", "mixed");
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "在新页签打开独立文件视图", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();

    // 二级对话框：Esc 关闭后焦点回到触发器。
    await fileMore(files, "新建符号链接");
    const link = page.getByRole("dialog", { name: "新建符号链接" });
    await expect(link).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(link).toBeHidden();
    await expect(more).toBeFocused();

    // 搜索与地址编辑都在单行内展开，Esc 取消并回到触发器。
    await toolbar.getByRole("button", { name: "搜索", exact: true }).click();
    await expect(files.getByRole("search")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(files.getByRole("search")).toHaveCount(0);
    await expect(toolbar.getByRole("button", { name: "搜索", exact: true })).toBeFocused();

    // 勾选后在列表原位出现批量栏，清除后收起。
    await files.getByRole("checkbox", { name: "选择 item-00.txt" }).check();
    const batch = files.getByRole("toolbar", { name: "已选文件" });
    await expect(batch).toContainText("已选 1 项");
    const selectAll = files.getByRole("checkbox", { name: "选择全部可见文件" });
    await expect(selectAll).toHaveJSProperty("indeterminate", true);
    await selectAll.check();
    await expect(batch).toContainText("已选 15 项");
    await expect(files.getByTestId("files-row").filter({ hasText: "item-00.txt" })).toHaveAttribute(
      "data-selected",
      "true",
    );
    await batch.getByRole("button", { name: "清除选择", exact: true }).click();
    await expect(batch).toHaveCount(0);

    // 抽屉四个页签按确认原型排列：文件 | 隧道 | 监控 | 传输；监控与传输复用既有采样控制和传输队列。
    const drawerTabs = panel.getByRole("tablist", { name: "右侧面板" });
    await expect(drawerTabs.getByRole("tab")).toHaveText(["文件", "隧道", "监控", "传输"]);
    await drawerTabs.getByRole("tab", { name: "监控", exact: true }).click();
    const monitor = panel.getByTestId("ssh-monitor-sidebar");
    await expect(monitor).toBeVisible();
    await expect(monitor.getByRole("tablist", { name: "采样周期" })).toBeVisible();
    await expect(files).toBeHidden();
    await drawerTabs.getByRole("tab", { name: "传输", exact: true }).click();
    await expect(panel.getByTestId("ssh-transfer-center")).toBeVisible();
    await expect(monitor).toHaveCount(0);
    await drawerTabs.getByRole("tab", { name: "文件", exact: true }).click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    // 底栏的传输中心入口仍然可用。
    await expect(panel.getByRole("button", { name: "传输中心", exact: true })).toBeVisible();

    const terminal = module.getByTestId("terminal-view");
    const scrollbackSearch = terminal.getByRole("button", { name: "查找终端回滚", exact: true });
    const move = module.getByRole("button", { name: "将终端移至新窗口", exact: true });
    await expect(scrollbackSearch).toBeVisible();
    await expect(move).toBeVisible();
    const output = await terminal.getByRole("application").boundingBox();
    for (const control of [scrollbackSearch, move]) {
      const box = (await control.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(output!.y);
    }

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setMinimumSize(320, 568);
      win.setContentSize(580, 800);
    });
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(580);
    const panelToggle = module.getByRole("button", { name: "切换文件面板", exact: true });
    await expect(panelToggle).toHaveAttribute("aria-expanded", "false");
    await panelToggle.click();
    await more.press("ArrowDown");
    const drawerMenu = await controlledMenu(more);
    await page.keyboard.press("Escape");
    await expect(drawerMenu).toBeHidden();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800));
    await expect(module.locator(".ssh-connection-workspace:visible")).toHaveAttribute("data-view", "split");
    await expect(panelToggle).toHaveAttribute("aria-expanded", "true");
    await expect(module.locator(".ssh-panel-dock .ssh-session-panel")).toBeVisible();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");

    // 独立文件页签沿用同一地址栏与工具栏。
    await fileMore(files, "在新页签打开独立文件视图");
    const independent = module.getByTestId("ssh-independent-files").filter({ visible: true });
    const standalone = independent.getByTestId("files-panel");
    await expect(standalone.getByRole("toolbar", { name: "远端文件操作" })).toBeVisible();
    await expect(standalone.getByRole("navigation", { name: "远端路径导航" })).toBeVisible();
    await expect(standalone.getByRole("button", { name: "item-00.txt", exact: true })).toBeVisible();
    const standaloneMore = standalone.getByRole("button", { name: "更多", exact: true });
    await standaloneMore.click();
    const standaloneMenu = await controlledMenu(standaloneMore);
    await expect(standaloneMenu.getByRole("menuitem", { name: "在新页签打开独立文件视图" })).toHaveCount(0);
    await page.keyboard.press("Escape");
  } finally {
    await close();
    await server.close();
  }
});

test("SSH 主机目录在 819 和 820px 可按 Escape 关闭，821px 恢复桌面", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    const cdp = await page.context().newCDPSession(page);
    const resize = (width: number) =>
      cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 660, deviceScaleFactor: 1, mobile: false });
    await resize(821);
    const drawer = module.getByRole("button", { name: "主机目录", exact: true });
    await expect(drawer).toHaveCount(0);
    await expect(module.getByRole("complementary", { name: "远程连接" })).toBeVisible();
    for (const width of [819, 820]) {
      await resize(width);
      await expect(drawer).toHaveAttribute("aria-expanded", "false");
      const sidebar = await sshSidebar(page);
      await expect(sidebar).toBeVisible();
      const search = sidebar.getByPlaceholder("搜索主机、地址、备注");
      await search.focus();
      await expect(search).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(sidebar).toBeHidden();
      await expect(drawer).toHaveAttribute("aria-expanded", "false");
      await expect(drawer).toBeFocused();
    }
    await resize(821);
    await expect(drawer).toHaveCount(0);
    await expect(module.getByRole("complementary", { name: "远程连接" })).toBeVisible();
    await page.keyboard.press("Control+k");
    const commands = page.getByRole("dialog", { name: "SSH 命令" });
    await expect(commands.getByRole("button", { name: "打开传输中心", exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("SSH 设置分别保存主机使用范围和 CLI 配置管理权", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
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
    await desktopCall(page, "access.keys.create", { purpose: "web", name: "浏览器工作台" });
    await desktopCall(page, "access.keys.create", { purpose: "tool", name: "SSH 客户端" });
    await sshSetting(page, "授权");
    const ssh = page.getByTestId("ssh-module");
    await ssh.getByRole("button", { name: "选择授权主机", exact: true }).click();
    const use = page.getByRole("dialog", { name: "使用选定主机", exact: true });
    await use.getByRole("checkbox", { name: "授权主机", exact: true }).check();
    await use.getByRole("button", { name: "保存授权", exact: true }).click();
    await expect(use).toBeHidden();
    await ssh.getByRole("button", { name: "授予管理权", exact: true }).click();
    const manage = page.getByRole("dialog", { name: "授予 Vault SSH 配置管理权", exact: true });
    const subjects = manage.getByRole("combobox", { name: "授权主体", exact: true });
    await expect(subjects.getByRole("option", { name: "SSH 客户端" })).toHaveCount(1);
    await expect(subjects.getByRole("option", { name: "浏览器工作台" })).toHaveCount(0);
    await subjects.selectOption("cli");
    await manage.getByRole("button", { name: "保存授权", exact: true }).click();
    await expect(manage).toBeHidden();
    expect(await desktopCall(page, "gateway.get")).toMatchObject({
      toolAccess: { resources: { "ssh.hosts": [hostId], "ssh.management": [{ subject: "cli", expiresOn: null }] } },
    });

    await ssh.getByRole("button", { name: "撤销 CLI 的管理权", exact: true }).click();
    const revoke = page.getByRole("dialog", { name: "撤销 Vault SSH 配置管理权", exact: true });
    await revoke.getByRole("button", { name: "确认撤销", exact: true }).click();
    await expect(revoke).toBeHidden();
    expect(await desktopCall(page, "gateway.get")).toMatchObject({
      toolAccess: { resources: { "ssh.hosts": [hostId], "ssh.management": [] } },
    });
  } finally {
    await close();
  }
});
