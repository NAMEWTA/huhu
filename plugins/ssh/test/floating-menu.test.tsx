import { ActionMenuButton, type ActionMenuEntry } from "@huhu/ui";
// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FileAddressBar } from "../src/ui/FileAddressBar.js";
import { Toolbar } from "../src/ui/Toolbar.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const key = (target: Element, name: string) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));

async function renderMenu(entries: readonly ActionMenuEntry[]) {
  await act(() => root.render(<ActionMenuButton label="更多" entries={entries} />));
  const trigger = container.querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!;
  return { trigger, items: () => [...menu()!.querySelectorAll<HTMLButtonElement>("[role^='menuitem']")] };
}

const menu = () => document.querySelector<HTMLElement>("[role='menu'][aria-label='更多']");
const pointerdown = (target: Element) => target.dispatchEvent(new Event("pointerdown", { bubbles: true }));

test("更多菜单默认关闭，触发器可开关；勾选项使用 menuitemcheckbox 与 aria-checked", async () => {
  const { trigger, items } = await renderMenu([
    { label: "新建文件", run() {} },
    "separator",
    { label: "显示隐藏文件", checked: true, run() {} },
    { label: "终端与目录跟随", checked: false, run() {} },
  ]);
  expect(menu()).toBeNull();
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(trigger.getAttribute("title")).toBe("更多");
  await act(async () => trigger.click());
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(trigger.getAttribute("aria-controls")).toBe(menu()?.id);
  expect(items().map((item) => [item.getAttribute("role"), item.getAttribute("aria-checked")])).toEqual([
    ["menuitem", null],
    ["menuitemcheckbox", "true"],
    ["menuitemcheckbox", "false"],
  ]);
  expect(menu()?.querySelectorAll("[role='separator']")).toHaveLength(1);
  await act(async () => trigger.click());
  expect(menu()).toBeNull();
});

test("方向键、Home 与 End 在可用条目间循环，禁用项被跳过", async () => {
  const { trigger, items } = await renderMenu([
    { label: "一", run() {} },
    { label: "二", disabled: true, run() {} },
    { label: "三", run() {} },
  ]);
  await act(async () => void key(trigger, "ArrowDown"));
  const [first, third] = items().filter((item) => !item.disabled);
  expect(document.activeElement).toBe(first);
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
  expect(menu()?.querySelectorAll("[disabled]")).toHaveLength(1);
});

test("激活条目后菜单收起、焦点回到触发器并执行动作；Space 切换勾选项且菜单保持打开", async () => {
  const run = vi.fn();
  const toggle = vi.fn();
  const { trigger, items } = await renderMenu([
    { label: "新建文件", run },
    { label: "显示隐藏文件", checked: false, run: toggle },
  ]);
  await act(async () => trigger.click());
  await act(async () => void key(items()[1]!, " "));
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(menu()).not.toBeNull();
  await act(async () => items()[0]!.click());
  await act(async () => Promise.resolve());
  expect(menu()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(run).toHaveBeenCalledTimes(1);
  await act(async () => trigger.click());
  await act(async () => void key(items()[0]!, "Tab"));
  expect(menu()).toBeNull();
});

test("普通操作在原生激活回合派发一次，不等待退出动画，焦点交接不倒退", async () => {
  let finish!: () => void;
  const exit = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const order: string[] = [];
  const next = document.createElement("button");
  container.after(next);
  try {
    const { trigger, items } = await renderMenu([
      {
        label: "查看",
        run: () => {
          order.push("run");
          next.focus();
        },
      },
    ]);
    await act(async () => trigger.click());
    const entry = items()[0]!;
    const surface = entry.closest<HTMLElement>(".hu-anchored-popover")!;
    Object.defineProperty(surface, "getAnimations", { value: () => [{ finished: exit }] });
    await act(() => {
      order.push("before");
      entry.click();
      entry.click();
      order.push("returned");
    });
    expect(order).toEqual(["before", "run", "returned"]);
    expect(document.activeElement).toBe(next);
    await act(async () => finish());
    expect(document.activeElement).toBe(next);
  } finally {
    finish();
    next.remove();
  }
});

test("勾选项忽略合成、229 与长按重复，正常 Space 保留当前菜单", async () => {
  const toggle = vi.fn();
  const { trigger, items } = await renderMenu([{ label: "选项", checked: "mixed", run: toggle }]);
  await act(async () => trigger.click());
  const item = items()[0]!;
  for (const extra of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) {
    await act(
      () =>
        void item.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true, ...extra })),
    );
  }
  expect(toggle).not.toHaveBeenCalled();
  await act(() => void key(item, " "));
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(item.getAttribute("aria-checked")).toBe("mixed");
  expect(menu()).not.toBeNull();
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
        <ActionMenuButton label="更多" entries={[{ label: "新建文件", run() {} }]} />
      </Toolbar>,
    ),
  );
  const toolbar = container.querySelector("[role='toolbar']")!;
  expect(toolbar.getAttribute("aria-label")).toBe("远端文件操作");
  const buttons = [...toolbar.querySelectorAll<HTMLButtonElement>(":scope > button")];
  const [upload, , search, more] = [
    buttons[0]!,
    buttons[1]!,
    buttons[2]!,
    toolbar.querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!,
  ];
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
  await act(async () => more.click());
  const item = menu()!.querySelector<HTMLButtonElement>("[role='menuitem']")!;
  await act(async () => item.focus());
  await act(async () => void key(item, "ArrowRight"));
  expect(document.activeElement).toBe(item);
});

