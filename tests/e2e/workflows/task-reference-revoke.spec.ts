import { chromium, expect, test, type Browser } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { caller } from "../helpers/task-codex.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

test("B11 受邀 Web 缺页核对后撤回目录权限，旧确认拒写且正文和相关资源只保留获准候选", async () => {
  test.setTimeout(120_000);
  const folder = "任务资料/项目 A";
  const target = folder + "/未来 纪要.md";
  const short = "共用纪要";
  const privateDir = "仅受限候选包含的目录";
  const hidden = folder + "/" + privateDir + "/" + short + ".md";
  const visible = folder + "-公开/" + short + ".md";
  const secret = "受限候选独有正文";
  const ordinary = "同前缀目录仍可读取的原文";
  const title = "核对引用期间权限变化";
  const body = "选择 [[" + short + "]]，待建 [[" + target + "]]。";
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ tasks: true, notes: true }, (root) => {
      for (const [file, text] of [
        [hidden, secret],
        [visible, ordinary],
      ] as const) {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), text, { flag: "wx" });
      }
    }),
  );
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const call = await caller(page);
    const task = await call<TaskDto>("tasks.create", { title, body });
    const original = readFileSync(path.join(vault, task.path));
    const unchanged = async () => {
      expect(await call<TaskDto>("tasks.read", { id: task.id })).toMatchObject({
        id: task.id,
        path: task.path,
        body,
        version: task.version,
        inputRevision: task.inputRevision,
        inputHash: task.inputHash,
      });
      expect(readFileSync(path.join(vault, task.path))).toEqual(original);
      expect(existsSync(path.join(vault, target))).toBe(false);
      expect(readdirSync(path.join(vault, folder))).toEqual([privateDir]);
      expect(readFileSync(path.join(vault, hidden), "utf8")).toBe(secret);
      expect(readFileSync(path.join(vault, visible), "utf8")).toBe(ordinary);
    };
    const access = await createWebAccess(page, await startLocalHost(page), "B11 任务链接");
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce" });
    let resets = 0;
    web.on("websocket", (socket) => {
      if (new URL(socket.url()).pathname !== "/ws/events") return;
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload === "string" && JSON.parse(payload).type === "resync") resets++;
      });
    });
    await connectWebWorkbench(web, access.link);
    const invoke = async (capability: string, input: object) => {
      const response = await web.request.post(access.origin + "/api/v1/call", {
        headers: { origin: access.origin },
        data: { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
      });
      expect(response.ok()).toBe(true);
      return response.json();
    };
    const submissions: string[] = [];
    web.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability, input } = request.postDataJSON();
      if (capability === "notes.referenceCreate") submissions.push(input.action);
      if (["notes.create", "notes.save", "tasks.update"].includes(capability)) submissions.push(capability);
    });
    const detail = web
      .getByTestId("task-detail")
      .and(web.getByRole("region", { name: "任务详情 " + title, exact: true }));
    const open = async () => {
      await openModuleFromDrawer(web, "任务");
      if (!(await detail.isVisible()))
        await web.getByRole("button", { name: "打开任务 " + title, exact: true }).click();
      await expect(detail).toHaveAttribute("data-detail-task-id", task.id);
    };
    const related = detail.getByTestId("detail-references");
    const chip = (name: string) => detail.getByRole("button", { name: "Wiki link: " + name, exact: true });
    const resource = (name: string) => related.getByRole("button", { name, exact: true });
    const row = related.locator(`li[title="${target}"]`);
    const verify = row.getByRole("button", { name: "核对新建笔记", exact: true });
    const dialog = web.getByRole("dialog", { name: "新建引用笔记", exact: true });
    const hover = web.locator('[data-slot="host-wiki-reference-state"]');
    await open();
    await expect(chip(short)).toHaveAttribute("data-resolution-state", "ambiguous");
    await expect(resource(hidden)).toBeEnabled();
    await expect(resource(visible)).toBeEnabled();
    await expect(chip(target)).toHaveAttribute("data-resolution-state", "unresolved");
    await chip(short).hover();
    await expect(hover.getByRole("button", { name: hidden, exact: true })).toBeVisible();
    await expect(hover.getByRole("button", { name: visible, exact: true })).toBeVisible();
    await web.keyboard.press("Escape");
    expect(await invoke("notes.read", { path: hidden })).toMatchObject({ ok: true, data: { text: secret } });
    const prepared = web.waitForResponse((response) => {
      if (!response.url().endsWith("/api/v1/call") || response.request().method() !== "POST") return false;
      const { capability, input } = response.request().postDataJSON();
      return capability === "notes.referenceCreate" && input.action === "prepare" && input.path === target;
    });
    await verify.press("Enter");
    const result = await (await prepared).json();
    expect(result).toMatchObject({
      ok: true,
      data: { state: "ready", path: target, confirmation: expect.any(String) },
    });
    await expect(dialog).toContainText(target);
    await expect(dialog.getByRole("button", { name: "确认新建", exact: true })).toBeEnabled();
    await unchanged();

    // Keep the same authenticated Web session. The new directory rule excludes it from this branch only.
    const { revision } = await call<{ revision: string }>("knowledge.policy.read");
    const before = resets;
    await call("knowledge.policy.update", {
      expectedRevision: revision,
      vaultRule: {
        path: folder,
        scope: { scopeId: "scope-btasklinks" },
        permissions: { recall: true, evidence: true },
      },
    });
    await expect(dialog).toHaveCount(0);
    await expect(web.getByRole("button", { name: "确认新建", exact: true })).toHaveCount(0);
    expect(submissions).toEqual(["prepare"]);
    const denied = { ok: false, error: { code: "NOT_FOUND" } };
    expect(await invoke("notes.read", { path: hidden })).toMatchObject(denied);
    const stale = { action: "create", path: target, confirmation: result.data.confirmation };
    expect(await invoke("notes.referenceCreate", stale)).toMatchObject(denied);
    await unchanged();

    // The committed rule and the completed source refresh both invalidate the invited view.
    // Test the stale confirmation immediately above. Start the second check on the final view.
    await expect.poll(() => resets - before).toBeGreaterThanOrEqual(2);
    const snapshot = await invoke("vault.indexSnapshot", {});
    expect(snapshot).toMatchObject({
      ok: true,
      data: { entries: expect.arrayContaining([expect.objectContaining({ path: visible })]) },
    });
    expect(JSON.stringify(snapshot)).not.toContain(privateDir);
    await open();
    await expect(chip(short)).toHaveAttribute("data-resolution-state", "resolved");
    await expect(related).toContainText(visible);
    await expect(resource(hidden)).toHaveCount(0);
    await expect(chip(target)).toHaveAttribute("data-resolution-state", "unresolved");
    const rejected = web.waitForResponse((response) => {
      if (!response.url().endsWith("/api/v1/call") || response.request().method() !== "POST") return false;
      const { capability, input } = response.request().postDataJSON();
      return capability === "notes.referenceCreate" && input.action === "prepare" && input.path === target;
    });
    await verify.click();
    expect(await (await rejected).json()).toMatchObject(denied);
    await expect(row.getByRole("status")).toContainText("无法确认新建条件");
    await expect(dialog).toHaveCount(0);
    await chip(target).hover();
    await expect(hover).toContainText("未证明真实缺失和写权限，此链接不能创建");
    await expect(web.locator('[data-slot="wiki-link-prop-panel-create"]')).toHaveCount(0);
    await web.keyboard.press("Escape");
    await chip(short).hover();
    await expect(hover).toContainText(visible);
    await expect(hover).not.toContainText("多个符合的资源");
    await expect(web.locator("body")).not.toContainText(privateDir);
    await expect(web.locator("body")).not.toContainText(secret);
    await expect(web.locator(`[title*="${privateDir}"], [aria-label*="${privateDir}"]`)).toHaveCount(0);
    await web.keyboard.press("Escape");
    for (const button of [chip(short), resource(short)]) {
      await button.press("Enter");
      const tab = web.getByTestId("document-tab").and(web.getByTitle(visible, { exact: true }));
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(web.getByTestId("note-document").getByTestId("markdown-editor")).toContainText(ordinary);
      await open();
      await expect(related).toContainText(visible);
      await expect(related).not.toContainText(privateDir);
    }
    expect(submissions).toEqual(["prepare", "prepare"]);
    expect(await invoke("tasks.read", { id: task.id })).toMatchObject({
      ok: true,
      data: { id: task.id, version: task.version, inputRevision: task.inputRevision, body },
    });
    await unchanged();
  } finally {
    await browser?.close();
    await close();
  }
});
