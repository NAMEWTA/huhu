import { expect, test, type Locator } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function expectCompleteActions(header: Locator, names: string[], singleRow: boolean) {
  const buttons = header.getByRole("button");
  await expect(buttons).toHaveText(names);
  await expect
    .poll(() =>
      buttons.evaluateAll((elements, oneRow) => {
        const first = elements[0]!;
        const head = first.closest("header")!.getBoundingClientRect();
        const view = first.closest(".shell-plugin-center-view")!.getBoundingClientRect();
        const firstRect = first.getBoundingClientRect();
        return elements.every((button) => {
          const rect = button.getBoundingClientRect();
          const label = Array.from(button.childNodes).find(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          );
          if (!label || rect.width <= 2 || rect.height <= 2) return false;
          const range = document.createRange();
          range.selectNodeContents(label);
          const text = range.getBoundingClientRect();
          if (
            !text.width ||
            !text.height ||
            text.left < rect.left ||
            text.right > rect.right ||
            text.top < rect.top ||
            text.bottom > rect.bottom
          )
            return false;
          if (
            rect.left < Math.max(0, view.left, head.left) ||
            rect.right > Math.min(innerWidth, view.right, head.right) ||
            rect.top < Math.max(0, view.top, head.top) ||
            rect.bottom > Math.min(innerHeight, view.bottom, head.bottom)
          )
            return false;
          if (oneRow && Math.abs(rect.top + rect.bottom - (firstRect.top + firstRect.bottom)) > 2) return false;
          // Hit-test both ends inside the rounded border as well as the label itself.
          const midY = (rect.top + rect.bottom) / 2;
          return [rect.left + 2, (text.left + text.right) / 2, rect.right - 2].every((x) =>
            button.contains(document.elementFromPoint(x, midY)),
          );
        });
      }, singleRow),
    )
    .toBe(true);
}

test("插件中心页首动作在桌面完整同行，窄屏换行后仍可命中", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp();
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 840 });
    const rail = page.locator('[data-region="rail"]');
    const center = page.getByTestId("plugin-center");
    const header = center.locator("header").filter({ has: page.getByRole("heading", { level: 1 }) });
    const actions = ["固定卡片", "发现插件", "刷新"];
    for (const [mode, appliedMode] of [
      ["浅色", "light"],
      ["深色", "dark"],
    ] as const) {
      for (const [density, appliedDensity] of [
        ["紧凑", "compact"],
        ["默认", "default"],
        ["触摸", "touch"],
      ] as const) {
        await rail.getByRole("button", { name: "设置", exact: true }).click();
        await page.getByTestId("settings-nav-appearance").click();
        const appearance = page.getByTestId("settings-appearance");
        await appearance.getByTestId("theme-claude").click();
        await appearance.getByRole("tab", { name: mode, exact: true }).click();
        await appearance.getByRole("tab", { name: density, exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-mode", appliedMode);
        await expect(page.locator("html")).toHaveAttribute("data-density", appliedDensity);
        await rail.getByRole("button", { name: "插件中心", exact: true }).click();
        await expect(center.getByTestId("plugin-detail")).toBeVisible();
        await expect(center.getByTestId("plugin-row")).toHaveText([
          "任务",
          "知识库",
          "账本",
          "邮件",
          "保险箱",
          "HomeCLI",
          "自动化",
          "版本与同步",
          "远程连接",
          "MCP 管理",
        ]);
        await expectCompleteActions(header, actions, true);
      }
    }
    const tabs = page.getByRole("tablist", { name: "插件中心页面" });
    const pages = tabs.getByRole("tab");
    await expect(pages).toHaveCount(4);
    // The navigation variant uses a flex row. Its inline-flex buttons are blockified as flex items.
    await expect(tabs).toHaveCSS("display", "flex");
    await expect(pages.first()).toHaveCSS("display", "flex");
    expect(
      await pages.evaluateAll((buttons) => {
        const boxes = buttons.map((button) => button.getBoundingClientRect());
        return boxes.every(
          ({ top, left, width, height }, i) =>
            top === boxes[0]!.top && width >= 44 && height >= 44 && (!i || left >= boxes[i - 1]!.right),
        );
      }),
    ).toBe(true);
    for (const [name, title] of [
      ["运行时", "插件运行时"],
      ["权限与依赖", "权限与依赖"],
      ["已安装", "插件中心"],
    ] as const) {
      await tabs.getByRole("tab", { name, exact: true }).click();
      await expect(header.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expectCompleteActions(header, actions, true);
    }

    await page.setViewportSize({ width: 390, height: 840 });
    await center.getByTestId("plugin-list-open").click();
    const drawer = page.getByTestId("plugin-list-drawer");
    // 触摸密度下也要用足抽屉高度，第六个开关无需滚动即可操作。
    await expect(drawer.getByRole("switch").nth(5)).toBeInViewport({ ratio: 1 });
    await drawer.locator('[data-testid="plugin-row"][data-plugin="tasks"]').click();
    await expect(drawer).toBeHidden();
    await expect(
      center
        .getByTestId("plugin-detail")
        .filter({ has: page.getByRole("heading", { name: "任务", level: 2, exact: true }) }),
    ).toBeVisible();
    await expectCompleteActions(header, actions, false);
    await header.getByRole("button", { name: "发现插件" }).click();
    await expect(tabs.getByRole("tab", { name: "发现插件" })).toHaveAttribute("aria-selected", "true");
    await expectCompleteActions(header, ["返回插件中心", "刷新"], false);
    await header.getByRole("button", { name: "返回插件中心" }).click();
    await expect(header.getByRole("heading", { name: "插件中心" })).toBeVisible();
  } finally {
    await close();
  }
});

