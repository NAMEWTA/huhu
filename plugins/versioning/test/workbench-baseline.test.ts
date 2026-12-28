import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { workbenchIndexLayout } from "../src/engine/workbench-baseline.js";
import { ordinaryConfig } from "../src/engine/workbench-commit-policy.js";
import { VaultGit } from "../src/engine/repo.js";
import { errors } from "@huhu/contracts";

const directories: string[] = [];
afterEach(() => {
  try {
    for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
  } finally {
    vi.unstubAllEnvs();
  }
});

const fixture = () => {
  const outer = mkdtempSync(path.join(tmpdir(), "huhu-workbench-baseline-"));
  directories.push(outer);
  const root = path.join(outer, "普通 仓库");
  mkdirSync(root);
  const config = path.join(outer, "empty-config");
  writeFileSync(config, "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", config);
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "");
  for (const name of [
    "GIT_CONFIG",
    "GIT_CONFIG_PARAMETERS",
    "GIT_DIR",
    "GIT_COMMON_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
  ])
    vi.stubEnv(name, undefined);
  const run = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
    }).trimEnd();
  const git = (...args: string[]) => run(root, ...args);
  git("init", "-q", "-b", "main", "--template=");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "commit.gpgSign", "false");
  git("config", "core.autocrlf", "false");
  const file = path.join(root, "笔记.md");
  const write = (value: string) => writeFileSync(file, value);
  const index = (cwd = root) => {
    const location = run(cwd, "rev-parse", "--path-format=absolute", "--git-path", "index");
    return existsSync(location) ? readFileSync(location) : null;
  };
  const digest = (cwd = root) => {
    const bytes = index(cwd);
    return bytes ? createHash("sha256").update(bytes).digest("hex") : null;
  };
  return { outer, root, run, git, write, index, digest, file };
};

test("未出生分支、无index与实际暂存各有独立的只读基线", async () => {
  const f = fixture();
  const repo = new VaultGit(f.root);
  const empty = await repo.workbenchBaseline();
  expect(empty).toMatchObject({ id: expect.any(String), head: null, symbolicRef: "refs/heads/main", index: null });
  f.write("第一版\n");
  f.git("add", "--", "笔记.md");
  const bytes = f.index();
  const staged = await repo.workbenchBaseline();
  expect(staged).toEqual({ ...empty, index: f.digest() });
  expect(f.index()).toEqual(bytes);
  expect(readFileSync(f.file, "utf8")).toBe("第一版\n");
  expect(await repo.workbenchBaseline()).toEqual(staged);
  expect((await repo.workbenchStatus()).workbenchRepository).toEqual(staged);
}, 30_000);

test("同OID不同真实分支、同状态不同暂存内容，现有签名与hooks配置不被改变", async () => {
  const f = fixture();
  f.write("base\n");
  f.git("add", "--", "笔记.md");
  f.git("commit", "-qm", "base");
  f.git("branch", "other");
  const hooks = path.join(f.outer, "合法空 hooks");
  mkdirSync(hooks);
  f.git("config", "core.hooksPath", hooks);
  f.git("config", "commit.gpgSign", "true");
  const snapshot = () => ({
    head: f.git("rev-parse", "HEAD"),
    branch: f.git("symbolic-ref", "HEAD"),
    refs: f.git("show-ref"),
    index: f.index(),
    content: readFileSync(f.file),
    config: f.git("config", "--local", "--list"),
  });
  const repo = new VaultGit(f.root);
  f.write("base\nstaged A\n");
  f.git("add", "--", "笔记.md");
  f.write("base\nunstaged\n");
  const first = snapshot();
  const a = await repo.workbenchBaseline();
  expect(a).toMatchObject({ head: first.head, symbolicRef: first.branch, index: f.digest() });
  expect(snapshot()).toEqual(first);

  f.write("base\nstaged B\n");
  f.git("add", "--", "笔记.md");
  f.write("base\nunstaged\n");
  const second = snapshot();
  const b = await repo.workbenchBaseline();
  expect(b).toEqual({ ...a, index: f.digest() });
  expect(b.index).not.toBe(a.index);
  expect(snapshot()).toEqual(second);
  expect((await repo.workbenchStatus()).workbenchRepository).toEqual(b);

  // Ordinary branch switching at the same commit preserves the working edits.
  f.git("switch", "other");
  const switched = snapshot();
  const c = await repo.workbenchBaseline();
  expect(c).toEqual({ ...b, symbolicRef: "refs/heads/other", index: f.digest() });
  expect(c.head).toBe(b.head);
  expect(snapshot()).toEqual(switched);
}, 30_000);

