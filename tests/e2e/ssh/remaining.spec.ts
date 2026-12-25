import { chromium, expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { openPosixTestPty } from "../../../plugins/ssh/test/shell-relay-fixture.js";
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Host } from "../../../plugins/ssh/src/ui/host-record.js";
import type { RecordingContent, RecordingSummary } from "../../../plugins/ssh/src/shared/recordings.js";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import type { WorkspaceRun } from "../../../plugins/ssh/src/shared/workspace.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import {
  browserBinary,
  desktopCall,
  fileMore,
  localWebLink,
  sshSetting,
  sshSidebar,
  shortcutPanel,
  sshTool,
} from "./workbench.js";

/** 本机布局偏好在对话框里编辑；改完关闭才能继续操作其后的分栏。 */
async function withPreferences(page: Page, run: Locator, edit: (dialog: Locator) => Promise<void>) {
  await run.getByRole("button", { name: "本机布局偏好…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "本机布局偏好" });
  await edit(dialog);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function openSsh(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
  await expect(page.getByTestId("ssh-module")).toBeVisible();
}

async function approve(page: Page, hostId: string) {
  let prompt: Extract<ConnectionStatus, { prompt: unknown }>["prompt"] | undefined;
  await expect
    .poll(async () => {
      const statuses = await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status");
      const status = statuses.find((entry) => entry.hostId === hostId);
      prompt = status?.state === "waiting" ? status.prompt : undefined;
      return Boolean(prompt);
    })
    .toBe(true);
  if (!prompt) throw new Error("回环夹具没有待答指纹");
  await desktopCall(page, "ssh.hostKey.decide", {
    attemptId: prompt.attemptId,
    promptId: prompt.promptId,
    hop: prompt.hop,
    accept: true,
    remember: true,
  });
}

function saveHost(page: Page, name: string, port: number, password: string) {
  return desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
    name,
    host: "127.0.0.1",
    port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    vaultPassphrase: "ssh-fixture-wrap",
    credentials: [{ action: "replace", purpose: "password", value: password }],
  });
}

test("H5.1 SSH Linux 真实分页器显示宽字符并还原原终端画面", async () => {
  test.skip(
    process.platform !== "linux" || !existsSync("/usr/bin/script") || !existsSync("/usr/bin/less"),
    "需要 Linux 的 script 与 less",
  );
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const password = randomUUID();
  const { page, vault } = fixture;
  writeFileSync(path.join(vault, "pager-fixture.txt"), "远端全屏宽字符\n" + "测试分页器内容\n".repeat(100));
  let ptyClosed: Promise<void> | undefined;
  const server = await startFakeSsh({
    password,
    onInteractiveShell(channel) {
      ptyClosed = openPosixTestPty(channel, vault);
    },
  });
  try {
    await openSsh(page);
    const { hostId } = await saveHost(page, "分页器夹具", server.port, password);
    await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "分页器终端",
      layout: { kind: "one" },
      panes: [{ hostId }],
    });
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /分页器终端.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接" }).click();
    const pane = run.getByTestId("ssh-workspace-run-pane");
    const terminal = pane.getByTestId("terminal-view");
    const rows = terminal.locator(".xterm-rows");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const sessionId = await pane.getAttribute("data-session-id");
    await terminal.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("printf 'origin-%s\\n' 42");
    await page.keyboard.press("Enter");
    await expect(rows).toContainText("origin-42");
    // The local script PTY doesn't receive SSH window-change messages. Keep less's
    // page smaller than the rendered pane so the initial line stays in view.
    await page.keyboard.type("stty rows 8 cols 60 && less pager-fixture.txt");
    await page.keyboard.press("Enter");
    await expect(rows).toContainText("远端全屏宽字符");
    await expect(rows).not.toContainText("origin-42");
    await page.keyboard.press("q");
    await expect(rows).toContainText("origin-42");
    await expect(rows).not.toContainText("远端全屏宽字符");
    await expect(pane).toHaveAttribute("data-session-id", sessionId!);
    expect(server.conns).toHaveLength(1);
  } finally {
    await fixture.close();
    await server.close();
    await ptyClosed;
  }
});

test("H4.3 原生窗口接管同一 SSH 终端并回放，启动失败保留原窗口输入", async () => {
  test.skip(process.platform !== "linux", "需要 Linux 桌面");
  test.setTimeout(65_000);
  const password = randomUUID();
  let keys = "";
  const server = await startFakeSsh({
    password,
    onShellInput: (text) => {
      keys += text;
    },
  });
  try {
    const fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { app, page } = fixture;
    try {
      await openSsh(page);
      const { hostId } = await saveHost(page, "换窗终端", server.port, password);
      await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
        name: "换窗工作区",
        layout: { kind: "one" },
        panes: [{ hostId }],
      });
      await sshTool(page, "工作区模板");
      await page.getByRole("button", { name: /换窗工作区.*代次 1/ }).click();
      const run = page.getByTestId("ssh-workspace-run");
      await run.getByRole("button", { name: "信任并连接", exact: true }).click();
      const pane = run.getByTestId("ssh-workspace-run-pane");
      const terminal = pane.getByTestId("terminal-view");
      const move = pane.getByRole("button", { name: "将终端移至新窗口", exact: true });
      await expect(terminal.locator(".xterm-rows")).toContainText("welcome");
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("handoff-history");
      await expect(terminal.locator(".xterm-rows")).toContainText("handoff-history");

      const [destination] = await Promise.all([app.waitForEvent("window"), move.click()]);
      const view = destination.getByTestId("ssh-terminal-window");
      const shellId = await pane.getAttribute("data-session-id");
      await expect(view).toHaveAttribute("data-shell-id", shellId!);
      await expect(terminal.getByTestId("terminal-observer")).toBeVisible();
      await expect(view.getByTestId("terminal-view")).not.toHaveAttribute("inert");
      await expect(view.locator(".xterm-rows")).toContainText("handoff-history");
      await expect(view.locator(".xterm-helper-textarea")).toBeFocused();
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("blocked-source");
      await view.locator(".xterm-helper-textarea").focus();
      await destination.keyboard.insertText("destination-control");
      await expect.poll(() => keys).toBe("handoff-historydestination-control");
      await destination.close();
      await expect(terminal.getByTestId("terminal-observer")).toHaveCount(0);

      await page.context().routeWebSocket(
        (url) => url.pathname.endsWith(`/${shellId}`) && url.searchParams.get("mode") === "observe",
        (socket) => socket.close(),
      );
      await move.click();
      await expect(pane.getByRole("alert")).toContainText("原窗口仍可使用", { timeout: 18_000 });
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("source-retained");
      await expect.poll(() => keys).toBe("handoff-historydestination-controlsource-retained");
      await expect(pane).toHaveAttribute("data-session-id", shellId!);
      expect(server.conns).toHaveLength(1);
    } finally {
      await fixture.close();
    }
  } finally {
    await server.close();
  }
});

