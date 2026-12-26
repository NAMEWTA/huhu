// @vitest-environment jsdom
import { registerTaskDetailSession } from "../src/ui/detail-draft.js";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TaskDispatchSummary, TaskDto } from "@huhu/contracts";
import type { TaskDispatchView, TaskRunSummary } from "../src/engine/dispatch-store.js";
import { TaskDispatchPanel, TaskRunDetails } from "../src/ui/TaskDispatchPanel.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const fixture = vi.hoisted(() => ({
  CapabilityError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  call: vi.fn(async (_name: string, _input: unknown) => ({})),
  refetch: vi.fn(),
  queries: { invalidateQueries: vi.fn(async () => {}) },
  read: vi.fn(),
  navigate: vi.fn(),
  stream: "connected" as "connected" | "reconnecting",
  occupied: false,
  summaryState: "dispatched" as TaskDispatchSummary["state"],
  mcpCatalogs: {} as Record<string, unknown>,
}));

const engine = vi.hoisted(() => ({
  call: fixture.call,
  vaultId: "fixture",
  endpoint: { baseUrl: "http://tasks.test", vaultId: "fixture", host: { kind: "desktop", token: "desktop-fixture" } },
}));
vi.mock("@huhu/workbench", () => ({
  CapabilityError: fixture.CapabilityError,
  useEngine: () => engine,
  useEngineEventStreamState: () => fixture.stream,
  useHasCapability: (name: string) => name === "tasks.mcp.authorize",
  useQueryClient: () => fixture.queries,
  useCapability: (name: string) => ({
    observed: fixture.read(name),
    data:
      name === "tasks.dispatch.summaries"
        ? [{ state: fixture.summaryState, occupied: fixture.occupied }]
        : fixture.mcpCatalogs[name],
    refetch: fixture.refetch,
  }),
  createRequestId: () => "intent-fixture",
  host: () => undefined,
}));
vi.mock("../src/ui/compact.js", () => ({ TaskRunMarkdownView: () => null }));

const at = "2026-11-26T17:00:00Z";
const task: TaskDto = {
  id: "task-fixture",
  path: ".huhu/tasks/items/fixture.md",
  version: "task-version",
  title: "任务",
  body: "工作内容",
  type: "agent",
  status: "open",
  completedAt: null,
  due: null,
  availableAt: null,
  tags: [],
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
  readOnly: false,
  origin: { kind: "desktop" },
  execution: { spaceId: "space-fixture", provider: "codex", model: null, effort: null, fast: false },
  inputRevision: 4,
  inputHash: "0123456789abcdef",
  createdAt: at,
  updatedAt: at,
  problems: [],
  dispatchBlockers: [],
  comments: [
    { id: "summary", at, source: "human", body: "首轮摘要" },
    { id: "omit", at, source: "human", body: "其他评论" },
  ],
  references: [
    { from: "summary", path: "Notes/产物.txt", kind: "file", exists: true },
    { from: "omit", path: "Notes/其他.txt", kind: "file", exists: true },
  ],
};
const authorizedTask = {
  ...task,
  mcpAuthorization: {
    revision: "9d30a950-650d-4861-962a-f2522b4636fb",
    tools: [{ sourceId: "builtin", upstreamIdentity: "vault.info", sourceRevision: null }],
  },
} satisfies TaskDto;
const receipt: TaskDispatchView = {
  taskId: task.id,
  dispatchId: "old-dispatch",
  eventId: "old-event",
  runId: "old-run",
  attempt: 1,
  acceptedAt: at,
  state: "running",
  reason: null,
  cancelRequested: false,
  session: null,
};
const run: TaskRunSummary = {
  id: receipt.runId,
  state: "succeeded",
  startedAt: at,
  finishedAt: at,
  model: null,
  questions: 0,
};
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  fixture.call.mockReset();
  fixture.refetch.mockReset();
  fixture.queries.invalidateQueries.mockClear();
  fixture.read.mockClear();
  fixture.navigate.mockClear();
  fixture.summaryState = "dispatched";
  fixture.occupied = false;
  fixture.stream = "connected";
  fixture.mcpCatalogs = {};
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const summaryFor = (item: TaskDto) => ({
  value: {
    taskId: item.id,
    inputRevision: item.inputRevision,
    inputHash: item.inputHash,
    occupied: fixture.occupied,
    occupiedByOtherInput: false,
    state: fixture.summaryState,
  },
  loading: false,
  error: null,
});

