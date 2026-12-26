// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { TaskFolderTree, TaskReachableDependent } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { folderBadgeLabels } from "../src/ui/TaskBadges.js";
import { NextBody } from "../src/ui/NextTaskPage.js";
import { TaskCount, TaskGroup, TaskRow, useTaskRowActions, type RowContext } from "../src/ui/TaskRows.js";
import { baseTask, makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({ dependents: [] as TaskReachableDependent[] }));
vi.mock("@huhu/workbench", () => ({
  useCapability: (capability: string) => ({
    data: capability === "tasks.dependencies.reachable" ? { dependents: fixture.dependents } : undefined,
    isLoading: false,
    error: null,
  }),
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
  this.scrollLeft = options.left ?? 0;
});
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let ctx: RowContext;

const folder = (id: string, path: string[], colorSlot: number): TaskFolderTree["folders"][number] => ({
  id,
  parentId: null,
  name: path.at(-1)!,
  colorSlot,
  icon: null,
  path,
  version: "v1",
  order: 0,
  openCount: 0,
  directOpenCount: 0,
  createdAt: "",
  updatedAt: "",
});

const context = (patch: Partial<RowContext> = {}): RowContext => ({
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
  folderBadges: {
    foldersById: new Map([["work", folder("work", ["工作", "发布"], 3)]]),
    labels: new Map(),
    onOpenFolder: vi.fn(),
  },
  onDelete: vi.fn(),
  onRemoved: vi.fn(),
  onOpenTask: vi.fn(),
  ...patch,
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("hu-swipe-row-delete") ? 96 : this.classList.contains("hu-swipe-row-lead") ? 126 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("hu-swipe-row-scroller") ? 400 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("hu-swipe-row-scroller") ? 400 + 96 + 126 : 0;
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, writable: true, value: scrollTo });
  scrollTo.mockClear();
  installFakeAnimate();
  fixture.dependents = [];
  ctx = context();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (node: ReactNode) => act(() => root.render(<MotionProvider preference="full">{node}</MotionProvider>));
const rowOf = (id: string) => host.querySelector<HTMLElement>(`[data-task-id="${id}"]`)!;
const circle = (id: string) => rowOf(id).querySelector<HTMLButtonElement>('[data-testid="task-status"]')!;
const title = (id: string) => rowOf(id).querySelector<HTMLButtonElement>('[data-testid="task-open"]')!;
const scroller = (id: string) =>
  rowOf(id).closest(".hu-swipe-row")!.querySelector<HTMLElement>(".hu-swipe-row-scroller")!;
const touch = (id: string, type: string) =>
  act(
    () =>
      void scroller(id).dispatchEvent(
        Object.assign(new Event(type, { bubbles: true }), { changedTouches: [{ identifier: 1 }] }),
      ),
  );
const scrollTo_ = (id: string, left: number) =>
  act(() => {
    scroller(id).scrollLeft = left;
    scroller(id).dispatchEvent(new Event("scroll"));
  });

test("圆圈和标题是两个独立命中目标：圆圈只切换状态，标题只打开详情", async () => {
  const done = makeTask("t2", { title: "已发布", status: "completed", completedAt: "2026-12-02T00:00:00Z" });
  await mount([baseTask, done].map((task) => <TaskRow key={task.id} task={task} ctx={ctx} />));
  expect(circle("t1").getAttribute("aria-label")).toBe("完成 写发布说明");
  expect(circle("t2").getAttribute("aria-label")).toBe("重新打开 已发布");
  expect(rowOf("t1").querySelectorAll('[data-testid="task-status"]')).toHaveLength(1);
  expect(circle("t1").contains(title("t1"))).toBe(false);

  await act(async () => circle("t1").click());
  await act(async () => circle("t2").click());
  expect(ctx.onStatus).toHaveBeenNthCalledWith(1, baseTask, "completed");
  expect(ctx.onStatus).toHaveBeenNthCalledWith(2, done, "open");
  expect(ctx.onOpen).not.toHaveBeenCalled();

  await act(async () => title("t1").click());
  expect(ctx.onOpen).toHaveBeenCalledExactlyOnceWith(baseTask);
  expect(ctx.onStatus).toHaveBeenCalledTimes(2);
});

test("只读和写入中的圆圈仍可聚焦，激活时不提交", async () => {
  ctx = context({ pending: (task) => task.id === "p1" });
  await mount(
    [makeTask("r1", { readOnly: true }), makeTask("p1")].map((task) => <TaskRow key={task.id} task={task} ctx={ctx} />),
  );
  for (const id of ["r1", "p1"]) {
    const button = circle(id);
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await act(async () => button.click());
  }
  expect(ctx.onStatus).not.toHaveBeenCalled();
});

test("完成预览期间圆圈显示为已勾选，名称变为「撤销完成」，再次点击回到未完成", async () => {
  ctx = context({ preview: () => "completed" });
  await mount(<TaskRow task={baseTask} ctx={ctx} />);
  expect(circle("t1").dataset.status).toBe("completed");
  expect(circle("t1").getAttribute("aria-label")).toBe("撤销完成 写发布说明");
  await act(async () => circle("t1").click());
  expect(ctx.onStatus).toHaveBeenCalledWith(baseTask, "open");
});

test("读入历史完成项和打开预览详情不重播勾选，新的完成正常描勾", async () => {
  await mount(<TaskRow task={{ ...baseTask, status: "completed" }} ctx={ctx} />);
  expect(circle("t1").hasAttribute("data-resting")).toBe(true);
  await mount(<TaskRow task={baseTask} ctx={ctx} />);
  await mount(<TaskRow task={baseTask} ctx={{ ...ctx, preview: () => "completed" }} />);
  expect(circle("t1").hasAttribute("data-resting")).toBe(false);
  const undo = rowOf("t1").querySelector<HTMLButtonElement>('[data-testid="task-undo"]')!;
  undo.focus();
  await act(async () => undo.click());
  expect(document.activeElement).toBe(circle("t1"));
  expect(ctx.onStatus).toHaveBeenCalledExactlyOnceWith(baseTask, "open");
  expect(ctx.onOpen).not.toHaveBeenCalled();
});

test("次行：分类路径可点进文件夹，逾期用危险色，等待前置、解锁数与 Agent 状态各自成段", async () => {
  ctx = context({ summary: () => ({ state: "queued", occupied: false, occupiedByOtherInput: false }) as never });
  const task = makeTask("t3", {
    type: "agent",
    folderId: "work",
    folderPath: ["工作", "发布"],
    due: "2026-12-01",
    effectiveDue: "2026-12-01",
    unlocksCount: 2,
  });
  await mount(<TaskRow task={task} ctx={ctx} />);
  const meta = rowOf("t3").querySelector(".tasks-row-meta")!;
  const badge = meta.querySelector<HTMLButtonElement>('[data-testid="task-path"]')!;
  expect(badge.textContent).toBe("发布");
  expect(badge.getAttribute("aria-label")).toBe("定位分类 工作 / 发布");
  expect(badge.hasAttribute("style")).toBe(false);
  expect(badge.querySelector<HTMLElement>('[aria-hidden="true"]')?.style.getPropertyValue("--tasks-chip-dot")).toBe(
    "var(--tag-4)",
  );
  expect(meta.querySelector(".tasks-piece.is-danger")?.textContent).toBe("昨天");
  expect(meta.textContent).toContain("解锁 2 项");
  expect(meta.querySelector('[data-testid="task-agent-mark"]')?.textContent).toBe("待派发");
  await act(async () => meta.querySelector<HTMLButtonElement>('[data-testid="task-path"]')!.click());
  expect(ctx.folderBadges.onOpenFolder).toHaveBeenCalledWith("work");
});

test("同名分类取最短路径后缀，普通标签规范化后使用相同色号", async () => {
  const a = folder("a", ["A", "项目", "发布"], 0);
  const b = folder("b", ["B", "项目", "发布"], 8);
  const c = folder("c", ["C", "文档", "发布"], 3);
  const foldersById = new Map([a, b, c].map((entry) => [entry.id, entry]));
  const tasks = [
    makeTask("first", { folderId: a.id, tags: ["## Cafe\u0301", "Café", "QA", "qa"] }),
    makeTask("second", { folderId: b.id, tags: ["Café"] }),
    makeTask("third", { folderId: c.id }),
    makeTask("root", { folderId: null }),
  ];
  const labels = folderBadgeLabels(tasks, foldersById);
  expect([...labels.values()]).toEqual(["A / 项目 / 发布", "B / 项目 / 发布", "文档 / 发布"]);
  const toggle = vi.fn();
  ctx = context({
    folderBadges: { foldersById, labels, onOpenFolder: vi.fn() },
    selection: { selected: new Set(), eligible: new Set(["first"]), toggle },
  });
  await mount(tasks.map((task) => <TaskRow key={task.id} task={task} ctx={ctx} />));
  const badge = (id: string) => rowOf(id).querySelector<HTMLButtonElement>('[data-testid="task-path"]')!;
  const tags = (id: string) => [...rowOf(id).querySelectorAll<HTMLElement>('[data-testid="task-tag-badge"]')];
  expect(badge("first").textContent).toBe("A / 项目 / 发布");
  expect(badge("second").dataset["colorSlot"]).toBe("8");
  expect(badge("second").hasAttribute("style")).toBe(false);
  expect(
    badge("second")
      .querySelector<HTMLElement>('[aria-hidden="true"]')
      ?.style.getPropertyValue("--tasks-folder-ink-dark"),
  ).toBe("hsl(24 59% 73%)");
  expect(badge("root").textContent).toBe("未分类");
  expect(badge("root").hasAttribute("data-color-slot")).toBe(false);
  expect(tags("first").map((tag) => tag.textContent)).toEqual(["#Café", "#QA", "#qa"]);
  expect(tags("first")[0]?.dataset["colorSlot"]).toBe(tags("second")[0]?.dataset["colorSlot"]);

  await act(async () => {
    badge("first").focus();
    badge("first").click();
    title("first").click();
  });
  expect(document.activeElement).toBe(badge("first"));
  expect(ctx.folderBadges.onOpenFolder).toHaveBeenCalledExactlyOnceWith(a.id);
  expect(ctx.onOpen).toHaveBeenCalledExactlyOnceWith(tasks[0]);
  expect(toggle).not.toHaveBeenCalled();
  expect(ctx.onStatus).not.toHaveBeenCalled();
});

test("后续展开：先列 8 项，其余折成「还有 N 项」，展开点击打开对应后续", async () => {
  fixture.dependents = Array.from(
    { length: 10 },
    (_, index) =>
      ({
        id: `n${index}`,
        title: `后续${index}`,
        reasons: ["完成后可做"],
        unlocksOnCompletion: true,
      }) as unknown as TaskReachableDependent,
  );
  ctx = context({ hasFollowing: () => true });
  await mount(<TaskRow task={baseTask} ctx={ctx} showChain />);
  const toggle = rowOf("t1").querySelector<HTMLButtonElement>('[data-testid="task-chain-toggle"]')!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const lines = () => host.querySelectorAll(".tasks-chain-line");
  expect(lines()).toHaveLength(8);
  const more = host.querySelector<HTMLButtonElement>(".tasks-chain > button")!;
  expect(more.textContent).toBe("还有 2 项");
  await act(async () => more.click());
  expect(lines()).toHaveLength(10);
  await act(async () => lines()[0]!.querySelector("button")!.click());
  expect(ctx.onOpenTask).toHaveBeenCalledWith("n0");
});

test("接下来打开、切换与关闭详情时，只重算选中项所在批次，跨批后续同步选中", async () => {
  const tasks = Array.from({ length: 65 }, (_, index) => makeTask(`next-${index}`));
  const sections = [{ group: "none" as const, tasks }];
  const pending = vi.fn((_task: (typeof tasks)[number]) => false);
  const checkedRows = () => pending.mock.calls.map(([task]) => task.id);
  const data = context({ pending, hasFollowing: ({ id }) => id === "next-24" });
  const fresh = new Set<string>();
  const folds = { isCollapsed: () => false, toggle: vi.fn() };
  const status = { loading: false, error: null, retry: vi.fn() };
  const onClearFilter = vi.fn();
  const render = (selectedId: string | null) =>
    mount(
      <NextBody
        sections={sections}
        counts={new Map([["none" as const, tasks.length]])}
        data={data}
        selectedId={selectedId}
        fresh={fresh}
        folds={folds}
        filtered={false}
        status={status}
        onClearFilter={onClearFilter}
      />,
    );
  fixture.dependents = [{ id: "next-64", title: "next-64", reasons: ["完成后可做"], unlocksOnCompletion: true }];

  await render(null);
  expect(pending).toHaveBeenCalledTimes(65);
  const middle = title("next-24");
  await act(async () =>
    rowOf("next-24").querySelector<HTMLButtonElement>('[data-testid="task-chain-toggle"]')!.click(),
  );
  const chainLine = host.querySelector(".tasks-chain-line")!;

  pending.mockClear();
  await render("next-0");
  expect(checkedRows()).toEqual(["next-0", "next-1"]);
  expect(title("next-0").getAttribute("aria-current")).toBe("true");

  pending.mockClear();
  await render("next-64");
  expect(checkedRows()).toEqual(["next-0", "next-1", "next-64"]);
  expect(title("next-0").hasAttribute("aria-current")).toBe(false);
  expect(title("next-64").getAttribute("aria-current")).toBe("true");
  expect(chainLine.classList.contains("selected")).toBe(true);

  pending.mockClear();
  await render(null);
  expect(checkedRows()).toEqual(["next-64"]);
  expect(title("next-64").hasAttribute("aria-current")).toBe(false);
  expect(chainLine.classList.contains("selected")).toBe(false);
  expect(title("next-24")).toBe(middle);
});

test("链式行显示简短状态和日期，保留完整前置原因", async () => {
  fixture.dependents = [
    { id: "preview", title: "生成预览", reasons: ["完成后可做"], unlocksOnCompletion: true },
    { id: "publish", title: "发布预览", reasons: ["另需前置「生成预览」（preview）"], unlocksOnCompletion: false },
    { id: "close", title: "收尾", reasons: ["另需前置「跨分类复核」（outside）"], unlocksOnCompletion: false },
  ];
  const publish = makeTask("publish", { due: "2026-12-05" });
  ctx = context({ hasFollowing: () => true, taskById: (id) => (id === publish.id ? publish : undefined) });
  await mount(<TaskRow task={baseTask} ctx={ctx} showChain />);
  await act(async () => rowOf("t1").querySelector<HTMLButtonElement>('[data-testid="task-chain-toggle"]')!.click());
  const labels = [...host.querySelectorAll(".tasks-chain-line small")];
  expect(labels.map((label) => label.textContent)).toEqual(["完成后可做", "12月5日", "另需 1 项"]);
  expect(labels[2]?.getAttribute("title")).toBe("另需前置「跨分类复核」");
});

test("触屏右滑超过 90px 走完成，不足不触发；没有触摸的滚动（鼠标拖拽）不触发", async () => {
  await mount(<TaskRow task={baseTask} ctx={ctx} />);
  expect(scroller("t1").scrollLeft).toBe(126);
  // 没有 touchstart：鼠标拖拽改变滚动位置也不会提交。
  scrollTo_("t1", 126 - 120);
  touch("t1", "touchend");
  expect(ctx.onStatus).not.toHaveBeenCalled();
  scrollTo_("t1", 126);
  touch("t1", "touchstart");
  scrollTo_("t1", 126 - 60);
  touch("t1", "touchend");
  expect(ctx.onStatus).not.toHaveBeenCalled();
  touch("t1", "touchstart");
  scrollTo_("t1", 126 - 100);
  touch("t1", "touchend");
  expect(ctx.onStatus).toHaveBeenCalledExactlyOnceWith(baseTask, "completed");
});

test("已完成、只读或正在写入的行没有右滑完成，只留删除", async () => {
  ctx = context({ pending: (task) => task.id === "p1" });
  await mount(
    [
      makeTask("d1", { status: "completed", completedAt: "2026-12-02T00:00:00Z" }),
      makeTask("r1", { readOnly: true }),
      makeTask("p1"),
    ].map((task) => <TaskRow key={task.id} task={task} ctx={ctx} />),
  );
  for (const id of ["d1", "r1", "p1"])
    expect(rowOf(id).closest(".hu-swipe-row")?.querySelector(".hu-swipe-row-lead")).toBeNull();
});

test("左滑只揭示删除，删除经 onDelete 交给系统删除对话框", async () => {
  await mount(<TaskRow task={baseTask} ctx={ctx} />);
  const wrap = rowOf("t1").closest(".hu-swipe-row")!;
  const remove = wrap.querySelector<HTMLButtonElement>(".hu-swipe-row-delete")!;
  expect(remove).not.toBeNull();
  await act(async () => remove.click());
  expect(ctx.onDelete).toHaveBeenCalledOnce();
  expect(vi.mocked(ctx.onDelete).mock.calls[0]?.[0]).toBe(baseTask);
  expect(ctx.onStatus).not.toHaveBeenCalled();
});

test("计数只在数量改变时入场，切换格式不重播，撤销回到原数也更新", async () => {
  await mount(<TaskCount count={3} />);
  const changed = () => host.querySelector("[data-changed]");
  expect(changed()).toBeNull();
  await mount(<TaskCount count={2} />);
  const decreased = changed();
  expect(decreased?.textContent).toBe("2");
  await mount(<TaskCount count={2} grouped />);
  expect(changed()).toBe(decreased);
  expect(changed()?.textContent).toBe("2 项");
  await mount(<TaskCount count={3} grouped />);
  expect(changed()).not.toBe(decreased);
  expect(changed()?.textContent).toBe("3 项");
});

test("分组标题整行可折叠并显示条数", async () => {
  const toggle = vi.fn();
  await mount(
    <TaskGroup id="today" label="今天" count={3} collapsed={false} onToggle={toggle} tone="warn">
      <p>内容</p>
    </TaskGroup>,
  );
  const button = host.querySelector<HTMLButtonElement>(".tasks-group-title button")!;
  expect(button.textContent).toContain("今天");
  expect(button.textContent).toContain("3 项");
  expect(button.getAttribute("aria-expanded")).toBe("true");
  await act(async () => button.click());
  expect(toggle).toHaveBeenCalledOnce();
  await mount(
    <TaskGroup id="today" label="今天" count={3} collapsed onToggle={toggle}>
      <p>内容</p>
    </TaskGroup>,
  );
  expect(host.querySelector<HTMLElement>(".tasks-groupbox")!.hidden).toBe(true);
  expect(host.querySelector(".tasks-group-title button")?.getAttribute("aria-expanded")).toBe("false");
});

test("长分组末行保留原生焦点，详情与批量选中分别更新行状态", async () => {
  const tasks = Array.from({ length: 34 }, (_, index) => makeTask(`row-${index}`));
  const last = tasks[33]!;
  const renderGroup = (context: RowContext) =>
    mount(
      <TaskGroup id="long" label="任务" count={tasks.length} collapsed={false} onToggle={vi.fn()}>
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} ctx={context} />
        ))}
      </TaskGroup>,
    );

  await renderGroup(ctx);
  const button = title(last.id);
  const shell = button.closest("[data-swipe-variant]")!;
  button.focus();
  await act(async () => button.click());
  expect(ctx.onOpen).toHaveBeenCalledExactlyOnceWith(last);

  await renderGroup({ ...ctx, selectedId: last.id });
  expect(title(last.id)).toBe(button);
  expect(document.activeElement).toBe(button);
  expect(button.getAttribute("aria-current")).toBe("true");
  expect(shell.hasAttribute("data-selected")).toBe(true);

  const toggle = vi.fn();
  await renderGroup({ ...ctx, selection: { eligible: new Set([last.id]), selected: new Set([last.id]), toggle } });
  const checkbox = rowOf(last.id).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  expect(checkbox.checked).toBe(true);
  expect(button.hasAttribute("aria-current")).toBe(false);
  expect(shell.hasAttribute("data-selected")).toBe(true);
  await act(async () => checkbox.click());
  expect(toggle).toHaveBeenCalledExactlyOnceWith(last);

  await renderGroup(ctx);
  expect(shell.hasAttribute("data-selected")).toBe(false);
});

