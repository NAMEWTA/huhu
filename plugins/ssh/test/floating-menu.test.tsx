// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FileAddressBar } from "../src/ui/FileAddressBar.js";
import { FloatingMenu, type MenuEntry } from "../src/ui/FloatingMenu.js";
import { Toolbar } from "../src/ui/Toolbar.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom 没有 Popover API：用最小实现模拟开合并派发 toggle 事件。
  Object.defineProperty(HTMLElement.prototype, "showPopover", {
    configurable: true,
    value(this: HTMLElement) {
      this.setAttribute("data-open", "");
      this.style.display = "grid";
      const event = new Event("toggle");
      Object.assign(event, { newState: "open" });
      this.dispatchEvent(event);
    },
  });
  Object.defineProperty(HTMLElement.prototype, "hidePopover", {
    configurable: true,
    value(this: HTMLElement) {
      this.removeAttribute("data-open");
      this.style.display = "none";
      const event = new Event("toggle");
      Object.assign(event, { newState: "closed" });
      this.dispatchEvent(event);
    },
  });
  Object.defineProperty(HTMLButtonElement.prototype, "command", { configurable: true, value: "" });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
  Reflect.deleteProperty(HTMLButtonElement.prototype, "command");
  vi.unstubAllGlobals();
});

const key = (target: Element, name: string) => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));

async function renderMenu(entries: readonly MenuEntry[]) {
  await act(() => root.render(<FloatingMenu label="更多" entries={entries} />));
  const trigger = container.querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!;
  const menu = container.querySelector<HTMLElement>("[role='menu']")!;
  return { trigger, menu, items: () => [...menu.querySelectorAll<HTMLButtonElement>("[role^='menuitem']")] };
}

test("更多菜单：popover=auto、命令触发器、勾选项用 menuitemcheckbox 与 aria-checked 呈现状态", async () => {
  const { trigger, menu, items } = await renderMenu([{ label: "新建文件", run() {} }, "separator", { label: "显示隐藏文件", checked: true, run() {} }, { label: "终端与目录跟随", checked: false, run() {} }]);
  expect(menu.getAttribute("popover")).toBe("auto");
  expect(trigger.getAttribute("aria-label")).toBe("更多");
  expect(trigger.getAttribute("title")).toBe("更多");
  expect(trigger.getAttribute("commandfor")).toBe(menu.id);
  expect(trigger.getAttribute("command")).toBe("toggle-popover");
  expect(items().map((item) => [item.getAttribute("role"), item.getAttribute("aria-checked")])).toEqual([
    ["menuitem", null],
    ["menuitemcheckbox", "true"],
    ["menuitemcheckbox", "false"],
  ]);
  expect(menu.querySelectorAll("hr")).toHaveLength(1);
});

test("方向键、Home 与 End 在可用条目间循环，禁用项被跳过", async () => {
  const { menu, items } = await renderMenu([
    { label: "一", run() {} },
    { label: "二", disabled: true, run() {} },
    { label: "三", run() {} },
  ]);
  await act(async () => menu.showPopover());
  const [first, third] = items().filter((item) => !item.disabled);
  await act(async () => first!.focus());
  await act(async () => void key(first!, "ArrowDown"));
  expect(document.activeElement).toBe(third);
  await act(async () => void key(third!, "ArrowDown"));
  expect(document.activeElement).toBe(first);
  await act(async () => void key(first!, "ArrowUp"));
  expect(document.activeElement).toBe(third);
  await act(async () => void key(third!, "Home"));
  expect(document.activeElement).toBe(first);
  await act(async () => void key(first!, "End"));
  expect(document.activeElement).toBe(third);
  expect(menu.querySelectorAll("[disabled]")).toHaveLength(1);
});