function render(runs: TaskRunSummary[] = [run], item = task) {
  return act(() =>
    root.render(
      <TaskDispatchPanel
        task={item}
        dispatchSummary={summaryFor(item)}
        zone="UTC"
        onNavigate={fixture.navigate}
        rows={[receipt]}
        runs={runs}
        readError={null}
        onOpenAgent={() => {}}
      />,
    ),
  );
}

const button = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((element) => element.textContent?.trim() === text);
const value = (text: string) =>
  Array.from(container.querySelectorAll("dt")).find((element) => element.textContent === text)?.nextElementSibling;

test("派遣面板消费上层的同修订摘要；健康事件流不轮询，只有忙且断流的原任务才校准", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    fixture.occupied = true;
    await render();
    expect(fixture.read).not.toHaveBeenCalledWith("tasks.dispatch.summaries");
    await act(async () => vi.advanceTimersByTimeAsync(4500));
    expect(fixture.queries.invalidateQueries).not.toHaveBeenCalled();
    fixture.stream = "reconnecting";
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(1500));
    expect(fixture.queries.invalidateQueries).toHaveBeenCalledOnce();
    const [options] = (
      fixture.queries.invalidateQueries.mock.calls as unknown as [{ predicate(q: { queryKey: unknown[] }): boolean }][]
    )[0]!;
    expect(options.predicate({ queryKey: ["fixture", "tasks.runs", { id: task.id }] })).toBe(true);
    expect(options.predicate({ queryKey: ["fixture", "tasks.runs", { id: "other-task" }] })).toBe(false);
    expect(options.predicate({ queryKey: ["another-vault", "tasks.runs", { id: task.id }] })).toBe(false);
    expect(
      options.predicate({
        queryKey: [
          "fixture",
          "tasks.dispatch.summaries",
          { inputs: [{ taskId: task.id, inputRevision: task.inputRevision, inputHash: task.inputHash }] },
        ],
      }),
    ).toBe(true);
    expect(
      options.predicate({
        queryKey: [
          "fixture",
          "tasks.dispatch.summaries",
          { inputs: [{ taskId: task.id, inputRevision: task.inputRevision + 1, inputHash: task.inputHash }] },
        ],
      }),
    ).toBe(false);
    fixture.stream = "connected";
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(fixture.queries.invalidateQueries).toHaveBeenCalledTimes(1);
    fixture.occupied = false;
    fixture.stream = "reconnecting";
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(fixture.queries.invalidateQueries).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test("派发卡显示等待资格、禁用派发按钮和一份可读原因", async () => {
  fixture.summaryState = "unsubmitted";
  const waiting = "等待前置「核对首页文案」（task-private-id）";
  await render([], {
    ...task,
    availableAt: at,
    readiness: "waiting",
    waitingReasons: [waiting],
    dispatchBlockers: [waiting, "没有选择工作目录（Space）"],
  });
  const card = container.querySelector('[data-testid="task-dispatch-card"]')!;
  expect(value("派发标记")?.textContent).toBe("未派发");
  expect(value("最早派发")?.querySelector("time")?.dateTime).toBe(at);
  expect(value("执行资格")?.textContent).toBe("等待前置");
  expect(button("派发给 Agent")?.disabled).toBe(true);
  expect([...card.querySelectorAll("li")].map(({ textContent }) => textContent)).toEqual([
    "等待前置「核对首页文案」",
    "没有选择工作目录（Space）",
  ]);
  expect(card.textContent).not.toContain("task-private-id");
  expect([...container.querySelectorAll('[role="status"]')].filter((node) => !node.textContent?.trim())).toEqual([]);
  await act(() => button("派发给 Agent")!.click());
  expect(fixture.call).not.toHaveBeenCalled();
});

