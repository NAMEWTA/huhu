import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, expect, test, vi } from "vitest";
import { OperationLog, VaultFiles } from "../src/index.js";
import { Journal } from "../src/operation-journal.js";

vi.mock("node:fs", async (original) => {
  const actual = await original<typeof fs>();
  return { ...actual, renameSync: vi.fn(actual.renameSync), closeSync: vi.fn(actual.closeSync) };
});

const dirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-new-set-"));
  dirs.push(dir);
  const root = path.join(dir, "v");
  mkdirSync(root);
  const ops = path.join(dir, "ops");
  return { root, ops, log: new OperationLog(new VaultFiles(root), ops) };
}
const steps = ["a", "b", "c"].map((name) => ({
  action: "write" as const,
  path: name,
  bytes: Buffer.from(name),
  expectedVersion: null,
}));

const groupedCreates = steps.map((s, i) => ({ ...s, path: ["bundle/a", "bundle/ref/b", "bundle/ui/icons/c"][i]! }));

test("全新目录树在写正文前一次登记不同父目录，仍逐项核准与发布", async () => {
  const { log, root } = setup();
  const save = vi.spyOn(Journal.prototype, "save");
  const authorized: number[] = [];
  const result = await log.run("bundle", "test", groupedCreates, {
    newTree: "bundle",
    beforePublish(i) {
      const pending = log.load("bundle")!.steps;
      expect(pending.every((entry) => !!entry.stageParentIdentity)).toBe(true);
      expect(new Set(pending.map((entry) => entry.stageParentIdentity)).size).toBe(3);
      expect(pending[i]!.creationStageIdentity).toBeUndefined();
      expect(pending[i]!.phase).toBe("prepared");
      authorized.push(i);
    },
  });
  expect(authorized).toEqual([0, 1, 2]);
  expect(save.mock.calls).toHaveLength(3 + 2 * steps.length + (process.platform === "win32" ? 0 : 1));
  expect(result.state).toBe("committed");
  expect(log.load("bundle")).toEqual(result);
  for (const entry of groupedCreates) expect(readFileSync(path.join(root, entry.path))).toEqual(entry.bytes);
});

test.runIf(process.platform === "win32")(
  "首项预留与父目录共用一次登记，受理当前文件时仅为下一项预留空文件",
  async () => {
    const { log, root } = setup();
    const saved = vi.spyOn(Journal.prototype, "save");
    const events: string[] = [];
    const result = await log.run("bundle", "test", groupedCreates, {
      newTree: "bundle",
      beforeReserve(i) {
        const snapshot = log.load("bundle")!.steps;
        expect(snapshot[i]!.creationStageIdentity).toBeUndefined();
        expect(existsSync(path.join(root, snapshot[i]!.creationStage!))).toBe(false);
        if (i === 0) {
          expect(saved).toHaveBeenCalledTimes(1);
          expect(snapshot.every((step) => step.phase === "prepared" && !step.stageParentIdentity)).toBe(true);
        } else {
          expect(snapshot[i - 1]!.phase).toBe("prepared");
          expect(existsSync(path.join(root, snapshot[i - 1]!.path))).toBe(false);
        }
        events.push("reserve" + i);
      },
      beforePublish(i) {
        const snapshot = log.load("bundle")!.steps;
        const stage = snapshot[i]!;
        expect(stage.creationStageIdentity).toBeTruthy();
        expect(stage.phase).toBe("prepared");
        expect(readFileSync(path.join(root, stage.creationStage!))).toHaveLength(0);
        if (i === 0) {
          expect(saved).toHaveBeenCalledTimes(2);
          expect(snapshot.every((step) => !!step.stageParentIdentity && !step.done)).toBe(true);
        } else {
          expect(snapshot[i - 1]!.phase).toBe("accepted");
          expect(readFileSync(path.join(root, snapshot[i - 1]!.path))).toEqual(groupedCreates[i - 1]!.bytes);
        }
        expect(snapshot[i + 1]?.creationStageIdentity).toBeUndefined();
        events.push("publish" + i);
      },
    });
    expect(events).toEqual(["reserve0", "publish0", "reserve1", "publish1", "reserve2", "publish2"]);
    expect(saved).toHaveBeenCalledTimes(3 + groupedCreates.length);
    expect(result.state).toBe("committed");
    expect(result.stagingCleared).toBe(true);
    expect(result.steps.every((s) => s.phase === "confirmed" && s.done)).toBe(true);
    expect(log.load("bundle")).toEqual(result);
    for (const s of groupedCreates) expect(readFileSync(path.join(root, s.path))).toEqual(s.bytes);
  },
);

