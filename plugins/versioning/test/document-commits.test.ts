import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GitHistoryPager } from "@huhu/contracts/git-history";
import { expect, test } from "vitest";
import { readDocumentCommits } from "../src/engine/document-commits.js";
import { GitRunner } from "../src/engine/git.js";
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "huhu-document-commits-"));
  const exec = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=UI fixture", "-c", "user.email=fixture@invalid.example", "-C", root, ...args],
      { encoding: "utf8" },
    );
  exec("init", "--quiet");
  const runner = new GitRunner({ workTree: root });
  const git = (args: string[]) => runner.run(args, { okCodes: [1, 128] });
  let scope = "fixture-ordinary";
  const owner = { pager: new GitHistoryPager(), current: async () => ({ scope, canContinue: true }) };
  return {
    root,
    exec,
    git,
    owner,
    setScope: (s: string) => {
      scope = s;
    },
    close: () => rmSync(root, { recursive: true, force: true }),
  };
}
test("原生当前路径的提交分页不包含旁文件，跟随真实改名，旧提交准确，查看不改 HEAD、索引或草稿", async () => {
  const f = fixture();
  try {
    // Windows 工作树无法检出制表符和换行；所有平台另测含控制字符的 Git 字节流。
    const past = process.platform === "win32" ? "以前/稿子 #1.md" : "以前/稿子\t#1.md";
    const current = process.platform === "win32" ? "今天/札记 #.md" : "今天/札记\n#.md";
    mkdirSync(join(f.root, "以前"));
    mkdirSync(join(f.root, "今天"));
    writeFileSync(join(f.root, past), "标题\n正文\nA\nB\n");
    f.exec("add", "--", past);
    f.exec("commit", "-qm", "最初");
    const first = f.exec("rev-parse", "HEAD").trim();
    writeFileSync(join(f.root, "另一个.md"), "旁文件");
    f.exec("add", "--", "另一个.md");
    f.exec("commit", "-qm", "不能列出");
    f.exec("mv", "--", past, current);
    f.exec("commit", "-qm", "改名");
    const rename = f.exec("rev-parse", "HEAD").trim();
    writeFileSync(join(f.root, current), "标题\n正文\nC\nB\n");
    f.exec("add", "--", current);
    f.exec("commit", "-qm", "当前稿");
    const head = f.exec("rev-parse", "HEAD").trim();
    writeFileSync(join(f.root, current), "尚未提交的工作区");
    const before = () => [
      f.exec("rev-parse", "HEAD"),
      f.exec("ls-files", "--stage"),
      readFileSync(join(f.root, current), "utf8"),
    ];
    const original = before();
    const request = { kind: "document-commits" as const, path: current, limit: 1 };
    const p = await readDocumentCommits(f.git, request, () => true, f.owner);
    expect(p.state).toBe("ready");
    expect(p.entries.map((e) => e.id)).toEqual([head]);
    expect(p.next).toBeTruthy();
    const p2 = await readDocumentCommits(f.git, { ...request, cursor: p.next! }, () => true, f.owner);
    expect(p2.entries).toMatchObject([{ id: rename, path: current, oldPath: past }]);
    const p3 = await readDocumentCommits(f.git, { ...request, cursor: p2.next! }, () => true, f.owner);
    expect(p3.entries).toMatchObject([{ id: first, path: past, oldPath: null }]);
    expect(p3.next).toBeNull();
    expect(before()).toEqual(original);
    f.setScope("下一工作台连接");
    await expect(readDocumentCommits(f.git, { ...request, cursor: p.next! }, () => true, f.owner)).rejects.toThrow();
  } finally {
    f.close();
  }
});
test("用 NUL 解析来自其他平台的改名，保留路径里的换行和制表符并复查旧名权限", async () => {
  const head = "a".repeat(40);
  const oldPath = "以前/稿子\t#1.md";
  const path = "今天/札记\n#.md";
  const git = async (args: string[]) => ({
    code: 0,
    stdout: args.includes("log")
      ? ["", head, "2026-01-01T08:00:00+08:00", "改名", "\nR100", oldPath, path, ""].join("\0")
      : head,
  });
  const owner = { pager: new GitHistoryPager(), current: async () => ({ scope: "fixture", canContinue: true }) };
  const request = { kind: "document-commits" as const, path, limit: 2 };
  expect((await readDocumentCommits(git, request, () => true, owner)).entries).toMatchObject([{ path, oldPath }]);
  expect(await readDocumentCommits(git, request, (p) => p !== oldPath, owner)).toMatchObject({
    boundary: "limited",
    entries: [],
  });
});

test("尚无提交/本文件无记录分开，改名越过不可读旧路径时不显示名字、提交或更老条目", async () => {
  const f = fixture();
  try {
    const request = { kind: "document-commits" as const, path: "new.md", limit: 20 };
    expect((await readDocumentCommits(f.git, request, () => true, f.owner)).state).toBe("unborn");
    writeFileSync(join(f.root, "old.md"), "content");
    f.exec("add", "--", "old.md");
    f.exec("commit", "-qm", "旧名");
    f.exec("mv", "old.md", "new.md");
    f.exec("commit", "-qm", "改名条目");
    const scoped = await readDocumentCommits(f.git, request, (p) => p !== "old.md", f.owner);
    expect(scoped.entries).toEqual([]);
    expect(scoped.next).toBeNull();
    expect(scoped.boundary).toBe("limited");
    expect(JSON.stringify(scoped)).not.toContain("old.md");
    const empty = await readDocumentCommits(f.git, { ...request, path: "另一个.md" }, () => true, f.owner);
    expect(empty.state).toBe("ready");
    expect(empty.entries).toEqual([]);
    expect(empty.boundary).toBe("complete");
  } finally {
    f.close();
  }
});
