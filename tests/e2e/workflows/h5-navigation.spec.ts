import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import path from "node:path";
import { WEB_MODULE_ROUTES, type TaskDto } from "../../../packages/contracts/src/index.js";
import type { Space } from "../../../plugins/homecli/src/shared/space.js";
import type { WorkspaceLaunchView, WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const note = "项目/资料/中文笔记.md";

async function withHost(page: Page, run: (desktop: Page, link: URL) => Promise<void>) {
  const plugins = Object.fromEntries(
    ["notes", "tasks", "mail", "safe", "homecli", "ssh", "automations", "versioning", "ledger"].map((id) => [id, true]),
  );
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

test("HomeCLI 手机深链回到同一分栏，仅控制者可以使用输入条", async ({ page }) => {
  test.setTimeout(120_000);
  await withHost(page, async (desktop, link) => {
    const [space] = await call<Space[]>(desktop, "homecli.workspaces.local.list", {});
    expect(space).toBeDefined();
    const read = () => call<WorkspaceView>(desktop, "homecli.layout.local.get", { spaceId: space!.id });
    const launch = async (name: string) =>
      call<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
        provider: "shell",
        name,
        spaceId: space!.id,
        spaceRevision: space!.revision,
        requestId: randomUUID(),
        baseVersion: (await read()).version,
        target: { kind: "tab" },
      });
    await launch("第一终端");
    const chosen = await launch("导航原终端");
    const location = chosen.placement!;
    const before = await read();
    const root = new URL("/homecli", link.origin);
    const detail = new URL(
      "/homecli/" +
        [space!.id, "pane", location.tab, location.leaf, chosen.sessionId].map(encodeURIComponent).join("/"),
      link.origin,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(root.href);
    await page
      .getByTestId("homecli-workspace-tabstrip")
      .getByRole("tab", { name: /导航原终端/ })
      .click();
    await expect(page).toHaveURL(detail.href);
    const pane = page.getByTestId("workspace-pane").and(page.locator('[data-session-id="' + chosen.sessionId + '"]'));
    const terminal = pane.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    await page.goBack();
    await expect(page).toHaveURL(root.href);
    const originalSpace = page
      .getByTestId("homecli-sidebar-drawer")
      .getByTestId("homecli-space-item")
      .and(page.locator('[data-space-id="' + space!.id + '"]'));
    await expect(originalSpace).toBeFocused();
    await page.goForward();
    await expect(page).toHaveURL(detail.href);
    await expect(pane).toHaveAttribute("data-pane-id", location.leaf);
    await page.reload();
    await expect(pane).toHaveAttribute("data-pane-id", location.leaf);

    const controls = pane.getByRole("group", { name: /输入控制$/ });
    await expect(controls).toContainText(link.host, { timeout: 20_000 });
    const observer = await page.context().newPage();
    try {
      await observer.setViewportSize({ width: 390, height: 844 });
      await observer.goto(detail.href);
      await expect(observer.getByTestId("terminal-observer")).toBeVisible({ timeout: 20_000 });
      await expect(observer.getByRole("group", { name: /输入控制$/ })).toHaveCount(0);

      await page.context().grantPermissions(["clipboard-read"], { origin: link.origin });
      await controls.getByRole("button", { name: "粘贴", exact: true }).click();
      await page
        .getByLabel("终端输入文本")
        .fill(process.platform === "win32" ? 'Write-Output ("中文主题" + "取回")' : "printf '\\n%s\\n' '中文主题取回'");
      await page.getByRole("button", { name: "插入终端" }).click();
      const insertTrigger = controls.getByRole("button", { name: "粘贴", exact: true });
      await expect(insertTrigger).toBeFocused();
      await controls.getByRole("button", { name: "Ctrl", exact: true }).click();
      await page.getByLabel("组合键字母").selectOption("M");
      await page.getByRole("button", { name: "发送 Ctrl+M" }).click();
      await expect(terminal.locator(".xterm-rows > div").filter({ hasText: /^中文主题取回$/u })).toHaveCount(1);
      await page.setViewportSize({ width: 821, height: 520 });
      await expect(controls).toHaveCount(0);
      await expect(terminal).toHaveAttribute("data-state", "open");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: "返回会话列表" }).click();
      await expect(page).toHaveURL(root.href);
      await expect(originalSpace).toBeFocused();
      expect(await read()).toEqual(before);
    } finally {
      await observer.close();
    }
  });
});

