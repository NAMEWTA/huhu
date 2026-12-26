// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { act, type ReactNode } from "react";
import { CapabilityError } from "@huhu/workbench";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useTaskStatusChanges } from "../src/ui/useTaskStatusChanges.js";
import { deferred } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => {
  const engine = { vaultId: "vault", call: vi.fn(), readOperation: vi.fn() };
  const cache = { setQueryData: vi.fn(), getQueryData: vi.fn(), getQueryState: vi.fn(), invalidateQueries: vi.fn() };
  const feedback = vi.fn<typeof import("@huhu/ui").showWorkbenchFeedback>(() => "toast");
  const registerFlusher = vi.fn((_flush: () => Promise<void>) => () => undefined);
  const globalFeedback = vi.fn<typeof import("@huhu/ui").showWorkbenchFeedback>(() => "global-toast");
  return { engine, cache, feedback, globalFeedback, registerFlusher, active: true };
});
vi.mock("@huhu/ui", async (load) => ({
  ...(await load<typeof import("@huhu/ui")>()),
  useCrossfadePaneActive: () => fixture.active,
  useWorkbenchFeedback: () => fixture.feedback,
  showWorkbenchFeedback: fixture.globalFeedback,
}));
vi.mock("@huhu/workbench", () => ({
  createRequestId: () => "intent-early",
  CapabilityError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
      readonly details?: Record<string, unknown>,
    ) {
      super(message);
    }
  },
  queryKey: (...args: unknown[]) => args,
  useEngine: () => fixture.engine,
  useQueryClient: () => fixture.cache,
  registerFlusher: fixture.registerFlusher,
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const task: TaskDto = {
  id: "t",
  path: ".huhu/tasks/items/t.md",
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

function Probe() {
  current = useTaskStatusChanges();
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.clearAllMocks();
  fixture.engine = { vaultId: "vault", call: vi.fn(), readOperation: vi.fn() };
  root = createRoot(document.createElement("div"));
  fixture.active = true;
  fixture.cache.invalidateQueries.mockReset();
  fixture.cache.getQueryData.mockReset();
  fixture.cache.getQueryState.mockReset();
  await act(async () => root.render(<Probe />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("完成在原分组预览五秒，最终只提交一次并重读完整投影", async () => {
  const saved = { ...task, status: "completed", version: "saved" };
  fixture.engine.call.mockResolvedValueOnce(saved);
  await act(async () => current.changeStatus(task, "completed", true));
  expect(current.changes.get(task.id)).toMatchObject({ next: "completed", task });
  expect(fixture.feedback).toHaveBeenCalledWith(
    expect.stringContaining("5 秒内可撤销"),
    "success",
    expect.objectContaining({ duration: 5000 }),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4999);
  });
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    { id: task.id, status: "completed", expectedVersion: task.version },
    { write: true },
  );
  expect(fixture.cache.setQueryData).not.toHaveBeenCalled();
  expect(fixture.cache.invalidateQueries).toHaveBeenCalledOnce();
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

test("等待项先确认，取消不写入，确认后沿用撤销窗口并提交原始原因", async () => {
  const waiting: TaskDto = { ...task, readiness: "waiting", waitingReasons: ["等待前置"] };
  await act(async () => current.changeStatus(waiting, "completed", true));
  expect(current.earlyCompletion).toEqual(waiting);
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
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    {
      id: waiting.id,
      status: "completed",
      expectedVersion: waiting.version,
      confirmEarlyCompletion: waiting.waitingReasons,
    },
    { write: true, intentKey: "intent-early" },
  );
});

test("U05 详情提前完成在确认和回读后才显示成功，不提供延迟撤销", async () => {
  const waiting = { ...task, waitingReasons: ["等待前置"] };
  const refreshed = deferred<void>();
  fixture.cache.invalidateQueries.mockReturnValueOnce(refreshed.promise);
  fixture.engine.call.mockResolvedValueOnce({ ...waiting, status: "completed" });
  await act(async () => current.changeStatus(waiting, "completed"));
  expect(fixture.feedback).not.toHaveBeenCalled();
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => current.confirmEarlyCompletion());
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    expect.objectContaining({ id: task.id, confirmEarlyCompletion: waiting.waitingReasons }),
    { write: true, intentKey: "intent-early" },
  );
  expect(fixture.feedback).not.toHaveBeenCalled();
  await act(async () => refreshed.resolve());
  expect(fixture.feedback).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining(task.title),
    "success",
    expect.objectContaining({ action: null, icon: expect.anything() }),
  );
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
  expect(fixture.feedback).toHaveBeenLastCalledWith(
    "任务状态保存失败：文件已变更",
    "error",
    expect.objectContaining({ action: null }),
  );
});

