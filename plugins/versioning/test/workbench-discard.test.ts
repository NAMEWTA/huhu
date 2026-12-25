import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { OperationLog, VaultFiles, type CreationPeerProof } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { VaultGit } from "../src/engine/repo.js";
import { captureWorkbenchBaseline } from "../src/engine/workbench-baseline.js";
import { discardWorkbenchFile, previewWorkbenchDiscard } from "../src/engine/workbench-discard.js";

const dirs: string[] = [];
afterEach(() => {
  try {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  } finally {
    vi.unstubAllEnvs();
  }
});
const sha = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

function fixture() {
  const outer = mkdtempSync(path.join(tmpdir(), "huhu-ordinary-discard-"));
  dirs.push(outer);
  const root = path.join(outer, "合成真实资料库");
  mkdirSync(root);
  const config = path.join(outer, "empty-git-config");
  writeFileSync(config, "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", config);
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "");
  for (const key of [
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
    vi.stubEnv(key, undefined);
  const git = (...argv: string[]) =>
    execFileSync("git", ["-C", root, ...argv], {
      encoding: "utf8",
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    }).trimEnd();
  git("init", "-q", "-b", "main", "--template=");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "commit.gpgSign", "false");
  git("config", "core.autocrlf", "false");
  git("config", "core.quotepath", "false");
  const selected = "选中.md",
    other = "保留.md",
    untracked = "新增.md";
  const put = (rel: string, value: string) => writeFileSync(path.join(root, rel), value);
  const get = (rel: string) => readFileSync(path.join(root, rel), "utf8");
  put(selected, "HEAD\n");
  put(other, "邻项基线\n");
  git("add", "--", selected, other);
  git("commit", "-qm", "baseline");
  put(selected, "暂存版本\n");
  git("add", "--", selected);
  put(selected, "未暂存修改\n");
  put(other, "邻项未暂存修改\n");
  put(untracked, "未跟踪原字节\n");
  const files = new VaultFiles(root),
    operations = new OperationLog(files, path.join(root, ".huhu", "operations"));
  const runner = new GitRunner({ workTree: root });
  const indexPath = path.join(root, ".git", "index");
  const index = () => readFileSync(indexPath);
  const baseline = () => captureWorkbenchBaseline(root, runner);
  const check = () => files.assertWritable();
  const prepare = async (rel = selected) => previewWorkbenchDiscard(files, runner, rel, await baseline(), check);
  const perform = (approval: Awaited<ReturnType<typeof prepare>>, operation = "discard-fixture", current = check) =>
    discardWorkbenchFile(files, operations, runner, approval, operation, current);
  return {
    root,
    selected,
    other,
    untracked,
    put,
    get,
    git,
    runner,
    files,
    operations,
    indexPath,
    index,
    baseline,
    prepare,
    perform,
  };
}

test("已暂存后再次编辑：确认弃用只恢复 index 版本、原HEAD和全部暂存字节及邻项/未跟踪文件不变", async () => {
  const f = fixture(),
    index = f.index(),
    head = f.git("rev-parse", "HEAD");
  const review = await f.prepare();
  expect(review).toMatchObject({
    path: f.selected,
    repository: { head, index: sha(index) },
    before: { sha256: sha("未暂存修改\n") },
    restoredSha256: sha("暂存版本\n"),
  });
  expect(await f.perform(review)).toMatchObject({
    ok: true,
    path: f.selected,
    index: sha(index),
    restoredSha256: sha("暂存版本\n"),
  });
  expect(f.get(f.selected)).toBe("暂存版本\n");
  expect(f.get(f.other)).toBe("邻项未暂存修改\n");
  expect(f.get(f.untracked)).toBe("未跟踪原字节\n");
  expect(f.git("show", ":" + f.selected)).toBe("暂存版本");
  expect(f.git("show", "HEAD:" + f.selected)).toBe("HEAD");
  expect(f.index()).toEqual(index);
  expect(f.git("rev-parse", "HEAD")).toBe(head);
  expect(f.git("status", "--porcelain", "--", f.selected)).toBe(`M  ${f.selected}`);
  expect(existsSync(f.indexPath + ".lock")).toBe(false);
  expect(f.operations.load("discard-fixture")?.state).toBe("committed");
}, 30_000);

