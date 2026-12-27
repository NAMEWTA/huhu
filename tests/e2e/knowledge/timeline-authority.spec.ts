import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });
const file = "原位核对.md",
  other = "另一个文档.md";
const before = "仅历史中出现的原句",
  disk = "现在的磁盘稿",
  next = "另一篇的磁盘稿";
const marker = "尚未保存的新输入";
const fixture = () =>
  openOwnedApp(
    {},
    withPluginChoices({ notes: true, versioning: true }, (root) => {
      writeFileSync(path.join(root, file), before);
      writeFileSync(path.join(root, other), next);
    }),
  );

async function prepare(page: Page) {
  await engineReady(page);
  await call(page, "settings.update", { patch: { editor: { autosave: false } } });
  const { version } = await call<{ version: string }>(page, "notes.read", { path: file });
  const entry = await call<{ id: string }>(page, "history.checkpoint", {
    path: file,
    title: "撤权检查点",
    expectedVersion: version,
  });
  await call(page, "notes.save", { path: file, text: disk, expectedVersion: version });
  return { path: file, entryId: entry.id, currentDocument: true };
}

async function inspect(page: Page) {
  const writes: string[] = [];
  const reads: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input } = request.postDataJSON() as { capability: string; input: unknown };
    if (capability === "history.read") reads.push(input);
    if (["notes.save", "history.restore", "history.checkpoint"].includes(capability)) writes.push(capability);
  });
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await treeItem(page, file).click();
  const doc = page.getByTestId("note-document");
  const toolbar = doc.getByTestId("note-toolbar");
  await toolbar.getByRole("tab", { name: "源码", exact: true }).click();
  const editor = doc.getByTestId("markdown-editor").locator(".cm-content").filter({ visible: true }).first();
  await expect(editor).toContainText(disk);
  const details = toolbar.getByRole("button", { name: "文档详情", exact: true });
  if ((await details.getAttribute("aria-expanded")) === "false") await details.click();
  const inspector = page.getByTestId("note-inspector");
  await inspector.getByRole("button", { name: "版本历史", exact: true }).click();
  const saved = inspector.getByRole("button", { name: /^原位比较保存版本 撤权检查点 / });
  const compare = page.getByTestId("note-timeline-comparison");
  return { writes, reads, doc, editor, inspector, saved, compare };
}

test("B05 桌面比较中停用版本插件保留新输入，重新选择后切换文档不接收迟到正文", async () => {
  const { page, vault, close } = await fixture();
  const captured = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const delivered = Promise.withResolvers<void>();
  try {
    const input = await prepare(page);
    await page.reload();
    await engineReady(page);
    const { writes, reads, doc, editor, inspector, saved, compare } = await inspect(page);
    await expect(inspector.getByTestId("note-project-timeline")).toContainText("此知识库不是 Git 仓库");
    const original = await editor.elementHandle();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(marker);
    await expect(editor).toContainText(marker);
    await saved.click();
    await expect(compare).toContainText(before);
    await expect(compare).toContainText(marker);
    await call(page, "plugins.setEnabled", { id: "versioning", enabled: false });
    await expect(compare).toHaveCount(0);
    await expect(inspector).toContainText("版本历史插件已停用");
    await expect(saved).toHaveCount(0);
    await expect(editor).toContainText(marker);
    expect(await editor.evaluate((node, previous) => node === previous, original)).toBe(true);
    await call(page, "plugins.setEnabled", { id: "versioning", enabled: true });
    await expect(saved).toBeVisible();
    await expect(compare).toHaveCount(0);
    expect(reads).toEqual([input]);
    await editor.click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText(marker);
    await expect(editor).toContainText(disk);
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (
        request.method() !== "POST" ||
        (request.postDataJSON() as { capability: string }).capability !== "history.read"
      )
        return route.continue();
      const response = await route.fetch().catch((error: unknown) => {
        captured.reject(error);
        return null;
      });
      if (!response) return;
      captured.resolve();
      await release.promise;
      try {
        expect(await response.json()).toMatchObject({ ok: true, data: { text: before } });
        await route.fulfill({ response });
        delivered.resolve();
      } catch (error) {
        delivered.reject(error);
      }
    });
    await saved.click();
    await captured.promise;
    await expect(compare).toContainText("正在读取所选版本");
    await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
    await expect(compare).toHaveCount(0);
    await treeItem(page, other).click();
    await expect(doc.getByTestId("markdown-editor")).toContainText(next);
    release.resolve();
    await delivered.promise;
    await expect(compare).toHaveCount(0);
    await expect(doc.getByTestId("markdown-editor")).toContainText(next);
    await expect(inspector).not.toContainText("撤权检查点");
    await expect(page.locator("body")).not.toContainText(before);
    expect(reads).toEqual([input, input]);
    expect(writes).toEqual([]);
    expect(existsSync(path.join(vault, ".git"))).toBe(false);
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(disk);
    expect(readFileSync(path.join(vault, other), "utf8")).toBe(next);
  } finally {
    release.resolve();
    await close();
  }
});

test("B05 邀请 Web 在原位比较中撤回证据权限，清除历史正文且当前文件仍可读", async () => {
  const { page, vault, close } = await fixture();
  let browser: Browser | undefined;
  try {
    const input = await prepare(page);
    const scope = { scopeId: "scope-timeline" };
    const access = await createWebAccess(page, await startLocalHost(page), "原位比较");
    const { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", {
      expectedRevision: revision,
      grants: [{ subject: access.id, scope, purposes: ["recall", "evidence"] }],
    });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    await connectWebWorkbench(web, access.link);
    const { writes, reads, saved, compare, editor, doc } = await inspect(web);
    await saved.click();
    await expect(compare).toContainText(before);
    await expect(compare).toContainText(disk);
    // Narrow the previously ordinary file's purposes while the same invited subject keeps recall.
    await call(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: file },
        expectedRevision: "r0",
        scope,
        permissions: { recall: true, evidence: false },
      },
      "timeline-origin",
    );
    await expect(compare).toHaveCount(0);
    const webRead = async (capability: string, body: object) => {
      const response = await web.request.post(access.origin + "/api/v1/call", {
        headers: { origin: access.origin },
        data: { capability, input: body, requestId: randomUUID(), idempotencyKey: randomUUID() },
      });
      expect(response.ok()).toBe(true);
      return response.json();
    };
    expect(await webRead("history.read", input)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await webRead("notes.read", { path: file })).toMatchObject({ ok: true, data: { text: disk } });
    // The policy boundary remounts the workbench. Check the visible document before re-entering source mode.
    await expect(doc.getByTestId("markdown-editor").locator(".ProseMirror:visible, .cm-content:visible")).toContainText(
      disk,
    );
    await expect(web.locator("body")).not.toContainText(before);
    await doc.getByTestId("note-toolbar").getByRole("tab", { name: "源码", exact: true }).click();
    await expect(editor).toContainText(disk);
    await expect(web.locator("body")).not.toContainText(before);
    expect(reads).toEqual([input]);
    expect(writes).toEqual([]);
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(disk);
  } finally {
    await browser?.close();
    await close();
  }
});
