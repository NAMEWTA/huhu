// @vitest-environment jsdom
import { appearanceController, MOTION_TOKENS } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppShell, ContributionRegistry, createUiStore, EngineProvider, registerModuleLeaveGuard, type AppShellProps, type ModuleContribution, type ModuleProps } from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

interface FakeAnimation {
  target: Element;
  options: KeyframeAnimationOptions;
  state: "running" | "finished" | "cancelled";
  finish(): void;
  cancel(): void;
}

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];
let ui: ReturnType<typeof createUiStore>;
let registry: ContributionRegistry;

function Counter({ id }: ModuleProps & { id: string }) {
  const [count, setCount] = useState(0);
  return (
    <section data-testid={`module-${id}`}>
      <h1>{id}</h1>
      <input aria-label={`${id} 输入`} />
      <button type="button" data-testid={`count-${id}`} onClick={() => setCount(count + 1)}>
        {count}
      </button>
    </section>
  );
}
const module = (id: string, title: string, order: number, group: ModuleContribution["group"] = "primary"): ModuleContribution => ({
  id,
  plugin: "kernel",
  title,
  group,
  order,
  icon: <i data-icon={id} />,
  component: (props: ModuleProps) => <Counter id={id} {...props} />,
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  animations = [];
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    writable: true,
    value(this: Element, _frames: Keyframe[], options: KeyframeAnimationOptions) {
      let settle!: (ok: boolean) => void;
      const finished = new Promise<unknown>((resolve, reject) => (settle = (ok) => (ok ? resolve(undefined) : reject(new DOMException("cancelled", "AbortError")))));
      finished.catch(() => undefined);
      const animation: FakeAnimation & { finished: Promise<unknown> } = {
        target: this,
        options,
        state: "running",
        finished,
        finish() {
          if (animation.state !== "running") return;
          animation.state = "finished";
          settle(true);
        },
        cancel() {
          if (animation.state !== "running") return;
          animation.state = "cancelled";
          settle(false);
        },
      };
      animations.push(animation);
      return animation;
    },
  });
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  registry = new ContributionRegistry();
  registry.register({ modules: [module("home", "首页", 1), module("inbox", "收件箱", 2), module("mail", "邮件", 3), module("notes", "知识库", 4), module("settings", "设置", 9, "system")] });
  ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.unstubAllGlobals();
});

const mount = ({ vaultId, ...props }: Partial<Pick<AppShellProps, "engineState" | "onOpenTour">> & { vaultId?: string } = {}) =>
  act(async () => {
    const shell = (
      <AppShell
        registry={registry}
        ui={ui}
        vaultName="田野手记"
        engineState="ready"
        search={
          <button type="button" data-testid="search-slot">
            搜索
          </button>
        }
        {...props}
      />
    );
    root.render(vaultId ? <EngineProvider endpoint={{ baseUrl: "http://terminal-tabs.test", vaultId, host: { kind: "desktop", token: "fixture" } }}>{shell}</EngineProvider> : shell);
  });
const surface = () => host.querySelector<HTMLElement>(".shell-page-surface")!;
const panes = () => Object.fromEntries([...surface().querySelectorAll<HTMLElement>("[data-pane]")].map((pane) => [pane.dataset.pane, pane.dataset.layer]));
const rail = (title: string) => host.querySelector<HTMLButtonElement>(`[data-shell-rail-item][aria-label="${title}"]`)!;
const tab = (title: string) => [...host.querySelectorAll<HTMLElement>('[data-testid="workbench-tabs"] [role="tab"]')].find((element) => element.textContent?.includes(title))!;
const settle = () => act(async () => animations.filter((animation) => animation.state === "running").forEach((animation) => animation.finish()));
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const inboxInput = () => host.querySelector<HTMLInputElement>('input[aria-label="inbox 输入"]');
const box = (element: Element, rect: { left: number; top: number; width: number; height: number }) => {
  element.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) });
};
const drawer = () => document.querySelector<HTMLDialogElement>('[data-testid="workbench-drawer"]');