test.runIf(process.platform === "win32").each([0, 1])(
  "拒绝预留第 %i 项时不打开该项，也不提前发布第一项",
  async (denied) => {
    const { log, root } = setup();
    const requested: number[] = [];
    const published = vi.fn();
    await expect(
      log.run("refused", "test", groupedCreates, {
        newTree: "bundle",
        beforeReserve(i) {
          requested.push(i);
          if (i === denied) throw new Error("reservation refused");
        },
        beforePublish: published,
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(requested).toEqual(denied === 0 ? [0] : [0, 1]);
    expect(published.mock.calls).toEqual(denied === 0 ? [] : [[0]]);
    const record = log.load("refused")!;
    expect(record.state).toBe("rolled_back");
    expect(record.steps[denied]!.creationStageIdentity).toBeUndefined();
    expect(record.steps.every((step) => step.phase === "prepared" && !step.done)).toBe(true);
    for (const step of record.steps) {
      expect(existsSync(path.join(root, step.path))).toBe(false);
      expect(existsSync(path.join(root, step.creationStage!))).toBe(false);
    }
  },
);

test.runIf(process.platform === "win32")("首项预留授权时父目录被替换，不能在替身中打开暂存文件", async () => {
  const { log, root, ops } = setup();
  const parent = path.join(root, "bundle");
  const moved = path.join(root, "moved");
  const opened = vi.spyOn(fs, "openSync");
  const published = vi.fn();
  const reserved: number[] = [];
  await expect(
    log.run("replaced", "test", groupedCreates, {
      newTree: "bundle",
      beforeReserve(index) {
        reserved.push(index);
        if (index !== 0) return;
        renameSync(parent, moved);
        mkdirSync(parent);
        writeFileSync(path.join(parent, "keep"), "local");
      },
      beforePublish: published,
    }),
  ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(reserved).toEqual([0]);
  expect(published).not.toHaveBeenCalled();
  const reopened = new OperationLog(new VaultFiles(root), ops);
  const record = reopened.load("replaced")!;
  expect(record.state).toBe("rolled_back");
  expect(record.steps.every((step) => !step.creationStageIdentity && !step.done)).toBe(true);
  const firstStage = path.join(root, record.steps[0]!.creationStage!);
  expect(opened.mock.calls.some(([file, flags]) => flags === "wx" && path.dirname(String(file)) === ops)).toBe(true);
  expect(opened.mock.calls.some(([file]) => file === firstStage)).toBe(false);
  expect(reopened.recover()).toEqual([]);
  expect(fs.readdirSync(parent)).toEqual(["keep"]);
  expect(readFileSync(path.join(parent, "keep"), "utf8")).toBe("local");
  expect(fs.readdirSync(moved).sort()).toEqual(["ref", "ui"]);
  expect(fs.readdirSync(path.join(moved, "ref"))).toEqual([]);
  expect(fs.readdirSync(path.join(moved, "ui", "icons"))).toEqual([]);
});

const reservationCases: [0 | 1, boolean][] = [
  [0, false],
  [0, true],
  [1, false],
  [1, true],
];

test.runIf(process.platform === "win32").each(reservationCases)(
  "第 %i 项撤权时关闭预留句柄失败不能跳过回滚或覆盖失锁原因，失锁 %s",
  async (index, lost) => {
    const { root, ops } = setup();
    const files = new VaultFiles(root);
    const log = new OperationLog(files, ops);
    const probe = vi.spyOn(files, "assertWritable");
    const actual = await vi.importActual<typeof fs>("node:fs");
    const cause = new Error("lease");
    const failure = new Error("close failed");
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    let stage = "";
    await expect(
      log.run("withdraw", "test", groupedCreates, {
        newTree: "bundle",
        beforeReserve() {},
        beforePublish(i) {
          if (i !== index) return;
          stage = path.join(root, log.load("withdraw")!.steps[i]!.creationStage!);
          expect(readFileSync(stage)).toHaveLength(0);
          vi.mocked(fs.closeSync).mockImplementationOnce((fd) => {
            actual.closeSync(fd);
            throw failure;
          });
          if (lost)
            probe.mockImplementationOnce(() => {
              throw cause;
            });
          throw new Error("withdrawn");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { opId: "withdraw" }, ...(lost && { cause }) });
    expect(report).toHaveBeenCalledWith(expect.any(String), "withdraw", failure);
    const reopened = new OperationLog(new VaultFiles(root), ops);
    expect(reopened.load("withdraw")!.state).toBe(lost ? "prepared" : "rolled_back");
    expect(existsSync(stage)).toBe(lost);
    expect(existsSync(path.join(root, groupedCreates[0]!.path))).toBe(index === 1 && lost);
    expect(reopened.recover().map((op) => op.state)).toEqual(lost ? ["rolled_back"] : []);
    expect(reopened.recover()).toEqual([]);
    expect(existsSync(stage)).toBe(false);
    for (const step of groupedCreates) expect(existsSync(path.join(root, step.path))).toBe(false);
  },
);

test.runIf(process.platform === "win32")("首项预留后出现同名空文件，不向替身写入或按名清退", async () => {
  const { log, root, ops } = setup();
  const moved = path.join(root, "moved");
  let disputed = "";
  await expect(
    log.run("first", "test", groupedCreates, {
      newTree: "bundle",
      beforeReserve() {},
      beforePublish(i) {
        if (i !== 0) return;
        const step = log.load("first")!.steps[0]!;
        disputed = path.join(root, step.creationStage!);
        renameSync(disputed, moved);
        writeFileSync(disputed, "", { flag: "wx" });
      },
    }),
  ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
  const reopened = new OperationLog(new VaultFiles(root), ops);
  expect(reopened.load("first")!.state).toBe("needs_attention");
  expect(reopened.recover()).toEqual([]);
  expect(readFileSync(moved)).toHaveLength(0);
  expect(readFileSync(disputed)).toHaveLength(0);
  for (const step of groupedCreates) expect(existsSync(path.join(root, step.path))).toBe(false);
});

test.runIf(process.platform === "win32").each(["replace", "edit", "deny", "collision", "link"])(
  "下一项预留后再遇到 %s 时保护外部文件并撤回前一项",
  async (reason) => {
    const { log, root, ops } = setup();
    let disputed = "";
    let reached = false;
    await expect(
      log.run("reserved", "test", groupedCreates, {
        newTree: "bundle",
        beforeReserve() {},
        beforePublish(i) {
          if (i !== 1) return;
          const step = log.load("reserved")!.steps[i]!;
          if (!step.creationStageIdentity) throw new Error("missing reservation");
          const empty = path.join(root, step.creationStage!);
          reached = true;
          if (reason === "deny") throw new Error("withdrawn");
          if (reason === "link") {
            disputed = path.join(root, "linked");
            fs.linkSync(empty, disputed);
            return;
          }
          if (reason === "replace") renameSync(empty, path.join(root, "moved"));
          disputed = reason === "collision" ? path.join(root, step.path) : empty;
          writeFileSync(disputed, "other");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
    expect(reached).toBe(true);
    const reopened = new OperationLog(new VaultFiles(root), ops);
    expect(reopened.recover()).toEqual([]);
    expect(existsSync(path.join(root, groupedCreates[0]!.path))).toBe(false);
    expect(existsSync(path.join(root, groupedCreates[2]!.path))).toBe(false);
    if (disputed) expect(readFileSync(disputed, "utf8")).toBe(reason === "link" ? "" : "other");
    if (reason === "replace") expect(readFileSync(path.join(root, "moved"))).toHaveLength(0);
    const record = reopened.load("reserved")!;
    const uncertain = ["edit", "replace", "link"].includes(reason);
    expect(record.state).toBe(uncertain ? "needs_attention" : "rolled_back");
    if (record.state === "rolled_back")
      expect(existsSync(path.join(root, record.steps[1]!.creationStage!))).toBe(false);
  },
);

test.runIf(process.platform === "win32").each(reservationCases)(
  "第 %i 项预留的身份与父目录或上一项受理共用一次日志，失锁后按正式版本恢复 %s",
  async (index, published) => {
    const { root, ops } = setup();
    const files = new VaultFiles(root);
    const probe = vi.spyOn(files, "assertWritable");
    const actual = await vi.importActual<typeof fs>("node:fs");
    const cause = new Error("lease");
    let hit = false;
    vi.mocked(fs.renameSync).mockImplementation((from, to) => {
      const record = JSON.parse(readFileSync(from, "utf8"));
      const intercept =
        !hit &&
        record.steps[index].creationStageIdentity &&
        (index === 0 ? record.steps[0].phase === "prepared" : record.steps[0].phase === "accepted");
      if (!intercept || published) actual.renameSync(from, to);
      if (intercept) {
        hit = true;
        probe.mockImplementationOnce(() => {
          throw cause;
        });
        if (!published) throw new Error("before rename");
      }
    });
    try {
      await expect(
        new OperationLog(files, ops).run("reserved", "test", groupedCreates, {
          newTree: "bundle",
          beforeReserve() {},
          beforePublish() {},
        }),
      ).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause });
      expect(hit).toBe(true);
      const reopened = new OperationLog(new VaultFiles(root), ops);
      const original = reopened.load("reserved")!;
      expect(!!original.steps[index]!.creationStageIdentity).toBe(published);
      expect(original.steps.every((step) => !!step.stageParentIdentity === (index === 1 || published))).toBe(true);
      expect(original.steps[0]!.phase).toBe(index === 1 && published ? "accepted" : "prepared");
      expect(original.steps[index]!.phase).toBe("prepared");
      const stage = path.join(root, original.steps[index]!.creationStage!);
      expect(readFileSync(stage)).toHaveLength(0);
      expect(reopened.recover().map((op) => op.state)).toEqual([published ? "rolled_back" : "needs_attention"]);
      expect(existsSync(stage)).toBe(!published);
      expect(reopened.recover()).toEqual([]);
      for (const s of groupedCreates) expect(existsSync(path.join(root, s.path))).toBe(false);
    } finally {
      vi.mocked(fs.renameSync).mockReset();
    }
  },
);

test.each([false, true])("登记后尚未使用的子目录被移走，不重建或向替身写入 %s", async (replace) => {
  const { log, root, ops } = setup();
  const parent = path.join(root, "bundle/ui/icons");
  const moved = path.join(root, "moved");
  await expect(
    log.run("bundle", "test", groupedCreates, {
      newTree: "bundle",
      beforePublish(i) {
        if (i !== 0) return;
        renameSync(parent, moved);
        if (replace) {
          mkdirSync(parent);
          writeFileSync(path.join(parent, "keep"), "local");
        }
      },
    }),
  ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
  expect(existsSync(moved)).toBe(true);
  expect(existsSync(parent)).toBe(replace);
  expect(existsSync(path.join(parent, "c"))).toBe(false);
  if (replace) expect(readFileSync(path.join(parent, "keep"), "utf8")).toBe("local");
  const reopened = new OperationLog(new VaultFiles(root), ops);
  const pending = reopened.load("bundle")!;
  expect(pending.steps[2]!.creationStageIdentity).toBeUndefined();
  expect(pending.state).toBe("needs_attention");
  expect(pending.diagnostics).toContainEqual(expect.objectContaining({ step: 2 }));
  expect(reopened.recover()).toEqual([]);
  expect(reopened.load("bundle")).toEqual(pending);
  expect(existsSync(path.join(root, "bundle/a"))).toBe(false);
  expect(existsSync(path.join(root, "bundle/ref/b"))).toBe(false);
});

test.runIf(process.platform === "win32").each(["ancestor", "children"])(
  "新目录树保留实际父目录拼写 %s",
  async (scenario) => {
    const { root, log } = setup();
    const ancestor = scenario === "ancestor";
    if (ancestor) mkdirSync(path.join(root, "Parent"));
    const base = ancestor ? "parent/bundle" : "bundle";
    const items = steps.map((s, i) => ({
      ...s,
      path: base + "/" + (!ancestor && i === 1 ? "References" : "references") + "/" + s.path,
    }));
    const beforeReserve = vi.fn();
    const result = await log.run("aliases", "test", items, { newTree: base, beforeReserve, beforePublish() {} });
    expect(beforeReserve).not.toHaveBeenCalled();
    expect(result.state).toBe("committed");
    for (const [i, item] of items.entries()) {
      const file = path.join(root, item.path);
      expect(readFileSync(file)).toEqual(item.bytes);
      const actual = path
        .relative(fs.realpathSync(root), fs.realpathSync.native(path.dirname(file)))
        .split(path.sep)
        .join("/");
      expect(path.posix.dirname(result.steps[i]!.creationStage!)).toBe(actual);
    }
    expect(log.recover()).toEqual([]);
  },
);

test.each([false, true])("绑定新目录树的父身份时失锁只按正式日志恢复，已改名 %s", async (published) => {
  const { root, ops } = setup();
  const files = new VaultFiles(root);
  const probe = vi.spyOn(files, "assertWritable");
  const actual = await vi.importActual<typeof fs>("node:fs");
  const cause = new Error("lease");
  let hit = false;
  vi.mocked(fs.renameSync).mockImplementation((from, to) => {
    const record = JSON.parse(readFileSync(from, "utf8"));
    const intercept = !hit && record.steps[2]?.stageParentIdentity && !record.steps[0].creationStageIdentity;
    if (!intercept || published) actual.renameSync(from, to);
    if (intercept) {
      hit = true;
      probe.mockImplementationOnce(() => {
        throw cause;
      });
      if (!published) throw new Error("interrupted before rename");
    }
  });
  try {
    await expect(
      new OperationLog(files, ops).run("bundle", "test", groupedCreates, { newTree: "bundle", beforePublish() {} }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause });
    expect(hit).toBe(true);
    const reopened = new OperationLog(new VaultFiles(root), ops);
    const record = reopened.load("bundle")!;
    expect(record.steps.every((s) => !!s.stageParentIdentity === published && !s.creationStageIdentity)).toBe(true);
    const user = path.join(root, "bundle/ui/icons/user");
    writeFileSync(user, "keep", { flag: "wx" });
    expect(reopened.recover().map((op) => op.state)).toEqual(["rolled_back"]);
    expect(reopened.recover()).toEqual([]);
    expect(readFileSync(user, "utf8")).toBe("keep");
    for (const s of groupedCreates) expect(existsSync(path.join(root, s.path))).toBe(false);
  } finally {
    vi.mocked(fs.renameSync).mockReset();
  }
});

test("初始检查后出现同名目录或夹入树外目标，不认领现有目录或越界写入", async () => {
  const { log, root } = setup();
  const tree = path.join(root, "bundle");
  const options = { newTree: "bundle", beforeReserve: vi.fn(), beforePublish() {} };
  await expect(log.run("outside", "test", [...groupedCreates, steps[1]!], options)).rejects.toThrow();
  expect(existsSync(tree)).toBe(false);
  expect(existsSync(path.join(root, "b"))).toBe(false);
  mkdirSync(tree);
  writeFileSync(path.join(tree, "keep"), "user");
  await expect(log.run("claimed", "test", groupedCreates, options)).rejects.toThrow();
  expect(options.beforeReserve).not.toHaveBeenCalled();
  expect(existsSync(path.join(tree, "a"))).toBe(false);
  expect(readFileSync(path.join(tree, "keep"), "utf8")).toBe("user");
});

test("纯新建的确认并入下一次日志发布，受理及文件身份仍先于公开", async () => {
  const { log, root } = setup();
  const save = vi.spyOn(Journal.prototype, "save");
  const phases: string[] = [];
  const result = await log.run("new", "test", steps, {
    beforePublish(i) {
      if (i > 0) {
        const recorded = log.load("new")!.steps;
        const previous = recorded[i - 1]!;
        expect(previous.creationStageIdentity).toBeTruthy();
        expect(previous.stageParentIdentity).toBeTruthy();
        expect(recorded[i]!.stageParentIdentity).toBe(previous.stageParentIdentity);
        expect(recorded[i]!.creationStageIdentity).toBeUndefined();
        expect(recorded[i]!.phase).toBe("prepared");
        expect(readFileSync(path.join(root, previous.path), "utf8")).toBe(previous.path);
        phases.push(previous.phase!);
      }
    },
  });
  expect(phases).toEqual(["accepted", "accepted"]);
  // 独占移动不留下硬链接，只有核实两个暂存名均已消失才可随提交封存。
  const cleanup = process.platform === "win32" ? 0 : 1;
  expect(save.mock.calls.length).toBeLessThanOrEqual(3 + 2 * steps.length + cleanup);
  expect(result.stagingCleared).toBe(true);
  expect(log.load("new")).toEqual(result);
  expect(result.state).toBe("committed");
  expect(result.steps.every((s) => s.phase === "confirmed" && s.done)).toBe(true);
});

test.each([false, true])("纯新建的正式提交改名前后失锁只恢复正式记录，已改名 %s", async (published) => {
  const { root, ops } = setup();
  const files = new VaultFiles(root);
  const probe = vi.spyOn(files, "assertWritable");
  const actual = await vi.importActual<typeof fs>("node:fs");
  const cause = new Error("lease");
  let hit = false;
  let sealed = false;
  vi.mocked(fs.renameSync).mockImplementation((from, to) => {
    const record = JSON.parse(readFileSync(from, "utf8"));
    const intercept = !hit && record.state === "committed";
    if (!intercept || published) actual.renameSync(from, to);
    if (intercept) {
      hit = true;
      sealed = record.stagingCleared === true;
      probe.mockImplementationOnce(() => {
        throw cause;
      });
      if (!published) throw new Error("interrupted before rename");
    }
  });
  try {
    const task = new OperationLog(files, ops).run("batch", "test", steps, { beforePublish() {} });
    if (published) await expect(task).resolves.toMatchObject({ state: "committed" });
    else await expect(task).rejects.toMatchObject({ code: "WRITE_PARTIAL", cause });
    expect(hit).toBe(true);
    expect(sealed).toBe(process.platform === "win32");
    const reopened = new OperationLog(new VaultFiles(root), ops);
    expect(reopened.load("batch")?.state).toBe(published ? "committed" : "prepared");
    expect(reopened.recover().map((op) => op.state)).toEqual(published ? [] : ["rolled_back"]);
    expect(reopened.recover()).toEqual([]);
    for (const step of steps) {
      const file = path.join(root, step.path);
      if (published) expect(readFileSync(file)).toEqual(step.bytes);
      else expect(existsSync(file)).toBe(false);
    }
  } finally {
    vi.mocked(fs.renameSync).mockReset();
  }
});

test.each(["", "-rollback"])("独占移动后外部重用暂存名 %s，提交保留诊断，重开不清除外来文件", async (suffix) => {
  const { log, root } = setup();
  let claimed = "";
  const result = await log.run("new", "test", steps, {
    exclusiveCreateMove: true,
    beforePublish(i) {
      if (i !== 1) return;
      claimed = path.join(root, log.load("new")!.steps[0]!.creationStage! + suffix);
      writeFileSync(claimed, "external", { flag: "wx" });
    },
  });
  expect(result.state).toBe("committed");
  expect(result.stagingCleared).toBeUndefined();
  expect(result.diagnostics).toContainEqual(expect.objectContaining({ step: 0 }));
  expect(log.recover()).toEqual([]);
  expect(log.load("new")?.stagingCleared).toBeUndefined();
  expect(readFileSync(claimed, "utf8")).toBe("external");
  expect(readFileSync(path.join(root, "a"), "utf8")).toBe("a");
});

test.each([false, true])("同批新建中父目录移走，不重新创建或写入替代目录 %s", async (replaced) => {
  const { log, root } = setup();
  const original = path.join(root, "shared");
  const moved = path.join(root, "moved");
  const writes = steps.map((s, i) => ({ ...s, path: (i === 1 ? "other/" : "shared/") + s.path }));
  await expect(
    log.run("new", "test", writes, {
      beforePublish(i) {
        if (i !== 1) return;
        renameSync(original, moved);
        if (replaced) {
          mkdirSync(original);
          writeFileSync(path.join(original, "keep"), "user");
        }
      },
    }),
  ).rejects.toMatchObject({ code: "WRITE_PARTIAL" });
  const published = log.load("new")!;
  expect(published.state).toBe("needs_attention");
  expect(published.steps[2]!.stageParentIdentity).toBe(published.steps[0]!.stageParentIdentity);
  expect(published.steps[2]!.creationStageIdentity).toBeUndefined();
  expect(existsSync(original)).toBe(replaced);
  expect(existsSync(path.join(original, "c"))).toBe(false);
  expect(readFileSync(path.join(moved, "a"), "utf8")).toBe("a");
  if (replaced) expect(readFileSync(path.join(original, "keep"), "utf8")).toBe("user");
});

test("同目录父身份不能作为第二项同名文件的创建凭证", async () => {
  const { root, log } = setup();
  const next = path.join(root, "b");
  await expect(
    log.run("new", "test", steps, {
      beforePublish(i) {
        if (i === 1) writeFileSync(next, "b", { flag: "wx" });
      },
    }),
  ).rejects.toThrow();
  expect(log.load("new")?.state).toBe("rolled_back");
  expect(log.recover()).toEqual([]);
  expect(readFileSync(next, "utf8")).toBe("b");
  expect(existsSync(path.join(root, "a"))).toBe(false);
});

test.each(["unchanged", "changed", "competing-stage"])(
  "前一项已发布、下一项未打开时异常退出，保留其他写入 %s",
  (scenario) => {
    const { root, ops, log } = setup();
    const entry = pathToFileURL(path.resolve(import.meta.dirname, "../src/index.ts")).href;
    const loader = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
    const script = [
      "import { OperationLog, VaultFiles } from " + JSON.stringify(entry) + ";",
      "const [root,ops]=process.argv.slice(1);",
      'const steps=["a","b"].map(path=>({action:"write",path,bytes:Buffer.from(path),expectedVersion:null}));',
      'await new OperationLog(new VaultFiles(root),ops).run("new","test",steps,{beforePublish(i){if(i===1) process.exit(7)}});',
    ].join("\n");
    const proc = spawnSync(process.execPath, ["--import", loader, "--input-type=module", "--eval", script, root, ops], {
      encoding: "utf8",
      windowsHide: true,
    });
    expect(proc.status, proc.stderr).toBe(7);
    expect(log.load("new")?.steps).toMatchObject([
      { phase: "accepted", done: false },
      { phase: "prepared", done: false },
    ]);
    const first = path.join(root, "a");
    expect(readFileSync(first, "utf8")).toBe("a");
    const changed = scenario === "changed";
    if (changed) writeFileSync(first, "my content");
    const second = log.load("new")!.steps[1]!;
    expect(second.stageParentIdentity).toBeTruthy();
    expect(second.creationStageIdentity).toBeUndefined();
    const foreign = path.join(root, second.creationStage!);
    if (scenario === "competing-stage") writeFileSync(foreign, "b", { flag: "wx" });
    const next = path.join(root, "b");
    writeFileSync(next, "b");
    expect(log.recover()).toMatchObject([{ state: scenario === "unchanged" ? "rolled_back" : "needs_attention" }]);
    expect(log.recover()).toEqual([]);
    expect(readFileSync(next, "utf8")).toBe("b");
    if (changed) expect(readFileSync(first, "utf8")).toBe("my content");
    else if (scenario === "competing-stage") expect(readFileSync(foreign, "utf8")).toBe("b");
    else expect(existsSync(first)).toBe(false);
  },
);
test("需要逐步回执时每一步仍持久确认", async () => {
  const { log } = setup();
  const seen: number[] = [];
  await log.run("new", "test", steps, {
    beforePublish() {},
    afterStep(i) {
      const current = log.load("new")!.steps;
      if (current[i]!.phase === "confirmed") seen.push(i);
      expect(current[i + 1]?.stageParentIdentity).toBeUndefined();
    },
  });
  expect(seen).toEqual([0, 1, 2]);
});
