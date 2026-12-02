// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { act, useState, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  zone: { zone: "Asia/Taipei" as string | null, lastKnownZone: "Asia/Taipei" as string | null, error: null as Error | null, retry: vi.fn() },
  engine: { vaultId: "vault", call: vi.fn() },
  cache: { invalidateQueries: vi.fn(), setQueryData: vi.fn() },
  tasks: [] as TaskDto[],
  refetch: vi.fn(),
  feedback: vi.fn((_message: string, _tone: string, _options?: { action?: { onClick(): void } | null }) => "toast"),
}));

vi.mock("@huhu/ui", () => ({
  Banner: ({ children }: { children: ReactNode }) => <div role="alert">{children}</div>,
  Button: ({ children, onClick, "data-testid": testId }: { children?: ReactNode; onClick?: () => void; "data-testid"?: string }) => (
    <button data-testid={testId} onClick={onClick}>
      {children}
    </button>
  ),
  EmptyState: ({ title }: { title: string }) => <div>{title}</div>,
  IconButton: ({ label }: { label: string }) => <button aria-label={label} />,
  PageLayout: ({ children, actions, empty, toolbarStart }: { children?: ReactNode; actions?: ReactNode; empty?: ReactNode; toolbarStart?: ReactNode }) => (
    <section>
      {actions}
      {toolbarStart}
      {empty ?? children}
    </section>
  ),
  SearchBox: ({ value, onChange }: { value: string; onChange: (text: string) => void }) => <input data-testid="test-search" value={value} onInput={(e) => onChange(e.currentTarget.value)} />,
  Segmented: () => <div />,
  Select: ({ children }: { children?: ReactNode }) => <select>{children}</select>,
  useWorkbenchFeedback: () => fixture.feedback,
  WorkbenchToaster: () => null,
}));
vi.mock("@huhu/workbench", () => ({
  onOpenTaskRequest: () => () => undefined,
  queryKey: (...args: unknown[]) => args,
  SystemDeleteDialog: () => null,
  useCapability: (capability: string) => ({ data: capability === "tasks.list" ? fixture.tasks : undefined, isLoading: false, error: null, refetch: fixture.refetch }),
  useEngine: () => fixture.engine,
  useQueryClient: () => fixture.cache,
  registerFlusher: () => () => undefined,
  useWorkbenchTimeZone: () => fixture.zone,
  WorkbenchTimeZoneStatus: ({ status }: { status: { error: Error | null; retry(): void } }) =>
    status.error ? (
      <div data-testid="zone-status">
        <p role="alert">{status.error.message}</p>
        <button onClick={() => status.retry()}>重试</button>
      </div>
    ) : null,
}));
vi.mock("../src/ui/TaskDetail.js", () => ({ TaskDetail: ({ task }: { task: TaskDto }) => <aside data-testid="test-detail">{`${task.title}:${task.dependentIds.join(",")}`}</aside> }));
vi.mock("../src/ui/TaskViews.js", () => ({
  TaskBoard: () => null,
  TaskCalendar: () => null,
  TaskTable: ({ today, tasks, onOpen, onStatus, previewStatus }: ComponentProps<typeof import("../src/ui/TaskViews.js").TaskTable>) => (
    <>
      <output>{today}</output>
      <button data-testid="finish" onClick={() => onStatus(tasks[0]!, "completed")}>
        {tasks[0] && (previewStatus(tasks[0]) ?? tasks[0].status)}
      </button>
      {tasks[0] && <button data-testid="test-open" onClick={() => onOpen(tasks[0]!)} />}
    </>
  ),
}));
vi.mock("../src/ui/TaskEditor.js", () => ({
  TaskEditor: () => {
    const [title, setTitle] = useState("");
    return <input data-testid="draft" value={title} onInput={(event) => setTitle(event.currentTarget.value)} />;
  },
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { TasksModule } = await import("../src/ui/TasksModule.js");

const task: TaskDto = {
  id: "demo",
  path: "Tasks/demo.md",
  version: "1",
  title: "待完成的任务",
  body: "",
  type: "human",
  status: "open",
  completedAt: null,
  tags: [],
  due: "2026-12-02",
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

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

function render() {
  act(() => root.render(<TasksModule section="" onSection={vi.fn()} />));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T23:45:00Z"));
  vi.clearAllMocks();
  fixture.zone = { zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei", error: null, retry: vi.fn() };
  fixture.tasks = [];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("首次读取时区失败只显示读取状态与重试，不渲染工作台", () => {
  fixture.zone = { zone: null, lastKnownZone: null, error: new Error("settings 失败"), retry: fixture.zone.retry };
  render();
  expect(container.querySelector('[data-testid="zone-status"]')).not.toBeNull();
  expect(container.querySelector(".hu-tw-workbench")).toBeNull();
});

test("后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区", async () => {
  fixture.tasks.push(task);
  render();
  const completion = () => container.querySelector<HTMLButtonElement>('[data-testid="finish"]')!;
  act(() => completion().click());
  expect(completion().textContent).toBe("completed");
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="task-new"]')?.click());
  const draft = () => container.querySelector<HTMLInputElement>('[data-testid="draft"]');
  const input = draft()!;
  act(() => {
    input.value = "未保存的标题";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(container.querySelector("output")?.textContent).toBe("2026-12-02");

  fixture.zone = { zone: null, lastKnownZone: "Asia/Taipei", error: new Error("后台刷新失败"), retry: fixture.zone.retry };
  render();

  expect(container.querySelector(".hu-tw-workbench")).not.toBeNull();
  expect(container.querySelector('[data-testid="zone-status"]')?.textContent).toContain("后台刷新失败");
  expect(draft()).toBe(input);
  expect(input.value).toBe("未保存的标题");
  expect(container.querySelector("output")?.textContent).toBe("2026-12-02");
  expect(completion().textContent).toBe("completed");
  const undo = fixture.feedback.mock.calls[0]![2]!.action!;
  act(() => undo.onClick());
  expect(completion().textContent).toBe("open");
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("已有时区的空工作台在后台读取失败后仍能重试", () => {
  render();
  fixture.zone = { ...fixture.zone, zone: null, error: new Error("后台刷新失败") };
  render();
  const retry = container.querySelector<HTMLButtonElement>('[data-testid="zone-status"] button');
  expect(retry).not.toBeNull();
  act(() => retry!.click());
  expect(fixture.zone.retry).toHaveBeenCalledOnce();
});

test("外部刷新保留查询、详情和编辑草稿，删除后关闭详情并说明原因", () => {
  fixture.tasks = [task];
  render();
  const get = <T extends HTMLElement>(id: string) => container.querySelector<T>(`[data-testid="${id}"]`)!;
  act(() => get("test-open").click());
  act(() => get("task-new").click());
  const draft = get<HTMLInputElement>("draft");
  const search = get<HTMLInputElement>("test-search");
  act(() => {
    draft.value = "未保存的稿件";
    draft.dispatchEvent(new Event("input", { bubbles: true }));
    search.value = "待完成";
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });

  const detail = get("test-detail");
  fixture.tasks = [{ ...task, dependentIds: ["task-b"], graphVersion: "graph-v2" }];
  render();
  expect(get("test-detail")).toBe(detail);
  expect(detail.textContent).toContain("task-b");
  expect(get("draft")).toBe(draft);
  expect(draft.value).toBe("未保存的稿件");
  expect(search.value).toBe("待完成");

  fixture.tasks = [];
  render();
  expect(get("test-detail")).toBeNull();
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("详情已关闭");
  expect(get("draft")).toBe(draft);
  expect(draft.value).toBe("未保存的稿件");
});