test("SSH 密钥库生成公开摘要，草稿测试可达后由字段修改清除", async () => {
  const password = randomUUID();
  const server = await startFakeSsh({ password });
  const app = await openApp({}, withPluginChoices({ ssh: true }));
  const { page } = app;
  try {
    await openSsh(page);
    await sshSetting(page, "密钥");
    await page.getByRole("button", { name: "生成 Ed25519" }).click();
    const generation = page.getByRole("dialog", { name: "生成 Ed25519 密钥" });
    await generation.getByLabel("名称").fill("合成密钥");
    await generation.getByRole("button", { name: "保存密钥" }).click();
    await expect(generation).toBeHidden();
    await expect(page.getByText(/ssh-ed25519 SHA256:/)).toBeVisible();
    await page.getByRole("button", { name: "返回主机" }).click();

    await (await sshSidebar(page)).getByRole("button", { name: "新建主机", exact: true }).click();
    const dialog = page.getByTestId("ssh-host-dialog");
    await dialog.getByLabel("主机名或 IP").fill("127.0.0.1");
    await dialog.getByLabel("端口", { exact: true }).fill(String(server.port));
    await dialog.getByLabel("用户名").fill("fixture");
    await dialog.getByLabel("密码", { exact: true }).fill(password);
    await dialog.getByRole("button", { name: "测试", exact: true }).click();
    await expect(dialog.getByRole("status")).toContainText("127.0.0.1 · 可达，正式连接时核对指纹");
    await dialog.getByLabel("用户名").fill("edited");
    await expect(dialog.getByRole("status")).toContainText("测试结果已过期");
    expect(await desktopCall(page, "ssh.hosts.list")).toEqual([]);
    expect(await desktopCall(page, "ssh.shells.list")).toEqual([]);
    expect(await desktopCall(page, "ssh.connections.status")).toEqual([]);
  } finally {
    await app.close();
    await server.close();
  }
});

test("H4.3 整工作区换窗和移回保留布局、全部分栏与焦点，目标分栏失败时保持原窗口", async () => {
  test.skip(process.platform !== "linux", "需要 Linux 桌面");
  test.setTimeout(65_000);
  const password = randomUUID();
  const keys: string[][] = [[], []];
  const left = await startFakeSsh({ password, onShellInput: (text) => keys[0]!.push(text) });
  const right = await startFakeSsh({ password, onShellInput: (text) => keys[1]!.push(text) });
  try {
    const fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { app, page } = fixture;
    try {
      await openSsh(page);
      const a = await saveHost(page, "迁移左栏", left.port, password);
      const b = await saveHost(page, "迁移右栏", right.port, password);
      const started = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
        name: "整组迁移",
        layout: { kind: "two" },
        panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
      });
      await approve(page, a.hostId);
      await approve(page, b.hostId);
      await sshTool(page, "工作区模板");
      await page.getByRole("button", { name: /整组迁移/ }).click();
      const source = page.getByTestId("ssh-workspace-run");
      // 「将工作区移至新窗口」在分栏操作菜单里：先打开菜单再点选；Esc 收起后焦点回到触发器，不占用终端输入。
      const paneMenu = source.getByRole("button", { name: "分栏操作", exact: true });
      const move = page
        .getByRole("menu", { name: "分栏操作", exact: true })
        .getByRole("menuitem", { name: "将工作区移至新窗口" });
      const openMove = async () => {
        await paneMenu.click();
        await move.click();
      };
      const expectMovable = async () => {
        await paneMenu.click();
        await expect(move).toBeEnabled();
        await page.keyboard.press("Escape");
        await expect(move).toBeHidden();
      };
      await expectMovable();
      const original = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
        ({ id }) => id === started.id,
      )!;
      const sourcePanes = source.getByTestId("ssh-workspace-run-pane");
      for (const [index, text] of ["left-history", "right-history"].entries()) {
        await sourcePanes.nth(index).locator(".xterm-helper-textarea").focus();
        await page.keyboard.insertText(text);
        await expect(sourcePanes.nth(index).locator(".xterm-rows")).toContainText(text);
      }
      const [destination] = await Promise.all([app.waitForEvent("window"), openMove()]);
      const moved = destination.getByTestId("ssh-workspace-window");
      await expect(moved).toHaveAttribute("data-layout-revision", original.layoutRevision ?? original.id);
      await expect(source.getByText("工作区已移至新窗口。关闭该窗口可移回。")).toBeVisible();
      const movedPanes = moved.getByTestId("ssh-workspace-run-pane");
      for (const [index, pane] of original.panes.entries()) {
        await expect(movedPanes.nth(index)).toHaveAttribute("data-pane-id", pane.paneId);
        await expect(movedPanes.nth(index)).toHaveAttribute("data-session-id", pane.sessionId!);
        await expect(movedPanes.nth(index).getByTestId("terminal-view")).not.toHaveAttribute("inert");
        await expect(movedPanes.nth(index).locator(".xterm-rows")).toContainText(
          index === 0 ? "left-history" : "right-history",
        );
      }
      await expect(movedPanes.last().locator(".xterm-helper-textarea")).toBeFocused();
      await destination.keyboard.insertText("moved-right");
      await movedPanes.first().locator(".xterm-helper-textarea").focus();
      await destination.keyboard.insertText("moved-left");
      await moved.getByRole("button", { name: "将工作区移回" }).click();
      await expect(sourcePanes.first().locator(".xterm-helper-textarea")).toBeFocused();
      await page.keyboard.insertText("restored-left");
      await expect
        .poll(() => keys.map((chunks) => chunks.join("")))
        .toEqual(["left-historymoved-leftrestored-left", "right-historymoved-right"]);
      await expectMovable();

      const failedShell = original.panes[1]!.sessionId!;
      await page.context().routeWebSocket(
        (url) => url.pathname.endsWith(`/${failedShell}`) && url.searchParams.get("mode") === "observe",
        (socket) => socket.close(),
      );
      await openMove();
      await expect(source.getByRole("alert")).toContainText("原窗口仍可使用", { timeout: 18_000 });
      await sourcePanes.last().locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("source-right");
      await expect.poll(() => keys[1]!.join("")).toBe("right-historymoved-rightsource-right");
      const current = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
        ({ id }) => id === started.id,
      )!;
      expect(current).toEqual(original);
      expect(left.conns).toHaveLength(1);
      expect(right.conns).toHaveLength(1);
    } finally {
      await fixture.close();
    }
  } finally {
    await left.close();
    await right.close();
  }
});

