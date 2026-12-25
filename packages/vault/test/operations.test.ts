import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as fsPromises from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { exportPackage, OperationLog, ReceiptLog, VaultFiles, versionOf } from "../src/index.js";
import * as moves from "../src/rename.js";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>();
  return { ...actual, open: vi.fn(actual.open), rm: vi.fn(actual.rm) };
});
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    openSync: vi.fn(actual.openSync),
    fstatSync: vi.fn(actual.fstatSync),
    closeSync: vi.fn(actual.closeSync),
    linkSync: vi.fn(actual.linkSync),
    rmSync: vi.fn(actual.rmSync),
    renameSync: vi.fn(actual.renameSync),
    writeFileSync: vi.fn(actual.writeFileSync),
  };
});

import { createRequire } from "node:module";
const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function vault() {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-w-"));
  dirs.push(d);
  const root = path.join(d, "v");
  const ops = path.join(d, "ops");
  for (const [f, c] of [
    ["a.md", "A-old"],
    ["b.md", "B-old"],
    ["c.md", "C-old"],
    ["e.md", "E-old"],
  ] as const) {
    writeFileSync(path.join(d, "v", f), c, { flag: "w" });
  }
  return { d, root, ops };
}
function init() {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-w-"));
  dirs.push(d);
  const root = path.join(d, "v");
  const ops = path.join(d, "ops");
  require_mkdir(root);
  for (const [f, c] of [
    ["a.md", "A-old"],
    ["b.md", "B-old"],
    ["c.md", "C-old"],
    ["e.md", "E-old"],
  ] as const)
    writeFileSync(path.join(root, f), c);
  return { root, ops };
}
import { mkdirSync } from "node:fs";
function require_mkdir(p: string) {
  mkdirSync(p, { recursive: true });
}
void vault;

