import { chromium, expect, test, type Page } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openPosixTestPty } from "../../../plugins/ssh/test/shell-relay-fixture.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { sshSidebar } from "../ssh/workbench.js";

async function typeCommand(page: Page, command: string) {
  const input = page.locator(".xterm:visible .xterm-helper-textarea").first();
  await input.focus();
  await expect(input).toBeFocused();
  await input.pressSequentially(command);
  await input.press("Enter");
}

test("UX11 桌面保险箱保存保留搜索并显示清除计时，四个主题保留普通终端", async () => {
  test.setTimeout(100_000);
  const { page, close } = await openApp({}, withPluginChoices({ safe: true, homecli: true }));
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.getByRole("button", { name: "保险箱", exact: true }).first().click();
    const master = "ux11 safe fixture master";
    await page.getByLabel("主密码", { exact: true }).fill(master);
    await page.getByLabel("确认主密码").fill(master);
    await page.getByLabel("我已了解").check();
    await page.getByRole("button", { name: "创建保险箱" }).click();
    await page.getByTestId("safe-new").click();
    const editor = page.getByTestId("safe-item-dialog");
    await editor.getByLabel("名称（必填）").fill("演示账号");
    await editor.getByLabel("网址").fill("example.test/fixture");
    await editor.getByLabel("账号（必填）").fill("fixture");
    await editor.getByLabel("手机号").fill("12345");
    await editor.getByLabel("邮箱").fill("fixture@example.test");
    await editor.getByLabel("密码", { exact: true }).fill("ux11-safe-fixture");
    await editor.getByTestId("safe-save").click();
    await expect(editor).toBeHidden();
    await expect(page.getByText("已保存到保险箱", { exact: true })).toBeVisible();
    const search = page.getByPlaceholder("搜索名称、账号、标签或备注…");
    await search.click();
    await expect(search).toBeFocused();
    await search.fill("演示账号");
    await expect(search).toHaveValue("演示账号");
    await page.getByTestId("safe-item").filter({ hasText: "演示账号" }).click();
    await expect(page.getByRole("button", { name: "复制网址", exact: true })).toBeVisible();
    await expect(page.getByText("https://example.test/fixture", { exact: true })).toBeVisible();
    await page.getByTestId("safe-account-row").click();
    await page.getByRole("button", { name: "编辑账号", exact: true }).click();
    await editor.getByLabel("手机号").fill("23456");
    await editor.getByTestId("safe-save").click();
    await expect(editor).toBeHidden();
    await expect(search).toHaveValue("演示账号");
    await expect(page.getByText("23456", { exact: true })).toBeVisible();
    for (const label of ["复制账号", "复制手机号", "复制邮箱"])
      await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "复制密码", exact: true }).click();
    await expect(page.getByTestId("safe-clipboard-countdown")).toContainText(/剪贴板将在 \d+ 秒后自动清除/);
    await page.getByRole("button", { name: "手动锁定", exact: true }).click();
    await expect(page.getByLabel("主密码", { exact: true })).toBeFocused();

    const workspace = page.getByRole("button", { name: "HomeCLI", exact: true }).first();
    await workspace.click();
    await page.getByRole("button", { name: "新建会话", exact: true }).click();
    await page.getByTestId("launch-shell").click();
    const pane = page.getByTestId("workspace-pane");
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const original = await terminal.elementHandle();
    const sessionId = await pane.getAttribute("data-session-id");
    if (process.platform === "win32")
      await expect(terminal.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await typeCommand(
      page,
      process.platform === "win32"
        ? "'{0}[31mUX11_DESKTOP_{1}{0}[0m' -f [char]27,'OUTPUT'"
        : "printf '\\033[31m%s%s\\033[0m\\n' UX11_DESKTOP_ OUTPUT",
    );
    await expect(terminal.locator(".xterm-rows")).toContainText("UX11_DESKTOP_OUTPUT");
    const files = page.getByRole("button", { name: "工作区工具", exact: true });
    await files.click();
    await expect(files).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("complementary", { name: "工作区文件", exact: true })).toBeVisible();
    await files.click();
    await expect(page.getByRole("complementary", { name: "工作区文件", exact: true })).toBeHidden();
    for (const [theme, mode] of [
      ["notion", "深色"],
      ["vercel", "浅色"],
      ["apple", "深色"],
      ["claude", "浅色"],
    ] as const) {
      await page.getByRole("button", { name: "设置", exact: true }).first().click();
      await page.getByTestId("settings-nav-appearance").click();
      await page.getByTestId(`theme-${theme}`).click();
      await page.getByRole("tab", { name: mode, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await workspace.click();
      await expect(pane).toHaveAttribute("data-session-id", sessionId!);
      await expect(terminal.locator(".xterm-rows")).toContainText("UX11_DESKTOP_OUTPUT");
      expect(await terminal.evaluate((node, before) => node === before, original!)).toBe(true);
    }
    await typeCommand(
      page,
      process.platform === "win32" ? "'UX11_AFTER_' + 'THEME'" : "printf '%s%s\\n' UX11_AFTER_ THEME",
    );
    await expect(terminal.locator(".xterm-rows")).toContainText("UX11_AFTER_THEME");
  } finally {
    await close();
  }
});

