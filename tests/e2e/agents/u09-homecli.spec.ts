import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, expect, test, type Browser, type Locator } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { expectHomecliCoreConnected } from "../helpers/homecli-tools.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall } from "../ssh/workbench.js";

test.setTimeout(120_000);

test("U09 本机目录与项目历史按来源分页，取消跨检出恢复不创建会话", async () => {
  test.skip(process.platform === "win32", "Pi 夹具使用 POSIX 脚本");
  const scratch = mkdtempSync(path.join(tmpdir(), "huhu-u09-"));
  const command = path.join(scratch, "pi");
  const linked = path.join(scratch, "linked");
  const history = path.join(scratch, "sessions");
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    mkdirSync(history);
    writeFileSync(command, '#!/bin/sh\ncase "$1" in --version) echo "pi 1.0.0";; --help) echo "  --session PATH";; *) exit 1;; esac\n', { mode: 0o755 });
    fixture = await openApp({}, withPluginChoices({ homecli: true }, (root) => {
      const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args]);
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
          { type: "message", id: "p1", parentId: null, timestamp, message: { role: "user", content: [{ type: "text", text: `原生指令 ${i}` }] } },
        ];
        writeFileSync(path.join(history, id + ".jsonl"), records.map((row) => JSON.stringify(row)).join("\n") + "\n");
      }
    }));
    const { page } = fixture;
    await engineReady(page);
    await desktopCall(page, "homecli.runtime.settings.update", {
      expectedRevision: 0, defaultAgent: null, agents: {
        pi: { command, env: { PI_CODING_AGENT_DIR: scratch, PI_CODING_AGENT_SESSION_DIR: history } },
        claude: { enabled: false }, codex: { enabled: false }, agy: { enabled: false },
      },
    });
    const sessions = () => desktopCall<{ id: string }[]>(page, "homecli.sessions.list").then((rows) => rows.map(({ id }) => id));
    const initial = await sessions();
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("tab", { name: "历史", exact: true }).click();
    const panel = page.getByTestId("homecli-history");
    const rows = panel.getByTestId("history-title");
    await expect(rows).toHaveCount(12);
    for (const count of [24, 36, 48, 53]) {
      await panel.getByRole("button", { name: "加载更多" }).click();
      await expect(rows).toHaveCount(count);
    }
    expect(new Set(await rows.allTextContents())).toEqual(new Set(Array.from({ length: 53 }, (_, i) => `原生指令 ${i}`)));
    const project = panel.getByRole("tab", { name: "项目", exact: true });
    await project.press("Enter");
    await expect(project).toBeFocused();
    await panel.getByRole("searchbox").fill("u09-history-53");
    await panel.getByRole("button", { name: "查看记录 原生指令 53" }).click();
    await expect(panel.getByTestId("history-transcript")).toContainText(linked);
    await panel.getByTestId("history-resume").click();
    await expect(page.getByTestId("history-launch")).toContainText("u09-history-53");
    await page.keyboard.press("Escape");
    await panel.getByRole("button", { name: "返回历史" }).click();
    await panel.getByRole("button", { name: "刷新历史" }).click();
    await expect(rows).toHaveCount(1);
    expect(await sessions()).toEqual(initial);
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
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await expectHomecliCoreConnected(page);
    const panes = page.getByTestId("workspace-pane");
    async function launch(button: Locator, count: number) {
      await button.click();
      await page.getByTestId("launch-shell").click();
      await expect(panes).toHaveCount(count);
      await expect(panes.last().getByTestId("terminal-view")).toHaveAttribute("data-state", "open", { timeout: 20_000 });
    }
    await launch(page.getByRole("button", { name: "新建会话", exact: true }), 1);
    const first = panes.first().getByTestId("terminal-view");
    const original = await first.elementHandle();
    await first.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("echo U09-KEPT");
    await launch(panes.last().getByTestId("workspace-split-right"), 2);
    await launch(panes.last().getByTestId("workspace-split-right"), 3);
    const dividers = page.getByRole("separator", { name: "左右分栏宽度" });
    await expect(dividers).toHaveCount(2);
    for (const divider of await dividers.all()) {
      await expect(divider).toHaveCSS("width", "44px");
      expect(await divider.evaluate((node) => getComputedStyle(node, "::before").width)).toBe("10px");
      const initial = Number(await divider.getAttribute("aria-valuenow"));
      const min = Number(await divider.getAttribute("aria-valuemin"));
      const max = Number(await divider.getAttribute("aria-valuemax"));
      expect(max).toBeGreaterThan(min);
      await divider.press(initial === max ? "ArrowLeft" : "ArrowRight");
      await expect(divider).not.toHaveAttribute("aria-valuenow", String(initial));
      await expect(divider).toHaveAttribute("aria-disabled", "false");
    }
    await page.getByRole("tab", { name: "历史", exact: true }).click();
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
