// @vitest-environment jsdom
import { appearanceController, MOTION_TOKENS } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useLayoutEffect, useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as vaultSwitchViews from "../src/shell/desktop-vault-switch.js";
import type { AppMenuAction } from "../src/settings/host.js";
import {
  AppShell,
  CommandPalette,
  ContributionRegistry,
  createUiStore,
  EngineProvider,
  registerModuleLeaveGuard,
  registerExitParticipant,
  registerDirtyDoc,
  type AppShellProps,
  type ModuleContribution,
  type ModuleProps,
} from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
const module = (
  id: string,
  title: string,
  order: number,
  group: ModuleContribution["group"] = "primary",
): ModuleContribution => ({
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
      const finished = new Promise<unknown>(
        (resolve, reject) =>
          (settle = (ok) => (ok ? resolve(undefined) : reject(new DOMException("cancelled", "AbortError")))),
      );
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
  registry.register({
    modules: [
      module("home", "首页", 1),
      module("tasks", "任务", 2),
      module("mail", "邮件", 3),
      module("notes", "知识库", 4),
      module("settings", "设置", 9, "system"),
    ],
  });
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

const mount = ({
  vaultId,
  ...props
}: Partial<Pick<AppShellProps, "engineState" | "onRestartEngine" | "onOpenTour" | "search" | "vaultSwitch">> & {
  vaultId?: string;
} = {}) =>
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
    root.render(
      vaultId ? (
        <EngineProvider
          endpoint={{ baseUrl: "http://terminal-tabs.test", vaultId, host: { kind: "desktop", token: "fixture" } }}
        >
          {shell}
        </EngineProvider>
      ) : (
        shell
      ),
    );
  });
const surface = () => host.querySelector<HTMLElement>(".shell-page-surface")!;
const panes = () =>
  Object.fromEntries(
    [...surface().querySelectorAll<HTMLElement>("[data-pane]")].map((pane) => [pane.dataset.pane, pane.dataset.layer]),
  );
const rail = (title: string) => host.querySelector<HTMLButtonElement>(`[data-shell-rail-item][aria-label="${title}"]`)!;
const tab = (title: string) =>
  [...host.querySelectorAll<HTMLElement>('[data-testid="workbench-tabs"] [role="tab"]')].find((element) =>
    element.textContent?.includes(title),
  )!;
const settle = () =>
  act(async () =>
    animations.filter((animation) => animation.state === "running").forEach((animation) => animation.finish()),
  );
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const tasksInput = () => host.querySelector<HTMLInputElement>('input[aria-label="tasks 输入"]');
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
    for (const title of ["首页", "任务", "设置"]) {
      Object.defineProperty(rail(title), "offsetHeight", { value: 28 });
    }
    const marks = () => animations.filter(({ target }) => target.classList.contains("shell-rail-mark"));
    await click(rail("任务"));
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

test("邮件提示随真实未读数增减，功能栏展开前后使用相同的名称和数量", async () => {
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
  expect(mail.textContent).toContain("4 封未读");
  unread = 0;
  await mount();
  expect(mail.hasAttribute("aria-description")).toBe(false);
  expect(mail.querySelector(".shell-rail-dot")).toBeNull();
  expect(mail.textContent).toBe("邮件");
});

test("工作台动效设置改变根属性，两种偏好下都只显示当前模块", async () => {
  const appearance = appearanceController();
  const original = appearance.get();
  try {
    await act(() => appearance.set({ ...original, motion: "system" }));
    await mount();
    expect(document.documentElement.dataset.motion).toBe("full");

    await act(() => appearance.set({ ...original, motion: "reduced" }));
    expect(document.documentElement.dataset.motion).toBe("reduced");
    await click(rail("任务"));
    expect(panes()).toEqual({ home: "hidden", tasks: "active" });
    expect(animations).toEqual([]);

    await act(() => appearance.set({ ...original, motion: "standard" }));
    expect(document.documentElement.dataset.motion).toBe("full");
    await click(tab("首页"));
    expect(panes()).toEqual({ home: "active", tasks: "hidden" });
    expect(animations).toEqual([]);
    await settle();
  } finally {
    await act(() => appearance.set(original));
  }
});

test("顶部标签在提交当帧隐藏旧页，旧页不能截留焦点", async () => {
  await mount();
  await click(rail("任务"));
  await settle();
  expect(panes()).toEqual({ home: "hidden", tasks: "active" });
  animations.length = 0;

  host.querySelector<HTMLInputElement>('input[aria-label="tasks 输入"]')!.focus();
  await click(tab("首页"));
  expect(ui.getState().activeModule).toBe("home");
  expect(surface().dataset.transition).toBeUndefined();
  expect(panes()).toEqual({ home: "active", tasks: "hidden" });
  expect(animations).toHaveLength(0);
  expect(surface().querySelector('[data-pane="tasks"]')!.hasAttribute("inert")).toBe(true);
  expect(host.querySelector('[data-testid="workbench-tabs"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="window-titlebar"]')).not.toBeNull();
  await settle();
  expect(panes()).toEqual({ home: "active", tasks: "hidden" });
  expect(surface().querySelector('[data-pane="tasks"][hidden][inert]')).not.toBeNull();
});

