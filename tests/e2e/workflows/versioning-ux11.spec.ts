import { chromium, expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const note = "会议/议程 #1.md";
const initialText = "# 议程\n\n第一版正文\n";
const editedText = "# 议程\n\n第二版正文\n";

function git(vault: string, ...args: string[]) {
  return execFileSync("git", ["-C", vault, "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
}

function prepare(vault: string) {
  mkdirSync(path.join(vault, "会议"), { recursive: true });
  writeFileSync(path.join(vault, note), initialText);
  writeFileSync(path.join(vault, "另一篇.md"), "# 另一篇\n");
  writeFileSync(path.join(vault, ".gitignore"), ".huhu/\n");
  git(vault, "init", "-q", "--initial-branch=main", "--template=");
  git(vault, "config", "user.name", "Versioning fixture");
  git(vault, "config", "user.email", "versioning-fixture@example.invalid");
  git(vault, "add", ".");
  git(vault, "commit", "-qm", "议程初稿");
  writeFileSync(path.join(vault, note), editedText);
  git(vault, "commit", "-qam", "修订议程");
}

test("桌面版本历史打开原名笔记，Git 全部暂存、取消与提交后换色保留选择", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(page);
    await treeItem(page, "另一篇.md").click();
    await expect(page.getByTestId("note-toolbar")).toHaveText(/另一篇/);
    await call(page, "history.checkpoint", { path: note, title: "验收修订" });

    const versioning = page.getByRole("button", { name: "版本历史", exact: true }).first();
    await versioning.click();
    await page.getByTestId("history-file").fill("议程");
    await page.getByRole("option", { name: note, exact: true }).click();
    await page.getByTestId("history-entry").filter({ hasText: "验收修订" }).click();
    await page.getByTestId("history-edit-current").click();
    await expect(page.getByTestId("note-toolbar")).toContainText("议程 #1.md");
    await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("第二版正文");

    git(vault, "add", "-A");
    if (git(vault, "diff", "--cached", "--name-only")) git(vault, "commit", "-qm", "资料库初始化基线");
    writeFileSync(path.join(vault, "一号待提交.md"), "一号内容\n");
    writeFileSync(path.join(vault, "二号待提交.md"), "二号内容\n");
    await versioning.click();
    await page.getByTestId("versioning-nav-git").click();
    const files = page.getByTestId("git-change").locator("button[aria-pressed]");
    await expect(files).toHaveCount(2);
    const second = files.nth(1);
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await second.hover();
    await expect(second).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await second.click();
    await files.first().hover();
    await expect(files.first()).toHaveAttribute("aria-pressed", "false");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(second).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await page.getByRole("searchbox", { name: "搜索变更文件" }).fill("一号");
    await expect(page.getByTestId("git-change")).toHaveCount(1);
    await page.getByRole("button", { name: "全部暂存", exact: true }).click();
    await expect.poll(() => git(vault, "-c", "core.quotePath=false", "diff", "--cached", "--name-only").split("\n").sort()).toEqual(["一号待提交.md", "二号待提交.md"]);
    try {
      await expect(page.getByText("已暂存 2 个文件", { exact: true })).toBeVisible();
    } catch (failure) {
      const state = await call(page, "git.status", {}).catch((error: unknown) => ({ error: String(error) }));
      const alerts = await page.getByTestId("git-page").getByRole("alert").allTextContents();
      await test.info().attach("git-stage-business-state", { contentType: "application/json", body: JSON.stringify({ state, alerts }, null, 2) });
      throw failure;
    }
    await page.getByRole("button", { name: "暂存区", exact: true }).click();
    await expect(page.getByTestId("git-staged").filter({ hasText: "一号待提交.md" })).toHaveCount(1);
    await page.getByRole("button", { name: "全部取消暂存", exact: true }).click();
    await expect.poll(() => git(vault, "diff", "--cached", "--name-only")).toBe("");
    await page.getByRole("button", { name: "工作区", exact: true }).click();
    await page.getByRole("button", { name: "全部暂存", exact: true }).click();
    await page.getByRole("button", { name: "暂存区", exact: true }).click();
    await page.getByLabel("提交说明").fill("验收批量提交");
    await page.getByRole("button", { name: "提交", exact: true }).click();
    await expect(page.getByText("已创建提交", { exact: true })).toBeVisible();
    await expect.poll(() => git(vault, "log", "-1", "--format=%s")).toBe("验收批量提交");
    expect(git(vault, "show", "HEAD:一号待提交.md")).toBe("一号内容");
    expect(git(vault, "show", "HEAD:二号待提交.md")).toBe("二号内容");
    await page.getByRole("button", { name: "提交历史", exact: true }).click();
    await page.getByRole("searchbox", { name: "搜索提交历史" }).fill("修订议程");
    const commit = page.getByTestId("git-commit");
    await expect(commit).toHaveCount(1);
    await commit.click();
    const diff = page.getByRole("region", { name: "提交差异 修订议程", exact: true });
    await expect(diff).toContainText("第二版正文");

    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByRole("tab", { name: "深色", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await versioning.click();
    await expect(page.getByTestId("git-commit").filter({ hasText: "修订议程" })).toHaveAttribute("aria-current", "true");
    await expect(diff).toContainText("第二版正文");
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(editedText);
  } finally {
    await close();
  }
});

test("独立手机 Web 全宽读提交差异，返回、浏览器后退和宽窄切换保留选择", async () => {
  test.setTimeout(90_000);
  const { page: desktop, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  try {
    await engineReady(desktop);
    const [newest, first] = git(vault, "log", "--format=%H").split("\n");
    const entry = formatWebLocation({ module: "versioning", target: `git/commits/${first}` });
    const initialStatus = git(vault, "status", "--porcelain");
    const { link } = await createWebAccess(desktop, await startLocalHost(desktop), "手机版本历史验收");
    const url = new URL(link);
    url.pathname = entry;
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "zh-CN", reducedMotion: "reduce" });
      await connectWebWorkbench(web, url.href);
      const gitPage = web.getByTestId("git-page");
      const detail = gitPage.locator(".hu-master-detail");
      const firstDiff = gitPage.getByRole("region", { name: "提交差异 议程初稿", exact: true });
      await expect(detail).toHaveAttribute("data-layout", "stack");
      await expect(firstDiff).toContainText("第一版正文");
      const firstRow = gitPage.getByTestId("git-commit").filter({ hasText: "议程初稿" });
      await gitPage.getByRole("button", { name: "返回提交历史", exact: true }).tap();
      await expect(firstRow).toHaveAttribute("aria-current", "true");
      await expect(firstRow).toBeFocused();
      await gitPage.getByTestId("git-commit").filter({ hasText: "修订议程" }).tap();
      await expect(gitPage.getByRole("region", { name: "提交差异 修订议程", exact: true })).toContainText("第二版正文");
      await web.goBack();
      await expect(firstDiff).toContainText("第一版正文");
      expect(new URL(web.url()).pathname).toBe(entry);

      await web.setViewportSize({ width: 1200, height: 844 });
      await expect(detail).toHaveAttribute("data-layout", "split");
      await expect(firstRow).toHaveAttribute("aria-current", "true");
      await web.setViewportSize({ width: 320, height: 760 });
      await expect(detail).toHaveAttribute("data-layout", "stack");
      await expect(firstDiff).toBeVisible();
      const width = await detail.evaluate((node) => {
        const diff = node.querySelector<HTMLElement>(".hu-review-diff")!;
        return { diff: diff.getBoundingClientRect().width, pane: node.getBoundingClientRect().width, viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth };
      });
      expect(width.diff).toBeGreaterThanOrEqual(width.pane - 4);
      expect(width.document).toBeLessThanOrEqual(width.viewport);
      expect(git(vault, "rev-parse", "HEAD")).toBe(newest);
      expect(git(vault, "status", "--porcelain")).toBe(initialStatus);
    } finally {
      await browser.close();
    }
  } finally {
    await close();
  }
});