test.each([true, false])("派发等待正文写入，只有成功时使用新输入（成功 %s）", async (success) => {
  fixture.summaryState = "unsubmitted";
  let finish!: (value: TaskDto | false) => void;
  const writing = new Promise<TaskDto | false>((resolve) => {
    finish = resolve;
  });
  const unregister = registerTaskDetailSession(engine, {
    taskId: task.id,
    flush: () => writing,
    leave: () => true,
    freeze: () => null,
  });
  try {
    await render([]);
    await act(() => button("立即派遣")!.click());
    expect(fixture.call).not.toHaveBeenCalled();
    const latest = { ...task, version: "new", inputHash: "new-hash", inputRevision: 5 };
    await act(async () => finish(success ? latest : false));
    if (success)
      expect(fixture.call).toHaveBeenCalledWith(
        "tasks.dispatch",
        expect.objectContaining({ expectedVersion: "new", inputHash: "new-hash", inputRevision: 5 }),
        expect.anything(),
      );
    else expect(fixture.call).not.toHaveBeenCalled();
  } finally {
    unregister();
  }
});
test("详情保留自身尝试和健康中心入口，不读取全局派遣资源", async () => {
  await render();
  expect(fixture.read).not.toHaveBeenCalledWith("tasks.dispatch.resources");
  expect(container.textContent).not.toContain("本机派遣资源");
  expect(container.querySelector("article time")?.textContent).toContain("17:00");
  await act(() => button("在健康中心查看派遣容量 ↗")!.click());
  expect(fixture.navigate).toHaveBeenCalledWith("health", "all");
  expect(fixture.call).not.toHaveBeenCalled();
});

test("重试被调度只能显示排队，不能宣告 Agent 已受理", async () => {
  await act(() =>
    root.render(
      <TaskDispatchPanel
        task={task}
        dispatchSummary={summaryFor(task)}
        zone="Asia/Taipei"
        rows={[{ ...receipt, state: "blocked", canRetry: true }]}
        runs={[]}
        readError={null}
        onOpenAgent={() => {}}
      />,
    ),
  );
  await act(() => button("重试原输入")!.click());
  expect(fixture.call).toHaveBeenCalledWith(
    "tasks.dispatch.retry",
    expect.objectContaining({ dispatchId: receipt.dispatchId }),
    expect.anything(),
  );
  expect(container.textContent).toContain("原输入已排队重试，等待 Agent 确认");
  expect(container.textContent).not.toContain("Agent 已受理");
  expect(container.querySelector("article time")?.textContent).toContain("01:00");
});

test("结束原轮次后显式派遣，仅冻结选中的评论和原产物版本", async () => {
  fixture.call.mockImplementation(async (capability) =>
    capability === "vault.readFile" ? { version: "artifact-version" } : {},
  );
  await render([{ ...run, state: "running", finishedAt: null }]);
  expect(button("开始新一轮")).toBeUndefined();
  await render();
  await act(() => button("开始新一轮")!.click());
  expect(container.querySelector('input[value="Notes/产物.txt"]')).toBeNull();
  await act(() => container.querySelector<HTMLInputElement>('input[value="summary"]')!.click());
  expect(container.querySelector('input[value="Notes/其他.txt"]')).toBeNull();
  await act(() => container.querySelector<HTMLInputElement>('input[value="Notes/产物.txt"]')!.click());
  await act(() => button("确认开始新一轮")!.click());
  expect(fixture.call.mock.calls.map(([name, input]) => [name, input])).toMatchObject([
    ["vault.readFile", { path: "Notes/产物.txt" }],
    [
      "tasks.dispatch",
      {
        taskId: task.id,
        inputRevision: task.inputRevision,
        inputHash: task.inputHash,
        newRound: true,
        context: {
          messageIds: ["summary"],
          artifacts: [{ path: "Notes/产物.txt", expectedVersion: "artifact-version" }],
        },
      },
    ],
  ]);
});

