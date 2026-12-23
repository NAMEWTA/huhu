import { expect, test } from "@playwright/test";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { productScreen } from "../helpers/a09/screens.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.skip(process.platform !== "linux", "需要 Linux 交互 Shell");

test("桌面键盘选择普通启动环境，版本冲突保留原工作区", async () => {
  const { app, page, vault, close } = await openApp(
    { HUHU_FIXTURE_THEME: undefined },
    withPluginChoices({ homecli: true }),
  );
  try {
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(820, 760));
    const theme = {
      name: "杏色主题",
      provider: "shell",
      ordinary: [{ name: "HUHU_FIXTURE_THEME", value: "fixture-apricot" }],
      expectedRevision: null,
    };
    type Profile = { id: string; revision: string };
    const save = "homecli.sessions.environments.save";
    const profile = await call<Profile>(page, save, theme);
    await call(page, save, { ...theme, name: "其他程序的主题", provider: "codex" });

    const launch = "homecli.sessions.launchInWorkspace";
    const launchRequests: { capability: string; input: unknown }[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
      const body = request.postDataJSON() as { capability: string; input: unknown };
      if (
        [launch, "homecli.sessions.environments.preview", "homecli.sessions.launchProtected"].includes(body.capability)
      )
        launchRequests.push(body);
    });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const { id: spaceId } = (
      await call<{ id: string; root: string }[]>(page, "homecli.workspaces.local.list", {})
    ).find(({ root }) => root === vault)!;
    const readWorkspace = () => call<WorkspaceView>(page, "homecli.layout.local.get", { spaceId });
    const tabs = page.getByTestId("homecli-workspace-tabstrip").getByRole("tab");
    const menu = page.getByRole("dialog", { name: "新建会话", exact: true });
    const select = menu.getByRole("combobox", { name: "启动环境", exact: true });
    const submit = menu.getByRole("button", { name: "启动会话", exact: true });
    const openMenu = async () => {
      const trigger = page.getByRole("button", { name: "新建会话", exact: true });
      await expect(trigger).toBeEnabled();
      await trigger.press("Enter");
      await menu.getByRole("radio", { name: "Shell", exact: true }).check();
      await menu.getByText("启动选项", { exact: true }).press("Enter");
      await expect(select.locator("option")).toHaveText(["不使用（默认）", theme.name]);
      await expect(select).toHaveValue("");
    };
    const chooseTheme = async () => {
      await select.press("Space");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(select).toHaveValue(profile.id);
      await expect(menu).toBeVisible();
    };
    const assertTheme = async (expected: string) => {
      const pane = page.getByTestId("workspace-pane");
      await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      const sessionId = (await pane.getAttribute("data-session-id"))!;
      await expect(menu).toHaveCount(0);
      const input = pane.locator(".xterm-helper-textarea");
      await input.focus();
      await expect(input).toBeFocused();
      await page.keyboard.type("printf 'theme:<%s>\\n' \"$HUHU_FIXTURE_THEME\"");
      await page.keyboard.press("Enter");
      await expect
        .poll(async () => (await call<{ text: string }>(page, "homecli.sessions.output", { id: sessionId })).text)
        .toContain("theme:<" + expected + ">");
    };

    const initial = await readWorkspace();
    await openMenu();
    await expect(select).toBeVisible();
    expect(
      await select.evaluate((field) => {
        const control = field.getBoundingClientRect();
        const bounds = field.closest("dialog")!.getBoundingClientRect();
        return control.left >= bounds.left && control.right <= bounds.right;
      }),
    ).toBe(true);
    await submit.press("Enter");
    await expect(tabs).toHaveCount(1);
    await assertTheme("");
    expect(launchRequests).toMatchObject([
      { capability: launch, input: { spaceId, baseVersion: initial.version, provider: "shell" } },
    ]);
    expect(launchRequests[0]?.input).not.toHaveProperty("environment");

    const oneTab = await readWorkspace();
    await openMenu();
    await chooseTheme();
    expect(launchRequests).toHaveLength(1);
    await productScreen(page, "28-shell-launch-options", {
      spaceId,
      profile: theme.name,
      provider: "shell",
      stage: "启动前",
    });
    await submit.press("Enter");
    await expect(tabs).toHaveCount(2);
    await assertTheme("fixture-apricot");
    expect(launchRequests).toHaveLength(2);
    expect(launchRequests[1]).toMatchObject({
      capability: launch,
      input: {
        spaceId,
        baseVersion: oneTab.version,
        provider: "shell",
        environment: { id: profile.id, revision: profile.revision },
      },
    });

    if (process.env["HUHU_A09_ROOT"]) await expect(tabs.and(page.locator('[aria-selected="true"]'))).toHaveCount(1);
    await productScreen(page, "28-active-shell", {
      spaceId,
      profile: theme.name,
      output: "theme:<fixture-apricot>",
      stage: "已启动",
    });

    const before = await readWorkspace();
    const activeTab = tabs.and(page.locator('[aria-selected="true"]'));
    const originalTabId = await activeTab.getAttribute("id");
    await openMenu();
    await chooseTheme();
    await call(page, save, {
      ...theme,
      id: profile.id,
      expectedRevision: profile.revision,
      ordinary: [{ name: "HUHU_FIXTURE_THEME", value: "fixture-mint" }],
    });
    await submit.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "启动环境已变化，请重新选择" })).toBeVisible();
    await expect(menu).toHaveCount(0);
    await expect(tabs).toHaveCount(2);
    await expect(activeTab).toHaveAttribute("id", originalTabId!);
    expect(await readWorkspace()).toEqual(before);
    expect(launchRequests.map(({ capability }) => capability)).toEqual([launch, launch, launch]);
    expect(launchRequests[2]).toMatchObject({
      input: { spaceId, baseVersion: before.version, environment: { id: profile.id, revision: profile.revision } },
    });
  } finally {
    await close();
  }
});