test("真实独立检出与关联工作树的index/分离HEAD分开绑定", async () => {
  const f = fixture();
  f.write("base\n");
  f.git("add", "--", "笔记.md");
  f.git("commit", "-qm", "base");
  const repo = new VaultGit(f.root);
  const main = await repo.workbenchBaseline();
  const linked = path.join(f.outer, "另一个检出");
  f.git("worktree", "add", "--detach", linked, "HEAD");
  const linkedRepo = new VaultGit(linked);
  const detached = await linkedRepo.workbenchBaseline();
  expect(detached).toEqual({
    id: expect.any(String),
    head: main.head,
    symbolicRef: null,
    index: f.digest(linked),
  });
  expect(detached.id).not.toBe(main.id);
  const mainBefore = f.index();
  const linkedFile = path.join(linked, "笔记.md");
  writeFileSync(linkedFile, "linked staging\n");
  f.run(linked, "add", "--", "笔记.md");
  const linkedBefore = f.index(linked);
  const updated = await linkedRepo.workbenchBaseline();
  expect(updated).toEqual({ ...detached, index: f.digest(linked) });
  expect(updated.index).not.toBe(detached.index);
  expect((await linkedRepo.workbenchStatus()).workbenchRepository).toEqual(updated);
  expect(await repo.workbenchBaseline()).toEqual(main);
  expect(f.index()).toEqual(mainBefore);
  expect(f.index(linked)).toEqual(linkedBefore);
  expect(readFileSync(f.file, "utf8")).toBe("base\n");
  expect(readFileSync(linkedFile, "utf8")).toBe("linked staging\n");
}, 30_000);

test("真实split index还未证明共享文件时不给出误导性普通index批准凭证", async () => {
  const f = fixture();
  f.write("base\n");
  f.git("add", "--", "笔记.md");
  f.git("commit", "-qm", "base");
  f.git("update-index", "--split-index");
  const shared = f.git("rev-parse", "--shared-index-path");
  expect(shared).not.toBe("");
  const before = f.index();
  const head = f.git("rev-parse", "HEAD");
  const repo = new VaultGit(f.root);
  await expect(repo.workbenchBaseline()).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(await repo.workbenchStatus()).toMatchObject({ workbenchRepository: null, branch: "main", files: [] });
  expect(f.index()).toEqual(before);
  expect(f.git("rev-parse", "HEAD")).toBe(head);
  expect(f.git("rev-parse", "--shared-index-path")).toBe(shared);
  expect(readFileSync(f.file, "utf8")).toBe("base\n");
}, 30_000);

test("同一个工作区暂存状态绑定所见完整 index，普通重新暂存后必须读取新预览", async () => {
  const f = fixture();
  f.write("base\n");
  f.git("add", "--", "笔记.md");
  f.git("commit", "-qm", "base");
  const repo = new VaultGit(f.root);
  f.write("base\nstaged A\n");
  f.git("add", "--", "笔记.md");
  f.write("base\nworking A\n");
  const first = await repo.workbenchStatus();
  expect(first.workbenchRepository).toMatchObject({ head: f.git("rev-parse", "HEAD"), index: f.digest() });
  expect(first.files).toEqual([{ path: "笔记.md", index: "M", worktree: "M" }]);
  const before = f.index();
  const preview = await repo.stagedPreview("笔记.md", first.workbenchRepository!);
  expect(preview.workbenchRepository).toEqual(first.workbenchRepository);
  expect(preview.diff).toContain("+staged A");
  expect(preview.diff).not.toContain("working A");
  expect(f.index()).toEqual(before);
  expect(readFileSync(f.file, "utf8")).toBe("base\nworking A\n");

  f.write("base\nstaged B\n");
  f.git("add", "--", "笔记.md");
  f.write("base\nworking B\n");
  const next = await repo.workbenchStatus();
  expect(next.files).toEqual(first.files);
  expect(next.workbenchRepository?.index).not.toBe(first.workbenchRepository?.index);
  await expect(repo.stagedPreview("笔记.md", first.workbenchRepository!)).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  const afterStage = f.index();
  const renewed = await repo.stagedPreview("笔记.md", next.workbenchRepository!);
  expect(renewed.diff).toContain("+staged B");
  expect(renewed.diff).not.toContain("working B");
  expect(renewed.workbenchRepository).toEqual(next.workbenchRepository);
  expect(f.index()).toEqual(afterStage);
  expect(readFileSync(f.file, "utf8")).toBe("base\nworking B\n");
}, 30_000);

