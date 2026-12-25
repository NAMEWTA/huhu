import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { listDir, SearchIndex, VaultIndex } from "../../packages/vault/src/index.js";
import {
  captureScaleStep,
  children,
  hitPath,
  inventory,
  prefix,
  prefixFailures,
  query,
  requireScaleSteps,
  schedule,
  sha256,
  summarize,
  target,
  verifyListing,
  verifySave,
  verifySearch,
} from "./scale-baseline.js";

const roots: string[] = [];
function temporary() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-p01-test-"));
  roots.push(root);
  return root;
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test("只继续已完成的超时前序，保留预算失败，跳过、漏测和早退必须中止", () => {
  const passed = prefix.map((title) => ({ title, status: "passed", errors: [] }));
  const withFailure = (at: number, stack = "at atMost (tests/e2e/perf.spec.ts:34:29)") =>
    passed.map((r, i) =>
      i === at
        ? {
            ...r,
            status: "failed",
            error: { stack },
            errors: [{ message: "expect(received).toBeLessThanOrEqual(expected)" }],
          }
        : r,
    );
  expect(prefixFailures(passed)).toEqual([]);
  expect(prefixFailures(withFailure(2))).toEqual([prefix[2]]);
  expect(() => prefixFailures(withFailure(0))).toThrow();
  expect(() => prefixFailures(withFailure(4))).toThrow();
  expect(() => prefixFailures(withFailure(2, "timeout"))).toThrow();
  expect(() => prefixFailures(passed.slice(1))).toThrow();
  expect(() => prefixFailures(passed.map((r) => ({ ...r, status: "skipped" })))).toThrow();
  expect(() => prefixFailures(passed.toReversed())).toThrow();
});

test("五对交错，缺测、超限与错误分别结算，诊断另跑一对", () => {
  const plan = schedule(false);
  expect(plan.map((row) => row.arm)).toEqual(Array(5).fill(["alone", "after"]).flat());
  expect(new Set(plan.map((row) => row.id)).size).toBe(10);
  expect(schedule(true)).toEqual(plan.slice(0, 2));
  const rows = summarize([
    { arm: "alone", treeMs: 6000, failure: null },
    { arm: "alone", treeMs: 6000.1, failure: "wrong path" },
    { arm: "after", treeMs: null, failure: "interrupted" },
  ]);
  expect(rows[0]).toMatchObject({ over: 1, maxMs: 6000.1, missing: 0, failures: 1 });
  expect(rows[1]).toMatchObject({ over: 0, maxMs: null, missing: 1, failures: 1 });
});

test("同字节异序等价，同尺寸篡改、改名和空目录缺失改变指纹", () => {
  const a = temporary();
  const b = temporary();
  mkdirSync(path.join(a, "empty"));
  writeFileSync(path.join(a, "note"), "A");
  writeFileSync(path.join(b, "note"), "A");
  const expected = inventory(a).digest;
  expect(inventory(b).digest).not.toBe(expected);
  mkdirSync(path.join(b, "empty"));
  expect(inventory(b).digest).toBe(expected);
  writeFileSync(path.join(b, "note"), "B");
  expect(inventory(b).digest).not.toBe(expected);
  writeFileSync(path.join(b, "note"), "A");
  renameSync(path.join(b, "note"), path.join(b, "other"));
  expect(inventory(b).digest).not.toBe(expected);
});

test("拒绝虚拟树里的同名异路径、残缺清单、错误命中和伪保存", () => {
  const wrong = "文件夹1/笔记0.md";
  verifyListing([...children].reverse(), [target]);
  expect(() => verifyListing(children, [wrong])).toThrow();
  expect(() => verifyListing([wrong, ...children.slice(1)], [target])).toThrow();
  expect(() => verifyListing(children.slice(1), [target])).toThrow();
  const hit = { path: hitPath, title: query, kind: "note" };
  verifySearch({ indexing: false, hits: [hit] });
  expect(() => verifySearch({ indexing: true, hits: [hit] })).toThrow();
  expect(() => verifySearch({ indexing: false, hits: [] })).toThrow();
  expect(() => verifySearch({ indexing: false, hits: [{ ...hit, path: "文件夹48/笔记9998.md" }] })).toThrow();
  expect(() => verifySearch({ indexing: false, hits: [{ ...hit, title: "笔记9998" }] })).toThrow();
  const original = "# 笔记0\n\n#发布\n\n发布发布相关的第 0 段内容\n";
  const edited = Buffer.from("# 笔记0x\n\n\\#发布\n\n发布发布相关的第 0 段内容\n");
  const version = sha256(edited).slice(0, 16);
  verifySave(original, "已保存", edited, version);
  expect(() => verifySave(original, "已保存", edited, "wrong")).toThrow();
  expect(() => verifySave(original, "已保存", Buffer.from(original), version)).toThrow();
  expect(() => verifySave(original, "保存结果待核实", edited, version)).toThrow();
});

