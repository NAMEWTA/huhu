import { chromium, expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { seedCommitGraph } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp as openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { observeVersionAction } from "../helpers/versioning-before-action.js";
import { clickGitAction } from "../helpers/versioning-response.js";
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
  git(vault, "add", "--", note);
  git(vault, "commit", "-qm", "议程初稿\n\n列出开场议题\n安排讨论时间");
  writeFileSync(path.join(vault, note), editedText);
  git(vault, "commit", "-qam", "修订议程");
}

const ordinaryDirtyPaths = ["一号待提交.md", "二号待提交.md"] as const;

// A failed ordinary journey must stay failed. Record only bounded facts about
// its own two fixture paths, not the backend's paths, contents, errors or alerts.
async function observeStageFailure(page: Page, phase: "initial-working-list" | "stage-confirmation") {
  const backend = await call<{ files?: Array<{ path: string; index: string; worktree: string }> }>(
    page,
    "git.status",
    {},
    undefined,
    2500,
  )
    .then((state) => {
      if (!Array.isArray(state?.files)) return { status: "invalid-response" };
      const files = state.files;
      return {
        status: "returned",
        count: files.length,
        present: ordinaryDirtyPaths.map((path) => files.some((file) => file.path === path)),
        staged: ordinaryDirtyPaths.map((path) =>
          files.some((file) => file.path === path && file.index !== " " && file.index !== "?"),
        ),
        changed: ordinaryDirtyPaths.map((path) =>
          files.some((file) => file.path === path && (file.worktree !== " " || file.index === "?")),
        ),
      };
    })
    .catch((error: unknown) => {
      let code: unknown;
      if (error instanceof Error) {
        try {
          code = JSON.parse(error.message)?.code;
        } catch {}
      }
      const classification = ["PERMISSION_DENIED", "VERSION_CONFLICT", "TIMEOUT", "INTERNAL", "NOT_FOUND"].some(
        (known) => known === code,
      )
        ? code
        : "unclassified";
      return { status: "failed", classification };
    });
  const dom = await page
    .evaluate(
      (paths) => {
        const git = document.querySelector('[data-testid="git-page"]');
        if (!git) return null;
        const list = (name: string) => {
          const rows = Array.from(git.querySelectorAll('[data-testid="' + name + '"]'));
          const buttons = rows.flatMap((row) => Array.from(row.querySelectorAll("button[aria-pressed]")));
          return {
            rows: rows.length,
            buttons: buttons.length,
            present: paths.map((path) => rows.some((row) => row.textContent?.includes(path))),
          };
        };
        const active = (label: string) =>
          !!git.querySelector('button[aria-label="' + label + '"][aria-pressed="true"]');
        const area = git.querySelector(".version-git-changes[hidden]")
          ? "graph"
          : active("工作区")
            ? "worktree"
            : active("暂存区")
              ? "staged"
              : "other";
        return {
          area,
          worktree: list("git-change"),
          staged: list("git-staged"),
          alerts: git.querySelectorAll('[role="alert"]').length,
        };
      },
      [...ordinaryDirtyPaths],
    )
    .catch(() => null);
  await test.info().attach("git-stage-business-state", {
    contentType: "application/json",
    body: JSON.stringify({ protocol: 1, phase, backend, dom }),
  });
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
    // Initialized repositories now open the real Git graph on first entry.
    // File history remains an explicit ordinary navigation target.
    await expect(page.getByTestId("commit-graph")).toBeVisible();
    await page.getByTestId("versioning-nav-history").click();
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
    await page.getByRole("button", { name: "返回 Git 变更", exact: true }).click();
    const files = page.getByTestId("git-change").locator("button[aria-pressed]");
    try {
      await expect(files).toHaveCount(2);
    } catch (failure) {
      await observeStageFailure(page, "initial-working-list").catch(() => undefined);
      throw failure;
    }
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
    await expect
      .poll(() => git(vault, "-c", "core.quotePath=false", "diff", "--cached", "--name-only").split("\n").sort())
      .toEqual(["一号待提交.md", "二号待提交.md"]);
    try {
      await expect(page.getByText("已暂存 2 个文件", { exact: true })).toBeVisible();
    } catch (failure) {
      await observeStageFailure(page, "stage-confirmation").catch(() => undefined);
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
    const confirmation = page.getByRole("dialog", { name: "确认提交" });
    await expect(confirmation).toContainText("二号待提交.md");
    const before = git(vault, "rev-parse", "HEAD");
    await confirmation.getByRole("button", { name: "取消" }).click();
    expect(git(vault, "rev-parse", "HEAD")).toBe(before);
    await expect(page.getByLabel("提交说明")).toHaveValue("验收批量提交");
    await page.getByRole("button", { name: "提交", exact: true }).click();
    await confirmation.getByRole("button", { name: "确认提交" }).click();
    try {
      await expect(page.getByText("已创建提交", { exact: true })).toBeVisible();
    } catch (cause) {
      const receipt = page.getByTestId("git-commit-receipt");
      const hints = await receipt
        .evaluateAll((rows) =>
          rows.slice(0, 2).map((row) => {
            const message = row.textContent ?? "";
            return {
              visible: !!row.getClientRects().length,
              completed: message.includes("已创建提交"),
              review: message.includes("回查原操作"),
              notAccepted: message.includes("原提交未受理"),
              unsupported: message.includes("未通过原生提交条件"),
              changed: message.includes("暂存内容已变化"),
              other:
                !!message &&
                !["已创建提交", "原提交未受理", "回查原操作", "未通过原生提交条件", "暂存内容已变化"].some((mark) =>
                  message.includes(mark),
                ),
            };
          }),
        )
        .catch(() => []);
      // Classify only the explicitly named synthetic repo and fixed settings.
      // No raw Git configuration, user info, paths, messages or stderr are recorded.
      const keys = git(vault, "config", "--includes", "--name-only", "--list").toLowerCase().split(/\r?\n/u);
      const includes = keys.some((k) => k.startsWith("include.") || k.startsWith("includeif."));
      const externalFilter = keys.some((k) => k.startsWith("filter."));
      const customHooks = keys.includes("core.hookspath");
      await test
        .info()
        .attach("B03-ordinary-commit-terminal", {
          contentType: "application/json",
          body: JSON.stringify({
            phase: "confirm-commit",
            hints,
            didHeadMove: git(vault, "rev-parse", "HEAD") !== before,
            exactSubject: git(vault, "log", "-1", "--format=%s") === "验收批量提交",
            includes,
            externalFilter,
            customHooks,
          }),
        })
        .catch(() => {});
      throw cause;
    }
    await expect.poll(() => git(vault, "log", "-1", "--format=%s")).toBe("验收批量提交");
    expect(git(vault, "show", "HEAD:一号待提交.md")).toBe("一号内容");
    expect(git(vault, "show", "HEAD:二号待提交.md")).toBe("二号内容");
    await page.getByRole("button", { name: "提交历史", exact: true }).click();
    const graph = page.getByTestId("commit-graph");
    const search = graph.getByLabel("查找提交、作者或哈希");
    await search.fill("修订议程");
    const commit = graph.getByRole("button", { name: "修订议程", exact: true });
    await expect(graph.locator("tr[data-matched=true]")).toHaveCount(1);
    await commit.press("Enter");
    const diff = graph.getByRole("region", { name: `差异 ${note}`, exact: true });
    await expect(diff).toContainText("第二版正文");

    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByRole("tab", { name: "深色", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await versioning.click();
    await expect(commit).toHaveAttribute("aria-pressed", "true");
    await expect(search).toHaveValue("修订议程");
    await expect(diff).toContainText("第二版正文");
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(editedText);
  } finally {
    await close();
  }
});

test("B03 部分暂存与普通重新暂存后刷新同一路径的已核对差异", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  const source = path.join(vault, note);
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    writeFileSync(source, "# 议程\n\n待暂存的第一份正文\n");
    git(vault, "add", "--", note);
    writeFileSync(source, "# 议程\n\n仍未暂存的第一份正文\n");
    const baseline = git(vault, "rev-parse", "HEAD");
    const firstIndex = readFileSync(path.join(vault, ".git", "index"));
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await expect(page.getByTestId("commit-graph")).toBeVisible();
    await page.getByRole("button", { name: "返回 Git 变更", exact: true }).click();
    await page.getByRole("button", { name: "暂存区", exact: true }).click();
    await page.getByTestId("git-staged").filter({ hasText: note }).locator("button[aria-pressed]").click();
    const diff = page.getByTestId("git-page").locator(".version-diff");
    await expect(diff).toContainText("待暂存的第一份正文");
    await expect(diff).not.toContainText("仍未暂存的第一份正文");
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(firstIndex);

    await page.getByLabel("提交说明").fill("保留草稿");
    await page.getByRole("button", { name: "提交", exact: true }).click();
    await page.getByRole("dialog", { name: "确认提交" }).getByRole("button", { name: "取消" }).click();
    expect(git(vault, "rev-parse", "HEAD")).toBe(baseline);

    writeFileSync(source, "# 议程\n\n待暂存的第二份正文\n");
    git(vault, "add", "--", note);
    writeFileSync(source, "# 议程\n\n仍未暂存的第二份正文\n");
    const nextIndex = readFileSync(path.join(vault, ".git", "index"));
    expect(nextIndex).not.toEqual(firstIndex);
    await page.getByRole("button", { name: "刷新变更" }).click();
    await expect(diff).toContainText("待暂存的第二份正文");
    await expect(diff).not.toContainText("待暂存的第一份正文");
    await expect(diff).not.toContainText("仍未暂存的第二份正文");
    await expect(page.getByLabel("提交说明")).toHaveValue("保留草稿");
    expect(git(vault, "rev-parse", "HEAD")).toBe(baseline);
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(nextIndex);
    expect(readFileSync(source, "utf8")).toBe("# 议程\n\n仍未暂存的第二份正文\n");
  } finally {
    await close();
  }
});