test("交换、最大化和关闭 SSH 分栏时，其他分栏保留原会话", async () => {
  const password = randomUUID();
  const leftInput: string[] = [];
  const rightInput: string[] = [];
  const left = await startFakeSsh({ password, onShellInput: (chunk) => leftInput.push(chunk) });
  const right = await startFakeSsh({ password, onShellInput: (chunk) => rightInput.push(chunk) });
  const app = await openApp({}, withPluginChoices({ ssh: true }));
  const { page } = app;
  try {
    await openSsh(page);
    const a = await saveHost(page, "左侧夹具", left.port, password);
    const b = await saveHost(page, "右侧夹具", right.port, password);
    const started = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "分栏验收",
      layout: { kind: "two" },
      panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
    });
    await approve(page, a.hostId);
    await approve(page, b.hostId);
    await expect
      .poll(async () =>
        (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list"))[0]?.panes.map((pane) => pane.phase),
      )
      .toEqual(["ready", "ready"]);
    const original = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list"))[0]!;
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /分栏验收/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await expect(run).toHaveAttribute("data-run-id", started.id);
    const panes = run.getByTestId("ssh-workspace-run-pane");
    await expect(panes.first()).toHaveAttribute("data-session-id", original.panes[0]!.sessionId!);
    await test.step("快捷文本只送到有输入控制的选中分栏，回车由用户单独确认", async () => {
      const actions = await shortcutPanel(run);
      const leftTarget = actions.getByRole("checkbox", { name: /左侧夹具/ });
      await leftTarget.check();
      const shortcut = actions.getByRole("textbox", { name: "快捷文本" });
      const preview = actions.getByRole("button", { name: "预览", exact: true });
      await shortcut.fill("fixture-insert-only");
      await preview.click();
      expect(leftInput.join("")).not.toContain("fixture-insert-only");
      await actions.getByRole("button", { name: "插入", exact: true }).click();
      await expect.poll(() => leftInput.join("")).toContain("fixture-insert-only");
      expect(leftInput.join("")).not.toContain("fixture-insert-only\r");
      expect(rightInput.join("")).not.toContain("fixture-insert-only");

      await shortcut.fill("fixture-send-enter");
      await preview.click();
      await actions.getByRole("button", { name: "发送并回车", exact: true }).click();
      await expect.poll(() => leftInput.join("")).toContain("fixture-send-enter\r");
      expect(rightInput.join("")).not.toContain("fixture-send-enter");

      await page.keyboard.press("Escape");
      await expect(actions).toBeHidden();
      await panes.first().getByRole("button", { name: "锁定输入", exact: true }).click();
      await shortcutPanel(run);
      await expect(leftTarget).toBeDisabled();
      await page.keyboard.press("Escape");
      await panes.first().getByRole("button", { name: "解除输入锁定", exact: true }).click();
      await shortcutPanel(run);
      await expect(leftTarget).toBeEnabled();
      await page.keyboard.press("Escape");
    });
    await run.getByRole("button", { name: "分栏操作", exact: true }).click();
    await page
      .getByRole("menu", { name: "分栏操作", exact: true })
      .getByRole("menuitem", { name: "与后一分栏交换", exact: true })
      .click();
    await expect(panes.first()).toHaveAttribute("data-session-id", original.panes[1]!.sessionId!);
    await expect(panes.last()).toHaveAttribute("data-session-id", original.panes[0]!.sessionId!);
    await run.getByRole("button", { name: "最大化活动分栏" }).click();
    await expect(panes.first()).toBeHidden();
    await expect(panes.last()).toBeVisible();
    await run.getByRole("button", { name: "还原分栏" }).click();
    await run.getByRole("button", { name: "分栏操作", exact: true }).click();
    await page
      .getByRole("menu", { name: "分栏操作", exact: true })
      .getByRole("menuitem", { name: "关闭活动分栏", exact: true })
      .click();
    await expect(run.getByTestId("ssh-workspace-run-pane")).toHaveCount(1);
    await expect(run.getByTestId("ssh-workspace-run-pane")).toHaveAttribute(
      "data-session-id",
      original.panes[1]!.sessionId!,
    );
    expect([left.conns.length, right.conns.length]).toEqual([1, 1]);
  } finally {
    await app.close();
    await left.close();
    await right.close();
  }
});