test("撤销提示退场时返回的写入失败仍显示完整回执", async () => {
  const { WorkbenchToaster, showWorkbenchFeedback } = await vi.importActual<typeof import("@huhu/ui")>("@huhu/ui");
  fixture.feedback.mockImplementationOnce(showWorkbenchFeedback).mockImplementationOnce(showWorkbenchFeedback);
  const host = document.body.appendChild(document.createElement("div"));
  const shell = createRoot(host);
  const write = deferred<unknown>();
  fixture.engine.call.mockReturnValueOnce(write.promise);
  try {
    await act(async () => shell.render(<WorkbenchToaster />));
    await act(async () => current.changeStatus(task, "completed", true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30);
    });
    expect(host.querySelector('[data-sonner-toast][data-removed="false"]')?.textContent).toContain("5 秒内可撤销");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(host.querySelector('[data-sonner-toast][data-removed="true"]')?.textContent).toContain("5 秒内可撤销");
    await act(async () => write.reject(new Error("模拟磁盘拒写")));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(host.querySelector('[data-sonner-toast][data-removed="false"]')?.textContent).toContain(
      "任务状态保存失败：模拟磁盘拒写",
    );
    expect(current.changes.size).toBe(0);
    expect(fixture.engine.call).toHaveBeenCalledOnce();
  } finally {
    await act(async () => shell.unmount());
    host.remove();
  }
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

test("状态回执后等待权威列表，期间不单独替换前置或允许重复提交", async () => {
  const read = deferred<void>();
  fixture.engine.call.mockResolvedValueOnce({ ...task, status: "completed", version: "saved" });
  fixture.cache.invalidateQueries.mockReturnValueOnce(read.promise);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.cache.setQueryData).not.toHaveBeenCalled();
  expect(current.changes.get(task.id)).toMatchObject({ next: "completed", write: expect.any(Promise) });
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => read.resolve());
  expect(current.changes.size).toBe(0);
});

test("冲突撤去预览但阻止旧版本重试，等待列表读回后允许新版本", async () => {
  const read = deferred<void>();
  fixture.engine.call.mockRejectedValueOnce(new Error("版本变化")).mockResolvedValueOnce({});
  fixture.cache.invalidateQueries.mockReturnValueOnce(read.promise);
  await act(async () => current.changeStatus(task, "completed"));
  expect(current.changes.get(task.id)).toMatchObject({ failed: true, write: expect.any(Promise) });
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  const fresh = { ...task, version: "fresh" };
  fixture.cache.getQueryData.mockReturnValue([fresh]);
  await act(async () => read.resolve());
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => current.changeStatus(fresh, "completed"));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.setStatus",
    { id: task.id, status: "completed", expectedVersion: "fresh" },
    { write: true },
  );
});

test("离场即提交，快返、计时和桌面 flush 共享一次写入，离场错误保留反馈", async () => {
  const write = deferred<unknown>();
  fixture.engine.call.mockReturnValueOnce(write.promise);
  await act(async () => current.changeStatus(task, "completed", true));
  fixture.active = false;
  await act(async () => root.render(<Probe />));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => write.reject(new Error("磁盘拒写")));
  expect(fixture.globalFeedback).toHaveBeenCalledWith("任务状态保存失败：磁盘拒写", "error", {});
  fixture.active = true;
  await act(async () => root.render(<Probe />));
  expect(current.departureFailure).toContain("磁盘拒写");
  const flush = fixture.registerFlusher.mock.calls.at(-1)![0];
  await act(async () => {
    await flush();
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => current.dismissDepartureFailure());
  expect(current.departureFailure).toBeUndefined();
});