test("B04 只推送已提交内容与原按范围同步入口区分", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  const remote = mkdtempSync(path.join(path.dirname(vault), "huhu-push-only-"));
  try {
    git(remote, "init", "--bare", "-q", "--initial-branch=main", "--template=");
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    await call(page, "sync.update", { remote, branch: "main" });
    const source = path.join(vault, note);
    const stagedText = "# 议程\n\n只暂存的正文\n";
    const workingText = "# 议程\n\n只存工作区的正文\n";
    writeFileSync(source, stagedText);
    git(vault, "add", "--", note);
    writeFileSync(source, workingText);
    const localOnly = "从未提交的笔记.md";
    writeFileSync(path.join(vault, localOnly), "不在任何提交\n");
    const head = git(vault, "rev-parse", "HEAD");
    const index = readFileSync(path.join(vault, ".git", "index"));
    const config = readFileSync(path.join(vault, ".git", "config"));
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-sync").click();
    await clickGitAction(page.getByTestId("sync-push"), "sync.preview");
    const confirmation = page.getByTestId("sync-confirmation");
    await expect(confirmation).toContainText(head.slice(0, 12));
    await expect(confirmation).toContainText(note);
    await expect(confirmation).not.toContainText(localOnly);
    const changeTree = page.getByTestId("sync-preview-result");
    await changeTree.getByRole("button", { name: "切换为路径列表" }).click();
    await expect(changeTree.getByTestId("preview-push").filter({ hasText: localOnly })).toBeVisible();
    await expect(changeTree.getByTestId("preview-push").filter({ hasText: note })).toBeVisible();
    await changeTree.getByRole("button", { name: "切换为目录树" }).click();
    await page.getByTestId("sync-cancel").click();
    expect(git(remote, "for-each-ref", "--format=%(refname)")).toBe("");
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(index);
    await clickGitAction(page.getByTestId("sync-push-head"), "sync.pushHead.preview");
    const preview = page.getByTestId("push-head-preview");
    await expect(preview).toContainText(head.slice(0, 12));
    await expect(preview).toContainText(note);
    await expect(preview).toContainText("未提交");
    await expect(preview).not.toContainText(localOnly);
    await page.getByTestId("push-head-cancel").click();
    await expect(preview).toHaveCount(0);
    expect(git(remote, "for-each-ref", "--format=%(refname)")).toBe("");
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(index);
    await clickGitAction(page.getByTestId("sync-push-head"), "sync.pushHead.preview");
    await expect(preview).toBeVisible();
    await clickGitAction(page.getByTestId("push-head-confirm"), "sync.pushHead");
    await expect(page.getByTestId("sync-message")).toContainText("远端已回读");
    expect(git(remote, "rev-parse", "main")).toBe(head);
    expect(git(remote, "show", "main:" + note)).toBe(editedText.trim());
    expect(git(remote, "-c", "core.quotepath=false", "ls-tree", "-r", "--name-only", "main").split("\n")).not.toContain(
      localOnly,
    );
    expect(git(vault, "rev-parse", "HEAD")).toBe(head);
    expect(git(vault, "show", ":" + note)).toBe(stagedText.trim());
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(index);
    expect(readFileSync(path.join(vault, ".git", "config"))).toEqual(config);
    expect(readFileSync(source, "utf8")).toBe(workingText);
    expect(readFileSync(path.join(vault, localOnly), "utf8")).toBe("不在任何提交\n");
    await expect(page.getByTestId("sync-push")).toHaveText("按范围提交并推送");
  } finally {
    await close();
    rmSync(remote, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

async function openPushHead(page: Page, remote: string) {
  await engineReady(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await call(page, "sync.update", { remote, branch: "main" });
  await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
  await page.getByTestId("versioning-nav-sync").click();
  await page.getByTestId("sync-push-head").click();
}

test("B04 组合 1 纯推送确认在途换目标，旧批准拒绝，重新预览只发往新仓库", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  const root = mkdtempSync(path.join(path.dirname(vault), "huhu-push-targets-"));
  const release = Promise.withResolvers<void>();
  try {
    const first = path.join(root, "first.git");
    const second = path.join(root, "second.git");
    for (const remote of [first, second]) {
      mkdirSync(remote);
      git(remote, "init", "--bare", "-q", "--initial-branch=main", "--template=");
      git(remote, "config", "core.logAllRefUpdates", "true");
    }
    const file = path.join(vault, note);
    writeFileSync(file, "仅暂存的内容\n");
    git(vault, "add", "--", note);
    writeFileSync(file, "仅工作区的内容\n");
    const local = () => ({
      head: git(vault, "rev-parse", "HEAD"),
      index: readFileSync(path.join(vault, ".git", "index")),
      staged: git(vault, "show", ":" + note),
      work: readFileSync(file, "utf8"),
    });
    const before = local();
    const refs = (remote: string) => git(remote, "for-each-ref", "--format=%(objectname) %(refname)");
    const approvals: unknown[] = [];
    const syncRuns: unknown[] = [];
    const reply = (capability: string) =>
      page.waitForResponse((response) => {
        const req = response.request();
        return (
          req.method() === "POST" && req.url().endsWith("/api/v1/call") && req.postDataJSON().capability === capability
        );
      });
    const preview = page.getByTestId("push-head-preview");
    const confirm = preview.getByTestId("push-head-confirm");
    const review = async (remote: string, open: () => Promise<void>) => {
      const [response] = await Promise.all([reply("sync.pushHead.preview"), open()]);
      const result = await response.json();
      const config = await call<{ revision: string }>(page, "sync.get", {});
      expect(config).toMatchObject({ remote, branch: "main", revision: expect.any(String) });
      expect(result.ok).toBe(true);
      const approval = result.data.approval;
      expect(approval).toEqual({
        id: expect.any(String),
        revision: config.revision,
        repositoryId: expect.any(String),
        remote,
        branch: "main",
        localBranch: "main",
        authRevision: null,
        head: before.head,
        upstream: null,
      });
      await expect(preview).toContainText(remote);
      await expect(preview).toContainText("只发送 HEAD " + before.head.slice(0, 12));
      await expect(confirm).toBeEnabled();
      expect([refs(first), refs(second)]).toEqual(["", ""]);
      return approval;
    };
    await page.route("**/api/v1/call", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { capability, input } = route.request().postDataJSON();
      if (capability === "sync.run") syncRuns.push(input);
      if (capability === "sync.pushHead") {
        approvals.push(input.approval);
        await release.promise;
      }
      await route.continue();
    });
    const original = await review(first, () => openPushHead(page, first));
    expect(approvals).toEqual([]);
    await confirm.click();
    await expect.poll(() => approvals).toEqual([original]);
    await expect(confirm).toBeDisabled();
    await expect(page.getByTestId("push-head-cancel")).toBeDisabled();

    // Only hold delivery of the real confirmation. The engine must recheck its original approval.
    await call(page, "sync.update", { remote: second, branch: "main" });
    expect(await call(page, "sync.get", {})).toMatchObject({ remote: second, branch: "main" });
    // The target change replaces the scoped view before the old send has a response.
    await expect(preview).toHaveCount(0);
    await expect(page.getByTestId("sync-push-head")).toBeVisible();
    expect(syncRuns).toEqual([]);
    expect([refs(first), refs(second)]).toEqual(["", ""]);
    const refused = reply("sync.pushHead");
    release.resolve();
    expect(await (await refused).json()).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT", details: { outcome: "not-sent", previewId: original.id } },
    });
    await expect(preview).toHaveCount(0);
    expect(approvals).toHaveLength(1);
    expect([refs(first), refs(second)]).toEqual(["", ""]);
    expect(local()).toEqual(before);

    const replacement = await review(second, () =>
      clickGitAction(page.getByTestId("sync-push-head"), "sync.pushHead.preview"),
    );
    expect(replacement.id).not.toBe(original.id);
    expect(replacement.revision).not.toBe(original.revision);
    expect(replacement.repositoryId).toBe(original.repositoryId);
    await expect(preview).not.toContainText(first);
    expect(approvals).toEqual([original]);
    await clickGitAction(confirm, "sync.pushHead");
    await expect(page.getByTestId("sync-message")).toContainText("远端已回读");
    expect(approvals).toEqual([original, replacement]);
    expect(syncRuns).toEqual([]);
    expect([refs(first), refs(second)]).toEqual(["", before.head + " refs/heads/main"]);
    expect(git(second, "reflog", "show", "--format=%H", "main")).toBe(before.head);
    expect(git(second, "show", "main:" + note)).toBe(editedText.trim());
    expect(local()).toEqual(before);
  } finally {
    release.resolve();
    try {
      await close();
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

for (const refused of [true, false]) {
  test("B04 纯推送" + (refused ? "远端拒收后只查原意图" : "远端已写入后丢失回执只查原意图"), async () => {
    test.setTimeout(120_000);
    const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
    const remote = mkdtempSync(path.join(path.dirname(vault), "huhu-push-check-"));
    try {
      git(remote, "init", "--bare", "-q", "--initial-branch=main", "--template=");
      git(remote, "config", "core.logAllRefUpdates", "true");
      if (refused) git(remote, "config", "receive.hideRefs", "refs/heads/main");
      const file = path.join(vault, note);
      writeFileSync(file, "只暂存，不发送\n");
      git(vault, "add", "--", note);
      writeFileSync(file, "工作区的后续修改\n");
      const local = () => ({
        head: git(vault, "rev-parse", "HEAD"),
        index: readFileSync(path.join(vault, ".git", "index")),
        staged: git(vault, "show", ":" + note),
        work: readFileSync(file, "utf8"),
      });
      const initial = local();
      const refs = () => git(remote, "for-each-ref", "--format=%(objectname) %(refname)");
      const checkRemote = () => {
        expect(refs()).toBe(refused ? "" : initial.head + " refs/heads/main");
        if (!refused) {
          expect(git(remote, "reflog", "show", "--format=%H", "main")).toBe(initial.head);
          expect(git(remote, "show", "main:" + note)).toBe(editedText.trim());
        }
        expect(local()).toEqual(initial);
      };
      const approvals: unknown[] = [];
      const outcomes: unknown[] = [];
      await page.route("**/api/v1/call", async (route) => {
        const { capability, input } = route.request().postDataJSON();
        if (capability !== "sync.pushHead") return route.continue();
        approvals.push(input.approval);
        const response = await route.fetch();
        const result = await response.json();
        outcomes.push(result.ok ? result.data.remoteHead : result.error.details?.outcome);
        // Only drop the browser reply. The real Git transport and server receipt have already finished.
        if (!refused && outcomes.length === 1) return route.abort("failed");
        await route.fulfill({ response });
      });
      await openPushHead(page, remote);
      const preview = page.getByTestId("push-head-preview");
      await expect(preview).toContainText(initial.head.slice(0, 12));
      expect(refs()).toBe("");
      await preview.getByRole("button", { name: "确认只推送", exact: true }).press("Enter");
      const message = page.getByTestId("sync-message");
      await expect(message).toContainText("推送结果尚未确认");
      await expect(message).toHaveAttribute("role", "alert");
      await expect(page.getByTestId("sync-push-head")).toBeDisabled();
      await expect(page.getByTestId("sync-push")).toBeDisabled();
      await expect(page.getByTestId("push-head-cancel")).toHaveCount(0);
      const outcome = refused ? "unknown" : initial.head;
      expect(outcomes).toEqual([outcome]);
      expect(approvals[0]).toMatchObject({ head: initial.head, branch: "main", upstream: null });
      checkRemote();

      // A second send would now succeed. Receipt inspection must leave the rejected branch absent.
      const parent = git(vault, "rev-parse", initial.head + "^");
      if (refused) git(remote, "config", "--unset", "receive.hideRefs");
      else {
        // Move the local bare fixture back one commit. A duplicate fast-forward would now be observable.
        git(remote, "update-ref", "refs/heads/main", parent, initial.head);
        expect(refs()).toBe(parent + " refs/heads/main");
      }
      const inspect = preview.getByRole("button", { name: "回查原推送", exact: true });
      await inspect.click();
      await expect.poll(() => outcomes).toEqual([outcome, outcome]);
      expect(approvals).toEqual([approvals[0], approvals[0]]);
      if (refused) {
        await expect(inspect).toBeEnabled();
        await expect(message).toContainText("推送结果尚未确认");
        await expect(page.getByTestId("sync-push-head")).toBeDisabled();
      } else {
        await expect(message).toHaveAttribute("role", "status");
        await expect(message).toContainText("远端已回读 " + initial.head.slice(0, 12));
        await expect(preview).toHaveCount(0);
      }
      // A completed receipt describes the original delivery, not a live refresh of the remote branch.
      expect(refs()).toBe(refused ? "" : parent + " refs/heads/main");
      expect(local()).toEqual(initial);
    } finally {
      await close();
      rmSync(remote, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
}

test("B04 纯推送预览遇到远端认证失败，保留本地内容且不进入发送", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ versioning: true }, prepare));
  const services: string[] = [];
  const server = createServer((request, reply) => {
    services.push(new URL(request.url ?? "/", "http://127.0.0.1").searchParams.get("service") ?? "");
    reply.writeHead(401, { "WWW-Authenticate": 'Basic realm="fixture"' }).end();
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("合成认证端未监听");
    const remote = "http://127.0.0.1:" + address.port + "/fixture.git";
    const head = git(vault, "rev-parse", "HEAD");
    const index = readFileSync(path.join(vault, ".git", "index"));
    const sends: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      const { capability } = request.postDataJSON();
      if (capability === "sync.pushHead" || capability === "sync.run") sends.push(capability);
    });
    const preview = page.waitForResponse((response) => {
      if (!response.url().endsWith("/api/v1/call") || response.request().method() !== "POST") return false;
      return response.request().postDataJSON().capability === "sync.pushHead.preview";
    });
    await openPushHead(page, remote);
    expect(await (await preview).json()).toMatchObject({ ok: false, error: { code: "GIT_AUTH_FAILED" } });
    const message = page.getByTestId("sync-message");
    await expect(message).toContainText("认证失败");
    await expect(message).toHaveAttribute("role", "alert");
    await expect(page.getByTestId("push-head-preview")).toHaveCount(0);
    expect(services.length).toBeGreaterThan(0);
    expect(new Set(services)).toEqual(new Set(["git-upload-pack"]));
    expect(sends).toEqual([]);
    expect(git(vault, "rev-parse", "HEAD")).toBe(head);
    expect(readFileSync(path.join(vault, ".git", "index"))).toEqual(index);
    expect(readFileSync(path.join(vault, note), "utf8")).toBe(editedText);
  } finally {
    server.close();
    server.closeAllConnections();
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
      const web = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        locale: "zh-CN",
        reducedMotion: "reduce",
      });
      await connectWebWorkbench(web, url.href);
      const gitPage = web.getByTestId("git-page");
      const graph = gitPage.getByTestId("commit-graph");
      const detail = graph.locator(".hu-graph-layout");
      const checkHeader = async () => {
        const module = web.getByTestId("versioning-module");
        const title = module.getByRole("heading", { level: 1, name: "版本、同步与备份", exact: true });
        await expect(title).toBeVisible();
        const nav = module.getByRole("navigation", { name: "版本功能" });
        await expect(nav.getByRole("button")).toHaveCount(4);
        const metrics = await title.evaluate((heading) => {
          const range = document.createRange();
          range.selectNodeContents(heading);
          const rects = Array.from(range.getClientRects());
          const bounds = heading.getBoundingClientRect();
          return {
            lines: new Set(rects.map((box) => Math.round(box.top))).size,
            fits: rects.every((box) => box.left >= bounds.left - 1 && box.right <= bounds.right + 1),
          };
        });
        expect(metrics).toEqual({ lines: 1, fits: true });
        const targets = await nav.getByRole("button").evaluateAll((buttons) =>
          buttons.map((button) => {
            const { width, height, left, right } = button.getBoundingClientRect();
            return width >= 44 && height >= 44 && left >= 0 && right <= innerWidth;
          }),
        );
        expect(targets).toEqual([true, true, true, true]);
      };
      const firstDiff = graph.getByRole("region", { name: `差异 ${note}`, exact: true });
      await expect(detail).toHaveAttribute("data-layout", "stack");
      await expect(firstDiff).toContainText("第一版正文");
      await checkHeader();
      await expect(graph.getByRole("heading", { name: "议程初稿" })).toBeVisible();
      await expect(graph).toContainText("列出开场议题\n安排讨论时间");
      await expect(graph.getByRole("button", { name: "复制完整 OID", exact: true })).toBeVisible();
      await graph.getByRole("button", { name: "返回文件", exact: true }).tap();
      await expect(graph.locator(`[role="treeitem"][data-item-path="${note}"]`)).toBeFocused();
      const firstRow = graph.getByRole("button", { name: "议程初稿", exact: true });
      await graph.getByRole("button", { name: "返回图谱", exact: true }).tap();
      await expect(firstRow).toHaveAttribute("aria-pressed", "true");
      await expect(firstRow).toBeFocused();
      await graph.getByRole("button", { name: "修订议程", exact: true }).tap();
      await expect(firstDiff).toContainText("第二版正文");
      await web.goBack();
      await expect(graph.getByRole("heading", { name: "议程初稿" })).toBeVisible();
      await expect(firstDiff).toContainText("第一版正文");
      expect(new URL(web.url()).pathname).toBe(entry);

      await web.setViewportSize({ width: 1200, height: 844 });
      await expect(detail).toHaveAttribute("data-layout", "split");
      await checkHeader();
      await expect(firstRow).toHaveAttribute("aria-pressed", "true");
      await web.setViewportSize({ width: 320, height: 760 });
      await expect(detail).toHaveAttribute("data-layout", "stack");
      await expect(firstDiff).toBeVisible();
      await checkHeader();
      const width = await detail.evaluate((node) => {
        const diff = node.querySelector<HTMLElement>(".hu-review-diff")!;
        const aside = node.querySelector<HTMLElement>(".hu-graph-details")!;
        const style = getComputedStyle(aside);
        const pane =
          node.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return {
          diff: diff.getBoundingClientRect().width,
          pane,
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
        };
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

test("U14 无历史文件保存两版，切换比较、取消恢复后打开当前正文", async () => {
  const journeyStarted = performance.now();
  const file = "会议/" + "跨部门审批议程".repeat(8) + " #2.md";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ versioning: true }, (root) => {
      mkdirSync(path.join(root, "会议"), { recursive: true });
      writeFileSync(path.join(root, file), initialText);
    }),
  );
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await page.getByTestId("versioning-nav-git").click();
    await expect(page.getByTestId("git-not-repo")).toBeVisible();
    await page.getByTestId("versioning-nav-history").click();
    await page.getByTestId("history-file").fill("#2");
    await observeVersionAction(page, journeyStarted, { kind: "history", path: file }, () =>
      page.getByRole("option", { name: file, exact: true }).click(),
    );
    await expect(page.getByText("这个文件还没有历史版本")).toBeVisible();
    const name = page.getByLabel("版本名称", { exact: true });
    const save = page.getByRole("button", { name: "保存当前版本" });
    await name.fill("  ");
    await expect(save).toBeDisabled();
    await name.fill("议程草案");
    await save.click();
    const labels = page.getByTestId("version-diff-labels");
    await expect(labels).toContainText("议程草案");
    const previous = page.getByRole("tab", { name: "与前一版" });
    await expect(previous).toBeDisabled();
    const { version } = await call<{ version: string }>(page, "notes.read", { path: file });
    await call(page, "notes.save", { path: file, text: editedText, expectedVersion: version });
    const draft = page.getByTestId("history-entry").filter({ hasText: "议程草案" });
    await draft.click();
    const content = page.getByTestId("history-content");
    await expect(content).toContainText("第二版正文");
    await name.fill("议程定稿");
    await save.click();
    await expect(labels).toContainText("议程定稿");
    await previous.click();
    await expect(labels).toContainText("前一版本");
    await expect(labels).toContainText("议程定稿");
    await draft.click();
    await expect(previous).toBeDisabled();
    await expect(page.getByRole("tab", { name: "与当前内容" })).toHaveAttribute("aria-selected", "true");
    await expect(content).toContainText("第一版正文");
    await expect(content).toContainText("第二版正文");
    await page.getByRole("button", { name: "恢复到此版本" }).click();
    const restore = page.getByRole("dialog", { name: "恢复到此版本" });
    await expect(restore).toContainText(file);
    await restore.getByRole("button", { name: "取消" }).click();
    await expect(draft).toBeFocused();
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(editedText);
    await page.getByTestId("history-edit-current").click();
    await expect(page.getByTestId("markdown-editor").locator(".ProseMirror")).toContainText("第二版正文");
  } finally {
    await close();
  }
});

test("B03 部分暂存和提交基线漂移：保留说明、拒绝旧集合并仅提交重新确认的内容", async () => {
  const journeyStarted = performance.now();
  test.setTimeout(90_000);
  const partial = "部分暂存.md";
  const second = "完整暂存.md";
  const base = "原提交正文";
  const staged = "首次暂存正文";
  const working = "后续工作区正文";
  const changed = "其他客户端重新暂存";
  const message = "两项普通批准提交\n\n保留第二段提交说明";
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ versioning: true }, (root) => {
      writeFileSync(path.join(root, ".gitignore"), ".huhu/\n");
      writeFileSync(path.join(root, partial), base + "\n");
      writeFileSync(path.join(root, second), "原二号正文\n");
      git(root, "init", "-q", "--initial-branch=main", "--template=");
      git(root, "config", "user.name", "Versioning fixture");
      git(root, "config", "user.email", "versioning-fixture@example.invalid");
      git(root, "config", "commit.gpgSign", "false");
      git(root, "add", "-A");
      git(root, "commit", "-qm", "原始基线");
      writeFileSync(path.join(root, partial), staged + "\n");
      writeFileSync(path.join(root, second), "二号暂存正文\n");
      git(root, "add", "--", partial, second);
      writeFileSync(path.join(root, partial), working + "\n");
    }),
  );
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await expect(page.getByTestId("commit-graph")).toBeVisible();
    await page.getByRole("button", { name: "返回 Git 变更", exact: true }).click();
    const gitPage = page.getByTestId("git-page");
    const workRow = gitPage.getByTestId("git-change").filter({ hasText: partial });
    const stageRow = gitPage.getByTestId("git-staged").filter({ hasText: partial });
    const diff = gitPage.getByRole("region", { name: "文件差异 " + partial, exact: true });
    await workRow.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(staged);
    await expect(diff).toContainText(working);
    await expect(diff).not.toContainText(base);
    await gitPage.getByRole("button", { name: "暂存区", exact: true }).click();
    await stageRow.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(base);
    await expect(diff).toContainText(staged);
    await expect(diff).not.toContainText(working);
    // A single unstage acts on the index only, not the later saved bytes or
    // the independent staged row.
    await clickGitAction(stageRow.getByRole("button", { name: "取消暂存", exact: true }), "git.unstage.approved");
    await expect.poll(() => git(vault, "show", ":" + partial)).toBe(base);
    expect(git(vault, "show", ":" + second)).toBe("二号暂存正文");
    expect(readFileSync(path.join(vault, partial), "utf8")).toBe(working + "\n");
    // The index changes before the workbench finishes its stable readback.
    // Finish that action before starting the independent client's next edit.
    await expect(gitPage.getByTestId("git-unstage-receipt")).toHaveText("已取消暂存 1 个文件");
    await expect(gitPage.getByTestId("git-staged")).toHaveCount(1);
    await expect(stageRow).toHaveCount(0);
    // Ordinary other Git client restages the first chosen version and leaves
    // the same later worktree edit. No direct index-file writes.
    writeFileSync(path.join(vault, partial), staged + "\n");
    git(vault, "add", "--", partial);
    writeFileSync(path.join(vault, partial), working + "\n");
    await observeVersionAction(page, journeyStarted, { kind: "refresh" }, () =>
      gitPage.getByRole("button", { name: "刷新变更", exact: true }).click(),
    );
    await expect(stageRow).toBeVisible();
    await expect(gitPage.getByTestId("git-staged")).toHaveCount(2);
    await stageRow.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(staged);
    await gitPage.getByRole("searchbox", { name: "搜索变更文件" }).fill("部分");
    await expect(gitPage.getByTestId("git-staged")).toHaveCount(1);
    const input = gitPage.getByLabel("提交说明");
    await expect(input).toHaveJSProperty("tagName", "TEXTAREA");
    await input.fill("两项普通批准提交");
    await input.focus();
    await expect(input).toBeFocused();
    await input.press("End");
    await input.press("Enter");
    await input.press("Enter");
    await page.keyboard.insertText("保留第二段提交说明");
    await expect(input).toHaveValue(message);
    const approval = page.getByRole("dialog", { name: "确认提交" });
    await expect(approval).toHaveCount(0); // Enter in textarea inserts a real line, not a write.
    const commitButton = gitPage.getByRole("button", { name: "提交", exact: true });
    await input.press("Tab");
    await expect(commitButton).toBeFocused();
    await commitButton.press("Enter");
    await expect.poll(() => approval.getByTestId("git-commit-message-review").textContent()).toBe(message);
    const cancel = approval.getByRole("button", { name: "取消", exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(commitButton).toBeFocused();
    await expect(input).toHaveValue(message);
    await commitButton.press("Enter");
    const indexDigest = () =>
      createHash("sha256")
        .update(readFileSync(path.join(vault, ".git", "index")))
        .digest("hex");
    const old = git(vault, "rev-parse", "HEAD");
    const approvedIndex = indexDigest();
    const pin = approval.getByTestId("git-commit-pin");
    await expect(pin).toContainText(old);
    await expect(pin).toContainText(approvedIndex);
    await expect(approval.getByTestId("git-commit-paths").getByRole("listitem")).toHaveCount(2);
    await expect(approval.getByTestId("git-commit-paths")).toContainText(second);

    // Normal user action in a second Git client, after the first approval.
    writeFileSync(path.join(vault, partial), changed + "\n");
    git(vault, "add", "--", partial);
    writeFileSync(path.join(vault, partial), working + "\n");
    const changedIndex = indexDigest();
    expect(changedIndex).not.toBe(approvedIndex);
    const confirm = approval.getByRole("button", { name: "确认提交", exact: true });
    if (await confirm.isEnabled()) {
      try {
        await confirm.click();
      } catch (error) {
        if (!(await confirm.isDisabled())) throw error;
      }
    }
    // The visible UI may reject before dispatch, or Engine native CAS rejects
    // the exact stale PIN; both must leave the original user data unchanged.
    const staleReview = approval.getByText("分支、HEAD 或暂存内容已变化，请取消并重新核对。");
    const staleReceipt = gitPage.getByTestId("git-commit-receipt").getByText(/分支、HEAD 或暂存内容已变化/);
    await expect(staleReview.or(staleReceipt).first()).toBeVisible();
    expect(git(vault, "rev-parse", "HEAD")).toBe(old);
    expect(indexDigest()).toBe(changedIndex);
    expect(git(vault, "show", ":" + partial)).toBe(changed);
    expect(readFileSync(path.join(vault, partial), "utf8")).toBe(working + "\n");
    await expect(gitPage.getByLabel("提交说明")).toHaveValue(message);
    // A native refusal and a stale review have different owners. A native
    // dialog can remain geometrically visible but inert during its exit animation.
    if (await staleReview.isVisible()) {
      await expect(confirm).toBeDisabled();
      await expect(cancel).toBeEnabled();
      await cancel.click();
    } else {
      await expect(staleReceipt).toBeVisible();
    }
    const openApproval = page
      .locator("dialog[open]")
      .filter({ has: page.locator("h2").filter({ hasText: /^确认提交$/ }) });
    await expect(openApproval).toHaveCount(0);

    await gitPage.getByRole("button", { name: "刷新变更", exact: true }).click();
    await stageRow.locator("button[aria-pressed]").click();
    await expect(diff).toContainText(changed);
    await gitPage.getByRole("button", { name: "提交", exact: true }).click();
    await expect(approval.getByTestId("git-commit-pin")).toContainText(changedIndex);
    await clickGitAction(approval.getByRole("button", { name: "确认提交", exact: true }), "git.commit.approved");
    await expect(gitPage.getByTestId("git-commit-receipt")).toContainText("已创建提交");
    await expect.poll(() => git(vault, "log", "-1", "--format=%B")).toBe(message);
    expect(git(vault, "show", "HEAD:" + partial)).toBe(changed);
    expect(git(vault, "show", "HEAD:" + second)).toBe("二号暂存正文");
    expect(git(vault, "diff", "--cached", "--name-only")).toBe("");
    expect(readFileSync(path.join(vault, partial), "utf8")).toBe(working + "\n");
    await expect(gitPage.getByLabel("提交说明")).toHaveValue("");
  } finally {
    await close();
  }
});

