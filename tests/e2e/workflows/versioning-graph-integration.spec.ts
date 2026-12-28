import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  graphGitOverrides,
  initGraphRepository,
  runGraphGit,
  seedCommitGraph,
} from "../../../packages/ui/test/commit-graph-fixture.js";
import { startHcTargetWorkspaces } from "../../../plugins/homecli/test/fixtures/hc-target-workspaces.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { inspectMachineGraphs } from "../helpers/versioning-graph-machines.js";
import { clickGitAction } from "../helpers/versioning-response.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

// Only the workbench talks to this remote. Prepare its competing edit directly
// in the bare object database, without cloning or switching the user's checkout.
function offlinePeer(directory: string) {
  const remote = join(directory, "peer.git");
  mkdirSync(remote);
  const env = graphGitOverrides(directory);
  const run = (args: string[], input?: string) => runGraphGit(remote, args, input);
  const git = (...args: string[]) => run(args);
  git("init", "--bare", "-q", "--initial-branch=main", "--template=");
  const refs = () => git("for-each-ref", "--format=%(objectname) %(refname)");
  function edit(parent: string, file: string, value: string) {
    const old = git("rev-parse", parent + ":" + file);
    const blob = run(["hash-object", "-w", "--stdin"], value + "\n");
    const listing = git("ls-tree", parent).replace(`${old}\t${file}`, `${blob}\t${file}`);
    const tree = run(["mktree"], listing + "\n");
    const next = git(
      "-c",
      "user.name=Graph fixture",
      "-c",
      "user.email=graph@example.invalid",
      "commit-tree",
      tree,
      "-p",
      parent,
      "-m",
      "另一端修改同一行",
    );
    git("update-ref", "refs/heads/main", next, parent);
    expect(git("show", "main:" + file)).toBe(value);
    return next;
  }
  return { remote, env, git, refs, edit };
}

