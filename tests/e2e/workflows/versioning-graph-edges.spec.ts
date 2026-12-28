import { expect, test } from "@playwright/test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { graphGitOverrides, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import {
  current,
  slow,
  newPath,
  oldPath,
  secret,
  seedHistory,
  snapshot,
  holdFile,
} from "../helpers/versioning-graph-history.js";

test("B01–03 浅克隆分离 HEAD 保留缺父提示，换文件不回闪且保留暂存和工作区", async () => {
  test.setTimeout(90_000);
  const source = mkdtempSync(join(tmpdir(), "huhu-graph-edges-"));
  let app: Awaited<ReturnType<typeof openOwnedApp>> | undefined;
  try {
    const { head, boundary, missing } = seedHistory(source);
    app = await openOwnedApp(graphGitOverrides(source), (root) => {
      const git = (...args: string[]) => runGraphGit(root, args);
      git("clone", "--template=", "--depth=2", "-q", pathToFileURL(source).href, ".");
      git("switch", "-q", "--detach", head);
      git("remote", "remove", "origin");
      git("branch", "-f", "main", boundary);
      expect(git("rev-parse", "--is-shallow-repository")).toBe("true");
      expect(git("rev-list", "--parents", "HEAD")).toBe(`${head} ${boundary}\n${boundary}`);
      expect(git("cat-file", "-p", boundary)).toContain("parent " + missing);
      writeFileSync(join(root, current), "手工暂存稿\n");
      git("add", "--", current);
      writeFileSync(join(root, current), "暂存后继续修改\n");
      writeFileSync(join(root, "draft.md"), "未跟踪草稿\n");
      withPluginChoices({ versioning: true })(root);
    });
    const { page, vault } = app;
    await engineReady(page);
    const before = snapshot(vault);
    expect(before).toMatchObject({ head, branch: "HEAD", refs: boundary + " refs/heads/main" });
    expect(runGraphGit(vault, ["show", ":" + current])).toBe("手工暂存稿");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("workbench-nav-button").click();
    const drawer = page.getByTestId("workbench-drawer");
    await drawer.getByRole("button", { name: "版本历史", exact: true }).click();
    await expect(drawer).toBeHidden();
    const graph = page.getByTestId("git-page").getByTestId("commit-graph");
    const row = (id: string) => graph.locator(`tr[data-commit="${id}"]`);
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    const entry = (path: string) => details.locator(`[role="treeitem"][data-item-path="${path}"]`);
    const diff = (path: string) => details.getByRole("region", { name: "差异 " + path, exact: true });
    await expect(graph.getByText("分离 HEAD", { exact: true })).toBeVisible();
    await expect(graph.locator("tr[data-commit]")).toHaveCount(2);
    await expect(row(head).locator('[data-kind="head"]')).toHaveText("HEAD");
    await expect(row(missing)).toHaveCount(0);
    await expect(graph.getByTestId("commit-graph-worktree-row").getByRole("button")).toHaveAccessibleName(
      /^打开工作区变更 未暂存 [1-9]\d* · 暂存 1$/,
    );
    await row(boundary).getByRole("button").press("Enter");
    await expect(details.getByRole("button", { name: "跳转到父提交 " + missing })).toBeVisible();
    const missingParent = "比较所需的父提交或文件对象不可用。";
    await expect(details.getByRole("status").filter({ hasText: missingParent })).toHaveText(missingParent);
    await expect(details.getByRole("treeitem")).toHaveCount(0);
    await expect(details.getByRole("region", { name: "文件预览" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(row(boundary).getByRole("button")).toBeFocused();
    await row(head).getByRole("button").press("Enter");
    await expect(details.getByText("受保护的路径已隐藏，不计入统计。")).toBeVisible();
    await expect(details.getByRole("treeitem")).toHaveCount(4);
    await expect(details).not.toContainText(/hidden\.md|renamed\.md|合成受保护内容/u);
    const restricted = await call(page, "git.history", { request: { kind: "file", id: head, path: newPath } });
    expect(restricted).toMatchObject({ oldPath: null, before: { kind: "restricted" }, after: { kind: "restricted" } });
    expect(JSON.stringify(restricted)).not.toContain(secret);
    expect(JSON.stringify(restricted)).not.toContain(oldPath);
    for (const [file, hint] of [
      ["cover.png", "二进制文件，无法显示文本"],
      ["large.txt", "文件超过预览上限"],
    ] as const) {
      await entry(file).press("Enter");
      await expect(diff(file)).toContainText(head.slice(0, 12) + " · " + hint);
      await expect(diff(file)).toContainText("第一父提交 " + boundary.slice(0, 12) + " · 此版本无文件");
      await expect(details.getByRole("tab", { name: "删除前" })).toHaveCount(0);
    }
    const pending = await holdFile(details, head);
    let observed;
    try {
      await entry(slow).press("Enter");
      await expect.poll(() => pending.evaluate((probe) => probe.ready()), { timeout: 12_000 }).toBe(true);
      await expect(details.getByText("正在读取文件版本…")).toBeVisible();
      await entry(current).press("Enter");
      await expect(diff(current)).toContainText("浅边界旧稿");
      await expect(diff(current)).toContainText("选中提交新稿");
    } finally {
      observed = await pending.evaluate((probe) => probe.finish());
      await pending.dispose();
    }
    expect(observed).toEqual({ delivered: true, flashed: false, connected: true });
    await expect(entry(current)).toHaveAttribute("aria-selected", "true");
    await expect(diff(current)).toContainText("第一父提交 " + boundary.slice(0, 12));
    await expect(details).not.toContainText(/迟到正文|手工暂存稿|暂存后继续修改/u);
    await details.getByRole("tab", { name: "文件内容" }).click();
    await expect(details.locator("pre")).toHaveText("选中提交新稿");
    await page.keyboard.press("Escape");
    await expect(row(head).getByRole("button")).toBeFocused();
    expect(snapshot(vault)).toEqual(before);
  } finally {
    try {
      await app?.close();
    } finally {
      rmSync(source, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});