test("连续切三次：只有最终目标可见、可获得焦点，不叠加页面动画", async () => {
  await mount();
  await click(rail("任务"));
  await click(rail("邮件"));
  await settle();
  await click(tab("任务"));
  await click(tab("首页"));
  await click(tab("邮件"));
  expect(ui.getState().activeModule).toBe("mail");
  expect(Object.entries(panes()).filter(([, layer]) => layer === "active")).toEqual([["mail", "active"]]);
  expect(animations.filter(({ target }) => target.hasAttribute("data-pane"))).toHaveLength(0);
  await settle();
  expect(panes()).toEqual({ home: "hidden", mail: "active", tasks: "hidden" });
  await act(async () => host.querySelector<HTMLInputElement>('input[aria-label="mail 输入"]')!.focus());
  expect(document.activeElement).toBe(host.querySelector('input[aria-label="mail 输入"]'));
  expect(surface().querySelectorAll("[inert]")).toHaveLength(2);
  expect(surface().querySelector('[data-pane="tasks"][hidden][inert]')).not.toBeNull();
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
  expect(panes().home).toBeUndefined();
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

test("任务仅在首次访问时挂载，切回保留组件状态、选择范围、滚动位置和焦点", async () => {
  ui = createUiStore({ activeModule: "home", openTabs: ["home", "tasks"] });
  await mount();
  expect(tasksInput()).toBeNull();
  await click(tab("任务"));
  await settle();
  const input = tasksInput()!;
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
  expect(tasksInput()).toBe(input);

  // JSDOM does not implement native tab exclusion or blur for inert elements.
  await act(() => input.blur());
  const focus = vi.spyOn(input, "focus");
  await act(async () => void ui.getState().openModule("tasks"));
  await settle();
  expect(tasksInput()).toBe(input);
  expect(count.textContent).toBe("1");
  expect(input.value).toBe("查找收件");
  expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3]);
  expect(list.scrollTop).toBe(240);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(document.activeElement).toBe(input);

  await click(tab("首页"));
  await settle();
  await click(tab("任务"));
  await settle();
  expect(document.activeElement).toBe(tab("任务"));
});