test("模块深链与中文路径", async ({ page }) => {
  test.setTimeout(180_000);
  await withHost(page, async (desktop, link) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const { module, segment } of WEB_MODULE_ROUTES) {
      await page.goto(new URL("/" + segment, link.origin).href);
      await engineReady(page);
      const selected = page.locator("[data-shell-rail-item][aria-current=page]");
      await expect(selected).toBeVisible();
      await expect(selected).toHaveAttribute("data-module-id", module);
      await page.reload();
      await expect(selected).toHaveAttribute("data-module-id", module);
      const other = module === "home" ? "settings" : "home";
      await page.locator('[data-shell-rail-item][data-module-id="' + other + '"]').click();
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

test("手机主从在 320、390、819、820 与 821 像素的导航断点", async ({ page }) => {
  test.setTimeout(120_000);
  await withHost(page, async (desktop, link) => {
    const task = await call<TaskDto>(desktop, "tasks.create", { type: "human", title: "手机详情 T2" });
    await page.goto(new URL("/tasks/" + task.id, link.origin).href);
    for (const width of [320, 390, 768, 819, 820, 821, 820, 819, 1280, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const trigger = page.getByRole("button", { name: "工作台导航", exact: true });
      const rail = page.getByRole("navigation", { name: "功能图标栏" });
      await expect(page.getByTestId("task-detail")).toHaveAttribute("data-detail-task-id", task.id);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width > 820) {
        await expect(rail).toBeVisible();
        await expect(rail.getByRole("button", { name: "任务", exact: true })).toHaveAttribute("aria-current", "page");
        continue;
      }
      await expect(rail).toHaveCount(0);
      await trigger.click();
      await expect(page.getByTestId("rail-module-tasks")).toBeFocused();
      await expect(page.getByTestId("rail-module-tasks")).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("navigation", { name: "工作台导航" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      // 外壳按视口切换，列表与详情按自己的可用宽度切换。
      if (width > 390) continue;
      await expect(page.getByTestId("task-pane")).toHaveAttribute("data-layout", "stack");
      await page.getByRole("button", { name: "返回接下来", exact: true }).click();
      await expect(page).toHaveURL(new URL("/tasks", link.origin).href);
      await page.goBack();
      await expect(page.getByTestId("detail-title")).toHaveValue(task.title);
      await page.goForward();
      await expect(page.getByTestId("detail-title")).toBeHidden();
      await page.goBack();
    }
  });
});

test("U16 网页任务草稿跨越横竖屏与导航断点，保存后桌面从同库读回", async ({ page }) => {
  test.setTimeout(120_000);
  await withHost(page, async (desktop, link) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("workbench-nav-button").click();
    await page.getByTestId("rail-module-tasks").click();
    const quick = page.getByTestId("task-quick-title");
    const original = "出发前核对清单";
    await quick.fill(original);
    await quick.press("Enter");
    await expect(quick).toHaveValue("");
    const matches = async () =>
      (await call<TaskDto[]>(desktop, "tasks.list", { category: "all" })).filter((item) => item.title === original);
    await expect.poll(matches).toHaveLength(1);
    const task = (await matches())[0]!;
    const read = () => call<TaskDto>(desktop, "tasks.read", { id: task.id });
    const row = page.locator('[data-testid="task-row"][data-task-id="' + task.id + '"]');
    await row.getByTestId("task-open").click();
    await expect(page).toHaveURL(new URL("/tasks/" + task.id, link.origin).href);
    const editor = page.getByTestId("task-detail-editor");
    const title = editor.getByRole("textbox", { name: "任务名称" });
    const draft = "网页中继续编辑";
    await title.fill(draft);
    await title.press("End");
    for (const [width, height] of [
      [320, 568],
      [768, 390],
      [819, 540],
      [820, 540],
      [821, 540],
      [820, 540],
      [819, 540],
      [1280, 800],
      [1440, 900],
      [390, 320],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(page.locator('[data-region="rail"]')).toHaveCount(width > 820 ? 1 : 0);
      await expect(title).toHaveValue(draft);
      await expect(title).toBeFocused();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await expect(title).toBeInViewport({ ratio: 1 });
    expect(await read()).toMatchObject({ title: task.title, version: task.version });
    await page.keyboard.insertText("并保存");
    const saved = draft + "并保存";
    await expect(title).toHaveValue(saved);
    await title.blur();
    await expect.poll(read).toMatchObject({ id: task.id, title: saved });
    await expect(page.getByTestId("detail-title")).toHaveValue(saved);
    await page.getByRole("button", { name: "返回接下来", exact: true }).click();
    await expect(row).toContainText(saved);
    await desktop.locator('[data-shell-rail-item][data-module-id="tasks"]').click();
    await expect(desktop.locator('[data-testid="task-row"][data-task-id="' + task.id + '"]')).toContainText(saved);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 680 });
      await page.getByTestId("workbench-nav-button").click();
      await page.getByTestId("rail-module-settings").click();
      const sections = page.getByTestId("section-nav-button");
      await sections.click();
      await page.getByTestId("section-nav-drawer").getByTestId("settings-nav-shortcuts").click();
      await expect(sections).toBeFocused();
      await page.getByTestId("workbench-nav-button").click();
      await page.getByTestId("rail-module-tasks").click();
      await row.getByTestId("task-open").click();
      await expect(title).toHaveValue(saved);
      await page.getByRole("button", { name: "返回接下来", exact: true }).click();
      await expect(row).toBeVisible();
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
    // 已有任务失焦或关闭即请求保存；在正文仍聚焦时从会话外使其失效。
    await expect(page.getByTestId("task-save-state")).toHaveText("编辑中");
    await expect(body).toBeFocused();
    const response = await page.request.delete(new URL("/api/v1/session", link.origin).href, {
      headers: { origin: link.origin },
    });
    expect(response.status()).toBe(204);
    await response.dispose();
    await expect(page.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
    const other = await createWebAccess(
      desktop,
      await call<{ listener: Awaited<ReturnType<typeof startLocalHost>> }>(desktop, "host.status", {}).then(
        (s) => s.listener,
      ),
      "另一把 Key",
    );
    const otherLink = new URL(other.link);
    otherLink.pathname = url.pathname;
    await connectWebWorkbench(page, otherLink.href);
    const keep = page.getByRole("button", { name: "保留草稿并继续" });
    if (await keep.isVisible()) await keep.click();
    await expect(body).toContainText("初始正文");
    await expect(page.getByRole("button", { name: "核对草稿与原操作" })).toHaveCount(0);
    link.pathname = url.pathname;
    await connectWebWorkbench(page, link.href);
    await expect(body).toContainText("初始正文");
    const inspect = page.getByRole("button", { name: "核对草稿与原操作" });
    await expect(inspect).toBeVisible();
    await inspect.click();
    await page.getByRole("button", { name: "恢复到编辑器" }).click();
    await expect(body).toContainText("失效前的 T2 正文");
    expect(await call<TaskDto>(desktop, "tasks.read", { id: task.id })).toMatchObject({
      version: task.version,
      body: "初始正文",
    });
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
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      await page.setViewportSize({ width: 390, height: 844 });
      const url = new URL("/ssh/" + hostId, link.origin);
      await page.goto(url.href);
      await expect(page.getByRole("button", { name: "连接", exact: true }).last()).toBeVisible();
      expect(remote.conns).toHaveLength(0);
      await page.getByRole("button", { name: "连接", exact: true }).last().click();
      await page.getByRole("button", { name: "信任并连接" }).click();
      const controls = page.getByRole("group", { name: "远程终端 输入控制", exact: true });
      await expect(controls).toContainText(link.host);
      const insert = async (name: "输入文本" | "粘贴", text: string) => {
        const trigger = controls.getByRole("button", { name, exact: true });
        await trigger.click({ timeout: 10_000 });
        const dialog = page.getByRole("dialog", { name: "输入到 远程终端", exact: true });
        await expect(dialog).toBeVisible();
        await dialog.getByLabel("终端输入文本").fill(text);
        await dialog.getByRole("button", { name: "插入终端" }).click();
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        await expect.poll(() => received.join("").split(text).length - 1).toBe(1);
      };
      await insert("输入文本", "中文输入");
      await page.context().grantPermissions(["clipboard-read"], { origin: link.origin });
      await insert("粘贴", "手动粘贴");
      for (const [label, sequence] of [
        ["Esc", "\u001b"],
        ["Tab", "\t"],
        ["↑", "\u001b[A"],
        ["Ctrl+C", "\u0003"],
      ] as const) {
        await controls.getByRole("button", { name: label, exact: true }).click();
        await expect.poll(() => received.join("")).toContain(sequence);
      }
      await page.setViewportSize({ width: 821, height: 390 });
      await expect(controls).toBeHidden();
    });
  } finally {
    await remote.close();
  }
});
