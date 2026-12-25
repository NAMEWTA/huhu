import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { gitHistoryEnvironment, gitHistoryRequest, readGitHistory } from "@huhu/contracts/git-history";
import { initGraphRepository } from "./commit-graph-fixture.js";

test("同一双父提交分别读取真实第一父和第二父的文件清单与正文，浏览不改变仓库", async () => {
  const root = mkdtempSync(join(tmpdir(), "huhu-parent-comparison-"));
  try {
    const git = initGraphRepository(root);
    const write = (name: string, text: string) => writeFileSync(join(root, name), text);
    write("common.md", "根提交正文\n");
    git("add", "common.md");
    git("commit", "-qm", "根提交");
    const initial = git("rev-parse", "HEAD");
    git("switch", "-qc", "side");
    write("side.md", "侧边一行\n");
    git("add", "side.md");
    git("commit", "-qm", "侧边提交");
    const side = git("rev-parse", "HEAD");
    git("switch", "-q", "main");
    write("main.md", "主线一行\n主线第二行\n");
    git("add", "main.md");
    git("commit", "-qm", "主线提交");
    const main = git("rev-parse", "HEAD");
    git("merge", "-q", "--no-ff", "-m", "合并提交", "side");
    const head = git("rev-parse", "HEAD");
    const snapshot = () => ({
      head: git("rev-parse", "HEAD"),
      refs: git("show-ref"),
      index: git("ls-files", "--stage"),
      status: git("status", "--porcelain=v1", "-uall"),
      texts: ["common.md", "main.md", "side.md"].map((path) => readFileSync(join(root, path), "utf8")),
    });
    const before = snapshot();
    const run = async (args: string[]) => {
      const result = spawnSync("git", ["-C", root, ...args], {
        encoding: "utf8",
        env: { ...process.env, ...gitHistoryEnvironment },
      });
      return { code: result.status, stdout: result.stdout, stderr: result.stderr };
    };
    const read = (input: unknown) => readGitHistory(run, gitHistoryRequest.parse(input), () => true);
    await expect(read({ kind: "commit", id: head })).resolves.toMatchObject({
      commit: { id: head, parents: [main, side] },
      parent: main,
      changes: [{ path: "side.md", status: "A", additions: 1, deletions: 0 }],
    });
    await expect(read({ kind: "commit", id: head, parent: side })).resolves.toMatchObject({
      parent: side,
      changes: [{ path: "main.md", status: "A", additions: 2, deletions: 0 }],
    });
    await expect(read({ kind: "file", id: head, parent: main, path: "side.md" })).resolves.toMatchObject({
      id: head,
      parent: main,
      path: "side.md",
      oldPath: null,
      before: { kind: "absent" },
      after: { kind: "text", text: "侧边一行\n" },
    });
    await expect(read({ kind: "file", id: head, parent: side, path: "main.md" })).resolves.toMatchObject({
      id: head,
      parent: side,
      path: "main.md",
      oldPath: null,
      before: { kind: "absent" },
      after: { kind: "text", text: "主线一行\n主线第二行\n" },
    });
    await expect(read({ kind: "commit", id: initial })).resolves.toMatchObject({ parent: null });
    await expect(read({ kind: "file", id: initial, path: "common.md" })).resolves.toMatchObject({
      id: initial,
      parent: null,
      path: "common.md",
      before: { kind: "absent" },
      after: { kind: "text", text: "根提交正文\n" },
    });
    // Exact repository state and ordinary file bytes, not an inferred no-write result.
    expect(snapshot()).toEqual(before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("真实提交比较在预览上限内外保留文本版本与超限版本，不误作删除且不改 Git", async () => {
  const root = mkdtempSync(join(tmpdir(), "huhu-parent-blob-limit-"));
  try {
    const git = initGraphRepository(root);
    const name = "ordinary-long.md";
    const atLimit = "a".repeat(96 * 1024 - 1) + "\n";
    const overLimit = "a" + atLimit;
    writeFileSync(join(root, name), atLimit);
    git("add", "--", name);
    git("commit", "-qm", "预览上限内");
    const parent = git("rev-parse", "HEAD");
    writeFileSync(join(root, name), overLimit);
    git("add", "--", name);
    git("commit", "-qm", "预览超过上限");
    const head = git("rev-parse", "HEAD");
    const snapshot = () => ({
      head: git("rev-parse", "HEAD"),
      refs: git("show-ref"),
      index: readFileSync(join(root, ".git", "index")),
      status: git("--no-optional-locks", "status", "--porcelain=v1", "-uall"),
      bytes: readFileSync(join(root, name)),
    });
    const before = snapshot();
    const run = async (args: string[]) => {
      const result = spawnSync("git", ["-C", root, ...args], {
        encoding: "utf8",
        env: { ...process.env, ...gitHistoryEnvironment },
      });
      return { code: result.status, stdout: result.stdout, stderr: result.stderr };
    };
    const read = (input: unknown) => readGitHistory(run, gitHistoryRequest.parse(input), () => true);
    await expect(read({ kind: "commit", id: head })).resolves.toMatchObject({
      parent,
      changes: [{ path: name, oldPath: null, status: "M", additions: 1, deletions: 1 }],
      truncated: false,
    });
    await expect(read({ kind: "file", id: head, parent, path: name })).resolves.toEqual({
      kind: "file",
      id: head,
      parent,
      path: name,
      oldPath: null,
      before: { kind: "text", text: atLimit },
      after: { kind: "truncated" },
    });
    expect(snapshot()).toEqual(before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
