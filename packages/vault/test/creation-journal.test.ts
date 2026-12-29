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
  return { ...actual, renameSync: vi.fn(actual.renameSync) };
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