test("长外部工具的整行授权标签可勾选，并保存精确来源和修订", async () => {
  fixture.mcpCatalogs = {
    "capabilities.list": [{ name: "vault.info", exposed: true }],
    "mcp.catalog.list": {
      entries: [
        {
          kind: "tool",
          sourceId: "allowed-source",
          upstreamIdentity: "echo",
          publicKey: "task_allowed__echo",
          selected: true,
        },
        {
          kind: "tool",
          sourceId: "other-source",
          upstreamIdentity: "echo",
          publicKey: "task_other__echo",
          selected: true,
        },
      ],
    },
    "mcp.sources.list": {
      sources: [
        { state: "ready", source: { sourceId: "allowed-source", revision: 2, displayName: "task_allowed" } },
        { state: "ready", source: { sourceId: "other-source", revision: 3, displayName: "task_other" } },
      ],
    },
  };
  await render();
  await act(async () => button("任务 MCP 授权")!.click());

  const labels = [...container.querySelectorAll("label")];
  const allowed = labels.find((label) => label.textContent === "选择 task_allowed__echo（task_allowed）")!;
  const other = labels.find((label) => label.textContent === "选择 task_other__echo（task_other）")!;
  const checkbox = allowed.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(checkbox).toBeInstanceOf(HTMLInputElement);
  expect(allowed.control).toBe(checkbox);
  await act(async () => allowed.click());
  expect(checkbox?.checked).toBe(true);
  expect(other.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
  await act(async () => button("保存工具授权")!.click());
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.mcp.authorize",
    {
      id: task.id,
      expectedVersion: task.version,
      tools: [{ sourceId: "allowed-source", upstreamIdentity: "echo", sourceRevision: 2 }],
    },
    { write: true },
  );
});

test("派发活动更新任务版本后仍能撤销原工具授权", async () => {
  const current = { ...authorizedTask, version: "task-version-after-dispatch" };
  fixture.call
    .mockRejectedValueOnce(new fixture.CapabilityError("VERSION_CONFLICT", "文件已被修改"))
    .mockResolvedValueOnce(current);
  await render([], authorizedTask);
  await act(async () => button("任务 MCP 授权")!.click());
  await act(async () => button("撤销任务授权")!.click());

  expect(fixture.call.mock.calls).toEqual([
    ["tasks.mcp.authorize", { id: task.id, expectedVersion: task.version, tools: [] }, { write: true }],
    ["tasks.read", { id: task.id }],
    ["tasks.mcp.authorize", { id: task.id, expectedVersion: current.version, tools: [] }, { write: true }],
  ]);
  expect(container.querySelector("dialog[open]")).toBeNull();
});

test("撤权遇到新授权修订时提示重新核对", async () => {
  fixture.call
    .mockRejectedValueOnce(new fixture.CapabilityError("VERSION_CONFLICT", "文件已被修改"))
    .mockResolvedValueOnce({
      ...authorizedTask,
      version: "task-version-after-grant",
      mcpAuthorization: { ...authorizedTask.mcpAuthorization, revision: "c4bddc59-2884-499b-9db4-f1def5ebd41e" },
    });
  await render([], authorizedTask);
  await act(async () => button("任务 MCP 授权")!.click());
  await act(async () => button("撤销任务授权")!.click());

  expect(fixture.call.mock.calls.map(([name]) => name)).toEqual(["tasks.mcp.authorize", "tasks.read"]);
  expect(fixture.queries.invalidateQueries).toHaveBeenCalledOnce();
  expect(container.querySelector('dialog[open] [role="alert"]')?.textContent).toBe(
    "任务工具授权已变化，请重新打开授权对话框核对。",
  );
});

test("授权已撤销时关闭对话框并刷新详情", async () => {
  fixture.call
    .mockRejectedValueOnce(new fixture.CapabilityError("VERSION_CONFLICT", "文件已被修改"))
    .mockResolvedValueOnce({ ...task, version: "task-version-after-revocation" });
  await render([], authorizedTask);
  await act(async () => button("任务 MCP 授权")!.click());
  await act(async () => button("撤销任务授权")!.click());

  expect(fixture.call.mock.calls.map(([name]) => name)).toEqual(["tasks.mcp.authorize", "tasks.read"]);
  expect(fixture.queries.invalidateQueries).toHaveBeenCalledOnce();
  expect(container.querySelector("dialog[open]")).toBeNull();
});

