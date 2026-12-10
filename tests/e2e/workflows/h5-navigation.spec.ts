import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import path from "node:path";
import { WEB_MODULE_ROUTES, type TaskDto } from "../../../packages/contracts/src/index.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const note = "项目/资料/中文笔记.md";

async function withHost(page: Page, run: (desktop: Page, link: URL) => Promise<void>) {
  const plugins = Object.fromEntries(["notes", "tasks", "mail", "inbox", "safe", "homecli", "ssh", "automations", "versioning", "ledger"].map((id) => [id, true]));
  const desktop = await openApp(
    {},
    withPluginChoices(plugins, (vault) => {
      mkdirSync(path.dirname(path.join(vault, note)), { recursive: true });
      writeFileSync(path.join(vault, note), "多级目录的笔记正文");
    }),
  );
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "手机导航");
    await connectWebWorkbench(page, access.link);
    await run(desktop.page, new URL(access.link));
  } finally {
    await desktop.close();
  }
}

test.use({ trace: "off", screenshot: "off", video: "off" });

test("模块深链与中文路径", async ({ page }) => {
  test.setTimeout(180_000);
  await withHost(page, async (desktop, link) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const { module, segment } of WEB_MODULE_ROUTES) {
      await page.goto(new URL("/" + segment, link.origin).href);
      await engineReady(page);
      const selected = page.locator(".shell-rail-item[aria-current=page]");
      await expect(selected).toBeVisible();
      await expect(selected).toHaveAttribute("data-module-id", module);
      await page.reload();
      await expect(selected).toHaveAttribute("data-module-id", module);
      const other = module === "home" ? "settings" : "home";
      await page.locator('.shell-rail-item[data-module-id="' + other + '"]').click();
      await page.goBack();
      await expect(selected).toHaveAttribute("data-module-id", module);
      await page.goForward();
      await expect(selected).toHaveAttribute("data-module-id", other);
    }
    const url = new URL("/notes/" + note.split("/").map(encodeURIComponent).join("/"), link.origin);
    await page.goto(url.href);
    await expect(page.getByTestId("markdown-editor")).toContainText("多级目录的笔记正文");
    await page.reload();
    await expect(page.getByTestId("markdown-editor")).toContainText("多级目录的笔记正文");
    await call(desktop, "plugins.setEnabled", { id: "notes", enabled: false });
    await expect(page.getByText("plugin-disabled", { exact: true })).toBeVisible();
  });
});

