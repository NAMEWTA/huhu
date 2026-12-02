// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";
import { filterStorageKey } from "../src/ui/device-prefs.js";
import { makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({
  zone: { zone: "Asia/Taipei" as string | null, lastKnownZone: "Asia/Taipei" as string | null, error: null as Error | null, retry: vi.fn() },
  engine: { vaultId: "vault", call: vi.fn() },
  cache: { invalidateQueries: vi.fn(), setQueryData: vi.fn() },
  tasks: [] as TaskDto[],
  listError: null as Error | null,
  readOnly: false,
  tree: undefined as unknown,
  refetch: vi.fn(),
  width: 1280,
}));

vi.mock("@huhu/workbench", () => ({
  onOpenTaskRequest: () => () => undefined,
  queryKey: (...args: unknown[]) => args,
  createRequestId: () => "intent",
  SystemDeleteDialog: () => null,
  useCapability: (capability: string) => ({
    data: capability === "tasks.list" ? fixture.tasks : capability === "vault.info" ? { name: "库", readOnly: fixture.readOnly } : capability === "tasks.folders.list" ? fixture.tree : undefined,
    isLoading: false,
    error: capability === "tasks.list" ? fixture.listError : null,
    refetch: fixture.refetch,
  }),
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
vi.mock("../src/ui/TaskDetail.js", () => ({
  TaskDetail: ({ task, onClose }: { task: TaskDto; onClose(): void }) => (
    <section data-testid="test-detail" data-detail-focus tabIndex={-1}>
      {task.title}
      <button data-testid="detail-close" onClick={onClose} />
    </section>
  ),
}));
vi.mock("../src/ui/TaskGraphView.js", () => ({
  default: (props: { folderId: string | null; across: boolean; selectedId: string | null; onOpen(task: TaskDto): void }) => (
    <div data-testid="graph-stub" data-folder={String(props.folderId)} data-across={String(props.across)} data-selected={String(props.selectedId)}>
      <button data-testid="graph-stub-open" onClick={() => props.onOpen(fixture.tasks[0]!)} />
    </div>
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
const { MotionProvider } = await import("@huhu/ui");
const { TasksModule } = await import("../src/ui/TasksModule.js");

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];

class FakeResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

const render = () =>
  act(() =>
    root.render(
      <MotionProvider preference="full">
        <TasksModule section="" onSection={vi.fn()} />
      </MotionProvider>,
    ),
  );
const get = <T extends HTMLElement>(id: string) => host.querySelector<T>(`[data-testid="${id}"]`)!;
const all = (id: string) => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const circle = (taskId: string) => host.querySelector<HTMLButtonElement>(`[data-task-id="${taskId}"] [data-testid="task-status"]`)!;
const settle = () => act(async () => void animations.forEach((animation) => animation.finish()));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2026-12-01T23:45:00Z"));
  vi.clearAllMocks();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("tasks-workspace") || this.classList.contains("hu-master-detail") ? fixture.width : 0;
    return { width, height: 700, top: 0, left: 0, right: width, bottom: 700, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => setTimeout(() => callback(0), 0));
  animations = installFakeAnimate();
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key), clear: () => store.clear() });
  fixture.zone = { zone: "Asia/Taipei", lastKnownZone: "Asia/Taipei", error: null, retry: vi.fn() };
  fixture.tasks = [];
  fixture.listError = null;
  fixture.readOnly = false;
  fixture.tree = undefined;
  fixture.width = 1280;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("首次读取时区失败只显示读取状态与重试，不渲染工作台", () => {
  fixture.zone = { zone: null, lastKnownZone: null, error: new Error("settings 失败"), retry: fixture.zone.retry };
  render();
  expect(get("zone-status")).not.toBeNull();
  expect(get("task-workspace")).toBeNull();
});

test("后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区", async () => {
  fixture.tasks = [makeTask("demo", { title: "待完成的任务", due: "2026-12-02", effectiveDue: "2026-12-02" })];
  render();
  act(() => circle("demo").click());
  expect(circle("demo").getAttribute("aria-label")).toBe("撤销完成 待完成的任务");
  act(() => get("task-new").click());
  const input = get<HTMLInputElement>("draft");
  act(() => {
    input.value = "未保存的标题";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // 台北已是 12-02：今天组而不是浏览器时区的 12-01。
  expect(host.querySelector('[data-group="today"]')).not.toBeNull();

  fixture.zone = { zone: null, lastKnownZone: "Asia/Taipei", error: new Error("后台刷新失败"), retry: fixture.zone.retry };
  render();
  expect(get("task-workspace")).not.toBeNull();
  expect(get("zone-status").textContent).toContain("后台刷新失败");
  expect(get("draft")).toBe(input);
  expect(input.value).toBe("未保存的标题");
  expect(circle("demo").getAttribute("aria-label")).toBe("撤销完成 待完成的任务");

  act(() => circle("demo").click());
  expect(circle("demo").getAttribute("aria-label")).toBe("完成 待完成的任务");
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(fixture.engine.call).not.toHaveBeenCalled();
});

test("已有时区的工作台在后台读取失败后仍能重试", () => {
  render();
  fixture.zone = { ...fixture.zone, zone: null, error: new Error("后台刷新失败") };
  render();
  act(() => get<HTMLButtonElement>("zone-status").querySelector("button")!.click());
  expect(fixture.zone.retry).toHaveBeenCalledOnce();
});

test("接下来只显示非空分组，顺序为已逾期、今天、7 天内、以后、无截止时间，组标题带条数", () => {
  fixture.tasks = [
    makeTask("none"),
    makeTask("later", { effectiveDue: "2027-03-01" }),
    makeTask("week", { effectiveDue: "2026-12-06" }),
    makeTask("today", { effectiveDue: "2026-12-02" }),
    makeTask("over-1", { effectiveDue: "2026-11-20" }),
    makeTask("over-2", { effectiveDue: "2026-11-25" }),
  ];
  render();
  const groups = all("task-group");
  expect(groups.map((group) => group.dataset["group"])).toEqual(["overdue", "today", "week", "later", "none"]);
  expect(groups[0]!.querySelector(".tasks-group-title")!.textContent).toContain("2 项");
  expect(groups[0]!.querySelector("button")!.className).toContain("is-danger");
  expect(groups[1]!.querySelector("button")!.className).toContain("is-warn");
  expect(all("task-row").map((row) => row.dataset["taskId"])).toEqual(["over-1", "over-2", "today", "week", "later", "none"]);
  // 点整行标题折叠。
  act(() => groups[0]!.querySelector("button")!.click());
  expect(groups[0]!.querySelector<HTMLElement>(".tasks-groupbox")!.hidden).toBe(true);
});

test("筛选后没有可做任务：显示筛选空状态，「看全部」清除筛选", () => {
  fixture.tasks = [makeTask("a")];
  localStorage.setItem(filterStorageKey("vault"), JSON.stringify({ folders: [], type: "agent", tags: [] }));
  render();
  expect(all("task-row")).toHaveLength(0);
  expect(get("task-empty").textContent).toContain("这些条件下暂时没有可做的任务");
  act(() => get("task-filter-clear").click());
  expect(all("task-row")).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem(filterStorageKey("vault"))!)).toEqual({ folders: [], type: "", tags: [] });
});

test("完成预览不写盘；5 秒到期后才写入 tasks.setStatus", async () => {
  fixture.tasks = [makeTask("demo", { title: "发布" })];
  fixture.engine.call.mockResolvedValue({ ...fixture.tasks[0]!, status: "completed", completedAt: "2026-12-01T23:45:05Z" });
  render();
  act(() => circle("demo").click());
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(4900));
  expect(fixture.engine.call).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(fixture.engine.call).toHaveBeenCalledOnce();
  expect(fixture.engine.call.mock.calls[0]![0]).toBe("tasks.setStatus");
  expect(fixture.engine.call.mock.calls[0]![1]).toMatchObject({ id: "demo", status: "completed" });
});

test("已完成页按完成日分组，新到旧", () => {
  fixture.tasks = [
    makeTask("old", { status: "completed", completedAt: "2026-11-30T03:00:00Z" }),
    makeTask("new", { status: "completed", completedAt: "2026-12-01T20:00:00Z" }),
    makeTask("mid", { status: "completed", completedAt: "2026-12-01T01:00:00Z" }),
  ];
  render();
  act(() => get("task-nav-completed").click());
  expect(all("task-group").map((group) => group.dataset["group"])).toEqual(["done-2026-12-02", "done-2026-12-01", "done-2026-11-30"]);
  expect(all("task-row").map((row) => row.dataset["taskId"])).toEqual(["new", "mid", "old"]);
});

test("只读 Vault：提示只读，快速添加与圆圈都不可用", () => {
  fixture.readOnly = true;
  fixture.tasks = [makeTask("demo")];
  render();
  expect(host.textContent).toContain("只读");
  expect(get<HTMLInputElement>("task-quick-title").disabled).toBe(true);
  expect(circle("demo").getAttribute("aria-disabled")).toBe("true");
  act(() => circle("demo").click());
  expect(circle("demo").dataset["status"]).toBe("open");
});

test("任务读取失败：显示原因与重新读取，重试重新请求列表", () => {
  fixture.listError = new Error("读取失败 503");
  render();
  expect(get("task-load-error").textContent).toContain("读取失败 503");
  act(() => get("task-load-error").querySelector("button")!.click());
  expect(fixture.refetch).toHaveBeenCalled();
});

test("三栏按容器宽度：≥980 有两条分隔线，中等宽度没有，窄容器单栏", () => {
  fixture.tasks = [makeTask("a", { title: "甲" })];
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("wide");
  expect(host.querySelectorAll('[role="separator"][data-column="sidebar"]')).toHaveLength(1);
  expect(host.querySelectorAll('[role="separator"][data-column="detail"]')).toHaveLength(0);
  act(() => get("task-open").click());
  expect(host.querySelectorAll('[role="separator"][data-column="detail"]')).toHaveLength(1);
  expect(get("test-detail").textContent).toContain("甲");
  expect(get("task-workspace").style.getPropertyValue("--tasks-detail-width")).toBe("400px");

  fixture.width = 800;
  act(() => root.unmount());
  root = createRoot(host);
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("mid");
  expect(host.querySelectorAll('[role="separator"]')).toHaveLength(0);

  fixture.width = 600;
  act(() => root.unmount());
  root = createRoot(host);
  render();
  expect(get("task-workspace").dataset["tier"]).toBe("narrow");
});

test("窄容器进入详情后返回，焦点回到列表里的任务标题", async () => {
  fixture.width = 600;
  fixture.tasks = [makeTask("a", { title: "甲" }), makeTask("b", { title: "乙" })];
  render();
  const row = all("task-open")[1]!;
  row.focus();
  act(() => row.click());
  await settle();
  expect(get("test-detail")).not.toBeNull();
  act(() => get("detail-close").click());
  await settle();
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(document.activeElement?.getAttribute("data-testid")).toBe("task-open");
  expect(host.contains(document.activeElement)).toBe(true);
});

const folderTree = {
  treeVersion: "t1",
  root: { id: null, openCount: 2, directOpenCount: 0 },
  folders: [{ id: "f", parentId: null, name: "网站", order: 0, color: null, icon: null, version: "v1", createdAt: "", updatedAt: "", path: ["网站"], openCount: 2, directOpenCount: 2 }],
};

test("文件夹页的列表/关系图切换：默认列表（带依赖轨道），切到关系图才加载并与列表共用同一选中任务和详情", async () => {
  fixture.tree = folderTree;
  fixture.tasks = [makeTask("a", { title: "甲", folderId: "f" }), makeTask("b", { title: "乙", folderId: "f", prerequisiteIds: ["a"] })];
  render();
  act(() =>
    all("task-folder-link")
      .find((link) => link.textContent?.includes("网站"))!
      .click(),
  );
  expect(get("task-page-title").textContent).toBe("网站");
  expect(get("task-rail-list").dataset["rail"]).toBe("lines");
  expect(get("graph-stub")).toBeNull();
  const graphRadio = [...get("task-folder-view").querySelectorAll<HTMLElement>("[role='radio'], button")].find((element) => element.textContent?.includes("关系图"))!;
  await act(async () => graphRadio.click());
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(get("graph-stub").dataset).toMatchObject({ folder: "f", across: "true", selected: "null" });
  // 列表与关系图是交叉渐变：动画结束后旧的页面才卸载。
  await settle();
  expect(get("task-rail-list")).toBeNull();
  // 在图上点节点 = 打开同一个右侧详情。
  await act(async () => get("graph-stub-open").click());
  expect(get("test-detail").textContent).toContain("甲");
  expect(get("graph-stub").dataset["selected"]).toBe("a");
});

test("窄容器里关系图竖排", async () => {
  fixture.width = 600;
  fixture.tree = folderTree;
  fixture.tasks = [makeTask("a", { title: "甲", folderId: "f" })];
  render();
  act(() => get("task-nav-toggle").click());
  act(() =>
    all("task-folder-link")
      .find((link) => link.textContent?.includes("网站"))!
      .click(),
  );
  const graphRadio = [...get("task-folder-view").querySelectorAll<HTMLElement>("[role='radio'], button")].find((element) => element.textContent?.includes("关系图"))!;
  await act(async () => graphRadio.click());
  await act(() => vi.advanceTimersByTimeAsync(50));
  expect(get("graph-stub").dataset["across"]).toBe("false");
});