test("普通弃用后查看工作区和暂存差异：只读预览不刷新真实 index 的任何 stat 字节", async () => {
  const f = fixture(),
    repository = new VaultGit(f.root),
    expectedIndex = f.index(),
    head = f.git("rev-parse", "HEAD");
  const dirty = await repository.diff({ path: f.selected });
  expect(dirty).toContain("+未暂存修改");
  expect(f.index()).toEqual(expectedIndex);
  const review = await f.prepare();
  await f.perform(review);
  expect(f.get(f.selected)).toBe("暂存版本\n");
  expect(f.index()).toEqual(expectedIndex);
  // A normal worktree comparison must stay read-only even though the restored
  // file now has different stat metadata from the identical staged blob.
  expect(await repository.diff({ path: f.selected })).toBe("");
  expect(f.index()).toEqual(expectedIndex);
  const staged = await repository.diff({ path: f.selected, staged: true, stablePreview: true });
  expect(staged).toContain("+暂存版本");
  expect(staged).toContain("-HEAD");
  expect(f.index()).toEqual(expectedIndex);
  expect(f.git("rev-parse", "HEAD")).toBe(head);
  expect(f.git("show", ":" + f.selected)).toBe("暂存版本");
  expect(f.get(f.other)).toBe("邻项未暂存修改\n");
  expect(f.get(f.untracked)).toBe("未跟踪原字节\n");
  expect(f.git("config", "--local", "--list")).not.toMatch(/^diff\.autorefreshindex=/im);
}, 30_000);

test("只预览后取消不写入任何工作文件、index、HEAD或操作日志", async () => {
  const f = fixture(),
    index = f.index(),
    original = f.get(f.selected);
  await f.prepare();
  expect(f.get(f.selected)).toBe(original);
  expect(f.index()).toEqual(index);
  expect(f.operations.list()).toEqual([]);
  expect(existsSync(f.indexPath + ".lock")).toBe(false);
}, 30_000);

test("已跟踪但工作副本被删除：明确确认仅恢复现有 index 原字节，不取消暂存", async () => {
  const f = fixture(),
    index = f.index();
  unlinkSync(path.join(f.root, f.selected));
  const review = await f.prepare();
  expect(review.before).toBeNull();
  expect(await f.perform(review)).toMatchObject({ ok: true, restoredSha256: sha("暂存版本\n") });
  expect(f.get(f.selected)).toBe("暂存版本\n");
  expect(f.index()).toEqual(index);
  expect(f.get(f.other)).toBe("邻项未暂存修改\n");
  expect(f.get(f.untracked)).toBe("未跟踪原字节\n");
  expect(lstatSync(path.join(f.root, f.selected)).nlink).toBe(1);
  const record = f.operations.load("discard-fixture");
  expect(record?.state).toBe("committed");
  expect(record?.steps[0]?.beforeVersion).toBeNull();
  expect(record?.steps[0]?.creationStage).toBeTruthy();
  expect(existsSync(path.join(f.root, record!.steps[0]!.creationStage!))).toBe(false);
  expect(existsSync(f.indexPath + ".lock")).toBe(false);
}, 30_000);

