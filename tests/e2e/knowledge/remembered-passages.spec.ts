import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../helpers/launch.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效", async () => {
  const name = "发布任务.md";
  const quote = "发布前复核配置";
  const text = `# 发布任务\n\n${quote}\n\n记录任务结果。\n`;
  const desktop = await openApp({}, (vault) => writeFileSync(path.join(vault, name), text));
  const { page, vault } = desktop;
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await treeItem(page, name).click();
    const editor = page.getByTestId("markdown-editor");
    const line = editor.locator(".ProseMirror").getByText(quote, { exact: true });
    await line.click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe(quote);
    await page.getByRole("button", { name: "记住所选", exact: true }).click();
    const form = page.getByRole("dialog", { name: "记住" });
    await expect(form.getByLabel("记忆内容")).toHaveValue(quote);
    await form.getByLabel("记忆内容").fill("发布准备检查");
    const [written] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/v1/call" &&
          request.postDataJSON()?.capability === "memory.remember"
        );
      }),
      form.getByRole("button", { name: "写入记忆" }).click(),
    ]);
    expect(await written.json()).toMatchObject({
      ok: true,
      data: { ref: expect.stringContaining("huhu://knowledge/memory/") },
    });
    await expect(form).toBeHidden();
    const detail = page.getByRole("region", { name: "记忆详情", exact: true });
    await expect(detail.getByRole("heading", { name: "发布准备检查" })).toBeVisible();
    await detail.getByRole("tab", { name: /^证据/ }).click();
    await expect(detail.getByText(quote, { exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "在来源笔记中定位" }).click();
    await expect(editor).toHaveAttribute("data-editor-mode", "source");

    await expect(page.getByTestId("document-tab").filter({ hasText: "发布任务" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.getByRole("button", { name: "关闭 发布任务", exact: true }).click();
    await treeItem(page, name).click();
    const highlight = editor.locator("mark.editor-remembered-passage");
    await expect(highlight).toHaveText(quote);
    expect(readFileSync(path.join(vault, name), "utf8")).toBe(text);

    await page.getByRole("button", { name: "文档详情", exact: true }).click();
    await page.getByTestId("note-inspector").getByRole("tab", { name: "来源", exact: true }).click();
    const backlinks = page.getByRole("region", { name: "关联记忆" });
    await backlinks.getByRole("button", { name: "发布准备检查", exact: true }).click();
    const exact = page.getByRole("dialog", { name: "准确版本" });
    await expect(exact).toContainText("发布准备检查");
    await exact.getByRole("button", { name: "关闭", exact: true }).last().click();

    const first = await call<{ version: string }>(page, "notes.read", { path: name });
    const moved = "当周工作说明\n\n" + text;
    await call(page, "notes.save", { path: name, expectedVersion: first.version, text: moved });
    await expect(editor).toContainText("当周工作说明");
    await expect(highlight).toHaveText(quote);
    const next = await call<{ version: string }>(page, "notes.read", { path: name });
    await call(page, "notes.save", {
      path: name,
      expectedVersion: next.version,
      text: moved.replace(quote, "发布前填写表单"),
    });
    await expect(backlinks.getByText("原文选区已无法定位")).toBeVisible();
    await expect(highlight).toHaveCount(0);
    await expect(backlinks.getByRole("button", { name: "发布准备检查", exact: true })).toBeVisible();
  } finally {
    await desktop.close();
  }
});
