import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openOwnedApp } from "../helpers/launch.js";
import { caller } from "../helpers/task-codex.js";

test("B11 普通明确md引用真缺失经确认新建、取消无写，回任务原正文保留", async () => {
  const { app, page, vault, close } = await openOwnedApp();
  const folder = "任务链接/深层";
  const target = folder + "/未来 纪要.md";
  const local = path.join(vault, target);
  const existing = folder + "/已有.md";
  try {
    mkdirSync(path.join(vault, folder), { recursive: true });
    writeFileSync(path.join(vault, existing), "已有普通正文");
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const call = await caller(page);
    const title = "B11 创建引用实际任务";
    const body = "明确未来 [[" + target + "]]、已有 [[" + existing + "]]、MDX [[" + folder + "/不可改写.mdx]]。";
    const task = await call<TaskDto>("tasks.create", { title, body });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1360, 900));
    const rail = page.getByRole("navigation", { name: "功能图标栏", exact: true });
    await rail.getByRole("button", { name: "任务", exact: true }).click();
    const detail = page
      .getByTestId("task-detail")
      .and(page.getByRole("region", { name: `任务详情 ${title}`, exact: true }));
    if (!(await detail.isVisible())) await page.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    const related = detail.getByTestId("detail-references");
    await expect(related.getByRole("button", { name: existing, exact: true })).toBeEnabled();
    const row = related.locator(`li[title="${target}"]`);
    const verify = row.getByRole("button", { name: "核对新建笔记", exact: true });
    await expect(verify).toBeEnabled();
    await expect(related.getByRole("button", { name: "核对新建笔记", exact: true })).toHaveCount(1);
    const editor = detail.getByTestId("task-body").locator(".ProseMirror");
    await editor.click();
    await editor.press("ControlOrMeta+End");
    await page.keyboard.insertText(" 保留后来编辑");
    await expect(editor).toContainText("保留后来编辑");
    await verify.click();
    const dialog = page.getByRole("dialog", { name: "新建引用笔记" });
    await expect(dialog).toContainText(target);
    expect(existsSync(local)).toBe(false);
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(verify).toBeFocused();
    expect(existsSync(local)).toBe(false);
    await expect(editor).toContainText("保留后来编辑");
    await verify.click();
    await expect(dialog).toContainText(target);
    await dialog.getByRole("button", { name: "确认新建", exact: true }).click();
    await expect.poll(() => existsSync(local)).toBe(true);
    expect(readFileSync(local, "utf8")).toContain("未来 纪要");
    await expect(row.getByRole("button", { name: target, exact: true })).toBeEnabled();
    await expect(row.getByRole("button", { name: "核对新建笔记", exact: true })).toHaveCount(0);
    await expect(dialog).toBeHidden();
    await expect(row).toBeFocused();
    await expect(editor).toContainText("保留后来编辑");
    await row.getByRole("button", { name: target, exact: true }).click();
    await expect(page.getByTestId("note-toolbar")).toContainText("未来 纪要.md");
    await rail.getByRole("button", { name: "任务", exact: true }).click();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    await expect(detail.getByTestId("task-body").locator(".ProseMirror")).toContainText("保留后来编辑");
    expect((await call<TaskDto>("tasks.read", { id: task.id })).body).toContain("保留后来编辑");
    expect(readFileSync(path.join(vault, existing), "utf8")).toBe("已有普通正文");
    expect(existsSync(path.join(vault, folder, "不可改写.md"))).toBe(false);
  } finally {
    await close();
  }
});
