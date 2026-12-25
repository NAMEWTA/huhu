// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { CrossfadeSwitch, MOTION_TOKENS, MotionProvider } from "@huhu/ui";
import type { Edge, Node, ReactFlowProps } from "@xyflow/react";
import { act, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { indexDependencies } from "../src/shared/dependency-index.js";
import type { TaskGraphViewProps } from "../src/ui/TaskGraphView.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({
  call: vi.fn(),
  viewport: vi.fn(),
  getViewport: vi.fn(),
  layoutError: null as Error | null,
  projections: [] as { nodes: Node[]; edges: Edge[] }[],
  layouts: [] as { ids: string[]; edges: string[]; across: boolean; width: number }[],
}));
vi.mock("@huhu/workbench", () => ({ useEngine: () => ({ call: fixture.call }) }));
vi.mock("../src/ui/graph-layout.js", () => ({
  // 确定性的排版：按 id 顺序排一行（横排）或一列（竖排），每条边一段直线。
  layout: async (
    ids: string[],
    edges: [string, string][],
    node: { width: number; height: number },
    across: boolean,
  ) => {
    if (fixture.layoutError) throw fixture.layoutError;
    fixture.layouts.push({ ids: [...ids], edges: edges.map(([a, b]) => `${a}>${b}`), across, width: node.width });
    return {
      width: across ? ids.length * (node.width + 40) : node.width,
      height: across ? node.height : ids.length * (node.height + 40),
      node,
      at: new Map(
        ids.map((id, index) => [
          id,
          across ? { x: index * (node.width + 40), y: 0 } : { x: 0, y: index * (node.height + 40) },
        ]),
      ),
      paths: new Map(edges.map(([a, b]) => [`${a}>${b}`, "M0 0 L10 10"])),
    };
  },
}));

vi.mock("@xyflow/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@xyflow/react")>();
  return {
    ...actual,
    ReactFlow: function ObservedReactFlow(props: ReactFlowProps) {
      useLayoutEffect(() => {
        fixture.projections.push({ nodes: props.nodes ?? [], edges: props.edges ?? [] });
      }, [props.nodes, props.edges]);
      return <actual.ReactFlow {...props} />;
    },
    useReactFlow: () => {
      const flow = actual.useReactFlow();
      return useMemo(
        () => ({
          ...flow,
          setViewport: (...args: Parameters<typeof flow.setViewport>) =>
            fixture.viewport(...args) ?? flow.setViewport(...args),
          getViewport: () => fixture.getViewport() ?? flow.getViewport(),
        }),
        [flow],
      );
    },
  };
});

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { default: TaskGraphView } = await import("../src/ui/TaskGraphView.js");

const tasks: TaskDto[] = [
  makeTask("z", { title: "外部前置", folderId: "lib", folderPath: ["资料库"] }),
  makeTask("a", { title: "甲", folderId: "work", prerequisiteIds: ["z"], readiness: "waiting" }),
  makeTask("b", { title: "乙", folderId: "work", prerequisiteIds: ["a"] }),
  makeTask("c", { title: "丙", folderId: "work", prerequisiteIds: ["a", "b"] }),
  makeTask("e", { title: "戊", folderId: "work" }),
  makeTask("d", { title: "丁", folderId: "work", status: "completed", completedAt: "2026-12-01T00:00:00Z" }),
];
const index = indexDependencies(tasks);

