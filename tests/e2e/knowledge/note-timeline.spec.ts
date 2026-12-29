import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem, treeMenu } from "../helpers/tree.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "./session-slow-bridge.js";
const old = "B05-原稿.md",
  now = "B05-当前文稿.md",
  other = "B05-无关.md";
const disk = Array.from({ length: 46 }, (_, i) => "第" + (i + 1) + "段实际正文。").join("\n\n") + "\n";
const marker = "B05未落盘尾字";
const target = path.basename(now, ".md");
const tagged = "---\ntags: [旁文]\n---\n\n旁文独有内容\n";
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

async function openFromTask(page: Page, task: TaskDto, entry: "正文" | "相关资源") {
  await openModuleFromDrawer(page, "任务");
  if (entry === "正文") await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
  const detail = page.getByTestId("task-detail");
  const related = detail.getByTestId("detail-references");
  const chip = detail.getByRole("button", { name: "Wiki link: " + target, exact: true });
  await expect(detail).toBeVisible();
  await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
  await expect(related).toContainText(now);
  await expect(chip).toHaveAttribute("data-resolution-state", "resolved");
  if (entry === "正文") await chip.press("Enter");
  else await related.getByRole("button", { name: target, exact: true }).click();
  const tab = page.getByTestId("document-tab").and(page.getByTitle(now, { exact: true }));
  const doc = page.getByTestId("note-document");
  await expect(tab).toHaveCount(1);
  await expect(tab).toBeVisible();
  await expect(doc).toBeVisible();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(doc.getByTestId("note-toolbar").locator(".notes-filename")).toHaveAttribute("title", now);
  await expect(doc.getByTestId("markdown-editor")).toContainText("第1段实际正文。");
}

async function resumeFromTask(page: Page, task: TaskDto, vault: string) {
  const doc = page.getByTestId("note-document");
  const editor = doc.getByTestId("markdown-editor");
  const file = treeItem(page, now);
  const side = treeItem(page, other);
  const draft = () => call(page, "notes.draft.get", { path: now });
  const rules = () => call(page, "notes.hidden.get", {});
  await side.click();
  await expect(editor).toContainText("旁文独有内容");
  await expect(editor).not.toContainText(marker);
  await expect.poll(draft).toMatchObject({ text: disk + marker });
  await openFromTask(page, task, "相关资源");
  await doc.getByTestId("note-draft-restore").click();
  const checkDraft = async () => {
    await expect(doc.getByTestId("note-toolbar").locator(".notes-filename")).toHaveAttribute("title", now);
    await expect(editor).toContainText(marker);
    await expect(doc.getByTestId("note-save")).toBeEnabled();
    expect(readFileSync(path.join(vault, now), "utf8")).toBe(disk);
  };
  await checkDraft();
  await treeMenu(page, file, /隐藏/);
  await expect(file).toHaveCount(0);
  await expect(side).toBeVisible();
  expect(await rules()).toMatchObject({ displayIgnore: "/" + now });
  await checkDraft();
  const tags = page.getByTestId("notes-section-tags");
  await tags.press("Enter");
  const picker = page.getByRole("dialog", { name: "标签筛选", exact: true });
  await picker.getByRole("button", { name: "旁文", exact: true }).click();
  await expect(tags).toHaveAccessibleName("标签列表 · 旁文");
  await page.getByTestId("notes-hidden-manage").click();
  await page.getByTestId("notes-hidden-restore").press("Enter");
  await expect.poll(rules).toMatchObject({ displayIgnore: "" });
  await expect(page.getByTestId("notes-hidden-manage")).toHaveCount(0);
  await expect(side).toBeVisible();
  await expect(file).toHaveCount(0);
  await checkDraft();
  await page.getByRole("button", { name: "清除标签", exact: true }).click();
  await expect(file).toBeVisible();
  await checkDraft();
  expect(await draft()).toMatchObject({ text: disk + marker });
  expect(readFileSync(path.join(vault, other), "utf8")).toBe(tagged);
}