test("功能栏相邻项移动底片，跨组在目标处出现，减少动效时不启动新动画", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private notify: () => void;
      constructor(notify: () => void) {
        this.notify = notify;
      }
      observe(node: Element) {
        if (node.matches(".hu-rail-scroll, .hu-rail-bottom")) this.notify();
      }
      disconnect() {}
      unobserve() {}
    },
  );
  const appearance = appearanceController();
  const original = appearance.get();
  try {
    await act(() => appearance.set({ ...original, motion: "standard" }));
    await mount();
    for (const title of ["首页", "收件箱", "设置"]) {
      Object.defineProperty(rail(title), "offsetHeight", { value: 28 });
    }
    const marks = () => animations.filter(({ target }) => target.classList.contains("shell-rail-mark"));
    await click(rail("收件箱"));
    expect(marks().map(({ options }) => options.duration)).toEqual([MOTION_TOKENS.move]);
    await click(rail("设置"));
    expect(marks()[0]?.state).toBe("cancelled");
    expect(marks()[1]?.options.duration).toBe(MOTION_TOKENS.enter);
    expect(marks()[1]?.target.parentElement?.classList.contains("hu-rail-bottom")).toBe(true);
    await act(() => appearance.set({ ...original, motion: "reduced" }));
    await click(rail("首页"));
    expect(marks()).toHaveLength(2);
    expect(marks()[1]?.state).toBe("cancelled");
  } finally {
    await act(() => appearance.set(original));
  }
});

test("邮件提示随真实未读数增减，抽屉和功能栏使用相同的名称和数量", async () => {
  let unread: number | null = null;
  registry.register({ modules: [{ ...module("mail", "邮件", 3), badge: () => unread }] });
  await mount();
  const mail = rail("邮件");
  expect(mail.querySelector(".shell-rail-dot")).toBeNull();
  unread = 4;
  await mount();
  expect(mail.getAttribute("aria-description")).toBe("4 封未读");
  expect(mail.querySelector(".shell-rail-dot")).not.toBeNull();
  await click(host.querySelector('[data-testid="workbench-nav-button"]')!);
  expect(drawer()!.querySelector('[data-testid="drawer-module-mail"]')?.textContent).toContain("4 封未读");
  unread = 0;
  await mount();
  expect(mail.hasAttribute("aria-description")).toBe(false);
  expect(mail.querySelector(".shell-rail-dot")).toBeNull();
  expect(drawer()!.querySelector('[data-testid="drawer-module-mail"]')?.textContent).toBe("邮件");
});

test("工作台动效设置即时更新根属性和真实模块转场", async () => {
  const appearance = appearanceController();
  const original = appearance.get();
  try {
    await act(() => appearance.set({ ...original, motion: "system" }));
    await mount();
    expect(document.documentElement.dataset.motion).toBe("full");

    await act(() => appearance.set({ ...original, motion: "reduced" }));
    expect(document.documentElement.dataset.motion).toBe("reduced");
    await click(rail("收件箱"));
    expect(panes()).toEqual({ home: "hidden", inbox: "active" });
    expect(animations).toEqual([]);

    await act(() => appearance.set({ ...original, motion: "standard" }));
    expect(document.documentElement.dataset.motion).toBe("full");
    await click(tab("首页"));
    expect(panes()).toEqual({ home: "active", inbox: "leaving" });
    expect(animations.map((animation) => animation.options.duration)).toEqual([200, 200]);
    await settle();
  } finally {
    await act(() => appearance.set(original));
  }
});

