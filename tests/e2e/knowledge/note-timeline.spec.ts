import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";
const old = "B05-原稿.md",
  now = "B05-当前文稿.md",
  other = "B05-无关.md";
const disk = Array.from({ length: 46 }, (_, i) => "第" + (i + 1) + "段实际正文。").join("\n\n") + "\n";
const ordinary = (root: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "user.name=HUHU ordinary fixture",
      "-c",
      "user.email=fixture@invalid.example",
      "-c",
      "commit.gpgSign=false",
      ...args,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
      },
    },
  ).trim();
for (const mode of ["实时预览", "源码", "阅读"] as const) {
  test("文档详情原位比较草稿与提交 · " + mode, async () => {
    let historical = "";
    const { page, vault, close } = await openOwnedApp(
      {},
      withPluginChoices({ notes: true, versioning: true }, (p) => {
        ordinary(p, "init", "--quiet");
        writeFileSync(path.join(p, old), "较早的原文\n" + disk);
        ordinary(p, "add", "--", old);
        ordinary(p, "commit", "-qm", "早期文稿");
        historical = ordinary(p, "rev-parse", "HEAD");
        ordinary(p, "mv", "--", old, now);
        ordinary(p, "commit", "-qm", "文稿改名");
        writeFileSync(path.join(p, now), disk);
        ordinary(p, "add", "--", now);
        ordinary(p, "commit", "-qm", "当前磁盘正文");
        writeFileSync(path.join(p, other), "无关");
        ordinary(p, "add", "--", other);
        ordinary(p, "commit", "-qm", "不应列出的旁文件");
      }),
    );
    try {
      await engineReady(page);
      await call(page, "settings.update", { patch: { editor: { autosave: false } } });
      await call(page, "history.checkpoint", { path: now, title: "原位检查点" });
      expect((await call<{ editor: { autosave: boolean } }>(page, "settings.get", {})).editor.autosave).toBe(false);
      await page.reload();
      await engineReady(page);
      await page.getByRole("button", { name: "知识库", exact: true }).first().click();
      await treeItem(page, now).click();
      const doc = page.getByTestId("note-document"),
        toolbar = doc.getByTestId("note-toolbar");
      await toolbar.getByRole("tab", { name: mode, exact: true }).click();
      const details = toolbar.getByRole("button", { name: "文档详情", exact: true });
      await details.evaluate((el) => {
        if (!(el instanceof HTMLElement)) throw new Error("实际文档详情按钮身份无效");
        if (el.getAttribute("aria-expanded") === "false") el.click();
      });
      const inspector = page.getByTestId("note-inspector");
      await inspector.getByRole("button", { name: "版本历史", exact: true }).click();
      const project = inspector.getByTestId("note-project-timeline");
      await expect(project).toContainText("文稿改名");
      await expect(project).toContainText(old);
      await expect(project).not.toContainText("不应列出的旁文件");
      await expect(inspector.getByRole("button", { name: /原位比较保存版本 原位检查点/ })).toBeVisible();
      const surface = doc.getByTestId("markdown-editor"),
        field = surface
          .locator(mode === "源码" ? ".cm-content" : ".ProseMirror")
          .filter({ visible: true })
          .first();
      await expect(field).toBeVisible();
      const node = await field.elementHandle();
      expect(node).not.toBeNull();
      if (mode !== "阅读") {
        await field.click();
        await page.keyboard.press("ControlOrMeta+End");
        await page.keyboard.insertText("B05未落盘尾字");
        await expect(field).toContainText("B05未落盘尾字");
        await page.keyboard.press("Shift+ArrowLeft");
      }
      const readPosition = () =>
        field.evaluate((el) => {
          let p: Element | null = el;
          const a: number[] = [];
          while (p && p.closest('[data-testid="note-document"]')) {
            if (p.scrollHeight > p.clientHeight + 1) a.push(Math.round(p.scrollTop));
            p = p.parentElement;
          }
          return a;
        });
      const before = await readPosition(),
        head = ordinary(vault, "rev-parse", "HEAD"),
        index = ordinary(vault, "ls-files", "--stage");
      expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
      const writes: string[] = [];
      page.on("request", (req) => {
        if (req.method() !== "POST" || !req.url().endsWith("/api/v1/call")) return;
        try {
          const cap = (req.postDataJSON() as { capability?: string }).capability;
          if (cap && ["notes.save", "history.restore", "history.checkpoint"].includes(cap)) writes.push(cap);
        } catch {
          /* non-JSON unrelated request */
        }
      });
      await project.getByRole("button", { name: new RegExp("^原位比较项目提交 " + historical.slice(0, 8)) }).click();
      const compare = page.getByTestId("note-timeline-comparison");
      await expect(compare).toBeVisible();
      await expect(compare).toContainText("较早的原文");
      await expect(compare).toContainText(mode === "阅读" ? "当前文稿（已保存）" : "当前文稿（未保存）");
      if (mode !== "阅读") await expect(compare).toContainText("B05未落盘尾字");
      await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
      await expect(compare).toBeHidden();
      await expect(toolbar.getByRole("tab", { name: mode, exact: true })).toHaveAttribute("aria-selected", "true");
      expect(await node!.evaluate((el) => el.isConnected)).toBe(true);
      await expect.poll(() => surface.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true);
      expect(await readPosition()).toEqual(before);
      if (mode !== "阅读") {
        if (mode === "源码" || mode === "实时预览")
          await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("字");
        await page.keyboard.press("ControlOrMeta+z");
        await expect(field).not.toContainText("B05未落盘尾字");
      }
      expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
      expect(ordinary(vault, "rev-parse", "HEAD")).toBe(head);
      expect(ordinary(vault, "ls-files", "--stage")).toBe(index);
      expect(writes).toEqual([]);
    } finally {
      await close();
    }
  });
}