test("H5.3 回放已停止的录制，可暂停并按时间定位，切换 Shell 保持隔离", async () => {
  const password = randomUUID();
  const leftInput: string[] = [];
  const rightInput: string[] = [];
  const left = await startFakeSsh({ password, onShellInput: (text) => leftInput.push(text) });
  const right = await startFakeSsh({ password, onShellInput: (text) => rightInput.push(text) });
  const app = await openApp({}, withPluginChoices({ ssh: true }));
  const { page } = app;
  let clockInstalled = false;
  try {
    await openSsh(page);
    const a = await saveHost(page, "录制甲", left.port, password);
    const b = await saveHost(page, "录制乙", right.port, password);
    await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "会话录制夹具",
      layout: { kind: "two" },
      panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
    });
    await approve(page, a.hostId);
    await approve(page, b.hostId);
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /会话录制夹具/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    const panes = run.getByTestId("ssh-workspace-run-pane");
    await expect(panes.first()).toHaveAttribute("data-phase", "ready");
    await expect(panes.last()).toHaveAttribute("data-phase", "ready");
    const leftShell = (await panes.first().getAttribute("data-session-id"))!;
    const rightShell = (await panes.last().getAttribute("data-session-id"))!;
    const recordings = (shellId: string) => desktopCall<RecordingSummary[]>(page, "ssh.recordings.list", { shellId });
    const read = (id: string) => desktopCall<RecordingContent>(page, "ssh.recordings.read", { id });
    const send = async (target: string, text: string) => {
      const actions = await shortcutPanel(run);
      const destinations = actions.getByRole("checkbox", { name: /录制[甲乙]/ });
      for (const destination of await destinations.all()) await destination.uncheck();
      await actions.getByRole("checkbox", { name: new RegExp(target) }).check();
      await actions.getByRole("textbox", { name: "快捷文本" }).fill(text);
      await actions.getByRole("button", { name: "预览", exact: true }).click();
      await actions.getByRole("button", { name: "发送并回车", exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(actions).toBeHidden();
    };

    await send("录制甲", "录制前");
    await expect.poll(() => leftInput.join("")).toContain("录制前");
    expect(await recordings(leftShell)).toEqual([]);
    await panes.first().getByRole("button", { name: "开始录制", exact: true }).click();
    await expect(panes.first().getByRole("button", { name: "停止录制", exact: true })).toBeVisible();
    const leftRecording = (await recordings(leftShell))[0]?.id;
    if (!leftRecording) throw new Error("录制甲未启动");
    await send("录制甲", "第一段🙂");
    await expect.poll(async () => (await read(leftRecording)).text).toContain("第一段🙂");
    // Separate the output times by more than one renderer timer tick.
    await delay(200);
    await send("录制甲", "第二段<b>文本</b> https://example.invalid/fixture");
    await expect.poll(async () => (await read(leftRecording)).text).toContain("https://example.invalid/fixture");
    await panes.first().getByRole("button", { name: "停止录制", exact: true }).click();
    await expect.poll(async () => (await read(leftRecording)).summary.reason).toBe("stopped");
    await send("录制甲", "停止之后");
    await expect.poll(() => leftInput.join("")).toContain("停止之后");

    await panes.last().getByRole("button", { name: "开始录制", exact: true }).click();
    await expect(panes.last().getByRole("button", { name: "停止录制", exact: true })).toBeVisible();
    const rightRecording = (await recordings(rightShell))[0]?.id;
    if (!rightRecording) throw new Error("录制乙未启动");
    await send("录制乙", "乙侧独立输出");
    await expect.poll(async () => (await read(rightRecording)).text).toContain("乙侧独立输出");
    await panes.last().getByRole("button", { name: "停止录制", exact: true }).click();
    await expect.poll(async () => (await read(rightRecording)).summary.reason).toBe("stopped");
    const leftContent = await read(leftRecording);
    const firstAt = leftContent.timeline?.checkpoints.find(({ end }) =>
      leftContent.text.slice(0, end).includes("第一段🙂"),
    )?.atMs;
    if (firstAt === undefined || !leftContent.timeline) throw new Error("录制甲缺少完整的时间轴");
    const inputsBeforePlayback = [leftInput.join(""), rightInput.join("")];

    await page.getByTestId("ssh-workspace-library").getByRole("button", { name: "主机", exact: true }).click();
    await sshSetting(page, "会话日志");
    const sessions = page.getByRole("combobox", { name: "Shell 会话" });
    await sessions.selectOption(leftShell);
    await page.getByRole("button", { name: /已停止/ }).click();
    const output = page.locator(".ssh-recording-text");
    await expect(output).toContainText("第二段<b>文本</b>");
    await expect(output.locator("b")).toHaveCount(0);
    await expect(output).not.toContainText(/录制前|停止之后|乙侧独立输出/);
    await expect(page.getByRole("link", { name: "https://example.invalid/fixture" })).toBeVisible();
    await page.getByRole("textbox", { name: "在此录制内查找…" }).fill("第二段");
    await expect(output.locator("mark")).toHaveText("第二段");

    const slider = page.getByRole("slider", { name: "回放进度" });
    const play = page.getByRole("button", { name: "播放录制", exact: true });
    const pause = page.getByRole("button", { name: "暂停回放", exact: true });
    await slider.press("Home");
    await expect(output).toBeEmpty();
    const clockStart = new Date();
    await page.clock.install({ time: clockStart });
    clockInstalled = true;
    await page.clock.pauseAt(new Date(clockStart.getTime() + 10_000));
    await play.click();
    await page.clock.runFor(Math.ceil(firstAt / 50) * 50);
    await expect(output).toContainText("第一段🙂");
    await expect(output).not.toContainText("第二段");
    await pause.click();
    const pausedAt = await slider.inputValue();
    await page.clock.runFor(leftContent.timeline.durationMs);
    await expect(slider).toHaveValue(pausedAt);
    await play.click();
    await page.clock.runFor(leftContent.timeline.durationMs + 50);
    await expect(slider).toHaveValue(String(leftContent.timeline.durationMs));
    await expect(output).toContainText("第二段");
    await slider.press("Home");
    await expect(output).toBeEmpty();
    await slider.press("End");
    await expect(output).toContainText("第二段");

    await play.click();
    await sessions.selectOption(rightShell);
    await page.getByRole("button", { name: /已停止/ }).click();
    // The other recording loads asynchronously; advance the paused clock until its viewer exists.
    await expect(async () => {
      await page.clock.runFor(50);
      await expect(output).toBeAttached({ timeout: 250 });
    }).toPass();
    await page.clock.runFor(leftContent.timeline.durationMs + 50);
    await expect(output).toContainText("乙侧独立输出");
    await expect(output).not.toContainText("第一段🙂");
    await expect(page.getByRole("link", { name: "https://example.invalid/fixture" })).toHaveCount(0);
    expect([leftInput.join(""), rightInput.join("")]).toEqual(inputsBeforePlayback);
  } finally {
    if (clockInstalled && !page.isClosed()) await page.clock.resume();
    await app.close();
    await left.close();
    await right.close();
  }
});