test("B05 B11 组合 3 从任务比较未保存稿时发生外改，返回保留选区并显式处理冲突", async () => {
  test.setTimeout(120_000);
  const initial = "第1段实际正文。";
  const mine = initial + marker;
  const external = "另一位作者在比较期间写入的正文。";
  const { app, page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ notes: true, versioning: true, tasks: true }, (root) => {
      writeFileSync(path.join(root, now), "早先的文稿正文。");
    }),
  );
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { editor: { autosave: false } } });
    const file = path.join(vault, now);
    const read = () => call<{ text: string; version: string }>(page, "notes.read", { path: now });
    const head = await read();
    const checkpoint = await call<{ id: string }>(page, "history.checkpoint", {
      path: now,
      title: "外改前检查点",
      expectedVersion: head.version,
    });
    expect(checkpoint).toMatchObject({ path: now, id: expect.any(String) });
    await call(page, "notes.save", { path: now, expectedVersion: head.version, text: initial });
    await page.reload();
    await engineReady(page);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1360, 900));
    const task = await call<TaskDto>(page, "tasks.create", {
      title: "核对比较期间的外改",
      body: "参阅 [[" + target + "]]",
    });
    const writes: string[] = [];
    const comparisons: unknown[] = [];
    const saves: unknown[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability, input } = request.postDataJSON();
      if (capability === "history.read") comparisons.push(input);
      if (capability === "notes.save") saves.push(input);
      if (["notes.save", "history.restore", "history.checkpoint", "tasks.update"].includes(capability))
        writes.push(capability);
    });
    await openModuleFromDrawer(page, "任务");
    await page.getByRole("button", { name: "打开任务 " + task.title, exact: true }).click();
    const detail = page.getByTestId("task-detail");
    await expect(detail).toBeVisible();
    await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    await expect(detail.getByTestId("detail-references")).toContainText(now);
    const body = detail.getByTestId("task-detail-editor").getByTestId("task-body");
    const link = body
      .locator('.ProseMirror[contenteditable="true"]')
      .getByRole("button", { name: "Wiki link: " + target, exact: true });
    await expect(link).toHaveAttribute("data-resolution-state", "resolved");
    await link.press("Enter");
    const tab = page.getByTestId("document-tab").and(page.getByTitle(now, { exact: true }));
    await expect(tab).toHaveCount(1);
    await expect(tab).toBeVisible();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const doc = page.getByTestId("note-document");
    await expect(doc).toBeVisible();
    const toolbar = doc.getByTestId("note-toolbar");
    await expect(toolbar.locator(".notes-filename")).toHaveAttribute("title", now);
    await expect(doc.getByTestId("markdown-editor")).toContainText(initial);
    await toolbar.getByRole("tab", { name: "源码", exact: true }).click();
    const details = toolbar.getByRole("button", { name: "文档详情", exact: true });
    await expect(details).toHaveAttribute("aria-expanded", /^(true|false)$/);
    if ((await details.getAttribute("aria-expanded")) === "false") await details.click();
    const inspector = page.getByTestId("note-inspector");
    await inspector.getByRole("button", { name: "版本历史", exact: true }).click();
    const saved = inspector.getByRole("button", { name: /^原位比较保存版本 外改前检查点 / });
    await expect(saved).toBeVisible();
    const field = doc.getByTestId("markdown-editor").locator(".cm-content:visible");
    const state = doc.getByTestId("save-state");
    const selection = () =>
      field.evaluate((el) => {
        const range = el.ownerDocument.getSelection();
        if (!range?.anchorNode || !range.focusNode || !el.contains(range.anchorNode) || !el.contains(range.focusNode))
          return null;
        const offset = (node: Node, end: number) => {
          const prefix = el.ownerDocument.createRange();
          prefix.selectNodeContents(el);
          prefix.setEnd(node, end);
          return prefix.toString().length;
        };
        return {
          text: range.toString(),
          anchor: offset(range.anchorNode, range.anchorOffset),
          focus: offset(range.focusNode, range.focusOffset),
        };
      });
    await field.click();
    const original = await field.elementHandle();
    await field.press("ControlOrMeta+End");
    await page.keyboard.insertText(marker);
    await field.press("Shift+ArrowLeft");
    const backward = { text: "字", anchor: mine.length, focus: mine.length - 1 };
    await expect.poll(selection).toEqual(backward);
    await expect(state).toHaveText("未保存修改");
    await saved.click();
    const compare = page.getByTestId("note-timeline-comparison");
    await expect(compare).toContainText("早先的文稿正文。");
    await expect(compare).toContainText("当前文稿（未保存）");
    await expect(compare).toContainText(marker);
    expect(comparisons).toEqual([{ path: now, entryId: checkpoint.id, currentDocument: true }]);
    expect(readFileSync(file, "utf8")).toBe(initial);
    const baseline = await read();
    writeFileSync(file, external);
    // Wait for the live document to notice the independent write while the comparison is still open.
    await expect(state).toHaveText("文件已被外部修改", { timeout: 15_000 });
    await expect(compare).toBeVisible();
    await expect(compare).toContainText(marker);
    await expect(compare).not.toContainText(external);
    const changed = await read();
    expect(changed.text).toBe(external);
    expect(changed.version).not.toBe(baseline.version);
    await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
    await expect(compare).toHaveCount(0);
    await expect(toolbar.getByRole("tab", { name: "源码", exact: true })).toHaveAttribute("aria-selected", "true");
    expect(await field.evaluate((current, previous) => current === previous, original)).toBe(true);
    await expect(field).toBeFocused();
    await expect.poll(selection).toEqual(backward);
    await expect(field).toHaveText(mine);
    await expect(doc.getByTestId("note-save-conflict")).toBeVisible();
    expect(readFileSync(file, "utf8")).toBe(external);
    await doc.getByTestId("note-keep-mine").click();
    await expect(state).toHaveText("未保存修改");
    expect(readFileSync(file, "utf8")).toBe(external);
    expect(writes).toEqual([]);
    await doc.getByTestId("note-save").click();
    await expect(state).toHaveText("已保存");
    expect(await read()).toMatchObject({ text: mine });
    expect(readFileSync(file, "utf8")).toBe(mine);
    expect(await call(page, "tasks.read", { id: task.id })).toMatchObject({
      id: task.id,
      body: task.body,
      version: task.version,
    });
    expect(writes).toEqual(["notes.save"]);
    expect(saves).toMatchObject([{ path: now, text: mine, expectedVersion: changed.version }]);
  } finally {
    await close();
  }
});

