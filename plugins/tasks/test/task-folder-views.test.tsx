// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { indexDependencies } from "../src/shared/dependency-index.js";
import { folderTasksInScope } from "../src/ui/task-lists.js";
import { FolderBody, type FoldState } from "../src/ui/TaskPages.js";
import type { RowContext } from "../src/ui/TaskRows.js";
import { makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({ graphProps: [] as unknown[], loads: 0, failRender: false }));
vi.mock("@huhu/workbench", () => ({ useCapability: () => ({ data: undefined, isLoading: false, error: null }) }));
vi.mock("../src/ui/TaskGraphView.js", async () => {
  fixture.loads += 1;
  // 模拟下载耗时，才能看到加载态。
  await new Promise((resolve) => setTimeout(resolve, 30));
  return {
    default: (props: unknown) => {
      if (fixture.failRender) throw new Error("渲染出错");
      fixture.graphProps.push(props);
      return <div data-testid="graph-view-stub" />;
    },
  };
});

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { GraphBody, FolderViewSwitch, MAX_LANES } = await import("../src/ui/TaskFolderViews.js");

type Folder = TaskFolderTree["folders"][number];
const folder: Folder = {
  version: "v1",
  createdAt: "",
  updatedAt: "",
  colorSlot: 0,
  icon: null,
  id: "f",
  parentId: null,
  name: "网站",
  order: 0,
  openCount: 0,
  directOpenCount: 0,
  path: ["网站"],
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onGraph = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(96);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400);
  installFakeAnimate();
  fixture.graphProps.length = 0;
  onGraph.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ctx = (): RowContext => ({
  today: "2026-12-02",
  zone: "Asia/Taipei",
  readOnly: false,
  preview: () => undefined,
  pending: () => false,
  summary: () => undefined,
  taskById: () => undefined,
  hasFollowing: () => false,
  selectedId: null,
  removing: new Set(),
  onStatus: vi.fn(),
  onOpen: vi.fn(),
  folderBadges: { foldersById, labels: new Map(), onOpenFolder: vi.fn() },
  onDelete: vi.fn(),
  onRemoved: vi.fn(),
  onOpenTask: vi.fn(),
});
const folds: FoldState = { isCollapsed: (_key, defaultClosed = false) => defaultClosed, toggle: () => undefined };
const status = { loading: false, error: null, retry: () => undefined };
const folderIds = new Set([folder.id]);
const foldersById = new Map([[folder.id, folder]]);

async function mountBody(
  tasks: TaskDto[],
  lanes: number,
  options: { scrollport?: boolean; context?: RowContext } = {},
) {
  const index = indexDependencies(tasks);
  const { open, done } = folderTasksInScope(index, folderIds);
  const body = (
    <FolderBody
      scopeKey={folder.id}
      open={open}
      done={done}
      toolbar={null}
      index={index}
      lanes={lanes}
      ctx={options.context ?? ctx()}
      folds={folds}
      status={status}
      onGraph={onGraph}
    />
  );
  await act(async () =>
    root.render(
      <MotionProvider preference="full">
        {options.scrollport ? (
          <div className="tasks-scroll" data-testid="task-list">
            {body}
          </div>
        ) : (
          body
        )}
      </MotionProvider>,
    ),
  );
}
const rowIds = () =>
  [...host.querySelectorAll<HTMLElement>('[data-testid="task-row"]')].map((row) => row.dataset["taskId"]);
const mk = (id: string, patch: Partial<TaskDto> = {}) => makeTask(id, { folderId: "f", ...patch });

/** p 个并行的前置，每个后续都依赖全部前置：轨道道数随 p 增加（3 个要 4 道，5 个超过 5 道）。 */
const bipartite = (size: number) => {
  const first = Array.from({ length: size }, (_, index) => mk(`p${index}`, { order: index }));
  return [
    ...first,
    ...Array.from({ length: size }, (_, index) =>
      mk(`q${index}`, { order: 100 + index, prerequisiteIds: first.map(({ id }) => id) }),
    ),
  ];
};

