import { expect, test, type Locator, type Page } from "@playwright/test";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

async function createTabs(page: Page, total = 2) {
  await engineReady(page);
  await page.getByRole("button", { name: "homecli", exact: true }).first().click();
  const strip = page.getByTestId("homecli-workspace-tabstrip");
  for (let count = 1; count <= total; count++) {
    await strip.getByRole("button", { name: "新终端" }).click();
    await page.getByTestId("launch-shell").click();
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

test("#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次", async () => {
  const { page, close } = await openApp();
  try {
    const { tabs, read } = await createTabs(page);
    const before = await read();
    const pane = page.getByTestId("workspace-pane");
    const begin = async () => {
      await tabs.first().click();
      const source = await center(pane.locator(".homecli-pane-drag-handle"));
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
    expect((await read()).layout.tabs.map(({ pane }) => pane)).toEqual([before.layout.tabs[1]?.pane, before.layout.tabs[0]?.pane]);
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  } finally {
    await close();
  }
});

test("#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图", async () => {
  const { page, close } = await openApp();
  try {
    const { strip, tabs, spaceId, read } = await createTabs(page);
    const sessions = () => call<{ id: string; terminalId: string; state: string }[]>(page, "homecli.sessions.list", { spaceId });
    const original = await sessions();
    expect(original).toHaveLength(2);
    const before = await read();
    await strip.getByRole("button", { name: "标签排列" }).click();
    await page.getByText("多行（换行显示全部标签）").click();
    await expect(strip).toHaveAttribute("data-layout", "multi");
    await strip.getByRole("button", { name: "标签排列" }).click();
    await page.getByText("单行（放不下的标签收起）").click();
    await expect(strip).toHaveAttribute("data-layout", "single");

    const openConfirmation = async () => {
      await tabs.last().click({ button: "right" });
      await page.getByRole("menuitem", { name: "全部关闭" }).click();
      const dialog = page.getByTestId("workspace-close-dialog");
      await expect(dialog).toHaveCount(1);
      await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
      for (const terminal of original) await expect(dialog).toContainText(terminal.terminalId);
      return dialog;
    };
    await openConfirmation();
    await page.keyboard.press("Escape");
    await expect(tabs.last()).toBeFocused();
    expect(await read()).toEqual(before);

    const dialog = await openConfirmation();
    await dialog.getByRole("button", { name: "仅收起视图" }).click();
    await expect(tabs).toHaveCount(0);
    expect(await sessions()).toEqual(original);
    expect((await read()).version).toBe(before.version + 1);
  } finally {
    await close();
  }
});

test("mo10 HomeCLI 四个终端标签切回时保持原实例与会话", async () => {
  const { page, close } = await openApp();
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
    expect((await sessions()).map(({ id, terminalId }) => [id, terminalId])).toEqual(before.map(({ id, terminalId }) => [id, terminalId]));
  } finally {
    await close();
  }
});
