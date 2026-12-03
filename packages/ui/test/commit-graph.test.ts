import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { buildPatchRows } from "../src/components/ReviewDiff.js";
import { commitSelection, graphRefs, graphRows } from "../src/components/commit-graph-model.js";
import { gitHistoryEnvironment, historyCounts, readGitHistory } from "../src/git-history/read.js";

const allow = (path: string) => !path.startsWith("restricted");
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "huhu-git-graph-"));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const run = async (args: string[]) => {
    const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", env: { ...process.env, ...gitHistoryEnvironment } });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  };
  git("init", "-q", "-b", "main", "--template=");
  git("config", "user.name", "Git Graph Fixture");
  git("config", "user.email", "graph@example.invalid");
  git("config", "commit.gpgsign", "false");
  return { root, git, run, close: () => rmSync(root, { recursive: true, force: true }) };
}

describe("真实 Git 提交图谱", () => {
  test("空仓库的当前分支有名称而没有提交", async () => {
    const repo = fixture();
    try {
      await expect(readGitHistory(repo.run, { kind: "history", ref: "*", limit: 100 }, allow)).resolves.toMatchObject({ kind: "history", branch: "refs/heads/main", commits: [], more: false, head: null });
    } finally {
      repo.close();
    }
  });

  test("浅检出保留真实父 ID，并报告不可用的比较基线", async () => {
    const repo = fixture();
    const copy = mkdtempSync(join(tmpdir(), "huhu-graph-shallow-"));
    try {
      const file = join(repo.root, "guide.md");
      writeFileSync(file, "基线");
      repo.git("add", ".");
      repo.git("commit", "-qm", "基线");
      const parent = repo.git("rev-parse", "HEAD");
      writeFileSync(file, "更新");
      repo.git("commit", "-qam", "更新");
      const head = repo.git("rev-parse", "HEAD");
      execFileSync("git", ["clone", "--depth=1", "-q", pathToFileURL(repo.root).href, copy]);
      const run = async (args: string[]) => {
        const result = spawnSync("git", ["-C", copy, ...args], { encoding: "utf8", env: { ...process.env, ...gitHistoryEnvironment } });
        return { code: result.status, stdout: result.stdout, stderr: result.stderr };
      };
      expect(await readGitHistory(run, { kind: "commit", id: head }, allow)).toMatchObject({
        commit: { id: head, parents: [parent] },
        changes: [],
        comparisonError: expect.any(String),
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "guide.md", oldPath: null }, allow)).toMatchObject({
        before: { kind: "unavailable" },
        after: { kind: "text", text: "更新" },
      });
    } finally {
      repo.close();
      rmSync(copy, { recursive: true, force: true });
    }
  });

  test("完整引用、父边、首父比较、改名、二进制和来源只读", async () => {
    const { root, git, run, close } = fixture();
    try {
      writeFileSync(join(root, "old.md"), "根文件\n");
      git("add", ".");
      git("commit", "-qm", "初始提交");
      const base = git("rev-parse", "HEAD");
      git("switch", "-qc", "side");
      renameSync(join(root, "old.md"), join(root, "renamed.md"));
      writeFileSync(join(root, "cover.png"), Buffer.from([0, 255, 34]));
      writeFileSync(join(root, "restricted.txt"), "不展示");
      git("add", "-A");
      git("commit", "-qm", "侧边变更");
      const side = git("rev-parse", "HEAD");
      git("tag", "-am", "标签说明", "v1");
      git("update-ref", "refs/remotes/origin/side", side);
      git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/side");
      git("switch", "-q", "main");
      writeFileSync(join(root, "main.md"), "主线\n");
      git("add", ".");
      git("commit", "-qm", "主线变更");
      const main = git("rev-parse", "HEAD");
      git("merge", "-q", "--no-ff", "-m", "合并分叉", "side");
      const head = git("rev-parse", "HEAD");
      writeFileSync(join(root, "uncommitted.md"), "未提交\n");
      const beforeRefs = git("show-ref");
      const beforeTree = git("status", "--porcelain=v1", "-uall");
      const result = await readGitHistory(run, { kind: "history", ref: "*", limit: 100 }, allow);
      if (result.kind !== "history") throw new Error("预期图谱");
      expect(result.head).toBe(head);
      expect(result.commits.map(({ id }) => id)).toEqual([head, side, main, base]);
      expect(result.commits[0]?.parents).toEqual([main, side]);
      expect(graphRefs(result.refs, result.branch).map(({ id }) => id)).toEqual(["refs/heads/main", "refs/remotes/origin/side", "refs/heads/side", "refs/tags/v1"]);
      expect(result.refs.find((ref) => ref.kind === "tag")?.commit).toBe(side);
      expect(graphRows(result.commits, result.refs, result.head)[0]).toMatchObject({ kind: "head", outgoing: [{ id: main }, { id: side }] });
      const filtered = await readGitHistory(run, { kind: "history", ref: "refs/remotes/origin/side", limit: 1 }, allow);
      expect(filtered).toMatchObject({ kind: "history", commits: [{ id: side }], more: true });
      expect(commitSelection(result.commits, head, side)).toBe(side);
      expect(await readGitHistory(run, { kind: "commit", id: head }, allow)).toMatchObject({
        commit: { id: head, parents: [main, side] },
        changes: [
          { path: "cover.png", status: "A" },
          { path: "renamed.md", oldPath: "old.md", status: "R" },
        ],
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "renamed.md", oldPath: "old.md" }, allow)).toEqual({
        kind: "file",
        before: { kind: "text", text: "根文件\n" },
        after: { kind: "text", text: "根文件\n" },
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "cover.png", oldPath: null }, allow)).toEqual({ kind: "file", before: { kind: "absent" }, after: { kind: "binary" } });
      expect(await readGitHistory(run, { kind: "file", id: base, path: "old.md", oldPath: null }, allow)).toMatchObject({ before: { kind: "absent" } });
      expect(git("status", "--porcelain=v1", "-uall")).toBe(beforeTree);
      expect(git("show-ref")).toBe(beforeRefs);
      expect(historyCounts(git("rev-list", "--left-right", "--count", `${main}...${side}`))).toEqual({ ahead: 1, behind: 1 });
    } finally {
      close();
    }
  });
});

test("工作树补丁保留 Git 的增删行、不同 hunk 的原始行号和仅文件末尾换行的变化", () => {
  const patch = ["diff --git a/file.md b/file.md", "--- a/file.md", "+++ b/file.md", "@@ -2,2 +2,3 @@", " same", "-old", "+new", "+extra", "@@ -18 +19 @@", "-last", "\\ No newline at end of file", "+last", ""].join("\n");
  const { split, unified, added, removed } = buildPatchRows(patch);
  expect([added, removed]).toEqual([3, 2]);
  expect(unified).toEqual([
    { kind: "same", left: 2, right: 2, text: "same" },
    { kind: "remove", left: 3, text: "old" },
    { kind: "add", right: 3, text: "new" },
    { kind: "add", right: 4, text: "extra" },
    { kind: "remove", left: 18, text: "last" },
    { kind: "add", right: 19, text: "last" },
  ]);
  expect(split.at(-1)).toEqual({ kind: "change", left: 18, right: 19, old: "last", new: "last" });
});