describe("VaultFiles", () => {
  test.skipIf(process.platform !== "win32").each([false, true])(
    "Windows 创建只发布一个名称，首次替换保留冲突保护（同步 %s）",
    async (sync) => {
      const { root } = init();
      const files = new VaultFiles(root);
      const link = vi.mocked(fs.linkSync);
      link.mockClear();
      const target = path.join(root, "item.md");
      const opts = sync ? { beforeCommit: () => undefined } : {};
      const first = await files.write("item.md", Buffer.from("old"), { expectedVersion: null, ...opts });
      expect(link).not.toHaveBeenCalled();
      expect(fs.statSync(target).nlink).toBe(1);
      expect(readdirSync(root).some((name) => name.startsWith(".huhu-create-"))).toBe(false);
      await expect(
        files.write("item.md", Buffer.from("rival"), { expectedVersion: null, ...opts }),
      ).rejects.toMatchObject({ code: "NAME_CONFLICT" });
      expect(readFileSync(target, "utf8")).toBe("old");
      await files.write("item.md", Buffer.from("changed"), { expectedVersion: first.version, ...opts });
      expect(readFileSync(target, "utf8")).toBe("changed");
    },
  );

  test.skipIf(process.platform !== "win32")(
    "替换被暂时占用时重新核对原版本和授权，避免覆盖等待期间的外改",
    async () => {
      const { root } = init();
      const files = new VaultFiles(root);
      const target = path.join(root, "a.md");
      const expectedVersion = versionOf(Buffer.from("A-old"));
      const next = Buffer.from("edited");
      const beforeCommit = vi.fn();
      const busy = () => {
        throw Object.assign(new Error("busy"), { code: "EPERM" });
      };
      vi.mocked(fs.renameSync).mockImplementationOnce(() => {
        writeFileSync(target, "external");
        busy();
      });
      await expect(files.write("a.md", next, { expectedVersion, beforeCommit })).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
      expect(readFileSync(target, "utf8")).toBe("external");
      expect(files.receipts.consume("a.md", versionOf(next))).toBe(false);
      beforeCommit.mockClear();
      for (let i = 0; i < 4; i++) vi.mocked(fs.renameSync).mockImplementationOnce(busy);
      await files.write("a.md", next, { expectedVersion: versionOf(Buffer.from("external")), beforeCommit });
      expect(beforeCommit).toHaveBeenCalledTimes(5);
      expect(readFileSync(target)).toEqual(next);
      vi.mocked(fs.renameSync).mockImplementationOnce(busy);
      const revoked = vi
        .fn()
        .mockImplementationOnce(() => {})
        .mockImplementation(() => {
          throw new Error("revoked");
        });
      await expect(
        files.write("a.md", Buffer.from("revoked"), { expectedVersion: versionOf(next), beforeCommit: revoked }),
      ).rejects.toThrow("revoked");
      expect(revoked).toHaveBeenCalledTimes(2);
      expect(readFileSync(target)).toEqual(next);
      vi.mocked(fs.renameSync).mockImplementationOnce((stage) => {
        writeFileSync(stage, "modified");
        busy();
      });
      await expect(
        files.write("a.md", Buffer.from("proposed"), { expectedVersion: versionOf(next) }),
      ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      expect(readFileSync(target)).toEqual(next);
      expect(files.receipts.consume("a.md", versionOf(next))).toBe(true);
      expect(files.receipts.consume("a.md", versionOf(next))).toBe(false);
    },
  );

  test("并发独占创建恰有一个成功，落盘字节来自成功方", async () => {
    const { root } = init();
    const f = new VaultFiles(root);
    const first = Buffer.from("first");
    const second = Buffer.from("second");
    const results = await Promise.allSettled([
      f.write("new.md", first, { expectedVersion: null }),
      f.write("new.md", second, { expectedVersion: null }),
    ]);
    const i = results.findIndex((r) => r.status === "fulfilled");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results[1 - i]).toMatchObject({ status: "rejected", reason: { code: "NAME_CONFLICT" } });
    expect(readFileSync(path.join(root, "new.md"))).toEqual([first, second][i]);
    expect(readdirSync(root).filter((name) => name.startsWith(".huhu-create-"))).toEqual([]);
  });

  test.each([
    ["异步", false],
    ["beforeCommit 同步", true],
  ])("%s独占创建：目标已发布后暂存清理失败仍算成功，保留回执并稍后删除暂存", async (_name, sync) => {
    const { root } = init();
    const receipts = new ReceiptLog();
    const files = new VaultFiles(root, receipts);
    const fallback = vi.spyOn(moves, "publishByMove").mockReturnValue(false);
    const busy = () => Object.assign(new Error("EBUSY"), { code: "EBUSY" });
    const stage = (target: unknown) => String(target).includes(".huhu-create-");
    const rmAsync = vi.mocked(fsPromises.rm);
    const rmSyncMock = vi.mocked(fs.rmSync);
    const realRm = rmAsync.getMockImplementation()!;
    const realRmSync = rmSyncMock.getMockImplementation()!;
    let failures = 0;
    rmAsync.mockImplementation(async (target, options) => {
      if (!sync && stage(target) && failures++ === 0) throw busy();
      return realRm(target, options);
    });
    rmSyncMock.mockImplementation((target, options) => {
      if (sync && stage(target) && failures++ === 0) throw busy();
      return realRmSync(target, options);
    });
    try {
      const bytes = Buffer.from("published");
      const result = await files.write("new.md", bytes, {
        expectedVersion: null,
        ...(sync ? { beforeCommit: () => undefined } : {}),
      });
      expect(result.version).toBe(versionOf(bytes));
      expect(read(root, "new.md")).toBe("published");
      expect(failures).toBe(1);
      const left = readdirSync(root).filter((name) => name.startsWith(".huhu-create-"));
      expect(left).toHaveLength(1);
      expect(receipts.isTemporaryFile(left[0]!)).toBe(true);
      expect(receipts.consume("new.md", result.version)).toBe(true);
      // 删除完成与解除登记在同一回调里先后发生：两者一起等待，避免在中间时刻取样
      await vi.waitFor(
        () => {
          expect(readdirSync(root).filter((name) => name.startsWith(".huhu-create-"))).toEqual([]);
          expect(receipts.isTemporaryFile(left[0]!)).toBe(false);
        },
        { timeout: 3000 },
      );
    } finally {
      fallback.mockRestore();
      rmAsync.mockImplementation(realRm);
      rmSyncMock.mockImplementation(realRmSync);
    }
  });

  test("延迟清理只删本次的暂存：同名条目被替换后保留新文件；持续失败的残留不进数据包", async () => {
    const { root } = init();
    const receipts = new ReceiptLog();
    const files = new VaultFiles(root, receipts);
    const fallback = vi.spyOn(moves, "publishByMove").mockReturnValue(false);
    const busy = () => Object.assign(new Error("EBUSY"), { code: "EBUSY" });
    const stage = (target: unknown) => String(target).includes(".huhu-create-");
    const rmAsync = vi.mocked(fsPromises.rm);
    const realRm = rmAsync.getMockImplementation()!;
    let failures = 0;
    rmAsync.mockImplementation(async (target, options) => {
      if (stage(target) && failures++ === 0) throw busy();
      return realRm(target, options);
    });
    try {
      await files.write("replaced.md", Buffer.from("published"), { expectedVersion: null });
      const [left] = readdirSync(root).filter((name) => name.startsWith(".huhu-create-"));
      expect(left).toBeDefined();
      // 外部同步程序在延迟窗口把该路径换成另一个文件
      rmSync(path.join(root, left!));
      writeFileSync(path.join(root, left!), "someone else");
      await vi.waitFor(() => expect(receipts.isTemporaryFile(left!)).toBe(false), { timeout: 3000 });
      expect(readFileSync(path.join(root, left!), "utf8")).toBe("someone else");
      rmSync(path.join(root, left!));

      rmAsync.mockImplementation(async (target, options) => {
        if (stage(target)) throw busy();
        return realRm(target, options);
      });
      await files.write("stuck.md", Buffer.from("stuck"), { expectedVersion: null });
      fs.mkdirSync(path.join(root, ".huhu"), { recursive: true });
      writeFileSync(
        path.join(root, ".huhu/vault.json"),
        JSON.stringify({
          kind: "huhu-vault",
          id: "vault-stage1",
          name: "暂存",
          description: "",
          formatVersion: 1,
          createdAt: "2026-11-22T00:00:00Z",
        }),
      );
      const zip = path.join(path.dirname(root), "out.zip");
      const manifest = await exportPackage(root, zip);
      expect(readdirSync(root).some((name) => name.startsWith(".huhu-create-"))).toBe(true);
      expect(JSON.stringify(manifest)).not.toContain(".huhu-create-");
    } finally {
      fallback.mockRestore();
      rmAsync.mockImplementation(realRm);
    }
  });

  test.each(["EPERM", "EXDEV", "ENOTSUP"])("卷不支持硬链接时仍可独占发布（%s）", async (code) => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const fallback = vi.spyOn(moves, "publishByMove").mockReturnValue(false);
    const link = vi
      .mocked(fs.linkSync)
      .mockClear()
      .mockImplementation(() => {
        throw Object.assign(new Error(code), { code });
      });
    try {
      const results = await Promise.allSettled(
        ["first", "second"].map((value) => files.write("new.md", Buffer.from(value), { expectedVersion: null })),
      );
      const winner = results.findIndex((result) => result.status === "fulfilled");
      expect(results[1 - winner]).toMatchObject({ status: "rejected", reason: { code: "NAME_CONFLICT" } });
      expect(read(root, "new.md")).toBe(["first", "second"][winner]);
      await expect(
        log.run("fallback", "copy", [
          { action: "write", path: "copy.md", bytes: Buffer.from("copy"), expectedVersion: null },
          { action: "rename", from: "a.md", path: "b.md" },
        ]),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
      expect(link).toHaveBeenCalledTimes(2);
      expect(read(root, "copy.md")).toBeNull();
      expect(read(root, "b.md")).toBe("B-old");
      expect(readdirSync(root).some((name) => name.startsWith(".huhu-create-"))).toBe(false);
    } finally {
      fallback.mockRestore();
      link.mockReset();
    }
  });

  test("转换发布前外部同名创建时保留当前文件及原始备份", () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const target = path.join(root, "a.md");
    const move = moves.renameNoReplace;
    const spy = vi.spyOn(moves, "renameNoReplace").mockImplementation((from, to, label) => {
      if (path.basename(from) === "converted") writeFileSync(to, "rival", { flag: "wx" });
      move(from, to, label);
    });
    try {
      expect(() => files.replaceRecoverably("a.md", Buffer.from("A-old"), Buffer.from("conversion"), 32, ops)).toThrow(
        /转换已停止/,
      );
      const recovery = path.join(ops, "operations", "encoding-recovery");
      const copy = path.join(recovery, readdirSync(recovery)[0]!);
      expect(readFileSync(path.join(copy, "original"))).toEqual(Buffer.from("A-old"));
      expect(readFileSync(path.join(copy, "inspected"))).toEqual(Buffer.from("A-old"));
      expect(readFileSync(target)).toEqual(Buffer.from("rival"));
    } finally {
      spy.mockRestore();
    }
  });

  test("版本冲突、必须不存在、回执", async () => {
    const { root } = init();
    const f = new VaultFiles(root);
    const v1 = (await f.write("n.md", Buffer.from("1"), { expectedVersion: null })).version;
    await expect(f.write("n.md", Buffer.from("2"), { expectedVersion: null })).rejects.toMatchObject({
      code: "NAME_CONFLICT",
    });
    await expect(f.write("n.md", Buffer.from("2"), { expectedVersion: "deadbeef" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
      details: { currentVersion: v1 },
    });
    const v2 = (await f.write("n.md", Buffer.from("2"), { expectedVersion: v1 })).version;
    expect(f.receipts.consume("n.md", v2)).toBe(true);
    expect(f.receipts.consume("n.md", v2)).toBe(false);
    expect(v2).toBe(versionOf(Buffer.from("2")));
  });
  test("同一文件在两个句柄并发条件写时，只接受第一个版本", async () => {
    const { root } = init();
    const f = new VaultFiles(root);
    const parallel = new VaultFiles(root);
    const expectedVersion = f.currentVersion("a.md");
    const [first, second] = await Promise.allSettled([
      f.write("a.md", Buffer.from("accepted"), { expectedVersion }),
      parallel.write("a.md", Buffer.from("stale"), { expectedVersion }),
    ]);
    const committed = versionOf(Buffer.from("accepted"));
    expect(first).toEqual({ status: "fulfilled", value: { version: committed } });
    expect(second).toMatchObject({
      status: "rejected",
      reason: { code: "VERSION_CONFLICT", details: { currentVersion: committed } },
    });
    expect(f.read("a.md")?.bytes.toString()).toBe("accepted");
    expect(parallel.receipts.consume("a.md", versionOf(Buffer.from("stale")))).toBe(false);
    await expect(parallel.write("a.md", Buffer.from("retried"), { expectedVersion: committed })).resolves.toEqual({
      version: versionOf(Buffer.from("retried")),
    });
  });
  test("回执过期", () => {
    let t = 0;
    const r = new ReceiptLog(() => t);
    r.record("a", "v");
    t = 9_999;
    expect(r.hasPending("a")).toBe(true);
    // A slow read can cross the expiry boundary.
    t = 10_000;
    expect(r.consume("a", "v")).toBe(false);
    expect(r.hasPending("a")).toBe(false);
  });
  test("路径越界被拒", async () => {
    const { root } = init();
    await expect(new VaultFiles(root).write("../x.md", Buffer.from("x"))).rejects.toMatchObject({
      code: "PATH_OUTSIDE_VAULT",
    });
  });
});

