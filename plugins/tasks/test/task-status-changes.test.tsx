// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useTaskStatusChanges } from "../src/ui/useTaskStatusChanges.js";

const fixture = vi.hoisted(() => {
  const engine = { vaultId: "vault", call: vi.fn() };
  const cache = { setQueryData: vi.fn(), invalidateQueries: vi.fn() };
  const feedback = vi.fn(() => "toast");
  const registerFlusher = vi.fn((_flush: () => Promise<void>) => () => undefined);
  return { engine, cache, feedback, registerFlusher };
});
vi.mock("@huhu/ui", () => ({ useWorkbenchFeedback: () => fixture.feedback }));
vi.mock("@huhu/workbench", () => ({
  queryKey: (...args: unknown[]) => args,
  useEngine: () => fixture.engine,
  useQueryClient: () => fixture.cache,
  registerFlusher: fixture.registerFlusher,
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const task: TaskDto = {
  id: "t",
  path: "Tasks/t.md",
  version: "original",
  title: "写发布说明",
  body: "",
  type: "human",
  status: "open",
  completedAt: null,
  tags: [],
  due: null,
  folderId: null,
  order: 0,
  folderPath: [],
  folderProblem: null,
  prerequisiteIds: [],
  startAt: null,
  graphVersion: "graph-v1",
  dependentIds: [],
  readiness: "ready",
  waitingReasons: [],
  dependencyProblems: [],
  effectiveDue: null,
  effectiveDueSourceId: null,
  unlocksCount: 0,
  chainProgress: null,
  nextGroup: "none",
  origin: { kind: "desktop" },
  execution: null,
  inputRevision: 1,
  inputHash: "body",
  createdAt: "",
  updatedAt: "",
  readOnly: false,
  comments: [],
  references: [],
  problems: [],
  dispatchBlockers: [],
};
let root: ReturnType<typeof createRoot>;
let current: ReturnType<typeof useTaskStatusChanges>;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.clearAllMocks();
  root = createRoot(document.createElement("div"));
  function Probe() {
    current = useTaskStatusChanges();
    return null;
  }
  await act(async () => root.render(<Probe />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("完成在原分组预览五秒，最终只提交一次并采用引擎回执", async () => {
  const saved = { ...task, status: "completed", version: "saved" };
  fixture.engine.call.mockResolvedValueOnce(saved);
  await act(async () => current.changeStatus(task, "completed", true));
  expect(current.changes.get(task.id)).toMatchObject({ next: "completed", task });
  expect(fixture.feedback).toHaveBeenCalledWith(expect.stringContaining("5 秒内可撤销"), "success", expect.objectContaining({ duration: 5000 }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4999);
  });
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith("tasks.setStatus", { id: task.id, status: "completed", expectedVersion: task.version }, { write: true });
  expect((fixture.cache.setQueryData.mock.calls[0]![1] as (rows: TaskDto[]) => TaskDto[])([task])).toEqual([saved]);
  expect(current.changes.size).toBe(0);
});

test("窗口内撤销保持 Agent 原状态和服务端版本", async () => {
  const agent = { ...task, type: "agent" as const };
  await act(async () => current.changeStatus(agent, "completed", true));
  const options = (fixture.feedback.mock.calls as unknown[][])[0]![2] as { action: { onClick(): void } };
  await act(async () => options.action.onClick());
  expect(current.changes.size).toBe(0);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).not.toHaveBeenCalled();
  expect(fixture.feedback).toHaveBeenLastCalledWith("已撤销完成", "info", expect.objectContaining({ action: null }));
});

test("等待项先确认，取消不写入，确认后沿用撤销窗口并提交明确标志", async () => {
  const waiting: TaskDto = { ...task, readiness: "waiting", waitingReasons: ["等待前置"] };
  await act(async () => current.changeStatus(waiting, "completed", true));
  expect(current.earlyCompletion).toBe(waiting);
  expect(current.changes.size).toBe(0);
  await act(async () => current.cancelEarlyCompletion());
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => current.changeStatus(waiting, "completed", true));
  fixture.engine.call.mockResolvedValueOnce({ ...waiting, status: "completed" });
  await act(async () => current.confirmEarlyCompletion());
  expect(current.earlyCompletion).toBeNull();
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_000);
  });
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith("tasks.setStatus", { id: waiting.id, status: "completed", expectedVersion: waiting.version, confirmEarlyCompletion: true }, { write: true });
});

test("写入失败移除预览，不覆盖查询里的任务，并报错后重新读取", async () => {
  fixture.engine.call.mockRejectedValueOnce(new Error("文件已变更"));
  await act(async () => current.changeStatus(task, "completed", true));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(current.changes.size).toBe(0);
  expect(fixture.cache.setQueryData).not.toHaveBeenCalled();
  expect(fixture.cache.invalidateQueries).toHaveBeenCalledTimes(1);
  expect(fixture.feedback).toHaveBeenLastCalledWith("任务状态保存失败：文件已变更", "error", expect.objectContaining({ action: null }));
});

test("桌面退出将窗口中仍待写的完成提交一次", async () => {
  fixture.engine.call.mockResolvedValueOnce({ ...task, status: "completed", version: "saved" });
  await act(async () => current.changeStatus(task, "completed", true));
  const flush = fixture.registerFlusher.mock.calls.at(-1)![0];
  await act(async () => {
    await Promise.all([flush(), flush()]);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
});

test("Agent 完成预览可以从同一个圆圈撤销", async () => {
  const agent: TaskDto = { ...task, type: "agent" };
  await act(async () => current.changeStatus(agent, "completed", true));
  expect(current.changes.get(agent.id)?.next).toBe("completed");
  await act(async () => current.changeStatus(agent, "open", true));
  expect(current.changes.has(agent.id)).toBe(false);
  expect(fixture.engine.call).not.toHaveBeenCalled();
});