test("03 顶部标签切换：同级交叉渐变采用共享缓动，离场视图 inert 且不截留焦点", async () => {
  await mount();
  await click(rail("收件箱"));
  await settle();
  expect(panes()).toEqual({ home: "hidden", inbox: "active" });
  animations.length = 0;

  host.querySelector<HTMLInputElement>('input[aria-label="inbox 输入"]')!.focus();
  await click(tab("首页"));
  expect(ui.getState()).toMatchObject({ activeModule: "home", navigationOrigin: null });
  expect(surface().dataset.transition).toBe("peer");
  expect(panes()).toEqual({ home: "active", inbox: "leaving" });
  expect(animations.map((animation) => [(animation.target as HTMLElement).dataset.pane, animation.options.duration, animation.options.easing])).toEqual([
    ["inbox", MOTION_TOKENS.peer, MOTION_TOKENS.easeOut],
    ["home", MOTION_TOKENS.peer, MOTION_TOKENS.easeOut],
  ]);
  expect(surface().querySelector('[data-pane="inbox"]')!.hasAttribute("inert")).toBe(true);
  expect(host.querySelector('[data-testid="workbench-tabs"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="window-titlebar"]')).not.toBeNull();
  await settle();
  expect(panes()).toEqual({ home: "active", inbox: "hidden" });
  expect(surface().querySelector('[data-pane="inbox"][hidden][inert]')).not.toBeNull();
});

test("连续切三次：只有最终目标可见、可获得焦点，旧动画被取消", async () => {
  await mount();
  await click(rail("收件箱"));
  await click(rail("邮件"));
  await settle();
  await click(tab("收件箱"));
  await click(tab("首页"));
  await click(tab("邮件"));
  expect(ui.getState().activeModule).toBe("mail");
  expect(Object.entries(panes()).filter(([, layer]) => layer === "active")).toEqual([["mail", "active"]]);
  expect(animations.filter((animation) => animation.state === "cancelled").length).toBeGreaterThan(0);
  await settle();
  expect(panes()).toEqual({ home: "hidden", mail: "active", inbox: "hidden" });
  await act(async () => host.querySelector<HTMLInputElement>('input[aria-label="mail 输入"]')!.focus());
  expect(document.activeElement).toBe(host.querySelector('input[aria-label="mail 输入"]'));
  expect(surface().querySelectorAll("[inert]")).toHaveLength(2);
  expect(surface().querySelector('[data-pane="inbox"][hidden][inert]')).not.toBeNull();
});

test("工作台首次访问才挂载，切回复用，关闭标签与切换 Vault 释放", async () => {
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  ui = createUiStore({ activeModule: "mail", openTabs: ["mail", "home"] });
  const home = () => host.querySelector<HTMLElement>('[data-testid="module-home"]');
  await mount({ vaultId: "old-vault" });
  expect(home()).toBeNull();
  await click(tab("首页"));
  await settle();
  const original = home()!;
  const counter = original.querySelector("button")!;
  await click(counter);

  await click(tab("邮件"));
  await settle();
  expect(original.closest("[data-pane]")?.matches('[data-layer="hidden"][hidden][inert]')).toBe(true);
  await click(tab("首页"));
  await settle();
  expect(home()).toBe(original);
  expect(counter.textContent).toBe("1");
  expect(document.activeElement).toBe(tab("首页"));

  await click(tab("邮件"));
  await click(host.querySelector('button[aria-label="关闭首页标签"]')!);
  expect(panes().home).toBe("leaving");
  await settle();
  expect(original.isConnected).toBe(false);
  expect(home()).toBeNull();

  await click(rail("首页"));
  await settle();
  const reopened = home()!;
  expect(reopened).not.toBe(original);
  await click(tab("邮件"));
  await settle();
  await mount({ vaultId: "new-vault" });
  expect(reopened.isConnected).toBe(false);
  expect(home()).toBeNull();
});

