import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { afterEach, describe, expect, test, vi } from "vitest";
import { VaultGit } from "../src/engine/repo.js";
import { VaultSync } from "../src/engine/sync.js";

// Windows 上每次 git 调用都要几百毫秒，一个用例里有几十次：默认的 5 秒不够
vi.setConfig({ testTimeout: 60_000 });

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); // Windows 上 git 子进程刚退出时目录可能还被占着
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-cf-"));
  dirs.push(d);
  return d;
};
const put = (root: string, rel: string, text: string | Buffer) => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), text);
};
const read = (root: string, rel: string) => readFileSync(path.join(root, rel), "utf8");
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

async function twoVaults(hooks = {}) {
  const remote = tmp();
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", remote]);
  const aroot = tmp();
  await new VaultGit(aroot).init();
  git(aroot, "checkout", "-q", "-b", "main");
  const a = new VaultSync(aroot);
  a.update({ remote, branch: "main", mode: "full" });
  const broot = tmp();
  execFileSync("git", ["init", "-q", "--initial-branch=main", broot]);
  const b = new VaultSync(broot, undefined, hooks);
  b.update({ remote, branch: "main", mode: "full" });
  return { remote, a: { root: aroot, sync: a }, b: { root: broot, sync: b } };
}

/** 制造一个冲突：返回 B（冲突方）。 */
async function conflicted(
  files: Record<string, [base: string | Buffer, mine: string | Buffer, theirs: string | Buffer]>,
  hooks = {},
) {
  const v = await twoVaults(hooks);
  for (const [p, [base]] of Object.entries(files)) put(v.a.root, p, base);
  await v.a.sync.run("sync");
  await v.b.sync.run("pull");
  for (const [p, [, , theirs]] of Object.entries(files)) put(v.a.root, p, theirs);
  await v.a.sync.run("sync");
  for (const [p, [, mine]] of Object.entries(files)) put(v.b.root, p, mine);
  let err: { code?: string; details?: { sessionId?: string } } = {};
  await v.b.sync.run("sync").catch((e: unknown) => {
    err = e as typeof err;
  });
  expect(err.code).toBe("GIT_CONFLICT");
  return { ...v, sessionId: err.details?.sessionId as string };
}

const lines = (n: number, edit: Record<number, string> = {}) =>
  Array.from({ length: n }, (_, i) => `${edit[i] ?? `行${i}`}\n`).join("");

const conflictState = (root: string, remote: string, file = "n.md") => ({
  branch: git(root, "symbolic-ref", "HEAD"),
  local: git(root, "for-each-ref", "refs/heads"),
  index: git(root, "ls-files", "--stage"),
  file: readFileSync(path.join(root, file)),
  session: read(root, ".huhu/sync/conflict.json"),
  remote: git(remote, "for-each-ref", "refs/heads"),
});