for (const entry of ["实时预览", "源码", "阅读", "任务"] as const) {
  const viaTask = entry === "任务";
  const mode = viaTask ? "源码" : entry;
  const title = viaTask
    ? "组合 3 同一任务正文和相关资源进入同一页，比较未保存正文后返回原选区"
    : "文档详情原位比较草稿与提交 · " + mode;
  test(title, async () => {
    if (viaTask) test.setTimeout(120_000);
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
        writeFileSync(path.join(p, other), viaTask ? tagged : "无关");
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
        task = await call<TaskDto>(page, "tasks.create", {
          title: "同一任务的文稿核对",
          body: "核对原文 [[" + target + "]]",
        });
        await openFromTask(page, task, "正文");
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
        await page.keyboard.insertText(marker);
        await expect(field).toContainText(marker);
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
        if (mode !== "阅读") await expect(compare).toContainText(marker);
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
          await expect(field).toContainText(marker);
        }
      }
      if (mode !== "阅读") {
        await page.keyboard.press("ControlOrMeta+z");
        await expect(field).not.toContainText(marker);
      }
      if (task) {
        // CodeMirror resolves printable event.key before Shift. Match the platform redo binding.
        await page.keyboard.press(process.platform === "darwin" ? "Meta+Shift+Z" : "Control+y");
        await expect(field).toContainText(marker);
        await test.step("切换文档后从任务相关资源恢复同一草稿，隐藏、筛标签再清除规则", () =>
          resumeFromTask(page, task, vault));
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
