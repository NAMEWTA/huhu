import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function createTabs(page: Page, total = 2) {
  await engineReady(page);
  await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
  const strip = page.getByTestId("homecli-workspace-tabstrip");
  for (let count = 1; count <= total; count++) {
    await page.getByRole("button", { name: "新建会话" }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);
    await expect(strip.getByRole("tab")).toHaveCount(count);
    await expect(page.getByTestId("workspace-pane").getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
  }
  const selectedSpace = page.getByTestId("homecli-space-item").and(page.locator('[aria-pressed="true"]'));
  const spaceId = (await selectedSpace.getAttribute("data-space-id"))!;
  const tabs = strip.getByRole("tab");
  return { strip, tabs, spaceId, read: () => call<WorkspaceView>(page, "homecli.layout.local.get", { spaceId }) };
}

async function center(item: Locator) {
  const box = await item.boundingBox();
  if (!box) throw new Error("缺少可见拖放目标");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("单分栏手柄在拖动阈值前 Escape，松开不会启动移动且后续点击和 Enter 有效", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { strip, read } = await createTabs(page, 1);
    const before = await read();
    const handle = strip.getByTestId("workspace-pane-drag");
    const { x, y } = await center(handle);
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await page.mouse.move(x + 3, y);
      await page.keyboard.press("Escape");
    } finally {
      await page.mouse.up();
    }
    await expect(handle).toHaveAccessibleName("移动分栏");
    await handle.press("Enter");
    await expect(handle).toHaveAccessibleName("取消移动");
    await page.keyboard.press("Escape");
    await expect(handle).toHaveAccessibleName("移动分栏");
    await handle.click();
    await expect(handle).toHaveAccessibleName("取消移动");
    await page.keyboard.press("Escape");
    await expect(handle).toHaveAccessibleName("移动分栏");
    expect(await read()).toEqual(before);
  } finally {
    await close();
  }
});

test("#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { strip, tabs, read } = await createTabs(page);
    const before = await read();
    const pane = page.getByTestId("workspace-pane");
    await tabs.first().click();
    const keyboardHandle = strip.getByTestId("workspace-pane-drag");
    await keyboardHandle.press("Enter");
    await expect(keyboardHandle).toHaveAccessibleName("取消移动");
    await tabs.last().click();
    await expect(keyboardHandle).toHaveAccessibleName("交换分栏");
    await page.keyboard.press("Escape");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(pane.locator(".xterm-helper-textarea")).toBeFocused();
    expect(await read()).toEqual(before);
    const begin = async () => {
      await tabs.first().click();
      const handle = strip.getByTestId("workspace-pane-drag");
      await expect(handle).toHaveAccessibleName("移动分栏");
      const source = await center(handle);
      await page.mouse.move(source.x, source.y);
      await page.mouse.down();
      const destinationTab = await center(tabs.last());
      await page.mouse.move(destinationTab.x, destinationTab.y, { steps: 12 });
      await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
      const target = await center(pane);
      await page.mouse.move(target.x, target.y, { steps: 6 });
      await expect(pane).toHaveAttribute("data-drop-edge", "center");
    };
    await begin();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    expect(await read()).toEqual(before);

    await begin();
    await page.mouse.up();
    await expect.poll(async () => (await read()).version).toBe(before.version + 1);
    expect((await read()).layout.tabs.map(({ pane }) => pane)).toEqual([
      before.layout.tabs[1]?.pane,
      before.layout.tabs[0]?.pane,
    ]);
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  } finally {
    await close();
  }
});