test("地址栏：根目录与无历史时按钮禁用；点击空白切换为单行完整路径，Esc 取消并回到原处", async () => {
  const navigate = vi.fn(async () => true);
  const render = (props: Partial<Parameters<typeof FileAddressBar>[0]> = {}) =>
    act(() =>
      root.render(
        <FileAddressBar
          path="/home/wta"
          ready
          canBack={false}
          canForward
          canUp
          refreshDisabled={false}
          onBack={() => {}}
          onForward={() => {}}
          onUp={() => {}}
          onRefresh={() => {}}
          onNavigate={navigate}
          {...props}
        />,
      ),
    );
  await render();
  const label = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label='${name}']`)!;
  expect(label("后退").disabled).toBe(true);
  expect(label("前进").disabled).toBe(false);
  expect(label("上级").disabled).toBe(false);
  expect(label("刷新目录").title).toBe("刷新目录");
  expect(container.querySelector("[data-testid='files-path']")?.textContent).toBe("/home/wta");
  expect([...container.querySelectorAll("nav button:not([aria-label])")].map((item) => item.textContent)).toEqual([
    "/",
    "home",
    "wta",
  ]);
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
  await act(() =>
    root.render(
      <FileAddressBar
        path="/home/wta"
        ready
        canBack
        canForward
        canUp
        refreshDisabled={false}
        onBack={() => {}}
        onForward={() => {}}
        onUp={() => {}}
        onRefresh={() => {}}
        onNavigate={navigate}
      />,
    ),
  );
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
    await act(async () =>
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );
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
  const { trigger, items } = await renderMenu([
    { label: "终端与目录跟随", checked: "mixed", run() {} },
    { label: "显示隐藏文件", checked: true, run() {} },
    { label: "新建文件", run() {} },
  ]);
  await act(async () => trigger.click());
  expect(
    items().map((item) => [
      item.getAttribute("aria-checked"),
      item.querySelector(".hu-action-menu-mark")?.textContent,
      item.querySelector(".hu-action-menu-mark")?.getAttribute("aria-hidden"),
    ]),
  ).toEqual([
    ["mixed", "–", "true"],
    ["true", "✓", "true"],
    [null, "", "true"],
  ]);
  expect(items().map((item) => item.querySelector(":scope > .hu-action-menu-label")?.textContent)).toEqual([
    "终端与目录跟随",
    "显示隐藏文件",
    "新建文件",
  ]);
});

test("Escape 在菜单内消费，回焦触发器；外点和焦点离开也收起菜单", async () => {
  const outer = vi.fn();
  const outside = document.createElement("button");
  document.body.append(outside);
  document.addEventListener("keydown", outer);
  try {
    const { trigger, items } = await renderMenu([{ label: "新建文件", run() {} }]);
    await act(async () => trigger.click());
    await act(async () => void pointerdown(items()[0]!));
    expect(menu()).not.toBeNull();
    await act(async () => void key(items()[0]!, "Escape"));
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(outer).not.toHaveBeenCalled();
    await act(async () => trigger.click());
    await act(async () => void pointerdown(outside));
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await act(async () => trigger.click());
    await act(async () => outside.focus());
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(outside);
  } finally {
    document.removeEventListener("keydown", outer);
    outside.remove();
  }
});