const read = (root: string, f: string) =>
  existsSync(path.join(root, f)) ? readFileSync(path.join(root, f), "utf8") : null;
function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("多文件操作", () => {
  test("同一 opId 的不同路径共用日志预约，保留提交凭据时不得覆盖或过期", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops, () => Date.now() + 31 * 86400_000);
    const gate = deferred<void>(),
      started = deferred<void>();
    const actual = await vi.importActual<typeof fsPromises>("node:fs/promises");
    vi.mocked(fsPromises.open).mockImplementationOnce(async (...args) => {
      started.resolve();
      await gate.promise;
      return actual.open(...args);
    });
    const a = log.run("id", "first", [{ action: "write", path: "a.md", bytes: Buffer.from("first") }], {
      retainCommitProof: true,
    });
    await started.promise;
    const beforeCommit = vi.fn();
    try {
      const b = log.run("id", "second", [{ action: "write", path: "b.md", bytes: Buffer.from("second") }], {
        beforeCommit,
      });
      const conflict = expect(b).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { opId: "id" } });
      await Promise.resolve();
      expect(beforeCommit).not.toHaveBeenCalled();
      expect(() => log.releaseCommitProof("id")).toThrow(/路径正在提交/);
      expect(() => log.recover()).toThrow(/路径正在提交/);
      expect(() => log.purgeRetained(new Set(["a.md"]))).toThrow(/路径正在提交/);
      gate.resolve();
      await a;
      await conflict;
      expect(read(root, "b.md")).toBe("B-old");
      log.recover();
      expect(log.load("id")).toMatchObject({ kind: "first", state: "committed", retainCommitProof: true });
      log.releaseCommitProof("id");
      log.recover();
      expect(log.load("id")).toBeNull();
    } finally {
      gate.resolve();
      await a;
    }
  });

  test("先移动目录再写入，逆序补偿把两种暂存带回旧目录，重启不留残项", async () => {
    const { root, ops } = init();
    mkdirSync(path.join(root, "old"));
    writeFileSync(path.join(root, "old", "note"), "original");
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const probe = vi.spyOn(files, "assertWritable");
    const cause = new Error("lease");
    const real = await vi.importActual<typeof fs>("node:fs");
    vi.mocked(fs.renameSync).mockImplementation((from, to) => {
      const candidate = JSON.parse(readFileSync(from, "utf8"));
      real.renameSync(from, to);
      if (candidate.steps[0].undone)
        probe.mockImplementationOnce(() => {
          throw cause;
        });
    });
    try {
      await expect(
        log.run(
          "folder-back",
          "change",
          [
            { action: "rename", from: "old", path: "new" },
            { action: "write", path: "new/note", bytes: Buffer.from("next") },
            { action: "write", path: "new/copy", bytes: Buffer.from("created") },
          ],
          {
            beforeFinalize() {
              throw new Error("reverse");
            },
          },
        ),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause });
    } finally {
      vi.mocked(fs.renameSync).mockReset();
    }
    const b = new OperationLog(new VaultFiles(root), ops);
    expect(b.load("folder-back")?.steps.every((step) => step.undone)).toBe(true);
    expect(readdirSync(path.join(root, "old")).some((name) => name.startsWith(".huhu-create-"))).toBe(true);
    expect(b.recover()).toMatchObject([{ state: "rolled_back" }]);
    expect(b.recover()).toEqual([]);
    expect(readdirSync(path.join(root, "old"))).toEqual(["note"]);
    expect(read(root, "old/note")).toBe("original");
    expect(existsSync(path.join(root, "new"))).toBe(false);
  });

  test("先移动目录再覆盖子文件，在新位置登记同卷暂存并保留原版本条件", async () => {
    const { root, ops } = init();
    mkdirSync(path.join(root, "old"));
    writeFileSync(path.join(root, "old", "note"), "before");
    const log = new OperationLog(new VaultFiles(root), ops);
    const op = await log.run("move-then-write", "change", [
      { action: "rename", from: "old", path: "new" },
      {
        action: "write",
        path: "new/note",
        expectedVersion: versionOf(Buffer.from("before")),
        bytes: Buffer.from("next"),
      },
    ]);
    expect(op.steps[1]!.creationStage).toMatch(/^new\/\.huhu-create-/);
    expect(read(root, "new/note")).toBe("next");
    expect(readdirSync(path.join(root, "new"))).toEqual(["note"]);
  });

  test("提交后原件被同文替换，清理保留诊断与结论，拒绝过期、重交和虚报清除", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops, () => Date.now() + 31 * 86400_000);
    const op = await log.run("blocked", "change", [{ action: "write", path: "a.md", bytes: Buffer.from("next") }], {
      beforeFinalize() {
        const dir = log.load("blocked")!.steps[0]!.retained!.dir;
        const original = path.join(root, dir, "original");
        fs.renameSync(original, path.join(root, "elsewhere"));
        writeFileSync(original, "A-old");
      },
    });
    const stage = op.steps[0]!.retained!.dir + "/original";
    expect(op).toMatchObject({ state: "committed", diagnostics: [{ step: 0, path: stage }] });
    expect(log.recover()).toEqual([]);
    expect(() => log.purgeRetained(new Set(["a.md"]))).toThrow();
    await expect(log.run("blocked", "other", [{ action: "delete", path: "b.md" }])).rejects.toMatchObject({
      code: "WRITE_PARTIAL",
    });
    expect(log.load("blocked")?.state).toBe("committed");
    expect(read(root, stage)).toBe("A-old");
    expect(read(root, "a.md")).toBe("next");
  });

  test("发布后第一次核验抛错即永久停写，不再探测或撤回，原 opId 仅由新实例恢复", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const probe = vi.spyOn(files, "assertWritable");
    const cause = new Error("first probe");
    let snapshot: string | undefined;
    await expect(
      log.run("once", "edit", [{ action: "write", path: "a.md", bytes: Buffer.from("published") }], {
        afterPublish() {
          snapshot = readFileSync(path.join(ops, "once.json"), "utf8");
          probe.mockClear().mockImplementationOnce(() => {
            throw cause;
          });
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause, details: { opId: "once" } });
    expect(probe).toHaveBeenCalledTimes(1);
    expect(log.load("once")).toMatchObject({ state: "prepared", steps: [{ phase: "accepted", done: false }] });
    expect(readFileSync(path.join(ops, "once.json"), "utf8")).toBe(snapshot);
    expect(read(root, "a.md")).toBe("published");
    await expect(files.write("a.md", Buffer.from("late"))).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
    expect(() => log.recover()).toThrow();
    const b = new OperationLog(new VaultFiles(root), ops);
    expect(b.recover()).toMatchObject([{ state: "rolled_back" }]);
    expect(b.recover()).toEqual([]);
    expect(read(root, "a.md")).toBe("A-old");
  });

  for (const sync of [true, false]) {
    test.each(["stat-fails", "empty-before-stat", "same-before-stat", "empty", "same", "close-fails"])(
      "创建 " + (sync ? "同步" : "异步") + " 句柄取证或关闭时 %s，保留无法核实的条目",
      async (point) => {
        const { root, ops } = init();
        const files = new VaultFiles(root);
        const log = new OperationLog(files, ops);
        const real = await vi.importActual<typeof fs>("node:fs");
        const actual = await vi.importActual<typeof fsPromises>("node:fs/promises");
        const cause = new Error("first probe failed");
        const probe = vi.spyOn(files, "assertWritable");
        let stage: string | undefined;
        let stageFd: number | undefined;
        const substitute = () => {
          real.renameSync(stage!, stage! + ".saved");
          real.writeFileSync(stage!, point.startsWith("same") ? "intended" : "");
        };
        const opened = (p: unknown, fd: number) => {
          stage = String(p);
          stageFd = fd;
          expect(log.load("copy")!.steps[0]!.creationStage).toBe(path.basename(stage));
          if (point === "close-fails")
            probe.mockImplementationOnce(() => {
              throw cause;
            });
        };
        const stat = () => {
          if (point === "stat-fails") throw new Error("stat failed");
          if (point.endsWith("-before-stat")) substitute();
        };
        const closed = () => {
          if (point === "close-fails") throw new Error("close failed too");
          if (point === "empty" || point === "same") substitute();
        };
        if (sync) {
          vi.mocked(fs.openSync).mockImplementation((name, flags, mode) => {
            const fd = real.openSync(name, flags, mode);
            if (String(name).includes(".huhu-create-")) opened(name, fd);
            return fd;
          });
          vi.mocked(fs.fstatSync).mockImplementation(((fd: number, options: fs.StatOptions) => {
            if (fd === stageFd) stat();
            return real.fstatSync(fd, options);
          }) as typeof fs.fstatSync);
          vi.mocked(fs.closeSync).mockImplementation((fd) => {
            real.closeSync(fd);
            if (fd === stageFd) {
              stageFd = undefined;
              closed();
            }
          });
        } else
          vi.mocked(fsPromises.open).mockImplementationOnce(async (...args) => {
            const file = await actual.open(...args);
            opened(args[0], file.fd);
            const close = file.close.bind(file);
            vi.spyOn(file, "close").mockImplementationOnce(async () => {
              await close();
              closed();
            });
            const inspect = file.stat.bind(file);
            vi.spyOn(file, "stat").mockImplementationOnce(async () => {
              stat();
              return inspect({ bigint: true });
            });
            return file;
          });
        try {
          await expect(
            log.run(
              "copy",
              "copy",
              [{ action: "write", path: "copy.md", bytes: Buffer.from(point.startsWith("empty") ? "" : "intended") }],
              sync ? { beforePublish: () => {} } : {},
            ),
          ).rejects.toMatchObject({
            code: "WRITE_PARTIAL",
            details: { opId: "copy" },
            ...(point === "close-fails" && { cause }),
          });
          expect(read(root, "copy.md")).toBeNull();
          expect(readFileSync(stage!, "utf8")).toBe(point.startsWith("same") ? "intended" : "");
          if (point.endsWith("-before-stat")) {
            expect(log.load("copy")!.steps[0]!.creationStageIdentity).toBeUndefined();
            expect(readFileSync(stage! + ".saved")).toHaveLength(0);
          }
          const b = new OperationLog(new VaultFiles(root), ops);
          if (point === "close-fails") expect(b.recover()).toMatchObject([{ state: "needs_attention" }]);
          expect(b.load("copy")).toMatchObject({
            state: "needs_attention",
            attention: ["copy.md"],
            diagnostics: [{ path: path.basename(stage!) }],
          });
          expect(b.recover()).toEqual([]);
          expect(existsSync(stage!)).toBe(true);
        } finally {
          probe.mockRestore();
          vi.mocked(fs.openSync).mockReset();
          vi.mocked(fs.fstatSync).mockReset();
          vi.mocked(fs.closeSync).mockReset();
        }
      },
    );
  }

  test.each(["writeFile", "chmod", "sync", "close"] as const)(
    "覆盖暂存在 %s 后失效，关柄、保留已登记条目并由 B 核对",
    async (point) => {
      const { root, ops } = init();
      const files = new VaultFiles(root);
      const cause = new Error("lease invalid");
      const probe = vi.spyOn(files, "assertWritable");
      const log = new OperationLog(files, ops);
      const actual = await vi.importActual<typeof fsPromises>("node:fs/promises");
      let closed = false;
      vi.mocked(fsPromises.open).mockImplementationOnce(async (...args) => {
        const file = await actual.open(...args);
        const trigger = (method: typeof point) => {
          if (point === method)
            probe.mockImplementationOnce(() => {
              throw cause;
            });
        };
        const write = file.writeFile.bind(file),
          chmod = file.chmod.bind(file),
          sync = file.sync.bind(file),
          close = file.close.bind(file);
        vi.spyOn(file, "writeFile").mockImplementationOnce(async (...params) => {
          await write(...params);
          trigger("writeFile");
        });
        vi.spyOn(file, "chmod").mockImplementationOnce(async (mode) => {
          await chmod(mode);
          trigger("chmod");
        });
        vi.spyOn(file, "sync").mockImplementationOnce(async () => {
          await sync();
          trigger("sync");
        });
        vi.spyOn(file, "close").mockImplementationOnce(async () => {
          await close();
          closed = true;
          trigger("close");
        });
        return file;
      });
      await expect(
        log.run("io", "edit", [{ action: "write", path: "a.md", bytes: Buffer.from("next") }]),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause, details: { opId: "io" } });
      expect(closed).toBe(true);
      const step = log.load("io")!.steps[0]!;
      expect(step).toMatchObject({ phase: "prepared", done: false, creationStageIdentity: expect.any(String) });
      expect(read(root, step.creationStage!)).toBe("next");
      const b = new OperationLog(new VaultFiles(root), ops);
      expect(b.recover()).toMatchObject([{ state: "rolled_back" }]);
      expect(b.recover()).toEqual([]);
      expect(read(root, step.creationStage!)).toBeNull();
      expect(read(root, "a.md")).toBe("A-old");
    },
  );

  for (const scenario of ["overwrite", "case"]) {
    test.each([1, 2, 3, 4])("前向或逆向第 %i 跳移动后失效，新持有者按实际落点还原 " + scenario, async (hop) => {
      const { root, ops } = init();
      const files = new VaultFiles(root);
      const probe = vi.spyOn(files, "assertWritable");
      const cause = new Error("lease");
      let movesMade = 0;
      const move = moves.renameNoReplace;
      const spy = vi.spyOn(moves, "renameNoReplace").mockImplementation((...args) => {
        move(...args);
        if (++movesMade === hop)
          probe.mockImplementationOnce(() => {
            throw cause;
          });
      });
      const log = new OperationLog(files, ops);
      try {
        const operation = log.run(
          "two",
          "change",
          [
            scenario === "overwrite"
              ? { action: "write", path: "a.md", bytes: Buffer.from("new") }
              : { action: "rename", from: "a.md", path: "A.md", caseOnly: true },
          ],
          {
            beforeFinalize() {
              throw new Error("reverse");
            },
          },
        );
        await expect(operation).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause, details: { opId: "two" } });
        expect(movesMade).toBe(hop);
        const b = new OperationLog(new VaultFiles(root), ops);
        expect(b.recover()).toMatchObject([{ state: "rolled_back" }]);
        expect(b.recover()).toEqual([]);
        expect(read(root, "a.md")).toBe("A-old");
        expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
      } finally {
        spy.mockRestore();
      }
    });
  }

  test.each(["undone", "committed", "rolled_back"])(
    "同路径两次覆盖在 %s 正式改名前后中断，按最后正式版本恢复",
    async (state) => {
      for (const after of [false, true]) {
        const { root, ops } = init();
        const files = new VaultFiles(root);
        const probe = vi.spyOn(files, "assertWritable");
        const cause = new Error("lease");
        const real = await vi.importActual<typeof fs>("node:fs");
        let hit = false;
        vi.mocked(fs.renameSync).mockImplementation((from, to) => {
          const candidate = JSON.parse(readFileSync(from, "utf8"));
          const intercept = !hit && (state === "undone" ? candidate.steps[1]?.undone : candidate.state === state);
          if (!intercept || after) real.renameSync(from, to);
          if (intercept) {
            hit = true;
            probe.mockImplementationOnce(() => {
              throw cause;
            });
            if (!after) throw new Error("interrupted before rename");
          }
        });
        try {
          const log = new OperationLog(files, ops);
          const task = log.run(
            "double",
            "edit",
            ["middle", "final"].map((value) => ({ action: "write", path: "a.md", bytes: Buffer.from(value) })),
            {
              beforeFinalize() {
                if (state !== "committed") throw new Error("reverse");
              },
            },
          );
          const committed = state === "committed" && after;
          if (committed) await expect(task).resolves.toMatchObject({ state: "committed" });
          else await expect(task).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause, details: { opId: "double" } });
          expect(hit).toBe(true);
          const b = new OperationLog(new VaultFiles(root), ops);
          const record = b.load("double")!;
          if (state === "undone") expect(!!record.steps[1]!.undone).toBe(after);
          expect(record.state).toBe(after && state !== "undone" ? state : "prepared");
          expect(b.recover().map((op) => op.state)).toEqual(record.state === "prepared" ? ["rolled_back"] : []);
          expect(b.recover()).toEqual([]);
          expect(read(root, "a.md")).toBe(committed ? "final" : "A-old");
          expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
        } finally {
          vi.mocked(fs.renameSync).mockReset();
        }
      }
    },
  );

  test.each(["directory", "hardlink", "junction", "modified", "outside", "parent", "moved-empty", "moved-missing"])(
    "恢复 prepared 暂存时发现 %s，保留现场、路径及原因",
    async (fault) => {
      const { root, ops } = init();
      const files = new VaultFiles(root);
      const log = new OperationLog(files, ops);
      mkdirSync(path.join(root, "child"));
      const probe = vi.spyOn(files, "assertWritable");
      const actual = await vi.importActual<typeof fsPromises>("node:fs/promises");
      vi.mocked(fsPromises.open).mockImplementationOnce(async (...args) => {
        const file = await actual.open(...args);
        const close = file.close.bind(file);
        vi.spyOn(file, "close").mockImplementationOnce(async () => {
          await close();
          probe.mockImplementationOnce(() => {
            throw new Error("lost");
          });
        });
        return file;
      });
      await expect(
        log.run("hold", "edit", [{ action: "write", path: "child/file", bytes: Buffer.from("data") }]),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
      const op = log.load("hold")!;
      const step = op.steps[0]!;
      let stage = path.join(root, step.creationStage!);
      if (fault === "hardlink") fs.linkSync(stage, stage + "-foreign");
      if (fault === "modified") writeFileSync(stage, "evil");
      if (fault === "directory" || fault === "junction") {
        fs.renameSync(stage, stage + ".old");
        if (fault === "directory") mkdirSync(stage);
        else fs.symlinkSync(ops, stage, "junction");
      }
      if (fault === "outside") {
        step.creationStage = "../ops/hold.json";
        writeFileSync(path.join(ops, "hold.json"), JSON.stringify(op));
      }
      if (fault === "parent" || fault.startsWith("moved-")) {
        fs.renameSync(path.join(root, "child"), path.join(root, "elsewhere"));
        if (fault !== "moved-missing") mkdirSync(path.join(root, "child"));
        const moved = path.join(root, "elsewhere", path.basename(stage));
        if (fault === "parent") fs.renameSync(moved, stage);
        else stage = moved;
      }
      const next = new OperationLog(new VaultFiles(root), ops);
      const before = fs.lstatSync(stage, { bigint: true });
      expect(next.recover()).toMatchObject([
        {
          state: "needs_attention",
          attention: ["child/file"],
          diagnostics: [{ path: step.creationStage, reason: expect.any(String) }],
        },
      ]);
      expect(next.recover()).toEqual([]);
      expect(fs.lstatSync(stage, { bigint: true }).ino).toBe(before.ino);
      expect(() => next.purgeRetained(new Set(["child/file"]))).toThrow();
      if (fault.startsWith("moved-")) {
        await expect(next.run("hold", "retry", [{ action: "delete", path: "a.md" }])).rejects.toMatchObject({
          code: "WRITE_PARTIAL",
          details: { state: "needs_attention" },
        });
        expect(readFileSync(stage, "utf8")).toBe("data");
        expect(next.load("hold")?.steps).toEqual(op.steps);
        expect(read(root, "a.md")).toBe("A-old");
      }
    },
  );

  for (const recreate of [false, true]) {
    test.each(["delete", "rename", "rollback"])(
      "终态 %s 的父目录整体移走，原位重建 " + recreate + "，保留证据并阻止重交和过期",
      async (kind) => {
        const { root, ops } = init();
        const child = path.join(root, "child");
        const moved = path.join(root, "moved");
        mkdirSync(child);
        if (kind !== "rollback") writeFileSync(path.join(child, "a.md"), "original");
        const files = new VaultFiles(root);
        const log = new OperationLog(files, ops);
        const state = kind === "rollback" ? "rolled_back" : "committed";
        const real = await vi.importActual<typeof fs>("node:fs");
        const probe = vi.spyOn(files, "assertWritable");
        vi.mocked(fs.renameSync).mockImplementation((from, to) => {
          const terminal = JSON.parse(readFileSync(from, "utf8")).state === state;
          real.renameSync(from, to);
          if (terminal)
            probe.mockImplementationOnce(() => {
              throw new Error("lost before cleanup");
            });
        });
        try {
          const task = log.run(
            "settled",
            kind,
            [
              kind === "delete"
                ? { action: "delete", path: "child/a.md" }
                : kind === "rename"
                  ? { action: "rename", caseOnly: true, from: "child/a.md", path: "child/A.md" }
                  : { action: "write", path: "child/a.md", bytes: Buffer.from("new") },
            ],
            {
              beforeFinalize() {
                if (kind === "rollback") throw new Error("rollback requested");
              },
            },
          );
          if (kind === "rollback") await expect(task).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
          else await expect(task).resolves.toMatchObject({ state });
        } finally {
          vi.mocked(fs.renameSync).mockReset();
          probe.mockRestore();
        }
        const before = log.load("settled")!;
        const step = before.steps[0]!;
        const expected =
          step.retained?.dir ?? (step.renameStage ? path.posix.dirname(step.renameStage) : step.creationStage!);
        fs.renameSync(child, moved);
        if (recreate) mkdirSync(child);
        const snapshot = () =>
          readdirSync(moved, { recursive: true, encoding: "utf8" })
            .sort()
            .map((name) => {
              const file = path.join(moved, name);
              const info = fs.lstatSync(file, { bigint: true });
              return [name, info.ino, info.isFile() ? readFileSync(file, "utf8") : null];
            });
        const left = snapshot();
        expect(left.length).toBeGreaterThan(0);
        const next = new OperationLog(new VaultFiles(root), ops, () => Date.now() + 31 * 86400_000);
        expect(next.recover()).toEqual([]);
        expect(next.load("settled")).toMatchObject({
          state,
          steps: before.steps,
          diagnostics: [{ step: 0, path: expected, reason: expect.any(String) }],
        });
        const saved = read(ops, "settled.json");
        expect(next.recover()).toEqual([]);
        expect(() => next.purgeRetained(new Set(["child/a.md"]))).toThrow();
        await expect(next.run("settled", "retry", [{ action: "delete", path: "a.md" }])).rejects.toMatchObject({
          code: "WRITE_PARTIAL",
          details: { state },
        });
        expect(read(ops, "settled.json")).toBe(saved);
        expect(snapshot()).toEqual(left);
        expect(existsSync(child)).toBe(recreate);
        if (recreate) expect(readdirSync(child)).toEqual([]);
      },
    );
  }

  test.each(["write", "delete", "rename"] as const)(
    "在途条件写先于多文件 %s 提交，旧版本不得同时成功",
    async (action) => {
      const { root, ops } = init();
      const files = new VaultFiles(root);
      const log = new OperationLog(new VaultFiles(root), ops);
      const old = versionOf(Buffer.from("A-old"));
      const accepted = files.write("a.md", Buffer.from("first"), { expectedVersion: old });
      const step =
        action === "write"
          ? { action, path: "a.md", bytes: Buffer.from("stale") }
          : action === "rename"
            ? { action, from: "a.md", path: "moved.md" }
            : { action, path: "a.md" };
      const stale = expect(log.run("stale", action, [step])).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
        details: { path: "a.md", currentVersion: versionOf(Buffer.from("first")) },
      });
      await expect(accepted).resolves.toEqual({ version: versionOf(Buffer.from("first")) });
      await stale;
      expect(read(root, "a.md")).toBe("first");
      expect(read(root, "moved.md")).toBeNull();
    },
  );

  test.each(["delete", "rename"] as const)("先排队的 %s 提交后迟到的旧写入不能复生原路径", async (action) => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const expectedVersion = files.currentVersion("a.md")!;
    const step =
      action === "rename" ? { action, from: "a.md", path: "A.md", caseOnly: true as const } : { action, path: "a.md" };
    const moved = log.run("move-first", action, [step]);
    const stale = files.write("./a.md", Buffer.from("stale"), { expectedVersion });
    const insensitive = action === "rename" && existsSync(path.join(root, "A.md"));
    if (insensitive) {
      // A case alias still addresses the same published entry and its current version.
      await expect(stale).resolves.toEqual({ version: versionOf(Buffer.from("stale")) });
    } else {
      await expect(stale).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    await expect(moved).resolves.toMatchObject({ state: "committed", steps: [{ done: true }] });
    expect(readdirSync(root)).not.toContain("a.md");
    if (action === "rename") expect(read(root, "A.md")).toBe(insensitive ? "stale" : "A-old");
  });

  test("在真正发布前重新比较版本，保留暂存期间到达的外部改动", async () => {
    const { root } = init();
    const files = new VaultFiles(root);
    const expectedVersion = files.currentVersion("a.md")!;
    await expect(
      files.write("a.md", Buffer.from("mine"), {
        expectedVersion,
        beforeCommit: () => writeFileSync(path.join(root, "a.md"), "outside"),
      }),
    ).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
      details: { currentVersion: versionOf(Buffer.from("outside")) },
    });
    expect(read(root, "a.md")).toBe("outside");
    expect(files.receipts.consume("a.md", versionOf(Buffer.from("mine")))).toBe(false);
  });

  test("外部更新在队列等待期间落盘，两个等待的旧版本操作都拒绝提交", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const blocker = files.withCommit(["a.md"], () => writeFileSync(path.join(root, "a.md"), "outside"));
    const old = versionOf(Buffer.from("A-old"));
    const staleWrite = files.write("a.md", Buffer.from("stale"), { expectedVersion: old });
    const staleDelete = log.run("stale-delete", "delete", [{ action: "delete", path: "a.md", expectedVersion: old }]);
    const errors = [staleWrite, staleDelete].map((result) =>
      expect(result).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
        details: { currentVersion: versionOf(Buffer.from("outside")) },
      }),
    );
    await blocker;
    await Promise.all(errors);
    expect(read(root, "a.md")).toBe("outside");
  });

  test("目录移动与后代条件写共用预留边界，旧目录不会被重建", async () => {
    const { root, ops } = init();
    mkdirSync(path.join(root, "folder"));
    writeFileSync(path.join(root, "folder/note.md"), "old");
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const moved = log.run("folder", "rename", [{ action: "rename", from: "folder", path: "next" }]);
    await expect(
      files.write("folder/note.md", Buffer.from("late"), { expectedVersion: versionOf(Buffer.from("old")) }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await moved).state).toBe("committed");
    expect(existsSync(path.join(root, "folder"))).toBe(false);
    expect(read(root, "next/note.md")).toBe("old");
  });

  test("后续步骤按同一规范路径的中间版本检查并保留各步回执", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const middle = Buffer.from("middle");
    const final = Buffer.from("final");
    const result = await log.run("repeat", "repeat", [
      { action: "write", path: "./a.md", bytes: middle, expectedVersion: files.currentVersion("a.md") },
      { action: "write", path: "a.md", bytes: final, expectedVersion: versionOf(middle) },
    ]);
    expect(result.steps).toMatchObject([
      { done: true, path: "a.md", afterVersion: versionOf(middle) },
      { done: true, path: "a.md", beforeVersion: versionOf(middle), afterVersion: versionOf(final) },
    ]);
    expect(files.read("a.md")).toMatchObject({ bytes: final, version: versionOf(final) });
  });

  test("正常提交", async () => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    const op = await log.run("ok1", "t", [
      { action: "write", path: "a.md", bytes: Buffer.from("A2") },
      { action: "rename", from: "c.md", path: "d.md" },
    ]);
    expect(op.state).toBe("committed");
    expect(read(root, "a.md")).toBe("A2");
    expect(read(root, "d.md")).toBe("C-old");
    expect(read(root, "c.md")).toBeNull();
  });
  test.each(["rollback", "journal", "cleanup"])(
    "一次租约核验异常立即停止操作，不降级为普通条目冲突 %s",
    async (phase) => {
      const { root, ops } = init();
      const files = new VaultFiles(root);
      const log = new OperationLog(files, ops);
      const interrupted = new Error("lease not verified");
      const probe = vi.spyOn(files, "assertWritable");
      const failNextCheck = () =>
        probe.mockImplementationOnce(() => {
          throw interrupted;
        });
      const real = await vi.importActual<typeof import("node:fs")>("node:fs");
      const move = moves.renameNoReplace;
      const spy = vi.spyOn(moves, "renameNoReplace").mockImplementation((from, to, label) => {
        move(from, to, label);
        if (phase === "rollback" && path.basename(to) === "discarded") failNextCheck();
      });
      try {
        const result = log.run(
          "fence",
          "edit",
          [
            { action: "write", path: "a.md", bytes: Buffer.from("A-new") },
            { action: "write", path: "b.md", bytes: Buffer.from("B-new") },
          ],
          {
            afterPublish(index) {
              if (phase !== "journal" || index !== 1) return;
              vi.mocked(fs.writeFileSync).mockImplementationOnce((...args) => {
                real.writeFileSync(...args);
                failNextCheck();
              });
            },
            beforeFinalize() {
              if (phase === "rollback") throw new Error("rollback requested");
              if (phase === "cleanup")
                vi.mocked(fs.rmSync).mockImplementationOnce((...args) => {
                  real.rmSync(...args);
                  failNextCheck();
                });
            },
          },
        );
        if (phase === "cleanup") await expect(result).resolves.toMatchObject({ state: "committed" });
        else
          await expect(result).rejects.toMatchObject({
            code: "WRITE_PARTIAL",
            cause: interrupted,
            details: { opId: "fence" },
          });
        const fresh = new OperationLog(new VaultFiles(root), ops);
        const record = fresh.load("fence")!;
        expect(record.state).toBe(phase === "cleanup" ? "committed" : "prepared");
        expect(read(root, "a.md")).toBe("A-new");
        expect(read(root, "b.md")).toBe(phase === "rollback" ? null : "B-new");
        if (phase === "journal") expect(record.steps[1]).toMatchObject({ phase: "accepted", done: false });
        if (phase === "cleanup") expect(existsSync(path.join(root, record.steps[0]!.retained!.dir))).toBe(true);
        expect(fresh.retainedOriginal(record.steps[1]!)?.toString()).toBe("B-old");
        expect(fresh.recover().map((op) => op.state)).toEqual(phase === "cleanup" ? [] : ["rolled_back"]);
        expect(read(root, "a.md")).toBe(phase === "cleanup" ? "A-new" : "A-old");
        expect(read(root, "b.md")).toBe(phase === "cleanup" ? "B-new" : "B-old");
        expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
      } finally {
        spy.mockRestore();
        probe.mockRestore();
        vi.mocked(fs.writeFileSync).mockReset();
        vi.mocked(fs.rmSync).mockReset();
      }
    },
  );

  test("步骤失败回滚并抛 WRITE_PARTIAL", async () => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    await expect(
      log.run("bad1", "t", [
        { action: "write", path: "a.md", bytes: Buffer.from("A2") },
        { action: "rename", from: "c.md", path: "e.md" },
      ]),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(read(root, "a.md")).toBe("A-old");
    expect(read(root, "c.md")).toBe("C-old");
    expect(read(root, "e.md")).toBe("E-old");
    expect(log.load("bad1")?.state).toBe("rolled_back");
  });
  test.each([false, true])("最后一次检查后同名写入保留双方（大小写改名：%s）", async (caseOnly) => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const destination = caseOnly ? "A.md" : "new.md";
    const aliasesSource = caseOnly && existsSync(path.join(root, destination));
    const exists = files.exists.bind(files);
    vi.spyOn(files, "exists").mockImplementation((rel) => {
      const found = exists(rel);
      if (rel === destination && !found) writeFileSync(path.join(root, rel), "rival", { flag: "wx" });
      return found;
    });
    await expect(
      log.run("late-collision", "rename", [
        { action: "rename", from: "a.md", path: destination, ...(caseOnly ? { caseOnly: true } : {}) },
      ]),
    ).rejects.toMatchObject(
      aliasesSource ? { code: "WRITE_PARTIAL", details: { state: "needs_attention" } } : { code: "NAME_CONFLICT" },
    );
    expect(read(root, destination)).toBe("rival");
    const original = aliasesSource ? log.load("late-collision")?.steps[0]?.renameStage : "a.md";
    expect(original && read(root, original)).toBe("A-old");
  });

  test("大小写改名在第一跳后检测到目标冲突时恢复原路径", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const exists = files.exists.bind(files);
    vi.spyOn(files, "exists").mockImplementation((rel) => {
      if (rel !== "A.md") return exists(rel);
      expect(readdirSync(root)).not.toContain("a.md");
      expect(readdirSync(root)).toEqual(expect.arrayContaining([expect.stringMatching(/^\.huhu-case-/)]));
      return true;
    });
    await expect(
      log.run("case-fails", "rename-case", [{ action: "rename", from: "a.md", path: "A.md", caseOnly: true }]),
    ).rejects.toMatchObject({ code: "NAME_CONFLICT" });
    expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
    expect(read(root, "a.md")).toBe("A-old");
    expect(log.load("case-fails")?.state).toBe("rolled_back");
  });

  test("大小写不敏感的目标冲突保留第三方文件及暂存原件", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const absolute = files.abs.bind(files);
    const exists = files.exists.bind(files);
    let aliased = false;
    vi.spyOn(files, "abs").mockImplementation((rel) => absolute(aliased && rel === "a.md" ? "A.md" : rel));
    const exactName = vi.spyOn(log as unknown as { hasExactName(rel: string): boolean }, "hasExactName");
    exactName.mockImplementation((rel) => readdirSync(root).includes(rel));
    vi.spyOn(files, "exists").mockImplementation((rel) => {
      if (rel !== "A.md") return exists(rel);
      writeFileSync(path.join(root, rel), "competing file");
      aliased = true;
      return true;
    });
    await expect(
      log.run("case-alias", "rename-case", [{ action: "rename", from: "a.md", path: "A.md", caseOnly: true }]),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "needs_attention" } });
    expect(read(root, "A.md")).toBe("competing file");
    const stage = log.load("case-alias")?.steps[0]?.renameStage;
    expect(stage && read(root, stage)).toBe("A-old");
  });

  test("新文件已提交到目标而后续步骤失败，只移除本操作创建的文件", async () => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    await expect(
      log.run("copy-rollback", "t", [
        { action: "write", path: "copy.md", bytes: Buffer.from("A-old"), expectedVersion: null },
        { action: "rename", from: "c.md", path: "e.md" },
      ]),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(read(root, "a.md")).toBe("A-old");
    expect(read(root, "copy.md")).toBeNull();
    expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
  });
  for (const crashAfter of [0, 1, 2, 3]) {
    test(`在第 ${crashAfter} 步后崩溃 → 重启恢复到操作前状态`, () => {
      const { root, ops } = init();
      const script = path.resolve(import.meta.dirname, "fixtures/crash-op.mjs");
      const r = spawnSync(process.execPath, ["--import", tsxLoader, script, root, ops, String(crashAfter)], {
        encoding: "utf8",
      });
      expect(r.status, r.stderr).toBe(7);
      const log = new OperationLog(new VaultFiles(root), ops);
      expect(log.load("op1")?.state).toBe("prepared");
      const [res] = log.recover();
      expect(res?.state).toBe("rolled_back");
      expect(read(root, "a.md")).toBe("A-old");
      expect(read(root, "b.md")).toBe("B-old");
      expect(read(root, "c.md")).toBe("C-old");
      expect(read(root, "d.md")).toBeNull();
      expect(read(root, "e.md")).toBe("E-old");
    });
  }
  test("执行期间第三方改动目标 → VERSION_CONFLICT 回滚，不覆盖", async () => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    await expect(
      log.run(
        "race1",
        "t",
        [
          { action: "write", path: "e.md", bytes: Buffer.from("E2") },
          { action: "write", path: "a.md", bytes: Buffer.from("A2") },
        ],
        {
          afterStep: (i) => {
            if (i === 0) writeFileSync(path.join(root, "a.md"), "THIRD");
          },
        },
      ),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(read(root, "a.md")).toBe("THIRD");
    expect(read(root, "e.md")).toBe("E-old");
  });
  test("rename 后第三方在源路径新建文件 → needs_attention", async () => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    await expect(
      log.run(
        "race2",
        "t",
        [
          { action: "rename", from: "c.md", path: "d.md" },
          { action: "write", path: "a.md", bytes: Buffer.from("A2") },
        ],
        {
          afterStep: (i) => {
            if (i === 0) writeFileSync(path.join(root, "c.md"), "THIRD");
            if (i === 0) writeFileSync(path.join(root, "a.md"), "X");
          },
        },
      ),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(log.load("race2")?.state).toBe("needs_attention");
    expect(read(root, "c.md")).toBe("THIRD");
    expect(read(root, "d.md")).toBe("C-old");
  });
  test("第三方在崩溃后改动文件 → needs_attention，不覆盖", () => {
    const { root, ops } = init();
    const script = path.resolve(import.meta.dirname, "fixtures/crash-op.mjs");
    const child = spawnSync(process.execPath, ["--import", tsxLoader, script, root, ops, "0"], { encoding: "utf8" });
    expect(child.status, child.stderr).toBe(7);
    writeFileSync(path.join(root, "a.md"), "第三方修改");
    const [res] = new OperationLog(new VaultFiles(root), ops).recover();
    expect(res?.state).toBe("needs_attention");
    expect(res?.attention).toContain("a.md");
    expect(read(root, "a.md")).toBe("第三方修改");
  });

  test.each(["write", "delete"] as const)("未受理的 %s 遇第三方同文或删除，只回滚本操作的前一步", async (action) => {
    const { root, ops } = init();
    const log = new OperationLog(new VaultFiles(root), ops);
    const next = Buffer.from("same intended bytes");
    await expect(
      log.run(
        "unaccepted",
        "test",
        [
          { action: "write", path: "a.md", bytes: Buffer.from("own bytes") },
          action === "write" ? { action, path: "b.md", bytes: next } : { action, path: "b.md" },
        ],
        {
          afterStep: () => {
            if (action === "write") writeFileSync(path.join(root, "b.md"), next);
            else rmSync(path.join(root, "b.md"));
            throw new Error("stop before second step");
          },
        },
      ),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(read(root, "a.md")).toBe("A-old");
    expect(read(root, "b.md")).toBe(action === "write" ? next.toString() : null);
    expect(log.load("unaccepted")?.steps[1]).toMatchObject({ phase: "prepared", done: false });
  });

  test.each([0, 1, 2])("步骤 %i 发布后确认前进程退出，按原条目身份恢复", (crashAfter) => {
    const { root, ops } = init();
    const script = path.resolve(import.meta.dirname, "fixtures/crash-op.mjs");
    const child = spawnSync(
      process.execPath,
      ["--import", tsxLoader, script, root, ops, String(crashAfter), "afterPublish"],
      {
        encoding: "utf8",
      },
    );
    expect(child.status, child.stderr).toBe(7);
    const reopened = new OperationLog(new VaultFiles(root), ops);
    expect(reopened.load("op1")?.steps[crashAfter]).toMatchObject({ phase: "accepted", done: false });
    expect(reopened.recover()).toMatchObject([{ state: "rolled_back" }]);
    expect(new OperationLog(new VaultFiles(root), ops).recover()).toEqual([]);
    expect(read(root, "a.md")).toBe("A-old");
    expect(read(root, "b.md")).toBe("B-old");
    expect(read(root, "c.md")).toBe("C-old");
    expect(read(root, "d.md")).toBeNull();
    expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
  });

  test.each(["same bytes", "removed"] as const)("同名替换结果被外部修改（%s）后保留现场与原条目", (change) => {
    const { root, ops } = init();
    const script = path.resolve(import.meta.dirname, "fixtures/crash-op.mjs");
    const child = spawnSync(process.execPath, ["--import", tsxLoader, script, root, ops, "0", "afterPublish"], {
      encoding: "utf8",
    });
    expect(child.status, child.stderr).toBe(7);
    fs.renameSync(path.join(root, "a.md"), path.join(root, "retained-by-external.md"));
    if (change === "same bytes") writeFileSync(path.join(root, "a.md"), "A-new");
    const reopened = new OperationLog(new VaultFiles(root), ops);
    const retained = reopened.load("op1")?.steps[0]?.retained;
    expect(retained).toBeDefined();
    expect(reopened.recover()).toMatchObject([{ state: "needs_attention", attention: ["a.md"] }]);
    expect(new OperationLog(new VaultFiles(root), ops).recover()).toEqual([]);
    expect(read(root, "a.md")).toBe(change === "same bytes" ? "A-new" : null);
    expect(read(root, `${retained!.dir}/original`)).toBe("A-old");
  });

  test("已删除的路径被占用时保留新条目与原文件，重复启动和重交不动两者", async () => {
    const { root, ops } = init();
    const script = path.resolve(import.meta.dirname, "fixtures/crash-op.mjs");
    const child = spawnSync(process.execPath, ["--import", tsxLoader, script, root, ops, "1", "afterPublish"], {
      encoding: "utf8",
    });
    expect(child.status, child.stderr).toBe(7);
    writeFileSync(path.join(root, "b.md"), "replacement");
    const log = new OperationLog(new VaultFiles(root), ops);
    const retained = log.load("op1")?.steps[1]?.retained;
    expect(retained).toBeDefined();
    expect(log.recover()).toMatchObject([{ state: "needs_attention", attention: ["b.md"] }]);
    expect(log.recover()).toEqual([]);
    await expect(log.run("op1", "test", [{ action: "delete", path: "b.md" }])).rejects.toMatchObject({
      code: "WRITE_PARTIAL",
      details: { opId: "op1", state: "needs_attention" },
    });
    expect(read(root, "b.md")).toBe("replacement");
    expect(read(root, `${retained!.dir}/original`)).toBe("B-old");
    expect(read(root, "a.md")).toBe("A-old");
  });

  test("回滚同路径多次修改时逐步核对并还原原条目", async () => {
    const { root, ops } = init();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const original = fs.statSync(path.join(root, "a.md")).ino;
    await expect(
      log.run(
        "repeat-rollback",
        "test",
        [
          { action: "write", path: "a.md", bytes: Buffer.from("middle") },
          { action: "write", path: "a.md", bytes: Buffer.from("last") },
        ],
        {
          afterPublish: (i) => {
            if (i === 1) throw new Error("stop");
          },
        },
      ),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(read(root, "a.md")).toBe("A-old");
    expect(fs.statSync(path.join(root, "a.md")).ino).toBe(original);
    expect(readdirSync(root).sort()).toEqual(["a.md", "b.md", "c.md", "e.md"]);
  });

  test("旧日志即使有相同内容的备份也不认领缺失文件", () => {
    const { root, ops } = init();
    mkdirSync(path.join(ops, "backups/legacy"), { recursive: true });
    writeFileSync(path.join(ops, "backups/legacy/0"), "A-old");
    rmSync(path.join(root, "a.md"));
    writeFileSync(
      path.join(ops, "legacy.json"),
      JSON.stringify({
        opId: "legacy",
        kind: "test",
        state: "prepared",
        createdAt: new Date().toISOString(),
        steps: [
          {
            action: "delete",
            path: "a.md",
            beforeVersion: versionOf(Buffer.from("A-old")),
            afterVersion: null,
            done: true,
          },
        ],
      }),
    );
    const log = new OperationLog(new VaultFiles(root), ops);
    expect(log.recover()).toMatchObject([{ state: "needs_attention", attention: ["a.md"] }]);
    expect(read(root, "a.md")).toBeNull();
    expect(read(ops, "backups/legacy/0")).toBe("A-old");
  });

  test("事务移动带暂存文件的目录后，从实际落点清理本操作的暂存", async () => {
    const { root, ops } = init();
    mkdirSync(path.join(root, "old"));
    writeFileSync(path.join(root, "old/note.md"), "original");
    const log = new OperationLog(new VaultFiles(root), ops);
    await expect(
      log.run("move-during-op", "test", [
        { action: "write", path: "old/note.md", bytes: Buffer.from("updated") },
        { action: "rename", from: "old", path: "new" },
      ]),
    ).resolves.toMatchObject({ state: "committed" });
    expect(readdirSync(path.join(root, "new"))).toEqual(["note.md"]);
    expect(read(root, "new/note.md")).toBe("updated");
  });
});