test("夹内未完成项沿拓扑次序：前置在前，即使手动顺序相反；已完成默认折叠", async () => {
  await mountBody(
    [
      mk("second", { order: 0, prerequisiteIds: ["first"] }),
      mk("first", { order: 1 }),
      mk("free", { order: 2 }),
      mk("done", { status: "completed", completedAt: "2026-12-01T00:00:00Z" }),
    ],
    5,
  );
  expect(rowIds().slice(0, 3)).toEqual(["first", "second", "free"]);
  const ended = host.querySelector<HTMLElement>('[data-group="ended-f"] .tasks-groupbox')!;
  expect(ended.hidden).toBe(true);
  expect(host.querySelector('[data-group="active-f"] .tasks-groupbox')!.hasAttribute("hidden")).toBe(false);
});

test("依赖轨道：有连线的 svg、实心与虚线圆点、圆圈落在轨道横坐标上", async () => {
  await mountBody(
    [mk("second", { order: 0, prerequisiteIds: ["first"], readiness: "waiting" }), mk("first", { order: 1 })],
    5,
  );
  const list = host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!;
  expect(list.dataset["rail"]).toBe("lines");
  expect(list.querySelectorAll("svg.tasks-rail path")).toHaveLength(1);
  expect(list.style.getPropertyValue("--gutter")).toMatch(/^\d+px$/);
  const rows = [...list.querySelectorAll<HTMLElement>(".tasks-row.is-rail")];
  expect(rows.map((row) => row.style.getPropertyValue("--rail-x"))).toEqual(["28px", "28px"]);
  // 前置未完成的后续是虚线圈，可做的是实线圈；可做的前置那段线是「活」的。
  expect(host.querySelector('[data-task-id="first"] .hu-completion-indicator')!.getAttribute("data-state")).toBe(
    "available",
  );
  expect(host.querySelector('[data-task-id="second"] .hu-completion-indicator')!.getAttribute("data-state")).toBe(
    "waiting",
  );
  expect(list.querySelector("svg.tasks-rail path")!.getAttribute("class")).toBe("is-live");
  expect(host.querySelector('[data-testid="task-rail-note"]')).toBeNull();
});

test("没有依赖时只留一道空的轨道边距，不画线也不提示", async () => {
  await mountBody([mk("a"), mk("b", { order: 1 })], 5);
  const list = host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!;
  expect(list.querySelectorAll("svg.tasks-rail path")).toHaveLength(0);
  expect(host.querySelector('[data-testid="task-rail-note"]')).toBeNull();
});

test("标签折行后的轨道使用实际行高与完成圆圈对齐", async () => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.querySelector('[data-task-id="first"]') ? 108 : 64;
  });
  // jsdom does not lay out boxes. The shared native batch measurement sees
  // the same actual row height as the original direct offsetHeight probe.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, 0, 400, this.offsetHeight);
  });
  await mountBody(
    [mk("first", { tags: ["需翻查原始记录", "语气确认"] }), mk("second", { prerequisiteIds: ["first"] })],
    5,
  );
  expect([...host.querySelectorAll<HTMLElement>(".tasks-row-wrap")].map((item) => item.offsetHeight)).toEqual([
    108, 64,
  ]);
  const rail = host.querySelector("svg.tasks-rail")!;
  expect(rail.getAttribute("height")).toBe("172");
  expect(rail.querySelector("path")?.getAttribute("d")).toMatch(/^M28 54 .* L28 140$/);
});

/** jsdom has no native layout: supply real measurement API values, not a mock
 * virtualizer or a manufactured row list. The native Electron journey covers
 * actual viewport/keyboard/ARIA and circle geometry separately. */