test("H3.2 路由页批量关联、覆盖与启停，旧 Shell 保留原连接路径", async () => {
  const password = randomUUID();
  const jump = await startFakeSsh({ password });
  const target = await startFakeSsh({ password });
  const app = await openApp({}, withPluginChoices({ safe: true, ssh: true }));
  const { page } = app;
  try {
    await openSsh(page);
    const a = await saveHost(page, "批量目标甲", target.port, password);
    const b = await saveHost(page, "批量目标乙", target.port, password);
    const beforeJump = await saveHost(page, "跳板一", jump.port, password);
    const selectedJump = await saveHost(page, "跳板二", jump.port, password);
    const list = async () =>
      new Map((await desktopCall<Host[]>(page, "ssh.hosts.list")).map((entry) => [entry.id, entry]));
    const initial = await list();
    const aHost = initial.get(a.hostId)!;
    await desktopCall(page, "ssh.hosts.configure", {
      hostId: a.hostId,
      expectedRevision: aHost.revision,
      name: aHost.name,
      host: aHost.host,
      user: aHost.user,
      port: aHost.port,
      authKind: aHost.auth.kind,
      jumpHostIds: [beforeJump.hostId],
      credentials: [],
    });
    expect(await desktopCall(page, "safe.status")).toMatchObject({ initialized: false });

    await sshSetting(page, "分组管理");
    for (const name of ["批量目标甲", "批量目标乙"]) {
      await page.getByRole("checkbox", { name: `选择 ${name}`, exact: true }).check();
    }
    await page.getByRole("button", { name: "为所选关联跳板", exact: true }).click();
    const checkbox = (name: string) => page.getByRole("checkbox", { name, exact: true });
    const selectBatch = async () => {
      await checkbox("批量目标甲").check();
      await checkbox("批量目标乙").check();
    };
    await expect(checkbox("批量目标甲")).toBeChecked();
    await expect(checkbox("批量目标乙")).toBeChecked();
    const candidate = page.getByRole("combobox", { name: "批量跳板", exact: true });
    await expect(candidate.getByRole("option", { name: /批量目标乙.*自身/ })).toBeDisabled();
    await expect(page.getByRole("button", { name: "批量启用", exact: true })).toBeDisabled();
    const targetSearch = page.getByRole("textbox", { name: "筛选目标主机…" });
    await targetSearch.fill("目标甲");
    await expect(page.getByText("已选 2 台，其中 1 台在当前筛选范围外")).toBeVisible();
    await page.getByRole("textbox", { name: "搜索批量跳板…" }).fill("跳板二");
    await candidate.selectOption(selectedJump.hostId);
    await page.getByRole("button", { name: "批量关联", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "已更新 1 台，跳过 1 台" })).toBeVisible();
    await expect(page.getByRole("list", { name: "各目标的批量结果" })).toContainText("批量目标甲 · 已跳过（已有路由）");
    const first = await list();
    expect(first.get(a.hostId)?.jumpHostIds).toEqual([beforeJump.hostId]);
    expect(first.get(b.hostId)?.jumpHostIds).toEqual([selectedJump.hostId]);
    expect(first.get(beforeJump.hostId)).toEqual(initial.get(beforeJump.hostId));

    await targetSearch.clear();
    await selectBatch();
    await page.getByRole("checkbox", { name: "覆盖已有路由（默认跳过）" }).check();
    await page.getByRole("button", { name: "批量关联", exact: true }).click();
    await expect(page.getByRole("list", { name: "各目标的批量结果" })).toContainText(
      "批量目标乙 · 已跳过（直接跳板相同）",
    );
    await checkbox("按直接跳板分组").check();
    await expect(page.getByRole("heading", { name: "跳板二", exact: true })).toBeVisible();
    expect((await list()).get(a.hostId)).toMatchObject({
      jumpHostIds: [selectedJump.hostId],
      port: aHost.port,
      user: aHost.user,
      authState: { password: "configured" },
    });

    const connect = () => desktopCall(page, "ssh.connect", { hostId: a.hostId, background: true });
    const status = async () =>
      (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find(({ hostId }) => hostId === a.hostId);
    const connectedPath = async () => {
      const connection = await status();
      return connection?.state === "connected" ? connection.route?.map(({ id }) => id) : undefined;
    };
    await connect();
    await approve(page, a.hostId);
    await expect
      .poll(async () => {
        const connection = await status();
        return connection?.state === "waiting" ? connection.prompt.hop : undefined;
      })
      .toBe(1);
    await approve(page, a.hostId);
    await expect.poll(connectedPath).toEqual([selectedJump.hostId, a.hostId]);
    const shell = await desktopCall<{ id: string }>(page, "ssh.shells.open", { hostId: a.hostId });
    const connectionId = (await status())?.connectionId;

    await selectBatch();
    await page.getByRole("button", { name: "批量停用", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "已更新 2 台，跳过 0 台" })).toBeVisible();
    await expect(page.getByRole("list", { name: "各目标的批量结果" })).toContainText("批量目标乙 · 已更新");
    expect((await list()).get(a.hostId)).toMatchObject({ jumpHostIds: [selectedJump.hostId], routeDisabled: true });
    expect((await status())?.connectionId).toBe(connectionId);
    expect(await connectedPath()).toEqual([selectedJump.hostId, a.hostId]);
    expect(await desktopCall(page, "ssh.shells.list", { hostId: a.hostId })).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: shell.id, state: "running" })]),
    );
    await desktopCall(page, "ssh.disconnect", { hostId: a.hostId });
    await connect();
    await expect
      .poll(async () => {
        const direct = await status();
        return direct?.state === "waiting" ? direct.prompt : undefined;
      })
      .toMatchObject({ hop: 0, fingerprint: target.fingerprint });
    await approve(page, a.hostId);
    await expect.poll(connectedPath).toEqual([a.hostId]);

    await selectBatch();
    await page.getByRole("button", { name: "批量启用", exact: true }).click();
    await expect.poll(async () => (await list()).get(a.hostId)?.routeDisabled).toBeUndefined();
    await expect(page.getByRole("list", { name: "各目标的批量结果" })).toContainText("批量目标甲 · 已更新");
    expect(await connectedPath()).toEqual([a.hostId]);
    await desktopCall(page, "ssh.disconnect", { hostId: a.hostId });
    await connect();
    await expect.poll(connectedPath).toEqual([selectedJump.hostId, a.hostId]);
    await desktopCall(page, "ssh.disconnect", { hostId: a.hostId });
  } finally {
    await app.close();
    await target.close();
    await jump.close();
  }
});

