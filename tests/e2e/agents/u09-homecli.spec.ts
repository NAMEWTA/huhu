import { randomUUID } from "node:crypto";
import type { WorkspaceLaunchView, WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, expect, test, type Browser, type Locator } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { expectHomecliCoreConnected, openWorkspaceTool } from "../helpers/homecli-tools.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall } from "../ssh/workbench.js";

test.setTimeout(120_000);

test("U09 本机目录与项目历史按来源分页，取消跨检出恢复不创建会话", async () => {
  const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-u09-")));
  const command = path.join(scratch, process.platform === "win32" ? "pi.cmd" : "pi");
  const linked = path.join(scratch, "linked");
  const history = path.join(scratch, "sessions");
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    mkdirSync(history);
    const probe =
      process.platform === "win32"
        ? '@echo off\r\nif "%~1"=="--version" (echo pi 1.0.0&exit /b 0)\r\nif "%~1"=="--help" (echo   --session PATH&exit /b 0)\r\nexit /b 1\r\n'
        : '#!/bin/sh\ncase "$1" in --version) echo "pi 1.0.0";; --help) echo "  --session PATH";; *) exit 1;; esac\n';
    writeFileSync(command, probe, { mode: 0o755 });
    fixture = await openApp(
      {},
      withPluginChoices({ homecli: true }, (root) => {
        const git = (...args: string[]) =>
          execFileSync("git", [
            "-C",
            root,
            "-c",
            "core.symlinks=false",
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.invalid",
            "-c",
            "commit.gpgsign=false",
            ...args,
          ]);
        git("init", "-b", "main", "--template=");
        git("commit", "--allow-empty", "-m", "不能显示为对话");
        git("worktree", "add", "-b", "review", linked);
        mkdirSync(path.join(root, "manual"));
        for (let i = 0; i < 54; i++) {
          const id = `u09-history-${i}`;
          const cwd = i === 53 ? linked : i % 2 ? path.join(root, "manual") : root;
          const timestamp = new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
          const records = [
            { type: "session", version: 3, id, timestamp, cwd },
            {
              type: "message",
              id: "p1",
              parentId: null,
              timestamp,
              message: { role: "user", content: [{ type: "text", text: `原生指令 ${i}` }] },
            },
          ];
          writeFileSync(path.join(history, id + ".jsonl"), records.map((row) => JSON.stringify(row)).join("\n") + "\n");
        }
      }),
    );
    const { page } = fixture;
    await engineReady(page);
    await desktopCall(page, "homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: {
        pi: { command, env: { PI_CODING_AGENT_DIR: scratch, PI_CODING_AGENT_SESSION_DIR: history } },
        claude: { enabled: false },
        codex: { enabled: false },
        agy: { enabled: false },
      },
    });
    const sessions = () =>
      desktopCall<{ id: string }[]>(page, "homecli.sessions.list").then((rows) => rows.map(({ id }) => id));
    const initial = await sessions();
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await openWorkspaceTool(page, "历史");
    const panel = page.getByTestId("homecli-history");
    const rows = panel.getByTestId("history-title");
    await expect(rows).toHaveCount(12);
    await panel.getByRole("searchbox").fill("原生指令");
    await panel.getByRole("button", { name: "加载更多" }).click();
    await expect(rows).toHaveCount(24);
    const chosen = panel.getByTestId("history-view").nth(17);
    const name = (await chosen.getAttribute("aria-label"))!;
    const viewport = panel.locator(".homecli-history-results");
    await chosen.evaluate((node) => node.scrollIntoView({ block: "center" }));
    const scroll = await viewport.evaluate((node) => node.scrollTop);
    expect(scroll).toBeGreaterThan(0);
    await chosen.click();
    await expect(panel.getByTestId("transcript-message")).toContainText(name.replace("查看记录 ", ""));
    const sidebar = page.getByTestId("homecli-module").getByRole("region", { name: "本机", exact: true });
    await sidebar.getByRole("button", { name: /^展开 .+ 项目$/ }).click();
    const checkout = sidebar.getByTestId("homecli-checkout");
    await checkout.filter({ hasText: "review" }).click();
    await expect(rows).toHaveText(["原生指令 53"]);
    await expect(panel.getByRole("searchbox")).toHaveValue("");
    await expect(panel.getByTestId("history-transcript")).toHaveCount(0);
    await checkout.filter({ hasText: "main" }).click();
    await expect(panel.getByTestId("transcript-message")).toContainText(name.replace("查看记录 ", ""));
    await panel.getByRole("button", { name: "返回历史" }).click();
    await expect(rows).toHaveCount(24);
    await expect(panel.getByRole("searchbox")).toHaveValue("原生指令");
    await expect(chosen).toHaveAttribute("aria-label", name);
    await expect(chosen).toBeFocused();
    await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBe(scroll);
    for (const count of [36, 48, 53]) {
      await panel.getByRole("button", { name: "加载更多" }).click();
      await expect(rows).toHaveCount(count);
    }
    expect(new Set(await rows.allTextContents())).toEqual(
      new Set(Array.from({ length: 53 }, (_, i) => `原生指令 ${i}`)),
    );
    const project = panel.getByRole("tab", { name: "项目", exact: true });
    await project.press("Enter");
    await expect(project).toBeFocused();
    await expect(project).toHaveAttribute("aria-selected", "true");
    await panel.getByRole("searchbox").fill("u09-history-53");
    await panel.getByRole("button", { name: "查看记录 原生指令 53" }).click();
    await expect(panel.getByTestId("history-transcript")).toContainText(linked);
    await panel.getByTestId("history-resume").click();
    await expect(page.getByTestId("history-launch")).toContainText("u09-history-53");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("history-launch")).toBeHidden();
    expect(await sessions()).toEqual(initial);
    await panel.getByRole("button", { name: "返回历史" }).click();
    const linkedEntry = panel.getByRole("button", { name: "查看记录 原生指令 53" });
    await expect(linkedEntry).toBeFocused();
    await panel.getByRole("button", { name: "刷新历史" }).click();
    await expect(rows).toHaveCount(1);
    // Change the real file after the detail's list check, before its host read.
    let appended = false;
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      const input = request.method() === "POST" ? request.postDataJSON() : null;
      if (
        !appended &&
        input?.capability === "homecli.history.local.read" &&
        input.input?.nativeSessionId === "u09-history-53"
      ) {
        appended = true;
        const message = {
          type: "message",
          id: "p2",
          parentId: "p1",
          message: { role: "user", content: "追加的新修订" },
        };
        appendFileSync(path.join(history, "u09-history-53.jsonl"), JSON.stringify(message) + "\n");
      }
      await route.continue();
    });
    await linkedEntry.click();
    const detail = panel.getByTestId("history-transcript");
    await expect(detail.getByRole("alert")).toBeVisible();
    expect(appended).toBe(true);
    await expect(detail.getByTestId("transcript-message")).toHaveCount(0);
    await expect(detail.getByTestId("history-resume")).toBeDisabled();
    expect(await sessions()).toEqual(initial);
  } finally {
    await fixture?.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("U09 从其他项目直达检出时恢复该分栏的输入、目录和变更", async () => {
  const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-u09-checkouts-")));
  const linked = path.join(scratch, "linked");
  const other = path.join(scratch, "other");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", [
      "-C",
      cwd,
      "-c",
      "core.symlinks=false",
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ]);
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    mkdirSync(other);
    fixture = await openApp(
      {},
      withPluginChoices({ homecli: true }, (root) => {
        for (const cwd of [root, other]) {
          git(cwd, "init", "-b", "main", "--template=");
          git(cwd, "commit", "--allow-empty", "-m", "initial");
        }
        git(root, "worktree", "add", "-b", "review", linked);
        writeFileSync(path.join(linked, "review.md"), "仅关联检出");
      }),
    );
    const { page, vault } = fixture;
    await engineReady(page);
    const spaces = await desktopCall<{ id: string; root: string; revision: number }[]>(
      page,
      "homecli.workspaces.local.list",
    );
    const primary = spaces.find(({ root }) => root === vault)!;
    const away = await desktopCall<{ id: string }>(page, "homecli.workspaces.local.save", {
      name: "其他项目",
      root: other,
    });
    const basis = await desktopCall<WorkspaceView>(page, "homecli.layout.local.get", { spaceId: primary.id });
    const launch = (baseVersion: number, target: object, checkoutRoot?: string) =>
      desktopCall<WorkspaceLaunchView>(page, "homecli.sessions.launchInWorkspace", {
        spaceId: primary.id,
        spaceRevision: primary.revision,
        baseVersion,
        target,
        requestId: randomUUID(),
        provider: "shell",
        checkoutRoot,
      });
    const main = await launch(basis.version, { kind: "tab" });
    const review = await launch(
      main.workspace.version,
      { kind: "leaf", ...main.placement!, direction: "right" },
      linked,
    );
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const project = (id: string) => page.locator(`[data-testid="homecli-space-item"][data-space-id="${id}"]`);
    await project(primary.id).click();
    const pane = (id: string) => page.locator(`[data-testid="workspace-pane"][data-session-id="${id}"]`);
    const right = pane(review.sessionId);
    await expect(right.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    if (process.platform === "win32")
      await expect(right.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await right.locator(".xterm-helper-textarea").focus();
    await page.keyboard.insertText("draft-u09-linked");
    await expect(right.locator(".xterm-rows")).toContainText("draft-u09-linked");
    await pane(main.sessionId).locator(".xterm-helper-textarea").focus();
    await expect(pane(main.sessionId)).toHaveAttribute("data-active", "true");
    await project(away.id).click();
    await expect(page.locator(".homecli-space-heading code")).toHaveText(other);
    const checkouts = page.getByTestId("homecli-checkout");
    await expect(checkouts.filter({ hasText: "main" }).and(page.locator('[aria-pressed="true"]'))).toHaveCount(1);
    const reviewRow = checkouts.filter({ hasText: "review" });
    await expect(reviewRow).toHaveAttribute("aria-description", "1 个会话");
    await reviewRow.click();
    await expect(right).toHaveAttribute("data-active", "true");
    await expect(right).toHaveAttribute("data-pane-id", review.placement!.leaf);
    await expect(right.locator(".xterm-rows")).toContainText("draft-u09-linked");
    const sessions = await desktopCall<{ id: string; cwd: string }[]>(page, "homecli.sessions.list");
    expect(sessions.find(({ id }) => id === review.sessionId)?.cwd).toBe(linked);
    await openWorkspaceTool(page, "变更");
    const changes = page.getByRole("complementary", { name: "工作区变更", exact: true });
    await expect(changes.locator(".homecli-tools-scope code")).toHaveText(linked);
    await expect(changes.getByRole("treeitem", { name: /review\.md/ })).toBeVisible();
  } finally {
    await fixture?.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("U09 整机范围隔离工作树查询失败的次级项目，刷新后按实际检出读取", async () => {
  const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-u09-secondary-")));
  const project = path.join(scratch, "secondary");
  const linked = path.join(project, "linked");
  const history = path.join(scratch, "sessions");
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    mkdirSync(project);
    mkdirSync(history);
    const git = (...args: string[]) =>
      execFileSync("git", [
        "-C",
        project,
        "-c",
        "core.symlinks=false",
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ]);
    git("init", "-b", "main", "--template=");
    git("commit", "--allow-empty", "-m", "base");
    git("worktree", "add", "-b", "review", linked);
    const cwd = path.join(linked, "src");
    mkdirSync(cwd);
    const records = [
      { type: "session", version: 3, id: "u09-nested", cwd },
      {
        type: "message",
        id: "p1",
        parentId: null,
        message: { role: "user", content: [{ type: "text", text: "次级检出原句" }] },
      },
    ];
    writeFileSync(path.join(history, "nested.jsonl"), records.map((row) => JSON.stringify(row)).join("\n") + "\n");
    fixture = await openApp({}, withPluginChoices({ homecli: true }));
    const { page } = fixture;
    await engineReady(page);
    const [main] = await desktopCall<{ id: string }[]>(page, "homecli.workspaces.local.list");
    const secondary = await desktopCall<{ id: string }>(page, "homecli.workspaces.local.save", {
      root: project,
      name: "次级项目",
    });
    await desktopCall(page, "homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: {
        pi: { enabled: false, env: { PI_CODING_AGENT_DIR: scratch, PI_CODING_AGENT_SESSION_DIR: history } },
        claude: { enabled: false },
        codex: { enabled: false },
        agy: { enabled: false },
      },
    });
    const query = { spaceId: secondary.id, provider: "pi" };
    expect(await desktopCall(page, "homecli.history.local.list", query)).toMatchObject({ entries: [{ cwd }] });
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.locator('[data-space-id="' + main!.id + '"]').click();
    await openWorkspaceTool(page, "历史");
    let deny = true;
    const reads: { checkoutRoot?: string }[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request();
      const call = request.method() === "POST" ? request.postDataJSON() : null;
      if (call?.input?.spaceId === secondary.id) {
        if (deny && call.capability === "homecli.workspaces.local.worktree.list") return route.abort("failed");
        if (call.capability === "homecli.history.local.read") reads.push({ checkoutRoot: call.input.checkoutRoot });
      }
      await route.continue();
    });
    const panel = page.getByTestId("homecli-history");
    await expect(panel.getByRole("status").filter({ hasText: "当前范围没有匹配的会话" })).toBeVisible();
    const machine = panel.getByRole("tab", { name: "整台机器" });
    await machine.click();
    await expect(machine).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("alert")).toContainText(/次级项目.*工作树无法核对/);
    await expect(panel.getByTestId("history-item")).toHaveCount(0);
    deny = false;
    await panel.getByRole("button", { name: "刷新历史" }).click();
    await expect(panel.getByTestId("history-item")).toHaveCount(1);
    await panel.getByRole("button", { name: "查看记录 次级检出原句" }).click();
    await expect(panel.getByTestId("transcript-message")).toContainText("次级检出原句");
    expect(reads).toEqual([{ checkoutRoot: linked }]);
  } finally {
    await fixture?.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("U09 Web 390 同向嵌套逐层调节并保留终端输入", async () => {
  const owner = await openApp({}, withPluginChoices({ homecli: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(owner.page);
    await call(owner.page, "homecli.runtime.prepare", {});
    await expectHomecliCoreConnected(owner.page);
    const { link } = await createWebAccess(owner.page, await startLocalHost(owner.page), "U09 分栏");
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-CN", hasTouch: true });
    await connectWebWorkbench(page, link);
    await openModuleFromDrawer(page, "HomeCLI");
    await expectHomecliCoreConnected(page);
    const panes = page.getByTestId("workspace-pane");
    async function launch(button: Locator, count: number) {
      await button.click();
      await page.getByTestId("launch-shell").click();
      await expect(panes).toHaveCount(count);
      await expect(panes.last().getByTestId("terminal-view")).toHaveAttribute("data-state", "open", {
        timeout: 20_000,
      });
    }
    await launch(page.getByRole("button", { name: "新建会话", exact: true }), 1);
    const first = panes.first().getByTestId("terminal-view");
    const original = await first.elementHandle();
    if (process.platform === "win32")
      await expect(first.locator(".xterm-rows")).toContainText(/PS .*?>/u, { timeout: 20_000 });
    await first.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("echo U09-KEPT");
    await expect(first.locator(".xterm-rows")).toContainText("echo U09-KEPT");
    const strip = page.getByTestId("homecli-workspace-tabstrip");
    await expect(strip.getByTestId("workspace-split-right")).toBeHidden();
    await strip.getByRole("button", { name: "分栏更多操作", exact: true }).tap();
    await launch(page.getByRole("menuitem", { name: "向右分栏", exact: true }), 2);
    await launch(panes.last().getByTestId("workspace-split-right"), 3);
    const dividers = page.getByRole("separator", { name: "左右分栏宽度" });
    await expect(dividers).toHaveCount(2);
    for (const divider of await dividers.all()) {
      await divider.scrollIntoViewIfNeeded();
      await expect(divider).toHaveCSS("width", "44px");
      await expect
        .poll(() =>
          divider.evaluate((node) => {
            const box = node.getBoundingClientRect();
            const y = (Math.max(0, box.top) + Math.min(innerHeight, box.bottom)) / 2;
            return [box.left + 1, box.right - 1].every((x) => node.contains(document.elementFromPoint(x, y)));
          }),
        )
        .toBe(true);
      expect(await divider.evaluate((node) => getComputedStyle(node, "::before").width)).toBe("2px");
      const initial = Number(await divider.getAttribute("aria-valuenow"));
      const min = Number(await divider.getAttribute("aria-valuemin"));
      const max = Number(await divider.getAttribute("aria-valuemax"));
      expect(max).toBeGreaterThan(min);
      await divider.press(initial === max ? "ArrowLeft" : "ArrowRight");
      await expect(divider).not.toHaveAttribute("aria-valuenow", String(initial));
      await expect(divider).toHaveAttribute("aria-disabled", "false");
    }
    await openWorkspaceTool(page, "历史");
    await expect(page.locator(".homecli-space-body")).toHaveAttribute("data-overlay", "true");
    await page.getByRole("button", { name: "关闭 会话历史" }).click();
    expect(await first.evaluate((node, initial) => node === initial, original)).toBe(true);
    await first.locator(".xterm-helper-textarea").focus();
    await page.keyboard.press("Enter");
    await expect(first.locator(".xterm-rows > div").filter({ hasText: /^\s*U09-KEPT\s*$/ })).toBeVisible();
  } finally {
    await browser?.close();
    await owner.close();
  }
});
