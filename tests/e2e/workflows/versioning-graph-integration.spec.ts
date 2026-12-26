import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initGraphRepository, seedCommitGraph } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test("B01–03 从窄屏图谱切父核对改名，回到工作区只提交同一路径已暂存的版本", async () => {
  test.setTimeout(90_000);
  const file = "renamed.md";
  const draft = "uncommitted.md";
  const staged = "改名后待提交的正文";
  const working = "暂存后另存的正文";
  const message = "核对改名后的正文\n\n保留后续工作区修改";
  let git!: ReturnType<typeof initGraphRepository>;
  let ids!: ReturnType<typeof seedCommitGraph>;
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ versioning: true }, (root) => {
      git = initGraphRepository(root);
      git("config", "core.autocrlf", "false");
      ids = seedCommitGraph(root, git);
      writeFileSync(join(root, file), staged + "\n");
    }),
  );
  try {
    await engineReady(page);
    const source = join(vault, file);
    const index = () =>
      createHash("sha256")
        .update(readFileSync(join(vault, ".git", "index")))
        .digest("hex");
    const snapshot = () => ({
      head: git("rev-parse", "HEAD"),
      refs: git("show-ref"),
      index: index(),
      tracked: git("--no-optional-locks", "diff", "--no-ext-diff", "--binary", "HEAD"),
      draft: readFileSync(join(vault, draft), "utf8"),
    });
    const before = snapshot();
    const stagedBlob = git("hash-object", file);
    expect(before.head).toBe(ids.head);
    expect(git("rev-list", "-1", "--parents", "HEAD")).toBe([ids.head, ids.main, ids.side].join(" "));

    // Enter via ordinary navigation with no commit link or remembered selection.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("workbench-nav-button").click();
    const drawer = page.getByTestId("workbench-drawer");
    await drawer.getByRole("button", { name: "版本历史", exact: true }).click();
    await expect(drawer).toBeHidden();
    const gitPage = page.getByTestId("git-page");
    const graph = gitPage.getByTestId("commit-graph");
    const pane = graph.locator(".hu-graph-layout");
    const row = (id: string) => graph.locator(`tr[data-commit="${id}"]`).getByRole("button");
    const details = graph.getByRole("complementary", { name: "所选提交详情" });
    const entry = (name: string) => details.locator(`[role="treeitem"][data-item-path="${name}"]`);
    const parent = details.getByLabel("比较父提交", { exact: true });
    const worktree = graph.getByTestId("commit-graph-worktree-row").getByRole("button");
    await expect(pane).toHaveAttribute("data-layout", "stack");
    await expect(pane).toHaveAttribute("data-detail", "closed");
    await expect(graph.locator("tbody tr").first()).toHaveAttribute("data-testid", "commit-graph-worktree-row");
    await expect(worktree).toHaveAccessibleName(/^打开工作区变更 未暂存 [1-9]\d* · 暂存 0$/);
    await row(ids.head).press("Enter");
    await expect(pane).toHaveAttribute("data-detail", "open");
    await expect(details.getByRole("heading", { name: "合并分叉" })).toBeVisible();
    await expect(parent).toHaveValue(ids.main);
    await expect(entry(file)).toHaveAttribute("title", "old.md → renamed.md");
    await parent.selectOption(ids.side);
    await entry("main.md").press("Enter");
    const sideDiff = details.getByRole("region", { name: "差异 main.md", exact: true });
    await expect(sideDiff).toContainText("父提交 " + ids.side.slice(0, 12));
    await expect(sideDiff).toContainText("第二行");
    await expect(entry(file)).toHaveCount(0);
    await graph.getByRole("button", { name: "返回图谱", exact: true }).press("Enter");
    await expect(row(ids.head)).toBeFocused();
    await row(ids.head).press("Enter");

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(pane).toHaveAttribute("data-layout", "split");
    await expect(row(ids.head)).toHaveAttribute("aria-pressed", "true");
    await expect(parent).toHaveValue(ids.side);
    await expect(sideDiff).toContainText("第二行");
    await parent.selectOption(ids.main);
    await entry(file).press("Enter");
    await expect(entry("main.md")).toHaveCount(0);
    await expect(details.getByRole("region", { name: "差异 " + file })).toContainText(
      "第一父提交 " + ids.main.slice(0, 12),
    );
    const preview = details.getByRole("region", { name: "文件预览", exact: true });
    await preview.getByRole("tab", { name: "改名前" }).click();
    await expect(preview.getByText("old.md", { exact: true })).toBeVisible();
    await expect(preview.locator("pre")).toHaveText(git("show", ids.main + ":old.md"));
    await preview.getByRole("tab", { name: "文件内容" }).click();
    await expect(preview.getByText(ids.head.slice(0, 12), { exact: true })).toBeVisible();
    await expect(preview.locator("pre")).toHaveText(git("show", ids.head + ":" + file));
    await worktree.click();
    await expect(graph).toHaveCount(0);
    expect(snapshot()).toEqual(before);

    const change = gitPage.getByTestId("git-change").filter({ hasText: file });
    const diff = gitPage.getByRole("region", { name: "文件差异 " + file, exact: true });
    await change.getByRole("button", { name: "暂存", exact: true }).click();
    await expect(page.getByText("已暂存 1 个文件", { exact: true })).toBeVisible();
    await expect(change).toHaveCount(0);
    expect(git("diff", "--cached", "--name-only")).toBe(file);
    expect(git("rev-parse", ":" + file)).toBe(stagedBlob);
    expect(git("rev-parse", "HEAD")).toBe(ids.head);

    // A later save by another editor must survive approval of the earlier blob.
    writeFileSync(source, working + "\n");
    await gitPage.getByRole("button", { name: "刷新变更" }).click();
    await change.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(staged);
    await expect(diff).toContainText(working);
    await gitPage.getByRole("button", { name: "暂存区", exact: true }).click();
    await gitPage.getByTestId("git-staged").filter({ hasText: file }).locator("button[aria-pressed]").click();
    await expect(diff).toContainText("根文件");
    await expect(diff).toContainText(staged);
    await expect(diff).not.toContainText(working);
    await gitPage.getByLabel("提交说明").fill(message);
    const reviewedIndex = index();
    await gitPage.getByRole("button", { name: "提交", exact: true }).click();
    const approval = page.getByRole("dialog", { name: "确认提交" });
    await expect(approval.getByTestId("git-commit-pin")).toContainText(ids.head);
    await expect(approval.getByTestId("git-commit-pin")).toContainText(reviewedIndex);
    await expect(approval.getByTestId("git-commit-paths").locator("li")).toHaveText([file]);
    await expect(approval.getByTestId("git-commit-message-review")).toHaveText(message);
    await approval.getByRole("button", { name: "确认提交", exact: true }).click();
    await expect(gitPage.getByTestId("git-commit-receipt")).toContainText("已创建提交");

    const committed = git("rev-parse", "HEAD");
    await expect(gitPage.getByTestId("git-commit-receipt").locator("code")).toHaveText(committed);
    await expect(gitPage.getByLabel("提交说明")).toHaveValue("");
    expect(git("log", "-1", "--format=%P")).toBe(ids.head);
    expect(git("log", "-1", "--format=%B")).toBe(message);
    expect(git("diff", "--name-only", ids.head, committed)).toBe(file);
    expect(git("rev-parse", "HEAD:" + file)).toBe(stagedBlob);
    expect(git("rev-parse", ":" + file)).toBe(stagedBlob);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(git("diff", "--name-only")).toBe(file);
    expect(readFileSync(source, "utf8")).toBe(working + "\n");
    expect(git("ls-files", "--others", "--", draft)).toBe(draft);
    expect(readFileSync(join(vault, draft), "utf8")).toBe(before.draft);
    await gitPage.getByRole("button", { name: "提交历史", exact: true }).click();
    await row(committed).press("Enter");
    await expect(details.getByRole("heading", { name: "核对改名后的正文" })).toBeVisible();
    const saved = details.getByRole("region", { name: "差异 " + file, exact: true });
    await expect(saved).toContainText(staged);
    await expect(saved).not.toContainText(working);
  } finally {
    await close();
  }
});
