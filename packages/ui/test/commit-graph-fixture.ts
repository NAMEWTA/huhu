import { execFileSync } from "node:child_process";
import { existsSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** U09/U14 share one topology. Supply a fresh test vault with no checkout or user files. */
export function initGraphRepository(root: string) {
  if (existsSync(join(root, ".git"))) throw new Error("图谱样例需要独立的空白测试目录。");
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main", "--template=");
  git("config", "user.name", "Git Graph Fixture");
  git("config", "user.email", "graph@example.invalid");
  git("config", "commit.gpgsign", "false");
  return git;
}

export function seedCommitGraph(root: string, git = initGraphRepository(root)) {
  const write = (name: string, content: string | Buffer) => writeFileSync(join(root, name), content, { flag: "wx" });
  write("old.md", "根文件\n");
  write("remove.md", "删除前正文\n");
  git("add", "old.md", "remove.md");
  git("commit", "-qm", "初始提交");
  const base = git("rev-parse", "HEAD");
  git("switch", "-qc", "side");
  renameSync(join(root, "old.md"), join(root, "renamed.md"));
  write("cover.png", Buffer.from([0, 255, 34]));
  write("restricted.txt", "不展示");
  git("add", "-A", "--", "old.md", "renamed.md", "cover.png", "restricted.txt");
  git("commit", "-qm", "侧边变更");
  const side = git("rev-parse", "HEAD");
  git("tag", "-am", "标签说明", "v1");
  git("update-ref", "refs/remotes/origin/side", side);
  git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/side");
  git("switch", "-q", "main");
  git("rm", "-q", "remove.md");
  write("main.md", "主线\n第二行\n");
  git("add", "main.md");
  git("commit", "-qm", "主线变更");
  const main = git("rev-parse", "HEAD");
  git("merge", "-q", "--no-ff", "-m", "合并分叉", "side");
  const head = git("rev-parse", "HEAD");
  write("uncommitted.md", "未提交\n");
  return { base, side, main, head };
}

/** Real Git objects, fixed timestamps and recurring octopus merges, with no user worktree content. */
export function seedLargeCommitGraph(root: string, count: number) {
  if (!Number.isInteger(count) || count < 1) throw new Error("图谱样例提交数量无效。");
  const commands: string[] = [];
  let main = 0;
  let sideA = 0;
  let sideB = 0;
  for (let i = 1; i <= count; i++) {
    let branch = "main";
    const parents = main ? [main] : [];
    if (i % 40 === 20) {
      branch = "side-a";
      sideA = i;
    } else if (i % 40 === 21) {
      branch = "side-b";
      sideB = i;
    } else {
      if (i % 40 === 0) parents.push(sideA, sideB);
      main = i;
    }
    const subject = `History fixture ${i}`;
    commands.push(
      `commit refs/heads/${branch}`,
      `mark :${i}`,
      `committer Git Graph Fixture <graph@example.invalid> ${1700000000 + i} +0000`,
      `data ${Buffer.byteLength(subject)}`,
      subject,
      ...parents.map((parent, index) => `${index === 0 ? "from" : "merge"} :${parent}`),
      "",
    );
  }
  commands.push("done", "");
  execFileSync("git", ["-C", root, "fast-import", "--quiet"], { input: commands.join("\n"), encoding: "utf8" });
}