function measureRailRows(defaultHeight = 64) {
  const heights = new Map<string, number>();
  const observations = new Set<string>();
  const measured = new Set<string>();
  const liveObservers = new Set<RailResizeObserver>();
  const idOf = (element: Element) => element.querySelector<HTMLElement>('[data-testid="task-row"]')?.dataset["taskId"];
  class RailResizeObserver implements ResizeObserver {
    readonly targets = new Set<Element>();
    constructor(private readonly callback: ResizeObserverCallback) {
      liveObservers.add(this);
    }
    observe(element: Element) {
      liveObservers.add(this);
      this.targets.add(element);
      const id = idOf(element);
      if (id && (element.classList.contains("tasks-row-wrap") || element.hasAttribute("data-batch")))
        observations.add(id);
    }
    unobserve(element: Element) {
      this.targets.delete(element);
    }
    disconnect() {
      this.targets.clear();
      liveObservers.delete(this);
    }
    deliver(element: Element, height: number) {
      if (!this.targets.has(element)) return;
      const size = { blockSize: height, inlineSize: 400 };
      const deviceScale = window.devicePixelRatio;
      const entry: ResizeObserverEntry = {
        target: element,
        borderBoxSize: [size],
        contentBoxSize: [size],
        contentRect: new DOMRect(0, 0, size.inlineSize, size.blockSize),
        devicePixelContentBoxSize: [
          {
            inlineSize: Math.round(size.inlineSize * deviceScale),
            blockSize: Math.round(size.blockSize * deviceScale),
          },
        ],
      };
      this.callback([entry], this);
    }
  }
  vi.stubGlobal("ResizeObserver", RailResizeObserver);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("tasks-scroll")) return 640;
    if (this.classList.contains("tasks-row-wrap") || this.hasAttribute("data-batch")) {
      const id = idOf(this);
      if (id) {
        measured.add(id);
        return heights.get(id) ?? defaultHeight;
      }
    }
    return 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("tasks-scroll") ? 640 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, 0, 400, this.offsetHeight);
  });
  return {
    heights,
    measured,
    observations,
    resize(element: Element, height: number) {
      // A resize frame is delivered only to observers registered when it started.
      const frame = Array.from(liveObservers);
      for (const observer of frame) observer.deliver(element, height);
    },
  };
}

test("A19 千条有依赖的分类列表窗口化，合并跨屏轨道、折行测量与实际集合位置", async () => {
  const probe = measureRailRows();
  const tasks = Array.from({ length: 1000 }, (_, order) =>
    mk(`rail-${String(order).padStart(4, "0")}`, {
      order,
      ...(order ? { prerequisiteIds: ["rail-0000"], readiness: "waiting" } : {}),
    }),
  );
  probe.heights.set("rail-0500", 108);
  const context = ctx();
  await mountBody(tasks, 5, { scrollport: true, context });
  const scroll = host.querySelector<HTMLElement>('[data-testid="task-list"]')!;
  const rail = host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!;
  const item = (position: number) => rail.querySelector<HTMLElement>(`[role="listitem"][aria-posinset="${position}"]`);
  expect(rail.dataset["rail"]).toBe("lines");
  expect(rowIds().length).toBeLessThan(40);
  expect(probe.measured.size).toBeLessThan(40);
  expect(probe.observations.size).toBeLessThan(40);
  expect(rail.querySelectorAll("svg.tasks-rail path").length).toBeLessThan(100);
  expect(item(1)?.getAttribute("aria-setsize")).toBe("1000");
  expect(item(1000)).not.toBeNull();
  expect(item(501)).toBeNull();

  await act(async () => {
    scroll.scrollTop = 500 * 64;
    scroll.dispatchEvent(new Event("scroll"));
  });
  const tall = item(501)!;
  expect(tall?.querySelector('[data-task-id="rail-0500"]')).toBeTruthy();
  expect(tall.getAttribute("aria-setsize")).toBe("1000");
  expect(rowIds().length).toBeLessThan(40);
  expect(probe.measured.size).toBeLessThan(90);
  expect(rail.querySelectorAll("svg.tasks-rail path").length).toBeLessThan(100);
  const group = tall.closest<HTMLElement>("[data-batch]")!;
  const row = tall.querySelector<HTMLElement>(".tasks-row")!;
  const endpointMatches = (height: number) => {
    const top = Number.parseFloat(group.style.insetBlockStart);
    const x = Number.parseFloat(row.style.getPropertyValue("--rail-x"));
    return [...rail.querySelectorAll<SVGPathElement>("svg.tasks-rail path.is-live")].some((path) =>
      path.getAttribute("d")?.endsWith(`L${x} ${top + height / 2}`),
    );
  };
  expect(endpointMatches(108)).toBe(true);
  // The same mounted row changes height without a new logical collection.
  probe.heights.set("rail-0500", 132);
  await act(async () => probe.resize(group, 132));
  expect(endpointMatches(132)).toBe(true);

  const button = tall.querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
  await act(async () => button.focus());
  await act(async () => {
    scroll.scrollTop = 0;
    scroll.dispatchEvent(new Event("scroll"));
  });
  expect(document.activeElement).toBe(button);
  expect(item(501)?.querySelector('[data-testid="task-open"]')).toBe(button);
  expect(item(500)).not.toBeNull();
  expect(item(502)).not.toBeNull();
  expect(item(751)).toBeNull();
  // Prefix insert must keep the focused logical control and the row position
  // accurate, rather than remounting based on the visual index.
  await mountBody([mk("new-prefix", { order: -1 }), ...tasks], 5, { scrollport: true, context });
  expect(document.activeElement).toBe(button);
  expect(item(502)?.querySelector('[data-testid="task-open"]')).toBe(button);
  expect(item(502)?.getAttribute("aria-setsize")).toBe("1001");
});

