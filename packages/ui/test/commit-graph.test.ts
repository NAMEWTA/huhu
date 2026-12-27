import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { buildPatchRows } from "../src/components/review-diff-model.js";
import { commitSelection, graphPaths, graphRefs, graphRows, laneX } from "../src/components/commit-graph-model.js";
import {
  GitHistoryPager,
  gitHistoryResponse,
  gitHistoryProjectScope,
  historyCounts,
  readGitHistory,
  type GitHistoryRequest,
} from "@huhu/contracts/git-history";
import {
  graphHistoryReader,
  initGraphRepository,
  runGraphGit,
  seedCommitGraph,
  seedLargeCommitGraph,
} from "./commit-graph-fixture.js";

const allow = (path: string) => !path.startsWith("restricted");
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "huhu-git-graph-"));
  const git = initGraphRepository(root);
  const run = graphHistoryReader(root);
  const pager = new GitHistoryPager();
  const read = (request: GitHistoryRequest) =>
    readGitHistory(run, request, allow, {
      pager,
      current: async () => ({ scope: await gitHistoryProjectScope(run, ["fixture", root]), canContinue: true }),
    });
  return { root, git, run, read, close: () => rmSync(root, { recursive: true, force: true }) };
}

describe("真实 Git 提交图谱", () => {
  test("B01 仓库另设日志编码时，摘要、作者与完整提交消息仍按 UTF-8 读取", async () => {
    const { root, git, read, close } = fixture();
    try {
      const author = "Renée";
      const subject = "Résumé";
      const message = "\n\nRésumé\n\ncafé\n\n  déjà vu\n";
      git("config", "user.name", author);
      runGraphGit(root, ["commit", "--allow-empty", "--cleanup=verbatim", "-qF", "-"], message);
      const id = git("rev-parse", "HEAD");
      git("config", "i18n.logOutputEncoding", "ISO-8859-1");
      const page = await read({ kind: "history", ref: "*", limit: 1 });
      const detail = await read({ kind: "commit", id });
      expect(page).toMatchObject({ commits: [{ id, subject, author }] });
      expect(detail).toMatchObject({ commit: { id, subject, author, message } });
      expect(git("config", "i18n.logOutputEncoding")).toBe("ISO-8859-1");
    } finally {
      close();
    }
  });

  test.each(["commit", "file"] as const)("B02 %s 读取期间撤权或更换项目时不返回旧范围的数据", async (kind) => {
    const { root, git, run, close } = fixture();
    try {
      const path = "note.md";
      writeFileSync(join(root, path), "文件正文\n");
      git("add", path);
      git("commit", "-qm", "标题\n\n提交正文");
      const id = git("rev-parse", "HEAD");
      const request: GitHistoryRequest = kind === "commit" ? { kind, id } : { kind, id, path };
      const read = (change: "stable" | "revoked" | "switched") => {
        let complete = false;
        return readGitHistory(
          async (args, input) => {
            const result = await run(args, input);
            if (args.includes(kind === "commit" ? "diff-tree" : "blob")) complete = true;
            return result;
          },
          request,
          allow,
          {
            pager: new GitHistoryPager(),
            current: async () => {
              if (complete && change === "revoked") throw new Error("工作区授权已撤销");
              return { scope: complete && change === "switched" ? "other" : "original", canContinue: false };
            },
          },
        );
      };
      await expect(read("stable")).resolves.toMatchObject(
        kind === "commit"
          ? { commit: { id, message: "标题\n\n提交正文\n" } }
          : { after: { kind: "text", text: "文件正文\n" } },
      );
      await expect(read("revoked")).rejects.toThrow("工作区授权已撤销");
      await expect(read("switched")).rejects.toThrow("提交图谱已变化");
    } finally {
      close();
    }
  });

  test("B01 图列表只返回摘要，选中提交才返回含换行和空行的完整消息", async () => {
    const { git, read, close } = fixture();
    try {
      const message = "多行提交\n\n正文第一行\n正文第二行\n\n附加信息";
      git("commit", "--allow-empty", "-qm", message);
      const id = git("rev-parse", "HEAD");
      const page = await read({ kind: "history", ref: "*", limit: 100 });
      expect(page).toMatchObject({ commits: [{ id, subject: "多行提交" }] });
      expect(JSON.stringify(page)).not.toContain("正文第一行");
      const detail = gitHistoryResponse.parse(await read({ kind: "commit", id }));
      expect(detail).toMatchObject({ commit: { id, subject: "多行提交", message: message + "\n" } });
    } finally {
      close();
    }
  });

  test("空仓库的当前分支有名称而没有提交", async () => {
    const repo = fixture();
    try {
      await expect(repo.read({ kind: "history", ref: "*", limit: 100 })).resolves.toMatchObject({
        kind: "history",
        branch: "refs/heads/main",
        commits: [],
        next: null,
        head: null,
      });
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
      runGraphGit(copy, ["clone", "--template=", "--depth=1", "-q", pathToFileURL(repo.root).href, "."]);
      const run = graphHistoryReader(copy);
      expect(await readGitHistory(run, { kind: "commit", id: head }, allow)).toMatchObject({
        commit: { id: head, parents: [parent] },
        changes: [],
        comparisonError: expect.any(String),
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "guide.md" }, allow)).toMatchObject({
        before: { kind: "unavailable" },
        after: { kind: "text", text: "更新" },
      });
    } finally {
      repo.close();
      rmSync(copy, { recursive: true, force: true });
    }
  });

  test("真实 1001 提交、三父合并和跨页 frontier 保留同一批已布局行", async () => {
    const repo = fixture();
    try {
      seedLargeCommitGraph(repo.root, 1001);
      const beforeRefs = repo.git("show-ref");
      const beforeTree = repo.git("status", "--porcelain=v1", "-uall");
      const expected = repo
        .git("rev-list", "--topo-order", "--parents", "HEAD", "--branches", "--remotes", "--tags")
        .split("\n")
        .map((line) => line.split(" "));
      expect(expected).toHaveLength(1001);
      const first = await repo.read({ kind: "history", ref: "*", limit: 1000 });
      if (first.kind !== "history") throw new Error("预期图谱");
      expect(first.commits).toHaveLength(1000);
      expect(first.next).toEqual(expect.any(String));
      if (!first.next) throw new Error("预期真实续页");
      const tail = await repo.read({ kind: "history", ref: "*", limit: 1000, cursor: first.next });
      if (tail.kind !== "history") throw new Error("预期最后一页");
      expect(tail.next).toBeNull();
      expect(tail.commits).toHaveLength(1);
      const commits = [...first.commits, ...tail.commits];
      expect(commits.map((commit) => [commit.id, ...commit.parents])).toEqual(expected);
      expect(commits.filter((commit) => commit.parents.length === 3)).toHaveLength(25);
      expect(new Set(commits.map((commit) => commit.id)).size).toBe(1001);

      // Function assignability lets this test run against the old three-arg
      // API too: before incremental layout it ignores the optional prior rows.
      const layout: (
        commits: Parameters<typeof graphRows>[0],
        refs: Parameters<typeof graphRows>[1],
        head: Parameters<typeof graphRows>[2],
        previous?: ReturnType<typeof graphRows>,
      ) => ReturnType<typeof graphRows> = graphRows;
      const initial = layout(first.commits.slice(0, 100), first.refs, first.head);
      const next = layout(first.commits, first.refs, first.head, initial);
      const appended = layout(commits, first.refs, first.head, next);
      expect(appended).toEqual(graphRows(commits, first.refs, first.head));
      for (const [index, row] of initial.entries()) expect(next[index]).toBe(row);
      for (const [index, row] of next.entries()) expect(appended[index]).toBe(row);
      expect(appended[1000]!.incoming).toBe(next[999]!.outgoing);
      expect(appended[1000]!.outgoing).toEqual([]);

      for (const [index, row] of appended.entries()) {
        expect(row.incoming).toEqual(index ? appended[index - 1]!.outgoing : []);
        const paths = graphPaths(row);
        expect(paths).toHaveLength(row.incoming.length + row.commit.parents.length);
        for (const [parentIndex, parent] of row.commit.parents.entries()) {
          const slot = parentIndex === 0 ? row.index : row.outgoing.length - row.commit.parents.length + parentIndex;
          expect(row.outgoing[slot]?.id).toBe(parent);
          const edge = paths[row.incoming.length + parentIndex]!;
          expect(edge.d).toBe(
            parentIndex === 0
              ? `M${laneX(row.index)} 28 V56`
              : `M${laneX(row.index)} 28 C${laneX(row.index)} 44 ${laneX(slot)} 40 ${laneX(slot)} 56`,
          );
        }
      }
      const selected = first.commits[99]!.id;
      expect(commitSelection(commits, first.head, selected)).toBe(selected);
      expect(appended[99]!.commit.id).toBe(selected);
      expect(repo.git("status", "--porcelain=v1", "-uall")).toBe(beforeTree);
      expect(repo.git("show-ref")).toBe(beforeRefs);

      // Refresh with genuinely changed reference colors, not a fabricated graph row.
      const side = repo.git("rev-parse", "refs/heads/side-a");
      repo.git("update-ref", "refs/remotes/origin/side-a", side);
      const refreshed = await repo.read({ kind: "history", ref: "*", limit: 1000 });
      if (refreshed.kind !== "history") throw new Error("预期刷新图谱");
      const relayout = layout(refreshed.commits, refreshed.refs, refreshed.head, next);
      expect(relayout).toEqual(graphRows(refreshed.commits, refreshed.refs, refreshed.head));
      expect(relayout[0]).not.toBe(next[0]);
    } finally {
      repo.close();
    }
  }, 30_000);

  test("完整引用、父边、首父比较、改名、二进制和来源只读", async () => {
    const { root, git, run, read, close } = fixture();
    try {
      const { base, side, main, head } = seedCommitGraph(root, git);
      const beforeRefs = git("show-ref");
      const beforeTree = git("status", "--porcelain=v1", "-uall");
      const result = await read({ kind: "history", ref: "*", limit: 100 });
      if (result.kind !== "history") throw new Error("预期图谱");
      expect(result.head).toBe(head);
      expect(result.commits.map(({ id }) => id)).toEqual([head, side, main, base]);
      expect(result.commits[0]?.parents).toEqual([main, side]);
      expect(graphRefs(result.refs, result.branch).map(({ id }) => id)).toEqual([
        "refs/heads/main",
        "refs/remotes/origin/side",
        "refs/heads/side",
        "refs/tags/v1",
      ]);
      expect(result.refs.find((ref) => ref.kind === "tag")?.commit).toBe(side);
      const rows = graphRows(result.commits, result.refs, result.head);
      expect(rows.map((row) => laneX(row.index))).toEqual([10, 25, 10, 10]);
      expect(graphPaths(rows[0]!)).toContainEqual({ color: 1, d: "M10 28 C10 44 25 40 25 56" });
      expect(graphPaths(rows[2]!)).toContainEqual({ color: 1, d: "M25 0 V56" });
      expect(graphPaths(rows[3]!)).toContainEqual({ color: 1, d: "M25 0 C25 16 10 12 10 28" });
      expect(rows[0]).toMatchObject({ kind: "head", outgoing: [{ id: main }, { id: side }] });
      const filtered = await read({ kind: "history", ref: "refs/remotes/origin/side", limit: 1 });
      expect(filtered).toMatchObject({ kind: "history", commits: [{ id: side }], next: expect.any(String) });
      expect(commitSelection(result.commits, head, side)).toBe(side);
      expect(await readGitHistory(run, { kind: "commit", id: head }, allow)).toMatchObject({
        commit: { id: head, parents: [main, side] },
        restricted: true,
        changes: [
          { path: "cover.png", status: "A", additions: null, deletions: null },
          { path: "renamed.md", oldPath: "old.md", status: "R", additions: 0, deletions: 0 },
        ],
      });
      expect(await readGitHistory(run, { kind: "commit", id: main }, allow)).toMatchObject({
        restricted: false,
        changes: [
          { path: "main.md", status: "A", additions: 2, deletions: 0 },
          { path: "remove.md", status: "D", additions: 0, deletions: 1 },
        ],
      });
      expect(await readGitHistory(run, { kind: "commit", id: base }, allow)).toMatchObject({
        changes: [
          { path: "old.md", additions: 1, deletions: 0 },
          { path: "remove.md", additions: 1, deletions: 0 },
        ],
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "restricted.txt" }, allow)).toMatchObject({
        before: { kind: "restricted" },
        after: { kind: "restricted" },
      });
      const hidden = await readGitHistory(
        run,
        { kind: "commit", id: head },
        (path) => allow(path) && path !== "old.md",
      );
      expect(hidden).toMatchObject({ restricted: true, changes: [{ path: "cover.png" }] });
      expect(JSON.stringify(hidden)).not.toMatch(/old\.md|renamed\.md|restricted\.txt/u);
      expect(await readGitHistory(run, { kind: "file", id: main, path: "remove.md" }, allow)).toMatchObject({
        before: { kind: "text", text: "删除前正文\n" },
        after: { kind: "absent" },
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "renamed.md" }, allow)).toEqual({
        kind: "file",
        id: head,
        parent: main,
        path: "renamed.md",
        oldPath: "old.md",
        before: { kind: "text", text: "根文件\n" },
        after: { kind: "text", text: "根文件\n" },
      });
      expect(await readGitHistory(run, { kind: "file", id: head, path: "cover.png" }, allow)).toEqual({
        kind: "file",
        id: head,
        parent: main,
        path: "cover.png",
        oldPath: null,
        before: { kind: "absent" },
        after: { kind: "binary" },
      });
      expect(await readGitHistory(run, { kind: "file", id: base, path: "old.md" }, allow)).toMatchObject({
        before: { kind: "absent" },
      });
      expect(git("status", "--porcelain=v1", "-uall")).toBe(beforeTree);
      expect(git("show-ref")).toBe(beforeRefs);
      expect(historyCounts(git("rev-list", "--left-right", "--count", `${main}...${side}`))).toEqual({
        ahead: 1,
        behind: 1,
      });
    } finally {
      close();
    }
  });
});

test("工作树补丁保留 Git 的增删行、不同 hunk 的原始行号和仅文件末尾换行的变化", () => {
  const patch = [
    "diff --git a/file.md b/file.md",
    "--- a/file.md",
    "+++ b/file.md",
    "@@ -2,2 +2,3 @@",
    " same",
    "-old",
    "+new",
    "+extra",
    "@@ -18 +19 @@",
    "-last",
    "\\ No newline at end of file",
    "+last",
    "",
  ].join("\n");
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