test("UX11 独立手机 Web 从右缘打开 SSH 面板，取消结束保留同一终端", async () => {
  test.skip(process.platform === "win32", "回环 SSH 夹具使用 POSIX shell");
  test.setTimeout(90_000);
  const { page: desktop, vault, close } = await openApp({}, withPluginChoices({ ssh: true }));
  let ptyClosed: Promise<void> | undefined;
  const server = await startFakeSsh({
    password: "fixture",
    onInteractiveShell(channel) {
      ptyClosed = openPosixTestPty(channel, vault);
    },
  });
  try {
    await engineReady(desktop);
    const { hostId } = await call<{ hostId: string }>(desktop, "ssh.hosts.configure", {
      name: "手机回环",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "fixture" }],
    });
    const { link } = await createWebAccess(desktop, await startLocalHost(desktop), "手机 SSH 验收");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
        reducedMotion: "reduce",
        colorScheme: "light",
      });
      await connectWebWorkbench(web, link);
      await web.getByTestId("workbench-nav-button").tap();
      await web.getByTestId("workbench-drawer").getByTestId("rail-module-ssh").tap();
      const ssh = web.getByTestId("ssh-module");
      await (
        await sshSidebar(web)
      )
        .getByRole("button", { name: /手机回环/ })
        .first()
        .tap();
      await ssh.getByRole("button", { name: "连接", exact: true }).tap();
      const review = web.getByTestId("hostkey-dialog");
      await expect(review).toContainText(server.fingerprint);
      await review.getByRole("button", { name: "信任并连接", exact: true }).tap();
      const terminal = ssh.getByTestId("terminal-view");
      await expect(terminal).toHaveAttribute("data-state", "open");
      const original = await terminal.elementHandle();
      await typeCommand(web, "printf '%s%s\\n' UX11_SSH_ BEFORE");
      await expect(terminal.locator(".xterm-rows")).toContainText("UX11_SSH_BEFORE");
      const list = () => call<{ id: string; state: string }[]>(desktop, "ssh.shells.list", { hostId });
      const session = (await list()).find(({ state }) => state === "running")!;

      const panel = ssh.getByRole("button", { name: "切换文件面板", exact: true });
      await panel.tap();
      const drawer = web.getByRole("dialog", { name: "SSH 面板", exact: true });
      await expect(drawer).toHaveAttribute("data-side", "right");
      await web.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(panel).toBeFocused();
      await ssh
        .locator(".ssh-terminal-heading")
        .first()
        .getByRole("button", { name: /^关闭 .+/ })
        .tap();
      const ending = web.getByTestId("ssh-end-session");
      await expect(ending.getByRole("button", { name: "继续使用" })).toBeFocused();
      await ending.getByRole("button", { name: "继续使用" }).tap();
      await expect(ending).toBeHidden();
      await expect.poll(() => list().then((rows) => rows.find(({ id }) => id === session.id)?.state)).toBe("running");
      await ssh.getByRole("button", { name: "断开连接", exact: true }).tap();
      await expect(ending).toContainText("断开 SSH 连接？");
      await ending.getByRole("button", { name: "继续使用" }).tap();
      await expect(ending).toBeHidden();
      await expect(web.locator("html")).toHaveAttribute("data-mode", "light");
      await web.emulateMedia({ colorScheme: "dark" });
      await expect(web.locator("html")).toHaveAttribute("data-mode", "dark");
      await expect(terminal.locator(".xterm-rows")).toContainText("UX11_SSH_BEFORE");
      await web.setViewportSize({ width: 320, height: 760 });
      await typeCommand(web, "printf '%s%s\\n' UX11_SSH_ AFTER");
      await expect(terminal.locator(".xterm-rows")).toContainText("UX11_SSH_AFTER");
      expect(await terminal.evaluate((node, before) => node === before, original!)).toBe(true);
      await expect.poll(() => list().then((rows) => rows.find(({ id }) => id === session.id)?.state)).toBe("running");
    } finally {
      await browser.close();
    }
  } finally {
    await close();
    await server.close();
    await ptyClosed;
  }
});