let host: HTMLDivElement;
let animations: ReturnType<typeof installFakeAnimate>;
let root: ReturnType<typeof createRoot>;
const onOpen = vi.fn();
const onChanged = vi.fn();
const parentKey = vi.fn();
const systemMotion = Object.assign(new EventTarget(), { matches: false });
const systemColor = Object.assign(new EventTarget(), { matches: false });

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  // 外观控制器持有首次读取的 MediaQueryList；同一窗口内用同一个对象送系统事件。
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(prefers-reduced-motion: reduce)" ? systemMotion : systemColor,
  );
  vi.stubGlobal(
    "DOMMatrixReadOnly",
    class {
      m22 = 1;
      constructor() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    width: 900,
    height: 500,
    top: 0,
    left: 0,
    right: 900,
    bottom: 500,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
  animations = installFakeAnimate();
  fixture.layoutError = null;
  fixture.viewport.mockReset();
  fixture.getViewport.mockReset();
  fixture.call.mockReset();
  fixture.call.mockResolvedValue({});
  fixture.layouts.length = 0;
  fixture.projections.length = 0;
  for (const mock of [onOpen, onChanged, parentKey]) mock.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  const shell = document.createElement("section");
  shell.className = "tasks-module";
  host.appendChild(shell);
  host.addEventListener("keydown", parentKey);
  root = createRoot(shell);
});
afterEach(async () => {
  await act(() => root.unmount());
  if (systemMotion.matches) {
    systemMotion.matches = false;
    systemMotion.dispatchEvent(new Event("change"));
  }
  host.remove();
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const workScope = new Set(["work"]);
const foldersById: TaskGraphViewProps["foldersById"] = new Map([
  [
    "lib",
    {
      id: "lib",
      parentId: null,
      name: "资料库",
      path: ["资料库"],
      colorSlot: 2,
      version: "v1",
      icon: null,
      order: 0,
      openCount: 1,
      directOpenCount: 1,
      createdAt: "",
      updatedAt: "",
    },
  ],
]);
const fullProps = (props: Partial<TaskGraphViewProps> = {}): TaskGraphViewProps => ({
  folderIds: workScope,
  foldersById,
  onOpenFolder: () => undefined,
  includeCompleted: false,
  onToggleCompleted: () => undefined,
  index,
  selectedId: null,
  surfaceActive: true,
  across: true,
  writable: true,
  onOpen,
  onChanged,
  ...props,
});
function GraphHarness(props: TaskGraphViewProps) {
  const [includeCompleted, setIncludeCompleted] = useState(props.includeCompleted);
  return (
    <TaskGraphView
      {...props}
      includeCompleted={includeCompleted}
      onToggleCompleted={() => setIncludeCompleted((shown) => !shown)}
    />
  );
}
async function mount(props: Partial<TaskGraphViewProps> = {}, preference: "reduced" | "full" = "full") {
  const full = fullProps(props);
  await act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        <GraphHarness key={preference} {...full} />
      </MotionProvider>,
    ),
  );
  await settle();
  return full;
}
const get = <T extends HTMLElement>(id: string) => host.querySelector<T>(`[data-testid="${id}"]`)!;
const node = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="graph-node"][data-task-id="${id}"]`)!;
const card = (id: string) => node(id).closest(".tasks-gnode")!;
const click = (element: Element) =>
  act(async () => void element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const escape = (target: Element = document.body) =>
  act(
    () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
const choose = (id: string, value: string) =>
  act(() => {
    const select = get<HTMLSelectElement>(id);
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const nodeIds = () =>
  [...host.querySelectorAll<HTMLElement>('[data-testid="graph-node"]')]
    .map((element) => element.dataset["taskId"])
    .sort();

test.each(["across", "down"] as const)(
  "关系图 %s 的点阵在原始缩放下使用 15px 点距、0.8px 半径和主题线色",
  async (direction) => {
    const smallGraph = indexDependencies(tasks.filter(({ folderId }) => folderId === "work").slice(0, 3));
    await mount({ across: direction === "across", index: smallGraph });

    const background = host.querySelector<SVGSVGElement>('svg[data-testid="rf__background"]')!;
    const pattern = background.querySelector("pattern")!;
    expect(pattern.getAttribute("width")).toBe("15");
    expect(pattern.getAttribute("height")).toBe("15");
    expect(pattern.querySelector("circle")?.getAttribute("r")).toBe("0.8");
    expect(background.style.getPropertyValue("--xy-background-pattern-color-props")).toBe("var(--line-strong)");
  },
);

test("节点：文件夹内未完成项加紧邻的跨夹节点（标注分类路径），传递冗余边不进排版", async () => {
  await mount();
  expect(nodeIds()).toEqual(["a", "b", "c", "e", "z"]);
  expect(card("z").className).toContain("is-outside");
  expect(card("z").textContent).toContain("资料库");
  expect(card("a").className).toContain("is-wait");
  expect(card("e").className).toContain("is-ready");
  expect(card("a").textContent).toContain("等待");
  expect(card("e").textContent).toContain("可做");
  expect(fixture.layouts.at(-1)!.edges.sort()).toEqual(["a>b", "b>c", "z>a"]);
  expect(host.querySelectorAll(".react-flow__edge-path")).toHaveLength(3);
  expect(host.querySelector(".react-flow__edge-path[marker-end]")).toBeNull();
});

test("图投影复用无变化的节点、边和数组，真实点击仍使用当前回调与可选范围", async () => {
  const eligible = new Set(["a", "b"]);
  const selected = new Set<string>();
  const previousToggle = vi.fn();
  const currentToggle = vi.fn();
  const previousFolder = vi.fn();
  const currentFolder = vi.fn();
  const currentOpen = vi.fn();
  const props = await mount({
    selectedId: "a",
    onOpenFolder: previousFolder,
    selection: { eligible, selected, toggle: previousToggle },
  });
  const before = fixture.projections.at(-1)!;
  expect(before.nodes).toHaveLength(5);
  expect(before.edges).toHaveLength(3);
  const next = {
    ...props,
    onOpen: currentOpen,
    onOpenFolder: currentFolder,
    selection: { eligible, selected, toggle: currentToggle },
  };
  await mount(next);
  const callbacks = fixture.projections.at(-1)!;
  expect(callbacks.nodes).toBe(before.nodes);
  expect(callbacks.edges).toBe(before.edges);
  await click(node("e"));
  await click(card("z").querySelector('[data-testid="task-path"]')!);
  await click(card("a").querySelector("input")!);
  expect(currentOpen).toHaveBeenCalledExactlyOnceWith(index.byId.get("e"));
  expect(currentFolder).toHaveBeenCalledExactlyOnceWith("lib");
  expect(currentToggle).toHaveBeenCalledExactlyOnceWith(index.byId.get("a"));
  expect(onOpen).not.toHaveBeenCalled();
  expect(previousFolder).not.toHaveBeenCalled();
  expect(previousToggle).not.toHaveBeenCalled();

  await mount({ ...next, selectedId: "b" });
  const moved = fixture.projections.at(-1)!;
  const member = (list: Node[], id: string) => list.find((n) => n.id === id)!;
  expect(moved.edges).toBe(before.edges);
  expect(member(moved.nodes, "a")).not.toBe(member(before.nodes, "a"));
  expect(member(moved.nodes, "b")).not.toBe(member(before.nodes, "b"));
  for (const id of ["c", "e", "z"]) expect(member(moved.nodes, id)).toBe(member(before.nodes, id));
  expect(node("b").getAttribute("aria-current")).toBe("true");
  expect(card("e").classList.contains("is-dim")).toBe(true);
  await mount({
    ...next,
    selectedId: "b",
    selection: { eligible: new Set(["b"]), selected: new Set(["b"]), toggle: currentToggle },
  });
  const picked = fixture.projections.at(-1)!;
  for (const id of ["c", "e", "z"]) expect(member(picked.nodes, id)).toBe(member(moved.nodes, id));
  expect(card("a").querySelector("input")).toBeNull();
  expect(card("b").querySelector("input")?.checked).toBe(true);
});

test("已进入连线时撤回写权限不再使用先前的前置任务写入", async () => {
  const opened = vi.fn();
  const p = await mount({ onOpen: opened });
  await click(get("graph-connect-toggle"));
  await click(node("a"));
  await mount({ ...p, writable: false });
  await click(node("e"));
  expect(fixture.call).not.toHaveBeenCalled();
  expect(opened).toHaveBeenCalledExactlyOnceWith(index.byId.get("e"));
  expect(get("graph-connect-banner")).toBeNull();
});

test("显示已完成开关：打开后加入已完成节点并重新排版", async () => {
  await mount();
  expect(node("d")).toBeNull();
  const toggle = get("graph-done-toggle");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  await click(toggle);
  await settle();
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(card("d").className).toContain("is-done");
  expect(fixture.layouts.at(-1)!.ids).toContain("d");
});

test("关系图只为当前范围内可批选的节点提供复选框", async () => {
  const toggle = vi.fn();
  const nested = makeTask("nested", { title: "子分类任务", folderId: "deep" });
  await mount({
    index: indexDependencies([...tasks, nested]),
    folderIds: new Set(["work", "deep"]),
    selection: { eligible: new Set(["nested", "a", "z"]), selected: new Set(["nested"]), toggle },
  });
  expect(node("z").dataset["scope"]).toBe("outside");
  expect(card("z").textContent).toContain("外部依赖");
  expect(node("nested").dataset["scope"]).toBe("inside");
  const checks = [...host.querySelectorAll<HTMLInputElement>(".tasks-gnode-pick input")];
  expect(checks.map((check) => check.getAttribute("aria-label")).sort()).toEqual(["选择 子分类任务", "选择 甲"]);
  expect(checks.find((check) => check.getAttribute("aria-label") === "选择 子分类任务")?.checked).toBe(true);
  await click(checks.find((check) => check.getAttribute("aria-label") === "选择 甲")!);
  expect(toggle).toHaveBeenCalledExactlyOnceWith(tasks.find(({ id }) => id === "a"));
  expect(onOpen).not.toHaveBeenCalled();
});

test("画布首帧宽度为零时等待测量，首次可见后按实际宽度排版和取景", async () => {
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(0);
  const observers = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class extends FakeResizeObserver {
      constructor(private readonly measure: () => void) {
        super();
      }
      override observe(element?: Element) {
        if (element?.classList.contains("tasks-graph-wrap")) observers.add(this.measure);
      }
      override disconnect() {
        observers.delete(this.measure);
      }
    },
  );
  await mount({ across: false, selectedId: null });
  expect(fixture.layouts).toEqual([]);
  expect(fixture.viewport).not.toHaveBeenCalled();
  width.mockReturnValue(140);
  await act(async () => {
    for (const measure of observers) measure();
  });
  expect(fixture.layouts.map((item) => item.width)).toEqual([104]);
  expect(fixture.viewport).toHaveBeenCalledOnce();
});

test("宽屏横排、窄屏竖排；竖排节点变窄", async () => {
  await mount({ across: true });
  expect(get("task-graph").dataset["direction"]).toBe("across");
  expect(fixture.layouts.at(-1)).toMatchObject({ across: true, width: 150 });
  expect(fixture.viewport).toHaveBeenLastCalledWith({ x: 0, y: 0, zoom: expect.any(Number) }, { duration: 0 });
  fixture.viewport.mockClear();
  await mount({ across: false });
  expect(get("task-graph").dataset["direction"]).toBe("down");
  expect(fixture.layouts.at(-1)!.across).toBe(false);
  expect(fixture.layouts.at(-1)!.width).toBe(116);
  expect(fixture.viewport).toHaveBeenLastCalledWith({ x: 0, y: 0, zoom: expect.any(Number) }, { duration: 0 });
});

test("点节点打开同一个详情，跨夹节点也一样；选中节点高亮整条链，其余淡化", async () => {
  await mount({ selectedId: "b" });
  expect(card("b").className).toContain("is-selected");
  expect(node("b").getAttribute("aria-current")).toBe("true");
  expect(card("a").className).not.toContain("is-dim");
  expect(card("c").className).not.toContain("is-dim");
  expect(card("e").className).toContain("is-dim");
  await click(node("z"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "z" }));
});

test("连线：先点前置再点后续，调用 tasks.dependencies.add 并带 expectedGraphVersion；通知重读", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  expect(get("graph-connect-banner").textContent).toContain("请先点选前置事项");
  await click(node("e"));
  expect(get("graph-connect-banner").textContent).toContain("「戊」");
  expect(card("e").className).toContain("is-source");
  await click(node("b"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.dependencies.add",
    { beforeId: "e", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
  expect(onChanged).toHaveBeenCalled();
  // 连线继续等下一对，直到退出。
  expect(get("graph-connect-banner").textContent).toContain("请先点选前置事项");
  expect(onOpen).not.toHaveBeenCalled();
});

test("详情打开后进入连线按变窄的画布取景，并在关系重排后重新取景", async () => {
  await mount();
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(475);
  const selectedId = "z";
  await mount({ selectedId });
  // 打开详情时，画布把偏右的选中节点移回视野，左侧候选可能随之移出画布。
  expect(fixture.viewport).toHaveBeenLastCalledWith(expect.objectContaining({ x: expect.any(Number) }), {
    duration: MOTION_TOKENS.move,
  });
  fixture.viewport.mockClear();
  await click(get("graph-connect-toggle"));
  expect(fixture.viewport).toHaveBeenLastCalledWith({ x: 0, y: 0, zoom: 0.5 }, { duration: 0 });

  fixture.viewport.mockClear();
  await click(node("e"));
  expect(fixture.viewport).not.toHaveBeenCalled();
  await click(node("b"));
  const updated = indexDependencies(
    tasks.map((task) => (task.id === "b" ? { ...task, prerequisiteIds: ["a", "e"] } : task)),
  );
  await mount({ index: updated, selectedId });
  expect(fixture.layouts.at(-1)!.edges).toContain("e>b");
  expect(fixture.viewport).toHaveBeenLastCalledWith({ x: 0, y: 0, zoom: 0.5 }, { duration: 0 });
});

test("Esc 退出连线，不触发详情的 Esc，也不写入", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  await click(node("e"));
  await escape();
  expect(get("graph-connect-banner")).toBeNull();
  expect(get("graph-connect-toggle").getAttribute("aria-pressed")).toBe("false");
  expect(parentKey).not.toHaveBeenCalled();
  expect(fixture.call).not.toHaveBeenCalled();
});

test("成环：列出涉及的任务，不发请求，原图不变", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  // 丙 → 外部前置：外部前置 → 甲 → 丙 已经存在，再加这一条就闭合成环。
  await click(node("c"));
  await click(node("z"));
  const notice = get("graph-notice").textContent!;
  expect(notice).toContain("环路");
  expect(notice).toContain("丙 → 外部前置 → 甲 → 丙");
  expect(fixture.call).not.toHaveBeenCalled();
  expect(onChanged).not.toHaveBeenCalled();
});

test("服务端冲突或失败：显示同一份错误提示并重读", async () => {
  fixture.call.mockRejectedValueOnce(new Error("图版本已变化，请刷新后重试"));
  await mount();
  await click(get("graph-connect-toggle"));
  await click(node("e"));
  await click(node("b"));
  expect(get("graph-error").textContent).toContain("图版本已变化");
  expect(onChanged).toHaveBeenCalled();
});

test("点线删除：先弹居中确认并显示两个端点，焦点在取消；确认后调用 tasks.dependencies.remove", async () => {
  await mount();
  const edge = host.querySelector<SVGGElement>('.react-flow__edge[data-id="a>b"]');
  expect(edge).not.toBeNull();
  await click(edge!);
  const dialog = get("graph-unlink-dialog");
  expect(dialog.textContent).toContain("前置");
  expect(dialog.textContent).toContain("甲");
  expect(dialog.textContent).toContain("乙");
  expect(document.activeElement).toBe(get("graph-unlink-cancel"));
  await click(get("graph-unlink-cancel"));
  expect(dialog.hasAttribute("data-closing")).toBe(true);
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(get("graph-unlink-dialog")).toBeNull();
  expect(fixture.call).not.toHaveBeenCalled();
  await click(edge!);
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.dependencies.remove",
    { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
  expect(onChanged).toHaveBeenCalled();
});

test("键盘等价入口：选中节点后用下拉添加前置、后续，逐条移除（同一写入口）", async () => {
  await mount({ selectedId: "b" });
  const keys = get("graph-keys");
  expect(keys.textContent).toContain("已选：乙");
  await choose("graph-key-before-select", "e");
  await click(get("graph-key-before-add"));
  expect(fixture.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.add",
    { beforeId: "e", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
  await choose("graph-key-after-select", "e");
  await click(get("graph-key-after-add"));
  expect(fixture.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.add",
    { beforeId: "b", afterId: "e", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
  // 已有的前置 a 和后续 c 各有一个移除按钮，移除前同样确认。
  const removers = [...keys.querySelectorAll<HTMLButtonElement>('[data-testid="graph-key-remove"]')];
  expect(removers.map((button) => button.getAttribute("aria-label")).sort()).toEqual([
    "移除与 丙 的依赖",
    "移除与 甲 的依赖",
  ]);
  await click(removers.find((button) => button.getAttribute("aria-label") === "移除与 甲 的依赖")!);
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenLastCalledWith(
    "tasks.dependencies.remove",
    { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
});

test("未选中时用折叠列表查看图上的边，只读时不显示写入操作", async () => {
  await mount();
  expect(get("graph-keys")).toBeNull();
  const relations = get("graph-relations");
  expect(relations.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
  expect(relations.querySelector("button[aria-expanded]")!.textContent).toBe("查看连线3");
  expect([...relations.querySelectorAll("li span")].map((row) => row.textContent)).toContain("乙 → 丙");
  await mount({ selectedId: "b", writable: false });
  expect(get("graph-connect-toggle")).toBeNull();
  expect(get("graph-key-before-add")).toBeNull();
  expect(get("graph-key-remove")).toBeNull();
});

test("展开连线列表后可以用双方标题核对删除，再走同一个图版本写入", async () => {
  await mount();
  const relations = get("graph-relations");
  await click(relations.querySelector("button[aria-expanded]")!);
  expect(relations.querySelector("button")?.getAttribute("aria-expanded")).toBe("true");
  await click(relations.querySelector('[aria-label="移除连线 甲 → 乙"]')!);
  const dialog = get("graph-unlink-dialog");
  expect(dialog.textContent).toContain("甲");
  expect(dialog.textContent).toContain("乙");
  expect(fixture.call).not.toHaveBeenCalled();
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.dependencies.remove",
    { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
});

test("空文件夹显示空状态而不渲染画布", async () => {
  await mount({ folderIds: new Set(["empty"]) });
  expect(get("graph-empty")).not.toBeNull();
  expect(host.querySelector(".react-flow")).toBeNull();
});

test.each(["edge", "keyboard"] as const)("删边确认固定打开时图版本（%s），冲突重读后要求重新确认", async (entry) => {
  const props = await mount({ selectedId: "b" });
  const invoker =
    entry === "edge"
      ? host.querySelector('.react-flow__edge[data-id="a>b"]')!
      : get("graph-keys").querySelector('[aria-label="移除与 甲 的依赖"]')!;
  await click(invoker);
  await mount({ ...props, index: indexDependencies(tasks.map((task) => ({ ...task, graphVersion: "graph-v2" }))) });
  fixture.call.mockRejectedValueOnce(new Error("关系版本冲突"));
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.dependencies.remove",
    { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" },
    { write: true },
  );
  expect(onChanged).toHaveBeenCalledOnce();
  expect(get("graph-notice").textContent).toContain("重新确认");
  expect(get("graph-error").textContent).toContain("关系版本冲突");
  expect(get("graph-unlink-dialog").hasAttribute("data-closing")).toBe(true);
});

test("删边写入及重读期间禁用保留，离场返回后仍阻止重入", async () => {
  const write = deferred<unknown>();
  const read = deferred<void>();
  fixture.call.mockReturnValueOnce(write.promise);
  onChanged.mockReturnValueOnce(read.promise);
  await mount();
  const edge = (id: string) => host.querySelector(`.react-flow__edge[data-id="${id}"]`)!;
  await click(edge("a>b"));
  await click(get("graph-unlink-confirm"));
  const keep = get<HTMLButtonElement>("graph-unlink-cancel");
  expect(keep.disabled).toBe(true);
  await click(keep);
  expect(get("graph-unlink-dialog").hasAttribute("data-closing")).toBe(false);
  await click(edge("b>c"));
  expect(get("graph-unlink-dialog").textContent).toContain("甲");

  await act(async () => write.resolve({}));
  expect(onChanged).toHaveBeenCalledOnce();
  expect(keep.disabled).toBe(true);
  await click(keep);
  expect(get("graph-unlink-dialog").hasAttribute("data-closing")).toBe(false);

  await mount({ surfaceActive: false });
  await act(async () => void animations.forEach((animation) => animation.finish()));
  expect(get("graph-unlink-dialog")).toBeNull();
  await mount();
  await click(edge("b>c"));
  expect(get("graph-unlink-dialog")).toBeNull();
  await act(async () => {
    read.resolve();
    // Let the write gate reopen before the first confirmation's await continuation runs.
    await Promise.resolve();
    edge("b>c").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  expect(get("graph-unlink-dialog").textContent).toContain("丙");
  expect(get("graph-unlink-dialog").hasAttribute("data-closing")).toBe(false);
  expect(fixture.call).toHaveBeenCalledOnce();
});

test("切换节点或隐藏候选会清空键盘待写选择", async () => {
  await mount({ selectedId: "b" });
  await choose("graph-key-before-select", "e");
  await choose("graph-key-after-select", "e");
  await mount({ selectedId: "a" });
  expect(get<HTMLSelectElement>("graph-key-before-select").value).toBe("");
  expect(get<HTMLButtonElement>("graph-key-after-add").disabled).toBe(true);
  await click(get("graph-done-toggle"));
  await choose("graph-key-before-select", "d");
  await choose("graph-key-after-select", "d");
  await click(get("graph-done-toggle"));
  expect(get<HTMLButtonElement>("graph-key-before-add").disabled).toBe(true);
  expect(get<HTMLButtonElement>("graph-key-after-add").disabled).toBe(true);
  await click(get("graph-done-toggle"));
  expect(get<HTMLSelectElement>("graph-key-before-select").value).toBe("");
  expect(get<HTMLSelectElement>("graph-key-after-select").value).toBe("");
  expect(fixture.call).not.toHaveBeenCalled();
});

test("连线重复点同一节点会提示自环，同时保留前置选择", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  await click(node("e"));
  await click(node("e"));
  expect(get("graph-notice").textContent).toContain("自己");
  expect(node("e").getAttribute("aria-pressed")).toBe("true");
  expect(fixture.call).not.toHaveBeenCalled();
});

test("展开的原生下拉先消费 Esc，收起的下拉退出连线，离场图放行 Esc", async () => {
  const show = async (activeKey: string) => {
    await act(async () =>
      root.render(
        <MotionProvider preference="full">
          <CrossfadeSwitch
            activeKey={activeKey}
            panes={[
              { key: "graph", node: <TaskGraphView {...fullProps({ selectedId: "a" })} /> },
              { key: "list", node: <button data-testid="list-button">列表</button> },
            ]}
          />
        </MotionProvider>,
      ),
    );
    await settle();
  };
  const source = Element.prototype.matches;
  let open = true;
  vi.stubGlobal("CSS", { supports: () => true });
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === "select:open" ? open && this instanceof HTMLSelectElement : source.call(this, selector);
  });
  await show("graph");
  await click(get("graph-connect-toggle"));
  const select = get("graph-key-before-select");
  await escape(select);
  expect(get("graph-connect-banner")).not.toBeNull();
  expect(parentKey).toHaveBeenCalledOnce();
  open = false;
  parentKey.mockClear();
  await escape(select);
  expect(get("graph-connect-banner")).toBeNull();
  expect(parentKey).not.toHaveBeenCalled();
  await click(get("graph-connect-toggle"));
  await show("list");
  expect(get("graph-connect-banner")).not.toBeNull();
  await escape(get("list-button"));
  expect(parentKey).toHaveBeenCalledOnce();
});

test("顶层模态框打开时，画布放行 Esc 并保持连线", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  const modal = document.body.appendChild(document.createElement("dialog"));
  modal.showModal();
  try {
    // A closing/inert modal can leave focus on body while it still owns Esc.
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    await act(async () => document.body.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
    expect(get("graph-connect-banner")).not.toBeNull();
  } finally {
    modal.close();
    modal.remove();
  }
});

test("U05 图节点和工具栏的空格不冒泡至平移快捷键，保留原生激活", async () => {
  await mount();
  const pan = vi.fn();
  window.addEventListener("keydown", pan);
  try {
    for (const target of [
      node("a"),
      get("graph-done-toggle"),
      get("graph-relations").querySelector("button[aria-expanded]")!,
    ]) {
      const key = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
      act(() => void target.dispatchEvent(key));
      expect(key.defaultPrevented).toBe(false);
    }
    expect(pan).not.toHaveBeenCalled();
    act(() => void get("task-graph").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
    expect(pan).toHaveBeenCalledOnce();
  } finally {
    window.removeEventListener("keydown", pan);
  }
});

test("画布表面失活时，即使关系图仍挂载也放行 Esc", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  await mount({ surfaceActive: false });
  await escape(get("graph-connect-toggle"));
  expect(parentKey).toHaveBeenCalledOnce();
  expect(get("graph-connect-banner")).not.toBeNull();
  await mount();
  await escape(get("graph-connect-toggle"));
  expect(get("graph-connect-banner")).toBeNull();
});

test("布局错误独立提示，可在当前图重试并保留服务端等待状态", async () => {
  fixture.layoutError = new Error("布局失败");
  const blocked = makeTask("blocked", { folderId: "work", readiness: "broken", recoveryProblem: "恢复中" });
  await mount({ index: indexDependencies([blocked]) });
  const error = get("graph-layout-error");
  expect(error.textContent).toContain("布局失败");
  expect(node("blocked")).toBeNull();
  fixture.layoutError = null;
  await click(error.querySelector("button")!);
  expect(get("graph-layout-error")).toBeNull();
  expect(card("blocked").className).toContain("is-wait");
});

test("减少动效：视野外节点立即平移，图节点和边停止高亮过渡", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
  await mount({ selectedId: "z" }, "reduced");
  expect(get("task-graph").hasAttribute("data-reduced-motion")).toBe(true);
  expect(fixture.viewport).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: expect.any(Number) }), {
    duration: 0,
  });
  await mount({ selectedId: "z" });
  expect(get("task-graph").hasAttribute("data-reduced-motion")).toBe(false);
  expect(fixture.viewport).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: expect.any(Number) }), {
    duration: MOTION_TOKENS.move,
  });
});

test("系统减少动效在平移途中启用，即使节点已进入视口也立即落到记录的终点", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
  const animation = deferred<boolean>();
  fixture.viewport.mockImplementation((_target, options) =>
    options.duration === MOTION_TOKENS.move ? animation.promise : undefined,
  );
  await mount({ selectedId: "z" });
  const [target, options] = fixture.viewport.mock.calls.at(-1)!;
  expect(options).toEqual({ duration: MOTION_TOKENS.move });
  fixture.getViewport.mockReturnValue({ ...target, x: target.x + 20 });
  await act(async () => {
    systemMotion.matches = true;
    systemMotion.dispatchEvent(new Event("change"));
  });
  expect(get("task-graph").hasAttribute("data-reduced-motion")).toBe(true);
  expect(fixture.viewport).toHaveBeenLastCalledWith(target, { duration: 0 });
  await act(async () => animation.resolve(true));
});