test("手机主从在 320、390、819 与 820 像素的导航断点", async ({ page }) => {
  test.setTimeout(120_000);
  await withHost(page, async (desktop, link) => {
    const task = await call<TaskDto>(desktop, "tasks.create", { type: "human", title: "手机详情 T2" });
    await page.goto(new URL("/tasks/" + task.id, link.origin).href);
    for (const width of [320, 390, 819, 820]) {
      await page.setViewportSize({ width, height: 844 });
      const trigger = page.getByRole("button", { name: "工作台导航", exact: true });
      if (width === 820) {
        await expect(trigger).toBeHidden();
        continue;
      }
      await expect(page.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", task.id);
      await trigger.click();
      await expect(page.getByRole("navigation", { name: "工作台导航" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.getByTestId("detail-close").click();
      await expect(page).toHaveURL(new URL("/tasks", link.origin).href);
      await page.goBack();
      await expect(page.getByTestId("detail-title")).toHaveText(task.title);
      await page.goForward();
      await expect(page.getByTestId("detail-title")).toBeHidden();
      await page.goBack();
    }
  });
});

test("T2 会话失效后按原 Key 显式恢复正文", async ({ page }) => {
  test.setTimeout(120_000);
  await withHost(page, async (desktop, link) => {
    const task = await call<TaskDto>(desktop, "tasks.create", { type: "human", title: "T2", body: "初始正文" });
    const url = new URL("/tasks/" + task.id, link.origin);
    await page.goto(url.href);
    const body = page.getByTestId("task-detail-editor").locator(".ProseMirror");
    await expect(body).toContainText("初始正文");
    await body.fill("失效前的 T2 正文");
    await page.getByTestId("detail-close").click();
    await page.getByRole("button", { name: "继续编辑" }).click();
    const response = await page.request.delete(new URL("/api/v1/session", link.origin).href, { headers: { origin: link.origin } });
    expect(response.status()).toBe(204);
    await response.dispose();
    await expect(page.getByLabel("Web Key", { exact: true })).toBeVisible();
    const other = await createWebAccess(desktop, await call<{ listener: Awaited<ReturnType<typeof startLocalHost>> }>(desktop, "host.status", {}).then((s) => s.listener), "另一把 Key");
    const otherLink = new URL(other.link);
    otherLink.pathname = url.pathname;
    await connectWebWorkbench(page, otherLink.href);
    const keep = page.getByRole("button", { name: "保留草稿并继续" });
    if (await keep.isVisible()) await keep.click();
    await expect(body).toContainText("初始正文");
    await expect(page.getByRole("button", { name: "核对草稿与原操作" })).toHaveCount(0);
    link.pathname = url.pathname;
    await connectWebWorkbench(page, link.href);
    await page.getByRole("button", { name: "核对草稿与原操作" }).click();
    await page.getByRole("button", { name: "恢复到编辑器" }).click();
    await expect(body).toContainText("失效前的 T2 正文");
    expect(await call<TaskDto>(desktop, "tasks.read", { id: task.id })).toMatchObject({ version: task.version, body: "初始正文" });
  });
});

test("手机主从与终端控制条", async ({ page }) => {
  test.setTimeout(120_000);
  const password = randomUUID();
  const received: string[] = [];
  const remote = await startFakeSsh({ password, onShellInput: (text) => received.push(text) });
  try {
    await withHost(page, async (desktop, link) => {
      const { hostId } = await call<{ hostId: string }>(desktop, "ssh.hosts.configure", {
        name: "手机回环 SSH",
        host: "127.0.0.1",
        port: remote.port,
        user: "mobile-fixture",
        authKind: "password",
        expectedRevision: null,
        connectTimeoutSec: 5,
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      await page.setViewportSize({ width: 390, height: 844 });
      const url = new URL("/ssh/" + hostId, link.origin);
      await page.goto(url.href);
      await expect(page.getByRole("button", { name: "连接", exact: true }).last()).toBeVisible();
      expect(remote.conns).toHaveLength(0);
      await page.getByRole("button", { name: "连接", exact: true }).last().click();
      await page.getByRole("button", { name: "信任并连接" }).click();
      const controls = page.getByRole("group", { name: /输入控制$/ });
      await expect(controls).toBeVisible();
      await controls.getByRole("button", { name: "输入文本" }).click();
      await page.getByLabel("终端输入文本").fill("中文输入");
      await page.getByRole("button", { name: "插入终端" }).click();
      await expect.poll(() => received.join("").split("中文输入").length - 1).toBe(1);
      await page.context().grantPermissions(["clipboard-read"], { origin: link.origin });
      await controls.getByRole("button", { name: "粘贴" }).click();
      await page.getByLabel("终端输入文本").fill("手动粘贴");
      await page.getByRole("button", { name: "插入终端" }).click();
      for (const [label, sequence] of [
        ["Esc", "\u001b"],
        ["Tab", "\t"],
        ["↑", "\u001b[A"],
        ["Ctrl+C", "\u0003"],
      ] as const) {
        await controls.getByRole("button", { name: label, exact: true }).click();
        await expect.poll(() => received.join("")).toContain(sequence);
      }
      await expect.poll(() => received.join("")).toContain("手动粘贴");
      await page.setViewportSize({ width: 820, height: 390 });
      await expect(controls).toBeHidden();
    });
  } finally {
    await remote.close();
  }
});