test("H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组", async () => {
  const password = randomUUID();
  const inputs: string[] = [];
  const target = await startFakeSsh({ password, onShellInput: (chunk) => inputs.push(chunk) });
  const other = await startFakeSsh({ password, onShellInput: (chunk) => inputs.push(chunk) });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  const { page } = fixture;
  const attachments = new Map<string, number>();
  page.on("websocket", (socket) => {
    const path = new URL(socket.url()).pathname;
    const prefix = "/ws/terminal/";
    if (!path.startsWith(prefix)) return;
    const id = decodeURIComponent(path.slice(prefix.length));
    attachments.set(id, (attachments.get(id) ?? 0) + 1);
  });
  try {
    await fixture.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 1000));
    await openSsh(page);
    const first = await saveHost(page, "目标甲", target.port, password);
    const different = await saveHost(page, "另一目标", other.port, password);
    const alias = await saveHost(page, "目标甲别名", target.port, password);
    const start = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "本机布局夹具",
      layout: { kind: "tabs" },
      panes: [first, different, alias].map(({ hostId }) => ({ hostId })),
    });
    await approve(page, first.hostId);
    await approve(page, different.hostId);
    const aliasState = async () =>
      (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find(
        ({ hostId }) => hostId === alias.hostId,
      )?.state;
    await expect.poll(aliasState).toMatch(/^(waiting|connected)$/);
    if ((await aliasState()) === "waiting") await approve(page, alias.hostId);

    async function showRun() {
      await sshTool(page, "工作区模板");
      await page.getByRole("button", { name: /本机布局夹具/ }).click();
    }
    await showRun();
    const run = page.getByTestId("ssh-workspace-run");
    const panes = run.getByTestId("ssh-workspace-run-pane");
    for (const pane of await panes.all()) await expect(pane).toHaveAttribute("data-phase", "ready");
    const original = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
      ({ id }) => id === start.id,
    )!;
    const originalPanes = original.panes.map(({ paneId, sessionId }) => ({ paneId, sessionId }));
    const firstPane = panes.first();
    const firstToolbar = firstPane.getByTestId("ssh-pane-tools");
    const activeSpot = run.locator('[data-workspace-spot][data-active="true"]');
    const attached = () => originalPanes.map(({ sessionId }) => attachments.get(sessionId!) ?? 0);
    await expect(firstPane.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    // The desktop attaches hidden panes in advance for whole-workspace window handoff.
    const initialAttachments = [1, 1, 1];
    await expect.poll(attached).toEqual(initialAttachments);

    await firstToolbar.getByRole("button", { name: "移至分栏下方" }).press("Enter");
    await expect(firstToolbar).toHaveAttribute("data-position", "bottom");
    await expect(firstToolbar.getByRole("button", { name: "移至分栏上方" })).toBeFocused();
    await expect(activeSpot).toHaveAttribute("data-workspace-spot", originalPanes[0]!.paneId);

    async function beginDrag() {
      const handle = firstToolbar.getByRole("button", { name: "移至分栏上方" });
      await handle.scrollIntoViewIfNeeded();
      const box = (await handle.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 18, y, { steps: 5 });
      await expect(firstPane.locator('[data-toolbar-drop="top"]')).toBeVisible();
    }

    await beginDrag();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(firstPane.locator("[data-toolbar-drop]")).toHaveCount(0);
    await expect(firstToolbar).toHaveAttribute("data-position", "bottom");

    await beginDrag();
    const invalid = (await firstPane.getByRole("application").boundingBox())!;
    await page.mouse.move(invalid.x + invalid.width / 2, invalid.y + invalid.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(firstPane.locator("[data-toolbar-drop]")).toHaveCount(0);
    await expect(firstToolbar).toHaveAttribute("data-position", "bottom");

    await beginDrag();
    const zone = firstPane.locator('[data-toolbar-drop="top"]');
    await zone.scrollIntoViewIfNeeded();
    const drop = (await zone.boundingBox())!;
    await page.mouse.move(drop.x + drop.width / 2, drop.y + drop.height / 2, { steps: 8 });
    await expect(zone).toHaveAttribute("data-over", "true");
    await page.mouse.up();
    await expect(firstToolbar).toHaveAttribute("data-position", "top");
    await expect(firstToolbar.getByRole("button", { name: "移至分栏下方" })).toBeFocused();
    expect(attached()).toEqual(initialAttachments);

    const tablist = run.getByRole("tablist", { name: "内部标签" });
    const tabs = run.getByRole("tab");
    const firstTab = run.getByRole("tab", { name: "目标甲", exact: true });
    const aliasTab = run.getByRole("tab", { name: "目标甲别名", exact: true });
    await expect(tablist).toHaveAttribute("aria-orientation", "horizontal");
    await firstTab.press("End");
    await expect(aliasTab).toBeFocused();
    await expect(aliasTab).toHaveAttribute("aria-selected", "true");
    await expect(panes.last().getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    expect(attached()).toEqual(initialAttachments);
    await withPreferences(page, run, async (dialog) => {
      await dialog.getByLabel("工作区标签方向").selectOption("left");
      await dialog.getByRole("checkbox", { name: "纵向标签按同目标分组" }).check();
    });
    await expect(run.getByTestId("ssh-workspace-tab-group")).toHaveText(`fixture@127.0.0.1:${target.port}`);
    await expect(tablist).toHaveAttribute("aria-orientation", "vertical");
    await expect(tabs).toHaveText(["目标甲", "目标甲别名", "另一目标"]);
    await aliasTab.press("ArrowDown");
    const otherTab = run.getByRole("tab", { name: "另一目标", exact: true });
    await expect(otherTab).toBeFocused();
    await expect(run.getByRole("tabpanel", { name: "另一目标", exact: true })).toBeVisible();
    await expect(panes.nth(1).getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    await otherTab.press("ArrowUp");
    await expect(aliasTab).toBeFocused();
    await expect(activeSpot).toHaveAttribute("data-workspace-spot", originalPanes[2]!.paneId);
    const aliasToolbar = panes.last().getByTestId("ssh-pane-tools");
    await withPreferences(page, run, async (dialog) => {
      await dialog.getByLabel("工具栏顺序").selectOption("monitor-first");
      await dialog.getByLabel("工具栏尺寸").selectOption("large");
    });
    await expect(aliasToolbar.getByRole("group").getByRole("button")).toHaveText(["分栏监控", "分栏文件"]);
    await expect(aliasToolbar).toHaveAttribute("data-size", "large");
    await withPreferences(page, run, async (dialog) => {
      await dialog.getByLabel("分栏工具栏位置").selectOption("hidden");
    });
    await expect(run.getByTestId("ssh-pane-tools")).toHaveCount(0);
    expect(attached()).toEqual(initialAttachments);
    expect([target.conns.length, other.conns.length]).toEqual([2, 1]);
    const current = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
      ({ id }) => id === start.id,
    )!;
    expect(current.layoutRevision).toBe(original.layoutRevision);
    expect(current.panes.map(({ paneId, sessionId }) => ({ paneId, sessionId }))).toEqual(originalPanes);

    await page.reload();
    await openSsh(page);
    await showRun();
    await withPreferences(page, run, async (dialog) => {
      await expect(dialog.getByLabel("分栏工具栏位置")).toHaveValue("hidden");
      await expect(dialog.getByLabel("工具栏顺序")).toHaveValue("monitor-first");
      await expect(dialog.getByLabel("工具栏尺寸")).toHaveValue("large");
      await expect(dialog.getByLabel("工作区标签方向")).toHaveValue("left");
      await expect(dialog.getByRole("checkbox", { name: "纵向标签按同目标分组" })).toBeChecked();
      await dialog.getByRole("button", { name: "恢复工具栏默认布局" }).click();
    });
    await expect(firstToolbar).toHaveAttribute("data-position", "top");
    await expect(firstToolbar).toHaveAttribute("data-size", "small");
    await expect(firstToolbar.getByRole("group").getByRole("button")).toHaveText(["分栏文件", "分栏监控"]);

    await firstPane.getByRole("button", { name: "锁定输入" }).click();
    const actions = await shortcutPanel(run);
    await expect(actions.getByRole("checkbox", { name: /目标甲.*无输入控制/ })).toBeDisabled();
    await page.keyboard.press("Escape");
    await firstPane.getByRole("button", { name: "解除输入锁定" }).click();
    await firstPane.getByRole("button", { name: "分栏文件" }).click();
    await fileMore(run.getByTestId("files-panel"), "打开独立双栏");
    await expect(run).toBeHidden();
    await expect(run).toHaveAttribute("inert", "");
    const priorInput = inputs.join("");
    await page.keyboard.type("hidden-workspace-fixture");
    expect(inputs.join("")).toBe(priorInput);
    // 独立文件页签没有「返回 SSH」按钮：回到工作区模板里的同一运行即可，分栏会话保持原样。
    await showRun();
    await expect(run).toBeVisible();
    await expect(firstPane).toHaveAttribute("data-session-id", originalPanes[0]!.sessionId!);

    await firstTab.click();
    await page.evaluate(() => {
      const key = "huhu.ssh.device-preferences.v1";
      const preferences = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...preferences, collapseVerticalGroups: true }));
      window.dispatchEvent(new StorageEvent("storage", { key }));
    });
    await expect(tabs).toHaveCount(2);
    await run.getByRole("tab", { selected: true }).press("Shift+F10");
    const tabMenu = page.getByRole("menu", { name: "标签页操作", exact: true });
    await tabMenu.getByRole("menuitem", { name: "全部关闭", exact: true }).click();
    const closing = page.getByRole("dialog", { name: "关闭 3 个标签？" });
    await expect(closing.getByRole("listitem")).toHaveCount(3);
    await expect(closing.getByRole("listitem").filter({ hasText: "目标甲别名" })).toBeVisible();
    await expect(closing.getByRole("button", { name: "取消" })).toBeFocused();
    await closing.getByRole("button", { name: "全部关闭" }).click();
    await expect(run).toBeHidden();
    await expect
      .poll(async () =>
        (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).some(({ id }) => id === start.id),
      )
      .toBe(false);
  } finally {
    await page.evaluate(() => localStorage.removeItem("huhu.ssh.device-preferences.v1")).catch(() => undefined);
    await fixture.close();
    await other.close();
    await target.close();
  }
});