test("A19 分类批量选择同一长列表窗口，离屏选中和原键盘焦点保留", async () => {
  measureRailRows(58);
  const tasks = Array.from({ length: 600 }, (_, order) => mk(`pick-${String(order).padStart(3, "0")}`, { order }));
  const selected = new Set<string>();
  const eligible = new Set(tasks.map((task) => task.id));
  const toggle = vi.fn((task: TaskDto) => (selected.has(task.id) ? selected.delete(task.id) : selected.add(task.id)));
  const selection = () => ({ ...ctx(), selection: { selected: new Set(selected), eligible, toggle } });
  await mountBody(tasks, 5, { scrollport: true, context: selection() });
  const scroll = host.querySelector<HTMLElement>('[data-testid="task-list"]')!;
  const item = (position: number) =>
    scroll.querySelector<HTMLElement>(`[role="listitem"][aria-posinset="${position}"]`);
  expect(scroll.querySelector("svg.tasks-rail")).toBeNull();
  expect(rowIds().length).toBeLessThan(40);
  expect(item(1)?.getAttribute("aria-setsize")).toBe("600");
  expect(item(301)).toBeNull();
  await act(async () => {
    scroll.scrollTop = 300 * 58;
    scroll.dispatchEvent(new Event("scroll"));
  });
  const checkbox = item(301)?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(checkbox).toBeInstanceOf(HTMLInputElement);
  if (!checkbox) throw new Error("第 301 行未挂载真实选择框");
  expect(checkbox.getAttribute("aria-label")).toBe("选择 pick-300");
  await act(async () => {
    checkbox.focus();
    checkbox.click();
  });
  expect(toggle).toHaveBeenCalledExactlyOnceWith(tasks[300]);
  await mountBody(tasks, 5, { scrollport: true, context: selection() });
  expect(item(301)?.querySelector('input[type="checkbox"]')).toBe(checkbox);
  expect(checkbox.checked).toBe(true);
  await act(async () => {
    scroll.scrollTop = 0;
    scroll.dispatchEvent(new Event("scroll"));
  });
  expect(document.activeElement).toBe(checkbox);
  expect(item(301)?.querySelector('input[type="checkbox"]')).toBe(checkbox);
  expect(item(300)).not.toBeNull();
  expect(item(302)).not.toBeNull();
  expect(item(451)).toBeNull();
  expect(rowIds().length).toBeLessThan(40);
});

test("桌面超过 5 道：不画连线，列表前给「前往关系图查看」入口", async () => {
  expect(MAX_LANES).toEqual({ narrow: 3, wide: 5 });
  await mountBody(bipartite(5), MAX_LANES.wide);
  const list = host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!;
  expect(list.dataset["rail"]).toBe("plain");
  expect(list.querySelector("svg.tasks-rail")).toBeNull();
  expect(rowIds()).toHaveLength(10);
  const before = host.querySelector('[data-testid="task-rail-note"]')!;
  expect(before.textContent).toContain("关系较密");
  await act(async () => before.querySelector<HTMLButtonElement>('[data-testid="task-rail-to-graph"]')!.click());
  expect(onGraph).toHaveBeenCalledOnce();
});

test("窄屏上限是 3 道：同一份数据桌面能画，窄屏降级", async () => {
  const tasks = bipartite(3);
  await mountBody(tasks, MAX_LANES.wide);
  expect(host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!.dataset["rail"]).toBe("lines");
  await mountBody(tasks, MAX_LANES.narrow);
  expect(host.querySelector<HTMLElement>('[data-testid="task-rail-list"]')!.dataset["rail"]).toBe("plain");
  expect(host.querySelector('[data-testid="task-rail-note"]')).not.toBeNull();
});

