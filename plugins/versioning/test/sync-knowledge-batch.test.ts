import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { HuhuError } from "@huhu/contracts";
import { GitRunner } from "../src/engine/git.js";
import { SafeGit } from "../src/engine/safe-git.js";
import { SyncContent, type KnowledgeSyncPolicy } from "../src/engine/sync-content.js";

test("出站历史按树批读正文，同一对象的改名、模式变化和原路径不同版本分别核查", async () => {
  const root = mkdtempSync(join(tmpdir(), "huhu-knowledge-batch-"));
  try {
    const git = new GitRunner({
      workTree: root,
      env: {
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.invalid",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.invalid",
      },
    });
    const run = async (args: string[], input = "") => (await git.run(args, { input })).stdout.trim();
    await run(["init", "--quiet", "--template="]);
    const original = "原文\0\n第二行\n";
    const blob = (text: string) => run(["hash-object", "-w", "--stdin"], text);
    const old = await blob(original);
    const next = await blob("修改");
    const ignored = await blob("无需治理");
    const commit = async (parent?: string) => {
      const tree = await run(
        ["mktree", "-z"],
        [
          "100644 blob " + (parent ? next : old) + "\tedited.md",
          "100644 blob " + ignored + "\tignored.bin",
          "100644 blob " + old + "\tkeep.md",
          (parent ? "100755" : "100644") + " blob " + old + "\tmode.md",
          "100644 blob " + old + (parent ? "\trenamed.md" : "\told.md"),
        ].join("\0") + "\0",
      );
      return run(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", "fixture"]);
    };
    const head = await commit(await commit());
    const text = vi.spyOn(git, "run");
    const binary = vi.spyOn(git, "runBuffer");
    const checks: [string, string, string][] = [];
    const policy: KnowledgeSyncPolicy = {
      known: () => false,
      inspect: (file) => file.endsWith(".md"),
      check(file, bytes, direction) {
        checks.push([file, Buffer.from(bytes).toString(), direction]);
        return undefined;
      },
      assertCurrent: vi.fn(),
    };
    const content = new SyncContent(
      root,
      git,
      new SafeGit(git),
      () => policy,
      () => [],
    );
    await content.verifyOutbound(head, null, [], new AbortController().signal, policy);
    expect(checks).toEqual([
      ["edited.md", "修改", "outbound"],
      ...["keep.md", "mode.md", "renamed.md", "edited.md", "mode.md", "old.md"].map((file) => [
        file,
        original,
        "outbound",
      ]),
    ]);
    expect(policy.assertCurrent).toHaveBeenCalledTimes(2);
    const reads = [...text.mock.calls, ...binary.mock.calls].filter(([args]) => args[0] === "cat-file");
    expect(reads.length).toBeLessThanOrEqual(4);
    for (const [args, options] of reads) {
      expect(args).not.toContain(ignored);
      expect(options?.input?.toString() ?? "").not.toContain(ignored);
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 30_000);

const first = "a".repeat(40);
const second = "b".repeat(40);
const head = "c".repeat(40);
const large = 10 * 1024 * 1024 + 1;

function inspection() {
  const git = new GitRunner({ workTree: "unused" });
  const controller = new AbortController();
  const policy: KnowledgeSyncPolicy = {
    known: () => true,
    inspect: () => true,
    check: vi.fn(() => undefined),
    assertCurrent: vi.fn(),
  };
  const response = {
    mode: "100644",
    metadata: first + " blob 1\n" + second + " blob 1\n",
    bytes: Buffer.from(first + " blob 1\nA\n" + second + " blob 1\nB\n"),
  };
  const metadata = vi.spyOn(git, "run").mockImplementation(async (args, options) => {
    let stdout;
    if (args[0] === "rev-list") stdout = head + "\n";
    else if (args[0] === "ls-tree")
      stdout = "100644 blob " + first + "\ta.md\0" + response.mode + " blob " + second + "\tb.md\0";
    else if (args[0] === "cat-file" && args[1] === "--batch-check") {
      expect(options?.signal).toBe(controller.signal);
      stdout = response.metadata;
    } else throw new Error("Unexpected Git command");
    return { code: 0, stderr: "", stdout };
  });
  const read = vi.spyOn(git, "runBuffer").mockImplementation(async (args, options) => {
    expect(args).toEqual(["cat-file", "--batch"]);
    expect(options?.signal).toBe(controller.signal);
    return response.bytes;
  });
  const content = new SyncContent(
    "unused",
    git,
    new SafeGit(git),
    () => policy,
    () => [],
  );
  const verify = () => content.verifyOutbound(head, null, [], controller.signal, policy);
  return { response, controller, read, metadata, policy, verify };
}

test.each(["metadata", "payload"])("整批 %s 读取失败仍按顺序报告首个拒绝，未失权时保留读取失败", async (phase) => {
  for (const denied of [true, false]) {
    const f = inspection();
    const failure = new Error("损坏的后续对象");
    const run = f.metadata.getMockImplementation()!;
    f.metadata.mockImplementation(async (args, options) => {
      if (args[1] !== "--batch-check") return run(args, options);
      const ids = options!.input!.toString().trim().split("\n");
      if (phase === "metadata" && ids.length > 1) throw failure;
      return { code: 0, stderr: "", stdout: ids.map((id) => id + " blob 1\n").join("") };
    });
    f.read.mockImplementation(async (_, options) => {
      const ids = options!.input!.toString().trim().split("\n");
      if (phase === "payload" && ids.length > 1) throw failure;
      return Buffer.from(ids.map((id) => id + " blob 1\n" + (id === first ? "A" : "B") + "\n").join(""));
    });
    f.policy.check = vi.fn(() => (denied ? "未获导出授权" : undefined));
    if (denied) await expect(f.verify()).rejects.toThrow(/a\.md（未获导出授权）/u);
    else await expect(f.verify()).rejects.toBe(failure);
    expect(f.policy.check).toHaveBeenCalledTimes(denied ? 1 : 2);
    expect(f.policy.assertCurrent).not.toHaveBeenCalled();
  }
});

test.each(["mode", "size", "missing"])("后续文件的 %s 错误不能遮住先前正文被拒绝的原因", async (cause) => {
  const f = inspection();
  f.policy.check = () => "未获导出授权";
  f.response.metadata = first + " blob 1\n";
  f.response.bytes = Buffer.from(first + " blob 1\nA\n");
  if (cause === "mode") f.response.mode = "120000";
  if (cause === "size") f.response.metadata += second + " blob " + large + "\n";
  if (cause === "missing") f.response.metadata += second + " missing\n";
  await expect(f.verify()).rejects.toThrow(/a\.md（未获导出授权）/u);
  expect(f.read.mock.calls[0]?.[1]?.input).toBe(first + "\n");
});

test("批读超时不拆分重试或交付不完整的授权", async () => {
  const f = inspection();
  const failure = new HuhuError("GIT_OFFLINE", "Git 命令超时");
  f.read.mockRejectedValue(failure);
  await expect(f.verify()).rejects.toBe(failure);
  expect(f.read).toHaveBeenCalledTimes(1);
  expect(f.metadata.mock.calls.filter(([args]) => args[1] === "--batch-check")).toHaveLength(1);
  expect(f.policy.check).not.toHaveBeenCalled();
  expect(f.policy.assertCurrent).not.toHaveBeenCalled();
});

test("单个文本超过 10 MiB 时不读正文", async () => {
  const f = inspection();
  f.response.metadata = first + " blob " + large + "\n" + second + " blob 1\n";
  await expect(f.verify()).rejects.toThrow(/a\.md（文本超过同步治理核查上限）/u);
  expect(f.read).not.toHaveBeenCalled();
});

test.each(["oid", "type", "size", "trailing", "truncated"])("拒绝无法完整核验的批读结果 %s", async (cause) => {
  const f = inspection();
  if (cause === "oid") f.response.metadata = f.response.metadata.replace(first, second);
  if (cause === "type") f.response.metadata = f.response.metadata.replace("blob", "tree");
  if (cause === "size") f.response.metadata = f.response.metadata.replace("blob 1", "blob -1");
  if (cause === "trailing") f.response.metadata += second + " blob 1\n";
  if (cause === "truncated") f.response.bytes = f.response.bytes.subarray(0, -1);
  await expect(f.verify()).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(f.policy.assertCurrent).not.toHaveBeenCalled();
});

test("核查中取消即停止同批后续路径", async () => {
  const f = inspection();
  f.policy.check = vi.fn(() => {
    f.controller.abort();
    return undefined;
  });
  await expect(f.verify()).rejects.toMatchObject({ details: { reason: "cancelled" } });
  expect(f.policy.check).toHaveBeenCalledTimes(1);
  expect(f.policy.assertCurrent).not.toHaveBeenCalled();
});