test("A06 独立 Web 通过键盘切换 SSH 标签，保留桌面原分栏会话", async () => {
  test.skip(!browserBinary, "需要 Playwright Chromium");
  test.setTimeout(60_000);
  const password = randomUUID();
  const first = await startFakeSsh({ password });
  const second = await startFakeSsh({ password });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  let browser: Browser | undefined;
  try {
    const { page } = fixture;
    await openSsh(page);
    const left = await saveHost(page, "键盘左栏", first.port, password);
    const right = await saveHost(page, "键盘右栏", second.port, password);
    const started = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "浏览器键盘工作区",
      layout: { kind: "tabs" },
      panes: [left, right].map(({ hostId }) => ({ hostId })),
    });
    await approve(page, left.hostId);
    await approve(page, right.hostId);
    const currentRun = async () =>
      (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(({ id }) => id === started.id)!;
    await expect.poll(async () => (await currentRun()).panes.map(({ phase }) => phase)).toEqual(["ready", "ready"]);
    const original = (await currentRun()).panes.map(({ paneId, sessionId }) => ({ paneId, sessionId }));
    const link = await localWebLink(page);
    if (!browserBinary) throw new Error("未找到原 Chromium 测试夹具可执行文件");
    browser = await chromium.launch({ executablePath: browserBinary });
    const web = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await web.goto(link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    await web.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await sshTool(web, "工作区模板");
    await web.getByRole("button", { name: /浏览器键盘工作区.*代次 1/ }).click();
    const run = web.getByTestId("ssh-workspace-run");
    await expect(run).toHaveAttribute("data-run-id", started.id);
    const firstTab = run.getByRole("tab", { name: "键盘左栏", exact: true });
    const secondTab = run.getByRole("tab", { name: "键盘右栏", exact: true });
    const leftPanel = run.getByRole("tabpanel", { name: "键盘左栏", exact: true });
    const rightPanel = run.getByRole("tabpanel", { name: "键盘右栏", exact: true });
    await expect(leftPanel.getByTestId("ssh-workspace-run-pane")).toHaveAttribute(
      "data-session-id",
      original[0]!.sessionId!,
    );
    await firstTab.press("ArrowRight");
    await expect(secondTab).toBeFocused();
    await expect(secondTab).toHaveAttribute("aria-selected", "true");
    await expect(leftPanel).toBeHidden();
    await expect(rightPanel.getByTestId("ssh-workspace-run-pane")).toHaveAttribute(
      "data-session-id",
      original[1]!.sessionId!,
    );
    await withPreferences(web, run, async (dialog) => {
      await dialog.getByLabel("工作区标签方向").selectOption("left");
    });
    await secondTab.press("ArrowUp");
    await expect(firstTab).toBeFocused();
    await expect(leftPanel.getByTestId("ssh-workspace-run-pane")).toHaveAttribute(
      "data-session-id",
      original[0]!.sessionId!,
    );
    expect((await currentRun()).panes.map(({ paneId, sessionId }) => ({ paneId, sessionId }))).toEqual(original);
    expect([first.conns.length, second.conns.length]).toEqual([1, 1]);
  } finally {
    try {
      await browser?.close();
    } finally {
      await fixture.close();
      await Promise.all([first.close(), second.close()]);
    }
  }
});