test("收件箱仅在首次访问时挂载，切回保留组件状态、选择范围、滚动位置和焦点", async () => {
  ui = createUiStore({ activeModule: "home", openTabs: ["home", "inbox"] });
  await mount();
  expect(inboxInput()).toBeNull();
  await click(tab("收件箱"));
  await settle();
  const input = inboxInput()!;
  const list = input.closest<HTMLElement>("section")!;
  const count = list.querySelector("button")!;
  await click(count);
  await act(() => input.focus());
  input.value = "查找收件";
  input.setSelectionRange(1, 3);
  list.scrollTop = 240;

  await act(async () => void ui.getState().openModule("mail"));
  await settle();
  expect(input.closest("[data-pane]")?.matches('[data-layer="hidden"][hidden][inert]')).toBe(true);
  expect(inboxInput()).toBe(input);

  // JSDOM does not implement native tab exclusion or blur for inert elements.
  await act(() => input.blur());
  const focus = vi.spyOn(input, "focus");
  await act(async () => void ui.getState().openModule("inbox"));
  await settle();
  expect(inboxInput()).toBe(input);
  expect(count.textContent).toBe("1");
  expect(input.value).toBe("查找收件");
  expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3]);
  expect(list.scrollTop).toBe(240);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(document.activeElement).toBe(input);

  await click(tab("首页"));
  await settle();
  await click(tab("收件箱"));
  await settle();
  expect(document.activeElement).toBe(tab("收件箱"));
});

test("任务首次访问后保持挂载，切回只显示原组件，关闭标签才释放", async () => {
  registry.register({ modules: [module("tasks", "任务", 5)] });
  ui = createUiStore({ activeModule: "home", openTabs: ["home", "tasks"] });
  await mount();
  const tasksInput = () => host.querySelector<HTMLInputElement>('input[aria-label="tasks 输入"]');
  expect(tasksInput()).toBeNull();
  await click(tab("任务"));
  await settle();
  const input = tasksInput()!;
  input.value = "筛选";

  await click(tab("首页"));
  await settle();
  expect(input.closest("[data-pane]")?.matches('[data-layer="hidden"][hidden][inert]')).toBe(true);
  await click(tab("任务"));
  await settle();
  expect(tasksInput()).toBe(input);
  expect(input.value).toBe("筛选");

  await click(tab("首页"));
  await settle();
  await click(host.querySelector('button[aria-label="关闭任务标签"]')!);
  await settle();
  expect(tasksInput()).toBeNull();
});

test.each([false, true])("关闭收件箱立即释放组件（动画尚未结束：%s）", async (closeWhileLeaving) => {
  await mount();
  await click(rail("收件箱"));
  await settle();
  const original = inboxInput()!;
  original.value = "draft";
  await click(tab("首页"));
  if (!closeWhileLeaving) await settle();
  expect(panes().inbox).toBe(closeWhileLeaving ? "leaving" : "hidden");

  await click(host.querySelector('button[aria-label="关闭收件箱标签"]')!);
  expect(ui.getState().openTabs).not.toContain("inbox");
  expect(inboxInput()).toBeNull();
  expect(original.isConnected).toBe(false);
  await settle();
  expect(panes().inbox).toBeUndefined();

  await click(rail("收件箱"));
  await settle();
  expect(inboxInput()).not.toBe(original);
  expect(inboxInput()?.value).toBe("");
});

test("切换 Vault 或引擎离开就绪状态立即释放已保留的收件箱", async () => {
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  await mount({ vaultId: "old-vault" });
  await click(rail("收件箱"));
  await settle();
  const original = inboxInput()!;
  original.value = "old-vault";
  await click(tab("首页"));
  await settle();

  await mount({ vaultId: "new-vault" });
  expect(original.isConnected).toBe(false);
  expect(inboxInput()).toBeNull();
  expect(surface().dataset.transition).toBeUndefined();

  await click(tab("收件箱"));
  await settle();
  const current = inboxInput()!;
  expect(current.value).toBe("");
  await mount({ vaultId: "new-vault", engineState: "stopped" });
  expect(current.isConnected).toBe(false);
  expect(inboxInput()).toBeNull();
});

