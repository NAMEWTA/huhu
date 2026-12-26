import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

/** Real ordinary user workflow on a disposable repository; no external remote,
 * user config, wildcard cleanup, real user files or direct Git discard command. */
test("B03/A22 普通工作区只放弃已核对未暂存内容，取消与晚到保存保留已暂存和所有邻项", async () => {
  test.setTimeout(120_000);
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-ordinary-discard-e2e-"));
  const config = path.join(dir.path, "empty-config");
  writeFileSync(config, "");
  const env = {
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: "0",
    GIT_ALLOW_PROTOCOL: "",
    GIT_CONFIG: undefined,
    GIT_CONFIG_PARAMETERS: undefined,
    GIT_DIR: undefined,
    GIT_COMMON_DIR: undefined,
    GIT_WORK_TREE: undefined,
    GIT_INDEX_FILE: undefined,
    GIT_OBJECT_DIRECTORY: undefined,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined,
    GIT_NAMESPACE: undefined,
  };
  const git = (root: string, ...args: string[]) =>
    execFileSync("git", ["-C", root, "-c", "core.quotepath=false", ...args], {
      encoding: "utf8",
      env: { ...process.env, ...env, GIT_OPTIONAL_LOCKS: "0" },
    }).trimEnd();
  const selected = "部分暂存弃用.md",
    other = "其他修改保留.md",
    untracked = "未跟踪保留.md";
  const base = "原提交内容\n",
    staged = "已暂存内容保留\n",
    working = "未暂存内容待确认\n",
    late = "确认期间新保存，不弃用\n";
  const { page, vault, close } = await openOwnedApp(
    env,
    withPluginChoices({ versioning: true }, (root) => {
      writeFileSync(path.join(root, ".gitignore"), ".huhu/\n");
      writeFileSync(path.join(root, selected), base);
      writeFileSync(path.join(root, other), "其他基线\n");
      git(root, "init", "-q", "--initial-branch=main", "--template=");
      git(root, "config", "user.name", "Discard fixture");
      git(root, "config", "user.email", "discard-fixture@example.invalid");
      git(root, "config", "commit.gpgSign", "false");
      git(root, "config", "core.autocrlf", "false");
      git(root, "add", "--", ".gitignore", selected, other);
      git(root, "commit", "-qm", "普通基线");
      writeFileSync(path.join(root, selected), staged);
      git(root, "add", "--", selected);
      writeFileSync(path.join(root, selected), working);
      writeFileSync(path.join(root, other), "另一个未暂存修改\n");
      writeFileSync(path.join(root, untracked), "未跟踪原字节\n");
    }),
  );
  const current = () => readFileSync(path.join(vault, selected), "utf8");
  const index = () => readFileSync(path.join(vault, ".git", "index"));
  const expectedIndex = index(),
    head = git(vault, "rev-parse", "HEAD");
  const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
  const waypoints: { phase: string; indexBytes: number; indexSha256: string }[] = [];
  const unchanged = (phase: "cancel" | "late-save" | "confirmed") => {
    const observedIndex = index();
    waypoints.push({ phase, indexBytes: observedIndex.length, indexSha256: digest(observedIndex) });
    expect(observedIndex, phase).toEqual(expectedIndex);
    expect(git(vault, "rev-parse", "HEAD")).toBe(head);
    expect(git(vault, "show", ":" + selected)).toBe(staged.trimEnd());
    expect(readFileSync(path.join(vault, other), "utf8")).toBe("另一个未暂存修改\n");
    expect(readFileSync(path.join(vault, untracked), "utf8")).toBe("未跟踪原字节\n");
  };
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
    await expect(page.getByTestId("commit-graph")).toBeVisible();
    await page.getByRole("button", { name: "返回 Git 变更", exact: true }).click();
    const gitPage = page.getByTestId("git-page"),
      discard = gitPage.getByTestId("git-discard-preview");
    const choose = (name: string) =>
      gitPage.getByTestId("git-change").filter({ hasText: name }).locator("button[aria-pressed]").click();
    await choose(untracked);
    await expect(discard).toBeDisabled();
    await choose(selected);
    await expect(discard).toBeEnabled();
    const dialog = gitPage.getByRole("dialog", { name: "放弃未暂存更改？", exact: true });
    const confirm = dialog.getByRole("button", { name: "确认放弃未暂存更改", exact: true });
    const cancel = dialog.getByRole("button", { name: "取消", exact: true });
    await discard.click();
    await expect(dialog).toContainText(selected);
    await expect(dialog).not.toContainText(other);
    await expect(cancel).toBeFocused();
    await cancel.click();
    await expect(discard).toBeFocused();
    expect(current()).toBe(working);
    unchanged("cancel");
    await discard.click();
    await expect(confirm).toBeEnabled();
    writeFileSync(path.join(vault, selected), late);
    await confirm.click();
    await expect(gitPage.getByTestId("git-discard-receipt")).toContainText("原确认未执行");
    expect(current()).toBe(late);
    unchanged("late-save");
    await expect(discard).toBeEnabled();
    await discard.click();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(gitPage.getByTestId("git-discard-receipt")).toContainText("已放弃未暂存更改");
    await expect.poll(current).toBe(staged);
    unchanged("confirmed");
    await expect(gitPage.getByTestId("git-change").filter({ hasText: selected })).toHaveCount(0);
    await gitPage.getByRole("button", { name: "暂存区", exact: true }).click();
    const stageRow = gitPage.getByTestId("git-staged").filter({ hasText: selected });
    await expect(stageRow).toHaveCount(1);
    await stageRow.locator("button[aria-pressed]").click();
    const comparison = gitPage.getByRole("region", { name: "文件差异 " + selected });
    await expect(comparison).toContainText(staged.trim());
    await expect(comparison).not.toContainText(late.trim());
  } finally {
    try {
      await test.info().attach("ordinary-discard-index-waypoints", {
        contentType: "application/json",
        body: Buffer.from(JSON.stringify({ version: 1, baseline: digest(expectedIndex), waypoints })),
      });
    } finally {
      await close();
    }
  }
});