test("U14 资料库 Git 与同步共用只读图谱，沿双父切文件和快速返回均不改引用、索引或工作树", async () => {
  test.setTimeout(90_000);
  let ids!: ReturnType<typeof seedCommitGraph>;
  const { page, vault, close } = await openApp(
    {},
    withPluginChoices({ versioning: true }, (root) => {
      ids = seedCommitGraph(root);
      mkdirSync(path.join(root, ".agents"), { recursive: true });
      writeFileSync(path.join(root, ".agents", "private.txt"), "受限路径样例");
      git(root, "add", "-f", "--", ".agents/private.txt");
      git(root, "commit", "-qm", "受限路径");
    }),
  );
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    const fingerprint = () => [
      git(vault, "show-ref"),
      git(vault, "ls-files", "--stage"),
      git(vault, "--no-optional-locks", "status", "--porcelain"),
      readFileSync(path.join(vault, "uncommitted.md"), "utf8"),
      createHash("sha256")
        .update(readFileSync(path.join(vault, ".git", "index")))
        .digest("hex"),
      ...["renamed.md", "main.md", "cover.png", "restricted.txt", ".agents/private.txt"].map((name) =>
        createHash("sha256")
          .update(readFileSync(path.join(vault, name)))
          .digest("hex"),
      ),
    ];
    const before = fingerprint();
    for (const area of ["git", "sync"] as const) {
      await page.getByTestId("versioning-nav-" + area).click();
      const opener = page.getByRole("button", { name: area === "git" ? "提交历史" : "打开图谱", exact: true });
      if (area === "git") await page.getByLabel("搜索变更文件").fill("uncommitted");
      else await expect(page.getByText("未配置远端引用")).toBeVisible();
      await opener.click();
      const graph = page.getByTestId("commit-graph");
      const details = graph.getByRole("complementary", { name: "所选提交详情" });
      const row = (id: string) => graph.locator(`tr[data-commit="${id}"]`).getByRole("button");
      const file = (name: string) => details.locator(`[role="treeitem"][data-item-path="${name}"]`);
      await expect(details).toContainText("受保护的路径已隐藏");
      await expect(details).not.toContainText("private.txt");
      await graph.getByLabel("范围").selectOption("@head");
      await graph.getByRole("button", { name: "刷新提交" }).click();
      await row(ids.head).press("Enter");
      await expect(details).toContainText("二进制文件");
      const compareParent = details.getByLabel("比较父提交", { exact: true });
      await expect(compareParent).toHaveValue(ids.main);
      await expect(file("cover.png")).toBeVisible();
      await expect(file("renamed.md")).toBeVisible();
      await expect(file("main.md")).not.toBeVisible();
      // Compare the SAME merge against its second parent. Navigating to a
      // parent's commit is a distinct action and does not prove this contract.
      await compareParent.selectOption(ids.side);
      await expect(compareParent).toHaveValue(ids.side);
      await expect(row(ids.head)).toHaveAttribute("aria-pressed", "true");
      await expect(details.getByRole("heading", { name: "合并分叉" })).toBeVisible();
      const comparedFiles = details.getByRole("tree", { name: "变更文件", exact: true });
      await expect(comparedFiles.getByRole("treeitem")).toHaveCount(2);
      await expect(file("cover.png")).not.toBeVisible();
      await expect(file("renamed.md")).not.toBeVisible();
      await expect(file("main.md")).toBeVisible();
      await expect(file("remove.md")).toBeVisible();
      await expect(details.locator(".hu-graph-stats")).toHaveText("+2 −1");
      await file("main.md").press("Enter");
      const mainDiff = details.getByRole("region", { name: "差异 main.md", exact: true });
      await expect(mainDiff).toContainText("父提交 " + ids.side.slice(0, 12));
      await expect(mainDiff).toContainText("第二行");
      await file("remove.md").press("Enter");
      const removedDiff = details.getByRole("region", { name: "差异 remove.md", exact: true });
      await expect(removedDiff).toContainText("父提交 " + ids.side.slice(0, 12));
      await expect(removedDiff).toContainText("删除前正文");
      // Back must restore the selected graph node; reopening restores its
      // selected file and comparison parent rather than a different commit.
      await details.getByRole("button", { name: "返回图谱", exact: true }).press("Enter");
      await expect(row(ids.head)).toBeFocused();
      await row(ids.head).press("Enter");
      await expect(compareParent).toHaveValue(ids.side);
      await expect(file("remove.md")).toHaveAttribute("aria-selected", "true");
      await expect(removedDiff).toContainText("删除前正文");
      await compareParent.selectOption(ids.main);
      await expect(file("cover.png")).toBeVisible();
      await expect(file("main.md")).not.toBeVisible();
      await file("cover.png").press("Enter");
      await expect(details).toContainText("二进制文件");
      await expect(details.getByRole("button", { name: "跳转到父提交 " + ids.main })).toBeVisible();
      await details.getByRole("button", { name: "跳转到父提交 " + ids.side }).click();
      await expect(file("renamed.md")).toHaveAttribute("title", "old.md → renamed.md");
      await file("renamed.md").click();
      await details.getByRole("tab", { name: "改名前" }).click();
      await expect(details.locator("pre")).toHaveText("根文件");
      await row(ids.head).click();
      await row(ids.base).click();
      await row(ids.main).click();
      await expect(details).toContainText("第一父提交 " + ids.base.slice(0, 12));
      await expect(details.getByRole("region", { name: "差异 main.md" })).toContainText("第二行");
      await file("remove.md").click();
      await details.getByRole("tab", { name: "删除前" }).click();
      await expect(details.locator("pre")).toHaveText("删除前正文");
      await details.getByRole("button", { name: "跳转到父提交 " + ids.base }).click();
      await expect(details).toContainText(`空树 → ${ids.base.slice(0, 12)}`);
      await expect(details.getByRole("region", { name: "差异 old.md" })).toContainText("根文件");
      await graph.getByRole("button", { name: area === "git" ? "返回 Git 变更" : "返回同步对比" }).click();
      await expect(opener).toBeFocused();
      if (area === "git") await expect(page.getByLabel("搜索变更文件")).toHaveValue("uncommitted");
      expect(fingerprint()).toEqual(before);
    }
  } finally {
    await close();
  }
});