test("侧栏拖动预览与保存分开，捕获中断或进入窄屏不保存", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (query: string) => (query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false })));
  registry.register({
    modules: [{ ...module("settings", "设置", 9, "system"), nav: "shell" }],
    settingsPages: [{ id: "appearance", plugin: "kernel", title: "外观", order: 1, icon: null, component: () => null }],
  });
  ui.setState({ activeModule: "settings", sidebarWidth: 240 });
  const setWidth = vi.fn(ui.getState().setSidebarWidth);
  ui.setState({ setSidebarWidth: setWidth });
  await mount();

  const separator = host.querySelector<HTMLDivElement>('[role="separator"][aria-label="调整导航栏宽度"]')!;
  const related = () => document.getElementById(separator.getAttribute("aria-controls")!);
  const pointer = (type: string, id: number, x: number) =>
    act(() => {
      const event = new MouseEvent(type, { button: 0, bubbles: true, cancelable: true, clientX: x });
      Object.assign(event, { pointerId: id, isPrimary: true });
      separator.dispatchEvent(event);
    });

  expect(related()?.getAttribute("aria-label")).toBe("模块侧栏");
  await pointer("pointerdown", 1, 100);
  expect(document.activeElement).toBe(separator);
  expect(separator.hasAttribute("data-resizing")).toBe(true);
  await pointer("pointermove", 1, 135);
  expect(separator.getAttribute("aria-valuenow")).toBe("275");
  expect(related()?.style.width).toBe("275px");
  expect(setWidth).not.toHaveBeenCalled();
  await pointer("lostpointercapture", 2, 150);
  expect(separator.hasAttribute("data-resizing")).toBe(true);
  await pointer("pointercancel", 1, 135);
  expect(separator.getAttribute("aria-valuenow")).toBe("240");
  expect(separator.hasAttribute("data-resizing")).toBe(false);
  expect(setWidth).not.toHaveBeenCalled();

  await pointer("pointerdown", 3, 100);
  await pointer("pointermove", 3, 140);
  await pointer("lostpointercapture", 3, 140);
  await pointer("pointermove", 3, 150);
  expect(separator.getAttribute("aria-valuenow")).toBe("240");
  expect(setWidth).not.toHaveBeenCalled();

  await pointer("pointerdown", 4, 100);
  await pointer("pointermove", 4, 142);
  await pointer("pointerup", 4, 142);
  await pointer("lostpointercapture", 4, 142);
  expect(setWidth).toHaveBeenCalledExactlyOnceWith(282);
  await act(() => separator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })));
  expect(setWidth.mock.calls).toEqual([[282], [270]]);
  expect(document.activeElement).toBe(separator);

  await pointer("pointerdown", 5, 100);
  await pointer("pointermove", 5, 140);
  await act(() => {
    media.matches = true;
    media.dispatchEvent(new Event("change"));
  });
  expect(separator.isConnected).toBe(false);
  expect(document.activeElement).toBe(host.querySelector('[data-testid="section-nav-button"]'));
  expect(setWidth.mock.calls).toEqual([[282], [270]]);
});

test("04 功能栏图标：以按钮实际中心相对工作区的坐标展开，每个图标起点不同；同模块再点只切换侧栏", async () => {
  await mount();
  box(surface(), { left: 56, top: 80, width: 900, height: 600 });
  box(rail("邮件"), { left: 10, top: 300, width: 36, height: 36 });
  await click(rail("邮件"));
  expect(ui.getState().navigationOrigin).toEqual({ x: 28, y: 318 });
  expect(surface().dataset.transition).toBe("zoom");
  expect(surface().querySelector<HTMLElement>('[data-pane="mail"]')!.style.transformOrigin).toBe("-28px 238px");
  expect(animations.map((animation) => animation.options.duration)).toEqual([MOTION_TOKENS.move, MOTION_TOKENS.move]);
  await settle();

  box(rail("收件箱"), { left: 10, top: 200, width: 36, height: 36 });
  await click(rail("收件箱"));
  expect(surface().querySelector<HTMLElement>('[data-pane="inbox"]')!.style.transformOrigin).toBe("-28px 138px");
  await settle();

  const collapsed = ui.getState().sidebarCollapsed;
  animations.length = 0;
  await click(rail("收件箱"));
  expect(ui.getState().sidebarCollapsed).toBe(!collapsed);
  expect(animations).toHaveLength(0);
});

