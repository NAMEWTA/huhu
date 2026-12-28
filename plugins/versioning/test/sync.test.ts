import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { VaultFiles } from "@huhu/vault";
import { afterEach, describe, expect, test, vi } from "vitest";
import { NotesDisplayPreferences } from "../../notes/src/engine/display-preferences.js";
import { taskSyncValidation } from "../../tasks/src/engine/task-sync-validation.js";
import { GitRunner } from "../src/engine/git.js";
import { VaultGit } from "../src/engine/repo.js";
import { DEFAULT_SYNC, VaultSync, classify } from "../src/engine/sync.js";
import { sshCredentials, sshFiles } from "./fixtures/ssh-credentials.js";

// Windows 上每次 git 调用都要几百毫秒，一个用例里有几十次：默认的 5 秒不够
vi.setConfig({ testTimeout: 60_000 });

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); // Windows 上 git 子进程刚退出时目录可能还被占着
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-sy-"));
  dirs.push(d);
  return d;
};
const put = (root: string, rel: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), text);
};
const git = (root: string, ...args: string[]) =>
  execFileSync("git", ["-C", root, "-c", "core.quotepath=false", "-c", "core.autocrlf=false", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
    },
  });

async function twoVaults(validateTasks = false) {
  const remote = tmp();
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", remote]);
  const a = (() => {
    const root = tmp();
    return { root };
  })();
  await new VaultGit(a.root).init();
  git(a.root, "checkout", "-q", "-b", "main");
  const sync = (root: string) =>
    new VaultSync(
      root,
      undefined,
      {},
      undefined,
      false,
      undefined,
      undefined,
      undefined,
      validateTasks ? taskSyncValidation(root) : undefined,
    );
  const asy = sync(a.root);
  asy.update({ remote, branch: "main", mode: "full" });
  // B 是另一台设备上的空副本：只做 git init，首次拉取时不能与本地同名文件冲突
  const broot = tmp();
  execFileSync("git", ["init", "-q", "--initial-branch=main", broot]);
  const bsy = sync(broot);
  bsy.update({ remote, branch: "main", mode: "full" });
  return { remote, a: { root: a.root, sync: asy }, b: { root: broot, sync: bsy } };
}