test("模块卸载重挂后接管原写入及冲突重读，拒绝旧版本重复提交", async () => {
  const write = deferred<unknown>();
  const read = deferred<void>();
  fixture.engine.call.mockReturnValueOnce(write.promise).mockResolvedValueOnce({});
  fixture.cache.invalidateQueries.mockReturnValueOnce(read.promise);
  await act(async () => current.changeStatus(task, "completed", true));
  await act(async () => root.render(null));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => root.render(<Probe />));
  expect(current.changes.get(task.id)?.write).toBeInstanceOf(Promise);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();

  await act(async () => write.reject(new Error("版本冲突")));
  expect(fixture.cache.invalidateQueries).toHaveBeenCalledOnce();
  await act(async () => root.render(null));
  await act(async () => root.render(<Probe />));
  expect(current.changes.get(task.id)?.failed).toBe(true);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();

  const fresh = { ...task, version: "refreshed" };
  fixture.cache.getQueryData.mockReturnValue([fresh]);
  await act(async () => read.resolve());
  expect(current.changes.size).toBe(0);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => current.changeStatus(fresh, "completed"));
  expect(fixture.engine.call).toHaveBeenLastCalledWith(
    "tasks.setStatus",
    { id: task.id, status: "completed", expectedVersion: fresh.version },
    { write: true },
  );
});

test.each(["vault", "other-vault"])("替换 Engine（%s）清除旧会话的状态写锁", async (vaultId) => {
  const write = deferred<unknown>();
  fixture.engine.call.mockReturnValueOnce(write.promise);
  await act(async () => current.changeStatus(task, "completed"));
  expect(current.changes.has(task.id)).toBe(true);
  fixture.engine = { vaultId, call: vi.fn().mockResolvedValue({}), readOperation: vi.fn() };
  await act(async () => root.render(<Probe />));
  expect(current.changes.has(task.id)).toBe(false);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => write.resolve({}));
  expect(current.changes.size).toBe(0);
});

test("保存在离场结束前失败，卸载后常驻 Toaster 仍显示错误，重挂可见恢复状态", async () => {
  const { WorkbenchToaster, showWorkbenchFeedback } = await vi.importActual<typeof import("@huhu/ui")>("@huhu/ui");
  fixture.globalFeedback.mockImplementationOnce(showWorkbenchFeedback);
  const host = document.body.appendChild(document.createElement("div"));
  const shell = createRoot(host);
  const write = deferred<unknown>();
  fixture.engine.call.mockReturnValueOnce(write.promise);
  try {
    await act(async () => shell.render(<WorkbenchToaster />));
    await act(async () => current.changeStatus(task, "completed", true));
    fixture.active = false;
    await act(async () => root.render(<Probe />));
    await act(async () => write.reject(new Error("离场保存失败")));
    await act(async () => root.render(null));
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(host.querySelector('[data-sonner-toast][data-removed="false"]')?.textContent).toContain("离场保存失败");
    fixture.active = true;
    await act(async () => root.render(<Probe />));
    expect(current.departureFailure).toContain("离场保存失败");
    expect(current.changes.has(task.id)).toBe(false);
  } finally {
    await act(async () => shell.unmount());
    host.remove();
  }
});

test("重读失败时状态仍锁定，重试只读列表并在成功后释放", async () => {
  fixture.engine.call.mockRejectedValueOnce(new Error("文件已变更"));
  fixture.cache.invalidateQueries.mockRejectedValueOnce(new Error("暂时离线"));
  await act(async () => current.changeStatus(task, "completed"));
  expect(current.changes.has(task.id)).toBe(true);
  await act(async () => current.changeStatus(task, "completed"));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  await act(async () => expect(current.retryStatusReads()).toBe(true));
  expect(fixture.cache.invalidateQueries).toHaveBeenCalledTimes(2);
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(current.changes.has(task.id)).toBe(false);
});