test("04 键盘激活同样取按钮中心；命令面板或深链没有来源，回到同级切换", async () => {
  await mount();
  box(surface(), { left: 56, top: 80, width: 900, height: 600 });
  box(rail("邮件"), { left: 10, top: 300, width: 36, height: 36 });
  await act(async () => {
    rail("邮件").focus();
    rail("邮件").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    rail("邮件").click();
  });
  expect(ui.getState().navigationOrigin).toEqual({ x: 28, y: 318 });
  await settle();

  const opened = vi.fn();
  await act(async () => void ui.getState().openModule("inbox", { onOpen: opened }));
  expect(opened).toHaveBeenCalledTimes(1);
  expect(surface().dataset.transition).toBe("peer");
  expect(ui.getState().navigationOrigin).toBeNull();
});

test("退出守卫拒绝时不发生任何转场；Notes 在首页与设置后面保持挂载并保留编辑状态", async () => {
  await mount();
  await click(rail("知识库"));
  await settle();
  await click(host.querySelector('[data-testid="count-notes"]')!);
  expect(host.querySelector('[data-testid="count-notes"]')!.textContent).toBe("1");
  const notes = host.querySelector('[data-testid="module-notes"]');

  await click(tab("知识库"));
  await click(rail("首页"));
  await settle();
  expect(panes()).toEqual({ notes: "hidden", home: "active" });
  expect(host.querySelector('[data-testid="module-notes"]')).toBe(notes);
  expect(surface().querySelector<HTMLElement>('[data-pane="notes"]')!.hidden).toBe(true);

  await click(rail("设置"));
  await settle();
  await click(rail("知识库"));
  await settle();
  expect(host.querySelector('[data-testid="module-notes"]')).toBe(notes);
  expect(host.querySelector('[data-testid="count-notes"]')!.textContent).toBe("1");

  await click(rail("首页"));
  await settle();
  registerModuleLeaveGuard(ui, "home", () => false);
  animations.length = 0;
  await click(rail("邮件"));
  expect(ui.getState().activeModule).toBe("home");
  expect(panes()).toEqual({ notes: "hidden", home: "active" });
  expect(animations).toHaveLength(0);
});

test.each([
  { id: "ssh", title: "SSH", closeWhileLeaving: false },
  { id: "homecli", title: "HomeCLI", closeWhileLeaving: true },
])("$title 跨设置和同级标签保留终端，关闭标签立即卸载", async ({ id, title, closeWhileLeaving }) => {
  registry.register({ modules: [module(id, title, 5), module("safe", "保险箱", 6)] });
  await mount();
  const terminal = () => host.querySelector<HTMLInputElement>(`input[aria-label="${id} 输入"]`);
  expect(terminal()).toBeNull();
  await click(rail(title));
  await settle();
  const original = terminal()!;
  original.value = "pending command";
  original.setSelectionRange(0, 7);
  await click(host.querySelector(`[data-testid="count-${id}"]`)!);

  await click(rail("设置"));
  expect(panes()[id]).toBe("leaving");
  await settle();
  const hiddenPane = original.closest<HTMLElement>("[data-pane]")!;
  expect(hiddenPane.hidden).toBe(true);
  expect(hiddenPane.hasAttribute("inert")).toBe(true);
  expect(terminal()).toBe(original);
  await click(tab("首页"));
  await settle();
  await click(tab(title));
  await settle();
  expect(terminal()).toBe(original);
  expect(original.value).toBe("pending command");
  expect([original.selectionStart, original.selectionEnd]).toEqual([0, 7]);
  expect(host.querySelector(`[data-testid="count-${id}"]`)?.textContent).toBe("1");

  await click(rail("保险箱"));
  await settle();
  await click(tab(title));
  expect(panes().safe).toBe("leaving");
  await settle();
  expect(panes().safe).toBeUndefined();

  if (closeWhileLeaving) {
    await click(tab("首页"));
    expect(panes()[id]).toBe("leaving");
  }
  await click(host.querySelector(`button[aria-label="关闭${title}标签"]`)!);
  expect(ui.getState().openTabs).not.toContain(id);
  expect(terminal()).toBeNull();
  expect(original.isConnected).toBe(false);
  expect(surface().dataset.transition).toBe("peer");
  await settle();
  expect(panes()[id]).toBeUndefined();
  await click(rail(title));
  await settle();
  expect(terminal()?.value).toBe("");
});

