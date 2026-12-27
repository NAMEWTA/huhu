import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, root, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const artifacts = process.env["HUHU_U0_DESKTOP_APP"] ?? root;

test("T3 homecli 对齐、路径复制回执与真实终端保留", async () => {
  test.setTimeout(120_000);
  const { app, page, vault, close } = await openApp({}, withPluginChoices({ homecli: true }, undefined), artifacts);
  try {
    await engineReady(page);
    const directory = path.join(vault, "用于核对窄窗路径缩短行为的工作区目录".repeat(3), "保留的工作目录");
    mkdirSync(directory, { recursive: true });
    await call(page, "homecli.workspaces.local.save", { name: "布局与复制验收", root: directory });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const module = page.getByTestId("homecli-module");
    const space = module.getByTestId("homecli-space-item").filter({ hasText: "布局与复制验收" });
    await space.click();
    await module.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const terminal = module.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    const windows = process.platform === "win32";
    if (windows) await expect(terminal.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await terminal.evaluate((element) => {
      element.dataset["t3Continuity"] = "original";
    });

    const project = space.locator("xpath=ancestor::li[1]");
    const collapse = project.getByRole("button", { name: "收起 布局与复制验收 项目", exact: true });
    await expect(collapse).toHaveAttribute("aria-expanded", "true");
    await collapse.click();
    const expand = project.getByRole("button", { name: "展开 布局与复制验收 项目", exact: true });
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expand.click();
    const session = project.getByTestId("space-session").first();
    await expect(session).toHaveAccessibleName(/^打开会话 .+/u);
    await space.hover();
    await expect(collapse).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await collapse.press("Enter");
    await expect(session).toBeHidden();
    await expect(expand).toBeFocused();
    await expand.press("Space");
    await expect(session).toBeVisible();
    await expect(space).toHaveAttribute("aria-pressed", "true");
    await expect(session.locator("time")).toHaveAttribute("datetime", /\d{4}-\d{2}-\d{2}/u);
    const filesTab = module.getByRole("button", { name: "工作区工具", exact: true });
    await filesTab.click();
    const groupTitles = module.locator(".homecli-tool-group-head strong");
    await expect(groupTitles).toHaveText(["工作区文件", "Git 变更", "预览与审查"]);
    const titleStarts = await groupTitles.evaluateAll((titles) =>
      titles.map((title) => title.getBoundingClientRect().left),
    );
    expect(Math.max(...titleStarts) - Math.min(...titleStarts)).toBeLessThanOrEqual(1);
    await filesTab.click();
    await expect(module.getByRole("complementary", { name: "工作区文件", exact: true })).toBeHidden();
    const cdp = await page.context().newCDPSession(page);
    for (const width of [320, 390, 819, 820]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 760, deviceScaleFactor: 1, mobile: false });
      const trigger = module.getByRole("button", { name: "会话导航", exact: true });
      const drawer = page.getByTestId("homecli-sidebar-drawer");
      await trigger.click();
      await expect(drawer).toBeVisible();
      const focusedCurrent = drawer.locator(":focus");
      await expect(focusedCurrent).toHaveAttribute("aria-current", "true");
      if (width === 320) await page.keyboard.press("Escape");
      if (width === 390) await drawer.getByRole("button", { name: "关闭会话导航" }).click();
      if (width >= 819) {
        await expect.poll(async () => (await drawer.boundingBox())!.x).toBeCloseTo(0, 0);
        const { x, y, width: drawerWidth, height } = (await drawer.boundingBox())!;
        const right = x + drawerWidth;
        expect(right).toBeLessThan(width);
        await page.mouse.click((right + width) / 2, y + height / 2);
      }
      await expect(drawer, `${width}px 的会话导航应关闭`).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(terminal).toHaveAttribute("data-t3-continuity", "original");
      if (width !== 390) continue;
      const row = module.getByTestId("homecli-current-directory");
      const copy = row.getByRole("button", { name: "复制工作目录", exact: true });
      const tail = row.locator(".homecli-directory-tail");
      await expect(tail).toHaveText("保留的工作目录");
      const tailBox = (await tail.boundingBox())!;
      const copyBox = (await copy.boundingBox())!;
      expect(tailBox.x + tailBox.width).toBeLessThanOrEqual(copyBox.x);
      expect(tailBox.y).toBeLessThanOrEqual(copyBox.y + copyBox.height);
      expect(tailBox.y + tailBox.height).toBeGreaterThanOrEqual(copyBox.y);
      await copy.click();
      await expect(row.getByRole("status")).toHaveText("已复制");
      expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(directory);
      await expect(row.locator(".hu-copy-feedback")).toHaveAttribute("data-status", "idle");
    }
    await module.getByRole("button", { name: "会话导航", exact: true }).click();
    await expect(page.getByTestId("homecli-sidebar-drawer")).toBeVisible();
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 821,
      height: 760,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await expect(page.getByTestId("homecli-sidebar-drawer")).toHaveCount(0);
    await expect(module.getByRole("complementary", { name: "Home CLI 导航" })).toBeVisible();
    await expect(terminal).toHaveAttribute("data-t3-continuity", "original");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const input = terminal.locator(".xterm-helper-textarea");
    await input.focus();
    await expect(input).toBeFocused();
    // 只有 Shell 执行后才拼出完整标记，换行的命令回显不能冒充输出。
    await input.pressSequentially(windows ? "'T3-WORKSPACE-' + 'PTY'" : "printf '%s%s\\n' T3-WORKSPACE- PTY");
    await input.press("Enter");
    const output = terminal.locator(".xterm-rows > div").filter({ hasText: /^\s*T3-WORKSPACE-PTY\s*$/u });
    await expect(output).toBeVisible({ timeout: 15_000 });
  } finally {
    await close();
  }
});