test("原生批准取消暂存保留另一项部分暂存与工作区，实际index/HEAD锁阻断正常并行Git修改", async () => {
  const f = fixture();
  const other = path.join(f.root, "保留.md");
  f.write("base one\n");
  writeFileSync(other, "base other\n");
  f.git("add", "--", "笔记.md", "保留.md");
  f.git("commit", "-qm", "base");
  f.git("branch", "other");
  f.write("staged one\n");
  writeFileSync(other, "staged other\n");
  f.git("add", "--", "笔记.md", "保留.md");
  f.write("working one\n");
  writeFileSync(other, "working other\n");
  const before = f.index();
  const repo = new VaultGit(f.root);
  const expected = await repo.workbenchBaseline();
  const config = f.git("config", "--local", "--list");
  const check = vi.fn(() => {
    expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(true);
    expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(true);
    // Both are ordinary commands from the same user's other Git client. They may not
    // change the approved snapshot while the transaction holds Git's own locks.
    expect(() => f.git("add", "--", "保留.md")).toThrow();
    expect(() => f.git("symbolic-ref", "HEAD", "refs/heads/other")).toThrow();
    expect(f.index()).toEqual(before);
  });
  const receipt = await repo.unstageApproved(["笔记.md"], expected, check);
  expect(receipt).toMatchObject({ ok: true, index: f.digest() });
  expect(check).toHaveBeenCalledTimes(1);
  expect(f.index()).not.toEqual(before);
  expect(f.git("show", ":笔记.md")).toBe("base one");
  expect(f.git("show", ":保留.md")).toBe("staged other");
  expect(readFileSync(f.file, "utf8")).toBe("working one\n");
  expect(readFileSync(other, "utf8")).toBe("working other\n");
  expect(f.git("rev-parse", "HEAD")).toBe(expected.head);
  expect(f.git("symbolic-ref", "HEAD")).toBe(expected.symbolicRef);
  expect(f.git("config", "--local", "--list")).toBe(config);
  expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(false);
  expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(false);
  expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-unstage-"))).toEqual([]);
}, 60_000);

