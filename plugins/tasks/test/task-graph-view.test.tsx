// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskDto } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { computeTaskBoard } from "../src/shared/task-board.js";
import type { TaskGraphViewProps } from "../src/ui/TaskGraphView.js";
import { makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({ call: vi.fn(), layouts: [] as { ids: string[]; edges: string[]; across: boolean; width: number }[] }));
vi.mock("@huhu/workbench", () => ({ useEngine: () => ({ call: fixture.call }) }));
vi.mock("../src/ui/graph-layout.js", () => ({
  disposeLayout: async () => undefined,
  // 确定性的排版：按 id 顺序排一行（横排）或一列（竖排），每条边一段直线。
  layout: async (ids: string[], edges: [string, string][], node: { width: number; height: number }, across: boolean) => {
    fixture.layouts.push({ ids: [...ids], edges: edges.map(([a, b]) => `${a}>${b}`), across, width: node.width });
    return {
      width: across ? ids.length * (node.width + 40) : node.width,
      height: across ? node.height : ids.length * (node.height + 40),
      node,
      at: new Map(ids.map((id, index) => [id, across ? { x: index * (node.width + 40), y: 0 } : { x: 0, y: index * (node.height + 40) }])),
      paths: new Map(edges.map(([a, b]) => [`${a}>${b}`, "M0 0 L10 10"])),
    };
  },
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { default: TaskGraphView } = await import("../src/ui/TaskGraphView.js");

const tasks: TaskDto[] = [
  makeTask("z", { title: "外部前置", folderId: "lib", folderPath: ["资料库"] }),
  makeTask("a", { title: "甲", folderId: "work", prerequisiteIds: ["z"] }),
  makeTask("b", { title: "乙", folderId: "work", prerequisiteIds: ["a"] }),
  makeTask("c", { title: "丙", folderId: "work", prerequisiteIds: ["a", "b"] }),
  makeTask("e", { title: "戊", folderId: "work" }),
  makeTask("d", { title: "丁", folderId: "work", status: "completed", completedAt: "2026-12-01T00:00:00Z" }),
];
const board = computeTaskBoard(tasks, new Date("2026-12-02T01:00:00Z"), "Asia/Taipei");

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onOpen = vi.fn();
const onChanged = vi.fn();
const parentKey = vi.fn();

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal(
    "DOMMatrixReadOnly",
    class {
      m22 = 1;
      constructor() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: 900, height: 500, top: 0, left: 0, right: 900, bottom: 500, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
  installFakeAnimate();
  fixture.call.mockReset();
  fixture.call.mockResolvedValue({});
  fixture.layouts.length = 0;
  for (const mock of [onOpen, onChanged, parentKey]) mock.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  host.addEventListener("keydown", parentKey);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
async function mount(props: Partial<TaskGraphViewProps> = {}) {
  const full: TaskGraphViewProps = { folderId: "work", board, selectedId: null, across: true, writable: true, today: "2026-12-02", onOpen, onChanged, ...props };
  await act(async () =>
    root.render(
      <MotionProvider preference="full">
        <TaskGraphView {...full} />
      </MotionProvider>,
    ),
  );
  await settle();
  return full;
}
const get = <T extends HTMLElement>(id: string) => host.querySelector<T>(`[data-testid="${id}"]`)!;
const node = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="graph-node"][data-task-id="${id}"]`)!;
const click = (element: Element) => act(async () => void element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const escape = () => act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
const nodeIds = () => [...host.querySelectorAll<HTMLElement>('[data-testid="graph-node"]')].map((element) => element.dataset["taskId"]).sort();

test("节点：文件夹内未完成项加紧邻的跨夹节点（标注分类路径），传递冗余边不进排版", async () => {
  await mount();
  expect(nodeIds()).toEqual(["a", "b", "c", "e", "z"]);
  expect(node("z").className).toContain("is-outside");
  expect(node("z").textContent).toContain("资料库");
  expect(node("a").className).toContain("is-ready".replace("ready", "wait"));
  expect(node("e").className).toContain("is-ready");
  expect(fixture.layouts.at(-1)!.edges.sort()).toEqual(["a>b", "b>c", "z>a"]);
});

test("显示已完成开关：打开后加入已完成节点并重新排版", async () => {
  await mount();
  expect(node("d")).toBeNull();
  const toggle = get("graph-done-toggle");
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  await click(toggle);
  await settle();
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(node("d").className).toContain("is-done");
  expect(fixture.layouts.at(-1)!.ids).toContain("d");
});

test("宽屏横排、窄屏竖排；竖排节点变窄", async () => {
  await mount({ across: true });
  expect(get("task-graph").dataset["direction"]).toBe("across");
  expect(fixture.layouts.at(-1)).toMatchObject({ across: true, width: 184 });
  await mount({ across: false });
  expect(get("task-graph").dataset["direction"]).toBe("down");
  expect(fixture.layouts.at(-1)!.across).toBe(false);
  expect(fixture.layouts.at(-1)!.width).toBeLessThan(184);
});

test("点节点打开同一个详情，跨夹节点也一样；选中节点高亮整条链，其余淡化", async () => {
  await mount({ selectedId: "b" });
  expect(node("b").className).toContain("is-selected");
  expect(node("b").getAttribute("aria-current")).toBe("true");
  expect(node("a").className).not.toContain("is-dim");
  expect(node("c").className).not.toContain("is-dim");
  expect(node("e").className).toContain("is-dim");
  await click(node("z"));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "z" }));
});

test("连线：先点前置再点后续，调用 tasks.dependencies.add 并带 expectedGraphVersion；通知重读", async () => {
  await mount();
  await click(get("graph-connect-toggle"));
  expect(get("graph-connect-banner").textContent).toContain("请先点选前置事项");
  await click(node("e"));
  expect(get("graph-connect-banner").textContent).toContain("「戊」");
  expect(node("e").className).toContain("is-source");
  await click(node("b"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith("tasks.dependencies.add", { beforeId: "e", afterId: "b", expectedGraphVersion: "graph-v1" }, { write: true });
  expect(onChanged).toHaveBeenCalled();
  // 连线继续等下一对，直到退出。
  expect(get("graph-connect-banner").textContent).toContain("请先点选前置事项");
  expect(onOpen).not.toHaveBeenCalled();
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
  expect(fixture.call).not.toHaveBeenCalled();
  await click(edge!);
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith("tasks.dependencies.remove", { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" }, { write: true });
  expect(onChanged).toHaveBeenCalled();
});

test("键盘等价入口：选中节点后用下拉添加前置、后续，逐条移除（同一写入口）", async () => {
  await mount({ selectedId: "b" });
  const keys = get("graph-keys");
  expect(keys.textContent).toContain("已选：乙");
  const choose = async (id: string, value: string) => {
    const select = get<HTMLSelectElement>(id);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  await choose("graph-key-before-select", "e");
  await click(get("graph-key-before-add"));
  expect(fixture.call).toHaveBeenLastCalledWith("tasks.dependencies.add", { beforeId: "e", afterId: "b", expectedGraphVersion: "graph-v1" }, { write: true });
  await choose("graph-key-after-select", "e");
  await click(get("graph-key-after-add"));
  expect(fixture.call).toHaveBeenLastCalledWith("tasks.dependencies.add", { beforeId: "b", afterId: "e", expectedGraphVersion: "graph-v1" }, { write: true });
  // 已有的前置 a 和后续 c 各有一个移除按钮，移除前同样确认。
  const removers = [...keys.querySelectorAll<HTMLButtonElement>('[data-testid="graph-key-remove"]')];
  expect(removers.map((button) => button.getAttribute("aria-label")).sort()).toEqual(["移除与 丙 的依赖", "移除与 甲 的依赖"]);
  await click(removers.find((button) => button.getAttribute("aria-label") === "移除与 甲 的依赖")!);
  await click(get("graph-unlink-confirm"));
  expect(fixture.call).toHaveBeenLastCalledWith("tasks.dependencies.remove", { beforeId: "a", afterId: "b", expectedGraphVersion: "graph-v1" }, { write: true });
});

test("没有选中时键盘面板只提示；只读时没有连线、添加和移除", async () => {
  await mount();
  expect(get("graph-keys").textContent).toContain("选中一个节点");
  await mount({ selectedId: "b", writable: false });
  expect(get("graph-connect-toggle")).toBeNull();
  expect(get("graph-key-before-add")).toBeNull();
  expect(get("graph-key-remove")).toBeNull();
});

test("空文件夹显示空状态而不渲染画布", async () => {
  await mount({ folderId: "empty" });
  expect(get("graph-empty")).not.toBeNull();
  expect(host.querySelector(".react-flow")).toBeNull();
});
