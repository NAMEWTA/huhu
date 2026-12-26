import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test("A22 版本页直达导出与迁移，返回后普通设置可自行切换分区", async () => {
  const { page, close } = await openOwnedApp({}, withPluginChoices({ versioning: true }));
  try {
    await engineReady(page);
    const versions = page.getByRole("button", { name: "版本历史", exact: true }).first();
    const storage = page.getByTestId("settings-storage");
    const transfers = storage.getByRole("tab", { name: "导出与迁移" });
    for (let visit = 0; visit < 2; visit++) {
      await versions.click();
      await page.setViewportSize({ width: visit === 0 ? 1280 : 390, height: 850 });
      const module = page.getByTestId("versioning-module");
      await expect(module.getByRole("heading", { level: 1, name: /备份/ })).toBeVisible();
      const nav = module.getByRole("navigation", { name: "版本功能" });
      await expect(nav).toBeVisible();
      await expect
        .poll(() =>
          nav.evaluate((node) => {
            const rect = node.getBoundingClientRect();
            return (
              rect.left >= 0 &&
              rect.right <= document.documentElement.clientWidth + 1 &&
              node.scrollWidth <= node.clientWidth + 1
            );
          }),
        )
        .toBe(true);
      await module.getByRole("button", { name: "数据包导入与导出" }).click();
      await expect(transfers).toHaveAttribute("aria-selected", "true");
      await page.setViewportSize({ width: 1280, height: 850 });
      await expect(storage.getByTestId("storage-export")).toBeVisible();
      await expect(storage.getByText(/PlanDatabase/)).toBeVisible();
      await expect(storage.getByTestId("storage-import")).toBeDisabled();
      await expect(storage.getByTestId("package-byte-progress")).toHaveCount(0);
      await storage.getByRole("tab", { name: "文件结构" }).click();
      await expect(transfers).toHaveAttribute("aria-selected", "false");
    }
  } finally {
    await close();
  }
});

test("A22 历史确认期间发生并发编辑，取消后磁盘字节和版本保持最新，再确认才恢复", async () => {
  const file = "版本恢复检查.md";
  const initial = "# 版本恢复检查\n\n首版原文\n";
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ versioning: true }, (root) => writeFileSync(path.join(root, file), initial)),
  );
  const read = () => call<{ text: string; version: string }>(page, "notes.read", { path: file });
  async function save(text: string) {
    const before = await read();
    await call(page, "notes.save", { path: file, text, expectedVersion: before.version });
    return read();
  }
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-history").click();
    await page.getByTestId("history-file").fill("版本恢复检查");
    await page.getByRole("option", { name: file, exact: true }).click();
    await page.getByLabel("版本名称", { exact: true }).fill("需要回读的版本");
    await page.getByRole("button", { name: "保存当前版本" }).click();
    const row = page.getByTestId("history-entry").filter({ hasText: "需要回读的版本" });
    await expect(row).toBeVisible();
    await save(initial + "第二次修改\n");
    await row.click();
    const restore = page.getByRole("button", { name: "恢复到此版本", exact: true });
    await restore.click();
    const dialog = page.getByRole("dialog", { name: "恢复到此版本" });
    const confirm = dialog.getByRole("button", { name: "确认恢复" });
    await expect(confirm).toBeEnabled();
    const concurrent = await save(initial + "并发写入保留内容\n");
    const disk = readFileSync(path.join(vault, file));
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(page.getByTestId("history-content")).toContainText("并发写入保留内容");
    expect((await read()).version).toBe(concurrent.version);
    expect(readFileSync(path.join(vault, file))).toEqual(disk);
    await restore.click();
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    expect((await read()).text).toBe(initial);
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(initial);
  } finally {
    await close();
  }
});