describe("同步冲突解决", () => {
  test("冲突时工作区没有冲突标记、没有 MERGE_HEAD，会话只存 OID 不存内容，重启后状态仍为 conflict", async () => {
    const v = await conflicted({ "共享.md": [lines(10), lines(10, { 2: "本地改" }), lines(10, { 2: "远端改" })] });
    expect(read(v.b.root, "共享.md")).toBe(lines(10, { 2: "本地改" }));
    expect(existsSync(path.join(v.b.root, ".git/MERGE_HEAD"))).toBe(false);
    const raw = readFileSync(path.join(v.b.root, ".huhu/sync/conflict.json"), "utf8");
    expect(raw).not.toContain("本地改");
    expect(raw).not.toContain("远端改");
    const reopened = new VaultSync(v.b.root); // 模拟重启
    expect(reopened.status()).toMatchObject({ name: "conflict" });
    expect((await reopened.conflicts())?.files).toEqual([{ path: "共享.md", kind: "blocks", blocks: 1 }]);
  });

  test("逐块解决：多个冲突块各选不同，生成合并提交并推送；远端副本拿到结果", async () => {
    const v = await conflicted({
      "n.md": [lines(20), lines(20, { 1: "L1", 15: "L15" }), lines(20, { 1: "R1", 15: "R15" })],
    });
    const view = await v.b.sync.conflictFile("n.md");
    expect(view.kind).toBe("blocks");
    if (view.kind !== "blocks") return;
    expect(view.segments.filter((s) => s.kind === "conflict")).toMatchObject([
      { index: 0, base: "行1\n", ours: "L1\n", theirs: "R1\n" },
      { index: 1, base: "行15\n", ours: "L15\n", theirs: "R15\n" },
    ]);
    expect(v.b.sync.status()).toMatchObject({ name: "conflict" });
    const r = await v.b.sync.resolveConflicts(v.sessionId, [
      { path: "n.md", blocks: ["theirs", { custom: "手工合并\n" }] },
    ]);
    expect(r.pushed).toBe(true);
    expect(read(v.b.root, "n.md")).toBe(lines(20, { 1: "R1", 15: "手工合并" }));
    expect(git(v.b.root, "rev-list", "--parents", "-n1", "HEAD").trim().split(" ")).toHaveLength(3); // 合并提交有两个父提交
    expect(v.b.sync.status().name).toBe("idle");
    expect(existsSync(path.join(v.b.root, ".huhu/sync/conflict.json"))).toBe(false);
    await v.a.sync.run("pull");
    expect(read(v.a.root, "n.md")).toBe(lines(20, { 1: "R1", 15: "手工合并" }));
  });

  test("远端新增了无关文件：解决后一并合入", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    put(v.a.root, "另一个.md", "新文件\n");
    await v.a.sync.run("sync");
    // 不 fetch 的情况下解决：会话里的 remoteHead 仍是旧的，无关文件在随后的同步里拉到
    const r = await v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }]);
    expect(read(v.b.root, "n.md")).toBe(lines(6, { 3: "L" }));
    expect(r.syncError).toBeUndefined();
    expect(read(v.b.root, "另一个.md")).toBe("新文件\n");
  });

  test("一方删除、一方修改：只能整文件选择；选择删除后文件被移除", async () => {
    const v = await twoVaults();
    put(v.a.root, "d.md", "x\ny\n");
    await v.a.sync.run("sync");
    await v.b.sync.run("pull");
    rmSync(path.join(v.a.root, "d.md"));
    await v.a.sync.run("sync");
    put(v.b.root, "d.md", "x\nY\n");
    const err = await v.b.sync.run("sync").catch((e: unknown) => e as { details: { sessionId: string } });
    const sessionId = (err as { details: { sessionId: string } }).details.sessionId;
    const view = await v.b.sync.conflictFile("d.md");
    expect(view).toMatchObject({ kind: "whole", ours: { exists: true }, theirs: { exists: false } });
    await expect(v.b.sync.resolveConflicts(sessionId, [{ path: "d.md", blocks: [] }])).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await v.b.sync.resolveConflicts(sessionId, [{ path: "d.md", whole: "delete" }]);
    expect(existsSync(path.join(v.b.root, "d.md"))).toBe(false);
  });

  test("二进制文件：拒绝逐块合并并保留会话，整文件二选一，内容字节保真", async () => {
    const bin = (n: number) => Buffer.from([0, 1, 2, n, 255, 0]);
    const v = await conflicted({ "a.bin": [bin(1), bin(2), bin(3)] });
    expect(await v.b.sync.conflictFile("a.bin")).toMatchObject({
      kind: "whole",
      ours: { binary: true },
      theirs: { binary: true },
    });
    const before = conflictState(v.b.root, v.remote, "a.bin");
    expect(before.file).toEqual(bin(2));
    await expect(
      v.b.sync.resolveConflicts(v.sessionId, [{ path: "a.bin", blocks: [{ custom: "不能写入二进制文件" }] }]),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(conflictState(v.b.root, v.remote, "a.bin")).toEqual(before);
    expect(v.b.sync.status().name).toBe("conflict");
    await v.b.sync.resolveConflicts(v.sessionId, [{ path: "a.bin", whole: "theirs" }]);
    expect(readFileSync(path.join(v.b.root, "a.bin")).equals(bin(3))).toBe(true);
  });

  test("新会话保存分析算法，长而稀疏的实际 Git 冲突重开后保持块编号并真实解决", async () => {
    const v = await conflicted({
      "n.md": [lines(5000), lines(5000, { 1: "L1", 4998: "L2" }), lines(5000, { 1: "R1", 4998: "R2" })],
    });
    let reopened: VaultSync | undefined;
    try {
      const sessionFile = path.join(v.b.root, ".huhu/sync/conflict.json");
      const stored = readFileSync(sessionFile);
      expect(JSON.parse(stored.toString("utf8"))).toMatchObject({
        id: v.sessionId,
        analysisAlgorithm: "myers-v1",
        files: [{ path: "n.md", summary: { kind: "blocks", blocks: 2 } }],
      });
      const before = await v.b.sync.conflictFile("n.md");
      expect(before).toMatchObject({ kind: "blocks" });
      if (before.kind !== "blocks") throw new Error("未产生稀疏冲突块");
      expect(before.segments.filter((s) => s.kind === "conflict")).toEqual([
        { kind: "conflict", index: 0, base: "行1\n", ours: "L1\n", theirs: "R1\n" },
        { kind: "conflict", index: 1, base: "行4998\n", ours: "L2\n", theirs: "R2\n" },
      ]);
      v.b.sync.dispose();
      reopened = new VaultSync(v.b.root);
      expect((await reopened.conflicts())?.id).toBe(v.sessionId);
      expect(await reopened.conflictFile("n.md")).toEqual(before);
      expect(readFileSync(sessionFile)).toEqual(stored);
      await reopened.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours", "theirs"] }]);
      expect(read(v.b.root, "n.md")).toBe(lines(5000, { 1: "L1", 4998: "R2" }));
      expect(git(v.b.root, "rev-list", "--parents", "-n1", "HEAD").trim().split(" ")).toHaveLength(3);
      await v.a.sync.run("pull");
      expect(read(v.a.root, "n.md")).toBe(lines(5000, { 1: "L1", 4998: "R2" }));
    } finally {
      if (reopened) reopened.dispose();
      else v.b.sync.dispose();
      v.a.sync.dispose();
    }
  });

  test("老会话无算法字段时仍使用原分段预算；重开只读不重写记录，原整文件选择准确", async () => {
    const base = lines(5000);
    const mine = lines(5000, { 1: "L1", 4998: "L2" });
    const theirs = lines(5000, { 1: "R1", 4998: "R2" });
    const v = await conflicted({ "n.md": [base, mine, theirs] });
    let reopened: VaultSync | undefined;
    try {
      const sessionFile = path.join(v.b.root, ".huhu/sync/conflict.json");
      const legacy = JSON.parse(readFileSync(sessionFile, "utf8"));
      delete legacy.analysisAlgorithm;
      // Original trimmed LCS exceeded its 4M-cell budget.
      legacy.files[0].summary = { kind: "whole", blocks: 0, reason: "文件改动过大，无法逐块比较" };
      const bytes = Buffer.from(JSON.stringify(legacy, null, 2));
      writeFileSync(sessionFile, bytes);
      const head = git(v.b.root, "rev-parse", "HEAD").trim();
      v.b.sync.dispose();
      reopened = new VaultSync(v.b.root);
      expect((await reopened.conflicts())?.files).toEqual([
        { path: "n.md", kind: "whole", blocks: 0, reason: "文件改动过大，无法逐块比较" },
      ]);
      expect(await reopened.conflictFile("n.md")).toMatchObject({ kind: "whole" });
      expect(readFileSync(sessionFile)).toEqual(bytes);
      expect(git(v.b.root, "rev-parse", "HEAD").trim()).toBe(head);
      expect(read(v.b.root, "n.md")).toBe(mine);
      await reopened.resolveConflicts(v.sessionId, [{ path: "n.md", whole: "theirs" }]);
      expect(read(v.b.root, "n.md")).toBe(theirs);
    } finally {
      if (reopened) reopened.dispose();
      else v.b.sync.dispose();
      v.a.sync.dispose();
    }
  });

  test("重复行实际 Git 三阶段冲突，即使新最短脚本无冲突块也只允许明确整文件选择", async () => {
    const base = "b\na\n",
      mine = "b\n",
      theirs = "a\nb\nb\n";
    const v = await conflicted({ "n.md": [base, mine, theirs] });
    try {
      const file = path.join(v.b.root, ".huhu/sync/conflict.json");
      const bytes = readFileSync(file);
      expect(JSON.parse(bytes.toString("utf8"))).toMatchObject({
        analysisAlgorithm: "myers-v1",
        files: [
          {
            path: "n.md",
            summary: { kind: "whole", blocks: 0 },
            base: { mode: "100644" },
            ours: { mode: "100644" },
            theirs: { mode: "100644" },
          },
        ],
      });
      expect(await v.b.sync.conflictFile("n.md")).toMatchObject({
        kind: "whole",
        reason: "Git 已报告冲突，无法确认逐块对齐，请选择整文件版本",
      });
      const head = git(v.b.root, "rev-parse", "HEAD").trim();
      await expect(v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: [] }])).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      expect(readFileSync(file)).toEqual(bytes);
      expect(git(v.b.root, "rev-parse", "HEAD").trim()).toBe(head);
      expect(read(v.b.root, "n.md")).toBe(mine);
      await v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", whole: "ours" }]);
      expect(read(v.b.root, "n.md")).toBe(mine);
      expect(git(v.b.root, "rev-list", "--parents", "-n1", "HEAD").trim().split(" ")).toHaveLength(3);
    } finally {
      v.b.sync.dispose();
      v.a.sync.dispose();
    }
  });

  test("旧重复行真实冲突仍按原 LCS 块号与语义，不把旧选择映射到新对齐", async () => {
    const base = "b\na\n",
      mine = "b\n",
      theirs = "a\nb\nb\n";
    const v = await conflicted({ "n.md": [base, mine, theirs] });
    let reopened: VaultSync | undefined;
    try {
      const file = path.join(v.b.root, ".huhu/sync/conflict.json");
      const stored = JSON.parse(readFileSync(file, "utf8"));
      delete stored.analysisAlgorithm;
      stored.files[0].summary = { kind: "blocks", blocks: 1 };
      const bytes = Buffer.from(JSON.stringify(stored, null, 2));
      writeFileSync(file, bytes);
      v.b.sync.dispose();
      reopened = new VaultSync(v.b.root);
      expect((await reopened.conflicts())?.files).toEqual([{ path: "n.md", kind: "blocks", blocks: 1 }]);
      expect(await reopened.conflictFile("n.md")).toEqual({
        path: "n.md",
        kind: "blocks",
        segments: [
          { kind: "common", text: "a\nb\n" },
          { kind: "conflict", index: 0, base: "a\n", ours: "", theirs: "b\n" },
        ],
      });
      expect(readFileSync(file)).toEqual(bytes);
      await reopened.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }]);
      // The old block choice includes the auto-merged unchanged common span.
      expect(read(v.b.root, "n.md")).toBe("a\nb\n");
      expect(git(v.b.root, "rev-list", "--parents", "-n1", "HEAD").trim().split(" ")).toHaveLength(3);
    } finally {
      if (reopened) reopened.dispose();
      else v.b.sync.dispose();
      v.a.sync.dispose();
    }
  });

  test("无法识别的未来冲突分析版本不套用任何现有选择，保留原工作区和会话", async () => {
    const mine = lines(6, { 3: "L" });
    const v = await conflicted({ "n.md": [lines(6), mine, lines(6, { 3: "R" })] });
    let reopened: VaultSync | undefined;
    try {
      const file = path.join(v.b.root, ".huhu/sync/conflict.json");
      const stored = JSON.parse(readFileSync(file, "utf8"));
      stored.analysisAlgorithm = "future-version";
      const bytes = Buffer.from(JSON.stringify(stored, null, 2));
      writeFileSync(file, bytes);
      const head = git(v.b.root, "rev-parse", "HEAD").trim();
      v.b.sync.dispose();
      reopened = new VaultSync(v.b.root);
      expect((await reopened.conflicts())?.files).toEqual([
        { path: "n.md", kind: "whole", blocks: 0, reason: "冲突分析版本不受支持，请重新同步" },
      ]);
      expect(await reopened.conflictFile("n.md")).toMatchObject({
        kind: "whole",
        reason: "冲突分析版本不受支持，请重新同步",
      });
      await expect(reopened.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }])).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      await expect(reopened.resolveConflicts(v.sessionId, [{ path: "n.md", whole: "ours" }])).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      expect(git(v.b.root, "rev-parse", "HEAD").trim()).toBe(head);
      expect(read(v.b.root, "n.md")).toBe(mine);
      expect(readFileSync(file)).toEqual(bytes);
    } finally {
      if (reopened) reopened.dispose();
      else v.b.sync.dispose();
      v.a.sync.dispose();
    }
  });

  test("过期：解决前本地又提交了 → VERSION_CONFLICT，会话作废", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    git(v.b.root, "-c", "user.name=u", "-c", "user.email=u@u", "commit", "-q", "--allow-empty", "-m", "又提交了一次");
    await expect(v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }])).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(existsSync(path.join(v.b.root, ".huhu/sync/conflict.json"))).toBe(false);
  });

  test("未提交的改动会被覆盖时拒绝，并且不留下半成品（HEAD 不变、会话保留）", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    const head = git(v.b.root, "rev-parse", "HEAD").trim();
    put(v.b.root, "n.md", lines(6, { 3: "L", 5: "解决期间又改了" }));
    await expect(v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["theirs"] }])).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    expect(git(v.b.root, "rev-parse", "HEAD").trim()).toBe(head);
    expect(read(v.b.root, "n.md")).toBe(lines(6, { 3: "L", 5: "解决期间又改了" }));
    expect(existsSync(path.join(v.b.root, ".huhu/sync/conflict.json"))).toBe(true);
  });

  test.each(["origin pushurl", "同步分支"])("B04 解决冲突前更换%s，拒绝应用和推送并保留会话", async (target) => {
    const mine = lines(6, { 3: "L" });
    const { a, b, remote, sessionId } = await conflicted({ "n.md": [lines(6), mine, lines(6, { 3: "R" })] });
    try {
      const head = git(b.root, "rev-parse", "HEAD");
      const branches = git(remote, "for-each-ref", "refs/heads");
      const session = read(b.root, ".huhu/sync/conflict.json");
      const other = target === "origin pushurl" ? tmp() : undefined;
      if (other) {
        git(other, "init", "--bare", "-q", "--initial-branch=main");
        git(b.root, "remote", "set-url", "--push", "origin", other);
      } else {
        b.sync.update({ branch: "other" });
      }

      await expect(b.sync.resolveConflicts(sessionId, [{ path: "n.md", blocks: ["theirs"] }])).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
      expect(git(b.root, "rev-parse", "HEAD")).toBe(head);
      expect(read(b.root, "n.md")).toBe(mine);
      expect(git(b.root, "show", ":n.md")).toBe(mine);
      expect(read(b.root, ".huhu/sync/conflict.json")).toBe(session);
      expect(b.sync.status().name).toBe("conflict");
      expect(git(remote, "for-each-ref", "refs/heads")).toBe(branches);
      if (other) expect(git(other, "for-each-ref", "refs/heads")).toBe("");
    } finally {
      b.sync.dispose();
      a.sync.dispose();
    }
  });

  test("B04 解决冲突后 full 只续推合并提交，保留手工暂存、后续编辑和未跟踪文件", async () => {
    const { a, b, remote, sessionId } = await conflicted({
      "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })],
    });
    try {
      const local = git(b.root, "rev-parse", "HEAD").trim();
      const upstream = git(remote, "rev-parse", "main").trim();
      put(b.root, "staged.md", "手工暂存\n");
      git(b.root, "add", "staged.md");
      put(b.root, "staged.md", "暂存后又改了\n");
      put(b.root, "draft.md", "未跟踪\n");

      const result = await b.sync.resolveConflicts(sessionId, [{ path: "n.md", blocks: [{ custom: "已决\n" }] }]);
      expect(result.pushed).toBe(true);
      expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(result.commit);
      expect(git(remote, "rev-parse", "main").trim()).toBe(result.commit);
      expect(git(remote, "show", "-s", "--format=%P", "main").trim()).toBe(`${local} ${upstream}`);
      expect(git(remote, "diff", "--name-only", local, "main").trim()).toBe("n.md");
      expect(git(remote, "show", "main:n.md")).toBe(lines(6, { 3: "已决" }));
      expect(read(b.root, "n.md")).toBe(lines(6, { 3: "已决" }));
      expect(git(b.root, "diff", "--cached", "--name-only").trim()).toBe("staged.md");
      expect(git(b.root, "show", ":staged.md")).toBe("手工暂存\n");
      expect(read(b.root, "staged.md")).toBe("暂存后又改了\n");
      expect(read(b.root, "draft.md")).toBe("未跟踪\n");
    } finally {
      b.sync.dispose();
      a.sync.dispose();
    }
  });

  test.each(["回退到共同基点", "删除"])("B04 解决冲突时远端 main 已%s，保留本地合并但拒绝续推", async (change) => {
    const { a, b, remote, sessionId } = await conflicted({
      "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })],
    });
    try {
      const local = git(b.root, "rev-parse", "HEAD").trim();
      const upstream = git(remote, "rev-parse", "main").trim();
      if (change === "删除") {
        git(remote, "update-ref", "-d", "refs/heads/main", upstream);
      } else {
        const base = git(b.root, "merge-base", local, upstream).trim();
        git(remote, "update-ref", "refs/heads/main", base, upstream);
      }
      const branches = git(remote, "for-each-ref", "refs/heads");

      const result = await b.sync.resolveConflicts(sessionId, [{ path: "n.md", blocks: [{ custom: "已决\n" }] }]);
      expect(result).toMatchObject({ pushed: false, syncError: "VERSION_CONFLICT" });
      expect(git(remote, "for-each-ref", "refs/heads")).toBe(branches);
      expect(git(b.root, "rev-parse", "HEAD").trim()).toBe(result.commit);
      expect(git(b.root, "show", "-s", "--format=%P", "HEAD").trim()).toBe(`${local} ${upstream}`);
      expect(git(b.root, "show", "HEAD:n.md")).toBe(lines(6, { 3: "已决" }));
      expect(read(b.root, "n.md")).toBe(lines(6, { 3: "已决" }));
      expect(await b.sync.conflicts()).toBeNull();
    } finally {
      b.sync.dispose();
      a.sync.dispose();
    }
  });

  test.each(["full", "follow"] as const)("B04 解决冲突时 %s 在覆盖前撤权，拒绝写入并保留会话", async (mode) => {
    let revoked = false;
    const denied = errors.permissionDenied("覆盖前已撤回授权");
    const check = () => {
      if (revoked) throw denied;
    };
    const { a, b, remote, sessionId } = await conflicted(
      { "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] },
      {
        beforeOverwrite: () => {
          revoked = true;
        },
      },
    );
    try {
      if (mode === "follow") b.sync.update({ mode });
      const before = conflictState(b.root, remote);
      expect(revoked).toBe(false);
      await expect(
        b.sync.resolveConflicts(sessionId, [{ path: "n.md", blocks: ["theirs"] }], undefined, undefined, check),
      ).rejects.toBe(denied);
      expect(revoked).toBe(true);
      expect(conflictState(b.root, remote)).toEqual(before);
      expect(b.sync.status().name).toBe("conflict");
    } finally {
      b.sync.dispose();
      a.sync.dispose();
    }
  });

  test("B04 解决冲突前 follow 切换到相同 HEAD 的本地新分支，拒绝应用并保留会话", async () => {
    const { a, b, remote, sessionId } = await conflicted({
      "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })],
    });
    try {
      b.sync.update({ mode: "follow" });
      git(b.root, "checkout", "-q", "-b", "other");
      expect(git(b.root, "rev-parse", "HEAD")).toBe(git(b.root, "rev-parse", "main"));
      const before = conflictState(b.root, remote);
      await expect(b.sync.resolveConflicts(sessionId, [{ path: "n.md", blocks: ["theirs"] }])).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
      expect(conflictState(b.root, remote)).toEqual(before);
      expect(b.sync.status().name).toBe("conflict");
    } finally {
      b.sync.dispose();
      a.sync.dispose();
    }
  });

  test("用户自己暂存的无关文件不会被带进合并提交", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    put(v.b.root, "私人.md", "不该进提交\n");
    git(v.b.root, "add", "私人.md");
    v.b.sync.update({ mode: "follow" }); // 只验证解决本身，跳过后续推送
    const r = await v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }]);
    expect(git(v.b.root, "ls-tree", "-r", "--name-only", r.commit)).not.toContain("私人.md");
    expect(git(v.b.root, "diff", "--cached", "--name-only")).toContain("私人.md"); // 仍保持暂存
  });

  test("输入必须恰好覆盖冲突文件，块选择数量必须一致", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    await expect(v.b.sync.resolveConflicts(v.sessionId, [{ path: "其他.md", blocks: [] }])).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: [] }])).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(v.b.sync.resolveConflicts("cf-bad", [{ path: "n.md", blocks: ["ours"] }])).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
  });

  test("覆盖前调用检查点钩子；语义校验失败 → 拒绝并不改动", async () => {
    const seen: string[][] = [];
    const v = await conflicted(
      { "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] },
      {
        beforeOverwrite: (p: string[]) => {
          seen.push(p);
        },
        validateResolved: (_p: string, t: string) => {
          if (t.includes("坏")) throw new Error("kind 无效");
        },
      },
    );
    await expect(
      v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: [{ custom: "坏\n" }] }]),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(seen).toEqual([]); // 校验先于覆盖
    await v.b.sync.resolveConflicts(v.sessionId, [{ path: "n.md", blocks: ["ours"] }]);
    expect(seen).toEqual([["n.md"]]);
  });

  test("放弃冲突：会话删除，文件不变，状态回到 idle；再次同步重新检测出同一冲突", async () => {
    const v = await conflicted({ "n.md": [lines(6), lines(6, { 3: "L" }), lines(6, { 3: "R" })] });
    expect(await v.b.sync.cancelConflicts()).toEqual({ cancelled: true });
    expect(v.b.sync.status().name).toBe("idle");
    expect(read(v.b.root, "n.md")).toBe(lines(6, { 3: "L" }));
    await expect(v.b.sync.run("sync")).rejects.toMatchObject({ code: "GIT_CONFLICT" });
    expect(await v.b.sync.cancelConflicts()).toEqual({ cancelled: true });
    expect(await v.b.sync.cancelConflicts()).toEqual({ cancelled: false });
  });
});