test("Vault 更换或引擎失去就绪时立即释放已保留的终端", async () => {
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  registry.register({ modules: [module("ssh", "SSH", 5), module("homecli", "HomeCLI", 6)] });
  await mount({ vaultId: "old-vault" });
  await click(rail("SSH"));
  await settle();
  await click(rail("HomeCLI"));
  await settle();
  await click(rail("设置"));
  const oldTerminals = [...host.querySelectorAll<HTMLElement>('[data-testid="module-ssh"], [data-testid="module-homecli"]')];
  expect(oldTerminals).toHaveLength(2);
  await mount({ vaultId: "new-vault" });
  expect(oldTerminals.every((terminal) => !terminal.isConnected)).toBe(true);
  expect(surface().dataset.transition).toBeUndefined();
  expect(host.querySelector('[data-testid="module-ssh"]')).not.toBeNull();
  await mount({ vaultId: "new-vault", engineState: "stopped" });
  expect(host.querySelector('[data-testid="module-ssh"], [data-testid="module-homecli"]')).toBeNull();
});

test("06 工作台导航：左缘抽屉列出全部模块并标记当前页，Esc 收起并把焦点还给导航按钮", async () => {
  await mount();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  trigger.focus();
  await click(trigger);
  expect(drawer()!.hasAttribute("open")).toBe(true);
  expect(drawer()!.dataset.side).toBe("left");
  const items = [...drawer()!.querySelectorAll<HTMLButtonElement>('nav[aria-label="工作台导航"] > button')];
  expect(items.map((item) => item.textContent)).toEqual(["首页", "收件箱", "邮件", "知识库", "设置"]);
  expect(items.filter((item) => item.getAttribute("aria-current") === "page").map((item) => item.textContent)).toEqual(["首页"]);
  expect(document.activeElement).toBe(items[0]);
  expect(drawer()!.querySelector('[data-testid="drawer-tour"]')).toBeNull();

  await act(async () => void drawer()!.dispatchEvent(new Event("cancel", { cancelable: true })));
  await settle();
  expect(drawer()).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("06 选择目的地：抽屉收起后才打开模块，焦点交给目标模块的标签", async () => {
  await mount();
  await click(host.querySelector('[data-testid="workbench-nav-button"]')!);
  await settle();
  await click(drawer()!.querySelector('[data-testid="drawer-module-mail"]')!);
  expect(ui.getState().activeModule).toBe("home");
  await settle();
  expect(drawer()).toBeNull();
  expect(ui.getState().activeModule).toBe("mail");
  expect(ui.getState().navigationOrigin).toBeNull();
  await act(async () => void (await new Promise((resolve) => requestAnimationFrame(resolve))));
  expect(document.activeElement).toBe(tab("邮件"));
  expect(tab("邮件").getAttribute("aria-selected")).toBe("true");
});

test("06 工作台导览入口只在提供回调时出现，点击后抽屉收起再调用一次", async () => {
  const onOpenTour = vi.fn();
  await mount({ onOpenTour });
  await click(host.querySelector('[data-testid="workbench-nav-button"]')!);
  await settle();
  await click(drawer()!.querySelector('[data-testid="drawer-tour"]')!);
  expect(onOpenTour).not.toHaveBeenCalled();
  await settle();
  expect(onOpenTour).toHaveBeenCalledTimes(1);
  expect(drawer()).toBeNull();
});

test("打开导航会收起展开中的搜索；搜索槽位位于顶栏右侧", async () => {
  await mount();
  expect(host.querySelector('[data-testid="window-titlebar"] [data-testid="search-slot"]')).not.toBeNull();
  await act(async () => ui.getState().setPaletteOpen(true));
  await click(host.querySelector('[data-testid="workbench-nav-button"]')!);
  expect(ui.getState().paletteOpen).toBe(false);
});

test("工作台抽屉退出时跨过断点，已选动作只执行一次，取消或只打开时不导航", async () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) => (query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false })));
  const resize = (matches: boolean) =>
    act(() => {
      media.matches = matches;
      media.dispatchEvent(new Event("change"));
    });
  const tour = vi.fn();
  await mount({ onOpenTour: tour });
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  await click(trigger);
  await click(drawer()!.querySelector('[data-testid="drawer-tour"]')!);
  expect(drawer()!.hasAttribute("data-closing")).toBe(true);
  expect(tour).not.toHaveBeenCalled();
  await resize(false);
  await settle();
  expect(tour).toHaveBeenCalledTimes(1);
  expect(drawer()).toBeNull();
  await click(trigger);
  await resize(true);
  expect(document.activeElement).toBe(trigger);
  expect(ui.getState().activeModule).toBe("home");
  await click(trigger);
  await act(() => void drawer()!.dispatchEvent(new Event("cancel", { cancelable: true })));
  await resize(false);
  await settle();
  expect(tour).toHaveBeenCalledTimes(1);
  expect(ui.getState().activeModule).toBe("home");
  await click(trigger);
  await click(drawer()!.querySelector('[data-testid="drawer-module-inbox"]')!);
  await resize(true);
  await settle();
  expect(drawer()).toBeNull();
  expect(ui.getState().activeModule).toBe("inbox");
  expect(document.activeElement).toBe(trigger);
});

