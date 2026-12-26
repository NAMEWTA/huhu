import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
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

async function openFromTask(page: Page) {
  const target = path.basename(now, ".md");
  const body = "核对原文 [[" + target + "]]";
  const task = await call<TaskDto>(page, "tasks.create", { title: "同一任务的文稿核对", body });
  await openModuleFromDrawer(page, "任务");
  await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
  const detail = page.getByTestId("task-detail");
  const related = detail.getByTestId("detail-references");
  const chip = detail.getByRole("button", { name: "Wiki link: " + target, exact: true });
  const tab = page.getByTestId("document-tab").and(page.getByTitle(now, { exact: true }));
  const doc = page.getByTestId("note-document");
  const verifyTarget = async () => {
    await expect(tab).toHaveCount(1);
    await expect(tab).toBeVisible();
    await expect(doc).toBeVisible();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(doc.getByTestId("note-toolbar").locator(".notes-filename")).toHaveAttribute("title", now);
    await expect(doc.getByTestId("markdown-editor")).toContainText("第1段实际正文。");
  };
  await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
  await expect(related).toContainText(now);
  await expect(chip).toHaveAttribute("data-resolution-state", "resolved");
  await chip.press("Enter");
  await verifyTarget();
  await openModuleFromDrawer(page, "任务");
  await expect(detail).toBeVisible();
  await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
  await expect(related).toContainText(now);
  await related.getByRole("button", { name: target, exact: true }).click();
  await verifyTarget();
  return task;
}

for (const entry of ["实时预览", "源码", "阅读", "任务"] as const) {
  const viaTask = entry === "任务";
  const mode = viaTask ? "源码" : entry;
  const title = viaTask
    ? "组合 3 同一任务正文和相关资源进入同一页，比较未保存正文后返回原选区"
    : "文档详情原位比较草稿与提交 · " + mode;
  test(title, async () => {
    let historical = "";
    const { app, page, vault, close } = await openOwnedApp(
      {},
      withPluginChoices({ notes: true, versioning: true, ...(viaTask ? { tasks: true } : {}) }, (p) => {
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
      const checkpoint = await call<{ id: string; path: string } | null>(page, "history.checkpoint", {
        path: now,
        title: "原位检查点",
      });
      expect((await call<{ editor: { autosave: boolean } }>(page, "settings.get", {})).editor.autosave).toBe(false);
      await page.reload();
      await engineReady(page);
      const head = ordinary(vault, "rev-parse", "HEAD"),
        index = ordinary(vault, "ls-files", "--stage");
      const writes: string[] = [];
      const reads: Array<{ kind: "saved" | "git"; current: boolean }> = [];
      page.on("request", (req) => {
        if (req.method() !== "POST" || !req.url().endsWith("/api/v1/call")) return;
        try {
          const { capability, input } = req.postDataJSON() as {
            capability: string;
            input?: {
              path?: string;
              entryId?: string;
              currentDocument?: boolean;
              request?: { kind?: string; path?: string; id?: string; head?: string };
            };
          };
          if (["notes.save", "history.restore", "history.checkpoint"].includes(capability)) writes.push(capability);
          if (capability === "history.read")
            reads.push({
              kind: "saved",
              current: input?.path === now && input.entryId === checkpoint?.id && input.currentDocument === true,
            });
          const project = input?.request;
          if (capability === "git.history" && project?.kind === "document-file")
            reads.push({
              kind: "git",
              current: project.path === now && project.id === historical && project.head === head,
            });
        } catch {
          /* non-JSON unrelated request */
        }
      });
      let task: TaskDto | undefined;
      if (viaTask) {
        expect(checkpoint).toMatchObject({ path: now, id: expect.any(String) });
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1360, 900));
        task = await openFromTask(page);
      } else {
        await page.getByRole("button", { name: "知识库", exact: true }).first().click();
        await treeItem(page, now).click();
      }
      const doc = page.getByTestId("note-document"),
        toolbar = doc.getByTestId("note-toolbar");
      await toolbar.getByRole("tab", { name: mode, exact: true }).click();
      const details = toolbar.getByRole("button", { name: "文档详情", exact: true });
      await expect(details).toHaveAttribute("aria-expanded", /^(true|false)$/);
      if ((await details.getAttribute("aria-expanded")) === "false") await details.click();
      const inspector = page.getByTestId("note-inspector");
      await inspector.getByRole("button", { name: "版本历史", exact: true }).click();
      const project = inspector.getByTestId("note-project-timeline");
      await expect(project).toContainText("文稿改名");
      await expect(project).toContainText(old);
      await expect(project).not.toContainText("不应列出的旁文件");
      const saved = inspector.getByRole("button", { name: /原位比较保存版本 原位检查点/ });
      await expect(saved).toBeVisible();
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
      if (viaTask) await expect.poll(async () => (await readPosition()).some((top) => top > 0)).toBe(true);
      const before = await readPosition();
      expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
      const selectedText = () =>
        field.evaluate((el) => {
          const selection = el.ownerDocument.getSelection();
          if (!selection || !el.contains(selection.anchorNode) || !el.contains(selection.focusNode)) return null;
          return { text: selection.toString(), anchor: selection.anchorOffset, focus: selection.focusOffset };
        });
      if (mode !== "阅读") await expect.poll(selectedText).toMatchObject({ text: "字" });
      const selected = await selectedText();
      if (mode !== "阅读") expect(selected?.text).toBe("字");
      const committed = project.getByRole("button", {
        name: new RegExp("^原位比较项目提交 " + historical.slice(0, 8)),
      });
      for (const choice of viaTask ? [committed, saved] : [committed]) {
        const at = reads.length;
        await choice.click();
        const compare = page.getByTestId("note-timeline-comparison");
        await expect(compare).toBeVisible();
        await expect(compare).toContainText(choice === committed ? "较早的原文" : "原位检查点");
        await expect(compare).toContainText(mode === "阅读" ? "当前文稿（已保存）" : "当前文稿（未保存）");
        if (mode !== "阅读") await expect(compare).toContainText("B05未落盘尾字");
        if (viaTask) {
          const observed = reads.slice(at);
          expect(observed.length).toBeGreaterThan(0);
          for (const read of observed)
            expect(read).toEqual({ kind: choice === committed ? "git" : "saved", current: true });
          expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
        }
        await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
        await expect(compare).toBeHidden();
        await expect(toolbar.getByRole("tab", { name: mode, exact: true })).toHaveAttribute("aria-selected", "true");
        expect(await node!.evaluate((el) => el.isConnected)).toBe(true);
        await expect.poll(() => surface.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true);
        if (viaTask) {
          expect(await field.evaluate((current, prior) => current === prior, node)).toBe(true);
          await expect(toolbar.locator(".notes-filename")).toHaveAttribute("title", now);
          expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
        }
        expect(await readPosition()).toEqual(before);
        if (mode !== "阅读") {
          await expect.poll(selectedText).toEqual(selected);
          await expect(field).toContainText("B05未落盘尾字");
        }
      }
      if (mode !== "阅读") {
        await page.keyboard.press("ControlOrMeta+z");
        await expect(field).not.toContainText("B05未落盘尾字");
      }
      expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
      expect(ordinary(vault, "rev-parse", "HEAD")).toBe(head);
      expect(ordinary(vault, "ls-files", "--stage")).toBe(index);
      if (task) {
        expect(await call<TaskDto>(page, "tasks.read", { id: task.id })).toMatchObject({
          id: task.id,
          body: task.body,
          version: task.version,
        });
      }
      expect(writes).toEqual([]);
    } finally {
      await close();
    }
  });
}