test("激活条目后菜单收起、焦点回到触发器并执行动作；Space 切换勾选项且菜单保持打开", async () => {
  const run = vi.fn();
  const toggle = vi.fn();
  const { trigger, menu, items } = await renderMenu([
    { label: "新建文件", run },
    { label: "显示隐藏文件", checked: false, run: toggle },
  ]);
  await act(async () => trigger.click());
  await act(async () => menu.showPopover());
  await act(async () => void key(items()[1]!, " "));
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(menu.hasAttribute("data-open")).toBe(true);
  await act(async () => items()[0]!.click());
  await act(async () => Promise.resolve());
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(run).toHaveBeenCalledTimes(1);
});

test("工具栏只有一个 Tab 入口，左右方向键与 Home/End 移动，菜单内的按键不被工具栏接管", async () => {
  await act(() =>
    root.render(
      <Toolbar label="远端文件操作">
        <button type="button">上传</button>
        <button type="button" disabled>
          新建
        </button>
        <button type="button">搜索</button>
        <FloatingMenu label="更多" entries={[{ label: "新建文件", run() {} }]} />
      </Toolbar>,
    ),
  );
  const toolbar = container.querySelector("[role='toolbar']")!;
  expect(toolbar.getAttribute("aria-label")).toBe("远端文件操作");
  const buttons = [...toolbar.querySelectorAll<HTMLButtonElement>(":scope > button")];
  const [upload, , search, more] = [buttons[0]!, buttons[1]!, buttons[2]!, toolbar.querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!];
  expect([upload, search, more].map((item) => item.tabIndex)).toEqual([0, -1, -1]);
  await act(async () => upload.focus());
  await act(async () => void key(upload, "ArrowRight"));
  expect(document.activeElement).toBe(search);
  expect([upload, search, more].map((item) => item.tabIndex)).toEqual([-1, 0, -1]);
  await act(async () => void key(search, "End"));
  expect(document.activeElement).toBe(more);
  await act(async () => void key(more, "ArrowRight"));
  expect(document.activeElement).toBe(upload);
  await act(async () => void key(upload, "ArrowLeft"));
  expect(document.activeElement).toBe(more);
  await act(async () => toolbar.querySelector<HTMLElement>("[popover]")!.showPopover());
  const item = toolbar.querySelector<HTMLButtonElement>("[role='menuitem']")!;
  await act(async () => item.focus());
  await act(async () => void key(item, "ArrowRight"));
  expect(document.activeElement).toBe(item);
});