test("A06 中文输入法组合期间不向远端发送拼音，确认后只发送一次所选汉字", async () => {
  test.skip(process.platform !== "linux", "需要 Linux 桌面");
  const password = randomUUID();
  let keys = "";
  const server = await startFakeSsh({
    password,
    onShellInput: (text) => {
      keys += text;
    },
  });
  const fixture = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    const { page } = fixture;
    await openSsh(page);
    const { hostId } = await saveHost(page, "输入法终端", server.port, password);
    await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "输入法工作区",
      layout: { kind: "one" },
      panes: [{ hostId }],
    });
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /输入法工作区.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接", exact: true }).click();
    const terminal = run.getByTestId("ssh-workspace-run-pane").getByTestId("terminal-view");
    await expect(terminal.locator(".xterm-rows")).toContainText("welcome");
    await terminal.locator(".xterm-helper-textarea").focus();
    const ime = await page.context().newCDPSession(page);
    for (const text of ["n", "ni", "nih", "niha", "nihao", "你好"]) {
      await ime.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
      await expect(terminal.locator(".composition-view.active")).toHaveText(text);
    }
    await delay(300);
    expect(keys).not.toMatch(/n|你/);
    await ime.send("Input.insertText", { text: "你好" });
    await expect.poll(() => keys).toBe("你好");
    await expect(terminal.locator(".xterm-rows")).toContainText("你好");
    await page.keyboard.press("Enter");
    await expect.poll(() => keys).toBe("你好\r");
  } finally {
    await fixture.close();
    await server.close();
  }
});