test("运行深链只聚焦当前问题，刷新详情保持同一原回答和核对标识", async () => {
  const question = {
    runId: receipt.runId,
    sessionId: "question-session",
    requestId: "question-request",
    requestVersion: 3,
    mode: "normal",
    status: "awaiting",
    text: "请核对中文任务",
    options: ["保留原稿", "继续"],
    at,
  };
  fixture.mcpCatalogs = {
    "tasks.questions.list": [question, { ...question, runId: "other-run", text: "不属于本轮的问题" }],
  };
  const destination = { runId: receipt.runId, questionId: question.requestId };
  const refresh = (item: TaskDto) =>
    act(() =>
      root.render(
        <TaskDispatchPanel
          task={item}
          dispatchSummary={summaryFor(item)}
          zone="UTC"
          rows={[receipt]}
          runs={[run]}
          readError={null}
          destination={destination}
          onOpenAgent={() => {}}
        />,
      ),
    );
  await refresh(task);
  const form = container.querySelector<HTMLFormElement>('[data-testid="task-run-question"]')!;
  expect(form).toBeTruthy();
  expect(document.activeElement).toBe(form);
  expect(container.querySelectorAll('[data-testid="task-run-question"]')).toHaveLength(1);
  expect(container.textContent).not.toContain("不属于本轮的问题");
  const option = form.querySelector<HTMLInputElement>('input[value="保留原稿"]')!;
  await act(() => option.click());
  expect(option.checked).toBe(true);
  fixture.call.mockRejectedValueOnce(new Error("synthetic acknowledgement pending"));
  await act(() => button("发送回答")!.click());
  expect(container.textContent).toContain("未收到回答确认");
  const expectedInput = {
    taskId: task.id,
    runId: receipt.runId,
    sessionId: question.sessionId,
    requestId: question.requestId,
    requestVersion: question.requestVersion,
    replyId: "intent-fixture",
    answer: "保留原稿",
  };
  const options = { write: true, idempotencyKey: "intent-fixture" };
  expect(fixture.call).toHaveBeenNthCalledWith(1, "tasks.reply", expectedInput, options);
  await refresh({ ...task, version: "task-version-refreshed" });
  expect(container.querySelector('[data-testid="task-run-question"]')).toBe(form);
  expect(option.checked).toBe(true);
  expect(option.disabled).toBe(true);
  fixture.call.mockResolvedValueOnce({
    taskId: task.id,
    runId: receipt.runId,
    sessionId: question.sessionId,
    requestId: question.requestId,
    requestVersion: question.requestVersion,
    replyId: "intent-fixture",
    acceptedAt: at,
    status: "accepted",
  });
  await act(() => button("核对原回答")!.click());
  expect(fixture.call).toHaveBeenNthCalledWith(2, "tasks.reply", expectedInput, options);
  expect(fixture.call).toHaveBeenCalledTimes(2);
  expect(form.textContent).toContain("已送达");
  expect(form.querySelector("textarea")).toBeNull();
});

test("独立运行详情只取消原排队派遣；同入口只读禁用、使用原幂等标识", async () => {
  const queued = { ...receipt, state: "pending", reason: "waiting_schedule" } satisfies TaskDispatchView;
  const renderDetails = (item: TaskDto) =>
    act(() => root.render(<TaskRunDetails task={item} taskRefreshing={false} row={queued} run={null} showQueue />));
  await renderDetails({ ...task, readOnly: true });
  expect(container.textContent).toContain("等最早派遣时间");
  expect(button("取消排队")?.disabled).toBe(true);
  expect(fixture.call).not.toHaveBeenCalled();
  await renderDetails(task);
  fixture.call.mockResolvedValueOnce({});
  await act(() => button("取消排队")!.click());
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.dispatch.cancel",
    { taskId: task.id, dispatchId: queued.dispatchId },
    { write: true, idempotencyKey: queued.dispatchId },
  );
  expect(fixture.queries.invalidateQueries).toHaveBeenCalledTimes(1);
});