test("单分栏在窄触屏下可从更多操作选择全部方向，取消不改会话与布局", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { strip, read } = await createTabs(page, 1);
    const before = await read();
    const terminal = page.getByTestId("workspace-pane").getByTestId("terminal-view");
    const initial = await terminal.elementHandle();
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
      await page.setViewportSize({ width: 390, height: 844 });
      const menu = strip.getByRole("button", { name: "分栏更多操作", exact: true });
      const handle = strip.getByTestId("workspace-pane-drag");
      await expect(strip.getByTestId("workspace-split-right")).toBeHidden();
      for (const target of [handle, menu]) {
        await expect(target).toBeVisible();
        await expect
          .poll(() =>
            target.evaluate((node) => {
              const r = node.getBoundingClientRect();
              return (
                matchMedia("(pointer: coarse)").matches &&
                r.width >= 44 &&
                r.height >= 44 &&
                [r.left + 1, r.right - 1].every((x) =>
                  [r.top + 1, r.bottom - 1].every((y) => node.contains(document.elementFromPoint(x, y))),
                )
              );
            }),
          )
          .toBe(true);
      }
      for (const [direction, label] of Object.entries({
        left: "向左分栏",
        right: "向右分栏",
        up: "向上分栏",
        down: "向下分栏",
      })) {
        // Electron's existing browser context predates touch emulation. Deliver a real
        // touchscreen press/release through the same CDP session that enables touch.
        const point = await center(menu);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.getByRole("menuitem", { name: label, exact: true }).press("Enter");
        const dialog = page.getByRole("dialog", { name: "新建会话", exact: true });
        await expect(dialog.locator('select[name="position"]')).toHaveValue(direction);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(menu).toBeFocused();
      }
      expect(await read()).toEqual(before);
      expect(await terminal.evaluate((node, original) => node === original, initial)).toBe(true);
    } finally {
      await cdp.detach();
    }
  } finally {
    await close();
  }
});

test("#19 08 标签菜单取消保留会话，批量关闭后真实退出", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { strip, tabs, spaceId, read } = await createTabs(page);
    const sessions = () =>
      call<{ id: string; terminalId: string; state: string }[]>(page, "homecli.sessions.list", { spaceId });
    const original = await sessions();
    expect(original).toHaveLength(2);
    const before = await read();
    await strip.getByRole("button", { name: "标签排列" }).click();
    await page.getByText("多行（换行显示全部标签）").click();
    await expect(strip).toHaveAttribute("data-layout", "multi");
    await strip.getByRole("button", { name: "标签排列" }).click();
    await page.getByText("单行（放不下的标签收起）").click();
    await expect(strip).toHaveAttribute("data-layout", "single");

    await tabs.last().press("Shift+F10");
    const closeAll = page.getByRole("menuitem", { name: "全部关闭", exact: true });
    await expect(closeAll).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tabs.last()).toBeFocused();
    expect(await read()).toEqual(before);
    expect(await sessions()).toEqual(original);
    await tabs.last().press("Shift+F10");
    await closeAll.click();
    await expect(tabs).toHaveCount(0);
    await expect
      .poll(sessions)
      .toMatchObject(original.map(({ id, terminalId }) => ({ id, terminalId, state: "exited" })));
    expect((await read()).version).toBe(before.version + 1);
    await expect(page.locator(".homecli-workspace-empty")).toContainText("新建会话");
  } finally {
    await close();
  }
});

test("mo10 HomeCLI 四个终端标签切回时保持原实例与会话", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { tabs, spaceId } = await createTabs(page, 4);
    const sessions = () => call<{ id: string; terminalId: string }[]>(page, "homecli.sessions.list", { spaceId });
    const before = await sessions();
    const activeTerminal = page.getByTestId("workspace-pane").getByTestId("terminal-view");
    await tabs.first().click();
    const original = await activeTerminal.elementHandle();
    expect(original).toBeTruthy();
    for (const tab of (await tabs.all()).slice(1)) {
      await tab.click();
      await expect(activeTerminal).toHaveCount(1);
    }
    await page.getByTestId("bell").click();
    await expect(page.getByTestId("notification-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await tabs.first().click();
    await expect(activeTerminal).toBeVisible();
    expect(await activeTerminal.evaluate((node, previous) => node === previous, original)).toBe(true);
    expect(await activeTerminal.evaluate((node) => Boolean(node.closest('[data-layer="leaving"]')))).toBe(false);
    expect((await sessions()).map(({ id, terminalId }) => [id, terminalId])).toEqual(
      before.map(({ id, terminalId }) => [id, terminalId]),
    );
  } finally {
    await close();
  }
});

async function shellLine(page: Page, view: Locator, command: string) {
  await view.locator(".xterm-helper-textarea").focus();
  await page.keyboard.type(command);
  await page.keyboard.press("Enter");
}

