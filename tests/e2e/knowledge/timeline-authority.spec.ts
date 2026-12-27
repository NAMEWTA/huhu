import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import type { WebBootstrap } from "../../../packages/contracts/src/public-host.js";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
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
  const projectReads: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
    const { capability, input } = request.postDataJSON() as { capability: string; input: unknown };
    if (capability === "history.read") reads.push(input);
    if (capability === "git.history") {
      const { request } = input as { request?: { kind?: string } };
      if (request?.kind === "document-file") projectReads.push(request);
    }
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
  return { writes, reads, projectReads, doc, editor, inspector, saved, compare };
}

async function grantTimeline(page: Page, subject: string, scope: { scopeId: string }, purposes: string[]) {
  const { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  await call(page, "knowledge.policy.update", {
    expectedRevision: revision,
    grants: [{ subject, scope, purposes }],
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
}

async function invitedRead(web: Page, origin: string, capability: string, input: object) {
  const response = await web.request.post(origin + "/api/v1/call", {
    headers: { origin },
    data: { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
  });
  expect(response.ok()).toBe(true);
  return response.json();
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
    await grantTimeline(page, access.id, scope, ["recall", "evidence"]);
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
    const webRead = (capability: string, body: object) => invitedRead(web, access.origin, capability, body);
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

// Hold the actual decoded reply so cancelling the old fetch cannot turn this into a network error.
async function holdTimelineReply(page: Page, project?: { id: string; old: string; subject: string }) {
  return page.evaluateHandle(
    ({ project, before }) => {
      const decode = Response.prototype.json;
      const gate = Promise.withResolvers<void>();
      let received: number | undefined;
      let delivered = false;
      let flashed = false;
      const stale = project ? [project.old, project.subject, project.id.slice(0, 8), before] : [before];
      const containsOld = (value: string | null) => stale.some((token) => value?.includes(token));
      const check = () => {
        if (containsOld(document.body.textContent)) flashed = true;
        for (const node of document.querySelectorAll("[title], [aria-label]")) {
          if (containsOld(node.getAttribute("title")) || containsOld(node.getAttribute("aria-label"))) flashed = true;
        }
      };
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (containsOld(record.oldValue)) flashed = true;
          for (const node of record.addedNodes) if (containsOld(node.textContent)) flashed = true;
        }
        check();
      });
      Response.prototype.json = async function (this: Response) {
        const result = await decode.call(this);
        const data = result?.data;
        const selected = project
          ? data?.kind === "document-file" &&
            data.id === project.id &&
            data.content?.kind === "text" &&
            data.content.text === before
          : data?.text === before;
        if (this.url.endsWith("/api/v1/call") && result?.ok && selected) {
          received = performance.now();
          await gate.promise;
          delivered = true;
        }
        return result;
      };
      return {
        ready: () => received !== undefined && performance.now() - received >= 500,
        monitor() {
          check();
          observer.observe(document.body, {
            subtree: true,
            childList: true,
            characterDataOldValue: true,
            attributeOldValue: true,
            attributeFilter: ["title", "aria-label"],
          });
        },
        async finish() {
          Response.prototype.json = decode;
          gate.resolve();
          await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
          check();
          observer.disconnect();
          return { delivered, flashed };
        },
      };
    },
    { project, before },
  );
}

test("B05 桌面读取检查点时遗忘记忆，迟到正文不回闪且旧检查点不能恢复", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await fixture();
  try {
    const input = await prepare(page);
    const current = await call<{ version: string; text: string }>(page, "notes.read", { path: file });
    expect(current.text).toBe(disk);
    const kept = await call<{ id: string }>(page, "history.checkpoint", {
      path: file,
      title: "可保留的当前稿",
      expectedVersion: current.version,
    });
    // Only the old checkpoint shares the forgotten statement. The same live path must remain readable.
    const memory = await call<KnowledgeCapabilityOutput<"memory.remember">>(page, "memory.remember", {
      statement: before,
      type: "fact",
      scope: {},
    });
    const item = await call<KnowledgeCapabilityOutput<"knowledge.read">>(page, "knowledge.read", { ref: memory.ref });
    const { saved, compare, doc, reads, writes } = await inspect(page);
    await saved.click();
    await expect(compare).toContainText(before);
    await expect(compare).toContainText(disk);
    await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
    await expect(compare).toHaveCount(0);

    const pending = await holdTimelineReply(page);
    let observed;
    try {
      await saved.click();
      await expect.poll(() => pending.evaluate((probe) => probe.ready()), { timeout: 12_000 }).toBe(true);
      await expect(compare).toContainText("正在读取所选版本");
      expect(reads).toEqual([input, input]);
      const receipt = await call<KnowledgeCapabilityOutput<"memory.forget">>(page, "memory.forget", {
        mode: "apply",
        ref: item.ref,
        expectedRevision: item.revision,
      });
      expect(receipt).toMatchObject({ mode: "apply", deletionEpoch: 1 });
      await expect(compare).toHaveCount(0);
      await pending.evaluate((probe) => probe.monitor());
    } finally {
      observed = await pending.evaluate((probe) => probe.finish());
      await pending.dispose();
    }
    expect(observed).toEqual({ delivered: true, flashed: false });
    await expect(doc.getByTestId("markdown-editor").locator(".ProseMirror:visible, .cm-content:visible")).toContainText(
      disk,
    );
    await expect(compare).toHaveCount(0);
    expect(reads).toEqual([input, input]);
    expect(writes).toEqual([]);
    await expect(call(page, "history.read", input)).rejects.toThrow("NOT_FOUND");
    await expect(
      call(page, "history.restore", { path: file, entryId: input.entryId, expectedCurrentVersion: current.version }),
    ).rejects.toThrow("NOT_FOUND");
    expect(await call(page, "history.read", { ...input, entryId: kept.id })).toEqual({ text: disk });
    expect(await call(page, "notes.read", { path: file })).toMatchObject({ text: disk, version: current.version });
    await expect(page.locator("body")).not.toContainText(before);
    expect(writes).toEqual(["history.restore"]);
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(disk);
  } finally {
    await close();
  }
});

test("B05 受邀 Web 项目提交读取在途撤权，同页换主体不回闪旧路径与正文", async () => {
  test.setTimeout(120_000);
  const old = "改名前的项目稿.md";
  const subject = "仅首位受邀者可见的提交";
  let id = "";
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ notes: true, versioning: true }, (root) => {
      const git = initGraphRepository(root);
      git("config", "core.autocrlf", "false");
      writeFileSync(path.join(root, old), before);
      git("add", "--", old);
      git("commit", "-qm", subject);
      id = git("rev-parse", "HEAD");
      git("mv", "--", old, file);
      git("commit", "-qm", "项目稿改名");
      writeFileSync(path.join(root, file), disk);
      git("add", "--", file);
      git("commit", "-qm", "当前项目稿");
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const listener = await startLocalHost(page);
    const owner = await createWebAccess(page, listener, "比较项目稿");
    const snapshot = () => ({
      head: runGraphGit(vault, ["rev-parse", "HEAD"]),
      refs: runGraphGit(vault, ["show-ref"]),
      index: readFileSync(path.join(vault, ".git", "index")),
      original: existsSync(path.join(vault, old)),
      text: readFileSync(path.join(vault, file), "utf8"),
    });
    const initial = snapshot();
    expect(initial).toMatchObject({ original: false, text: disk });
    const list = { kind: "document-commits", path: file, limit: 25 };
    const selection = { ...list, kind: "document-file", id, head: initial.head };
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce" });
    await connectWebWorkbench(web, owner.link);
    const identity = async () => {
      const response = await web.request.get(owner.origin + "/api/v1/bootstrap");
      expect(response.status()).toBe(200);
      return (await response.json()) as WebBootstrap;
    };
    const first = await identity();
    const { writes, inspector, compare, editor, projectReads: reads } = await inspect(web);
    const project = inspector.getByTestId("note-project-timeline");
    const choice = project.getByRole("button", {
      name: "原位比较项目提交 " + id.slice(0, 8) + " " + subject,
      exact: true,
    });
    await expect(choice).toContainText("历史路径：" + old);
    await choice.click();
    await expect(compare).toContainText(before);
    await expect(compare).toContainText(disk);
    await compare.getByRole("button", { name: "返回文稿", exact: true }).click();
    await expect(compare).toHaveCount(0);
    await expect(editor).toContainText(disk);
    expect(reads).toEqual([selection]);

    const pending = await holdTimelineReply(web, { id, old, subject });
    let observed;
    try {
      await choice.click();
      await expect(compare).toContainText("正在读取所选版本");
      await expect.poll(() => pending.evaluate((probe) => probe.ready()), { timeout: 12_000 }).toBe(true);
      expect(await call(page, "access.keys.revoke", { id: owner.id })).toEqual({ revoked: true });
      await expect(web.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 });
      await expect(compare).toHaveCount(0);
      await expect(project).toHaveCount(0);
      expect((await web.request.get(owner.origin + "/api/v1/bootstrap")).status()).toBe(401);
      await pending.evaluate((probe) => probe.monitor());

      const second = await createWebAccess(page, listener, "只读当前项目稿");
      const scope = { scopeId: "scope-projectnote" };
      await call(
        page,
        "knowledge.sources.configure",
        {
          registration: { kind: "vault", path: file },
          expectedRevision: "r0",
          scope,
          permissions: { recall: true, evidence: true },
        },
        "timeline-project-scope",
      );
      await grantTimeline(page, second.id, scope, ["recall"]);
      const key = web.getByLabel("网页访问密钥", { exact: true });
      const token = new URLSearchParams(new URL(second.link).hash.slice(1)).get("key");
      if (!token) throw new Error("缺少测试邀请");
      await key.fill(token);
      await key.press("Enter");
      await engineReady(web);
      const current = await identity();
      expect(first.vaultInstance === current.vaultInstance && first.generation === current.generation).toBe(true);
      expect(first.draftScopeId !== current.draftScopeId).toBe(true);
      await inspect(web);
      await expect(project).toContainText("无法读取当前文件的项目历史");
      await expect(choice).toHaveCount(0);
      for (const request of [list, selection]) {
        const denied = await invitedRead(web, owner.origin, "git.history", { request });
        expect(denied).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
        for (const hidden of [old, subject, before]) expect(JSON.stringify(denied)).not.toContain(hidden);
      }
    } finally {
      observed = await pending.evaluate((probe) => probe.finish());
      await pending.dispose();
    }
    expect(observed).toEqual({ delivered: true, flashed: false });
    await expect(compare).toHaveCount(0);
    await expect(project).toContainText("无法读取当前文件的项目历史");
    await expect(editor).toHaveText(disk);
    expect(await invitedRead(web, owner.origin, "notes.read", { path: file })).toMatchObject({
      ok: true,
      data: { text: disk },
    });
    expect(reads).toEqual([selection, selection]);
    expect(writes).toEqual([]);
    expect(snapshot()).toEqual(initial);
  } finally {
    await browser?.close();
    await close();
  }
});