test("任务首次访问后保持挂载，切回只显示原组件，关闭标签才释放", async () => {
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

test.each([false, true])("关闭任务立即释放组件（连续点击：%s）", async (closeImmediately) => {
  await mount();
  await click(rail("任务"));
  await settle();
  const original = tasksInput()!;
  original.value = "draft";
  await click(tab("首页"));
  if (!closeImmediately) await settle();
  expect(panes().tasks).toBe("hidden");

  await click(host.querySelector('button[aria-label="关闭任务标签"]')!);
  expect(ui.getState().openTabs).not.toContain("tasks");
  expect(tasksInput()).toBeNull();
  expect(original.isConnected).toBe(false);
  await settle();
  expect(panes().tasks).toBeUndefined();

  await click(rail("任务"));
  await settle();
  expect(tasksInput()).not.toBe(original);
  expect(tasksInput()?.value).toBe("");
});

test("切换 Vault 或引擎离开就绪状态立即释放已保留的任务", async () => {
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  await mount({ vaultId: "old-vault" });
  await click(rail("任务"));
  await settle();
  const original = tasksInput()!;
  original.value = "old-vault";
  await click(tab("首页"));
  await settle();

  await mount({ vaultId: "new-vault" });
  expect(original.isConnected).toBe(false);
  expect(tasksInput()).toBeNull();
  expect(surface().dataset.transition).toBeUndefined();

  await click(tab("任务"));
  await settle();
  const current = tasksInput()!;
  expect(current.value).toBe("");
  await mount({ vaultId: "new-vault", engineState: "stopped" });
  expect(current.isConnected).toBe(false);
  expect(tasksInput()).toBeNull();
});

test("四槽按最近使用淘汰，避开受保护槽和独立终端，未访问标签不占槽", async () => {
  const saved = vi.fn(() => true);
  function Pinned({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => registerProtection?.({ isProtected: () => true, save: saved }), [registerProtection]);
    return <input aria-label="受保护" />;
  }
  registry.register({
    modules: [
      { ...module("pinned", "草稿", 6), component: Pinned },
      module("ssh", "SSH", 7),
      module("homecli", "HomeCLI", 8),
    ],
  });
  await mount();
  for (const label of ["草稿", "任务", "知识库", "SSH", "HomeCLI", "首页"]) await click(rail(label));
  const retained = host.querySelector('[aria-label="受保护"]');
  const terminals = [...host.querySelectorAll('[data-pane="ssh"],[data-pane="homecli"]')];
  expect(terminals).toHaveLength(2);
  await click(rail("邮件"));
  expect(panes()).toEqual({
    pinned: "hidden",
    home: "hidden",
    notes: "hidden",
    mail: "active",
    ssh: "hidden",
    homecli: "hidden",
  });
  expect(surface().querySelectorAll('[aria-hidden="true"][inert][data-layer="hidden"]')).toHaveLength(5);
  expect(ui.getState().openTabs).toContain("tasks");
  await click(tab("任务"));
  expect(panes().notes).toBeUndefined();
  expect(panes().tasks).toBe("active");
  expect(Object.keys(panes())).toHaveLength(6);
  expect(retained?.isConnected).toBe(true);
  expect(terminals.every((el) => el.isConnected)).toBe(true);
  expect(saved).not.toHaveBeenCalled();
});

test("四槽全受保护先走守卫，取消和 Esc 还焦；保存失败不丢页，成功只释放所选槽", async () => {
  const save = vi.fn(() => false);
  const discard = vi.fn(() => true);
  function Protected({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => {
      let dirty = true;
      const finish = (ok: boolean) => {
        if (ok) dirty = false;
        return ok;
      };
      return registerProtection?.({
        isProtected: () => dirty,
        save: () => finish(save()),
        discard: () => finish(discard()),
      });
    }, [registerProtection]);
    return <input aria-label="未保存" />;
  }
  registry.register({
    modules: ["mcp", "乙", "丙", "丁"].map((id, i) => ({
      ...module(id, id, i + 10),
      keepAlive: "lru",
      component: Protected,
    })),
  });
  await mount();
  for (const name of ["mcp", "乙", "丙", "丁"]) await click(rail(name));
  const trigger = rail("任务");
  const prompt = () => host.querySelector<HTMLDialogElement>('[data-testid="keepalive-settle"]');
  const button = (label: string) => [...prompt()!.querySelectorAll("button")].find((b) => b.textContent === label)!;
  const release = registerModuleLeaveGuard(ui, "丁", () => false);
  await click(trigger);
  expect(prompt()).toBeNull();
  release();
  for (const mode of ["取消", "Esc", "保存"]) {
    await act(async () => host.querySelector<HTMLInputElement>('[data-pane="丁"] input')!.focus());
    await click(trigger);
    await settle();
    expect(prompt()?.open).toBe(true);
    expect(document.activeElement).toBe(button("取消"));
    expect(panes()).toEqual({ mcp: "hidden", 乙: "hidden", 丙: "hidden", 丁: "active" });
    expect(ui.getState().openTabs).not.toContain("tasks");
    if (mode === "取消") await click(button("取消"));
    if (mode === "Esc")
      await act(async () => {
        prompt()!.dispatchEvent(new Event("cancel", { cancelable: true }));
      });
    if (mode === "保存") {
      await click(button("保存并释放乙"));
      expect(prompt()?.querySelector('[role="alert"]')).toBeTruthy();
      expect(Object.keys(panes())).toHaveLength(4);
      save.mockReturnValue(true);
      await click(button("保存并释放乙"));
    }
    await settle();
    expect(prompt()).toBeNull();
    if (mode !== "保存") {
      expect(ui.getState().activeModule).toBe("丁");
      expect(document.activeElement).toBe(trigger);
    }
  }
  expect(panes()).toEqual({ mcp: "hidden", 丙: "hidden", 丁: "hidden", tasks: "active" });
  expect(save).toHaveBeenCalledTimes(2);
  expect(discard).not.toHaveBeenCalled();
  await click(rail("乙"));
  await click(trigger);
  await settle();
  await click(button("放弃更改并释放mcp"));
  await settle();
  expect(discard).toHaveBeenCalledTimes(1);
  expect(panes()).toEqual({ 乙: "hidden", 丙: "hidden", 丁: "hidden", tasks: "active" });
});

test("结算等待新增登记、部分成功和重试均重核，成功步骤不重发", async () => {
  let release!: (ok: boolean) => void;
  const gate = new Promise<boolean>((resolve) => {
    release = resolve;
  });
  let extra!: () => void;
  const saves = [
    vi.fn(() => gate),
    vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
    vi.fn(async () => true),
  ];
  function Draft({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => {
      const offs: (() => void)[] = [];
      const add = (i: number) => {
        let dirty = true;
        offs.push(
          registerProtection!({
            isProtected: () => dirty,
            save: async () => {
              const success = await saves[i]!();
              if (success) dirty = false;
              return success;
            },
          }),
        );
      };
      add(0);
      add(1);
      extra = () => add(2);
      return () => offs.forEach((off) => off());
    }, [registerProtection]);
    return null;
  }
  function Other({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => registerProtection?.({ isProtected: () => true }), [registerProtection]);
    return null;
  }
  registry.register({
    modules: ["first", "second", "third", "fourth"].map((id, i) => ({
      ...module(id, id, i + 11),
      component: i ? Other : Draft,
    })),
  });
  await mount();
  for (const id of ["first", "second", "third", "fourth", "任务"]) await click(rail(id));
  await settle();
  const save = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "保存并释放first")!;
  await click(save());
  await act(async () => {
    extra();
    release(true);
  });
  expect(ui.getState().activeModule).toBe("fourth");
  expect(saves[1]).not.toHaveBeenCalled();
  await click(save());
  expect(saves[1]).toHaveBeenCalledTimes(1);
  await click(save());
  await settle();
  expect(saves.map((s) => s.mock.calls.length)).toEqual([1, 2, 1]);
  expect(ui.getState().activeModule).toBe("tasks");
});

test.each(["palette", "drawer"])("从 %s 触发四槽结算 Esc 回到常驻控件", async (origin) => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (q: string) =>
    q === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
  function Guard({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => registerProtection?.({ isProtected: () => true }), [registerProtection]);
    return null;
  }
  registry.register({
    modules: ["a", "b", "c", "d"].map((id, i) => ({ ...module(id, id, i + 12), component: Guard })),
  });
  await mount({ search: <CommandPalette ui={ui} registry={registry} /> });
  for (const id of ["a", "b", "c", "d"]) await click(rail(id));
  const trigger = host.querySelector<HTMLButtonElement>(
    origin === "palette" ? '[data-testid="search-toggle"]' : '[data-testid="workbench-nav-button"]',
  )!;
  if (origin === "drawer")
    await act(async () => {
      media.matches = true;
      media.dispatchEvent(new Event("change"));
    });
  await click(trigger);
  await settle();
  if (origin === "drawer") await click(drawer()!.querySelector('[data-module-id="tasks"]')!);
  else {
    const input = host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "任务");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
  }
  await settle();
  await settle();
  const dialog = host.querySelector<HTMLDialogElement>('[data-testid="keepalive-settle"]')!;
  expect(dialog?.open).toBe(true);
  await act(async () => {
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  await settle();
  expect(ui.getState().activeModule).toBe("d");
  expect(document.activeElement).toBe(trigger);
});

test("确认前或退场中同一任务又有输入，已暂存版本不能代替新确认", async () => {
  ui = createUiStore({ activeModule: "notes", openTabs: ["notes"] });
  function Guard({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => registerProtection?.({ isProtected: () => true }), [registerProtection]);
    return null;
  }
  registry.register({ modules: ["first", "second"].map((id, i) => ({ ...module(id, id, i + 10), component: Guard })) });
  await mount();
  let revision = 1;
  const writes: number[] = [];
  const off = registerDirtyDoc({
    label: "新任务",
    drain: async () => {},
    isDirty: () => true,
    revision: () => revision,
    save: async () => false,
    keepDraft: async () => {},
    async saveRevision(permit) {
      writes.push(permit.revision);
      return "draft" as const;
    },
  });
  try {
    for (const id of ["任务", "first", "second", "首页"]) await click(rail(id));
    await settle();
    const commit = () =>
      click([...host.querySelectorAll("button")].find((item) => item.textContent === "保存所有未保存文档并释放任务")!);
    revision++;
    await commit();
    expect(writes).toEqual([]);
    await commit();
    expect(writes).toEqual([2]);
    expect(ui.getState().activeModule).toBe("second");
    revision++;
    await settle();
    expect(ui.getState().activeModule).toBe("second");
    expect(host.querySelector('[data-testid="keepalive-settle"] [role="alert"]')).toBeTruthy();
    await commit();
    await settle();
    expect(writes).toEqual([2, 3]);
    expect(ui.getState().activeModule).toBe("home");
  } finally {
    off();
  }
});

test("第五页会等待编辑器交付，跳过尚有草稿的知识库，不自动保存或丢弃", async () => {
  ui = createUiStore({ activeModule: "notes", openTabs: ["notes"] });
  await mount();
  const save = vi.fn(async () => true);
  const unregister = registerDirtyDoc({
    revision: () => 1,
    saveRevision: save,
    label: "笔记.md",
    drain: async () => {},
    isDirty: () => true,
    save,
    keepDraft: async () => {},
  });
  try {
    for (const label of ["邮件", "首页", "设置", "任务"]) await click(rail(label));
    expect(panes()).toEqual({ notes: "hidden", home: "hidden", settings: "hidden", tasks: "active" });
    expect(save).not.toHaveBeenCalled();
  } finally {
    unregister();
  }
});

test("隐藏的 MCP 页释放轮询，重新进入恢复，未订阅的面板开关不重绘模块", async () => {
  const render = vi.fn(),
    poll = vi.fn();
  function Poll() {
    render();
    useEffect(() => {
      poll(true);
      return () => {
        poll(false);
      };
    }, []);
    return null;
  }
  registry.register({ modules: [{ ...module("mcp", "轮询", 7), keepAlive: "lru", component: Poll }] });
  await mount();
  await click(rail("轮询"));
  const count = render.mock.calls.length;
  await act(async () => {
    ui.getState().setDetailOpen(true);
    ui.getState().setSection("unrelated", "b");
  });
  expect(render).toHaveBeenCalledTimes(count);
  await click(rail("首页"));
  expect(poll.mock.calls).toEqual([[true], [false]]);
  await click(rail("轮询"));
  expect(poll.mock.calls).toEqual([[true], [false], [true]]);
});

test("跟随外观从 260 起拖，预览和显式 220 不跳变，取消、切页和重置保持正确宽度", async () => {
  document.documentElement.style.setProperty("--sidebar-w", "260px");
  try {
    registry.register({
      modules: [{ ...module("settings", "设置", 9, "system"), nav: "shell" }],
      settingsPages: [
        { id: "appearance", plugin: "kernel", title: "外观", order: 1, icon: null, component: () => null },
      ],
    });
    ui.getState().openModule("settings");
    await mount();
    const bar = () => host.querySelector<HTMLElement>('[role="separator"][aria-label="调整导航栏宽度"]')!;
    const width = () => bar().getAttribute("aria-valuenow");
    const pointer = async (type: string, x: number) =>
      act(async () => {
        const event = new MouseEvent(type, { button: 0, bubbles: true, cancelable: true, clientX: x });
        bar().dispatchEvent(Object.assign(event, { pointerId: 1, isPrimary: true }));
      });
    expect(width()).toBe("260");
    await pointer("pointerdown", 100);
    await pointer("pointermove", 101);
    expect(width()).toBe("261");
    await pointer("pointermove", 60);
    expect(width()).toBe("220");
    await pointer("pointercancel", 60);
    expect(width()).toBe("260");
    await pointer("pointerdown", 100);
    await pointer("pointermove", 60);
    await pointer("pointerup", 60);
    await click(rail("首页"));
    await click(rail("设置"));
    expect(width()).toBe("220");
    await act(async () => {
      bar().dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(width()).toBe("260");
  } finally {
    document.documentElement.style.removeProperty("--sidebar-w");
  }
});

test("侧栏拖动预览与保存分开，捕获中断或进入窄屏不保存", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
  registry.register({
    modules: [{ ...module("settings", "设置", 9, "system"), nav: "shell" }],
    settingsPages: [{ id: "appearance", plugin: "kernel", title: "外观", order: 1, icon: null, component: () => null }],
  });
  ui.setState({ activeModule: "settings", sidebarWidth: 240, followAppearance: false });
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
  await act(() =>
    separator.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })),
  );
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

test("功能栏、键盘和命令切换时原地显示目标，重选仍切换侧栏", async () => {
  await mount();
  await click(rail("邮件"));
  expect(panes()).toEqual({ home: "hidden", mail: "active" });
  const collapsed = ui.getState().sidebarCollapsed;
  await click(rail("邮件"));
  expect(ui.getState().sidebarCollapsed).toBe(!collapsed);
  await act(async () => {
    rail("首页").focus();
    rail("首页").click();
  });
  expect(panes()).toEqual({ home: "active", mail: "hidden" });
  const opened = vi.fn();
  await act(async () => void ui.getState().openModule("tasks", { onOpen: opened }));
  expect(opened).toHaveBeenCalledTimes(1);
  expect(panes()).toEqual({ home: "hidden", tasks: "active", mail: "hidden" });
  expect(animations.filter(({ target }) => target.hasAttribute("data-pane"))).toHaveLength(0);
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
  expect(panes()).toEqual({ notes: "hidden", home: "active", settings: "hidden" });
  expect(animations).toHaveLength(0);
});

test.each([
  { id: "ssh", title: "SSH", closeImmediately: false },
  { id: "homecli", title: "HomeCLI", closeImmediately: true },
])("$title 跨设置和同级标签保留终端，关闭标签立即卸载", async ({ id, title, closeImmediately }) => {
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
  expect(panes()[id]).toBe("hidden");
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
  expect(panes().safe).toBeUndefined();
  await settle();
  expect(panes().safe).toBeUndefined();

  if (closeImmediately) {
    await click(tab("首页"));
    expect(panes()[id]).toBe("hidden");
  }
  await click(host.querySelector(`button[aria-label="关闭${title}标签"]`)!);
  expect(ui.getState().openTabs).not.toContain(id);
  expect(terminal()).toBeNull();
  expect(original.isConnected).toBe(false);
  expect(surface().dataset.transition).toBeUndefined();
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
  const oldTerminals = [
    ...host.querySelectorAll<HTMLElement>('[data-testid="module-ssh"], [data-testid="module-homecli"]'),
  ];
  expect(oldTerminals).toHaveLength(2);
  await mount({ vaultId: "new-vault" });
  expect(oldTerminals.every((terminal) => !terminal.isConnected)).toBe(true);
  expect(surface().dataset.transition).toBeUndefined();
  expect(host.querySelector('[data-testid="module-ssh"]')).not.toBeNull();
  await mount({ vaultId: "new-vault", engineState: "stopped" });
  expect(host.querySelector('[data-testid="module-ssh"], [data-testid="module-homecli"]')).toBeNull();
});

test("06 展开与收起复用原图标栏，Esc 归还焦点，无额外工作台弹窗", async () => {
  await mount();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  const before = rail("首页");
  await click(trigger);
  expect(drawer()).toBeNull();
  expect(rail("首页")).toBe(before);
  expect(before.getAttribute("aria-current")).toBe("page");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  const navigation = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(navigation.dataset.expanded).toBe("true");
  expect([...navigation.querySelectorAll(".shell-nav-label")].map((item) => item.textContent)).toEqual([
    "固定侧栏",
    "首页",
    "任务",
    "邮件",
    "知识库",
    "设置",
  ]);
  await click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await click(trigger);
  await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

test("06 在展开的栏里切换模块，保留展开状态和活动标记", async () => {
  await mount();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  await click(trigger);
  await click(rail("邮件"));
  await settle();
  expect(drawer()).toBeNull();
  expect(ui.getState().activeModule).toBe("mail");
  expect(rail("邮件").getAttribute("aria-current")).toBe("page");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(tab("邮件").getAttribute("aria-selected")).toBe("true");
});

test("06 导览从展开栏打开一次并收起侧栏", async () => {
  const onOpenTour = vi.fn();
  await mount({ onOpenTour });
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  await click(trigger);
  await click(host.querySelector('[data-testid="rail-tour"]')!);
  expect(onOpenTour).toHaveBeenCalledTimes(1);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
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
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
  const resize = (matches: boolean) =>
    act(() => {
      media.matches = matches;
      media.dispatchEvent(new Event("change"));
    });
  const tour = vi.fn();
  await mount({ onOpenTour: tour });
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  await click(trigger);
  await click(drawer()!.querySelector('[data-testid="rail-tour"]')!);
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
  await click(rail("任务"));
  await resize(true);
  await settle();
  expect(drawer()).toBeNull();
  expect(ui.getState().activeModule).toBe("tasks");
  expect(document.activeElement).toBe(trigger);
});

test("手机工作台和设置共用左抽屉，选择后归焦，821px 恢复桌面侧栏", async () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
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
  await click(drawer()!.querySelector('[data-testid="rail-module-settings"]')!);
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

test.each([
  { source: "native", nextVault: "same-vault" },
  { source: "native", nextVault: "new-vault" },
  { source: "title", nextVault: "same-vault" },
  { source: "title", nextVault: "new-vault" },
] as const)(
  "资料库 $source 原生选择器跨 $nextVault 重挂迟到，不触发当前范围离场参与者",
  async ({ source, nextVault }) => {
    vi.stubGlobal(
      "WebSocket",
      class {
        close() {}
      },
    );
    const picks: Array<(path: string | null) => void> = [];
    const pickOpenPath = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          picks.push(resolve);
        }),
    );
    const listeners = new Set<(action: AppMenuAction) => void>();
    const open = vi.fn(async () => ({ ok: true }));
    const close = vi.fn(async () => undefined);
    const onVaultChange = vi.fn();
    vi.stubGlobal("huhuHost", {
      pickOpenPath,
      vault: { state: async () => ({ path: "/original", readOnly: false, recent: [] }), open, close },
      appMenu: {
        button: false,
        open: async () => undefined,
        update: async () => undefined,
        document: async () => undefined,
        onAction(listener: (action: AppMenuAction) => void) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      },
    });
    const appearance = appearanceController();
    const original = appearance.get();
    let remove: (() => void) | undefined;
    const choose = async () => {
      if (source === "native") {
        await act(async () => {
          for (const listener of listeners) listener({ kind: "vault" });
        });
      } else {
        await click(host.querySelector('[data-testid="vault-name"]')!);
        await click(document.querySelector('[data-testid="vault-open-other"]')!);
        await settle();
      }
    };
    try {
      await act(() => appearance.set({ ...original, motion: "reduced" }));
      const vaultSwitch = { ...vaultSwitchViews, onVaultChange };
      await mount({ vaultId: "same-vault", vaultSwitch });
      const oldTrigger = host.querySelector('[data-testid="vault-name"]')!;
      await choose();
      expect(pickOpenPath).toHaveBeenCalledExactlyOnceWith("directory");
      expect(picks).toHaveLength(1);
      // The real EngineProvider renews EngineSession by connectionGeneration even
      // if the logical Vault ID is unchanged; no synthetic permit is supplied.
      await mount({ vaultId: nextVault, vaultSwitch });
      expect(oldTrigger.isConnected).toBe(false);
      const guard = vi.fn(() => false);
      remove = registerExitParticipant(guard);
      await act(async () => picks[0]!("/old-chooser-result"));
      expect(guard).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expect(onVaultChange).not.toHaveBeenCalled();
      expect(host.querySelector('dialog[open][data-testid="svault-switch-dialog"]')).toBeNull();
      // The current owner can still use either entry; its real guard is consulted exactly once.
      await choose();
      expect(picks).toHaveLength(2);
      await act(async () => picks[1]!("/new-chooser-result"));
      expect(guard).toHaveBeenCalledOnce();
      expect(open).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    } finally {
      remove?.();
      await act(() => appearance.set(original));
    }
  },
);

test("实际四槽结算后目标回调抛错，原导航拒绝同一错误且其余槽及后续导航可用", async () => {
  const save = vi.fn(() => true);
  function Protected({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => {
      let dirty = true;
      return registerProtection?.({
        isProtected: () => dirty,
        save: () => {
          const ok = save();
          if (ok) dirty = false;
          return ok;
        },
      });
    }, [registerProtection]);
    return <input aria-label="受保护编辑" />;
  }
  registry.register({
    modules: ["mcp", "乙", "丙", "丁"].map((id, i) => ({
      ...module(id, id, i + 10),
      keepAlive: "lru",
      component: Protected,
    })),
  });
  await mount();
  for (const name of ["mcp", "乙", "丙", "丁"]) await click(rail(name));
  await settle();
  expect(panes()).toEqual({ mcp: "hidden", 乙: "hidden", 丙: "hidden", 丁: "active" });
  const original = host.querySelector<HTMLInputElement>('[data-pane="丁"] input')!;
  original.value = "保留的未结算输入";
  const cause = new Error("目标导航回调失败");
  const onOpen = vi.fn(() => {
    throw cause;
  });
  const outcome = vi.fn();
  await act(async () => {
    original.focus();
    void Promise.resolve(ui.getState().openModule("tasks", { onOpen, returnFocus: rail("任务") })).then(
      (result) => outcome("resolved", result),
      (error: unknown) => outcome("rejected", error),
    );
  });
  await settle();
  const prompt = () => host.querySelector<HTMLDialogElement>('[data-testid="keepalive-settle"]');
  expect(prompt()?.open).toBe(true);
  expect(onOpen).not.toHaveBeenCalled();
  await click([...prompt()!.querySelectorAll("button")].find((b) => b.textContent === "保存并释放乙")!);
  await settle();
  expect(outcome).toHaveBeenCalledExactlyOnceWith("rejected", cause);
  expect(onOpen).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledOnce();
  expect(prompt()).toBeNull();
  expect(ui.getState().activeModule).toBe("tasks");
  expect(panes()).toEqual({ mcp: "hidden", 丙: "hidden", 丁: "hidden", tasks: "active" });
  expect(original.isConnected).toBe(true);
  expect(original.value).toBe("保留的未结算输入");

  await click(rail("丁"));
  await settle();
  expect(ui.getState().activeModule).toBe("丁");
  expect(host.querySelector('[data-pane="丁"] input')).toBe(original);
  expect(prompt()).toBeNull();
  expect(save).toHaveBeenCalledOnce();
});

test("模块分组导航的选中项、展开状态和原页面跨宽窄导航保持一致", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
  registry.register({
    modules: [
      {
        ...module("tasks", "任务", 2),
        nav: "shell",
        sections: [
          { id: "today", label: "今天", group: "当前" },
          { id: "inbox", label: "收件箱", group: "当前" },
          { id: "upcoming", label: "接下来", group: "计划" },
          { id: "completed", label: "已完成", group: "计划" },
        ],
        component: (props) => (
          <>
            <output data-testid="tasks-selected-section">{props.section}</output>
            <Counter id="tasks" {...props} />
          </>
        ),
      },
    ],
  });
  const setNarrow = (matches: boolean) =>
    act(() => {
      media.matches = matches;
      media.dispatchEvent(new Event("change"));
    });
  const trigger = () => host.querySelector<HTMLButtonElement>('[data-testid="section-nav-button"]')!;
  const sidebar = () => host.querySelector<HTMLElement>('[data-region="sidebar"]');
  const sectionDrawer = () => host.querySelector<HTMLDialogElement>('[data-testid="section-nav-drawer"]');
  const nav = (owner: ParentNode) => {
    const element = owner.querySelector<HTMLElement>('nav[aria-label="任务导航"]');
    expect(element).not.toBeNull();
    return element!;
  };
  const item = (owner: ParentNode, id: string) =>
    nav(owner).querySelector<HTMLButtonElement>(`[data-testid="tasks-nav-${id}"]`)!;
  const expectNavigation = (owner: ParentNode, selected: string) => {
    const navigation = nav(owner);
    expect([...navigation.children].map((child) => [child.tagName, child.textContent])).toEqual([
      ["DIV", "当前"],
      ["BUTTON", "今天"],
      ["BUTTON", "收件箱"],
      ["DIV", "计划"],
      ["BUTTON", "接下来"],
      ["BUTTON", "已完成"],
    ]);
    const current = [...navigation.querySelectorAll<HTMLElement>("[aria-current]")];
    expect(current).toHaveLength(1);
    expect(current[0]).toBe(item(owner, selected));
    expect(current[0]?.getAttribute("aria-current")).toBe("page");
    expect(host.querySelector('[data-testid="tasks-selected-section"]')?.textContent).toBe(selected);
  };

  await mount();
  await click(rail("任务"));
  await settle();
  expectNavigation(sidebar()!, "today");
  await click(item(sidebar()!, "inbox"));
  expect(ui.getState().sections.tasks).toBe("inbox");
  expectNavigation(sidebar()!, "inbox");
  const input = tasksInput()!;
  await act(() => {
    input.value = "尚未保存的任务内容";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(host.querySelector('[data-testid="count-tasks"]')!);

  await click(trigger());
  await settle();
  expect(ui.getState().sidebarCollapsed).toBe(true);
  expect(sidebar()).toBeNull();
  expect(sectionDrawer()).toBeNull();
  expect(ui.getState().sections.tasks).toBe("inbox");
  expect(tasksInput()).toBe(input);
  expect(host.querySelector('[data-testid="tasks-selected-section"]')?.textContent).toBe("inbox");
  await click(trigger());
  await settle();
  expect(ui.getState().sidebarCollapsed).toBe(false);
  expectNavigation(sidebar()!, "inbox");

  // Use the real AppShell media-query listener, not direct store navigation.
  await act(() => item(sidebar()!, "inbox").focus());
  expect(document.activeElement).toBe(item(sidebar()!, "inbox"));
  await setNarrow(true);
  await settle();
  expect(sidebar()).toBeNull();
  expect(sectionDrawer()).toBeNull();
  expect(document.activeElement).toBe(trigger());
  expect(trigger().getAttribute("aria-haspopup")).toBe("dialog");
  await click(trigger());
  expectNavigation(sectionDrawer()!, "inbox");
  expect(document.activeElement).toBe(item(sectionDrawer()!, "inbox"));
  await click(item(sectionDrawer()!, "completed"));
  await settle();
  expect(sectionDrawer()).toBeNull();
  expect(ui.getState().sections.tasks).toBe("completed");
  expect(document.activeElement).toBe(trigger());

  await click(trigger());
  expectNavigation(sectionDrawer()!, "completed");
  expect(document.activeElement).toBe(item(sectionDrawer()!, "completed"));
  await act(() => void sectionDrawer()!.dispatchEvent(new Event("cancel", { cancelable: true })));
  await settle();
  expect(sectionDrawer()).toBeNull();
  expect(document.activeElement).toBe(trigger());
  expect(ui.getState().sections.tasks).toBe("completed");

  await setNarrow(false);
  await settle();
  expect(sectionDrawer()).toBeNull();
  expectNavigation(sidebar()!, "completed");
  expect(ui.getState().sidebarCollapsed).toBe(false);
  expect(tasksInput()).toBe(input);
  expect(input.value).toBe("尚未保存的任务内容");
  expect(host.querySelector('[data-testid="count-tasks"]')?.textContent).toBe("1");
});

test("A15 Web 标题栏读取当前文档焦点，切换控件不失焦，后台恢复时重读", async () => {
  const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
  try {
    await mount();
    const title = host.querySelector('[data-testid="window-titlebar"]')!;
    expect(title.getAttribute("data-window-focused")).toBe("false");
    focus.mockReturnValue(true);
    await act(() => void window.dispatchEvent(new Event("focus")));
    expect(title.getAttribute("data-window-focused")).toBe("true");
    await act(() => host.querySelector<HTMLButtonElement>('[data-testid="search-slot"]')!.focus());
    await act(() => rail("任务").focus());
    expect(title.getAttribute("data-window-focused")).toBe("true");
    focus.mockReturnValue(false);
    await act(() => void window.dispatchEvent(new Event("blur")));
    expect(title.getAttribute("data-window-focused")).toBe("false");
    focus.mockReturnValue(true);
    await act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(title.getAttribute("data-window-focused")).toBe("true");
  } finally {
    focus.mockRestore();
  }
});

test("A17 工作台只保留一个应用菜单，标签、新建与专注都在标题栏，状态在底栏", async () => {
  await mount();
  const title = host.querySelector('[data-testid="window-titlebar"]')!;
  expect(host.querySelectorAll('[aria-label="Huhu 应用菜单"]')).toHaveLength(1);
  expect(title.querySelector('[aria-label="Huhu 应用菜单"]')).not.toBeNull();
  expect(title.querySelector('[aria-label="huhu workbench 首页"]')).not.toBeNull();
  expect(title.contains(tab("首页"))).toBe(true);
  expect(title.querySelector('[aria-label="专注模式"]')).not.toBeNull();
  expect(host.querySelector(".hu-breadcrumb-bar")).toBeNull();
  expect(host.querySelector('footer [data-testid="engine-state"]')?.textContent).toBe("引擎就绪");
  await click(title.querySelector('[aria-label="打开功能标签"]')!);
  expect(ui.getState().paletteOpen).toBe(true);
});

test("A17 覆层点外还焦，只有图钉能占位，解除固定后离开守卫拒绝仍保留输入", async () => {
  await mount();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="workbench-nav-button"]')!;
  const shell = host.querySelector<HTMLElement>(".hu-app")!;
  const input = host.querySelector<HTMLInputElement>('[aria-label="home 输入"]')!;
  const before = shell.dataset.rail;
  await click(trigger);
  expect(shell.dataset.rail).toBe(before);
  rail("任务").focus();
  await act(async () => void surface().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
  await click(trigger);
  const pin = host.querySelector<HTMLButtonElement>('[aria-label="固定侧栏"]')!;
  await click(pin);
  expect(shell.dataset.rail).toBe("pinned");
  await act(async () => void surface().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await click(host.querySelector('[aria-label="取消固定侧栏"]')!);
  expect(shell.dataset.rail).toBe(before);
  input.value = "未保存";
  const release = registerModuleLeaveGuard(ui, "home", () => false);
  try {
    await click(rail("任务"));
    await settle();
    expect(ui.getState().activeModule).toBe("home");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(input.isConnected && input.value).toBe("未保存");
  } finally {
    release();
  }
});

test("A17 引擎停止只有宿主提供了重启才能调用", async () => {
  await mount({ engineState: "stopped" });
  const restart = () => Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "重启引擎");
  expect(restart()).toBeUndefined();
  expect(host.querySelector('footer [data-testid="engine-state"]')?.textContent).toBe("引擎已停止");
  const onRestartEngine = vi.fn();
  await mount({ engineState: "crashed", onRestartEngine });
  await click(restart()!);
  expect(onRestartEngine).toHaveBeenCalledTimes(1);
});

test("A17 原生应用菜单按下不夺编辑器焦点，独立首页仍走当前页离开检查", async () => {
  const open = vi.fn(async () => undefined);
  vi.stubGlobal("huhuHost", {
    vault: { state: async () => ({ path: "/test", readOnly: true, recent: [] }) },
    appMenu: { button: true, open, update: async () => undefined, onAction: () => () => undefined },
  });
  await mount();
  await click(rail("任务"));
  await settle();
  const input = tasksInput()!;
  input.value = "保留选择";
  input.focus();
  input.setSelectionRange(0, 2);
  const appMenu = host.querySelector<HTMLButtonElement>('[data-testid="app-menu-button"]')!;
  expect(appMenu.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))).toBe(false);
  await click(appMenu);
  expect(open).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2]);
  expect(host.querySelector("footer")?.textContent).toContain("资料库只读");
  const release = registerModuleLeaveGuard(ui, "tasks", () => false);
  try {
    await click(host.querySelector('[aria-label="huhu workbench 首页"]')!);
    expect(ui.getState().activeModule).toBe("tasks");
    expect(tasksInput()?.value).toBe("保留选择");
  } finally {
    release();
  }
});