test("普通独占创建的临时双名仅由本次发布回调证明，关闭回调后不再拥有该证明", async () => {
  const f = fixture(),
    created = "普通新建.md",
    bytes = Buffer.from("本次创建原字节\n");
  const callbacks: ("published" | "finalize")[] = [];
  const proofs: CreationPeerProof[] = [];
  const check = (phase: "published" | "finalize", proof: CreationPeerProof) => {
    callbacks.push(phase);
    proofs.push(proof);
    const info = lstatSync(path.join(f.root, created), { bigint: true });
    const stage = f.operations.load("ordinary-create-proof")!.steps[0]!.creationStage!;
    // Windows and native no-replace rename may publish without the temporary
    // second name. Only the actual registered same-operation hardlink can prove two names.
    if (info.nlink === 2n) {
      const peer = lstatSync(path.join(f.root, stage), { bigint: true });
      expect(peer.nlink).toBe(2n);
      expect(peer.ino).toBe(info.ino);
      expect(peer.dev).toBe(info.dev);
      expect(proof(created, info, sha(bytes).slice(0, 16))).toBe(true);
    } else {
      expect(info.nlink).toBe(1n);
      expect(proof(created, info, sha(bytes).slice(0, 16))).toBe(false);
    }
    expect(proof(f.other, info, sha(bytes).slice(0, 16))).toBe(false);
    if (phase === "finalize") expect(proofs[0]!(created, info, sha(bytes).slice(0, 16))).toBe(false);
  };
  const result = await f.operations.run(
    "ordinary-create-proof",
    "ordinary-create",
    [{ action: "write", path: created, bytes, expectedVersion: null }],
    {
      afterPublish: (_index, proof) => check("published", proof),
      beforeFinalize: (proof) => check("finalize", proof),
    },
  );
  expect(result.state).toBe("committed");
  expect(callbacks).toEqual(["published", "finalize"]);
  expect(f.get(created)).toBe("本次创建原字节\n");
  const info = lstatSync(path.join(f.root, created), { bigint: true });
  expect(info.nlink).toBe(1n);
  expect(proofs.every((proof) => !proof(created, info, sha(bytes).slice(0, 16)))).toBe(true);
}, 30_000);

test("确认期间同名同状态的工作字节变化或 index 内容变化，拒绝且完整保留新版本", async () => {
  const f = fixture();
  const first = await f.prepare();
  f.put(f.selected, "后来保存\n");
  await expect(f.perform(first, "stale-worktree")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(f.get(f.selected)).toBe("后来保存\n");
  const second = await f.prepare();
  f.git("add", "--", f.other);
  const index = f.index();
  await expect(f.perform(second, "stale-index")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(f.get(f.selected)).toBe("后来保存\n");
  expect(f.index()).toEqual(index);
  expect(existsSync(f.indexPath + ".lock")).toBe(false);
}, 30_000);

test("实际写发布前有新的正常保存，保留后来字节；不越过原工作区确认", async () => {
  const f = fixture(),
    index = f.index(),
    review = await f.prepare();
  let updated = false;
  await expect(
    f.perform(review, "during-write", () => {
      f.files.assertWritable();
      if (!updated && f.operations.load("during-write")?.state === "prepared") {
        updated = true;
        f.put(f.selected, "准备期间保存的版本\n");
      }
    }),
  ).rejects.toMatchObject({ code: expect.stringMatching(/VERSION_CONFLICT|WRITE_PARTIAL/) });
  expect(updated).toBe(true);
  expect(f.get(f.selected)).toBe("准备期间保存的版本\n");
  expect(f.index()).toEqual(index);
  expect(f.get(f.other)).toBe("邻项未暂存修改\n");
}, 30_000);

test("原权限撤回、普通 Git index 被另一操作占用，绝不执行或删除另一所有者锁", async () => {
  const f = fixture(),
    index = f.index(),
    review = await f.prepare();
  await expect(
    f.perform(review, "no-write", () => {
      throw errors.readOnlyVault();
    }),
  ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  const lock = f.indexPath + ".lock";
  writeFileSync(lock, "另一个实际操作", { flag: "wx" });
  await expect(f.perform(review, "busy-index")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(readFileSync(lock, "utf8")).toBe("另一个实际操作");
  expect(f.get(f.selected)).toBe("未暂存修改\n");
  expect(f.index()).toEqual(index);
}, 30_000);

test("未跟踪、没有未暂存变化、特殊换行属性不走弃用写入口", async () => {
  const f = fixture(),
    index = f.index();
  await expect(f.prepare(f.untracked)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  f.put(f.selected, "暂存版本\n");
  await expect(f.prepare()).rejects.toMatchObject({ code: "INVALID_INPUT" });
  f.put(f.selected, "另外的未暂存版本\n");
  f.put(".gitattributes", "*.md text eol=crlf\n");
  await expect(f.prepare()).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(f.get(f.selected)).toBe("另外的未暂存版本\n");
  expect(f.get(f.untracked)).toBe("未跟踪原字节\n");
  expect(f.index()).toEqual(index);
}, 30_000);