test("详情评论后读取的新版本可进入等待完成确认，即使列表还没更新", async () => {
  const afterComment: TaskDto = { ...task, version: "comment-saved", waitingReasons: ["等待前置"] };
  fixture.cache.getQueryData.mockReturnValue([task]);
  fixture.engine.call.mockResolvedValueOnce({});
  await act(async () => current.changeStatus(afterComment, "completed"));
  expect(current.earlyCompletion).toEqual(afterComment);
  await act(async () => current.confirmEarlyCompletion());
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    {
      id: task.id,
      status: "completed",
      expectedVersion: "comment-saved",
      confirmEarlyCompletion: afterComment.waitingReasons,
    },
    { write: true, intentKey: "intent-early" },
  );
});

test("S5 离场提交保留弹窗原 ID，撤销不写入", async () => {
  const waiting = { ...task, waitingReasons: ["同名 (a)"] };
  await act(async () => current.changeStatus(waiting, "completed", true));
  await act(async () => current.confirmEarlyCompletion());
  await act(async () => current.changeStatus(waiting, "open"));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(async () => current.changeStatus(waiting, "completed", true));
  waiting.waitingReasons[0] = "同名 (b)";
  expect(current.earlyCompletion?.waitingReasons).toEqual(["同名 (a)"]);
  await act(async () => current.confirmEarlyCompletion());
  fixture.active = false;
  await act(async () => root.render(<Probe />));
  expect(fixture.engine.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.setStatus",
    expect.objectContaining({ confirmEarlyCompletion: ["同名 (a)"] }),
    { write: true, intentKey: "intent-early" },
  );
});

test("S5 提前完成在认领前被明确拒绝，回读后可离场和重新确认", async () => {
  const waiting = { ...task, waitingReasons: ["原始 (a)"] };
  fixture.engine.call.mockRejectedValueOnce(new CapabilityError("PLUGIN_DISABLED", "插件未启用", { plugin: "tasks" }));
  fixture.cache.invalidateQueries.mockRejectedValueOnce(new Error("任务插件暂不可用"));
  await act(async () => current.changeStatus(waiting, "completed"));
  await act(async () => current.confirmEarlyCompletion());
  expect(current.changes.get(task.id)).toMatchObject({ failed: true, readFailed: true });
  expect(fixture.engine.readOperation).not.toHaveBeenCalled();
  fixture.cache.getQueryData.mockReturnValue([waiting]);
  const flush = fixture.registerFlusher.mock.calls.at(-1)![0];
  await act(async () => flush());
  expect(current.changes.size).toBe(0);
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(fixture.engine.readOperation).not.toHaveBeenCalled();
  await act(async () => current.changeStatus(waiting, "completed"));
  expect(current.earlyCompletion).toEqual(waiting);
});

test.each(["network", "admitted", "unknown"])("S5 不能用缺失回执代替确定拒绝（%s）", async (mode) => {
  const waiting = { ...task, waitingReasons: ["原始 (a)"] };
  const failure =
    mode === "network"
      ? new Error("发送前连接中断")
      : new CapabilityError("PLUGIN_DISABLED", "未获确定结果", {
          plugin: "tasks",
          ...(mode === "admitted" ? { operationId: "original" } : { outcome: "unknown" }),
        });
  fixture.engine.call.mockRejectedValueOnce(failure);
  fixture.engine.readOperation.mockRejectedValue(new CapabilityError("NOT_FOUND", "调用操作"));
  await act(async () => current.changeStatus(waiting, "completed"));
  await act(async () => current.confirmEarlyCompletion());
  expect(current.changes.get(task.id)?.readFailed).toBe(true);
  const flush = fixture.registerFlusher.mock.calls.at(-1)![0];
  await act(async () => expect(flush()).rejects.toThrow());
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(fixture.engine.readOperation.mock.calls).toEqual(
    Array(2).fill([{ capability: "tasks.setStatus", intentKey: "intent-early" }]),
  );
  await act(async () => current.changeStatus(waiting, "completed"));
  expect(current.earlyCompletion).toBeNull();
  const receipt = {
    capability: "tasks.setStatus",
    operationId: "original",
    state: "completed",
    result: { ok: true, data: { id: task.id, status: "completed" } },
  };
  fixture.engine.readOperation.mockResolvedValueOnce(receipt);
  await act(async () => flush());
  expect(current.changes.size).toBe(0);
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(fixture.engine.readOperation).toHaveBeenLastCalledWith({
    capability: "tasks.setStatus",
    intentKey: "intent-early",
  });
});