test("行呈现参数不变时，动作仍使用最新提交的处理器", async () => {
  function StableRow({ state }: { state: RowContext }) {
    const { onOpenFolder, ...actions } = useTaskRowActions({
      ...state,
      onOpenFolder: state.folderBadges.onOpenFolder,
      onPick: vi.fn(),
    });
    return (
      <TaskRow task={baseTask} ctx={{ ...state, ...actions, folderBadges: { ...state.folderBadges, onOpenFolder } }} />
    );
  }

  await mount(<StableRow state={ctx} />);
  const button = title(baseTask.id);
  const path = rowOf(baseTask.id).querySelector<HTMLButtonElement>('[data-testid="task-path"]')!;
  const onOpen = vi.fn();
  const onOpenFolder = vi.fn();
  await mount(<StableRow state={{ ...ctx, onOpen, folderBadges: { ...ctx.folderBadges, onOpenFolder } }} />);
  expect(title(baseTask.id)).toBe(button);
  await act(async () => {
    button.click();
    path.click();
  });
  expect(onOpen).toHaveBeenCalledExactlyOnceWith(baseTask);
  expect(onOpenFolder).toHaveBeenCalledExactlyOnceWith(baseTask.folderId);
  expect(ctx.onOpen).not.toHaveBeenCalled();
  expect(ctx.folderBadges.onOpenFolder).not.toHaveBeenCalled();
});