test("手机工作台和设置共用左抽屉，选择后归焦，821px 恢复桌面侧栏", async () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) => (query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false })));
  registry.register({
    modules: [{ ...module("settings", "设置", 9, "system"), nav: "shell" }],
    settingsPages: [
      { id: "appearance", plugin: "kernel", title: "外观", order: 1, icon: null, component: () => null },
      { id: "shortcuts", plugin: "kernel", title: "快捷键", order: 2, icon: null, component: () => null },
    ],
  });
  await mount();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  const settingsTrigger = () => host.querySelector<HTMLButtonElement>('[data-testid="section-nav-button"]')!;
  const settingsDrawer = () => host.querySelector<HTMLDialogElement>('[data-testid="section-nav-drawer"]');
  expect(host.querySelector('[data-region="rail"]')).toBeNull();
  await click(trigger);
  expect(drawer()!.dataset.variant).toBe("navigation");
  await click(drawer()!.querySelector('[data-testid="drawer-module-settings"]')!);
  await settle();
  expect(ui.getState().activeModule).toBe("settings");
  expect(document.activeElement).toBe(trigger);

  await click(settingsTrigger());
  expect(settingsDrawer()!.dataset.variant).toBe("navigation");
  expect(document.activeElement).toBe(settingsDrawer()!.querySelector('[data-testid="settings-nav-appearance"]'));
  await click(settingsDrawer()!.querySelector('[data-testid="settings-nav-shortcuts"]')!);
  await settle();
  expect(ui.getState().sections.settings).toBe("shortcuts");
  expect(document.activeElement).toBe(settingsTrigger());

  await click(settingsTrigger());
  expect(document.activeElement).toBe(settingsDrawer()!.querySelector('[data-testid="settings-nav-shortcuts"]'));
  await act(() => void settingsDrawer()!.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(settingsDrawer()!.hasAttribute("data-closing")).toBe(true);
  await act(() => {
    media.matches = false;
    media.dispatchEvent(new Event("change"));
  });
  await settle();
  expect(settingsDrawer()).toBeNull();
  expect(document.activeElement).toBe(settingsTrigger());
  expect(host.querySelector('[data-region="rail"]')).not.toBeNull();
  expect(host.querySelector('[data-region="sidebar"] [aria-current="page"]')?.textContent).toBe("快捷键");
  expect(ui.getState().sidebarCollapsed).toBe(false);

  await act(() => {
    media.matches = true;
    media.dispatchEvent(new Event("change"));
  });
  expect(settingsDrawer()).toBeNull();
  expect(settingsTrigger().getAttribute("aria-expanded")).toBe("false");
});