test("hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { read } = await createTabs(page, 1);
    const panes = page.getByTestId("workspace-pane");
    await page.getByTestId("homecli-workspace-tabstrip").getByTestId("workspace-split-right").click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);
    await expect(panes).toHaveCount(2);
    const ids = await panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-pane-id")!));
    const pane = (id: string) => panes.and(page.locator(`[data-pane-id="${id}"]`));
    const textarea = (id: string) => pane(id).locator(".xterm-helper-textarea");
    const left = ids[0]!;
    const right = ids[1]!;
    const marker = ["draft-left-hc05", "draft-right-hc05"];
    const handles = [];
    for (const [index, id] of ids.entries()) {
      await expect(pane(id).getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
      await textarea(id).focus();
      await expect(textarea(id)).toBeFocused();
      await page.keyboard.type(marker[index]!);
      await expect(pane(id).locator(".xterm-rows")).toContainText(marker[index]!);
      handles.push(await pane(id).getByTestId("terminal-view").elementHandle());
    }
    const prior = await read();
    await page.setViewportSize({ width: 650, height: 620 });
    await page.getByRole("button", { name: "工作区工具", exact: true }).click();
    await expect(page.getByRole("complementary", { name: "工作区文件" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("complementary", { name: "工作区文件" })).toBeHidden();
    await textarea(right).focus();
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(pane(left)).toHaveAttribute("data-active", "true");
    await page.keyboard.press("Alt+Shift+ArrowRight");
    await expect.poll(async () => (await read()).version).toBe(prior.version + 1);
    for (const [index, id] of ids.entries()) {
      expect(
        await pane(id)
          .getByTestId("terminal-view")
          .evaluate((node, previous) => node === previous, handles[index]),
      ).toBe(true);
      await expect(pane(id).locator(".xterm-rows")).toContainText(marker[index]!);
    }
    await textarea(right).focus();
    await expect(pane(right)).toHaveAttribute("data-active", "true");
    const session = await pane(right).getAttribute("data-session-id");
    await page.reload();
    await engineReady(page);
    if (!(await page.getByTestId("homecli-workspace-tabstrip").isVisible())) {
      await page.getByTestId("workbench-nav-button").click();
      const drawer = page.getByTestId("workbench-drawer");
      await drawer.getByTestId("rail-module-homecli").click();
      await expect(drawer).toHaveCount(0);
    }
    await expect(pane(right)).toHaveAttribute("data-active", "true");
    await expect(pane(right)).toHaveAttribute("data-session-id", session!);
  } finally {
    await close();
  }
});

test("A6 定位原 Shell 复用标签，中断前台后终止并关闭", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { spaceId, tabs } = await createTabs(page, 1);
    const sessions = () =>
      call<{ id: string; terminalId: string; state: string }[]>(page, "homecli.sessions.list", { spaceId });
    const [original] = await sessions();
    const terminal = page.getByTestId("terminal-view");
    const rows = terminal.locator(".xterm-rows");
    const windows = process.platform === "win32";
    if (windows) await expect(rows).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await shellLine(page, terminal, windows ? '"BEFORE-$PID"' : `printf 'BEFORE-%d\\n' "$$"`);
    await expect(rows).toContainText(/BEFORE-\d+/);
    const pid = (await rows.textContent())!.match(/BEFORE-(\d+)/)![1];
    const project = page.getByRole("listitem").filter({
      has: page.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${spaceId}"]`)),
    });
    const expand = project.getByRole("button", { name: /^展开 .+ 项目$/ });
    if (await expand.isVisible()) await expand.click();
    await project
      .getByTestId("space-session")
      .and(page.locator(`[data-session-id="${original!.id}"]`))
      .click();
    await expect(tabs).toHaveCount(1);
    await expect(page.getByTestId("workspace-pane")).toHaveAttribute("data-session-id", original!.id);
    await expect(terminal).toHaveAttribute("data-state", "open");
    await shellLine(page, terminal, windows ? '"FRONT-$PID"; Start-Sleep 60' : `printf 'FRONT-%d\\n' "$$"; sleep 60`);
    await expect(rows).toContainText(`FRONT-${pid}`);
    const menu = page.getByRole("button", { name: "分栏更多操作", exact: true });
    await menu.click();
    await page.getByRole("menuitem", { name: "中断当前命令" }).click();
    const notice = page.getByRole("status").filter({ hasText: "已向原进程发送中断。" });
    await expect(notice).toHaveCount(1);
    await expect(notice).toBeVisible();
    await shellLine(page, terminal, windows ? '"AFTER-$PID"' : `printf 'AFTER-%d\\n' "$$"`);
    await expect(rows).toContainText(`AFTER-${pid}`);
    expect(await sessions()).toMatchObject([{ id: original!.id, terminalId: original!.terminalId, state: "running" }]);

    await menu.click();
    await page.getByRole("menuitem", { name: /^终止并关闭/ }).click();
    await expect(tabs).toHaveCount(0);
    await expect
      .poll(sessions)
      .toMatchObject([{ id: original!.id, terminalId: original!.terminalId, state: "exited" }]);
    await expect(
      page.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${spaceId}"]`)),
    ).toBeVisible();
  } finally {
    await close();
  }
});

