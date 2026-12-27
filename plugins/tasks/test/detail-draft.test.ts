import type { TaskDto } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { flushTaskDetail, registerTaskDetailSession } from "../src/ui/detail-draft.js";
import { makeTask } from "./ui-task-fixture.js";

vi.mock("@huhu/workbench", () => ({ localExitRequest: vi.fn() }));

const proof = "等待前置「等校对」（a）";
const signature = "等待前置「等签字」（c）";
const initial = makeTask("publish", {
  prerequisiteIds: ["a", "c"],
  readiness: "waiting",
  waitingReasons: [proof],
});

function openDetail(result: TaskDto | false) {
  const engine = { vaultId: "vault" };
  registerTaskDetailSession(engine, {
    taskId: initial.id,
    flush: async () => result,
    leave: () => true,
    freeze: () => null,
  });
  return engine;
}

test("S5 前置重开不改任务文件版本，重新确认使用回读的等待原因，旧确认保持原样", async () => {
  const engine = openDetail(initial);
  const first = await flushTaskDetail(engine, initial);
  const refreshed = { ...initial, waitingReasons: [proof, signature] };
  expect(await flushTaskDetail(engine, refreshed)).toMatchObject({
    version: initial.version,
    waitingReasons: [proof, signature],
  });
  expect(first).toMatchObject({ waitingReasons: [proof] });
});

test("详情确有写入时使用保存后的版本和等待原因，保存失败时不继续操作", async () => {
  const saved = { ...initial, version: "v2", title: "修订发布", waitingReasons: [signature] };
  expect(await flushTaskDetail(openDetail(saved), initial)).toEqual(saved);
  expect(await flushTaskDetail(openDetail(false), initial)).toBe(false);
});
