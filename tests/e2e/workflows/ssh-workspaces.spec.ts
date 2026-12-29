import {
  _electron as electron,
  expect,
  test,
  type Locator,
  type Page,
  type Request,
  type Response,
} from "@playwright/test";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { startFixtureAgent, supportsFixtureAgent } from "../../../plugins/ssh/test/key-auth-fixture.js";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { VaultPreferencesSnapshot } from "../../../plugins/ssh/src/shared/preferences.js";
import type { WorkspaceRun, WorkspaceTemplate } from "../../../plugins/ssh/src/shared/workspace.js";
import type { FileDocument, FileSession } from "../../../plugins/ssh/src/shared/files.js";
import type {
  TransferBatch,
  TransferBatchRequest,
  TransferJob,
  TransferQueue,
} from "../../../plugins/ssh/src/shared/transfers.js";
import type { ArchiveResult, ArchiveSupport } from "../../../plugins/ssh/src/shared/archives.js";
import { openApp, root, USER_DATA_ARG, withPluginChoices } from "../helpers/launch.js";
import { shellDirectoryProbe } from "../../../plugins/ssh/src/engine/shell-directory.js";
import { controlledMenu, fileMore, fileRowAction, sshTool, transferAction } from "../ssh/workbench.js";

/** 目录跟随的两个方向各有独立设备偏好；更多菜单里的「终端与目录跟随」只开一个方向时显示混合态，点击后同时切换两者。 */
async function setFollow(page: Page, follow: { followShellDirectory: boolean; followFileDirectory: boolean }) {
  await page.evaluate((patch) => {
    const key = "huhu.ssh.device-preferences.v1";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), ...patch }));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, follow);
}