test("B04 同步确认绑定同名文件字节、手工暂存、单次意图与目标", async () => {
  const { a, remote } = await twoVaults();
  const file = "Notes/draft.md";
  put(a.root, file, "initial");
  await a.sync.run("sync");
  const original = git(a.root, "rev-parse", "HEAD").trim();
  put(a.root, file, "staged");
  git(a.root, "add", file);
  put(a.root, file, "draft1");
  const before = () => readFileSync(path.join(a.root, ".git", "index"));
  const index = before();
  const preview = async () => {
    const result = await a.sync.preview(undefined, undefined, undefined, { mode: "sync", owner: "desktop" });
    expect(result.confirmation).toMatchObject({
      mode: "sync",
      localBranch: "main",
      willCommitWorktree: true,
      integration: "none",
      outgoing: { commits: [], paths: [] },
    });
    return { id: result.confirmation!.id, owner: "desktop" };
  };
  const run = (approval: { id: string; owner: string }) =>
    a.sync.run("sync", undefined, undefined, undefined, approval);
  const draft = await preview();
  expect(before()).toEqual(index);
  put(a.root, file, "draft2");
  await expect(run(draft)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  const next = await preview();
  git(a.root, "add", file);
  await expect(run(next)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  const destination = await preview();
  git(a.root, "remote", "set-url", "--push", "origin", tmp());
  await expect(run(destination)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  git(a.root, "config", "--unset", "remote.origin.pushurl");
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(original);
  expect(git(remote, "rev-parse", "main").trim()).toBe(original);
  put(a.root, file, "draft3");
  const current = await preview();
  await expect(run({ ...current, owner: "other" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  await expect(run(current)).resolves.toMatchObject({ committed: true, pushed: true, pulled: false });
  expect(git(remote, "show", "main:" + file)).toBe("draft3");
  expect(git(a.root, "show", ":" + file)).toBe("draft2");
  await expect(run(current)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
});

test("B07 首次保存和后续改稿均不改变默认同步清单、确认或远端；外部暂存不能被吞掉", async () => {
  const { a, remote } = await twoVaults();
  const file = ".huhu/notes/ui-preferences.json";
  const sibling = file + ".notes";
  put(a.root, sibling, "ordinary");
  put(a.root, "visible.md", "content");
  const preferences = new NotesDisplayPreferences(new VaultFiles(a.root), file);
  const before = await a.sync.preview();
  expect(before.push).toEqual(expect.arrayContaining([sibling, "visible.md"]));
  const first = await preferences.replace("/visible.md", "missing", () => {});
  const review = await a.sync.preview(undefined, undefined, undefined, { mode: "sync", owner: "desktop" });
  expect(review.push).toEqual(before.push);
  expect(review.skipped).toEqual(before.skipped);
  const second = await preferences.replace("/.agents/skills/fixture/", first.version, () => {});
  await expect(
    a.sync.run("sync", undefined, undefined, undefined, {
      owner: "desktop",
      id: review.confirmation!.id,
    }),
  ).resolves.toMatchObject({ committed: true, pushed: true });
  const published = git(remote, "rev-parse", "main");
  const sent = git(remote, "ls-tree", "-r", "--name-only", "-z", "main").split("\0");
  expect(sent).not.toContain(file);
  expect(sent).toEqual(expect.arrayContaining([sibling, "visible.md"]));
  expect(preferences.get()).toEqual(second);
  git(a.root, "add", "-f", "--", file);
  const staged = git(a.root, "show", ":" + file);
  await expect(a.sync.run("sync")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(git(a.root, "show", ":" + file)).toBe(staged);
  expect(git(remote, "rev-parse", "main")).toBe(published);
});

test("B07 已跟踪和远端引入的显示偏好不能自动从索引移除、推送或覆盖本地文件", async () => {
  const { a, b, remote } = await twoVaults();
  const file = ".huhu/notes/UI-Preferences.json";
  put(a.root, file, "pre-existing");
  git(a.root, "add", "-f", "--", file);
  git(a.root, "commit", "-qm", "external");
  const head = git(a.root, "rev-parse", "HEAD");
  put(a.root, file, "local edit");
  await expect(a.sync.run("sync")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(git(a.root, "rev-parse", "HEAD")).toBe(head);
  expect(git(a.root, "show", ":" + file)).toBe("pre-existing");
  expect(readFileSync(path.join(a.root, file), "utf8")).toBe("local edit");
  expect(git(remote, "for-each-ref", "refs/heads/")).toBe("");
  git(a.root, "push", "-q", remote, "HEAD:main");
  await expect(b.sync.run("pull")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(existsSync(path.join(b.root, file))).toBe(false);
  expect(git(b.root, "for-each-ref", "refs/heads/")).toBe("");
});

test("B07 拉取拒绝以同名目录占据显示偏好文件，保留本地索引和偏好写入能力", async () => {
  const { a, b, remote } = await twoVaults();
  const file = ".huhu/notes/ui-preferences.json";
  const child = file + "/nested/unwanted.md";
  put(a.root, child, "foreign");
  git(a.root, "add", "-f", "--", child);
  git(a.root, "commit", "-qm", "external directory");
  git(a.root, "push", "-q", remote, "HEAD:main");
  const index = git(b.root, "ls-files", "--stage", "-z");
  await expect(b.sync.run("pull")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(git(b.root, "ls-files", "--stage", "-z")).toBe(index);
  expect(git(b.root, "for-each-ref", "refs/heads/")).toBe("");
  expect(existsSync(path.join(b.root, file))).toBe(false);
  const preferences = new NotesDisplayPreferences(new VaultFiles(b.root), file);
  const saved = await preferences.replace("/private/", "missing", () => {});
  expect(preferences.get()).toEqual(saved);
});

test("B07 默认同步跳过显示偏好同名目录，保留相近目录和 SSH 凭据", async () => {
  const { a, b } = await twoVaults();
  const reserved = ".huhu/notes/UI-Preferences.json";
  const child = reserved + "/nested/unwanted.md";
  const sibling = ".huhu/notes/ui-preferences.json.notes/nested/keep.md";
  const shared = sshFiles(await sshCredentials());
  put(a.root, child, "local");
  put(a.root, sibling, "keep");
  for (const [file, bytes] of shared) put(a.root, file, bytes.toString("utf8"));
  const preview = await a.sync.preview();
  expect(preview.push).not.toContain(child);
  expect(preview.skipped.map((entry) => entry.path)).not.toContain(child);
  expect(preview.push).toContain(sibling);
  await a.sync.run("sync");
  await b.sync.run("pull");
  expect(readFileSync(path.join(a.root, child), "utf8")).toBe("local");
  expect(existsSync(path.join(b.root, reserved))).toBe(false);
  expect(readFileSync(path.join(b.root, sibling), "utf8")).toBe("keep");
  for (const [file, bytes] of shared) expect(readFileSync(path.join(b.root, file))).toEqual(bytes);
});

test("B04 保存后台历史不改变同步边界，主机信任记录不会跟随密码推送", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/draft.md", "saved");
  // Exercise a pre-existing user repo without HUHU's generated history exclusion.
  put(a.root, ".gitignore", "*.tmp\n");
  put(a.root, ".huhu/history/pending/test", "pending");
  put(a.root, ".huhu/ssh/known_hosts", "synthetic host signature");
  const review = await a.sync.preview(undefined, undefined, undefined, { mode: "push", owner: "desktop" });
  expect(review.skipped.map((e) => e.path)).toContain(".huhu/history/");
  expect(review.skipped.map((e) => e.path)).toContain(".huhu/ssh/known_hosts");
  rmSync(path.join(a.root, ".huhu/history/pending/test"));
  put(a.root, ".huhu/history/git/objects/aa/version", "saved history");
  const result = await a.sync.run("push", undefined, undefined, undefined, {
    owner: "desktop",
    id: review.confirmation!.id,
  });
  expect(result).toMatchObject({ committed: true, pushed: true, pulled: false });
  expect(git(remote, "show", "main:Notes/draft.md")).toBe("saved");
  expect(git(remote, "ls-tree", "-r", "--name-only", "main")).not.toMatch(/history|known_hosts/);
  expect(readFileSync(path.join(a.root, ".huhu/ssh/known_hosts"), "utf8")).toBe("synthetic host signature");
});

test("B04 手动预览只取对端对象，保留配置、跟踪引用和 FETCH_HEAD，仍可逐文件查看", async () => {
  const { a, b, remote } = await twoVaults();
  const file = "Notes/remote.md";
  put(a.root, file, "incoming");
  await a.sync.run("sync");
  const state = () => ({
    config: readFileSync(path.join(b.root, ".git/config"), "utf8"),
    refs: git(b.root, "for-each-ref"),
    fetched: existsSync(path.join(b.root, ".git/FETCH_HEAD")),
  });
  const initial = state();
  const preview = await b.sync.preview(undefined, undefined, undefined, { mode: "pull", owner: "desktop" });
  expect(state()).toEqual(initial);
  expect(preview.comparison.remote).toBe(git(remote, "rev-parse", "main").trim());
  await expect(
    b.sync.previewFile(preview.comparison, "pull", file, new AbortController().signal),
  ).resolves.toMatchObject({ after: { kind: "text", text: "incoming" } });
  expect(state()).toEqual(initial);
  await expect(
    b.sync.run("pull", undefined, undefined, undefined, { owner: "desktop", id: preview.confirmation!.id }),
  ).resolves.toMatchObject({ pulled: true, pushed: false });
  expect(git(b.root, "show", "HEAD:" + file)).toBe("incoming");
});

test("B04 更换同步目标在确认时才绑定，确认前手改 origin 会被拒绝", async () => {
  const { a, remote } = await twoVaults();
  const next = tmp();
  git(next, "init", "--bare", "-q", "--initial-branch=main");
  put(a.root, "Notes/first.md", "original");
  await a.sync.run("sync");
  const prior = git(a.root, "rev-parse", "HEAD");
  a.sync.update({ remote: next });
  put(a.root, "Notes/first.md", "changed");
  const inspect = async () => ({
    owner: "desktop",
    id: (await a.sync.preview(undefined, undefined, undefined, { mode: "push", owner: "desktop" })).confirmation!.id,
  });
  const send = (approval: { owner: string; id: string }) =>
    a.sync.run("push", undefined, undefined, undefined, approval);
  const pending = await inspect();
  expect(git(a.root, "remote", "get-url", "origin").trim()).toBe(remote);
  const other = tmp();
  git(a.root, "remote", "set-url", "origin", other);
  await expect(send(pending)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(git(a.root, "remote", "get-url", "origin").trim()).toBe(other);
  expect(git(a.root, "rev-parse", "HEAD")).toBe(prior);
  git(a.root, "remote", "set-url", "origin", remote);
  await expect(send(await inspect())).resolves.toMatchObject({ committed: true, pushed: true });
  expect(git(a.root, "remote", "get-url", "origin").trim()).toBe(next);
  expect(git(remote, "show", "main:Notes/first.md")).toBe("original");
  expect(git(next, "show", "main:Notes/first.md")).toBe("changed");
});

test.each(["sync", "pull"] as const)("B04 分叉后 %s 预览和回执区分工作文件与新建合并提交", async (mode) => {
  const { a, b, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base");
  await a.sync.run("sync");
  await b.sync.run("pull");
  put(a.root, "Notes/local.md", "already committed");
  git(a.root, "add", "--", "Notes/local.md");
  git(a.root, "-c", "commit.gpgSign=false", "commit", "-qm", "local");
  const local = git(a.root, "rev-parse", "HEAD").trim();
  put(b.root, "Notes/theirs.md", "incoming");
  await b.sync.run("push");
  const theirs = git(remote, "rev-parse", "main").trim();
  const owner = "desktop";
  const preview = await a.sync.preview(undefined, undefined, undefined, { mode, owner });
  expect(preview.push).toEqual([]);
  expect(preview.pull).toContain("Notes/theirs.md");
  expect.soft(preview.confirmation).toMatchObject({
    willCommitWorktree: false,
    integration: "merge",
    outgoing: mode === "pull" ? { commits: [], paths: [] } : { commits: [local], paths: ["Notes/local.md"] },
  });
  const receipt = await a.sync.run(mode, undefined, undefined, undefined, { owner, id: preview.confirmation!.id });
  expect(git(a.root, "show", "-s", "--format=%P", "HEAD").trim()).toBe(local + " " + theirs);
  const merged = git(a.root, "rev-parse", "HEAD").trim();
  expect(git(remote, "rev-parse", "main").trim()).toBe(mode === "pull" ? theirs : merged);
  expect(git(a.root, "show", "HEAD:Notes/theirs.md")).toBe("incoming");
  expect(git(a.root, "show", "HEAD:Notes/local.md")).toBe("already committed");
  expect(receipt).toEqual({ committed: true, pushed: mode === "sync", pulled: true });
});

test("B04 已提交后删除的路径也出现在普通推送确认中，快进拉取不误报合并提交", async () => {
  const { a, b, remote } = await twoVaults();
  put(a.root, "Notes/start.md", "base");
  await a.sync.run("sync");
  await b.sync.run("pull");
  const name = "Notes/空 格.md";
  put(a.root, name, "first");
  git(a.root, "add", "--", name);
  git(a.root, "-c", "commit.gpgSign=false", "commit", "-qm", "add");
  const add = git(a.root, "rev-parse", "HEAD").trim();
  git(a.root, "rm", "--", name);
  git(a.root, "-c", "commit.gpgSign=false", "commit", "-qm", "delete");
  const del = git(a.root, "rev-parse", "HEAD").trim();
  const owner = "desktop";
  const review = await a.sync.preview(undefined, undefined, undefined, { mode: "push", owner });
  expect(review.push).toEqual([]);
  expect(review.confirmation).toMatchObject({
    willCommitWorktree: false,
    integration: "none",
    outgoing: { commits: [del, add], paths: [name] },
  });
  const sent = await a.sync.run("push", undefined, undefined, undefined, { owner, id: review.confirmation!.id });
  expect(sent).toMatchObject({ committed: false, pushed: true });
  expect(git(remote, "show", add + ":" + name)).toBe("first");
  const next = await b.sync.preview(undefined, undefined, undefined, { mode: "pull", owner });
  expect(next.confirmation).toMatchObject({
    willCommitWorktree: false,
    integration: "fast-forward",
    outgoing: { commits: [], paths: [] },
  });
  await expect(
    b.sync.run("pull", undefined, undefined, undefined, { owner, id: next.confirmation!.id }),
  ).resolves.toEqual({ committed: false, pulled: true, pushed: false });
  expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(del);
});

test.each(["edit", "remove"] as const)("B04 阻止普通预览发送排除文件的在途历史 %s", async (change) => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base");
  await a.sync.run("sync");
  const before = git(remote, "rev-parse", "main");
  const file = "fixture.bin";
  put(a.root, file, "private V1");
  git(a.root, "add", "--", file);
  git(a.root, "-c", "commit.gpgSign=false", "commit", "-qm", "private");
  if (change === "remove") {
    git(a.root, "rm", "--", file);
    git(a.root, "-c", "commit.gpgSign=false", "commit", "-qm", "remove");
  } else put(a.root, file, "private V2");
  a.sync.update({ exclude: [file] });
  const prior = git(a.root, "rev-parse", "HEAD");
  await expect(
    a.sync.preview(undefined, undefined, undefined, { mode: "sync", owner: "desktop" }),
  ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(git(remote, "rev-parse", "main")).toBe(before);
  expect(git(a.root, "rev-parse", "HEAD")).toBe(prior);
  if (change === "edit") expect(readFileSync(path.join(a.root, file), "utf8")).toBe("private V2");
});

test("B04 普通推送在最后一刻改写 origin 也只发送到核准的目标", async () => {
  const { a, remote } = await twoVaults();
  const other = tmp();
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", other]);
  put(a.root, "Notes/target.md", "one destination");
  const owner = "desktop";
  const preview = await a.sync.preview(undefined, undefined, undefined, { mode: "push", owner });
  const run = GitRunner.prototype.run;
  let switched = false;
  const intercept = vi.spyOn(GitRunner.prototype, "run").mockImplementation(function (this: GitRunner, args, opts) {
    if (args.includes("push")) {
      git(a.root, "config", "remote.origin.pushurl", other);
      switched = true;
    }
    return run.call(this, args, opts);
  });
  try {
    await a.sync.run("push", undefined, undefined, undefined, { owner, id: preview.confirmation!.id });
  } finally {
    intercept.mockRestore();
  }
  expect(switched).toBe(true);
  expect(git(other, "for-each-ref")).toBe("");
  expect(git(remote, "rev-parse", "main")).toBe(git(a.root, "rev-parse", "HEAD"));
  expect(git(a.root, "remote", "get-url", "--push", "origin").trim()).toBe(other);
});

test("B04 新增排除规则后只继承已在目标的同一文件版本", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "fixture.bin", "common");
  await a.sync.run("sync");
  a.sync.update({ exclude: ["fixture.bin"] });
  put(a.root, "fixture.bin", "private");
  put(a.root, "Notes/next.md", "new");
  const owner = "desktop";
  const preview = await a.sync.preview(undefined, undefined, undefined, { mode: "push", owner });
  const result = await a.sync.run("push", undefined, undefined, undefined, { owner, id: preview.confirmation!.id });
  expect(result.pushed).toBe(true);
  expect(git(remote, "show", "main:fixture.bin")).toBe("common");
  expect(git(remote, "show", "main:Notes/next.md")).toBe("new");
  expect(readFileSync(path.join(a.root, "fixture.bin"), "utf8")).toBe("private");
});

test("B04 对端在同步确认前前移或分叉时拒绝先提交", async () => {
  const { a, b, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base");
  await a.sync.run("sync");
  await b.sync.run("pull");
  const head = git(a.root, "rev-parse", "HEAD");
  put(a.root, "Notes/base.md", "local");
  const preview = await a.sync.preview(undefined, undefined, undefined, { mode: "sync", owner: "desktop" });
  put(b.root, "Notes/base.md", "peer");
  await b.sync.run("push");
  await expect(
    a.sync.run("sync", undefined, undefined, undefined, { owner: "desktop", id: preview.confirmation!.id }),
  ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(git(a.root, "rev-parse", "HEAD")).toBe(head);
  expect(git(remote, "show", "main:Notes/base.md")).toBe("peer");
});

test("只推送预览的已提交 HEAD，保留同一文件的部分暂存、工作副本及未跟踪项", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base\n");
  await a.sync.run("sync");
  const upstream = git(remote, "rev-parse", "main").trim();
  put(a.root, "Notes/base.md", "committed\n");
  git(a.root, "add", "--", "Notes/base.md");
  git(a.root, "commit", "-qm", "explicit commit");
  const head = git(a.root, "rev-parse", "HEAD").trim();
  put(a.root, "Notes/base.md", "staged\n");
  git(a.root, "add", "--", "Notes/base.md");
  put(a.root, "Notes/base.md", "worktree\n");
  put(a.root, "Notes/untracked.md", "untracked\n");
  const index = readFileSync(path.join(a.root, ".git", "index"));

  const preview = await a.sync.previewPushHead();
  expect(preview.approval).toMatchObject({ head, upstream, branch: "main", localBranch: "main", remote });
  expect(preview.commits).toEqual([head]);
  expect(preview.paths).toEqual(["Notes/base.md"]);
  expect(git(remote, "rev-parse", "main").trim()).toBe(upstream);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);

  const pushed = await a.sync.pushHead(preview.approval);
  expect(pushed).toEqual({ head, remoteHead: head, pushed: true, pulled: false, committed: false });
  expect(git(remote, "rev-parse", "main").trim()).toBe(head);
  expect(git(remote, "show", "main:Notes/base.md")).toBe("committed\n");
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(head);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
  expect(git(a.root, "show", ":Notes/base.md")).toBe("staged\n");
  expect(readFileSync(path.join(a.root, "Notes/base.md"), "utf8")).toBe("worktree\n");
  expect(readFileSync(path.join(a.root, "Notes/untracked.md"), "utf8")).toBe("untracked\n");
  expect((await a.sync.previewPushHead()).commits).toEqual([]);
});

test("只推送的远端预览可用于新配置的空 bare 目标，不改变本地 Git 配置", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/first.md", "first\n");
  git(a.root, "add", "Notes/first.md");
  git(a.root, "commit", "-qm", "first");
  const parent = git(a.root, "rev-parse", "HEAD").trim();
  put(a.root, "Notes/first.md", "second\n");
  git(a.root, "commit", "-qam", "second");
  const head = git(a.root, "rev-parse", "HEAD").trim();
  const config = readFileSync(path.join(a.root, ".git", "config"));
  const observed = vi.spyOn(GitRunner.prototype, "run");
  const checkReads = () => {
    const calls = observed.mock.calls.map(([args]) => args);
    expect(calls.filter(([op]) => op === "rev-list")).toEqual([["rev-list", "--max-count=1001", head]]);
    expect(calls.filter(([op]) => op === "ls-tree")).toEqual([
      ["ls-tree", "-rz", head],
      ["ls-tree", "-rz", parent],
    ]);
    observed.mockClear();
  };
  try {
    const preview = await a.sync.previewPushHead();
    expect(preview.approval).toMatchObject({ upstream: null, head, remote });
    expect(preview.commits).toEqual([head, parent]);
    expect(preview.paths).toEqual(["Notes/first.md"]);
    expect(readFileSync(path.join(a.root, ".git", "config"))).toEqual(config);
    checkReads();
    expect(await a.sync.pushHead(preview.approval)).toMatchObject({ pushed: true, remoteHead: head });
    expect(git(remote, "rev-parse", "main").trim()).toBe(head);
    expect(git(remote, "show", "main^:Notes/first.md").trim()).toBe("first");
    expect(git(remote, "show", "main:Notes/first.md").trim()).toBe("second");
    expect(readFileSync(path.join(a.root, ".git", "config"))).toEqual(config);
    checkReads();
  } finally {
    observed.mockRestore();
  }
});

test("只推送在另一设备先更新目标或本地另做提交时拒绝旧预览，不拉取或合并", async () => {
  const { a, b, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base\n");
  await a.sync.run("sync");
  await b.sync.run("pull");

  put(a.root, "Notes/local.md", "local\n");
  git(a.root, "add", "Notes/local.md");
  git(a.root, "commit", "-qm", "local");
  const stale = await a.sync.previewPushHead();
  put(a.root, "Notes/later.md", "later\n");
  git(a.root, "add", "Notes/later.md");
  git(a.root, "commit", "-qm", "later");
  const head = git(a.root, "rev-parse", "HEAD").trim();
  await expect(a.sync.pushHead(stale.approval)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  const preview = await a.sync.previewPushHead();
  put(b.root, "Notes/remote.md", "other device\n");
  await b.sync.run("sync");
  const other = git(remote, "rev-parse", "main").trim();
  const index = readFileSync(path.join(a.root, ".git", "index"));
  await expect(a.sync.pushHead(preview.approval)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  await expect(a.sync.previewPushHead()).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(git(remote, "rev-parse", "main").trim()).toBe(other);
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(head);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
  expect(existsSync(path.join(a.root, "Notes/remote.md"))).toBe(false);
});

test("只推送需要配置目标，且取消后改换同步配置要求重新预览", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base\n");
  await a.sync.run("sync");
  put(a.root, "Notes/local.md", "local\n");
  git(a.root, "add", "Notes/local.md");
  git(a.root, "commit", "-qm", "local");
  const upstream = git(remote, "rev-parse", "main").trim();
  const preview = await a.sync.previewPushHead();
  a.sync.update({ remote: "" });
  await expect(a.sync.previewPushHead()).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await expect(a.sync.pushHead(preview.approval)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(git(remote, "rev-parse", "main").trim()).toBe(upstream);
});

test("实际同一固定 HEAD 的批准属于当前选择者，只消费一次且原意图回查不二写", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base\n");
  await a.sync.run("sync");
  const upstream = git(remote, "rev-parse", "main").trim();
  const count = Number(git(remote, "rev-list", "--count", "main").trim());
  put(a.root, "Notes/local.md", "待选择的已提交内容\n");
  git(a.root, "add", "--", "Notes/local.md");
  git(a.root, "commit", "-qm", "ordinary approval fixture");
  const head = git(a.root, "rev-parse", "HEAD").trim();
  put(a.root, "Notes/staged.md", "用户独立暂存\n");
  git(a.root, "add", "--", "Notes/staged.md");
  const index = readFileSync(path.join(a.root, ".git", "index"));

  const preview = await a.sync.previewPushHead(undefined, undefined, "owner-a");
  await expect(a.sync.inspectPushHead(preview.approval)).rejects.toMatchObject({
    code: "INTERNAL",
    details: { outcome: "unknown", previewId: preview.approval.id },
  });
  await expect(a.sync.pushHead(preview.approval, undefined, undefined, "owner-b")).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  expect(git(remote, "rev-parse", "main").trim()).toBe(upstream);
  const outcome = await Promise.allSettled([
    a.sync.pushHead(preview.approval, undefined, undefined, "owner-a"),
    a.sync.pushHead(preview.approval, undefined, undefined, "owner-a"),
  ]);
  const receipt = { head, remoteHead: head, pushed: true, pulled: false, committed: false };
  expect(outcome[0]).toEqual({ status: "fulfilled", value: receipt });
  expect(outcome[1]).toMatchObject({ status: "rejected", reason: { code: "VERSION_CONFLICT" } });
  expect(Number(git(remote, "rev-list", "--count", "main").trim())).toBe(count + 1);
  const refs = git(remote, "show-ref");
  await expect(a.sync.inspectPushHead(preview.approval)).resolves.toEqual(receipt);
  expect(git(remote, "show-ref")).toBe(refs);
  expect(Number(git(remote, "rev-list", "--count", "main").trim())).toBe(count + 1);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(head);
});

test("实际取消或普通授权回查拒绝的固定 HEAD 不发送，已经消费的批准不可再发", async () => {
  const { a, remote } = await twoVaults();
  put(a.root, "Notes/base.md", "base\n");
  await a.sync.run("sync");
  const upstream = git(remote, "rev-parse", "main").trim();
  put(a.root, "Notes/local.md", "已提交的普通内容\n");
  git(a.root, "add", "--", "Notes/local.md");
  git(a.root, "commit", "-qm", "ordinary cancellation fixture");
  const head = git(a.root, "rev-parse", "HEAD").trim();
  const index = readFileSync(path.join(a.root, ".git", "index"));
  const cancelled = await a.sync.previewPushHead(undefined, undefined, "owner-a");
  const abort = new AbortController();
  abort.abort();
  await expect(a.sync.pushHead(cancelled.approval, abort.signal, undefined, "owner-a")).rejects.toBeDefined();
  await expect(a.sync.pushHead(cancelled.approval, undefined, undefined, "owner-a")).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  expect(git(remote, "rev-parse", "main").trim()).toBe(upstream);

  const denied = await a.sync.previewPushHead(undefined, undefined, "owner-a");
  const revoked = errors.permissionDenied("普通测试已撤回授权");
  await expect(
    a.sync.pushHead(
      denied.approval,
      undefined,
      () => {
        throw revoked;
      },
      "owner-a",
    ),
  ).rejects.toBe(revoked);
  await expect(a.sync.pushHead(denied.approval, undefined, undefined, "owner-a")).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  expect(git(remote, "rev-parse", "main").trim()).toBe(upstream);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(head);

  const fresh = await a.sync.previewPushHead(undefined, undefined, "owner-a");
  await expect(a.sync.pushHead(fresh.approval, undefined, undefined, "owner-a")).resolves.toMatchObject({
    head,
    remoteHead: head,
    pushed: true,
    pulled: false,
    committed: false,
  });
  expect(git(remote, "rev-parse", "main").trim()).toBe(head);
  expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
});

const taskMarkdown = (id: string, prerequisites: string[] = []) => `---
huhu: { kind: task, id: ${id}, schema: 3 }
title: ${id}
type: human
status: open
completedAt: null
prerequisiteIds: ${JSON.stringify(prerequisites)}
origin: { kind: desktop }
createdAt: 2026-12-02T00:00:00Z
updatedAt: 2026-12-02T00:00:00Z
---

<task>

正文

</task>
`;

test.each(["cycle", "orphan"] as const)("两份有效离线任务图合出 %s 时，阻止发布并按整文件解决冲突", async (issue) => {
  const { a, b, remote } = await twoVaults(true);
  const first = ".huhu/tasks/items/A.md";
  const second = ".huhu/tasks/items/B.md";
  put(a.root, first, taskMarkdown("task-a"));
  put(a.root, second, taskMarkdown("task-b"));
  await a.sync.run("sync");
  await b.sync.run("pull");

  // A adds A → B, while B adds B → A or deletes A. Each local graph is valid by itself.
  put(a.root, second, taskMarkdown("task-b", ["task-a"]));
  if (issue === "cycle") put(b.root, first, taskMarkdown("task-a", ["task-b"]));
  else rmSync(path.join(b.root, first));
  await b.sync.run("sync");
  const remoteHead = git(remote, "rev-parse", "HEAD").trim();
  const localBytes = readFileSync(path.join(a.root, second));
  const reason = issue === "cycle" ? "依赖成环" : "不存在或无法读取";

  await expect(a.sync.run("sync")).rejects.toMatchObject({
    code: "GIT_CONFLICT",
    message: expect.stringContaining(reason),
    details: { files: expect.arrayContaining([first, second]) },
  });
  const session = (await a.sync.conflicts())!;
  expect(a.sync.status().name).toBe("conflict");
  expect(git(a.root, "rev-parse", "HEAD").trim()).toBe(session.localHead);
  expect(git(remote, "rev-parse", "HEAD").trim()).toBe(session.remoteHead);
  expect(session.remoteHead).toBe(remoteHead);
  expect(readFileSync(path.join(a.root, first), "utf8")).toBe(taskMarkdown("task-a"));
  expect(readFileSync(path.join(a.root, second))).toEqual(localBytes);
  expect(await a.sync.conflictFile(first)).toMatchObject({
    kind: "whole",
    reason: expect.stringContaining(reason),
    ours: { exists: true },
    theirs: { exists: issue === "cycle" },
  });
  expect(await a.sync.conflictFile(second)).toMatchObject({
    kind: "whole",
    ours: { preview: expect.stringContaining('prerequisiteIds: ["task-a"]') },
  });

  const invalid = [
    { path: first, whole: "theirs" },
    { path: second, whole: "ours" },
  ] as const;
  await expect(a.sync.resolveConflicts(session.id, [...invalid])).rejects.toMatchObject({
    code: "INVALID_INPUT",
    message: expect.stringContaining(reason),
  });
  expect((await a.sync.conflicts())?.id).toBe(session.id);
  const resolved = await a.sync.resolveConflicts(session.id, [
    { path: first, whole: "ours" },
    { path: second, whole: "ours" },
  ]);
  expect(resolved.pushed).toBe(true);
  expect(git(a.root, "rev-list", "--parents", "-1", "HEAD").trim().split(" ")).toEqual([
    resolved.commit,
    session.localHead,
    session.remoteHead,
  ]);
  expect(await a.sync.conflicts()).toBeNull();
  expect(git(remote, "rev-parse", "HEAD").trim()).toBe(resolved.commit);
});

test("拉取不改变任务图的提交，允许保留本地未提交的任务编辑", async () => {
  const { a, b } = await twoVaults(true);
  const localPath = ".huhu/tasks/items/A.md";
  put(a.root, localPath, taskMarkdown("task-a"));
  await a.sync.run("sync");
  await b.sync.run("pull");
  const edited = taskMarkdown("task-a").replace("正文", "尚未提交的内容");
  put(b.root, localPath, edited);
  put(a.root, "Notes/remote.md", "远端笔记");
  await a.sync.run("sync");
  expect(await b.sync.run("pull")).toMatchObject({ pulled: true });
  expect(readFileSync(path.join(b.root, localPath), "utf8")).toBe(edited);
  expect(readFileSync(path.join(b.root, "Notes/remote.md"), "utf8")).toBe("远端笔记");
});

test("另一设备合法更新任务图时，保留本机未提交任务正文并拒绝覆盖，用户结算后可重新拉取", async () => {
  const { a, b, remote } = await twoVaults(true);
  const first = ".huhu/tasks/items/A.md";
  const second = ".huhu/tasks/items/B.md";
  const initialFirst = taskMarkdown("task-a");
  const initialSecond = taskMarkdown("task-b");
  put(a.root, first, initialFirst);
  put(a.root, second, initialSecond);
  await a.sync.run("sync");
  await b.sync.run("pull");
  const remoteText = initialFirst.replace("正文", "另一设备任务正文");
  put(a.root, first, remoteText);
  await a.sync.run("sync");
  const remoteHead = git(remote, "rev-parse", "main").trim();
  const unsaved = initialSecond.replace("正文", "本机未提交任务正文");
  put(b.root, second, unsaved);
  const head = git(b.root, "rev-parse", "HEAD").trim();
  const staged = git(b.root, "ls-files", "--stage");
  const refs = git(remote, "show-ref");

  await expect(b.sync.run("pull")).rejects.toMatchObject({
    code: "INVALID_INPUT",
    message: expect.stringContaining("本地任务图有尚未提交的改动"),
  });
  expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(head);
  expect(git(b.root, "ls-files", "--stage")).toBe(staged);
  expect(readFileSync(path.join(b.root, first), "utf8")).toBe(initialFirst);
  expect(readFileSync(path.join(b.root, second), "utf8")).toBe(unsaved);
  expect(existsSync(path.join(b.root, ".git", "MERGE_HEAD"))).toBe(false);
  expect(await b.sync.conflicts()).toBeNull();
  expect(git(remote, "show-ref")).toBe(refs);

  // The synthetic user explicitly settles the local edit before retrying.
  put(b.root, second, initialSecond);
  await expect(b.sync.run("pull")).resolves.toMatchObject({ pulled: true, pushed: false, committed: false });
  expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(remoteHead);
  expect(readFileSync(path.join(b.root, first), "utf8")).toBe(remoteText);
  expect(readFileSync(path.join(b.root, second), "utf8")).toBe(initialSecond);
  expect(git(remote, "show-ref")).toBe(refs);
});

test("真实普通快进因本地未提交正文被拒绝，保留旧HEAD和暂存内容，结算后再拉取原目标", async () => {
  const { a, b, remote } = await twoVaults();
  const file = "ordinary-merge.md";
  put(a.root, file, "已确认共同正文\n");
  await a.sync.run("sync");
  await b.sync.run("pull");
  put(a.root, file, "远端新正文\n");
  await a.sync.run("sync");
  const remoteHead = git(remote, "rev-parse", "main").trim();
  const refs = git(remote, "show-ref");
  put(b.root, file, "本机尚未提交的编辑\n");
  put(b.root, "ordinary-untracked.md", "本机未跟踪文件\n");
  const head = git(b.root, "rev-parse", "HEAD").trim();
  const staged = git(b.root, "ls-files", "--stage");

  await expect(b.sync.run("pull")).rejects.toMatchObject({ code: "INTERNAL", retryable: false });
  expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(head);
  expect(git(b.root, "ls-files", "--stage")).toBe(staged);
  expect(readFileSync(path.join(b.root, file), "utf8")).toBe("本机尚未提交的编辑\n");
  expect(readFileSync(path.join(b.root, "ordinary-untracked.md"), "utf8")).toBe("本机未跟踪文件\n");
  expect(existsSync(path.join(b.root, ".git", "MERGE_HEAD"))).toBe(false);
  expect(await b.sync.conflicts()).toBeNull();
  expect(git(remote, "show-ref")).toBe(refs);

  put(b.root, file, "已确认共同正文\n");
  await expect(b.sync.run("pull")).resolves.toMatchObject({ pulled: true, pushed: false, committed: false });
  expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(remoteHead);
  expect(readFileSync(path.join(b.root, file), "utf8")).toBe("远端新正文\n");
  expect(readFileSync(path.join(b.root, "ordinary-untracked.md"), "utf8")).toBe("本机未跟踪文件\n");
  expect(git(remote, "show-ref")).toBe(refs);
});

describe("纳入范围（ACC-VS-06）", () => {
  test("同步携带 SSH 主机配置、密文和解锁文件，排除本地目录与其他凭据文件", async () => {
    const { a, b } = await twoVaults();
    const shared = sshFiles(await sshCredentials());
    const local = [".huhu/local/ssh/passphrase", ".huhu/local/deep/backup.dat", ".huhu/ssh/credentials/other.json"];
    for (const [rel, bytes] of shared) put(a.root, rel, bytes.toString("utf8"));
    for (const rel of local) put(a.root, rel, "fixture");
    await a.sync.run("sync");
    await b.sync.run("sync");
    for (const [rel, bytes] of shared) expect(readFileSync(path.join(b.root, rel)).equals(bytes), rel).toBe(true);
    for (const rel of local) expect(existsSync(path.join(b.root, rel))).toBe(false);
    expect(classify(".HUHU/Local/other", []).include).toBe(false);
  });
  test("排除一项时 SSH 主机与凭据整组跳过，不影响同一次笔记同步", async () => {
    const { a, b, remote } = await twoVaults();
    const shared = sshFiles(await sshCredentials());
    for (const [file, bytes] of shared) put(a.root, file, bytes.toString("utf8"));
    put(a.root, "Wiki/only.md", "普通笔记");
    a.sync.update({ remote, branch: "main", mode: "full", exclude: [".huhu/ssh/credentials/key.json"] });
    const preview = await a.sync.preview();
    for (const file of shared.keys()) {
      expect(preview.push).not.toContain(file);
      expect(preview.skipped).toContainEqual({ path: file, reason: expect.stringContaining("整组") });
    }
    await a.sync.run("sync");
    await b.sync.run("pull");
    expect(readFileSync(path.join(b.root, "Wiki/only.md"), "utf8")).toBe("普通笔记");
    for (const file of shared.keys()) expect(existsSync(path.join(b.root, file))).toBe(false);
    a.sync.update({ remote, branch: "main", mode: "full", exclude: [] });
    await a.sync.run("push");
    const head = git(remote, "rev-parse", "main");
    rmSync(path.join(a.root, ".huhu/ssh/credentials/key.json"));
    await expect(a.sync.run("push")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(git(remote, "rev-parse", "main")).toBe(head);
  });
  test("旧 Vault 默认同步实际远端树不包含账本正文、附件与 MCP 配置", async () => {
    const { a, b, remote } = await twoVaults();
    put(a.root, "Wiki/original.md", "已有笔记");
    await a.sync.run("sync");
    await b.sync.run("pull");
    const privateFiles = [
      ".huhu/ledger/books.json",
      ".huhu/ledger/books/00000000-0000-4000-8000-000000000001/state.json",
      ".huhu/ledger/books/00000000-0000-4000-8000-000000000001/attachments/00000000-0000-4000-8000-000000000002",
      ".huhu/mcp/sources.json",
      ".huhu/local/fixture",
      ".huhu/runtime/fixture",
      ".huhu/cache/fixture",
    ];
    for (const file of privateFiles) put(a.root, file, "synthetic-local-only");
    put(a.root, "Wiki/new.md", "显式普通笔记");
    const preview = await a.sync.preview();
    expect(preview.push).toContain("Wiki/new.md");
    for (const file of privateFiles) {
      expect(preview.push, file).not.toContain(file);
      expect(classify(file, DEFAULT_SYNC.exclude).include, file).toBe(false);
    }
    for (const file of privateFiles.slice(0, 4)) {
      expect(preview.skipped, file).toContainEqual({ path: file, reason: expect.any(String) });
    }
    expect(await a.sync.run("sync")).toMatchObject({ pushed: true });
    const remoteFiles = git(remote, "ls-tree", "-r", "--name-only", "-z", "main").split("\0");
    expect(remoteFiles).toEqual(expect.arrayContaining(["Wiki/original.md", "Wiki/new.md"]));
    for (const file of privateFiles) expect(remoteFiles, file).not.toContain(file);
    for (const prefix of [".huhu/ledger/", ".huhu/mcp/", ".huhu/local/", ".huhu/runtime/", ".huhu/cache/"])
      expect(
        remoteFiles.some((file) => file.startsWith(prefix)),
        prefix,
      ).toBe(false);
    await b.sync.run("pull");
    expect(readFileSync(path.join(b.root, "Wiki/new.md"), "utf8")).toBe("显式普通笔记");
    for (const file of privateFiles) {
      expect(existsSync(path.join(b.root, file)), file).toBe(false);
      expect(readFileSync(path.join(a.root, file), "utf8"), file).toBe("synthetic-local-only");
    }
  });
  test("default sync exclusions keep private managed knowledge local and retain ordinary Wiki paths", () => {
    for (const file of [
      ".huhu/knowledge/wiki/wiki-example01/memories/a.md",
      ".huhu/knowledge/evidence/a.md",
      ".huhu/knowledge/wiki/wiki-example01/MEMORY.md",
      ".huhu/knowledge/skill-drafts/id/SKILL.md",
    ]) {
      expect(classify(file, DEFAULT_SYNC.exclude).include, file).toBe(false);
    }
    expect(classify("Wiki/page.md", DEFAULT_SYNC.exclude).include).toBe(true);
  });
  test("Markdown/附件与白名单内的 .huhu 文件纳入；runtime/cache/drafts/operations/claims/history 跳过", () => {
    for (const p of [
      "笔记/a.md",
      "img/x.png",
      ".huhu/vault.json",
      ".huhu/settings.json",
      ".huhu/notes/identities.json",
      ".huhu/tasks/folder-tree.json",
    ])
      expect(classify(p, []).include, p).toBe(true);
    for (const p of [
      ".huhu/runtime/m/engine.json",
      ".huhu/cache/x",
      ".huhu/drafts/note.json",
      ".huhu/operations/op.json",
      ".huhu/automations/claims/k.json",
      ".huhu/tasks/dispatches/k.json",
      ".huhu/history/git/HEAD",
      ".huhu/ssh/known_hosts",
      ".huhu/ui/state.json",
      ".huhu/safe/keyring.json",
      ".huhu/tasks/folders.json",
      ".git/config",
      "笔记/.huhu-create-0b6c2f1e",
    ])
      expect(classify(p, []).include, p).toBe(false);
  });
  test("用户追加的排除规则：目录、通配符、锚定", () => {
    const ex = ["private/", "*.tmp", "/draft.md", "a/**/secret.md"];
    expect(classify("private/x.md", ex).include).toBe(false);
    expect(classify("deep/private/x.md", ex).include).toBe(false);
    expect(classify("notes/x.tmp", ex).include).toBe(false);
    expect(classify("draft.md", ex).include).toBe(false);
    expect(classify("sub/draft.md", ex).include).toBe(true);
    expect(classify("a/b/c/secret.md", ex).include).toBe(false);
    expect(classify("notes/ok.md", ex).include).toBe(true);
  });
  test("配置校验：模式、分支、以 - 开头的远端", () => {
    const s = new VaultSync(tmp());
    expect(() => s.update({ mode: "weird" as never })).toThrow();
    expect(() => s.update({ remote: "--upload-pack=x" })).toThrow();
    expect(() => s.update({ branch: "-bad" })).toThrow();
    expect(s.update({ remote: "/tmp/x.git", branch: "main", mode: "follow" })).toMatchObject({ mode: "follow" });
  });
});

describe("同步", () => {
  test("同步预览的差异使用真实分叉基线，浏览保持文件与引用，过期来源被拒绝", async () => {
    const { a, b, remote } = await twoVaults();
    const incoming = "incoming.md";
    const outgoing = "outgoing.md";
    put(a.root, incoming, "共同版本\n");
    await a.sync.run("sync");
    await b.sync.run("pull");
    const base = git(a.root, "rev-parse", "HEAD").trim();
    put(a.root, "local.md", "本地提交\n");
    git(a.root, "add", "local.md");
    git(a.root, "-c", "commit.gpgsign=false", "commit", "-qm", "本地变更");
    put(a.root, outgoing, "尚未提交\n");
    put(b.root, incoming, "远端版本\n");
    await b.sync.run("sync");
    const preview = await a.sync.preview();
    expect(preview).toMatchObject({ push: [outgoing], pull: [incoming], ahead: 1, behind: 1, comparison: { base } });
    const local = git(a.root, "show-ref");
    const upstream = git(remote, "show-ref");
    const status = git(a.root, "status", "--porcelain=v1", "-uall");
    const signal = new AbortController().signal;
    await expect(a.sync.previewFile(preview.comparison, "pull", incoming, signal)).resolves.toMatchObject({
      before: { kind: "text", text: "共同版本\n" },
      after: { kind: "text", text: "远端版本\n" },
    });
    await expect(a.sync.previewFile(preview.comparison, "push", outgoing, signal)).resolves.toMatchObject({
      before: { kind: "absent" },
      after: { kind: "text", text: "尚未提交\n" },
    });
    expect(git(a.root, "status", "--porcelain=v1", "-uall")).toBe(status);
    expect(git(a.root, "show-ref")).toBe(local);
    expect(git(remote, "show-ref")).toBe(upstream);
    git(a.root, "add", outgoing);
    git(a.root, "-c", "commit.gpgsign=false", "commit", "-qm", "新来源");
    await expect(a.sync.previewFile(preview.comparison, "pull", incoming, signal)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
  });

  test("读取普通同步预览的文件内容时区分删除、二进制和超限，原暂存与远端引用不变", async () => {
    const { a, remote } = await twoVaults();
    const deleted = "deleted.md";
    const binary = "binary.bin";
    const oversized = "oversized.md";
    put(a.root, deleted, "上次确认的正文\n");
    await a.sync.run("sync");
    rmSync(path.join(a.root, deleted));
    put(a.root, binary, "ordinary\0binary");
    put(a.root, oversized, "x".repeat(96 * 1024 + 1));
    put(a.root, "staged.md", "用户另行暂存\n");
    git(a.root, "add", "--", "staged.md");

    const preview = await a.sync.preview();
    expect(preview.push).toEqual(expect.arrayContaining([deleted, binary, oversized]));
    const status = git(a.root, "status", "--porcelain=v1", "-uall");
    const index = readFileSync(path.join(a.root, ".git", "index"));
    const local = git(a.root, "show-ref");
    const upstream = git(remote, "show-ref");
    const signal = new AbortController().signal;
    await expect(a.sync.previewFile(preview.comparison, "push", deleted, signal)).resolves.toEqual({
      kind: "file",
      before: { kind: "text", text: "上次确认的正文\n" },
      after: { kind: "absent" },
    });
    await expect(a.sync.previewFile(preview.comparison, "push", binary, signal)).resolves.toEqual({
      kind: "file",
      before: { kind: "absent" },
      after: { kind: "binary" },
    });
    await expect(a.sync.previewFile(preview.comparison, "push", oversized, signal)).resolves.toEqual({
      kind: "file",
      before: { kind: "absent" },
      after: { kind: "truncated" },
    });
    expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
    expect(git(a.root, "status", "--porcelain=v1", "-uall")).toBe(status);
    expect(git(a.root, "show-ref")).toBe(local);
    expect(git(remote, "show-ref")).toBe(upstream);
  });

  test("同步预览的旧配置或另一设备的新远端版本均拒绝读取旧比较，不改变本地暂存与已观察引用", async () => {
    const { a, b, remote } = await twoVaults();
    const incoming = "shared-preview.md";
    put(a.root, incoming, "共同正文\n");
    await a.sync.run("sync");
    await b.sync.run("pull");
    const original = await a.sync.preview();
    a.sync.update({ exclude: ["unrelated.md"] });
    const signal = new AbortController().signal;
    await expect(a.sync.previewFile(original.comparison, "push", incoming, signal)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    const current = await a.sync.preview();
    put(b.root, incoming, "另一设备的新正文\n");
    await b.sync.run("sync");
    const latest = await a.sync.preview();
    expect(latest.comparison.local).toBe(current.comparison.local);
    expect(latest.comparison.remote).not.toBe(current.comparison.remote);
    expect(latest.pull).toContain(incoming);
    const index = readFileSync(path.join(a.root, ".git", "index"));
    const local = git(a.root, "show-ref");
    const upstream = git(remote, "show-ref");
    await expect(a.sync.previewFile(current.comparison, "pull", incoming, signal)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(readFileSync(path.join(a.root, ".git", "index"))).toEqual(index);
    expect(git(a.root, "show-ref")).toBe(local);
    expect(git(remote, "show-ref")).toBe(upstream);
    await expect(a.sync.previewFile(latest.comparison, "pull", incoming, signal)).resolves.toMatchObject({
      before: { kind: "text", text: "共同正文\n" },
      after: { kind: "text", text: "另一设备的新正文\n" },
    });
  });

  test("待同步的受保护文件可查看预览状态，正文和排除文件仍不可读", async () => {
    const { a, b } = await twoVaults();
    const outgoing = ".agents/skills/local/SKILL.md";
    const incoming = ".agents/skills/remote/SKILL.md";
    const excluded = "private.md";
    a.sync.update({ exclude: [excluded] });
    put(a.root, outgoing, "受保护的本地内容\n");
    put(a.root, excluded, "已排除的内容\n");
    put(b.root, incoming, "受保护的远端内容\n");
    await b.sync.run("sync");

    const preview = await a.sync.preview();
    expect(preview.push).toContain(outgoing);
    expect(preview.pull).toContain(incoming);
    expect(preview.skipped.map(({ path }) => path)).toContain(excluded);

    const signal = new AbortController().signal;
    const restricted = { kind: "file", before: { kind: "restricted" }, after: { kind: "restricted" } };
    await expect(a.sync.previewFile(preview.comparison, "push", outgoing, signal)).resolves.toEqual(restricted);
    await expect(a.sync.previewFile(preview.comparison, "pull", incoming, signal)).resolves.toEqual(restricted);
    await expect(a.sync.previewFile(preview.comparison, "push", excluded, signal)).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
  });

  test("预览：待推送与跳过分开列出；不是仓库 / 未配置远端时给出明确错误", async () => {
    const empty = new VaultSync(tmp());
    await expect(empty.preview()).rejects.toThrow(/不是 Git 仓库/);
    const root = tmp();
    await new VaultGit(root).init();
    await expect(new VaultSync(root).preview()).rejects.toThrow(/尚未配置远端/);
    const { a } = await twoVaults();
    put(a.root, "笔记/a.md", "内容");
    put(a.root, ".huhu/runtime/m/engine.json", "{}");
    put(a.root, ".huhu/drafts/d.json", "{}");
    put(a.root, ".huhu/settings.json", "{}");
    const p = await a.sync.preview();
    expect(p.push).toEqual(expect.arrayContaining(["笔记/a.md", ".huhu/settings.json"]));
    expect(p.push.some((x) => x.includes("runtime") || x.includes("drafts"))).toBe(false);
    // runtime 被默认 .gitignore 忽略所以不出现；drafts 不在 .gitignore 中，应出现在跳过里
    expect(p.skipped.map((s) => s.path)).toContain(".huhu/drafts/d.json");
  });

  test("A 推送，B 拉取：只带纳入范围的文件；用户自己的暂存区不被动", async () => {
    const { a, b, remote } = await twoVaults();
    put(a.root, "笔记/a.md", "来自 A");
    put(a.root, ".huhu/drafts/d.json", "不应同步");
    put(a.root, ".gitignore", "# 用户自定义规则\n");
    const databaseFiles = ["", "-journal", "-wal", "-shm"].map(
      (suffix) => ".huhu/automations/automations.sqlite" + suffix,
    );
    for (const file of databaseFiles) put(a.root, file, "本机状态");
    put(a.root, ".huhu/automations/scripts.json", "{}");
    put(a.root, "私人.md", "用户自己暂存的");
    git(a.root, "add", "私人.md"); // 用户暂存了另一个文件
    const r = await a.sync.run("sync");
    expect(r).toMatchObject({ pushed: true, committed: true });
    const published = git(remote, "ls-tree", "-r", "--name-only", "main").trim().split("\n");
    expect(published).toContain("笔记/a.md");
    expect(published).not.toContain(".huhu/drafts/d.json");
    expect(published).toContain(".huhu/automations/scripts.json");
    for (const file of databaseFiles) expect(published).not.toContain(file);
    expect(git(a.root, "diff", "--cached", "--name-only")).toBe(""); // 提交后与 HEAD 对齐（私人.md 在范围内被一并提交）
    expect(git(remote, "ls-tree", "-r", "--name-only", "main")).toContain("私人.md");
    const pulled = await b.sync.run("pull");
    expect(pulled.pulled).toBe(true);
    expect(readFileSync(path.join(b.root, "笔记/a.md"), "utf8")).toBe("来自 A");
    expect(existsSync(path.join(b.root, ".huhu/drafts/d.json"))).toBe(false);
    for (const file of databaseFiles) expect(existsSync(path.join(b.root, file))).toBe(false);
  });

  test("ACC-VS-05 两边改同一行：第二个副本同步 → GIT_CONFLICT，回退合并、本地文件不变、状态 conflict、附冲突文件", async () => {
    const { a, b } = await twoVaults();
    put(a.root, "共享.md", "第一行\n共同的一行\n第三行\n");
    await a.sync.run("sync");
    await b.sync.run("pull");
    expect(readFileSync(path.join(b.root, "共享.md"), "utf8")).toContain("共同的一行");
    put(a.root, "共享.md", "第一行\nA 改的\n第三行\n");
    await a.sync.run("sync");
    put(b.root, "共享.md", "第一行\nB 改的\n第三行\n");
    await expect(b.sync.run("sync")).rejects.toMatchObject({ code: "GIT_CONFLICT", details: { files: ["共享.md"] } });
    expect(readFileSync(path.join(b.root, "共享.md"), "utf8")).toBe("第一行\nB 改的\n第三行\n"); // 本地内容保留
    expect(git(b.root, "status", "--porcelain")).not.toMatch(/^UU/m); // 没有半合并状态
    expect(existsSync(path.join(b.root, ".git/MERGE_HEAD"))).toBe(false);
    expect(b.sync.status()).toMatchObject({ name: "conflict" });
  });

  test("离线/远端不存在 → GIT_OFFLINE 或可读错误，状态标记；本地文件不变", async () => {
    const { a } = await twoVaults();
    a.sync.update({ remote: path.join(tmp(), "nope.git") });
    put(a.root, "x.md", "x");
    await expect(a.sync.run("sync")).rejects.toBeTruthy();
    expect(readFileSync(path.join(a.root, "x.md"), "utf8")).toBe("x");
    expect(["offline", "unknown"]).toContain(a.sync.status().name);
  });
});

describe("审计回归", () => {
  test.skipIf(process.platform === "win32")(
    "文件名里的通配符不是 pathspec：排除的 xsecret.md 不会被纳入文件 x* 带上远端",
    async () => {
      const { a, remote } = await twoVaults();
      a.sync.update({ exclude: ["xsecret.md"] });
      put(a.root, "x*", "纳入");
      put(a.root, "xsecret.md", "不应上传");
      await a.sync.run("sync");
      const tree = git(remote, "ls-tree", "-r", "--name-only", "main");
      expect(tree).toContain("x*");
      expect(tree).not.toContain("xsecret.md");
    },
  );
  test("暂存的重命名不会让同步失败（旧路径条目被跳过）", async () => {
    const { a } = await twoVaults();
    put(a.root, "旧名字.md", "内容内容内容内容内容\n");
    git(a.root, "add", "旧名字.md");
    git(a.root, "-c", "user.name=u", "-c", "user.email=u@u", "commit", "-q", "-m", "init");
    git(a.root, "mv", "旧名字.md", "新名字.md");
    const p = await a.sync.preview();
    expect(p.push).toContain("新名字.md");
    await expect(a.sync.run("sync")).resolves.toMatchObject({ pushed: true });
  });
  test("用户手动暂存的内容在同步后保留；没暂存过的路径与新 HEAD 对齐", async () => {
    const { a } = await twoVaults();
    put(a.root, "keep.md", "v1\n");
    git(a.root, "add", "keep.md");
    git(a.root, "-c", "user.name=u", "-c", "user.email=u@u", "commit", "-q", "-m", "base");
    put(a.root, "keep.md", "STAGED\n");
    git(a.root, "add", "keep.md");
    put(a.root, "keep.md", "WORKTREE\n");
    put(a.root, "other.md", "o\n");
    await a.sync.run("sync");
    expect(git(a.root, "show", ":keep.md")).toBe("STAGED\n"); // 用户暂存的版本还在 index 里
    expect(git(a.root, "diff", "--cached", "--name-only")).toContain("keep.md");
    expect(git(a.root, "status", "--porcelain")).not.toContain("other.md"); // 其余已与 HEAD 对齐
  });
  test("合并被未纳入的脏文件拒绝时，不谎报为冲突", async () => {
    const { a, b } = await twoVaults();
    put(a.root, ".huhu/settings.json", '{"from":"a"}');
    await a.sync.run("sync");
    put(b.root, ".huhu/settings.json", '{"local":true}'); // B 本地同名未跟踪文件，会被拉取覆盖
    const err = await b.sync.run("pull").catch((e: { code: string }) => e);
    expect((err as { code: string }).code).not.toBe("GIT_CONFLICT");
    expect(readFileSync(path.join(b.root, ".huhu/settings.json"), "utf8")).toBe('{"local":true}');
  });
  test("暂存重命名成被排除的新名字：旧文件在远端被删除，新文件不上传", async () => {
    const { a, remote } = await twoVaults();
    a.sync.update({ exclude: ["secret.md"] });
    put(a.root, "old.md", "内容内容内容内容\n");
    await a.sync.run("sync");
    expect(git(remote, "ls-tree", "-r", "--name-only", "main")).toContain("old.md");
    git(a.root, "mv", "old.md", "secret.md");
    await a.sync.run("sync");
    const tree = git(remote, "ls-tree", "-r", "--name-only", "main");
    expect(tree).not.toContain("old.md");
    expect(tree).not.toContain("secret.md");
  });

  test("配置校验：间隔 30–3600 整数；远端地址不能带用户名密码/令牌，但 ssh 用户名可以", async () => {
    const { a } = await twoVaults();
    expect(a.sync.update({ pullIntervalSec: 45, pushIntervalSec: 120 })).toMatchObject({
      pullIntervalSec: 45,
      pushIntervalSec: 120,
    });
    for (const bad of [29, 3601, 60.5, Number.NaN])
      expect(() => a.sync.update({ pullIntervalSec: bad })).toThrow(/30–3600/);
    expect(() => a.sync.update({ remote: "https://user:ghp_secret@github.com/x/y.git" })).toThrow(/用户名密码或令牌/);
    expect(() => a.sync.update({ remote: "https://:ghp_secret@github.com/x/y.git" })).toThrow(/用户名密码或令牌/);
    expect(() => a.sync.update({ remote: "https://ghp_onlytoken@github.com/x/y.git" })).toThrow(/用户名密码或令牌/); // 只有令牌的写法
    expect(a.sync.update({ remote: "ssh://git@github.com/x/y.git" }).remote).toBe("ssh://git@github.com/x/y.git");
    expect(a.sync.update({ remote: "git@github.com:x/y.git" }).remote).toBe("git@github.com:x/y.git");
    expect(a.sync.config().pullIntervalSec).toBe(45); // 旧配置缺字段时用默认值，已有字段保留
  });

  test("配置文件里手改成非法间隔：读取时回退默认值", async () => {
    const { a } = await twoVaults();
    a.sync.update({ remote: a.sync.config().remote });
    writeFileSync(
      path.join(a.root, ".huhu/sync/config.json"),
      JSON.stringify({ ...a.sync.config(), pullIntervalSec: "abc", pushIntervalSec: 5 }),
    );
    expect(a.sync.config()).toMatchObject({ pullIntervalSec: 30, pushIntervalSec: 60 });
  });

  test("本机文件远端忽略旧引用，保存普通配置时清除旧字段", async () => {
    const { a } = await twoVaults();
    const original = a.sync.config();
    const configFile = path.join(a.root, ".huhu/sync/config.json");
    writeFileSync(
      configFile,
      JSON.stringify({ ...original, credential: "safe://item-fixture", credentialUser: "retired-user" }),
    );
    expect(a.sync.config()).toEqual(original);
    put(a.root, "local.md", "local file remote fixture");
    await expect(a.sync.run("sync")).resolves.toMatchObject({ pushed: true });
    expect(a.sync.update({ exclude: ["ignore.md"] })).toEqual({ ...original, exclude: ["ignore.md"] });
    const stored = JSON.parse(readFileSync(configFile, "utf8"));
    expect(stored).not.toHaveProperty("credential");
    expect(stored).not.toHaveProperty("credentialUser");
    expect(stored).not.toHaveProperty("authReconfigurationRequired");
  });

  test("askpass 脚本：主机必须精确匹配（含端口、不分大小写）；名字相似的主机、不同端口、无法解析的提示都拒绝", async () => {
    const { POSIX_ASKPASS } = await import("../src/engine/sync.js");
    const { spawnSync } = await import("node:child_process");
    const f = path.join(tmp(), "askpass.sh");
    writeFileSync(f, POSIX_ASKPASS, { mode: 0o700 });
    const ask = (prompt: string, host = "git.example.com") =>
      spawnSync("sh", [f, prompt], {
        env: {
          PATH: process.env["PATH"] ?? "",
          HUHU_GIT_HOST: host,
          HUHU_GIT_USER: "alice",
          HUHU_GIT_TOKEN: "tok en!&^%",
        },
        encoding: "utf8",
      });
    expect(ask("Username for 'https://git.example.com': ")).toMatchObject({ status: 0, stdout: "alice" });
    expect(ask("Password for 'https://alice@git.example.com': ")).toMatchObject({ status: 0, stdout: "tok en!&^%" }); // 特殊字符原样输出
    expect(ask("Password for 'https://alice@GIT.Example.com/': ")).toMatchObject({ status: 0, stdout: "tok en!&^%" });
    expect(ask("Password for 'https://alice@git.example.com:8443': ", "git.example.com:8443")).toMatchObject({
      status: 0,
    });
    for (const bad of [
      "Password for 'https://alice@git.example.com.evil.example': ",
      "Password for 'https://alice@evilgit.example.com': ",
      "Password for 'https://git.example.com@evil.example': ",
      "Password for 'https://alice@git.example.com:9999': ",
      "Password for 'https://other.example.org': ",
      "Password: ",
      "",
    ]) {
      const r = ask(bad);
      expect(r.status, bad).not.toBe(0);
      expect(r.stdout, bad).toBe("");
    }
  });
});