test("B01–03 从窄屏图谱切父核对改名，回到工作区只提交同一路径已暂存的版本", async () => {
  const started = performance.now();
  test.setTimeout(90_000);
  const file = "renamed.md";
  const draft = "uncommitted.md";
  const staged = "改名后待提交的正文";
  const working = "暂存后另存的正文";
  const message = "核对改名后的正文\n\n保留后续工作区修改";
  let git!: ReturnType<typeof initGraphRepository>;
  let ids!: ReturnType<typeof seedCommitGraph>;
  const directory = mkdtempSync(join(tmpdir(), "huhu-graph-scope-"));
  let app: Awaited<ReturnType<typeof openOwnedApp>> | undefined;
  let core: Awaited<ReturnType<typeof startHcTargetWorkspaces>> | undefined;
  try {
    const peer = offlinePeer(directory);
    core = await startHcTargetWorkspaces();
    app = await openOwnedApp(
      { ...peer.env, HUHU_HOMECLI_CORE_ENDPOINT: core.endpoint, HUHU_HOMECLI_CORE_SESSION: "graph-fixture" },
      withPluginChoices({ versioning: true, homecli: true, ledger: true, mcp: true }, (root) => {
        git = initGraphRepository(root);
        git("config", "core.autocrlf", "false");
        ids = seedCommitGraph(root, git);
        git("remote", "add", "origin", "--", peer.remote);
        writeFileSync(join(root, file), staged + "\n");
      }),
    );
    const { page, vault } = app;
    await engineReady(page);
    const source = join(vault, file);
    const index = () =>
      createHash("sha256")
        .update(readFileSync(join(vault, ".git", "index")))
        .digest("hex");
    const snapshot = () => {
      const previous = index();
      // diff refreshes cached stat data after an editor saves the original bytes,
      // even with optional locks off. The observer must not change the measured file.
      const tracked = git(
        "--no-optional-locks",
        "-c",
        "diff.autoRefreshIndex=false",
        "diff",
        "--no-ext-diff",
        "--binary",
        "HEAD",
      );
      expect(index()).toBe(previous);
      return {
        head: git("rev-parse", "HEAD"),
        refs: git("show-ref"),
        index: previous,
        tracked,
        draft: readFileSync(join(vault, draft), "utf8"),
      };
    };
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
    await expect(details).toContainText("合并说明第一行\n合并说明第二行");
    await expect(details.getByRole("button", { name: "复制完整 OID", exact: true })).toBeVisible();
    await expect(details.locator("code[title]").first()).toHaveAttribute("title", ids.head);
    await expect(details).toContainText(git("show", "-s", "--format=%an", ids.head));
    await expect(details.locator("time")).toHaveAttribute("datetime", git("show", "-s", "--format=%aI", ids.head));
    await expect(parent).toHaveValue(ids.main);
    await expect(entry(file)).toHaveAttribute("title", "old.md → renamed.md");
    await parent.selectOption(ids.side);
    await entry("main.md").press("Enter");
    const sideDiff = details.getByRole("region", { name: "差异 main.md", exact: true });
    await expect(sideDiff).toContainText("父提交 " + ids.side.slice(0, 12));
    await expect(sideDiff).toContainText("第二行");
    await expect(entry(file)).toHaveCount(0);
    await details.getByRole("button", { name: "返回文件", exact: true }).press("Enter");
    await expect(entry("main.md")).toBeFocused();
    await expect(entry("main.md")).toBeInViewport();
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
    await entry(file).press("Control+a");
    await expect(entry("cover.png")).toHaveAttribute("aria-selected", "true");
    await preview.getByRole("button", { name: "返回文件", exact: true }).press("Enter");
    await expect(entry(file)).toBeFocused();
    await expect(entry(file)).toHaveAttribute("aria-selected", "true");
    await expect(entry("cover.png")).not.toHaveAttribute("aria-selected", "true");
    await preview.getByRole("tab", { name: "改名前" }).click();
    await expect(preview.getByText("old.md", { exact: true })).toBeVisible();
    await expect(preview.locator("pre")).toHaveText(git("show", ids.main + ":old.md"));
    await preview.getByRole("tab", { name: "文件内容" }).click();
    await expect(preview.getByText(ids.head.slice(0, 12), { exact: true })).toBeVisible();
    await expect(preview.locator("pre")).toHaveText(git("show", ids.head + ":" + file));

    await inspectMachineGraphs(page, core, ids.head);
    await expect(row(ids.head)).toHaveAttribute("aria-pressed", "true");
    await expect(parent).toHaveValue(ids.main);
    await expect(entry(file)).toHaveAttribute("title", "old.md → renamed.md");
    await expect(entry(file)).toHaveAttribute("aria-selected", "true");
    await preview.getByRole("tab", { name: "文件内容", exact: true }).click();
    await expect(preview.getByText(ids.head.slice(0, 12), { exact: true })).toBeVisible();
    await expect(preview.locator("pre")).toHaveText(git("show", ids.head + ":" + file));
    await expect(worktree).toHaveAccessibleName(/^打开工作区变更 未暂存 [1-9]\d* · 暂存 0$/);
    expect(snapshot()).toEqual(before);
    expect(peer.refs()).toBe("");
    await worktree.click();
    await expect(graph).toHaveCount(0);
    expect(snapshot()).toEqual(before);

    const change = gitPage.getByTestId("git-change").filter({ hasText: file });
    const stagedRow = gitPage.getByTestId("git-staged").filter({ hasText: file });
    const diff = gitPage.getByRole("region", { name: "文件差异 " + file, exact: true });
    const stageFile = async () => {
      await clickGitAction(change.getByRole("button", { name: "暂存", exact: true }), "git.stage");
      await expect(page.getByText("已暂存 1 个文件", { exact: true })).toBeVisible();
      await expect(change).toHaveCount(0);
      expect(git("diff", "--cached", "--name-only")).toBe(file);
      expect(git("rev-parse", ":" + file)).toBe(stagedBlob);
      expect(git("rev-parse", "HEAD")).toBe(ids.head);
    };
    await stageFile();
    await gitPage.getByRole("button", { name: "暂存区", exact: true }).click();
    await clickGitAction(stagedRow.getByRole("button", { name: "取消暂存", exact: true }), "git.unstage.approved");
    await expect(gitPage.getByTestId("git-unstage-receipt")).toHaveText("已取消暂存 1 个文件");
    await expect(stagedRow).toHaveCount(0);
    expect(git("rev-parse", "HEAD")).toBe(ids.head);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(git("rev-parse", ":" + file)).toBe(git("rev-parse", ids.head + ":" + file));
    expect(readFileSync(source, "utf8")).toBe(staged + "\n");
    expect(readFileSync(join(vault, draft), "utf8")).toBe(before.draft);
    expect(peer.refs()).toBe("");
    await gitPage.getByRole("button", { name: "工作区", exact: true }).click();
    await stageFile();

    // A later save by another editor must survive approval of the earlier blob.
    writeFileSync(source, working + "\n");
    await gitPage.getByRole("button", { name: "刷新变更" }).click();
    await change.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(staged);
    await expect(diff).toContainText(working);
    await gitPage.getByRole("button", { name: "暂存区", exact: true }).click();
    await stagedRow.locator("button[aria-pressed]").click();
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
    await clickGitAction(approval.getByRole("button", { name: "确认提交", exact: true }), "git.commit.approved");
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

    // The exclusion applies to the first parent even though the path is gone at HEAD.
    const { exclude } = await call<{ exclude: string[] }>(page, "sync.get", {});
    await call(page, "sync.update", {
      remote: peer.remote,
      branch: "main",
      mode: "off",
      exclude: [...exclude, "old.md"],
    });
    const book = await call<{ id: string }>(page, "ledger.books.create", {
      name: "图谱外发核对",
      defaultCurrency: "CNY",
      firstAccount: { name: "合成账户" },
    });
    const localMcp = await call<{ enabled: boolean }>(page, "mcp.sources.create", {
      displayName: "图谱合成来源",
      namespace: "graph_fixture",
      configuration: { transport: "stdio", command: process.execPath, args: ["--version"], environment: {} },
    });
    expect(localMcp.enabled).toBe(false);
    const body = ".huhu/ledger/books/" + book.id + "/state.json";
    const preserved = () => ({
      ...snapshot(),
      config: readFileSync(join(vault, ".git", "config")),
      working: readFileSync(source, "utf8"),
      book: readFileSync(join(vault, body)),
      mcp: readFileSync(join(vault, ".huhu/mcp/sources.json")),
    });
    const approved = preserved();
    expect(git("ls-tree", committed, "--", "old.md")).toBe("");
    expect(git("ls-tree", ids.main, "--", "old.md")).toContain("old.md");
    await expect(call(page, "sync.pushHead.preview", {})).rejects.toThrow(/待推送的 Git 历史含排除范围内的文件/);
    expect(peer.refs()).toBe("");
    expect(preserved()).toEqual(approved);
    await call(page, "sync.update", { exclude });

    await graph.getByTestId("graph-open-sync").click();
    const syncPage = page.getByTestId("sync-page");
    const syncMessage = syncPage.getByTestId("sync-message");
    const start = syncPage.getByTestId("sync-run");
    const review = syncPage.getByTestId("sync-confirmation");
    await expect(syncPage).toBeVisible();
    await clickGitAction(page.getByTestId("sync-push-head"), "sync.pushHead.preview");
    const push = page.getByTestId("push-head-preview");
    await expect(push).toContainText(peer.remote);
    await expect(push).toContainText("只发送 HEAD " + committed.slice(0, 12));
    await expect(push).toContainText("old.md");
    await expect(push).toContainText(file);
    await expect(push).not.toContainText(draft);
    const history = [...Object.values(ids), committed].sort();
    for (const id of history) await expect(push.locator(`li[title="${id}"]`)).toHaveCount(1);
    expect(peer.refs()).toBe("");
    await clickGitAction(page.getByTestId("push-head-confirm"), "sync.pushHead");
    await expect(syncMessage).toContainText("远端已回读 " + committed.slice(0, 12));
    const sent = committed + " refs/heads/main";
    expect(peer.refs()).toBe(sent);
    expect(peer.git("rev-list", "--all").split(/\r?\n/).sort()).toEqual(history);
    expect(peer.git("rev-parse", "main:" + file)).toBe(stagedBlob);
    expect(peer.git("show", "main:" + file)).toBe(staged);
    expect(peer.git("ls-tree", "main", "--", draft)).toBe("");
    expect(peer.git("rev-list", "--objects", "--all")).not.toMatch(/ \.huhu\/(?:ledger|mcp|mcp-portable)\//);
    expect(preserved()).toEqual(approved);

    // A22 commits every included change. The editor saves the approved version again,
    // and the temporary rules keep the Vault's generated metadata out of this one-file sync.
    const saveRules = async (current: string[], next: string[]) => {
      await syncPage.getByRole("button", { name: "同步设置", exact: true }).click();
      const settings = page.getByTestId("sync-settings");
      const rules = settings.getByTestId("sync-exclude");
      await expect(rules).toHaveValue(current.join("\n"));
      await rules.fill(next.join("\n"));
      await settings.getByTestId("sync-save").click();
      await expect(settings.getByTestId("sync-message")).toHaveText("已保存");
      await expect
        .poll(() => call(page, "sync.get", {}))
        .toMatchObject({
          remote: peer.remote,
          branch: "main",
          mode: "off",
          exclude: next,
        });
      await page.getByRole("button", { name: "版本历史" }).first().click();
      await page.getByTestId("versioning-nav-sync").click();
      await expect(syncPage).toBeVisible();
    };
    const documentRules = [...exclude, "/.huhu/", "/.agents/"];
    await saveRules(exclude, documentRules);
    writeFileSync(source, staged + "\n");
    const draftBlob = git("hash-object", draft);
    const pending = preserved();
    await start.click();
    await expect(review).toContainText("提交到本地", { timeout: 30_000 });
    await expect(review).toContainText(peer.remote);
    await expect(review).toContainText("当前无需合入远端更改");
    const outgoing = syncPage.getByTestId("sync-preview-result").getByRole("tree", { name: "待推送", exact: true });
    await expect(outgoing.getByRole("treeitem")).toHaveCount(1);
    await expect(outgoing.getByRole("treeitem", { name: draft, exact: true })).toBeVisible();
    expect(preserved()).toEqual(pending);
    expect(peer.refs()).toBe(sent);
    await syncPage.getByTestId("sync-confirm").click();
    await expect(syncMessage).toContainText("同步完成 · 已在本地提交", { timeout: 30_000 });
    await expect(syncMessage).toContainText("已推送");
    const synced = git("rev-parse", "HEAD");
    expect(git("log", "-1", "--format=%P")).toBe(committed);
    expect(git("diff", "--name-only", committed, synced)).toBe(draft);
    expect(git("rev-parse", "HEAD:" + draft)).toBe(draftBlob);
    expect(git("rev-parse", ":" + draft)).toBe(draftBlob);
    expect(git("rev-parse", ":" + file)).toBe(stagedBlob);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(peer.refs()).toBe(synced + " refs/heads/main");
    expect(peer.git("rev-parse", "main:" + draft)).toBe(draftBlob);
    expect(peer.git("show", "main:" + file)).toBe(staged);
    expect(peer.git("rev-list", "--all").split(/\r?\n/).sort()).toEqual([...history, synced].sort());
    expect(await call(page, "sync.scope.receipt", {})).toBeNull();
    expect(readFileSync(source, "utf8")).toBe(staged + "\n");
    expect(readFileSync(join(vault, draft), "utf8")).toBe(before.draft);
    await saveRules(documentRules, exclude);
    writeFileSync(source, approved.working);
    const beforeScope = preserved();
    expect(beforeScope).toMatchObject({
      head: synced,
      config: approved.config,
      working: approved.working,
      draft: approved.draft,
      book: approved.book,
      mcp: approved.mcp,
    });

    const scope = page.getByTestId("sync-scope-draft");
    const openDefaultScope = async () => {
      await page.getByTestId("sync-scope-open").click();
      const boxes = scope.getByRole("checkbox");
      await expect(boxes).toHaveCount(3);
      for (const box of await boxes.all()) await expect(box).not.toBeChecked();
    };
    await openDefaultScope();
    await clickGitAction(scope.getByTestId("sync-scope-inspect"), "sync.scope.preview");
    const skipped = scope.getByTestId("sync-scope-skipped");
    await expect(skipped).toContainText("账本正文未勾选");
    await expect(skipped).toContainText("账本附件未勾选");
    await expect(skipped).toContainText("MCP 可移植声明未勾选");
    const planned = scope.getByTestId("sync-scope-planned");
    await expect(planned).toContainText(file);
    await expect(planned).not.toContainText(".huhu/ledger/");
    await expect(planned).not.toContainText(".huhu/mcp");
    await scope.getByRole("checkbox", { name: "账本正文", exact: true }).check();
    await scope.getByRole("checkbox", { name: "账本附件原件", exact: true }).check();
    await scope.getByRole("checkbox", { name: /MCP 可移植声明/ }).check();
    await clickGitAction(scope.getByTestId("sync-scope-inspect"), "sync.scope.preview");
    await expect(planned).toContainText(body);
    await expect(planned).toContainText(".huhu/mcp-portable/sources.json");
    await scope.getByTestId("sync-scope-cancel").click();
    await expect(scope).toHaveCount(0);
    await openDefaultScope();
    await scope.getByTestId("sync-scope-cancel").click();
    await expect(scope).toHaveCount(0);
    expect(await call(page, "sync.scope.receipt", {})).toBeNull();
    expect(await call(page, "sync.get", {})).toMatchObject({
      remote: peer.remote,
      branch: "main",
      mode: "off",
      exclude,
    });
    expect(peer.refs()).toBe(synced + " refs/heads/main");
    expect(preserved()).toEqual(beforeScope);

    // Keep the original 90 s for the graph, index, push and scope checks.
    // Windows runs two further Git previews and a real merge in the second-client phase.
    if (process.platform === "win32") {
      expect(performance.now() - started).toBeLessThan(90_000);
      test.setTimeout(150_000);
    }
    await test.step(
      "第二客户端更新后预览、确认冲突并取消",
      async () => {
        // Ordinary sync commits local work before attempting its merge. Cancellation
        // must preserve this new local commit and leave the other side untouched.
        const theirs = "另一端改名后的正文";
        const competing = peer.edit(synced, file, theirs);
        await start.click();
        await expect(review).toContainText("提交到本地", { timeout: 30000 });
        await expect(review).toContainText("合入本地");
        await expect(review).toContainText(peer.remote);
        await page.getByTestId("sync-cancel").click();
        await expect(start).toBeFocused();
        expect(preserved()).toEqual(beforeScope);
        expect(peer.refs()).toBe(competing + " refs/heads/main");
        await start.click();
        await page.getByTestId("sync-confirm").click({ timeout: 30000 });
        await expect(page.getByTestId("sync-conflict-banner")).toBeVisible({ timeout: 30_000 });
        await expect(syncMessage).toContainText(git("rev-parse", "HEAD").trim());
        await page.getByTestId("sync-resolve").click();
        const conflict = page.getByTestId("conflict-view");
        await conflict.getByText("共同祖先", { exact: true }).click();
        await expect(conflict.getByTestId("block-base")).toContainText(staged);
        await expect(conflict.getByTestId("block-ours")).toContainText(working);
        await expect(conflict.getByTestId("block-theirs")).toContainText(theirs);
        const paused = preserved();
        expect(peer.refs()).toBe(competing + " refs/heads/main");
        expect(git("log", "-1", "--format=%P")).toBe(synced);
        expect(git("show", "HEAD:" + file)).toBe(working);
        expect(git("show", ":" + file)).toBe(working);
        expect(git("rev-parse", "HEAD:" + draft)).toBe(draftBlob);
        expect(git("rev-parse", ":" + draft)).toBe(draftBlob);
        const privatePaths = [".huhu/ledger", ".huhu/mcp", ".huhu/mcp-portable"];
        expect(git("ls-tree", "-r", "--name-only", "HEAD", "--", ...privatePaths)).toBe("");
        expect(paused.working).toBe(approved.working);
        expect(paused.draft).toBe(approved.draft);
        expect(paused.book).toEqual(approved.book);
        expect(paused.mcp).toEqual(approved.mcp);
        await conflict.getByTestId("conflict-cancel").click();
        await expect(conflict.getByTestId("conflict-message")).toHaveText("已放弃，文件没有改动");
        expect(await call(page, "conflicts.list", {})).toMatchObject({ conflict: null });
        expect(preserved()).toEqual(paused);
        expect(peer.refs()).toBe(competing + " refs/heads/main");
        expect(peer.git("show", "main:" + file)).toBe(theirs);
        expect(peer.git("rev-parse", "main:" + draft)).toBe(draftBlob);
        expect(await call(page, "sync.scope.receipt", {})).toBeNull();
      },
      process.platform === "win32" ? { timeout: 60_000 } : undefined,
    );
  } finally {
    try {
      await app?.close();
    } finally {
      try {
        await core?.close();
      } finally {
        rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
    }
  }
});