test("T3 SSH 同排工具、主机概览和左右断点导航", async () => {
  test.setTimeout(90_000);
  const server = await startFakeSsh({ password: "t3-fixture" });
  try {
    const { app, page, close } = await openApp({}, withPluginChoices({ ssh: true }, undefined), artifacts);
    try {
      await engineReady(page);
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 800));
      await call(page, "ssh.hosts.configure", {
        name: "T3 主机",
        host: "127.0.0.1",
        port: server.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: "t3-fixture" }],
      });
      await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
      const module = page.getByTestId("ssh-module");
      const tools = module.getByRole("group", { name: "SSH 工具" });
      const connect = tools.getByRole("button", { name: "连接", exact: true });
      const host = tools.getByRole("combobox", { name: "主机" });
      const search = tools.locator(".hu-search-box");
      const files = tools.getByRole("button", { name: "打开独立文件管理" });
      // P7 的文字按钮与字段分档，按各自的实际高度核对同排中线和上下边缘。
      const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
      for (const button of [connect, files]) await expect(button).toHaveCSS("height", coarse ? "44px" : "30px");
      for (const field of [host, search]) await expect(field).toHaveCSS("height", coarse ? "44px" : "32px");
      const controls = [connect, host, search, files];
      const geometry = await Promise.all(controls.map((control) => control.boundingBox()));
      const first = geometry[0]!;
      for (const box of geometry) {
        expect(Math.abs(box!.y - first.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(box!.y + box!.height - (first.y + first.height))).toBeLessThanOrEqual(1);
        expect(Math.abs(box!.y + box!.height / 2 - (first.y + first.height / 2))).toBeLessThanOrEqual(0.5);
      }
      await expect(module.getByRole("heading", { name: "连接信息" }).locator("svg.lucide-server")).toBeVisible();
      await expect(module.locator(".ssh-host-subtitle .lucide-globe")).toBeVisible();
      await expect(module.getByRole("heading", { name: "最近会话" }).locator("svg.lucide-clock")).toBeVisible();
      await connect.focus();
      await page.keyboard.press("Tab");
      await expect(host).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(tools.getByRole("textbox", { name: "搜索主机" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(files).toBeFocused();

      await connect.click();
      const trust = page.getByTestId("hostkey-dialog");
      await trust.getByRole("button", { name: "信任并连接", exact: true }).click();
      const terminal = module.getByTestId("terminal-view");
      await expect(terminal).toHaveAttribute("data-state", "open");
      await terminal.evaluate((element) => {
        element.dataset["t3Continuity"] = "original";
      });
      const cdp = await page.context().newCDPSession(page);
      for (const width of [320, 390, 819, 820]) {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width,
          height: 760,
          deviceScaleFactor: 1,
          mobile: false,
        });
        const trigger = module.getByRole("button", { name: "主机目录", exact: true });
        const drawer = module.getByTestId("ssh-sidebar-drawer");
        await trigger.click();
        const current = drawer.locator('[aria-current="true"]').first();
        await expect(current).toBeFocused();
        await current.click();
        await expect(drawer).toBeHidden();
        await expect(trigger).toBeFocused();
        await expect(terminal).toHaveAttribute("data-t3-continuity", "original");
      }
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 821,
        height: 760,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await expect(module.getByTestId("ssh-sidebar-drawer")).toHaveCount(0);
      await expect(module.getByRole("complementary", { name: "远程连接" })).toBeVisible();
      await expect(terminal).toHaveAttribute("data-state", "open");
      expect(server.conns).toHaveLength(1);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
});