// Inject faults outside the timed Electron runs. Keep > 50 files so that
// build() yields mid-batch, as in the production VaultIndex.
test("建库中写入、改名、删除后核对标签反链，取消及故障后从盘重开", async () => {
  const root = temporary();
  const file = (name: string) => path.join(root, name);
  for (let i = 0; i < 100; i++) writeFileSync(file(`笔记${i}.md`), "unchanged");
  writeFileSync(file("移除.md"), "deletedtoken");
  const index = new VaultIndex(root);
  const building = index.build();
  expect(index.indexing).toBe(true);
  writeFileSync(file("笔记0.md"), "---\ntags: [新标签]\n---\nupdatedtoken [[新名]]\n");
  renameSync(file("笔记1.md"), file("新名.md"));
  rmSync(file("移除.md"));
  index.applyChanges([
    { change: "modified", path: "笔记0.md" },
    { change: "renamed", from: "笔记1.md", path: "新名.md" },
    { change: "deleted", path: "移除.md" },
  ]);
  const check = (current: VaultIndex) => {
    expect(current.indexing).toBe(false);
    expect(current.entry("笔记1.md")).toBeUndefined();
    expect(current.entry("新名.md")?.type).toBe("file");
    expect(current.entry("移除.md")).toBeUndefined();
    expect(current.query("deletedtoken").hits).toEqual([]);
    expect(current.query("updatedtoken").hits.map((hit) => hit.path)).toEqual(["笔记0.md"]);
    expect(current.tagsOf("笔记0.md")).toEqual(["新标签"]);
    expect(current.backlinks("新名.md").map((hit) => hit.path)).toEqual(["笔记0.md"]);
  };
  expect(await building).toBe(true);
  check(index);
  const rebuilding = index.reindex();
  index.cancel();
  expect(await rebuilding).toBe(false);
  check(index);
  const fault = vi.spyOn(SearchIndex.prototype, "upsert").mockImplementationOnce(() => {
    throw new Error("P01 index fault");
  });
  await expect(index.reindex()).rejects.toThrow("P01 index fault");
  fault.mockRestore();
  check(index);
  const reopened = new VaultIndex(root);
  expect(await reopened.build()).toBe(true);
  check(reopened);
});

test.skipIf(process.platform === "win32")("空目录、隐藏、链接和受保护项的列举与索引范围分开核对", async () => {
  const root = temporary();
  mkdirSync(path.join(root, "empty"));
  mkdirSync(path.join(root, ".agents"));
  writeFileSync(path.join(root, ".agents/internal.md"), "internal");
  writeFileSync(path.join(root, ".hidden.md"), "visible");
  symlinkSync(".hidden.md", path.join(root, "alias.md"));
  expect(listDir(root, "").entries.map((entry) => entry.path)).not.toContain(".agents");
  const entries = listDir(root, "", { includeProtected: true }).entries;
  expect(entries).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ path: ".agents", protected: "agents" }),
      expect.objectContaining({ path: "empty", kind: "dir" }),
      expect.objectContaining({ path: "alias.md", linkTarget: { inside: true } }),
      expect.objectContaining({ path: ".hidden.md", kind: "file" }),
    ]),
  );
  const index = new VaultIndex(root);
  await index.build();
  expect(index.entries().map((entry) => entry.path)).toEqual([".hidden.md"]);
});

test("采样和回执失败各保留原异常，后续发布仍执行一次", () => {
  const command = new Error("isolated command failed");
  const receipt = new Error("invalid sample");
  const writes: string[] = [];
  const ran = captureScaleStep(() => {
    writes.push("run");
    throw command;
  });
  const read = captureScaleStep(() => {
    writes.push("read");
    throw receipt;
  });
  const published = captureScaleStep(() => {
    writes.push("publish");
  });
  let reason: unknown;
  try {
    requireScaleSteps(ran, read, published);
  } catch (error) {
    reason = error;
  }
  expect(reason).toBeInstanceOf(AggregateError);
  if (!(reason instanceof AggregateError)) throw new Error("Missing both scale failures");
  expect(reason.errors).toEqual([command, receipt]);
  expect(reason.cause).toBe(command);
  expect(writes).toEqual(["run", "read", "publish"]);
});

test("正常完成不会制造错误，独立采样或发布失败按原对象抛出", () => {
  const ok = captureScaleStep(() => undefined);
  expect(() => requireScaleSteps(ok, ok, ok)).not.toThrow();
  for (const at of [0, 1, 2]) {
    const problem = new Error("owned step " + at);
    const fail = captureScaleStep(() => {
      throw problem;
    });
    let seen: unknown;
    try {
      requireScaleSteps(...[0, 1, 2].map((i) => (i === at ? fail : ok)));
    } catch (error) {
      seen = error;
    }
    expect(seen).toBe(problem);
  }
});
