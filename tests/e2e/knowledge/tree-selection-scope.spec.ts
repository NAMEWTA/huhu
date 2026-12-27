import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, stubSystemTrash } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

async function touchCopy(page: Page, row: Locator) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const tap = async (target: Locator) => {
      // Do not hover or perform a mouse trial to reveal the contextual button.
      await expect(target).toBeVisible();
      await expect(target).toBeInViewport();
      const rect = await target.boundingBox();
      if (!rect) throw new Error("触控目标不可用");
      const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await tap(row);
    await expect(row).toHaveAttribute("data-item-selected", "true");
    await tap(page.getByTestId("notes-resource-tree").getByRole("button", { name: "文件操作选项" }));
    await tap(page.getByRole("menuitem", { name: "复制路径", exact: true }));
    await tap(page.getByRole("menuitem", { name: "相对路径", exact: true }));
    await expect(page.getByText("已复制 1 项相对路径", { exact: true })).toBeVisible();
  } finally {
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await session.detach();
  }
}

test("B09 触控复制、标签单项与树多选删除取消和确认的作用范围独立", async () => {
  const selected = ["B09-A.md", "B09-B.md"] as const;
  const other = "B09-C.md";
  const names = [...selected, other];
  const body = (name: string) => `合成正文 ${name}\n`;
  const { app, page, vault, close } = await openOwnedApp({}, (root) => {
    for (const name of names) writeFileSync(path.join(root, name), body(name));
  });
  try {
    const trash = path.join(vault, ".huhu", "os-trash-fixture");
    await stubSystemTrash(app, trash);
    await app.evaluate(({ clipboard }) => {
      const writes: string[] = [];
      (clipboard as typeof clipboard & { fixtureWrites: string[] }).fixtureWrites = writes;
      clipboard.writeText = async (value: string) => {
        writes.push(value);
      };
    });
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    });
    const writes = () =>
      app.evaluate(({ clipboard }) => (clipboard as typeof clipboard & { fixtureWrites: string[] }).fixtureWrites);
    await engineReady(page);
    await page.locator('[data-region="rail"]').getByRole("button", { name: "知识库", exact: true }).click();
    await treeSettled(page);
    await treeItem(page, other).click();
    const tab = page.getByTestId("document-tab").filter({ hasText: "B09-C" });
    await expect(tab).toBeVisible();
    await page.mouse.move(0, 0);
    const first = treeItem(page, selected[0]);
    const second = treeItem(page, selected[1]);
    await touchCopy(page, first);
    expect(await writes()).toEqual([selected[0]]);
    await second.click({ modifiers: ["ControlOrMeta"] });
    await expect(first).toHaveAttribute("data-item-selected", "true");
    await expect(second).toHaveAttribute("data-item-selected", "true");
    await tab.click({ button: "right" });
    await page.getByRole("menu", { name: "标签页操作" }).getByRole("menuitem", { name: "复制路径" }).click();
    await expect.poll(writes).toEqual([selected[0], other]);

    const dialog = page.getByTestId("notes-delete-dialog");
    const cancel = dialog.getByRole("button", { name: "取消", exact: true });
    const requestDelete = async () => {
      await expect(first).toHaveAttribute("data-item-selected", "true");
      await expect(second).toHaveAttribute("data-item-selected", "true");
      await second.click({ button: "right" });
      await page.getByRole("menuitem", { name: /删除.*2.*(项|个)/ }).click();
      await expect(cancel).toBeFocused();
      const targets = dialog.getByRole("group", { name: "删除对象" }).locator("strong");
      await expect(targets).toHaveCount(2);
      expect((await targets.allTextContents()).sort()).toEqual(selected);
    };
    await requestDelete();
    await cancel.click();
    await expect(dialog).toBeHidden();
    expect(readdirSync(trash)).toEqual([]);
    for (const name of names) expect(readFileSync(path.join(vault, name), "utf8")).toBe(body(name));
    await requestDelete();
    const confirm = dialog.getByTestId("notes-delete-confirm");
    await expect(confirm).toHaveText("移到系统回收站");
    await confirm.click();
    await expect(dialog).toBeHidden();
    await expect(first).toHaveCount(0);
    await expect(second).toHaveCount(0);
    expect(readdirSync(trash).sort()).toEqual(selected);
    for (const name of selected) {
      expect(existsSync(path.join(vault, name))).toBe(false);
      expect(readFileSync(path.join(trash, name), "utf8")).toBe(body(name));
    }
    await expect(treeItem(page, other)).toBeVisible();
    expect(readFileSync(path.join(vault, other), "utf8")).toBe(body(other));
    expect(await writes()).toEqual([selected[0], other]);
  } finally {
    await close();
  }
});
