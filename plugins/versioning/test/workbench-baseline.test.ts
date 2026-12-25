import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { VaultGit } from "../src/engine/repo.js";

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