async function sshCall<T>(
  page: Page,
  capability: string,
  input: unknown = {},
): Promise<{ ok: boolean; data: T; error?: { code: string; message: string } }> {
  const engine = await page.evaluate(() => window.huhuHost.engine());
  return page.evaluate(
    async ({ engine, capability, input }) => {
      const response = await fetch(`${engine.baseUrl}/api/v1/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${engine.host.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          capability,
          input,
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      return response.json();
    },
    { engine, capability, input },
  );
}

async function openWorkspace(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
  await sshTool(page, "工作区模板");
}

/** 独立文件在 SSH 页签里打开后，回到工作区模板里的同一运行（页签里没有「返回 SSH」按钮）。 */
async function showRun(page: Page, name: RegExp) {
  await sshTool(page, "工作区模板");
  await page.getByRole("button", { name }).click();
}

/** 传输中心是模态对话框：看完任务后点「完成」才能继续操作页面。 */
async function closeTransferCenter(page: Page) {
  await page
    .getByRole("dialog", { name: "传输中心", exact: true })
    .getByRole("button", { name: "完成", exact: true })
    .click();
}

async function configureLoopback(page: Page, name: string, port: number, password: string | undefined) {
  const result = await sshCall<{ hostId: string; revision: string }>(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    port,
    user: "workspace-fixture",
    authKind: password === undefined ? "agent" : "password",
    expectedRevision: null,
    connectTimeoutSec: 5,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: password === undefined ? [] : [{ purpose: "password", action: "replace", value: password }],
  });
  expect(result.ok, result.error?.message).toBe(true);
  return result.data;
}

test("一个连接切换三种视图保持目录与输入", async () => {
  const password = randomUUID();
  const inputs: string[] = [];
  const server = await startFakeSsh({ password, onShellInput: (text) => inputs.push(text) });
  server.fs.dirs.add("/home/test/work");
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  await withFixtureCleanup(async () => {
    fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { page, app } = fixture;
    const resize = (width: number) =>
      app.evaluate(({ BrowserWindow }, size) => {
        const window = BrowserWindow.getAllWindows()[0]!;
        window.setMinimumSize(390, 560);
        window.setContentSize(size, size === 390 ? 844 : 850);
      }, width);
    await resize(1366);
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { hostId } = await configureLoopback(page, "三视图回环", server.port, password);
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const module = page.getByTestId("ssh-module");
    await module
      .getByRole("button", { name: /^三视图回环 127/ })
      .first()
      .click();
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接" }).click();
    const session = module.locator(".ssh-connection-workspace:visible");
    const bar = session.locator(".ssh-session-bar");
    const views = bar.getByRole("tablist", { name: "会话视图" });
    const mode = (name: string) => views.getByRole("tab", { name, exact: true });
    const terminal = session.getByTestId("terminal-view");
    const files = session.getByTestId("files-panel");
    const attachment = session.locator('[data-panel="files"]');
    const separator = session.getByRole("separator", { name: "调整面板宽度" });
    await expect(terminal).toHaveAttribute("data-state", "open");
    await expect(attachment).toHaveAttribute("data-file-session-id", /.+/);
    const connection = (await session.getAttribute("data-connection"))!;
    const shell = (await session.locator(".ssh-terminal-pane").getAttribute("data-session-id"))!;
    const fileId = (await attachment.getAttribute("data-file-session-id"))!;
    await expect(views.getByRole("tab")).toHaveText(["Shell", "并排", "SFTP"]);
    await expect(bar).toHaveCSS("height", "36px");
    await expect(session.locator(".ssh-terminal-heading")).toHaveCSS("height", "34px");
    await expect(separator).toHaveAttribute("aria-valuenow", "350");
    const handle = (await separator.boundingBox())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 20);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 - 32, handle.y + 20, { steps: 4 });
    await page.mouse.up();
    await expect(separator).toHaveAttribute("aria-valuenow", "382");
    await separator.press("Home");
    await expect(separator).toHaveAttribute("aria-valuenow", "220");
    await separator.press("End");
    await expect(separator).toHaveAttribute("aria-valuenow", "560");
    await separator.press("ArrowRight");
    await expect(separator).toHaveAttribute("aria-valuenow", "544");
    await session.getByRole("button", { name: /^最大化 / }).click();
    const restore = session.getByRole("button", { name: /^还原 / });
    await terminal.getByRole("button", { name: "查找终端回滚" }).click();
    const searchBox = terminal.getByRole("searchbox", { name: "查找终端回滚" });
    await searchBox.fill("pending");
    await terminal.getByRole("button", { name: "下一处" }).press("Escape");
    await expect(searchBox).toHaveValue("");
    await expect(searchBox).toBeFocused();
    await terminal.getByRole("button", { name: "关闭搜索" }).press("Escape");
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    await expect(restore).toBeVisible();
    await restore.click();
    await mode("Shell").click();
    await expect(files).toBeHidden();
    await terminal.locator(".xterm-helper-textarea").focus();
    await page.keyboard.insertText("pending-s13");
    await expect(terminal.locator(".xterm-rows")).toContainText("pending-s13");
    await mode("SFTP").click();
    await expect(session.locator(".ssh-terminal-heading")).toBeHidden();
    await expect(separator).toHaveCount(0);
    await files.getByTestId("files-open").filter({ hasText: "work" }).click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test/work");
    await mode("并排").click();
    await expect(separator).toHaveAttribute("aria-valuenow", "544");
    const panelTabs = session.getByRole("tablist", { name: "右侧面板" });
    await panelTabs.getByRole("tab", { name: "传输" }).click();
    await expect(session.getByTestId("ssh-transfer-center")).toBeVisible();
    await panelTabs.getByRole("tab", { name: "文件" }).click();
    await resize(390);
    await expect(mode("Shell")).toHaveAttribute("aria-selected", "true");
    await mode("并排").click();
    const drawer = session.getByRole("dialog", { name: "SSH 面板" });
    await expect(drawer.getByTestId("files-path")).toHaveText("/home/test/work");
    const trigger = drawer.getByRole("button", { name: "搜索", exact: true });
    await trigger.click();
    const query = drawer.getByLabel("递归搜索文件名");
    await query.fill("nested");
    await drawer.getByRole("button", { name: "开始搜索" }).press("Escape");
    await expect(query).toHaveValue("");
    await expect(query).toBeFocused();
    await drawer.getByRole("button", { name: "取消搜索" }).press("Escape");
    await expect(trigger).toBeFocused();
    await expect(drawer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await resize(1366);
    await expect(separator).toHaveAttribute("aria-valuenow", "544");
    await expect(files.getByTestId("files-path")).toHaveText("/home/test/work");
    await files.getByTestId("files-up").click();
    await expect(files.getByTestId("files-path")).toHaveText("/home/test");
    await expect(terminal.locator(".xterm-rows")).toContainText("pending-s13");
    await expect(session).toHaveAttribute("data-connection", connection);
    await expect(session.locator(".ssh-terminal-pane")).toHaveAttribute("data-session-id", shell);
    await expect(attachment).toHaveAttribute("data-file-session-id", fileId);
    const current = await sshCall<{ id: string }[]>(page, "ssh.shells.list", { hostId });
    expect(current.data.map(({ id }) => id)).toEqual([shell]);
    expect(inputs.join("")).toBe("pending-s13");
    expect(server.conns).toHaveLength(1);
  }, [
    ["关闭桌面", () => fixture?.close()],
    ["关闭回环服务", () => server.close()],
  ]);
});

test("SSH 首次列表晚于工作区创建返回时仍能进入同一代次", async () => {
  const release = Promise.withResolvers<void>();
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  let server: Awaited<ReturnType<typeof startFakeSsh>> | undefined;
  let agent: Awaited<ReturnType<typeof startFixtureAgent>> | undefined;
  await withFixtureCleanup(async () => {
    if (supportsFixtureAgent()) agent = await startFixtureAgent();
    const password = randomUUID();
    server = await startFakeSsh(agent ? { publicKey: agent.publicKey } : { password });
    fixture = await openApp(agent ? { SSH_AUTH_SOCK: agent.socket } : {}, withPluginChoices({ ssh: true }));
    const { page } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const { hostId } = await configureLoopback(page, "冷启动回环", server.port, agent ? undefined : password);
    let firstRead: { ok: boolean; data: WorkspaceRun[] } | undefined;
    // Hold the real empty snapshot until the run exists and its library is mounted.
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      if (firstRead || request.method() !== "POST" || request.postDataJSON().capability !== "ssh.workspace.runs.list")
        return route.continue();
      const response = await route.fetch();
      firstRead = await response.json();
      await release.promise;
      await route.fulfill({ response });
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await expect.poll(() => firstRead).toMatchObject({ ok: true, data: [] });
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "首次工作区",
      layout: { kind: "one" },
      panes: [{ hostId }],
    });
    expect(started).toMatchObject({ ok: true, data: { generation: 1 } });
    await sshTool(page, "工作区模板");
    const library = page.getByTestId("ssh-workspace-library");
    await expect(library).toBeVisible();
    release.resolve();
    const button = library.getByRole("button", { name: /首次工作区.*代次 1/ });
    await expect(button).toBeVisible();
    await button.click();
    const run = library.getByTestId("ssh-workspace-run");
    await expect(run).toHaveAttribute("data-run-id", started.data.id);
    await expect(run).toHaveAttribute("data-generation", "1");
    await run.getByRole("button", { name: "信任并连接", exact: true }).click();
    await expect(run.getByTestId("ssh-workspace-run-pane")).toHaveAttribute("data-phase", "ready");
    expect(server.conns).toHaveLength(1);
  }, [
    ["释放首次列表", () => release.resolve()],
    ["关闭桌面", () => fixture?.close()],
    ["关闭回环服务", () => server?.close()],
    ["关闭隔离 Agent", () => agent?.close()],
  ]);
});

test("A12 disabling connection sharing isolates same-host workspace shells", async () => {
  const password = randomUUID();
  const server = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await openWorkspace(page);
    const { hostId } = await configureLoopback(page, "独立连接回环", server.port, password);
    const { data: preferences } = await sshCall<VaultPreferencesSnapshot>(page, "ssh.settings.get");
    expect(
      (
        await sshCall(page, "ssh.settings.update", {
          expectedRevision: preferences.revision,
          change: { section: "connection", values: { ...preferences.values.connection, shareConnections: false } },
        })
      ).ok,
    ).toBe(true);
    const runs = [];
    for (const name of ["独立甲", "独立乙"]) {
      const run = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
        name,
        layout: { kind: "one" },
        panes: [{ hostId }],
      });
      expect(run.ok).toBe(true);
      runs.push(run.data);
      await page.getByRole("button", { name: new RegExp(name + ".*代次 1") }).click();
      const pane = page.getByTestId("ssh-workspace-run-pane");
      if (name === "独立甲") await pane.getByRole("button", { name: "信任并连接" }).click();
      await expect(pane).toHaveAttribute("data-phase", "ready");
    }
    const current = (await sshCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).data;
    const files = await Promise.all(
      runs.map(({ id }) => {
        const pane = current.find((run) => run.id === id)!.panes[0]!;
        return sshCall<FileSession>(page, "ssh.fileSessions.open", { hostId, shellId: pane.sessionId });
      }),
    );
    expect(files.every(({ ok }) => ok)).toBe(true);
    const [first, second] = files.map(({ data }) => data);
    expect(first!.connectionId).not.toBe(second!.connectionId);
    expect(server.conns).toHaveLength(2);
    expect((await sshCall(page, "ssh.workspace.runs.close", { id: runs[0]!.id })).ok).toBe(true);
    expect((await sshCall(page, "ssh.sftp.list", { fileSessionId: first!.fileSessionId, path: "" })).ok).toBe(true);
    expect(server.closed()).toBe(0);
    expect((await sshCall(page, "ssh.fileSessions.close", { fileSessionId: first!.fileSessionId })).ok).toBe(true);
    await expect.poll(() => server.closed()).toBe(1);
    expect((await sshCall(page, "ssh.sftp.list", { fileSessionId: second!.fileSessionId, path: "" })).ok).toBe(true);
    expect((await sshCall(page, "ssh.fileSessions.close", { fileSessionId: second!.fileSessionId })).ok).toBe(true);
    await expect(page.getByTestId("ssh-workspace-run-pane")).toHaveAttribute("data-phase", "ready");
  } finally {
    await fixture.close();
    await server.close();
  }
});

test("A06 dragging and keyboard resizing a running workspace retain the original shells", async () => {
  const password = randomUUID();
  const first = await startFakeSsh({ password });
  const second = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await openWorkspace(page);
    const a = await configureLoopback(page, "左侧回环", first.port, password);
    const b = await configureLoopback(page, "右侧回环", second.port, password);
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "分隔线回环",
      layout: {
        kind: "custom",
        tree: { kind: "split", axis: "row", firstPercent: 50, first: { kind: "pane" }, second: { kind: "pane" } },
      },
      panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
    });
    expect(started.ok).toBe(true);
    await page.getByRole("button", { name: /分隔线回环.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    for (const label of ["左侧回环", "右侧回环"]) {
      await run.getByRole("article", { name: label }).getByRole("button", { name: "信任并连接" }).click();
    }
    const panes = run.getByTestId("ssh-workspace-run-pane");
    await expect(run.locator('[data-phase="ready"]')).toHaveCount(2);
    const sessions = await panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-session-id")));
    const thumb = run.getByRole("separator", { name: "调整 左侧回环 的分隔线" });
    await thumb.scrollIntoViewIfNeeded();
    const rect = (await thumb.boundingBox())!;
    const x = rect.x + rect.width / 2;
    const y = rect.y + Math.min(rect.height / 2, 45);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 7 });
    await expect(thumb).not.toHaveAttribute("aria-valuenow", "50");
    await page.mouse.up();
    await expect
      .poll(async () => {
        const rows = (await sshCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).data;
        const layout = rows.find(({ id }) => id === started.data.id)?.layout;
        return layout?.kind === "custom" && layout.tree.kind === "split" && layout.tree.firstPercent;
      })
      .toBeGreaterThan(50);
    await expect(thumb).toHaveAttribute("aria-disabled", "false");
    await thumb.press("Home");
    await expect(thumb).toHaveAttribute("aria-valuenow", "10");
    expect(await panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-session-id")))).toEqual(
      sessions,
    );
    expect([first.conns.length, second.conns.length]).toEqual([1, 1]);
  } finally {
    await fixture.close();
    await Promise.all([first.close(), second.close()]);
  }
});

test("A05 adding a split opens only the new host and keeps the original pane session", async () => {
  const password = randomUUID();
  const first = await startFakeSsh({ password });
  const second = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await openWorkspace(page);
    const a = await configureLoopback(page, "现有分栏", first.port, password);
    const b = await configureLoopback(page, "新增分栏", second.port, password);
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "动态分割回环",
      layout: { kind: "one" },
      panes: [{ hostId: a.hostId }],
    });
    expect(started.ok).toBe(true);
    await page.getByRole("button", { name: /动态分割回环.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const original = run.getByRole("article", { name: "现有分栏" });
    await original.getByRole("button", { name: "信任并连接" }).click();
    await expect(original).toHaveAttribute("data-phase", "ready");
    const shell = await original.getAttribute("data-session-id");
    const paneActions = run.getByRole("button", { name: "分栏操作", exact: true });
    await paneActions.click();
    await (await controlledMenu(paneActions)).getByRole("menuitem", { name: "分割活动分栏…", exact: true }).click();
    const splitDialog = page.getByRole("dialog", { name: "分割活动分栏" });
    await splitDialog.getByLabel("新分栏主机").selectOption(b.hostId);
    await splitDialog.getByRole("button", { name: "上下分割活动分栏" }).click();
    const added = run.getByRole("article", { name: "新增分栏" });
    await expect(run.locator('[data-workspace-spot][data-active="true"]')).toContainText("新增分栏");
    const confirm = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/call") &&
        response.request().postDataJSON()?.capability === "ssh.hostKey.decide",
    );
    await added.getByRole("button", { name: "信任并连接" }).click();
    expect(await (await confirm).json()).toMatchObject({ ok: true, data: { applied: true } });
    await expect(added).toHaveAttribute("data-phase", "ready");
    await expect(original).toHaveAttribute("data-session-id", shell!);
    await expect(run.getByRole("separator")).toHaveAttribute("aria-orientation", "horizontal");
    expect([first.conns.length, second.conns.length]).toEqual([1, 1]);
  } finally {
    await fixture.close();
    await Promise.all([first.close(), second.close()]);
  }
});

test("A06 live SSH scrollback search and terminal links use the same shell", async () => {
  const password = randomUUID();
  const plain = "https://example.invalid/plain";
  const osc = "https://example.invalid/osc8";
  const server = await startFakeSsh({
    password,
    onInteractiveShell: (channel) => {
      channel.write("原终端回滚目标\r\n");
      for (let i = 0; i < 90; i++) channel.write(`fixture row ${i}\r\n`);
      channel.write(`${plain}\r\n\u001b]8;;${osc}\u0007OSC eight target\u001b]8;;\u0007\r\n`);
    },
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { app, page } = fixture;
    await app.evaluate(({ dialog, shell }) => {
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox;
      shell.openExternal = async (url) => {
        ((globalThis as { sshLinksOpened?: string[] }).sshLinksOpened ??= []).push(url);
      };
    });
    await openWorkspace(page);
    const host = await configureLoopback(page, "回滚与链接", server.port, password);
    expect(
      (
        await sshCall(page, "ssh.workspace.runs.start", {
          name: "回滚查找回环",
          layout: { kind: "one" },
          panes: [{ hostId: host.hostId }],
        })
      ).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /回滚查找回环.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接" }).click();
    const terminal = run.getByTestId("terminal-view");
    await expect(terminal.locator(".xterm-rows")).toContainText("OSC eight target");
    const pane = run.getByTestId("ssh-workspace-run-pane");
    const session = await pane.getAttribute("data-session-id");
    const trigger = terminal.getByRole("button", { name: "查找终端回滚" });
    const scrollbar = terminal.locator(".xterm-scrollable-element > .scrollbar.vertical");
    const find = async (value: string) => {
      await trigger.click();
      const input = terminal.getByRole("searchbox", { name: "查找终端回滚" });
      await expect(input).toBeFocused();
      await input.fill(value);
      await input.press("Enter");
      await expect(terminal.getByRole("status")).toHaveText("1/1");
      await expect(terminal.locator(".xterm-rows")).toContainText(value);
      await input.press("Escape");
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await input.press("Escape");
      await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    };
    await trigger.click();
    const search = terminal.getByRole("searchbox", { name: "查找终端回滚" });
    await search.fill("fixture row ");
    await search.press("Enter");
    await expect(terminal.getByRole("status")).toHaveText("1/90");
    await search.press("Shift+Enter");
    await expect(terminal.getByRole("status")).toHaveText("90/90");
    await expect(terminal.locator(".xterm-rows")).toContainText("fixture row 89");
    const track = (await scrollbar.boundingBox())!;
    expect(track.width).toBeGreaterThan(0);
    const form = (await terminal.getByRole("search", { name: "终端回滚搜索" }).boundingBox())!;
    expect(form.x + form.width).toBeLessThanOrEqual(track.x);
    await search.dispatchEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true });
    await expect(search).toHaveValue("fixture row ");
    await expect(terminal.getByRole("status")).toHaveText("90/90");
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
    await expect(terminal.getByRole("status")).toBeEmpty();
    await search.press("Escape");
    await expect(terminal.locator(".xterm-helper-textarea")).toBeFocused();
    const collapsed = (await trigger.boundingBox())!;
    const closedTrack = (await scrollbar.boundingBox())!;
    expect(closedTrack.width).toBeGreaterThan(0);
    expect(collapsed.x + collapsed.width).toBeLessThanOrEqual(closedTrack.x);
    await scrollbar.hover();
    const thumb = (await scrollbar.locator(".slider").boundingBox())!;
    const thumbX = thumb.x + thumb.width / 2;
    await page.mouse.move(thumbX, thumb.y + thumb.height / 2);
    await page.mouse.down();
    try {
      await page.mouse.move(thumbX, closedTrack.y + 1, { steps: 6 });
    } finally {
      await page.mouse.up();
    }
    await expect(terminal.locator(".xterm-rows")).toContainText("fixture row 0");
    await find("原终端回滚目标");
    await find(plain);
    for (const [label, href] of [
      [plain, plain],
      ["OSC eight target", osc],
    ]) {
      const row = terminal.locator(".xterm-rows > div").filter({ hasText: label! });
      await row.scrollIntoViewIfNeeded();
      let x = 0;
      let y = 0;
      // xterm resolves links on pointer movement; re-hover until the row has settled after the search scroll.
      await expect(async () => {
        const rect = (await row.boundingBox())!;
        x = rect.x + 15;
        y = rect.y + rect.height / 2;
        await page.mouse.move(x, y - rect.height);
        await page.mouse.move(x, y);
        await expect(terminal.getByRole("application")).toHaveAttribute("title", new RegExp(href!), { timeout: 1_000 });
      }).toPass({ timeout: 10_000 });
      await page.keyboard.down("Control");
      try {
        await page.mouse.click(x, y);
      } finally {
        await page.keyboard.up("Control");
      }
    }
    await expect
      .poll(() => app.evaluate(() => (globalThis as { sshLinksOpened?: string[] }).sshLinksOpened))
      .toEqual([plain, osc]);
    await expect(pane).toHaveAttribute("data-session-id", session!);
    expect(server.conns).toHaveLength(1);
  } finally {
    await fixture.close();
    await server.close();
  }
});

test("A06 workspace tab actions rename and close neighboring tabs without replacing retained shells", async () => {
  const password = randomUUID();
  const labels = ["标签甲", "标签乙", "标签丙"];
  const closed = [0, 0, 0];
  const servers = await Promise.all(
    labels.map((_, index) =>
      startFakeSsh({
        password,
        onShellClose: () => {
          closed[index]!++;
        },
      }),
    ),
  );
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await openWorkspace(page);
    const panes = await Promise.all(
      labels.map(async (label, index) => ({
        hostId: (await configureLoopback(page, label, servers[index]!.port, password)).hostId,
      })),
    );
    expect(
      (await sshCall(page, "ssh.workspace.runs.start", { name: "标签菜单回环", layout: { kind: "tabs" }, panes })).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /标签菜单回环.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    for (const name of labels) {
      await run.getByRole("tab", { name, exact: true }).click();
      const item = run.getByRole("article", { name, exact: true });
      await item.getByRole("button", { name: "信任并连接" }).click();
      await expect(item).toHaveAttribute("data-phase", "ready");
    }
    const retained = run.getByRole("article", { name: "标签乙", exact: true });
    await run.getByRole("tab", { name: "标签乙", exact: true }).click();
    const identity = await retained.getAttribute("data-session-id");
    await run.getByRole("button", { name: "标签排列" }).click();
    await page.getByRole("menuitemradio", { name: /多行/ }).click();
    await expect(run.locator(".hu-tabstrip")).toHaveAttribute("data-layout", "multi");
    await run.getByRole("tab", { name: "标签乙", exact: true }).press("Shift+F10");
    await page.getByRole("menu", { name: "标签页操作" }).getByRole("menuitem", { name: "重命名标签" }).click();
    const rename = page.getByRole("dialog", { name: "重命名标签" });
    await rename.getByLabel("标签名称").fill("保留终端");
    await rename.getByRole("button", { name: "保存名称" }).click();
    const keep = run.getByRole("tab", { name: "保留终端", exact: true });
    await expect(keep).toBeVisible();
    await expect(rename).toBeHidden();
    const keepMenu = page.getByRole("menu", { name: "标签页操作" });
    await expect(async () => {
      await keep.click({ button: "right" });
      await expect(keepMenu).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await keepMenu.getByRole("menuitem", { name: "关闭右侧", exact: true }).click();
    const right = page.getByRole("dialog", { name: "关闭「标签丙」？" });
    await expect(right).toContainText("结束该终端");
    await right.getByRole("button", { name: "关闭", exact: true }).last().click();
    await expect(run.getByRole("tab", { name: "标签丙", exact: true })).toHaveCount(0);
    await expect.poll(() => closed[2]).toBe(1);
    await keep.press("Shift+F10");
    await keepMenu.getByRole("menuitem", { name: "关闭其他", exact: true }).click();
    await page
      .getByRole("dialog", { name: "关闭「标签甲」？" })
      .getByRole("button", { name: "关闭", exact: true })
      .last()
      .click();
    await expect(run.getByRole("tab")).toHaveCount(1);
    await expect(run.getByRole("article", { name: "保留终端", exact: true })).toHaveAttribute(
      "data-session-id",
      identity!,
    );
    await expect.poll(() => closed[0]).toBe(1);
    expect(closed[1]).toBe(0);
  } finally {
    await fixture.close();
    await Promise.all(servers.map((server) => server.close()));
  }
});

async function verifyDirectoryFollow(kind: "bash" | "zsh") {
  test.setTimeout(90_000);
  const windows = process.platform === "win32";
  const shell =
    kind === "bash"
      ? (process.env.HUHU_TEST_BASH ?? (process.platform === "linux" ? "/bin/bash" : undefined))
      : process.platform === "linux"
        ? (process.env.HUHU_TEST_ZSH ?? "/usr/bin/zsh")
        : undefined;
  test.skip(
    !shell || !path.isAbsolute(shell) || !existsSync(shell),
    kind === "bash"
      ? "需要 Linux Bash 或配置的 Git Bash 绝对路径"
      : "需要 Linux Zsh，可通过 HUHU_TEST_ZSH 指定绝对路径",
  );
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const { page, vault } = fixture;
  const password = randomUUID();
  const home = path.join(vault, "isolated-shell");
  const tmp = path.join(home, "private-tmp");
  const awkward = "q' report [draft]";
  for (const dir of [tmp, path.join(home, "manual"), path.join(home, awkward), path.join(home, "race")])
    mkdirSync(dir, { recursive: true });
  const profile = "export HISTFILE=/dev/null\nPS1='fixture> '\n";
  const profileFile = path.join(home, kind === "bash" ? ".bash_profile" : ".zlogin");
  writeFileSync(profileFile, profile);
  writeFileSync(path.join(home, "manual", "source-marker.txt"), "real fixture source");
  const toPosix = (dir: string) =>
    windows ? dir.replace(/^([A-Z]):/i, (_, drive: string) => `/${drive.toLowerCase()}`).replaceAll("\\", "/") : dir;
  const shellEnv = {
    ...process.env,
    HOME: toPosix(home),
    ...(kind === "zsh" && { ZDOTDIR: home }),
    SHELL: windows ? "/usr/bin/bash" : shell!,
    PATH: windows ? `${path.resolve(shell!, "../../usr/bin")};${process.env.Path ?? ""}` : "/usr/bin:/bin",
    TMPDIR: toPosix(tmp),
    TERM: "xterm-256color",
  };
  const startupFlags = kind === "bash" ? ["--noprofile", "--norc"] : ["-f"];
  const probe = spawnSync(shell!, [...startupFlags, "-c", "builtin pwd -P"], {
    cwd: home,
    env: shellEnv,
    encoding: "utf8",
    windowsHide: true,
  });
  expect(probe.status, probe.stderr).toBe(0);
  const remoteHome = probe.stdout.replace(/\r?\n$/, "");
  const inputs: string[] = [];
  const otherInputs: string[] = [];
  let shellOutput = "";
  let shellClosed: Promise<void> | undefined;
  let block: { promise: Promise<void>; release: () => void } | undefined;
  let readsWaiting = 0;
  function delayRaceDirectory() {
    const wait = Promise.withResolvers<void>();
    block = { promise: wait.promise, release: wait.resolve };
    return () => {
      block = undefined;
      wait.resolve();
    };
  }
  const a = await startFakeSsh({
    password,
    waitReadDirectory(dir) {
      if (block && dir === `${remoteHome}/race`) {
        readsWaiting++;
        return block.promise;
      }
      return undefined;
    },
    onExec: (command) => (command === shellDirectoryProbe ? { stdout: `${kind}\n` } : undefined),
    onInteractiveExec(command, channel) {
      if (!command.startsWith("sh -c ")) return false;
      const child = spawn(shell!, [...startupFlags, "-c", command], {
        cwd: home,
        env: shellEnv,
        detached: process.platform !== "win32",
        windowsHide: true,
      });
      shellClosed = new Promise((resolve) => child.once("close", () => resolve()));
      const output = (chunk: Buffer) => {
        shellOutput += chunk.toString();
        if (!channel.destroyed) channel.write(chunk);
      };
      child.stdout.on("data", output);
      child.stderr.on("data", output);
      child.once("error", (err) => output(Buffer.from(err.message)));
      child.stdin.on("error", () => undefined);
      child.once("close", (code) => {
        if (!channel.destroyed) {
          channel.exit(code ?? 1);
          channel.end();
        }
      });
      channel.on("data", (chunk: Buffer) => {
        const text = chunk.toString();
        inputs.push(text);
        child.stdin.write(text.replaceAll("\r", "\n"));
      });
      channel.once("close", () => child.stdin.end());
      return true;
    },
  });
  const b = await startFakeSsh({ password, onShellInput: (text) => otherInputs.push(text) });
  try {
    a.fs.dirs.add(remoteHome);
    for (const name of ["manual", awkward, "race"]) a.fs.dirs.add(`${remoteHome}/${name}`);
    a.fs.files.set(
      `${remoteHome}/manual/source-marker.txt`,
      readFileSync(path.join(home, "manual", "source-marker.txt")),
    );
    b.fs.files.set("/home/test/other-pane.txt", Buffer.from("other"));
    await fixture.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(960, 600));
    await openWorkspace(page);
    const hostA = await configureLoopback(page, "跟随甲", a.port, password);
    const hostB = await configureLoopback(page, "跟随乙", b.port, password);
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "测试目录跟随",
      layout: { kind: "tabs" },
      panes: [{ hostId: hostA.hostId }, { hostId: hostB.hostId }],
    });
    expect(started.ok, started.error?.message).toBe(true);
    await page.getByRole("button", { name: /测试目录跟随.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const pane = run.getByTestId("ssh-workspace-run-pane").filter({ visible: true });
    const files = run.getByTestId("files-panel");
    const directory = (name: string) => files.getByRole("button", { name, exact: true });
    await pane.getByRole("button", { name: "信任并连接" }).click();
    await pane.getByRole("button", { name: "分栏文件" }).click();
    const shellA = (await pane.getAttribute("data-session-id"))!;
    const enter = async (command: string) => {
      await pane.locator(".xterm-helper-textarea").focus();
      await page.keyboard.type(command);
      await page.keyboard.press("Enter");
    };
    await expect(pane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    // Zsh can emit the directory integration frame before printing its prompt on a pipe.
    await expect(files.getByText("Shell 已确认空闲")).toBeVisible();
    await expect(files.getByTestId("files-path")).toHaveText(remoteHome);
    const fileMenuButton = files.getByRole("button", { name: "更多", exact: true });
    await fileMenuButton.click();
    const fileMenu = await controlledMenu(fileMenuButton);
    // 默认偏好只开了 Shell → 文件一个方向：菜单显示混合态，而不是未勾选。
    await expect(fileMenu.getByRole("menuitemcheckbox", { name: "终端与目录跟随", exact: true })).toHaveAttribute(
      "aria-checked",
      "mixed",
    );
    await page.keyboard.press("Escape");
    await enter("cd manual");
    const sourceFile = files.getByRole("button", { name: "source-marker.txt", exact: true });
    await expect(sourceFile).toBeVisible();
    await sourceFile.click();
    const filePreview = files.getByRole("dialog", { name: /预览/ });
    await expect(filePreview).toBeVisible();
    await expect(filePreview.getByTestId("files-preview")).toContainText("real fixture source");
    expect(
      await filePreview.evaluate(
        (node) => node instanceof HTMLDialogElement && node.matches(":modal") && !node.closest(".ssh-file-list"),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(filePreview).not.toBeVisible();
    await expect(sourceFile).toBeFocused();
    await files.getByTestId("files-up").click();
    await expect(files.getByTestId("files-path")).toHaveText(remoteHome);
    expect(inputs.join("")).not.toContain("builtin cd");

    await setFollow(page, { followShellDirectory: false, followFileDirectory: true });
    await directory(awkward).click();
    await expect.poll(() => inputs.filter((text) => text.includes("builtin cd"))).toHaveLength(1);
    await expect(files.getByText("Shell 已确认空闲")).toBeVisible();
    await enter("printf 'cwd=%s\\n' \"$PWD\"");
    await expect.poll(() => shellOutput).toContain(`cwd=${remoteHome}/${awkward}`);

    await enter("printf '\\033[?1049hFixture secret: '; read -r -t 3 answer; printf '\\033[?1049l\\n'");
    await expect(files.getByText("Shell 处于全屏应用")).toBeVisible();
    await files.getByTestId("files-up").click();
    await expect(files.getByRole("status").filter({ hasText: "本次已跳过 Shell 同步" })).toBeVisible();
    await expect(files.getByText("Shell 已确认空闲")).toBeVisible();
    expect(inputs.filter((text) => text.includes("builtin cd"))).toHaveLength(1);
    await expect(files.getByTestId("files-path")).toHaveText(remoteHome);

    const releaseDuringInput = delayRaceDirectory();
    await directory("race").click();
    await expect.poll(() => readsWaiting).toBe(1);
    await enter("printf 'input won\\n'");
    await expect.poll(() => shellOutput).toContain("input won");
    releaseDuringInput();
    await expect(files.getByRole("status").filter({ hasText: "本次已跳过 Shell 同步" })).toBeVisible();
    await expect(files.getByTestId("files-path")).toHaveText(`${remoteHome}/race`);
    expect(inputs.filter((text) => text.includes("builtin cd"))).toHaveLength(1);
    await setFollow(page, { followShellDirectory: false, followFileDirectory: false });
    await files.getByTestId("files-up").click();
    await expect(files.getByTestId("files-path")).toHaveText(remoteHome);
    await setFollow(page, { followShellDirectory: false, followFileDirectory: true });

    const releaseAfterSwitch = delayRaceDirectory();
    await directory("race").click();
    await expect.poll(() => readsWaiting).toBe(2);
    await run.getByRole("tab", { name: "跟随乙", exact: true }).click();
    await pane.getByRole("button", { name: "信任并连接" }).click();
    await expect(files.getByRole("button", { name: "other-pane.txt", exact: true })).toBeVisible();
    releaseAfterSwitch();
    await expect(files.getByText("此 Shell 没有可用的目录集成")).toBeVisible();
    expect(otherInputs).toEqual([]);
    expect(inputs.filter((text) => text.includes("builtin cd"))).toHaveLength(1);
    await setFollow(page, { followShellDirectory: true, followFileDirectory: false });
    expect((await sshCall(page, "ssh.shells.close", { id: shellA })).ok).toBe(true);
    await shellClosed;
    expect(readdirSync(tmp)).toEqual([]);
    expect(readFileSync(profileFile, "utf8")).toBe(profile);
    expect(readFileSync(path.join(home, "manual", "source-marker.txt"), "utf8")).toBe("real fixture source");
  } finally {
    block?.release();
    await test.info().attach(`loopback-${kind}-output`, {
      body: shellOutput.replace(/Huhu;[a-f0-9]{48};/g, "Huhu;[session];"),
      contentType: "text/plain",
    });
    await fixture.close();
    await Promise.all([a.close(), b.close()]);
  }
}

test("H6.4 工作台仅让原空闲 Bash 跟随，输入和切换分栏使导航授权失效", () => verifyDirectoryFollow("bash"));
test("H6.4 Linux Zsh 的目录跟随跳过忙碌和全屏状态", () => verifyDirectoryFollow("zsh"));

test("H4.1 工作区模板保存顺序与自定义布局，跨应用重开并删除", async () => {
  test.setTimeout(90_000);
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, vault } = fixture;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const hosts: { id: string; name: string; revision: string }[] = [];
    for (let i = 1; i <= 13; i++) {
      const name = `测试主机 ${i}`;
      const saved = await sshCall<{ hostId: string; revision: string }>(page, "ssh.hosts.configure", {
        name,
        host: "127.0.0.1",
        port: 21000 + i,
        user: "fixture",
        authKind: "agent",
        expectedRevision: null,
      });
      expect(saved.ok, saved.error?.message).toBe(true);
      hosts.push({ id: saved.data.hostId, name, revision: saved.data.revision });
    }
    const createGroup = async (version: string, name: string, parentId: string | null) => {
      const result = await sshCall<{ version: string; groups: { groupId: string; name: string }[] }>(
        page,
        "ssh.hosts.organize",
        { expectedVersion: version, operation: { type: "group.create", name, parentId } },
      );
      expect(result.ok, result.error?.message).toBe(true);
      return { version: result.data.version, id: result.data.groups.find((group) => group.name === name)!.groupId };
    };
    const group = await createGroup("0", "夹具主组", null);
    const subgroup = await createGroup(group.version, "子组", group.id);
    expect(
      (
        await sshCall(page, "ssh.hosts.organize", {
          expectedVersion: subgroup.version,
          operation: { type: "hosts.move", hostIds: [hosts[0]!.id], groupId: subgroup.id },
        })
      ).ok,
    ).toBe(true);
    await openWorkspace(page);
    await page.getByRole("button", { name: "新建模板" }).click();
    const dialog = page.getByRole("dialog", { name: "新建工作区模板" });
    await dialog.getByLabel("模板名称").fill("开发工作区");
    await dialog.getByRole("button", { name: "保存模板" }).click();
    await expect(dialog.getByRole("alert")).toContainText("1 至 12");
    const groupFilter = dialog.getByRole("combobox", { name: "工作区主机分组", exact: true });
    const candidate = dialog.getByLabel("从主机目录选择");
    await groupFilter.selectOption(group.id);
    await expect(candidate.getByRole("option")).toHaveCount(2);
    await candidate.selectOption(hosts[0]!.id);
    await dialog.getByRole("button", { name: "加入主机" }).click();
    await groupFilter.selectOption("all");
    const hostSearch = dialog.getByRole("textbox", { name: "筛选工作区主机…" });
    await hostSearch.fill("fixture@127.0.0.1:21002");
    await expect(candidate.getByRole("option")).toHaveCount(2);
    await expect(dialog.getByRole("list", { name: "主机顺序" })).toContainText(hosts[0]!.name);
    await hostSearch.clear();
    for (const host of hosts.slice(1, 3)) {
      await dialog.getByLabel("从主机目录选择").selectOption(host.id);
      await dialog.getByRole("button", { name: "加入主机" }).click();
    }
    await expect(dialog.getByRole("option", { name: /测试主机 1（/ })).toBeDisabled();
    await dialog.getByRole("button", { name: "上移 测试主机 3" }).click();
    await dialog.getByLabel("登录命令（可选）").first().fill("printf fixture");
    const preview = dialog.getByRole("region", { name: "布局预览" });
    for (const kind of ["one", "two", "three", "main-right", "main-bottom", "tabs", "custom"]) {
      await dialog.getByLabel("布局", { exact: true }).selectOption(kind);
      await expect(preview).toContainText(hosts[0]!.name);
    }
    await dialog.getByLabel("从分栏 1 开始的方向").selectOption("column");
    await dialog.getByLabel("首区比例（%）").first().fill("70");
    await candidate.selectOption(hosts[3]!.id);
    await dialog.getByRole("button", { name: "加入主机" }).click();
    await expect(dialog.getByLabel("首区比例（%）").first()).toHaveValue("70");
    await dialog.getByRole("button", { name: `移除 ${hosts[3]!.name}`, exact: true }).click();
    await expect(dialog.getByLabel("从分栏 1 开始的方向")).toHaveValue("column");
    await expect(dialog.getByLabel("首区比例（%）").first()).toHaveValue("70");
    await dialog.getByRole("button", { name: "保存模板" }).click();
    await expect(page.getByRole("heading", { name: "开发工作区" })).toBeVisible();
    const file = readFileSync(path.join(vault, ".huhu/ssh/workspace-templates.json"), "utf8");
    expect(file).not.toMatch(/auth|credential|secretRef|sessionId|output/i);
    const listed = await sshCall<
      { id: string; revision: string; panes: { hostId: string; loginCommand?: string }[]; layout: unknown }[]
    >(page, "ssh.workspace.templates.list");
    const saved = listed.data[0]!;
    expect(saved.panes.map(({ hostId }) => hostId)).toEqual([hosts[0]!.id, hosts[2]!.id, hosts[1]!.id]);
    expect(saved.panes[0]?.loginCommand).toBe("printf fixture");
    expect(saved.layout).toMatchObject({ kind: "custom", tree: { axis: "column", firstPercent: 70 } });
    for (const invalid of [
      { panes: [{ hostId: hosts[0]!.id }, { hostId: hosts[0]!.id }], layout: { kind: "two" } },
      { panes: hosts.map(({ id }) => ({ hostId: id })), layout: { kind: "three" } },
      {
        panes: hosts.slice(0, 2).map(({ id }) => ({ hostId: id })),
        layout: { kind: "custom", tree: { kind: "pane" } },
      },
      { panes: [{ hostId: hosts[0]!.id, password: "fixture-only" }], layout: { kind: "one" } },
    ]) {
      expect((await sshCall(page, "ssh.workspace.templates.save", { name: "无效模板", ...invalid })).ok).toBe(false);
    }
    const remove = { hostId: hosts[0]!.id, expectedRevision: hosts[0]!.revision };
    const blocked = await sshCall(page, "ssh.hosts.remove", remove);
    expect(blocked.ok).toBe(false);
    expect(blocked.error?.message).toContain("开发工作区");
    await page.getByRole("button", { name: "编辑模板" }).click();
    await page.getByLabel("模板名称").fill("重命名工作区");
    await page.getByRole("button", { name: "保存模板" }).click();
    await expect(page.getByRole("heading", { name: "重命名工作区" })).toBeVisible();
    expect(
      (await sshCall(page, "ssh.workspace.templates.delete", { id: saved.id, expectedRevision: saved.revision })).error
        ?.code,
    ).toBe("VERSION_CONFLICT");
    await fixture.app.close();
    const reopened = await electron.launch({
      args: [root, "--no-sandbox", USER_DATA_ARG],
      env: { ...process.env, HUHU_VAULT: vault },
    });
    try {
      const fresh = await reopened.firstWindow();
      await openWorkspace(fresh);
      await fresh.getByRole("button", { name: "重命名工作区" }).click();
      await expect(fresh.getByRole("list", { name: "主机顺序" }).getByRole("listitem")).toHaveText([
        "测试主机 1",
        "测试主机 3",
        "测试主机 2",
      ]);
      await fresh.getByRole("button", { name: "编辑模板" }).click();
      await expect(fresh.getByLabel("首区比例（%）").first()).toHaveValue("70");
      await fresh.getByRole("button", { name: "取消", exact: true }).click();
      await fresh.getByRole("button", { name: "删除模板" }).click();
      await fresh.getByRole("button", { name: "确认删除" }).click();
      await expect(fresh.getByText("暂无工作区模板")).toBeVisible();
      expect((await sshCall(fresh, "ssh.hosts.remove", remove)).ok).toBe(true);
    } finally {
      await reopened.close();
    }
  } finally {
    await fixture.close();
  }
});

test("H4.2 临时运行独立信任和认证，重挂与重连保留分栏归属", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  const inputs: string[] = [];
  const rejectedAuth: string[] = [];
  const serverA = await startFakeSsh({ password, onShellInput: (text) => inputs.push(text) });
  const serverB = await startFakeSsh({ password });
  const serverC = await startFakeSsh({ password: randomUUID(), onAuth: (_user, method) => rejectedAuth.push(method) });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, vault } = fixture;
    const terminalOutput: string[] = [];
    page.on("websocket", (socket) => {
      if (new URL(socket.url()).pathname.startsWith("/ws/terminal/")) {
        socket.on("framereceived", ({ payload }) => terminalOutput.push(payload.toString()));
      }
    });
    await openWorkspace(page);
    const hostA = await configureLoopback(page, "回环甲", serverA.port, password);
    const hostB = await configureLoopback(page, "回环乙", serverB.port, password);
    const hostC = await configureLoopback(page, "拒绝认证", serverC.port, password);
    await page.getByRole("button", { name: "主机", exact: true }).click();
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: "临时启动", exact: true }).click();
    const draft = page.getByRole("dialog", { name: "临时启动工作区" });
    await draft.getByLabel("工作区名称").fill("回环试运行");
    for (const host of [hostA, hostB, hostC]) {
      await draft.getByLabel("从主机目录选择").selectOption(host.hostId);
      await draft.getByRole("button", { name: "加入主机" }).click();
    }
    await draft.getByLabel("布局", { exact: true }).selectOption("tabs");
    await draft.getByLabel("登录命令（可选）").first().fill("echo huhu-workspace-fixture");
    await draft.getByRole("button", { name: "启动工作区", exact: true }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const pane = run.getByTestId("ssh-workspace-run-pane").filter({ visible: true });
    await expect(run).toHaveAttribute("data-generation", "1");
    const original = (await run.getAttribute("data-run-id"))!;
    await expect(pane).toHaveAttribute("data-phase", "trust");
    const trustKey = await pane.locator("code").innerText();
    expect(trustKey).toContain("SHA256:");
    expect(rejectedAuth).not.toContain("password");
    await page.getByRole("button", { name: "主机", exact: true }).click();
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /回环试运行.*代次 1/ }).click();
    await expect(pane.locator("code")).toHaveText(trustKey);
    await pane.getByRole("button", { name: "信任并连接" }).click();
    await expect(pane).toHaveAttribute("data-phase", "ready");
    await expect(pane.getByLabel("回环甲 终端")).toBeVisible();
    const sessionA = (await pane.getAttribute("data-session-id"))!;
    const paneA = (await pane.getAttribute("data-pane-id"))!;
    await expect.poll(() => inputs).toEqual(["echo huhu-workspace-fixture\r"]);
    await expect.poll(() => terminalOutput.join("")).toContain("welcome");
    await run.getByRole("tab", { name: "回环乙" }).click();
    await expect(pane).toHaveAttribute("data-phase", "trust");
    await pane.getByRole("button", { name: "信任并连接" }).click();
    await expect(pane).toHaveAttribute("data-phase", "ready");
    const sessionB = (await pane.getAttribute("data-session-id"))!;
    expect(sessionB).not.toBe(sessionA);
    await run.getByRole("tab", { name: "拒绝认证" }).click();
    await expect(pane).toHaveAttribute("data-phase", "trust");
    await pane.getByRole("button", { name: "信任并连接" }).click();
    await expect(pane.getByRole("alert")).toContainText("认证失败");
    expect(rejectedAuth).toContain("password");
    await run.getByRole("tab", { name: "回环甲" }).click();
    await expect(pane).toHaveAttribute("data-session-id", sessionA);
    await run.getByRole("tab", { name: "回环乙" }).click();
    await expect(pane).toHaveAttribute("data-session-id", sessionB);
    await page.getByRole("button", { name: "主机", exact: true }).click();
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /回环试运行.*代次 1/ }).click();
    await expect(pane).toHaveAttribute("data-session-id", sessionA);
    expect(inputs).toEqual(["echo huhu-workspace-fixture\r"]);
    expect(serverA.conns).toHaveLength(1);
    expect(serverB.conns).toHaveLength(1);
    await page.getByRole("button", { name: "存为模板" }).click();
    await page.getByLabel("模板名称").fill("回环固定模板");
    await page.getByRole("button", { name: "保存模板" }).click();
    await expect(page.getByRole("heading", { name: "回环固定模板" })).toBeVisible();
    await page.getByRole("button", { name: "启动模板" }).click();
    await expect(run).not.toHaveAttribute("data-run-id", original);
    await expect(pane).toHaveAttribute("data-phase", "ready");
    await expect(pane).not.toHaveAttribute("data-session-id", sessionA);
    const file = readFileSync(path.join(vault, ".huhu/runtime/ssh/workspace-runs.json"), "utf8");
    expect(file).not.toContain(sessionA);
    expect(file).not.toContain(password);
    expect(file).not.toContain("welcome");
    await fixture.app.close();

    const reopened = await electron.launch({
      args: [root, "--no-sandbox", USER_DATA_ARG],
      env: { ...process.env, HUHU_VAULT: vault },
    });
    try {
      const fresh = await reopened.firstWindow();
      await openWorkspace(fresh);
      await fresh.getByRole("button", { name: /回环试运行.*代次 1/ }).click();
      const restored = fresh.getByTestId("ssh-workspace-run");
      const restoredPane = restored.getByTestId("ssh-workspace-run-pane").filter({ visible: true });
      await expect(restored).toHaveAttribute("data-run-id", original);
      await expect(restoredPane).toHaveAttribute("data-phase", "reconnect");
      await expect(restoredPane).toHaveAttribute("data-pane-id", paneA);
      await fresh.getByRole("button", { name: "重连工作区" }).click();
      await expect(restored).toHaveAttribute("data-generation", "2");
      await expect(restoredPane).toHaveAttribute("data-phase", "ready");
      const newSession = await restoredPane.getAttribute("data-session-id");
      expect(newSession).toBeTruthy();
      expect(newSession).not.toBe(sessionA);
      await expect(restoredPane).toHaveAttribute("data-pane-id", paneA);
      await fresh.getByRole("button", { name: "关闭运行" }).click();
      await expect(restored).toHaveCount(0);
      await expect
        .poll(async () =>
          (await sshCall<WorkspaceRun[]>(fresh, "ssh.workspace.runs.list")).data.some(({ id }) => id === original),
        )
        .toBe(false);
    } finally {
      await reopened.close();
    }
  } finally {
    await fixture.close();
    await Promise.all([serverA.close(), serverB.close(), serverC.close()]);
  }
});

test("H4.2 绑定写入失败零拨号，已删除和身份变更有各自分栏", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  const oldTarget = await startFakeSsh({ password });
  const newTarget = await startFakeSsh({ password });
  const unreachable = await startFakeSsh({ password });
  const unreachablePort = unreachable.port;
  await unreachable.close();
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, vault } = fixture;
    await openWorkspace(page);
    const change = await configureLoopback(page, "身份已变", oldTarget.port, password);
    const unreachableHost = await configureLoopback(page, "本机端口未监听", unreachablePort, password);
    const removed = await sshCall<{ hostId: string; revision: string }>(page, "ssh.hosts.configure", {
      name: "稍后移除",
      host: "127.0.0.1",
      port: oldTarget.port,
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    });
    expect(removed.ok).toBe(true);
    const template = await sshCall<WorkspaceTemplate>(page, "ssh.workspace.templates.save", {
      name: "检查旧目标",
      layout: { kind: "three" },
      panes: [{ hostId: change.hostId }, { hostId: removed.data.hostId }, { hostId: unreachableHost.hostId }],
    });
    expect(template.ok).toBe(true);
    await page.getByRole("button", { name: "临时启动", exact: true }).click();
    const draft = page.getByRole("dialog", { name: "临时启动工作区" });
    await draft.getByLabel("工作区名称").fill("绑定写入故障");
    await draft.getByLabel("从主机目录选择").selectOption(change.hostId);
    await draft.getByRole("button", { name: "加入主机" }).click();
    const runtimeParent = path.join(vault, ".huhu/runtime/ssh");
    writeFileSync(runtimeParent, "fixture: prevent binding write");
    try {
      await draft.getByRole("button", { name: "启动工作区", exact: true }).click();
      await expect(draft.getByRole("alert")).toBeVisible();
      await expect(draft.getByLabel("工作区名称")).toHaveValue("绑定写入故障");
    } finally {
      rmSync(runtimeParent);
    }
    await draft.getByRole("button", { name: "取消", exact: true }).click();
    expect((await sshCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).data).toEqual([]);
    expect((await sshCall<unknown[]>(page, "ssh.audit.list")).data).toEqual([]);
    expect(oldTarget.conns).toHaveLength(0);
    expect(newTarget.conns).toHaveLength(0);
    const moved = await sshCall(page, "ssh.hosts.configure", {
      name: "身份已变",
      host: "127.0.0.1",
      port: newTarget.port,
      user: "workspace-fixture",
      hostId: change.hostId,
      authKind: "password",
      expectedRevision: change.revision,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    expect(moved.ok, moved.error?.message).toBe(true);
    // Restore only the original template into a Vault missing one host. Normal
    // removal requires releasing the template reference first.
    const templateFile = path.join(vault, ".huhu/ssh/workspace-templates.json");
    const original = readFileSync(templateFile);
    const detach = await sshCall(page, "ssh.workspace.templates.delete", {
      id: template.data.id,
      expectedRevision: template.data.revision,
    });
    expect(detach.ok, detach.error?.message).toBe(true);
    const deleted = await sshCall(page, "ssh.hosts.remove", {
      hostId: removed.data.hostId,
      expectedRevision: removed.data.revision,
    });
    expect(deleted.ok, deleted.error?.message).toBe(true);
    writeFileSync(templateFile, original);
    await page.reload();
    await openWorkspace(page);
    await page.getByRole("button", { name: "检查旧目标" }).click();
    await page.getByRole("button", { name: "启动模板" }).click();
    await expect(page.getByRole("article", { name: "身份已变" }).getByRole("alert")).toContainText("身份已变更");
    await expect(page.getByRole("article", { name: removed.data.hostId }).getByRole("alert")).toContainText("已移除");
    await expect(page.getByRole("article", { name: "本机端口未监听" }).getByRole("alert")).toContainText("连接失败");
    expect(oldTarget.conns).toHaveLength(0);
    expect(newTarget.conns).toHaveLength(0);
  } finally {
    await fixture.close();
    await Promise.all([oldTarget.close(), newTarget.close()]);
  }
});

test("H6.1 附属文件跟随活动分栏，独立双栏保持原连接和单独目录", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  let hold = false;
  let held = 0;
  let linkVisits = 0;
  const remoteA = await startFakeSsh({
    password,
    holdReadDirectory: (dir) => {
      if (dir.includes("loop-link")) linkVisits++;
      if (!hold) return false;
      held++;
      return true;
    },
  });
  const remoteB = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, vault, app } = fixture;
    remoteA.fs.dirs.add("/home/test/subdir-a");
    remoteA.fs.files.set("/home/test/remote-a.txt", Buffer.from("remote a"));
    remoteA.fs.files.set("/home/test/subdir-a/nested-marker.txt", Buffer.from("nested"));
    remoteA.fs.links.set("/home/test/loop-link", "/home/test");
    remoteB.fs.files.set("/home/test/remote-b.txt", Buffer.from("remote b"));
    const localRoot = path.join(vault, "ssh-local-fixture");
    mkdirSync(path.join(localRoot, "local-child"), { recursive: true });
    writeFileSync(path.join(localRoot, "local-marker.txt"), "local");
    await app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = (async (...args: unknown[]) => {
        const options = args.at(-1) as { properties?: string[] };
        if (!options.properties?.includes("openDirectory")) throw new Error("Expected native directory picker");
        return { canceled: false, filePaths: [chosen] };
      }) as typeof dialog.showOpenDialog;
    }, localRoot);
    await openWorkspace(page);
    const hostA = await configureLoopback(page, "文件源甲", remoteA.port, password);
    const hostB = await configureLoopback(page, "文件源乙", remoteB.port, password);
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "双主机文件绑定",
      layout: { kind: "tabs" },
      panes: [{ hostId: hostA.hostId }, { hostId: hostB.hostId }],
    });
    expect(started.ok).toBe(true);
    await page.getByRole("button", { name: /双主机文件绑定.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const sourcePane = run.getByTestId("ssh-workspace-run-pane").filter({ visible: true });
    await sourcePane.getByRole("button", { name: "信任并连接" }).click();
    await sourcePane.getByRole("button", { name: "分栏文件" }).click();
    const shellA = (await sourcePane.getAttribute("data-session-id"))!;
    const attached = run.getByTestId("files-panel");
    await expect(attached.getByRole("button", { name: "remote-a.txt", exact: true })).toBeVisible();
    await attached.getByRole("button", { name: "搜索", exact: true }).click();
    await attached.getByLabel("递归搜索文件名").fill("nested-marker");
    await attached.getByRole("button", { name: "开始搜索", exact: true }).click();
    await attached.getByRole("button", { name: "/home/test/subdir-a/nested-marker.txt", exact: true }).click();
    await expect(attached.getByRole("button", { name: "nested-marker.txt", exact: true })).toHaveAttribute(
      "aria-current",
      "location",
    );
    await expect(attached.getByTestId("files-preview")).toHaveCount(0);
    await attached.getByRole("button", { name: "后退", exact: true }).click();
    await expect(attached.getByRole("button", { name: "remote-a.txt", exact: true })).toBeVisible();
    expect(linkVisits).toBe(0);
    const searchCall = (request: Request, name: string) =>
      request.url().endsWith("/api/v1/call") &&
      request.method() === "POST" &&
      request.postDataJSON()?.capability === name;
    const start = attached.getByRole("button", { name: "开始搜索", exact: true });
    const runHeld = async () => {
      const before = held;
      const request = page.waitForRequest((req) => searchCall(req, "ssh.fileSessions.search"));
      await start.click();
      await expect.poll(() => held).toBeGreaterThan(before);
      return (await request).postDataJSON().input as { fileSessionId: string; searchId: string };
    };
    const cancelReceipt = async ({ fileSessionId, searchId }: { fileSessionId: string; searchId: string }) => {
      const response = await page.waitForResponse((res) => searchCall(res.request(), "ssh.fileSessions.cancelSearch"));
      expect(response.request().postDataJSON().input).toEqual({ fileSessionId, searchId });
      expect(await response.json()).toMatchObject({ ok: true, data: { cancelled: true } });
    };
    hold = true;
    const first = await runHeld();
    const recursiveInput = attached.getByLabel("递归搜索文件名");
    await recursiveInput.focus();
    await recursiveInput.dispatchEvent("keydown", { key: "Escape", keyCode: 229, bubbles: true, cancelable: true });
    await expect(recursiveInput).toHaveValue("nested-marker");
    await expect(recursiveInput).toBeFocused();
    await Promise.all([cancelReceipt(first), attached.getByRole("button", { name: "取消搜索" }).click()]);
    await expect(attached.getByRole("button", { name: "搜索", exact: true })).toBeEnabled();
    await attached.getByRole("button", { name: "搜索", exact: true }).click();
    await recursiveInput.fill("nested");
    const second = await runHeld();
    expect(second.fileSessionId).toBe(first.fileSessionId);
    expect(second.searchId).not.toBe(first.searchId);
    const stale = await sshCall<{ cancelled: boolean }>(page, "ssh.fileSessions.cancelSearch", {
      fileSessionId: first.fileSessionId,
      searchId: first.searchId,
    });
    expect(stale).toMatchObject({ ok: true, data: { cancelled: false } });
    hold = false;
    await Promise.all([cancelReceipt(second), recursiveInput.fill("remote-a")]);
    await start.click();
    await expect(attached.getByRole("button", { name: "/home/test/remote-a.txt", exact: true })).toBeVisible();
    await attached.getByRole("button", { name: "取消搜索" }).press("Escape");
    await expect(recursiveInput).toHaveValue("");
    await expect(recursiveInput).toBeFocused();
    await recursiveInput.press("Escape");
    await expect(attached.getByRole("button", { name: "搜索", exact: true })).toBeFocused();
    await fileMore(attached, "打开独立双栏");
    const independent = page.getByTestId("ssh-independent-files").filter({ visible: true });
    const firstSession = (await independent.getAttribute("data-file-session-id"))!;
    const oldConnection = (await independent.getAttribute("data-connection-id"))!;
    const local = independent.getByRole("region", { name: "本机文件", exact: true });
    const pinned = independent.getByTestId("files-panel");
    await expect(independent.getByText(shellA, { exact: true })).toBeVisible();
    await local.getByRole("button", { name: "选择本机目录" }).click();
    await expect(local.getByText("local-marker.txt", { exact: true })).toBeVisible();
    await pinned.getByTestId("files-open").filter({ hasText: "subdir-a" }).click();
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test/subdir-a");
    const bookmarksButton = pinned.getByRole("button", { name: "书签", exact: true });
    await bookmarksButton.click();
    await (
      await controlledMenu(bookmarksButton)
    )
      .getByRole("menuitem", { name: "添加当前目录书签", exact: true })
      .click();
    await local.getByRole("button", { name: /local-child/ }).click();
    await expect(local.locator("code").first()).toContainText("local-child");
    await local.getByRole("button", { name: "后退本机目录", exact: true }).click();
    await expect(local.getByText("local-marker.txt", { exact: true })).toBeVisible();
    await local.getByRole("button", { name: "前进本机目录", exact: true }).click();
    await expect(local.locator("code").first()).toContainText("local-child");
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test/subdir-a");
    await pinned.getByRole("button", { name: "后退", exact: true }).click();
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test");
    await pinned.getByRole("button", { name: "前进", exact: true }).click();
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test/subdir-a");
    await expect(local.locator("code").first()).toContainText("local-child");
    const columns = independent.locator(".ssh-file-columns > section");
    await expect(columns).toHaveCount(2);
    const remoteWasFirst = (await columns.first().getAttribute("data-testid")) === "files-panel";
    await expect(columns.nth(remoteWasFirst ? 1 : 0)).toHaveAttribute("aria-label", "本机文件");
    await independent.getByRole("button", { name: "交换左右位置" }).click();
    await expect(columns.nth(remoteWasFirst ? 1 : 0)).toHaveAttribute("data-testid", "files-panel");
    await expect(columns.nth(remoteWasFirst ? 0 : 1)).toHaveAttribute("aria-label", "本机文件");
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test/subdir-a");
    await pinned.getByRole("button", { name: "大小", exact: true }).click();
    await expect(pinned.getByRole("columnheader", { name: "大小" })).toHaveAttribute("aria-sort", "ascending");
    await pinned.getByRole("button", { name: "搜索", exact: true }).click();
    await pinned.getByRole("switch", { name: "递归" }).uncheck();
    const localFilter = pinned.getByLabel("筛选当前目录");
    await localFilter.fill("no-match");
    await expect(pinned.getByRole("button", { name: "nested-marker.txt", exact: true })).toHaveCount(0);
    await pinned.getByRole("switch", { name: "递归" }).press("Escape");
    await expect(localFilter).toHaveValue("");
    await expect(localFilter).toBeFocused();
    await expect(pinned.getByRole("button", { name: "nested-marker.txt", exact: true })).toBeVisible();
    await localFilter.press("Escape");
    await expect(localFilter).toHaveCount(0);
    await expect(pinned.getByRole("button", { name: "搜索", exact: true })).toBeFocused();
    await showRun(page, /双主机文件绑定.*代次 1/);
    await run.getByRole("tab", { name: "文件源乙", exact: true }).click();
    await sourcePane.getByRole("button", { name: "信任并连接" }).click();
    await expect(attached.getByRole("button", { name: "remote-b.txt", exact: true })).toBeVisible();
    const shellB = (await sourcePane.getAttribute("data-session-id"))!;
    await page.getByRole("tab", { name: /^文件 · 文件源甲/ }).click();
    await expect(independent).toHaveAttribute("data-file-session-id", firstSession);
    await expect(pinned.getByTestId("files-path")).toHaveText("/home/test/subdir-a");
    await expect(independent.getByText(shellA, { exact: true })).toBeVisible();
    await sshCall(page, "ssh.disconnect", { hostId: hostA.hostId });
    await expect(independent.getByText("原连接已断开，远端操作已停用")).toBeVisible();
    expect((await sshCall(page, "ssh.connect", { hostId: hostA.hostId })).ok).toBe(true);
    const fresh = await sshCall<FileSession>(page, "ssh.fileSessions.open", { hostId: hostA.hostId, attached: true });
    expect(fresh.ok).toBe(true);
    expect(fresh.data.connectionId).not.toBe(oldConnection);
    expect((await sshCall(page, "ssh.sftp.list", { fileSessionId: firstSession, path: "" })).error?.code).toBe(
      "SSH_DISCONNECTED",
    );
    await expect(pinned.getByRole("button", { name: "刷新目录", exact: true })).toBeDisabled();
    await independent.getByRole("button", { name: "关闭独立文件视图" }).click();
    await expect(independent).toHaveCount(0);
    await showRun(page, /双主机文件绑定.*代次 1/);
    await expect(sourcePane).toHaveAttribute("data-session-id", shellB);
    await expect(attached.getByRole("button", { name: "remote-b.txt", exact: true })).toBeVisible();
    await fileMore(attached, "打开独立双栏");
    await expect(independent.getByText(shellB, { exact: true })).toBeVisible();
    await independent.getByRole("button", { name: "关闭独立文件视图" }).click();
    await showRun(page, /双主机文件绑定.*代次 1/);
    await expect(sourcePane).toHaveAttribute("data-session-id", shellB);
    expect(
      (await sshCall<{ id: string; state: string }[]>(page, "ssh.shells.list", { hostId: hostB.hostId })).data,
    ).toContainEqual(expect.objectContaining({ id: shellB, state: "running" }));
  } finally {
    await fixture.close();
    await Promise.all([remoteA.close(), remoteB.close()]);
  }
});

test("H6.3 远端编辑保持权限和文本格式，版本冲突保留两份内容", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  let duringStage: (() => void) | undefined;
  const remote = await startFakeSsh({
    password,
    onWriteFile: (file) => {
      if (file.includes(".huhu-upload-")) duringStage?.();
    },
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const editPath = "/home/test/edit.txt";
  try {
    const { page } = fixture;
    remote.fs.files.set(editPath, Buffer.from("\uFEFFalpha\r\nsecond\r\n"));
    remote.fs.permissions.set(editPath, 0o640);
    remote.fs.owners.set(editPath, { uid: 1000, gid: 2000 });
    remote.fs.files.set("/home/test/too-big.txt", Buffer.alloc(1024 * 1024 + 1, 97));
    remote.fs.files.set("/home/test/not-utf8.txt", Buffer.from([0xc3, 0x28]));
    await openWorkspace(page);
    const host = await configureLoopback(page, "编辑夹具", remote.port, password);
    expect(
      (
        await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
          name: "测试远端文本",
          layout: { kind: "one" },
          panes: [{ hostId: host.hostId }],
        })
      ).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /测试远端文本.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接" }).click();
    await run.getByRole("button", { name: "分栏文件" }).click();
    await fileMore(run.getByTestId("files-panel"), "打开独立双栏");
    const pinned = page.getByTestId("ssh-independent-files").filter({ visible: true }).getByTestId("files-panel");
    await fileRowAction(pinned, "too-big.txt", "编辑");
    await expect(pinned.getByRole("alert")).toContainText("超过 1 MiB");
    await fileRowAction(pinned, "not-utf8.txt", "编辑");
    await expect(pinned.getByRole("alert")).toContainText("不是 UTF-8");
    await fileRowAction(pinned, "edit.txt", "编辑");
    const editor = page.getByRole("dialog", { name: "编辑远端文本" });
    const draft = editor.getByLabel("正文");
    const selection = () =>
      draft.evaluate((input: HTMLTextAreaElement) =>
        input.ownerDocument.activeElement === input ? [input.selectionStart, input.selectionEnd] : null,
      );
    await expect(draft).toHaveValue("alpha\nsecond\n");
    await editor.getByLabel("查找", { exact: true }).fill("alpha");
    await editor.getByRole("button", { name: "下一个匹配" }).click();
    await expect.poll(selection).toEqual([0, "alpha".length]);
    await editor.getByLabel("替换为").fill("beta");
    await editor.getByRole("button", { name: "替换当前匹配" }).click();
    await expect(draft).toHaveValue("beta\nsecond\n");
    await expect.poll(selection).toEqual([0, "beta".length]);
    const line = editor.getByLabel("行号", { exact: true });
    await line.fill("2");
    await expect(line).toHaveValue("2");
    await editor.getByRole("button", { name: "跳到行" }).click();
    await expect(editor.getByText("第 2 行，共 3 行")).toBeVisible();
    await expect.poll(() => draft.evaluate((input: HTMLTextAreaElement) => input.selectionStart)).toBe("beta\n".length);
    await draft.evaluate((input: HTMLTextAreaElement) =>
      input.setSelectionRange(input.selectionStart, input.value.length),
    );
    await editor.getByRole("button", { name: "缩进选中行" }).click();
    await expect(draft).toHaveValue("beta\n  second\n");
    await editor.getByRole("button", { name: "保存远端文件" }).click();
    await expect(editor.getByRole("status")).toContainText("已保存远端文件");
    expect(remote.fs.files.get(editPath)?.toString()).toBe("\uFEFFbeta\r\n  second\r\n");
    expect(remote.fs.permissions.get(editPath)).toBe(0o640);
    expect(remote.fs.owners.get(editPath)).toEqual({ uid: 1000, gid: 2000 });

    const other = await sshCall<FileSession>(page, "ssh.fileSessions.open", { hostId: host.hostId });
    expect(other.ok).toBe(true);
    const read = await sshCall<FileDocument>(page, "ssh.fileSessions.document.open", {
      fileSessionId: other.data.fileSessionId,
      path: editPath,
    });
    expect(read.ok).toBe(true);
    const secondWrite = await sshCall(page, "ssh.fileSessions.document.save", {
      fileSessionId: other.data.fileSessionId,
      path: editPath,
      expectedVersion: read.data.version,
      text: "另一会话的新内容\n",
    });
    expect(secondWrite.ok, secondWrite.error?.message).toBe(true);
    await draft.fill("待保留的本地草稿\n");
    await editor.getByRole("button", { name: "保存远端文件" }).click();
    await expect(editor.getByRole("alert")).toContainText("远端文件已更改");
    await expect(draft).toHaveValue("待保留的本地草稿\n");
    await editor.getByRole("button", { name: "读取远端新版本" }).click();
    await expect(editor.getByLabel("远端新版本")).toHaveValue("另一会话的新内容\n");
    expect(remote.fs.files.get(editPath)?.toString()).toBe("\uFEFF另一会话的新内容\r\n");
    expect(remote.fs.permissions.get(editPath)).toBe(0o640);
    await expect(draft).toHaveValue("待保留的本地草稿\n");
    await editor.getByRole("button", { name: "关闭编辑" }).click();

    const latest = await sshCall<FileDocument>(page, "ssh.fileSessions.document.open", {
      fileSessionId: other.data.fileSessionId,
      path: editPath,
    });
    duringStage = () => {
      duringStage = undefined;
      remote.fs.files.set(editPath, Buffer.from("暂存期间外部改动"));
    };
    const raced = await sshCall(page, "ssh.fileSessions.document.save", {
      fileSessionId: other.data.fileSessionId,
      path: editPath,
      expectedVersion: latest.data.version,
      text: "这次保存必须停止",
    });
    expect(raced.error?.code).toBe("VERSION_CONFLICT");
    expect(remote.fs.files.get(editPath)?.toString()).toBe("暂存期间外部改动");
    expect([...remote.fs.files.keys()].filter((file) => file.includes(".huhu-"))).toEqual([]);
  } finally {
    await fixture.close();
    await remote.close();
  }
});

test("H7.1/H7.2 传输中心保留任务和来源，拒绝或确认覆盖后核对实际文件", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  const remote = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, vault } = fixture;
    const bytes = Buffer.from("来自 Windows 的文件\r\n");
    const local = path.join(vault, "transfer.txt");
    const destination = "/home/test/transfer.txt";
    writeFileSync(local, bytes);
    remote.fs.files.set(destination, Buffer.from("原远端文件"));
    await openWorkspace(page);
    const host = await configureLoopback(page, "传输夹具", remote.port, password);
    expect(
      (
        await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
          name: "验证传输工作区",
          layout: { kind: "one" },
          panes: [{ hostId: host.hostId }],
        })
      ).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /验证传输工作区.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接" }).click();
    await run.getByRole("button", { name: "分栏文件" }).click();
    await fileMore(run.getByTestId("files-panel"), "打开独立双栏");
    const panel = page.getByTestId("ssh-independent-files").filter({ visible: true });
    const originalFileSession = (await panel.getAttribute("data-file-session-id"))!;
    const openCenter = () => page.getByRole("button", { name: "传输中心", exact: true }).click();
    const rows = page.getByTestId("ssh-transfer-row");
    const modal = page.getByRole("dialog", { name: "已存在同名文件" });
    async function upload() {
      await panel.getByTestId("files-panel").getByRole("button", { name: "上传", exact: true }).click();
      await panel.getByTestId("files-upload-from").fill(local);
      await panel.getByTestId("files-upload-go").click();
      await expect(panel.getByTestId("files-note")).toHaveText("已加入传输中心");
      await openCenter();
      const row = rows.first();
      await expect(row).toHaveAttribute("data-state", "waiting");
      return (await row.getAttribute("data-transfer-id"))!;
    }
    const rejected = await upload();
    const job = (id: string) => rows.and(page.locator(`[data-transfer-id="${id}"]`));
    await job(rejected).getByRole("button", { name: "处理冲突" }).click();
    await expect(modal.getByRole("button", { name: "保留原文件" })).toBeFocused();
    await modal.getByRole("button", { name: "保留原文件" }).click();
    await expect(job(rejected)).toHaveAttribute("data-state", "cancelled");
    expect(remote.fs.files.get(destination)?.toString()).toBe("原远端文件");
    await transferAction(job(rejected), "返回原文件会话");
    await expect(panel).toHaveAttribute("data-file-session-id", originalFileSession);

    const confirmed = await upload();
    expect(confirmed).not.toBe(rejected);
    // 离开文件页签再回来，传输任务仍在等待确认。
    await closeTransferCenter(page);
    await showRun(page, /验证传输工作区.*代次 1/);
    await page.getByRole("tab", { name: /^文件 · 传输夹具/ }).click();
    await openCenter();
    await expect(job(confirmed)).toHaveAttribute("data-state", "waiting");
    await job(confirmed).getByRole("button", { name: "处理冲突" }).click();
    await modal.getByRole("button", { name: "确认覆盖" }).click();
    await expect(job(confirmed)).toHaveAttribute("data-state", "completed");
    expect(remote.fs.files.get(destination)).toEqual(bytes);
    expect(readFileSync(local)).toEqual(bytes);
    expect([...remote.fs.files.keys()]).toEqual([destination]);
    await transferAction(job(confirmed), "返回原文件会话");

    const changed = await upload();
    remote.fs.files.set(destination, Buffer.from("等待确认时改写的目标"));
    await job(changed).getByRole("button", { name: "处理冲突" }).click();
    await modal.getByRole("button", { name: "确认覆盖" }).click();
    await expect(job(changed)).toHaveAttribute("data-state", "failed");
    await expect(job(changed)).toContainText("目标文件已变更");
    expect(remote.fs.files.get(destination)?.toString()).toBe("等待确认时改写的目标");
    await transferAction(job(changed), "返回原文件会话");
    await fileRowAction(panel.getByTestId("files-panel"), "transfer.txt", "下载");
    const download = path.join(vault, "download.txt");
    await panel.getByTestId("files-save-to").fill(download);
    await panel.getByTestId("files-download-go").click();
    await expect(panel.getByTestId("files-note")).toHaveText("已加入传输中心");
    await openCenter();
    await expect(rows.first()).toHaveAttribute("data-state", "completed");
    expect(readFileSync(download).toString()).toBe("等待确认时改写的目标");
    await transferAction(rows.first(), "返回原文件会话");
    await expect(panel.getByRole("button", { name: "transfer.txt", exact: true })).toHaveAttribute(
      "aria-current",
      "location",
    );
    writeFileSync(download, "本机旧目标");
    await fileRowAction(panel.getByTestId("files-panel"), "transfer.txt", "下载");
    await panel.getByTestId("files-save-to").fill(download);
    await panel.getByTestId("files-download-go").click();
    await expect(panel.getByTestId("files-note")).toHaveText("已加入传输中心");
    await openCenter();
    await expect(rows.first()).toHaveAttribute("data-state", "waiting");
    await rows.first().getByRole("button", { name: "处理冲突" }).click();
    await modal.getByRole("button", { name: "确认覆盖" }).click();
    await expect(rows.first()).toHaveAttribute("data-state", "completed");
    expect(readFileSync(download).toString()).toBe("等待确认时改写的目标");
    const listed = await sshCall<TransferQueue>(page, "ssh.transfers.list");
    expect(listed.data.jobs.find(({ transferId }) => transferId === confirmed)?.target).toMatchObject({
      fileSessionId: originalFileSession,
    });
    await page.getByRole("button", { name: "清理已结束记录" }).click();
    await expect(rows).toHaveCount(0);
    expect(remote.fs.files.get(destination)?.toString()).toBe("等待确认时改写的目标");
    expect(readFileSync(download).toString()).toBe("等待确认时改写的目标");
  } finally {
    await fixture.close();
    await remote.close();
  }
});

test("H7.2 两个回环端点按前缀续传、暂停和继续，前缀失配保留原目标", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  let ended = Promise.withResolvers<void>();
  let held = false;
  let delay = true;
  let failInstall = false;
  let hideReadback = true;
  let installsWithLostReply = 0;
  const retryPath = "/home/test/retry.bin";
  const cancelPath = "/home/test/cancel.bin";
  const uncertainPath = "/home/test/uncertain.bin";
  const source = await startFakeSsh({ password });
  const destination = await startFakeSsh({
    password,
    waitWriteFile: (file) => {
      if (!delay || !file.endsWith(".part")) return undefined;
      held = true;
      return ended.promise;
    },
    failRename: (from, to) => {
      if (!failInstall || to !== retryPath || !from.endsWith(".part")) return false;
      failInstall = false;
      return true;
    },
    dropRenameReply(from, to) {
      if (to !== uncertainPath || !from.endsWith(".part")) return false;
      return ++installsWithLostReply === 1;
    },
    waitReadFile(file) {
      if (hideReadback && installsWithLostReply && file === uncertainPath)
        return Promise.reject(new Error("fixture blocks readback"));
    },
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    const prefix = Buffer.from("一段可校验前缀\r\n");
    const bytes = Buffer.concat([prefix, Buffer.alloc(192 * 1024, 0x61)]);
    const name = "/home/test/cross.bin";
    const bad = "/home/test/bad.bin";
    source.fs.files.set(name, bytes);
    source.fs.permissions.set(name, 0o640);
    source.fs.timestamps.set(name, 1_650_000_123);
    destination.fs.files.set(name, prefix);
    destination.fs.files.set(bad, Buffer.from("错误前缀"));
    await openWorkspace(page);
    const a = await configureLoopback(page, "跨端源", source.port, password);
    const b = await configureLoopback(page, "跨端目标", destination.port, password);
    const started = await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "跨端验证",
      layout: { kind: "tabs" },
      panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
    });
    expect(started.ok).toBe(true);
    await page.getByRole("button", { name: /跨端验证.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const attached = run.getByTestId("files-panel");
    const selected = page.getByTestId("ssh-independent-files").filter({ visible: true });
    const center = page.getByRole("button", { name: "传输中心", exact: true });
    async function createFileView() {
      await run.getByRole("button", { name: "信任并连接" }).click();
      await run.getByRole("button", { name: "分栏文件" }).click();
      await fileMore(attached, "打开独立双栏");
      return (await selected.getAttribute("data-file-session-id"))!;
    }
    const origin = await createFileView();
    await showRun(page, /跨端验证.*代次 1/);
    await run.getByRole("tab", { name: "跨端目标", exact: true }).click();
    const target = await createFileView();
    await page.getByRole("tab", { name: /^文件 · 跨端源/ }).click();
    const rows = page.getByTestId("ssh-transfer-row");
    const rowById = (id: string) => rows.and(page.locator(`[data-transfer-id="${id}"]`));
    async function copy(to: string) {
      await fileRowAction(selected.getByTestId("files-panel"), "cross.bin", "跨 SSH 复制");
      const dialog = page.getByRole("dialog", { name: "复制到另一 SSH 会话" });
      await dialog.getByLabel("目标文件会话", { exact: true }).selectOption(target);
      await dialog.getByLabel("远端目标绝对文件路径").fill(to);
      await dialog.getByRole("button", { name: "加入传输中心" }).click();
      await expect(dialog).toHaveCount(0);
      await center.click();
      const first = rows.first();
      await expect(first).toHaveAttribute("data-state", "waiting");
      return (await first.getAttribute("data-transfer-id"))!;
    }
    const id = await copy(name);
    const job = rowById(id);
    await job.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("button", { name: "校验后续传" }).click();
    await expect.poll(() => held).toBe(true);
    await job.getByRole("button", { name: "暂停", exact: true }).click();
    await expect(job).toHaveAttribute("data-state", "paused");
    delay = false;
    ended.resolve();
    expect(destination.fs.files.get(name)).toEqual(prefix);
    await job.getByRole("button", { name: "继续", exact: true }).click();
    await expect(job).toHaveAttribute("data-state", "completed");
    expect(destination.fs.files.get(name)).toEqual(bytes);
    expect(source.fs.files.get(name)).toEqual(bytes);
    expect(destination.fs.timestamps.get(name)).toBe(1_650_000_123);
    expect(destination.fs.permissions.get(name)).toBe(0o640);
    await transferAction(job, "返回原文件会话");
    await expect(selected).toHaveAttribute("data-file-session-id", origin);
    const mismatch = rowById(await copy(bad));
    await mismatch.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("button", { name: "校验后续传" }).click();
    await expect(mismatch).toHaveAttribute("data-state", "failed");
    await expect(mismatch).toContainText("续传前缀不匹配");
    expect(destination.fs.files.get(bad)?.toString()).toBe("错误前缀");
    expect([...destination.fs.files.keys()].sort()).toEqual([bad, name].sort());
    await transferAction(mismatch, "返回原文件会话");
    destination.fs.files.set(retryPath, Buffer.from("原可恢复目标"));
    const retryId = await copy(retryPath);
    const retry = rowById(retryId);
    failInstall = true;
    await retry.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("button", { name: "确认覆盖" }).click();
    await expect(retry).toHaveAttribute("data-state", "failed");
    expect(destination.fs.files.get(retryPath)?.toString()).toBe("原可恢复目标");
    expect([...destination.fs.files.keys()].filter((file) => file.includes(".huhu-transfer-"))).toEqual([]);
    await retry.getByRole("button", { name: "重试原任务" }).click();
    await expect(retry).toHaveAttribute("data-state", "completed");
    expect(destination.fs.files.get(retryPath)).toEqual(bytes);

    await transferAction(retry, "返回原文件会话");
    destination.fs.files.set(cancelPath, Buffer.from("取消时的原目标"));
    ended = Promise.withResolvers<void>();
    delay = true;
    held = false;
    const cancelling = rowById(await copy(cancelPath));
    await cancelling.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("button", { name: "确认覆盖" }).click();
    await expect.poll(() => held).toBe(true);
    await transferAction(cancelling, "取消传输");
    await expect(cancelling).toHaveAttribute("data-state", /^(cancelling|cancelled)$/);
    delay = false;
    ended.resolve();
    await expect(cancelling).toHaveAttribute("data-state", "cancelled");
    expect(destination.fs.files.get(cancelPath)?.toString()).toBe("取消时的原目标");
    expect([...destination.fs.files.keys()].filter((file) => file.includes(".huhu-transfer-"))).toEqual([]);

    await transferAction(cancelling, "返回原文件会话");
    const backupBytes = Buffer.from("需保留的旧目标");
    destination.fs.files.set(uncertainPath, backupBytes);
    const uncertain = rowById(await copy(uncertainPath));
    await uncertain.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("button", { name: "确认覆盖" }).click();
    await expect(uncertain).toHaveAttribute("data-state", "uncertain");
    const [backup] = [...destination.fs.files.keys()].filter((file) => file.endsWith(".old"));
    expect(destination.fs.files.get(backup!)).toEqual(backupBytes);
    const showRecovery = async () => {
      await transferAction(uncertain, "传输详情");
      const detail = page.getByRole("dialog", { name: /传输详情/ });
      await expect(detail).toContainText(backup!);
      await detail.getByRole("button", { name: "关闭", exact: true }).click();
    };
    await showRecovery();
    await expect(uncertain.getByRole("button", { name: "重试原任务" })).toHaveCount(0);
    const recheck = uncertain.getByRole("button", { name: "重查提交结果" });
    await recheck.click();
    await expect(recheck).toBeEnabled();
    await showRecovery();
    hideReadback = false;
    await recheck.click();
    await expect(uncertain).toHaveAttribute("data-state", "completed");
    await expect(uncertain).toContainText("已从原端点回读确认提交");
    expect(destination.fs.files.get(uncertainPath)).toEqual(bytes);
    expect(destination.fs.files.has(backup!)).toBe(false);
    expect(installsWithLostReply).toBe(1);

    const input = {
      source: { kind: "remote", fileSessionId: origin, path: name },
      target: { kind: "remote", fileSessionId: target, path: bad },
    };
    const linkPath = "/home/test/linked-target";
    destination.fs.links.set(linkPath, retryPath);
    const linked = await sshCall<TransferJob>(page, "ssh.transfers.start", {
      ...input,
      target: { ...input.target, path: linkPath },
    });
    expect(linked.ok).toBe(true);
    await expect(rowById(linked.data.transferId)).toHaveAttribute("data-state", "failed");
    await expect(rowById(linked.data.transferId)).toContainText("链接和目录不得覆盖");
    expect(destination.fs.links.get(linkPath)).toBe(retryPath);
    expect(destination.fs.files.get(retryPath)).toEqual(bytes);
    const capacity = (await sshCall<TransferQueue>(page, "ssh.transfers.list")).data.liveLimit;
    const jobs: string[] = [];
    for (let index = 0; index < capacity; index++) {
      const queued = await sshCall<TransferJob>(page, "ssh.transfers.start", input);
      expect(queued.ok).toBe(true);
      jobs.push(queued.data.transferId);
    }
    const full = await sshCall<TransferJob>(page, "ssh.transfers.start", input);
    expect(full.error?.message).toContain("队列已满");
    expect((await sshCall<TransferQueue>(page, "ssh.transfers.list")).data.canQueue).toBe(false);
    const idToCancel = jobs.at(-1)!;
    const cancelled = await sshCall<TransferJob>(page, "ssh.transfers.cancel", { transferId: idToCancel });
    expect(cancelled.ok, cancelled.error?.message).toBe(true);
    expect(["cancelling", "cancelled"]).toContain(cancelled.data.state);
    await expect
      .poll(async () => {
        const { data } = await sshCall<TransferQueue>(page, "ssh.transfers.list");
        return { state: data.jobs.find(({ transferId }) => transferId === idToCancel)?.state, canQueue: data.canQueue };
      })
      .toEqual({ state: "cancelled", canQueue: true });
    expect((await sshCall(page, "ssh.disconnect", { hostId: a.hostId })).ok).toBe(true);
    await expect
      .poll(async () => {
        const list = await sshCall<TransferQueue>(page, "ssh.transfers.list");
        const original = list.data.jobs.filter(({ transferId }) => jobs.includes(transferId));
        // Report the unfinished states, not just false, when a transfer outlives its connection.
        return {
          missing: jobs.length - original.length,
          unfinished: original.map(({ state }) => state).filter((state) => state !== "failed" && state !== "cancelled"),
        };
      })
      .toEqual({ missing: 0, unfinished: [] });
    expect(destination.fs.files.get(bad)?.toString()).toBe("错误前缀");
  } finally {
    ended.resolve();
    await fixture.close();
    await Promise.all([source.close(), destination.close()]);
  }
});

function batchCallInput(request: Request): TransferBatchRequest | undefined {
  if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
  const body = request.postDataJSON();
  if (body?.capability === "ssh.transfers.startBatch") return body.input;
}

function observeBatchCalls(page: Page) {
  type Exchange = {
    request: { at: number; source: string; target: string; names: string[] };
    response?: { at: number; status: number; batchId?: string };
    requestfailed?: { at: number; status: "failed" };
  };
  const calls = new Map<Request, Exchange>();
  const responses: Promise<void>[] = [];
  const onRequest = (request: Request) => {
    const input = batchCallInput(request);
    if (input)
      calls.set(request, {
        request: { at: Date.now(), source: input.source.kind, target: input.target.kind, names: input.names },
      });
  };
  const onResponse = (response: Response) => {
    const call = calls.get(response.request());
    if (!call) return;
    const recorded: NonNullable<Exchange["response"]> = { at: Date.now(), status: response.status() };
    call.response = recorded;
    responses.push(
      response
        .json()
        .then(({ data }) => {
          if (typeof data?.batchId === "string") recorded.batchId = data.batchId;
        })
        .catch(() => {}),
    );
  };
  const onFailed = (request: Request) => {
    const call = calls.get(request);
    if (call) call.requestfailed = { at: Date.now(), status: "failed" };
  };
  page.on("request", onRequest);
  page.on("response", onResponse);
  page.on("requestfailed", onFailed);
  return async () => {
    page.off("request", onRequest);
    page.off("response", onResponse);
    page.off("requestfailed", onFailed);
    await Promise.all(responses);
    return [...calls.values()];
  };
}

async function dragFileBatch(page: Page, handle: Locator, evidence: { geometry?: unknown; events?: unknown }) {
  const trace = await handle.evaluateHandle((source) => {
    const doc = source.ownerDocument;
    const local = source.closest(".ssh-file-columns")?.querySelector<HTMLElement>('[data-file-batch-side="local"]');
    const scroller = source.closest(".ssh-file-list");
    if (!local || !scroller) throw new Error("未找到同一文件会话的本机栏和滚动容器");
    const events: unknown[] = [];
    const geometry = () => ({
      source: source.getBoundingClientRect().toJSON(),
      target: local.getBoundingClientRect().toJSON(),
      scroll: { rect: scroller.getBoundingClientRect().toJSON(), top: scroller.scrollTop },
    });
    const initial = geometry();
    const describe = (element: EventTarget | null) => {
      if (!(element instanceof Element)) return null;
      return {
        tag: element.tagName,
        testId: element.getAttribute("data-testid"),
        side: element.closest("[data-file-batch-side]")?.getAttribute("data-file-batch-side"),
      };
    };
    const types = [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
      "gotpointercapture",
      "lostpointercapture",
      "dragstart",
      "dragover",
      "drop",
      "dragend",
    ];
    const record = (event: Event) => {
      if (!(event instanceof MouseEvent)) return;
      const hit = doc.elementFromPoint(event.clientX, event.clientY);
      const target = event.target instanceof Node ? event.target : null;
      if (!source.contains(target) && !local.contains(target)) return;
      const transfer = event instanceof DragEvent ? event.dataTransfer : null;
      events.push({
        at: Date.now(),
        type: event.type,
        target: describe(event.target),
        hit: describe(hit),
        x: event.clientX,
        y: event.clientY,
        types: Array.from(transfer?.types ?? []),
        dropEffect: transfer?.dropEffect ?? null,
        defaultPrevented: event.defaultPrevented,
      });
    };
    // React's pane and handle listeners run before the event bubbles to the document.
    for (const type of types) doc.addEventListener(type, record);
    return {
      points() {
        const from = source.getBoundingClientRect();
        const to = local.getBoundingClientRect();
        const clip = scroller.getBoundingClientRect();
        const start = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
        const top = Math.max(0, clip.top, to.top) + 6;
        const bottom = Math.min(window.innerHeight, clip.bottom, to.bottom) - 6;
        const end = { x: to.left + to.width / 2, y: Math.min(bottom, Math.max(top, start.y)) };
        return {
          geometry: geometry(),
          start,
          end,
          sourceHit: source.contains(doc.elementFromPoint(start.x, start.y)),
          targetHit: top <= bottom && local.contains(doc.elementFromPoint(end.x, end.y)),
        };
      },
      finish() {
        for (const type of types) doc.removeEventListener(type, record);
        return { initial, end: geometry(), events };
      },
    };
  });
  try {
    await handle.scrollIntoViewIfNeeded();
    const points = await trace.evaluate((observer) => observer.points());
    evidence.geometry = points;
    expect(points.sourceHit, "起点命中远端把手").toBe(true);
    expect(points.targetHit, "释放点位于本机栏可见区域").toBe(true);
    await page.mouse.move(points.start.x, points.start.y);
    await page.mouse.down();
    try {
      const deltaX = points.end.x - points.start.x;
      const deltaY = points.end.y - points.start.y;
      const distance = Math.hypot(deltaX, deltaY);
      await page.mouse.move(points.start.x + (8 * deltaX) / distance, points.start.y + (8 * deltaY) / distance);
      await page.mouse.move(points.end.x, points.end.y, { steps: 12 });
    } finally {
      await page.mouse.up();
    }
  } finally {
    evidence.events = await trace.evaluate((observer) => observer.finish()).catch(() => null);
    await trace.dispose();
  }
}

test("H7.1–2 批量目录逐项确认，拖放保留内容并阻止链接逃逸", async ({ browserName: _browserName }, testInfo) => {
  test.setTimeout(90_000);
  const password = randomUUID();
  const first = await startFakeSsh({ password });
  const second = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const finishCalls = observeBatchCalls(fixture.page);
  const pointer: Parameters<typeof dragFileBatch>[2] = {};
  const queue: Partial<Record<"before" | "after", unknown>> = {};
  async function readQueue(phase: "before" | "after") {
    try {
      const result = await sshCall<TransferQueue>(fixture.page, "ssh.transfers.list");
      if (!result.ok) throw new Error(result.error?.code ?? "ssh.transfers.list failed");
      queue[phase] = result.data.batches.map(({ batchId, source, target, state }) => ({
        batchId,
        source: {
          kind: source.kind,
          path: source.path,
          fileSessionId: source.kind === "remote" ? source.fileSessionId : undefined,
        },
        target: {
          kind: target.kind,
          path: target.path,
          fileSessionId: target.kind === "remote" ? target.fileSessionId : undefined,
        },
        state,
      }));
      return result.data.batches;
    } catch (error) {
      queue[phase] = { unavailable: String(error) };
      return undefined;
    }
  }
  try {
    const { page, app, vault } = fixture;
    const localRoot = path.join(vault, "selected-root");
    const outside = path.join(vault, "outside-batch");
    mkdirSync(path.join(localRoot, "tree", "nested"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(path.join(localRoot, "tree", "ok.txt"), "目录中的新内容");
    writeFileSync(path.join(localRoot, "tree", "same.txt"), "不能覆盖的源内容");
    writeFileSync(path.join(localRoot, "tree", "nested", "excluded.txt"), "随父目录跳过");
    writeFileSync(path.join(localRoot, "extra.txt"), "同批独立文件");
    writeFileSync(path.join(outside, "outside.txt"), "不得遍历");
    symlinkSync(outside, path.join(localRoot, "tree", "escape"), "junction");
    first.fs.dirs.add("/home/test/tree");
    first.fs.dirs.add("/home/test/tree/nested");
    first.fs.dirs.add("/home/test/pull");
    first.fs.dirs.add("/home/test/pull/sub");
    first.fs.files.set("/home/test/tree/same.txt", Buffer.from("远端原文件"));
    first.fs.files.set("/home/test/tree/nested/keep.txt", Buffer.from("远端子目录原件"));
    first.fs.files.set("/home/test/pull/sub/pulled.txt", Buffer.from("从回环 SFTP 下载"));
    first.fs.links.set("/home/test/pull/remote-link", "/home/test/tree");
    await app.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = (async (ownerOrOptions, options) => {
        const props = options ?? ownerOrOptions;
        if (!("properties" in props) || !props.properties?.includes("openDirectory"))
          return { canceled: true, filePaths: [] };
        return { canceled: false, filePaths: [directory] };
      }) as typeof dialog.showOpenDialog;
    }, localRoot);
    await openWorkspace(page);
    const a = await configureLoopback(page, "批量甲", first.port, password);
    const b = await configureLoopback(page, "批量乙", second.port, password);
    expect(
      (
        await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
          name: "批量目录组",
          layout: { kind: "tabs" },
          panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
        })
      ).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /批量目录组.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    async function openSource() {
      await run.getByRole("button", { name: "信任并连接" }).click();
      await run.getByRole("button", { name: "分栏文件" }).click();
      await fileMore(run.getByTestId("files-panel"), "打开独立双栏");
      return (await page
        .getByTestId("ssh-independent-files")
        .filter({ visible: true })
        .getAttribute("data-file-session-id"))!;
    }
    const sourceId = await openSource();
    const local = page.getByRole("region", { name: "本机文件", exact: true });
    await local.getByRole("button", { name: "选择本机目录" }).click();
    await local.getByRole("checkbox", { name: "选择 tree", exact: true }).check();
    await local.getByRole("checkbox", { name: "选择 extra.txt", exact: true }).check();
    await local.getByRole("button", { name: "上传所选项目" }).click();
    await expect(page.getByText("已加入传输中心，目录和文件分别核对")).toBeVisible();
    const center = page.getByRole("button", { name: "传输中心", exact: true });
    await center.click();
    const all = page.getByTestId("ssh-transfer-row");
    const rootRow = all.filter({ hasText: /目录 · tree → tree/ });
    const nestedRow = all.filter({ hasText: /目录 · nested → nested/ });
    const fileRow = all.filter({ hasText: /same\.txt → same\.txt/ });
    await rootRow.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("dialog", { name: "已存在同名目录" }).getByRole("button", { name: "合并此目录" }).click();
    await nestedRow.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("dialog", { name: "已存在同名目录" }).getByRole("button", { name: "保留原目录" }).click();
    await fileRow.getByRole("button", { name: "处理冲突" }).click();
    await page.getByRole("dialog", { name: "已存在同名文件" }).getByRole("button", { name: "保留原文件" }).click();
    await expect(page.getByTestId("ssh-transfer-batch").first()).toHaveAttribute("data-state", "partial");
    await expect(all.filter({ hasText: "escape" })).toContainText("未遍历链接");
    expect(first.fs.files.get("/home/test/tree/ok.txt")?.toString()).toBe("目录中的新内容");
    expect(first.fs.files.get("/home/test/extra.txt")?.toString()).toBe("同批独立文件");
    expect(first.fs.files.get("/home/test/tree/same.txt")?.toString()).toBe("远端原文件");
    expect(first.fs.files.get("/home/test/tree/nested/keep.txt")?.toString()).toBe("远端子目录原件");
    expect(first.fs.files.has("/home/test/tree/nested/excluded.txt")).toBe(false);
    expect(first.fs.files.has("/home/test/tree/escape/outside.txt")).toBe(false);

    await closeTransferCenter(page);
    await page.getByRole("tab", { name: /^文件 · 批量甲/ }).click();
    const pull = page
      .getByTestId("ssh-independent-files")
      .filter({ visible: true })
      .getByTestId("files-panel")
      .getByTestId("files-row")
      .filter({ has: page.getByRole("checkbox", { name: "选择 pull", exact: true }) });
    const handle = pull.getByTestId("ssh-file-drag-handle");
    await expect(handle).toHaveAttribute("data-drag-enabled", "true");
    await expect(local).toHaveAttribute("data-file-batch-ready", "true");
    const before = await readQueue("before");
    expect(before, "拖动前传输队列可读").toBeDefined();
    let after: TransferBatch[] | undefined;
    let download: { ok: boolean; data: TransferBatch; error?: { message: string } };
    try {
      const [response] = await Promise.all([
        page.waitForResponse(
          (response) => {
            const input = batchCallInput(response.request());
            return input?.source.kind === "remote" && input.target.kind === "local";
          },
          { timeout: 10_000 },
        ),
        dragFileBatch(page, handle, pointer),
      ]);
      download = await response.json();
    } finally {
      after = await readQueue("after");
    }
    expect(download.ok, download.error?.message).toBe(true);
    expect(download.data.source).toMatchObject({ kind: "remote", fileSessionId: sourceId, path: "/home/test" });
    expect(download.data.target).toMatchObject({ kind: "local", path: localRoot });
    const priorIds = new Set(before?.map(({ batchId }) => batchId));
    expect(
      after?.filter(({ batchId }) => !priorIds.has(batchId)),
      "真实拖放恰好新增一个批次",
    ).toMatchObject([
      {
        batchId: download.data.batchId,
        source: { kind: "remote", fileSessionId: sourceId, path: "/home/test" },
        target: { kind: "local", path: localRoot },
      },
    ]);
    await center.click();
    const batchId = page.locator(`[data-batch-id="${download.data.batchId}"]`);
    const downloaded = page.getByTestId("ssh-transfer-batch").and(batchId);
    await expect(downloaded).toHaveAttribute("data-state", "partial");
    await expect(downloaded.getByRole("button", { name: "pulled.txt · 已完成", exact: true })).toBeVisible();
    const skippedLink = all.and(batchId).filter({ hasText: /pull\/remote-link · .*未遍历链接/ });
    await expect(skippedLink).toHaveAttribute("data-state", "failed");
    expect(lstatSync(path.join(localRoot, "pull", "remote-link"), { throwIfNoEntry: false })).toBeUndefined();
    expect(readFileSync(path.join(localRoot, "pull", "sub", "pulled.txt")).toString()).toBe("从回环 SFTP 下载");

    await closeTransferCenter(page);
    await showRun(page, /批量目录组.*代次 1/);
    await run.getByRole("tab", { name: "批量乙", exact: true }).click();
    const targetId = await openSource();
    const cross = await sshCall<TransferBatch>(page, "ssh.transfers.startBatch", {
      source: { kind: "remote", fileSessionId: sourceId, path: "/home/test/pull" },
      target: { kind: "remote", fileSessionId: targetId, path: "/home/test" },
      names: ["sub"],
    });
    expect(cross.ok, cross.error?.message).toBe(true);
    await center.click();
    await expect(
      page.getByTestId("ssh-transfer-batch").and(page.locator(`[data-batch-id="${cross.data.batchId}"]`)),
    ).toHaveAttribute("data-state", "completed");
    expect(second.fs.files.get("/home/test/sub/pulled.txt")?.toString()).toBe("从回环 SFTP 下载");
  } finally {
    try {
      await testInfo.attach("h7-file-batch-drag", {
        body: JSON.stringify({ calls: await finishCalls(), queue, pointer }, null, 2),
        contentType: "application/json",
      });
    } finally {
      await fixture.close();
      await Promise.all([first.close(), second.close()]);
    }
  }
});

test("H7.3 ZIP 探测报告本机支持状态，支持时验证原设备的归档内容和错误", async () => {
  test.setTimeout(90_000);
  const password = randomUUID();
  const archiveHost = await startFakeSsh({ password });
  const noSftp = await startFakeSsh({ password, noSftp: true });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page, app, vault } = fixture;
    const localRoot = path.join(vault, "native-archive");
    mkdirSync(path.join(localRoot, "local-docs"), { recursive: true });
    writeFileSync(path.join(localRoot, "local-docs", "local.txt"), "本机 ZIP 成员");
    await app.evaluate(({ dialog }, directory) => {
      dialog.showOpenDialog = (async () => ({
        canceled: false,
        filePaths: [directory],
      })) as typeof dialog.showOpenDialog;
    }, localRoot);
    const body = Buffer.from("绑定回环 SFTP 的归档内容");
    const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
    const file = "/home/test/docs/子目录/正文.txt";
    const stamp = 1_700_000_124;
    archiveHost.fs.dirs.add("/home/test/docs");
    archiveHost.fs.dirs.add("/home/test/docs/子目录");
    archiveHost.fs.files.set(file, body);
    archiveHost.fs.timestamps.set(file, stamp);
    archiveHost.fs.files.set("/home/test/broken.zip", Buffer.from("invalid zip"));
    await openWorkspace(page);
    const a = await configureLoopback(page, "归档甲", archiveHost.port, password);
    const b = await configureLoopback(page, "无 SFTP 乙", noSftp.port, password);
    expect(
      (
        await sshCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
          name: "归档能力双端",
          layout: { kind: "tabs" },
          panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
        })
      ).ok,
    ).toBe(true);
    await page.getByRole("button", { name: /归档能力双端.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const panel = page.getByTestId("ssh-independent-files").filter({ visible: true });
    async function openBoundFiles() {
      await run.getByRole("button", { name: "信任并连接" }).click();
      await run.getByRole("button", { name: "分栏文件" }).click();
      await fileMore(run.getByTestId("files-panel"), "打开独立双栏");
      return (await panel.getAttribute("data-file-session-id"))!;
    }
    const id = await openBoundFiles();
    await fileMore(panel.getByTestId("files-panel"), "远端 ZIP 归档…");
    const remote = panel.getByRole("region", { name: "远端归档能力" });
    const probe = await sshCall<ArchiveSupport>(page, "ssh.archives.support", { fileSessionId: id });
    expect(probe.ok).toBe(true);
    if (!probe.data.local.zip) {
      await expect(remote.getByRole("status")).toHaveText("ZIP 不可用 · 依赖的本机 ZIP 后端不可用");
      await expect(remote).toContainText("TAR、TGZ 和 7z");
      await remote.getByLabel("归档项目", { exact: true }).selectOption("docs");
      await expect(remote.getByRole("button", { name: "生成 ZIP" })).toBeDisabled();
      expect(archiveHost.fs.files.get(file)).toEqual(body);
      expect(archiveHost.fs.files.has("/home/test/docs.zip")).toBe(false);
      const local = panel.getByRole("region", { name: "本机文件", exact: true });
      await page
        .getByRole("dialog", { name: "远端 ZIP 归档" })
        .getByRole("button", { name: "关闭", exact: true })
        .click();
      await local.getByRole("button", { name: "选择本机目录" }).click();
      await local.getByRole("button", { name: "本机 ZIP 归档", exact: true }).click();
      await expect(local.getByRole("region", { name: "本机归档能力" }).getByRole("status")).toHaveText(
        `ZIP 不可用 · ${probe.data.local.reason}`,
      );
      return;
    }
    await expect(remote).toContainText("ZIP 可用");
    await expect(remote).toContainText("TAR、TGZ 和 7z");
    await remote.getByLabel("归档项目", { exact: true }).selectOption("docs");
    await remote.getByRole("button", { name: "生成 ZIP" }).click();
    await page
      .getByRole("dialog", { name: "生成 ZIP 归档" })
      .getByRole("button", { name: "确认", exact: true })
      .click();
    const result = remote.getByTestId("ssh-archive-result");
    await expect(result).toContainText("docs/子目录/正文.txt", { timeout: 20_000 });
    await expect(result).toContainText(digest(body));
    const zip = archiveHost.fs.files.get("/home/test/docs.zip");
    expect(zip?.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    await expect(result).toContainText(digest(zip!));

    await remote.getByLabel("归档项目", { exact: true }).selectOption("docs.zip");
    await remote.getByRole("button", { name: "查看 ZIP 清单" }).click();
    await expect(result).toContainText(digest(body));
    await expect(result).toContainText(digest(zip!));
    await remote.getByRole("button", { name: "解压至新目录" }).click();
    const unpack = page.getByRole("dialog", { name: "解压 ZIP 到新目录" });
    await unpack.getByLabel("新目录名称").fill("unpacked");
    await unpack.getByRole("button", { name: "确认", exact: true }).click();
    await expect(result).toContainText("已解压至 /home/test/unpacked");
    const restored = "/home/test/unpacked/docs/子目录/正文.txt";
    expect(archiveHost.fs.files.get(restored)).toEqual(body);
    expect(archiveHost.fs.timestamps.get(restored)).toBe(stamp);
    const req = {
      directory: { kind: "remote", fileSessionId: id, path: "/home/test" },
      name: "docs.zip",
      operation: "extract",
      output: "unpacked",
    };
    expect((await sshCall(page, "ssh.archives.run", req)).ok).toBe(false);
    expect(archiveHost.fs.files.get(restored)).toEqual(body);
    await remote.getByLabel("归档项目", { exact: true }).selectOption("broken.zip");
    await remote.getByRole("button", { name: "查看 ZIP 清单" }).click();
    await expect(remote.getByRole("alert")).toContainText("ZIP 损坏");
    expect([...archiveHost.fs.dirs, ...archiveHost.fs.files.keys()].some((name) => name.includes(".huhu-zip-"))).toBe(
      false,
    );

    await page
      .getByRole("dialog", { name: "远端 ZIP 归档" })
      .getByRole("button", { name: "关闭", exact: true })
      .click();
    const local = panel.getByRole("region", { name: "本机文件", exact: true });
    await local.getByRole("button", { name: "选择本机目录" }).click();
    await local.getByRole("button", { name: "本机 ZIP 归档", exact: true }).click();
    const localTools = local.getByRole("region", { name: "本机归档能力" });
    await expect(localTools).toContainText("系统选择器支持单文件或目录");
    const localEndpoint = { kind: "local", path: localRoot };
    const made = await sshCall<ArchiveResult>(page, "ssh.archives.run", {
      directory: localEndpoint,
      localFileSessionId: id,
      name: "local-docs",
      operation: "compress",
      output: "local.zip",
    });
    expect(made.ok, made.error?.message).toBe(true);
    expect(digest(readFileSync(path.join(localRoot, "local.zip")))).toBe(made.data.archiveSha256);
    const extracted = await sshCall<ArchiveResult>(page, "ssh.archives.run", {
      directory: localEndpoint,
      localFileSessionId: id,
      name: "local.zip",
      operation: "extract",
      output: "restored",
    });
    expect(extracted.ok, extracted.error?.message).toBe(true);
    expect(extracted.data.entries.find(({ name }) => name === "local-docs/local.txt")?.sha256).toBe(
      digest(Buffer.from("本机 ZIP 成员")),
    );
    expect(readFileSync(path.join(localRoot, "restored", "local-docs", "local.txt"), "utf8")).toBe("本机 ZIP 成员");

    await page
      .getByRole("dialog", { name: "本机 ZIP 归档" })
      .getByRole("button", { name: "关闭", exact: true })
      .click();
    await showRun(page, /归档能力双端.*代次 1/);
    await run.getByRole("tab", { name: "无 SFTP 乙", exact: true }).click();
    const idB = await openBoundFiles();
    const support = await sshCall<ArchiveSupport>(page, "ssh.archives.support", { fileSessionId: idB });
    expect(support.data.local.zip).toBe(true);
    expect(support.data.remote).toMatchObject({ zip: false, reason: expect.stringContaining("没有开启 SFTP") });
    await fileMore(panel.getByTestId("files-panel"), "远端 ZIP 归档…");
    const unsupported = panel.getByRole("region", { name: "远端归档能力" });
    await expect(unsupported.getByRole("status")).toContainText("ZIP 不可用");
    await expect(unsupported.getByRole("status")).toContainText("没有开启 SFTP");
    await expect(unsupported.getByRole("button", { name: "生成 ZIP" })).toBeDisabled();
  } finally {
    await fixture.close();
    await Promise.all([archiveHost.close(), noSftp.close()]);
  }
});