test("插件选择同步更新功能栏与快捷操作，旧菜单项失效且重新启用后顺序不变", async () => {
  test.setTimeout(90_000);
  const { page, close } = await openApp({}, withPluginChoices({ tasks: true, notes: true, ledger: true }));
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 840 });
    const rail = page.locator("[data-shell-rail-item]");
    const railOrder = () => rail.evaluateAll((items) => items.map((item) => item.getAttribute("data-module-id")));
    const tasks = page.locator('[data-shell-rail-item][data-module-id="tasks"]');
    await expect(tasks).toBeVisible();
    const initial = await railOrder();
    const trigger = page.getByTestId("global-create");
    const menu = page.getByRole("group", { name: "快捷新建" });
    const order = ["新建任务", "新建笔记", "记一笔"];
    await trigger.click();
    await expect(menu.getByRole("button")).toHaveText(order);
    const previous = await menu.getByRole("button", { name: "新建任务" }).elementHandle();
    await call(page, "plugins.setEnabled", { id: "tasks", enabled: false });
    await expect(tasks).toHaveCount(0);
    await expect(page.locator('.hu-drop-actions [data-quick-action^="tasks."]')).toHaveCount(0);
    expect(await previous.evaluate((node) => node.isConnected)).toBe(false);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "插件中心", exact: true }).first().click();
    const center = page.getByTestId("plugin-center");
    const search = center.getByRole("textbox", { name: "搜索插件" });
    await search.fill("no-match-huhu");
    await center.getByRole("button", { name: "清除插件筛选" }).click();
    await expect(search).toHaveValue("");
    const rowSwitch = center.getByRole("switch", { name: "启用任务", exact: true });
    await expect(rowSwitch).not.toBeChecked();
    const selected = center
      .getByRole("tabpanel", { name: "全部", exact: true })
      .locator('[data-testid="plugin-row"][aria-current="true"]');
    const selectedId = await selected.getAttribute("data-plugin");
    await expect(rowSwitch).toBeEnabled();
    await rowSwitch.press("Space");
    await expect(rowSwitch).toBeChecked();
    await expect(selected).toHaveAttribute("data-plugin", selectedId!);
    await rowSwitch.click();
    await expect(rowSwitch).not.toBeChecked();
    await center.locator('[data-testid="plugin-row"][data-plugin="tasks"]').click();
    const toggle = center
      .locator('[data-pane="plugin:tasks"][data-layer="active"]')
      .getByTestId("plugin-detail")
      .getByRole("switch", { name: "在此资料库启用" });
    await expect(toggle).not.toBeChecked();
    // The previous row write can update the list before its dependent queries finish refreshing.
    await expect(toggle).toBeEnabled();
    await toggle.press("Space");
    await expect(toggle).toBeChecked();
    await expect.poll(railOrder).toEqual(initial);
    // Discovery can finish after the rail updates. A change in available actions closes an open menu.
    await expect(toggle).toBeEnabled();
    await expect(page.locator(".hu-drop-actions [data-quick-action]")).toHaveText(order);
    await page.locator('[data-shell-rail-item][data-module-id="home"]').click();
    await trigger.click();
    await expect(menu.getByRole("button")).toHaveText(order);
  } finally {
    await close();
  }
});