test.each(["completed", "running"])("S5 两个页面同时离场共享原意图核对（%s）", async (state) => {
  const waiting = { ...task, waitingReasons: ["原始 (a)"] };
  const receipt = {
    capability: "tasks.setStatus",
    operationId: "original",
    state: "completed",
    result: { ok: true, data: { id: task.id, status: "completed" } },
  };
  const gate = deferred<typeof receipt>();
  fixture.engine.call.mockRejectedValueOnce(new Error("断线"));
  fixture.engine.readOperation.mockResolvedValueOnce({ ...receipt, state: "running" });
  const other = createRoot(document.createElement("div"));
  try {
    await act(async () => other.render(<Probe />));
    const [flushFirst, flushSecond] = fixture.registerFlusher.mock.calls.slice(-2).map(([flush]) => flush);
    await act(async () => current.changeStatus(waiting, "completed"));
    await act(async () => current.confirmEarlyCompletion());
    expect(current.changes.get(task.id)?.readFailed).toBe(true);
    fixture.engine.readOperation.mockReturnValueOnce(gate.promise);
    let leaving!: Promise<PromiseSettledResult<void>[]>;
    await act(async () => {
      leaving = Promise.allSettled([flushFirst!(), flushSecond!()]);
    });
    expect(fixture.engine.readOperation).toHaveBeenCalledTimes(2);
    expect(fixture.engine.call).toHaveBeenCalledOnce();
    await act(async () => current.changeStatus(waiting, "completed"));
    expect(current.earlyCompletion).toBeNull();
    await act(async () => {
      gate.resolve({ ...receipt, state });
      const expected = state === "completed" ? "fulfilled" : "rejected";
      expect((await leaving).map(({ status }) => status)).toEqual([expected, expected]);
    });
    expect(fixture.engine.readOperation.mock.calls).toEqual(
      Array(2).fill([{ capability: "tasks.setStatus", intentKey: "intent-early" }]),
    );
    if (state === "running") {
      expect(current.changes.get(task.id)?.readFailed).toBe(true);
      fixture.engine.readOperation.mockResolvedValueOnce(receipt);
      await act(async () => {
        await Promise.all([flushFirst!(), flushSecond!()]);
      });
      expect(fixture.engine.readOperation).toHaveBeenCalledTimes(3);
    }
    expect(current.changes.has(task.id)).toBe(false);
    expect(fixture.cache.invalidateQueries).toHaveBeenCalledOnce();
    expect(fixture.engine.call).toHaveBeenCalledOnce();
    // Once the receipt is settled, a new interaction must no longer be locked.
    await act(async () => current.changeStatus(waiting, "completed"));
    expect(current.earlyCompletion).toEqual(waiting);
  } finally {
    await act(async () => other.unmount());
  }
});

test("S5 提前完成响应丢失，只重查原意图，未核实不另发", async () => {
  const waiting = { ...task, waitingReasons: ["原始 (a)"] };
  fixture.engine.call.mockRejectedValueOnce(new Error("断线"));
  const result = { ok: true, data: { id: task.id, status: "completed" } };
  const receipt = { capability: "tasks.setStatus", operationId: "original", state: "completed", result };
  fixture.engine.readOperation.mockResolvedValueOnce({ ...receipt, state: "running" }).mockResolvedValueOnce(receipt);
  await act(async () => current.changeStatus(waiting, "completed"));
  await act(async () => current.confirmEarlyCompletion());
  expect(current.changes.get(task.id)?.readFailed).toBe(true);
  await act(async () => current.changeStatus(waiting, "completed"));
  expect(current.earlyCompletion).toBeNull();
  await act(async () => expect(current.retryStatusReads()).toBe(true));
  expect(fixture.engine.readOperation.mock.calls).toEqual(
    Array(2).fill([{ capability: "tasks.setStatus", intentKey: "intent-early" }]),
  );
  expect(current.changes.has(task.id)).toBe(false);
  expect(fixture.engine.call).toHaveBeenCalledOnce();
});