test("列表 / 关系图切换是带名称的分段控件", async () => {
  const onChange = vi.fn();
  await act(async () =>
    root.render(
      <MotionProvider preference="full">
        <FolderViewSwitch value="list" onChange={onChange} />
      </MotionProvider>,
    ),
  );
  const control = host.querySelector('[data-testid="task-folder-view"]')!;
  const labels = [...control.querySelectorAll("[role='radio'], button")].map((element) => element.textContent?.trim());
  expect(labels).toEqual(expect.arrayContaining(["列表", "关系图"]));
  const graph = [...control.querySelectorAll<HTMLElement>("[role='radio'], button")].find((element) =>
    element.textContent?.includes("关系图"),
  )!;
  await act(async () => graph.click());
  expect(onChange).toHaveBeenCalledWith("graph");
});

test("关系图按需加载：渲染列表时不加载；打开后先显示加载态再出现关系图并带上同一份数据", async () => {
  await mountBody([mk("a")], 5);
  expect(fixture.loads).toBe(0);
  const index = indexDependencies([mk("a")]);
  await act(async () =>
    root.render(
      <GraphBody
        folderIds={folderIds}
        foldersById={foldersById}
        onOpenFolder={vi.fn()}
        includeCompleted
        onToggleCompleted={vi.fn()}
        index={index}
        selectedId="a"
        surfaceActive
        across
        writable
        onOpen={vi.fn()}
        onChanged={vi.fn()}
      />,
    ),
  );
  expect(host.querySelector('[data-testid="task-graph-loading"]')?.textContent).toContain("正在载入关系图");
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 80))));
  expect(host.querySelector('[data-testid="task-graph-loading"]')).toBeNull();
  expect(host.querySelector('[data-testid="graph-view-stub"]')).not.toBeNull();
  expect(fixture.loads).toBe(1);
  expect(fixture.graphProps.at(-1)).toMatchObject({
    folderIds,
    includeCompleted: true,
    selectedId: "a",
    across: true,
    writable: true,
  });
});

test("恢复中的前置依服务端投影显示等待，轨道线不点亮", async () => {
  await mountBody(
    [
      mk("second", { prerequisiteIds: ["first"], readiness: "waiting" }),
      mk("first", { readiness: "broken", recoveryProblem: "恢复中" }),
    ],
    5,
  );
  expect(host.querySelector('[data-task-id="first"] .hu-completion-indicator')?.getAttribute("data-state")).toBe(
    "waiting",
  );
  expect(host.querySelector("svg.tasks-rail path")?.classList.contains("is-live")).toBe(false);
});

test("组件异常可重挂图，资源载入失败提供工作台重新加载", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const graph = (
    <GraphBody
      folderIds={folderIds}
      foldersById={foldersById}
      onOpenFolder={vi.fn()}
      includeCompleted
      onToggleCompleted={vi.fn()}
      index={indexDependencies([mk("a")])}
      selectedId={null}
      surfaceActive
      across
      writable
      onOpen={vi.fn()}
      onChanged={vi.fn()}
    />
  );
  fixture.failRender = true;
  await act(async () => root.render(graph));
  const failure = () => host.querySelector<HTMLElement>('[data-testid="task-graph-failed"]');
  expect(failure()?.dataset["failure"]).toBe("component");
  fixture.failRender = false;
  await act(async () => failure()?.querySelector("button")?.click());
  expect(host.querySelector('[data-testid="graph-view-stub"]')).not.toBeNull();

  vi.resetModules();
  vi.doMock("../src/ui/TaskGraphView.js", () => {
    throw new Error("CSS 预加载失败");
  });
  const { GraphBody: NewGraphBody } = await import("../src/ui/TaskFolderViews.js");
  await act(async () => root.render(<NewGraphBody {...graph.props} />));
  await vi.waitFor(async () => {
    await act(async () => undefined);
    expect(failure()?.dataset["failure"]).toBe("resource");
  });
  expect(failure()?.querySelector("button")?.textContent).toBe("重新加载工作台");
  vi.doUnmock("../src/ui/TaskGraphView.js");
  consoleError.mockRestore();
});