test("取消暂存批准拒绝普通再暂存及同HEAD切换分支，撤权前后留原index和工作文件", async () => {
  const f = fixture();
  f.write("base\n");
  f.git("add", "--", "笔记.md");
  f.git("commit", "-qm", "base");
  f.git("branch", "other");
  const repo = new VaultGit(f.root);
  f.write("first stage\n");
  f.git("add", "--", "笔记.md");
  const first = await repo.workbenchBaseline();
  f.write("second stage\n");
  f.git("add", "--", "笔记.md");
  f.write("working\n");
  const second = await repo.workbenchBaseline();
  const bytes = f.index();
  const allowed = vi.fn();
  await expect(repo.unstageApproved(["笔记.md"], first, allowed)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(allowed).not.toHaveBeenCalled();
  expect(f.index()).toEqual(bytes);

  f.git("switch", "other");
  const afterSwitch = f.index();
  await expect(repo.unstageApproved(["笔记.md"], second, allowed)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(allowed).not.toHaveBeenCalled();
  expect(f.index()).toEqual(afterSwitch);
  const current = await repo.workbenchBaseline();
  const denied = () => {
    throw errors.readOnlyVault();
  };
  await expect(repo.unstageApproved(["笔记.md"], current, denied)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  expect(f.index()).toEqual(afterSwitch);
  expect(readFileSync(f.file, "utf8")).toBe("working\n");
  expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(false);
  expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(false);
  expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-unstage-"))).toEqual([]);
}, 60_000);

test("未出生分支只取消批准的新文件暂存，不删工作副本或其余新文件", async () => {
  const f = fixture();
  const other = path.join(f.root, "保留.md");
  f.write("initial staging\n");
  writeFileSync(other, "other stage\n");
  f.git("add", "--", "笔记.md", "保留.md");
  f.write("uncommitted working\n");
  const repo = new VaultGit(f.root);
  const expected = await repo.workbenchBaseline();
  expect(expected.head).toBeNull();
  expect(await repo.unstageApproved(["笔记.md"], expected, () => {})).toMatchObject({ ok: true });
  expect(f.git("ls-files", "--", "笔记.md")).toBe("");
  expect(f.git("show", ":保留.md")).toBe("other stage");
  expect(readFileSync(f.file, "utf8")).toBe("uncommitted working\n");
  expect(readFileSync(other, "utf8")).toBe("other stage\n");
  expect(await repo.workbenchBaseline()).toMatchObject({ head: null, symbolicRef: expected.symbolicRef });
  expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-unstage-"))).toEqual([]);
}, 60_000);

test.each(["sha1", "sha256"] as const)(
  "首次批准提交在原生锁内创建 %s 根提交，只写入已核对的暂存内容",
  async (format) => {
    vi.stubEnv("GIT_DEFAULT_HASH", format);
    const f = fixture();
    f.write("暂存正文\n");
    f.git("add", "--", "笔记.md");
    f.write("继续编辑\n");
    const repo = new VaultGit(f.root);
    const { branch, workbenchRepository } = await repo.workbenchStatus();
    const expected = workbenchRepository!;
    expect(branch).toBe("main");
    expect(expected).toMatchObject({ head: null, symbolicRef: "refs/heads/main", index: f.digest() });
    const check = vi.fn(() => {
      for (const lock of ["index.lock", "HEAD.lock", "refs/heads/main.lock"])
        expect(existsSync(path.join(f.root, ".git", lock))).toBe(true);
      expect(existsSync(path.join(f.root, ".git", "refs/heads/main"))).toBe(false);
    });
    const committed = await repo.commitApproved("第一次提交", ["笔记.md"], expected, check);
    expect(check).toHaveBeenCalledTimes(2);
    expect(committed.subject).toBe("第一次提交");
    expect(committed.id).toHaveLength(format === "sha1" ? 40 : 64);
    expect(f.git("rev-list", "--parents", "HEAD")).toBe(committed.id);
    expect(f.git("show", "HEAD:笔记.md")).toBe("暂存正文");
    expect(readFileSync(f.file, "utf8")).toBe("继续编辑\n");
    expect(await repo.workbenchBaseline()).toEqual({ ...expected, head: committed.id });
    expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-commit-"))).toEqual([]);
  },
  60_000,
);

test("首次批准提交拒绝切换到另一空分支或已被创建的分支", async () => {
  const f = fixture();
  f.write("第一次暂存\n");
  f.git("add", "--", "笔记.md");
  const otherCommit = f.git("commit-tree", f.git("write-tree"), "-m", "并发提交");
  const repo = new VaultGit(f.root);
  const expected = await repo.workbenchBaseline();
  const check = vi.fn();
  const submit = () => repo.commitApproved("旧批准", ["笔记.md"], expected, check);
  f.git("symbolic-ref", "HEAD", "refs/heads/other");
  await expect(submit()).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  f.git("symbolic-ref", "HEAD", "refs/heads/main");
  f.git("update-ref", "HEAD", otherCommit);
  await expect(submit()).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(check).not.toHaveBeenCalled();
  expect(await repo.workbenchBaseline()).toEqual({ ...expected, head: otherCommit });
}, 60_000);

const approvedCommitFixture = () => {
  const f = fixture();
  const other = path.join(f.root, "保留.md");
  f.write("base one\n");
  writeFileSync(other, "base two\n");
  f.git("add", "--", "笔记.md", "保留.md");
  f.git("commit", "-qm", "baseline");
  f.git("branch", "other");
  f.write("staged one\n");
  writeFileSync(other, "staged two\n");
  f.git("add", "--", "笔记.md", "保留.md");
  f.write("working one\n");
  writeFileSync(other, "working two\n");
  return { ...f, other };
};

test.each(["strip", "whitespace", "verbatim"] as const)(
  "已批准双行原生提交保持正常 %s 作者/日期/消息、真实索引及部分暂存语义",
  async (cleanup) => {
    const f = approvedCommitFixture();
    f.git("config", "commit.cleanup", cleanup);
    f.git("config", "core.commentChar", ";");
    vi.stubEnv("GIT_AUTHOR_DATE", "2026-01-02T03:04:05+00:00");
    vi.stubEnv("GIT_COMMITTER_DATE", "2026-01-02T03:04:06+00:00");
    const before = f.index();
    const priorMessage = readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"));
    const twin = path.join(f.outer, "普通 Git 同源副本");
    cpSync(f.root, twin, { recursive: true });
    const message = "\n原生提交题目  \n\n; 注释行\n正文  \n\n";
    const legacy = await new VaultGit(twin).commit(message);
    const repo = new VaultGit(f.root);
    const expected = await repo.workbenchBaseline();
    const check = vi.fn(() => {
      expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(true);
      expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(true);
      expect(existsSync(path.join(f.root, ".git", "refs", "heads", "main.lock"))).toBe(true);
      expect(() => f.git("add", "--", "保留.md")).toThrow();
      expect(() => f.git("symbolic-ref", "HEAD", "refs/heads/other")).toThrow();
      expect(f.index()).toEqual(before);
      expect(f.git("rev-parse", "HEAD")).toBe(expected.head);
    });
    const committed = await repo.commitApproved(message, ["笔记.md", "保留.md"], expected, check);
    expect(committed).toEqual(legacy);
    expect(check).toHaveBeenCalledTimes(2);
    expect(f.git("rev-parse", "HEAD")).toBe(legacy.id);
    expect(f.git("symbolic-ref", "HEAD")).toBe(expected.symbolicRef);
    expect(f.git("diff", "--cached", "--name-only")).toBe("");
    expect(f.git("show", "HEAD:笔记.md")).toBe("staged one");
    expect(f.git("show", "HEAD:保留.md")).toBe("staged two");
    expect(readFileSync(f.file, "utf8")).toBe("working one\n");
    expect(readFileSync(f.other, "utf8")).toBe("working two\n");
    expect(f.index()).toEqual(before);
    expect(readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"))).toEqual(priorMessage);
    expect(f.git("reflog", "show", "-1", "--format=%gs")).toBe(f.run(twin, "reflog", "show", "-1", "--format=%gs"));
    expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-commit-"))).toEqual([]);
    expect(readdirSync(path.join(f.root, ".git", "objects", "pack")).filter((name) => name.endsWith(".keep"))).toEqual(
      [],
    );
    expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(false);
    expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(false);
  },
  60_000,
);

test("批准提交拒绝重暂存、同HEAD换分支、不同选对集合及撤权；不提交也不损坏用户内容或说明", async () => {
  const f = approvedCommitFixture();
  const repo = new VaultGit(f.root);
  const picked = ["笔记.md", "保留.md"];
  const message = "用户原批准说明";
  const before = await repo.workbenchBaseline();
  const oldMessageFile = readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"));
  const check = vi.fn();
  f.git("add", "--", "保留.md");
  const afterStage = f.index();
  await expect(repo.commitApproved(message, picked, before, check)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(f.index()).toEqual(afterStage);
  const next = await repo.workbenchBaseline();
  f.git("switch", "other");
  const afterSwitch = f.index();
  await expect(repo.commitApproved(message, picked, next, check)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  const now = await repo.workbenchBaseline();
  await expect(repo.commitApproved(message, ["笔记.md"], now, check)).rejects.toMatchObject({
    code: "VERSION_CONFLICT",
  });
  expect(check).not.toHaveBeenCalled();
  await expect(
    repo.commitApproved(message, picked, now, () => {
      throw errors.readOnlyVault();
    }),
  ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  expect(f.index()).toEqual(afterSwitch);
  expect(f.git("rev-parse", "HEAD")).toBe(before.head);
  expect(f.git("symbolic-ref", "HEAD")).toBe("refs/heads/other");
  expect(readFileSync(f.file, "utf8")).toBe("working one\n");
  expect(readFileSync(f.other, "utf8")).toBe("working two\n");
  expect(readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"))).toEqual(oldMessageFile);
  expect(readdirSync(path.join(f.root, ".git", "objects", "pack"))).toEqual([]);
  expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-commit-"))).toEqual([]);
}, 60_000);
test("未关联选定文件的宿主过滤器定义不阻碍普通已批准提交", async () => {
  const f = approvedCommitFixture();
  // The isolated config contains a definition, not any executable filter.
  f.git("config", "--global", "filter.fixture-unused.required", "false");
  const picked = ["笔记.md", "保留.md"];
  for (const file of picked) {
    expect(f.git("check-attr", "filter", "--", file)).toMatch(/: filter: unspecified$/u);
    expect(f.git("check-attr", "--cached", "filter", "--", file)).toMatch(/: filter: unspecified$/u);
  }
  const repo = new VaultGit(f.root);
  const before = await repo.workbenchBaseline();
  const index = f.index();
  const check = vi.fn();
  const result = await repo.commitApproved("普通原确认", picked, before, check);
  expect(result.id).not.toBe(before.head);
  expect(check).toHaveBeenCalledTimes(2);
  expect(f.git("rev-parse", "HEAD")).toBe(result.id);
  expect(f.git("log", "-1", "--format=%s")).toBe("普通原确认");
  expect(f.git("show", "HEAD:笔记.md")).toBe("staged one");
  expect(f.git("show", "HEAD:保留.md")).toBe("staged two");
  expect(f.index()).toEqual(index);
  expect(readFileSync(f.file, "utf8")).toBe("working one\n");
  expect(readFileSync(f.other, "utf8")).toBe("working two\n");
  expect(f.git("config", "--global", "--bool", "--get", "filter.fixture-unused.required")).toBe("false");
}, 60_000);

test.each(["worktree", "index"] as const)(
  "普通选定文件已关联 %s 过滤器时仍保留全部工作状态",
  async (source) => {
    const f = approvedCommitFixture();
    f.git("config", "--global", "filter.fixture-used.required", "false");
    const attributes = path.join(f.root, ".gitattributes");
    writeFileSync(attributes, "笔记.md filter=fixture-used\n");
    const picked = ["笔记.md", "保留.md"];
    if (source === "index") {
      f.git("add", "--", ".gitattributes");
      picked.push(".gitattributes");
      // Working-tree attributes no longer name a filter; the staged version does.
      writeFileSync(attributes, "笔记.md -filter\n");
    }
    expect(f.git("check-attr", "filter", "--", "笔记.md")).toMatch(
      source === "worktree" ? /: filter: fixture-used$/u : /: filter: unset$/u,
    );
    expect(f.git("check-attr", "--cached", "filter", "--", "笔记.md")).toMatch(
      source === "worktree" ? /: filter: unspecified$/u : /: filter: fixture-used$/u,
    );
    const repo = new VaultGit(f.root);
    const before = await repo.workbenchBaseline();
    const index = f.index();
    const attributeBytes = readFileSync(attributes);
    const check = vi.fn();
    await expect(repo.commitApproved("普通原确认", picked, before, check)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    expect(check).not.toHaveBeenCalled();
    expect(await repo.workbenchBaseline()).toEqual(before);
    expect(f.index()).toEqual(index);
    expect(readFileSync(attributes)).toEqual(attributeBytes);
    expect(readFileSync(f.file, "utf8")).toBe("working one\n");
    expect(readFileSync(f.other, "utf8")).toBe("working two\n");
  },
  60_000,
);

test("每次提交复核只让 Git 解读本轮已定义的布尔配置，并服从来源覆盖和新增配置", async () => {
  const f = fixture();
  const runner = new GitRunner({ workTree: f.root });
  const observed = vi.spyOn(runner, "run");
  const signal = new AbortController().signal;
  const check = () => ordinaryConfig(runner, path.join(f.root, ".git"), ["笔记.md"], signal);
  try {
    const globalConfig = path.join(f.outer, "empty-config");
    f.git("config", "--file", globalConfig, "CoMmIt.GpGsIgN", "yes");
    f.git("config", "--add", "commit.gpgSign", "off");
    f.git("config", "core.logAllRefUpdates", "on");
    await check();
    const reads = observed.mock.calls.filter(([args]) => args.includes("--bool"));
    expect(reads.map(([args]) => args.at(-1)?.toLowerCase()).sort()).toEqual([
      "commit.gpgsign",
      "core.logallrefupdates",
    ]);
    for (const [, options] of reads) expect(options?.signal).toBe(signal);
    f.git("config", "--add", "commit.gpgSign", "true");
    await expect(check()).rejects.toMatchObject({ code: "INVALID_INPUT" });
    f.git("config", "--replace-all", "commit.gpgSign", "false");
    f.git("config", "--file", globalConfig, "index.sparse", "true");
    await expect(check()).rejects.toMatchObject({ code: "INVALID_INPUT" });
    f.git("config", "--file", globalConfig, "--unset", "index.sparse");
    f.git("config", "core.logAllRefUpdates", "off");
    await expect(check()).rejects.toMatchObject({ code: "INVALID_INPUT" });
    f.git("config", "--unset", "core.logAllRefUpdates");
    await check();
  } finally {
    observed.mockRestore();
  }
}, 30_000);

test("普通已配置hooks路径或签名需求不被批准提交悄然绕过", async () => {
  const f = approvedCommitFixture();
  const repo = new VaultGit(f.root);
  const expected = await repo.workbenchBaseline();
  const before = f.index();
  const picked = ["笔记.md", "保留.md"];
  const check = vi.fn();
  const hooks = path.join(f.outer, "configured-empty-hooks");
  mkdirSync(hooks);
  f.git("config", "core.hooksPath", hooks);
  await expect(repo.commitApproved("原说明", picked, expected, check)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  f.git("config", "--unset", "core.hooksPath");
  f.git("config", "commit.gpgSign", "true");
  await expect(repo.commitApproved("原说明", picked, expected, check)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(check).not.toHaveBeenCalled();
  expect(f.index()).toEqual(before);
  expect(f.git("rev-parse", "HEAD")).toBe(expected.head);
  expect(f.git("config", "--bool", "--get", "commit.gpgSign")).toBe("true");
}, 30_000);

test("原生对象包导入后最终撤权仍不发布提交，保留正常待回收对象及全部用户状态", async () => {
  const f = approvedCommitFixture();
  const repo = new VaultGit(f.root);
  const expected = await repo.workbenchBaseline();
  const index = f.index();
  const oldMessage = readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"));
  const oldConfig = f.git("config", "--local", "--list");
  const packDir = path.join(f.root, ".git", "objects", "pack");
  let checks = 0;
  await expect(
    repo.commitApproved("原批准说明", ["笔记.md", "保留.md"], expected, () => {
      checks++;
      expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(true);
      expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(true);
      expect(existsSync(path.join(f.root, ".git", "refs", "heads", "main.lock"))).toBe(true);
      expect(f.git("rev-parse", "HEAD")).toBe(expected.head);
      expect(f.index()).toEqual(index);
      expect(readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"))).toEqual(oldMessage);
      if (checks === 1) {
        expect(readdirSync(packDir)).toEqual([]);
      } else {
        expect(readdirSync(packDir).filter((name) => name.endsWith(".pack"))).toHaveLength(1);
        expect(readdirSync(packDir).filter((name) => name.endsWith(".keep"))).toHaveLength(1);
        throw errors.readOnlyVault();
      }
    }),
  ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  expect(checks).toBe(2);
  expect(f.git("rev-parse", "HEAD")).toBe(expected.head);
  expect(f.git("symbolic-ref", "HEAD")).toBe(expected.symbolicRef);
  expect(f.index()).toEqual(index);
  expect(readFileSync(f.file, "utf8")).toBe("working one\n");
  expect(readFileSync(f.other, "utf8")).toBe("working two\n");
  expect(readFileSync(path.join(f.root, ".git", "COMMIT_EDITMSG"))).toEqual(oldMessage);
  expect(f.git("config", "--local", "--list")).toBe(oldConfig);
  expect(readdirSync(packDir).filter((name) => name.endsWith(".keep"))).toEqual([]);
  expect(readdirSync(packDir).filter((name) => name.endsWith(".pack"))).toHaveLength(1);
  expect(
    f
      .git("fsck", "--unreachable", "--no-reflogs")
      .split("\n")
      .filter((row) => /^unreachable commit [a-f0-9]+$/u.test(row)),
  ).toHaveLength(1);
  expect(readdirSync(path.join(f.root, ".git")).filter((name) => name.startsWith("huhu-commit-"))).toEqual([]);
  expect(existsSync(path.join(f.root, ".git", "index.lock"))).toBe(false);
  expect(existsSync(path.join(f.root, ".git", "HEAD.lock"))).toBe(false);
  expect(existsSync(path.join(f.root, ".git", "refs", "heads", "main.lock"))).toBe(false);
}, 60_000);

test("普通 Git 读取未提供取消令牌时不传空属性，提供时保留同一令牌和真实取消", async () => {
  const f = approvedCommitFixture();
  const repo = new VaultGit(f.root);
  const observed = vi.spyOn(GitRunner.prototype, "run");
  try {
    const before = await repo.workbenchStatus();
    expect(before.workbenchRepository?.head).toBe(f.git("rev-parse", "HEAD"));
    expect(before.files.map((file) => file.path)).toContain("笔记.md");
    expect(observed.mock.calls.length).toBeGreaterThan(2);
    for (const [, options] of observed.mock.calls) {
      if (options) expect(Object.hasOwn(options, "signal")).toBe(false);
    }
    observed.mockClear();
    const controller = new AbortController();
    const bound = await repo.workbenchStatus(controller.signal);
    expect(bound.workbenchRepository).toEqual(before.workbenchRepository);
    const shared = observed.mock.calls.filter(([args]) => args.includes("--shared-index-path"));
    expect(shared.length).toBeGreaterThan(0);
    for (const [, options] of shared) expect(options?.signal).toBe(controller.signal);
    const reason = new Error("停止本次普通读取");
    controller.abort(reason);
    await expect(repo.workbenchStatus(controller.signal)).rejects.toBe(reason);
    expect(f.index()).not.toBeNull();
    expect(f.git("rev-parse", "HEAD")).toBe(before.workbenchRepository?.head);
  } finally {
    observed.mockRestore();
  }
}, 30_000);

const locationArgs = [
  "rev-parse",
  "--path-format=absolute",
  "--show-toplevel",
  "--absolute-git-dir",
  "--git-common-dir",
  "--git-path",
  "index",
];
test("普通 Git 前后两轮各一次读取四个真实目录，独立确认共享 index 并传递同一取消信号", async () => {
  const f = approvedCommitFixture();
  const locations = [["--show-toplevel"], ["--absolute-git-dir"], ["--git-common-dir"], ["--git-path", "index"]].map(
    (args) => f.git("rev-parse", "--path-format=absolute", ...args),
  );
  const runner = new GitRunner({ workTree: f.root });
  const actual = await runner.run(locationArgs);
  expect(actual.stdout.split(/\r?\n/u)).toEqual([...locations, ""]);
  const observed = vi.spyOn(GitRunner.prototype, "run");
  const signal = new AbortController().signal;
  try {
    const baseline = await new VaultGit(f.root).workbenchBaseline(signal);
    expect(baseline.head).toBe(f.git("rev-parse", "--verify", "HEAD"));
    expect(baseline.index).toBe(f.digest());
    const paths = observed.mock.calls.filter(
      ([args]) => args.includes("--path-format=absolute") || args.includes("--shared-index-path"),
    );
    expect(paths.map(([args]) => args)).toEqual([
      locationArgs,
      ["rev-parse", "--shared-index-path"],
      locationArgs,
      ["rev-parse", "--shared-index-path"],
    ]);
    for (const [, opts] of paths) expect(opts?.signal).toBe(signal);
  } finally {
    observed.mockRestore();
  }
}, 30_000);

test("组合输出包含换行时按原参数无损重读，两个观测的内容不同则拒绝", async () => {
  const f = fixture();
  const gitdir = path.join(f.root, ".git");
  const index = path.join(gitdir, "with\nnewline");
  const runner = new GitRunner({ workTree: f.root });
  let changed = false;
  const observed = vi.spyOn(runner, "run").mockImplementation(async (args) => {
    let stdout: string;
    if (args.includes("--shared-index-path")) stdout = "";
    else if (args.includes("--show-toplevel") && args.includes("--git-path"))
      stdout = [f.root, gitdir, gitdir, index, ""].join("\n");
    else if (args.includes("--show-toplevel")) stdout = f.root + "\n";
    else if (args.includes("--git-path")) stdout = (changed ? path.join(gitdir, "other") : index) + "\n";
    else stdout = gitdir + "\n";
    return { stdout, code: 0, stderr: "" };
  });
  try {
    const layout = await workbenchIndexLayout(f.root, runner);
    expect(layout.indexPath).toBe(path.join(layout.gitdirPath, "with\nnewline"));
    expect(observed.mock.calls.filter(([args]) => args.includes("--path-format=absolute"))).toHaveLength(5);
    changed = true;
    await expect(workbenchIndexLayout(f.root, runner)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  } finally {
    observed.mockRestore();
  }
});
