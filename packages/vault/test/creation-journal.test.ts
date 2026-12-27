import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, expect, test, vi } from "vitest";
import { OperationLog, VaultFiles } from "../src/index.js";
import { Journal } from "../src/operation-journal.js";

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
        const previous = log.load("new")!.steps[i - 1]!;
        expect(previous.creationStageIdentity).toBeTruthy();
        expect(previous.stageParentIdentity).toBeTruthy();
        expect(readFileSync(path.join(root, previous.path), "utf8")).toBe(previous.path);
        phases.push(previous.phase!);
      }
    },
  });
  expect(phases).toEqual(["accepted", "accepted"]);
  // 初始登记、每项的父目录和句柄身份及受理、整批提交、清理。
  expect(save.mock.calls.length).toBeLessThanOrEqual(3 + 3 * steps.length);
  expect(log.load("new")).toEqual(result);
  expect(result.state).toBe("committed");
  expect(result.steps.every((s) => s.phase === "confirmed" && s.done)).toBe(true);
});

test.each([false, true])("前一项已发布、下一项未登记时异常退出，保留其他写入 %s", (changed) => {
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
  if (changed) writeFileSync(first, "my content");
  const next = path.join(root, "b");
  writeFileSync(next, "b");
  expect(log.recover()).toMatchObject([{ state: changed ? "needs_attention" : "rolled_back" }]);
  expect(readFileSync(next, "utf8")).toBe("b");
  if (changed) expect(readFileSync(first, "utf8")).toBe("my content");
  else expect(existsSync(first)).toBe(false);
});
test("需要逐步回执时每一步仍持久确认", async () => {
  const { log } = setup();
  const seen: number[] = [];
  await log.run("new", "test", steps, {
    afterStep(i) {
      if (log.load("new")?.steps[i]?.phase === "confirmed") seen.push(i);
    },
  });
  expect(seen).toEqual([0, 1, 2]);
});