test("A6 批量终止显示原 Shell 的逐项退出结果", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { tabs, spaceId } = await createTabs(page, 2);
    const sessions = () => call<{ terminalId: string; state: string }[]>(page, "homecli.sessions.list", { spaceId });
    const original = await sessions();
    await tabs.last().click({ button: "right" });
    await page.getByRole("menuitem", { name: "全部关闭" }).click();
    await expect(tabs).toHaveCount(0);
    await expect.poll(sessions).toMatchObject(original.map(({ terminalId }) => ({ terminalId, state: "exited" })));
    const state = page.getByRole("status").filter({ hasText: "已退出" });
    for (const { terminalId } of original) await expect(state).toContainText(terminalId);
  } finally {
    await close();
  }
});

test("A16 从非当前 Space 预览停止范围后取消，保留两个 Space 的原进程和当前工作位置", async () => {
  const { page, close, vault } = await openApp({}, withPluginChoices({ homecli: true }));
  try {
    const { spaceId, read } = await createTabs(page, 2);
    const source = page.getByTestId("homecli-space-item").and(page.locator(`[data-space-id="${spaceId}"]`));
    const projects = await call<{ id: string; name: string; root: string }[]>(
      page,
      "homecli.workspaces.local.list",
      {},
    );
    const sourceSpace = projects.find(({ id }) => id === spaceId)!;
    const before = await read();
    const directory = path.join(vault, "current-project");
    mkdirSync(directory);
    await page.getByTestId("space-new").click();
    const creation = page.getByTestId("space-dialog");
    await creation.getByLabel("工作空间名称").fill("当前项目");
    await creation.getByLabel("工作目录").fill(directory);
    await creation.getByTestId("space-save").click();
    const currentRow = page.getByTestId("homecli-space-item").filter({ hasText: "当前项目" });
    await expect(currentRow).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "新建会话" }).click();
    await page.getByTestId("launch-shell").click();
    await expect(page.getByRole("dialog", { name: "新建会话", exact: true })).toHaveCount(0);
    const currentPane = page.getByTestId("workspace-pane").getByTestId("terminal-view");
    await expect(currentPane).toHaveAttribute("data-state", "open");
    const initial = await currentPane.elementHandle();
    const sessions = () => call<{ id: string; terminalId: string; state: string }[]>(page, "homecli.sessions.list", {});
    const original = await sessions();
    expect(original).toHaveLength(3);

    await source.click({ button: "right" });
    const menu = page.getByRole("menu", { name: sourceSpace.name + " 的 Space 操作", exact: true });
    await menu.getByRole("menuitem", { name: "删除 Space 配置…" }).click();
    const dialog = page.getByTestId("space-delete-dialog");
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(dialog).toContainText(sourceSpace.root);
    await dialog.getByRole("button", { name: "查看停止范围" }).click();
    await expect(dialog).toContainText("将结束");
    await expect(dialog.getByRole("button", { name: "停止后删除配置" })).toBeEnabled();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(source).toBeFocused();
    expect(await read()).toEqual(before);
    await expect(currentRow).toHaveAttribute("aria-pressed", "true");
    expect(await currentPane.evaluate((element, previous) => element === previous, initial)).toBe(true);
    expect(await sessions()).toEqual(original);
  } finally {
    await close();
  }
});
