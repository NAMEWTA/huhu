import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { engineReady } from "./session-slow-bridge.js";

test("B08 文件树工具栏批量导入后能打开两份原文，重名重试不覆盖", async () => {
  const { page, vault, close } = await openApp();
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    const upload = async (files: { name: string; body: string }[]) => {
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: "导入文件", exact: true }).click();
      await (
        await chooser
      ).setFiles(
        files.map(({ name, body }) => ({
          name,
          mimeType: name.endsWith(".txt") ? "text/plain" : "text/markdown",
          buffer: Buffer.from(body),
        })),
      );
    };
    const inputs = [
      { name: "周记.markdown", body: "导入记录甲" },
      { name: "清单.txt", body: "导入记录乙" },
    ];
    await upload(inputs);
    const original = new Map<string, string>();
    for (const { name, body } of inputs) {
      const relative = path.parse(name).name + ".md";
      const file = path.join(vault, relative);
      await expect.poll(() => existsSync(file) && readFileSync(file, "utf8")).toContain(body);
      await treeItem(page, relative).click();
      await expect(page.getByTestId("markdown-editor").locator(".ProseMirror:visible")).toContainText(body);
      original.set(file, readFileSync(file, "utf8"));
    }
    await upload([
      { name: "周记.md", body: "不应覆盖" },
      { name: "续篇.md", body: "新建续篇" },
    ]);
    await expect(page.getByText("已导入 1/2 篇笔记", { exact: true })).toBeVisible();
    await treeItem(page, "续篇.md").click();
    await expect(page.getByTestId("markdown-editor").locator(".ProseMirror:visible")).toContainText("新建续篇");
    for (const [file, bytes] of original) expect(readFileSync(file, "utf8")).toBe(bytes);
  } finally {
    await close();
  }
});