test("地址栏：根目录与无历史时按钮禁用；点击空白切换为单行完整路径，Esc 取消并回到原处", async () => {
  const navigate = vi.fn(async () => true);
  const render = (props: Partial<Parameters<typeof FileAddressBar>[0]> = {}) =>
    act(() => root.render(<FileAddressBar path="/home/wta" ready canBack={false} canForward canUp refreshDisabled={false} onBack={() => {}} onForward={() => {}} onUp={() => {}} onRefresh={() => {}} onNavigate={navigate} {...props} />));
  await render();
  const label = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label='${name}']`)!;
  expect(label("后退").disabled).toBe(true);
  expect(label("前进").disabled).toBe(false);
  expect(label("上级").disabled).toBe(false);
  expect(label("刷新目录").title).toBe("刷新目录");
  expect(container.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/wta");
  expect([...container.querySelectorAll("nav button:not([aria-label])")].map((item) => item.textContent)).toEqual(["/", "home", "wta"]);
  await render({ path: "/", canUp: false });
  expect(label("上级").disabled).toBe(true);
  await render();
  await act(async () => container.querySelector<HTMLButtonElement>("nav button[aria-label='编辑路径']")!.click());
  const input = container.querySelector<HTMLInputElement>("input[name='address']")!;
  expect(input.value).toBe("/home/wta");
  expect(container.querySelector("nav")).toBeNull();
  await act(async () => void key(input, "Escape"));
  expect(container.querySelector("input[name='address']")).toBeNull();
  expect(container.querySelector("nav")).not.toBeNull();
});

test("地址栏：Enter 成功跳转后退出编辑，失败时保留输入并标记无效", async () => {
  const navigate = vi.fn(async (path: string) => path !== "/missing");
  await act(() => root.render(<FileAddressBar path="/home/wta" ready canBack canForward canUp refreshDisabled={false} onBack={() => {}} onForward={() => {}} onUp={() => {}} onRefresh={() => {}} onNavigate={navigate} />));
  const edit = async () => {
    await act(async () => container.querySelector<HTMLButtonElement>("[data-testid='files-edit-path']")!.click());
    return container.querySelector<HTMLInputElement>("input[name='address']")!;
  };
  const submit = async (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  };
  let input = await edit();
  await submit(input, "/missing");
  expect(navigate).toHaveBeenLastCalledWith("/missing");
  input = container.querySelector<HTMLInputElement>("input[name='address']")!;
  expect(input.value).toBe("/missing");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  // 请求期间输入框是 disabled 的：失败后 busy 清零，焦点才能回到输入框并选中原文，便于直接改写。
  expect(input.disabled).toBe(false);
  expect(document.activeElement).toBe(input);
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe("/missing".length);
  await submit(input, "/tmp");
  expect(navigate).toHaveBeenLastCalledWith("/tmp");
  expect(container.querySelector("input[name='address']")).toBeNull();
});

test("勾选项支持混合态：aria-checked=mixed，标记符号 aria-hidden 不进入可访问名称", async () => {
  const { items } = await renderMenu([
    { label: "终端与目录跟随", checked: "mixed", run() {} },
    { label: "显示隐藏文件", checked: true, run() {} },
    { label: "新建文件", run() {} },
  ]);
  expect(items().map((item) => [item.getAttribute("aria-checked"), item.querySelector(".ssh-menu-mark")?.textContent, item.querySelector(".ssh-menu-mark")?.getAttribute("aria-hidden")])).toEqual([
    ["mixed", "–", "true"],
    ["true", "✓", "true"],
    [null, "", "true"],
  ]);
  expect(items().map((item) => item.querySelector(":scope > span:not(.ssh-menu-mark)")?.textContent)).toEqual(["终端与目录跟随", "显示隐藏文件", "新建文件"]);
});

/** 模拟没有 Popover API 的独立 Web：移除 showPopover/hidePopover 后探测走脚本回退。 */
function withoutPopover() {
  Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
}
const menuEntries = (run = () => {}): MenuEntry[] => [
  { label: "新建文件", run },
  { label: "停用项", disabled: true, run() {} },
  { label: "显示隐藏文件", checked: false, run },
];
const pointerdown = (target: Element) => target.dispatchEvent(new Event("pointerdown", { bubbles: true }));

test("无 Popover API：菜单没有 popover 属性和 command 触发器，默认关闭并标记为脚本回退", async () => {
  withoutPopover();
  const { trigger, menu } = await renderMenu(menuEntries());
  expect(menu.hasAttribute("popover")).toBe(false);
  expect(menu.getAttribute("data-fallback")).toBe("true");
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(menu.getAttribute("role")).toBe("menu");
  expect(trigger.hasAttribute("commandfor")).toBe(false);
  expect(trigger.hasAttribute("popovertarget")).toBe(false);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});

test("无 Popover API：触发器切换 data-open 与 aria-expanded，并按视口定位为 fixed 坐标", async () => {
  withoutPopover();
  const { trigger, menu } = await renderMenu(menuEntries());
  await act(async () => trigger.click());
  expect(menu.getAttribute("data-open")).toBe("true");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(menu.style.position).toBe("fixed");
  expect(Number.parseFloat(menu.style.top)).toBeGreaterThanOrEqual(8);
  expect(Number.parseFloat(menu.style.left)).toBeGreaterThanOrEqual(8);
  await act(async () => trigger.click());
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});

test("无 Popover API：键盘打开进入首个可用项，方向键、Home、End 循环并跳过禁用项，ArrowDown 可从触发器打开", async () => {
  withoutPopover();
  const { trigger, menu, items } = await renderMenu(menuEntries());
  await act(async () => void key(trigger, "ArrowDown"));
  const [first, , last] = items();
  expect(menu.getAttribute("data-open")).toBe("true");
  expect(document.activeElement).toBe(first);
  await act(async () => void key(first!, "ArrowDown"));
  expect(document.activeElement).toBe(last);
  await act(async () => void key(last!, "ArrowDown"));
  expect(document.activeElement).toBe(first);
  await act(async () => void key(first!, "ArrowUp"));
  expect(document.activeElement).toBe(last);
  await act(async () => void key(last!, "Home"));
  expect(document.activeElement).toBe(first);
  await act(async () => void key(first!, "End"));
  expect(document.activeElement).toBe(last);
});

test("无 Popover API：Esc 关闭并把焦点还给触发器，且不再向外冒泡给抽屉等上层", async () => {
  withoutPopover();
  const outer = vi.fn();
  document.addEventListener("keydown", outer);
  const { trigger, menu, items } = await renderMenu(menuEntries());
  await act(async () => trigger.click());
  await act(async () => items()[0]!.focus());
  await act(async () => void key(items()[0]!, "Escape"));
  document.removeEventListener("keydown", outer);
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(outer).not.toHaveBeenCalled();
});

test("无 Popover API：外点关闭并回焦触发器，菜单内按下不关闭", async () => {
  withoutPopover();
  const { trigger, menu, items } = await renderMenu(menuEntries());
  await act(async () => trigger.click());
  await act(async () => items()[0]!.focus());
  await act(async () => void pointerdown(items()[0]!));
  expect(menu.getAttribute("data-open")).toBe("true");
  await act(async () => void pointerdown(trigger));
  expect(menu.getAttribute("data-open")).toBe("true");
  await act(async () => void pointerdown(document.body));
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(document.activeElement).toBe(trigger);
});

test("无 Popover API：点选条目先收起、回焦触发器再执行动作；Space 切换勾选项且保持打开；Tab 收起", async () => {
  withoutPopover();
  const run = vi.fn(() => {
    expect(document.activeElement).toBe(trigger);
  });
  const toggle = vi.fn();
  const { trigger, menu, items } = await renderMenu([
    { label: "新建文件", run },
    { label: "显示隐藏文件", checked: false, run: toggle },
  ]);
  await act(async () => trigger.click());
  await act(async () => void key(items()[1]!, " "));
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(menu.getAttribute("data-open")).toBe("true");
  await act(async () => items()[0]!.click());
  await act(async () => Promise.resolve());
  expect(menu.hasAttribute("data-open")).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(run).toHaveBeenCalledTimes(1);
  await act(async () => trigger.click());
  await act(async () => void key(items()[0]!, "Tab"));
  expect(menu.hasAttribute("data-open")).toBe(false);
});

test("无 Popover API：鼠标打开后焦点从触发器移到菜单之外（Tab / Shift+Tab）即收起；移进菜单本身不收起", async () => {
  withoutPopover();
  const outside = document.createElement("button");
  document.body.append(outside);
  try {
    const { trigger, menu, items } = await renderMenu(menuEntries());
    const leave = (from: Element, to: Element | null) => from.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: to }));
    await act(async () => trigger.click());
    expect(menu.getAttribute("data-open")).toBe("true");
    // 焦点移到菜单条目：仍在菜单系统里。
    await act(async () => void leave(trigger, items()[0]!));
    expect(menu.getAttribute("data-open")).toBe("true");
    // 焦点离开文档时也收起。
    await act(async () => void leave(trigger, null));
    expect(menu.hasAttribute("data-open")).toBe(false);
    // Tab 离开触发器到页面其他控件。
    await act(async () => trigger.click());
    await act(async () => void key(trigger, "Tab"));
    expect(menu.hasAttribute("data-open")).toBe(false);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    // 重新打开后 Shift+Tab 从菜单条目回到菜单外的控件同样收起。
    await act(async () => trigger.click());
    expect(menu.getAttribute("data-open")).toBe("true");
    await act(async () => void leave(items()[0]!, outside));
    expect(menu.hasAttribute("data-open")).toBe(false);
  } finally {
    outside.remove();
  }
});
