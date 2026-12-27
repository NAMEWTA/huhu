// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { defaultDashboardBoard, homeWidgetType, kernelHomeWidgets, type HomeWidgetDefinition } from "@huhu/contracts";
import { MotionProvider, controlMotion } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../ui/test/fake-animate.js";
import { DashboardCatalog } from "../src/home/DashboardCatalog.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let reduced = false;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reduced = false;
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const definitions = new Map<string, HomeWidgetDefinition>(
  [kernelHomeWidgets.focus, kernelHomeWidgets.habits].map((definition) => [
    homeWidgetType(definition.owner, definition.id),
    definition,
  ]),
);
const focusType = homeWidgetType("kernel", "focus");
const habitsType = homeWidgetType("kernel", "habits");

async function open(overrides: Partial<Parameters<typeof DashboardCatalog>[0]> = {}) {
  const props = {
    open: true,
    definitions,
    instances: [] as Parameters<typeof DashboardCatalog>[0]["instances"],
    allowed: (type: string) => type !== habitsType,
    unavailableReason: (type: string) => (type === habitsType ? "习惯所在的插件已停用" : ""),
    sourceName: (owner: string) => (owner === "kernel" ? "工作台" : owner),
    onAdd: vi.fn(),
    onRestore: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  await act(async () =>
    root.render(
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        <DashboardCatalog {...props} />
      </MotionProvider>,
    ),
  );
  await act(async () => vi.dynamicImportSettled());
  return props;
}

const card = (name: string) =>
  [...container.querySelectorAll<HTMLElement>("article")].find(
    (element) =>
      element.getAttribute("aria-labelledby") &&
      element.querySelector('[role="heading"][aria-level="3"]')?.textContent === name,
  )!;
const trigger = (name: string) => card(name).querySelector<HTMLButtonElement>(".hu-dashboard-flip-trigger > button")!;
const faces = (name: string) =>
  [...card(name).querySelectorAll<HTMLElement>(".hu-dashboard-flip-face")] as [HTMLElement, HTMLElement];

test("默认显示正面；点击触发器翻到背面查看来源和推荐尺寸，只有当前面对读屏可见", async () => {
  await open();
  const [front, back] = faces("专注");
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  expect(trigger("专注").getAttribute("aria-pressed")).toBe("false");
  const hitArea = card("专注").querySelector("label")!;
  expect(hitArea.control).toBe(trigger("专注"));
  expect(hitArea.querySelector("button")).toBeNull();
  expect(hitArea.firstElementChild?.classList.contains(controlMotion.transform)).toBe(true);

  expect(front.hasAttribute("inert")).toBe(false);
  expect(back.hasAttribute("inert")).toBe(true);
  expect(back.getAttribute("aria-hidden")).toBe("true");
  expect(front.getAttribute("aria-hidden")).toBeNull();

  trigger("专注").focus();
  await act(async () => trigger("专注").click());
  expect(card("专注").dataset["flipped"]).toBe("true");
  expect(trigger("专注").getAttribute("aria-pressed")).toBe("true");
  expect(front.hasAttribute("inert")).toBe(true);
  expect(front.getAttribute("aria-hidden")).toBe("true");
  expect(back.hasAttribute("inert")).toBe(false);
  expect(back.getAttribute("aria-hidden")).toBeNull();
  expect(back.textContent).toContain("来源 工作台");
  expect(back.textContent).toContain("推荐尺寸 3 × 2");
  // The trigger is outside both faces, so one focus stop survives the flip and the label does not change.
  expect(document.activeElement).toBe(trigger("专注"));
  expect(trigger("专注").getAttribute("aria-label")).toBe("查看 专注 的参数");
  expect(faces("专注").some((face) => face.contains(trigger("专注")))).toBe(false);

  await act(async () => trigger("专注").click());
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  expect(front.hasAttribute("inert")).toBe(false);
  expect(back.hasAttribute("inert")).toBe(true);
});

test("点击卡片本体（正面或背面）也会翻面，添加与恢复按钮保持独立不触发翻面", async () => {
  const hidden = { ...defaultDashboardBoard().instances[3]!, hidden: true };
  const props = await open({ instances: [hidden] });
  const [front, back] = faces("专注");
  await act(async () => front.querySelector<HTMLElement>(":scope > span:nth-child(2)")!.click());
  expect(card("专注").dataset["flipped"]).toBe("true");
  expect(trigger("专注").getAttribute("aria-pressed")).toBe("true");
  expect(front.hasAttribute("inert")).toBe(true);
  expect(back.hasAttribute("inert")).toBe(false);
  await act(async () => back.querySelector<HTMLElement>(":scope > span:nth-child(2)")!.click());
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  expect(back.hasAttribute("inert")).toBe(true);

  // Actions never flip the card; the trigger flips it exactly once.
  const buttons = [...card("专注").querySelectorAll<HTMLButtonElement>("button")];
  await act(async () => buttons.find((button) => button.getAttribute("aria-label") === "恢复隐藏卡片 专注")!.click());
  expect(props.onRestore).toHaveBeenCalledTimes(1);
  await act(async () =>
    [...card("习惯").querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.getAttribute("aria-label") === "当前不可用 习惯")!
      .click(),
  );
  expect(props.onAdd).not.toHaveBeenCalled();
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  await act(async () => trigger("专注").click());
  expect(card("专注").dataset["flipped"]).toBe("true");
  // Other cards stay put.
  expect(card("习惯").dataset["flipped"]).toBeUndefined();
});

test("选中文字时点击卡片本体不会翻面", async () => {
  await open();
  const paragraph = faces("专注")[0].querySelector<HTMLElement>(":scope > span:nth-child(2)")!;
  const getSelection = vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "选中的文字" } as Selection);
  await act(async () => paragraph.click());
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  getSelection.mockRestore();
  await act(async () => paragraph.click());
  expect(card("专注").dataset["flipped"]).toBe("true");
});

test("中途快速再次点击立即反向，各张卡片互不影响", async () => {
  await open();
  await act(async () => {
    trigger("专注").click();
    trigger("专注").click();
    trigger("专注").click();
  });
  expect(card("专注").dataset["flipped"]).toBe("true");
  await act(async () => trigger("专注").click());
  expect(card("专注").dataset["flipped"]).toBeUndefined();
  expect(card("习惯").dataset["flipped"]).toBeUndefined();
});

test("插件不可用时仍可翻面阅读参数，添加按钮保持禁用", async () => {
  await open();
  await act(async () => trigger("习惯").click());
  const [, back] = faces("习惯");
  expect(back.hasAttribute("inert")).toBe(false);
  expect(back.textContent).toContain("推荐尺寸 3 × 2");
  expect(back.textContent).toContain("当前不可用：习惯所在的插件已停用");
  const add = [...card("习惯").querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.getAttribute("aria-label") === "当前不可用 习惯",
  )!;
  expect(add.disabled).toBe(true);
});

test("翻到背面后添加与恢复隐藏卡片仍可操作", async () => {
  const hidden = { ...defaultDashboardBoard().instances[3]!, hidden: true };
  const props = await open({ instances: [hidden] });
  expect(hidden.widgetType).toBe(focusType);
  await act(async () => trigger("专注").click());
  const buttons = [...card("专注").querySelectorAll<HTMLButtonElement>("button")];
  const restore = buttons.find((button) => button.getAttribute("aria-label") === "恢复隐藏卡片 专注")!;
  await act(async () => restore.click());
  expect(props.onRestore).toHaveBeenCalledWith(hidden);

  await act(async () => trigger("习惯").click());
  expect(card("习惯").querySelector(".hu-dashboard-flip-face:not([inert])")?.textContent).toContain("参数");
});

test("翻面时添加按钮在背面可达并添加对应定义", async () => {
  const props = await open();
  await act(async () => trigger("专注").click());
  const add = [...card("专注").querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.getAttribute("aria-label") === "添加 专注",
  )!;
  expect(add.closest(".hu-dashboard-flip-face")).toBeNull();
  await act(async () => add.click());
  expect(props.onAdd).toHaveBeenCalledWith(kernelHomeWidgets.focus);
});

test("减少动效：标记为不旋转，仍直接切换正反两面的可读性", async () => {
  reduced = true;
  await open();
  expect(card("专注").dataset["reduced"]).toBe("true");
  const [front, back] = faces("专注");
  await act(async () => trigger("专注").click());
  expect(card("专注").dataset["flipped"]).toBe("true");
  expect(front.hasAttribute("inert")).toBe(true);
  expect(back.hasAttribute("inert")).toBe(false);
});

test("搜索仍按来源与说明筛选，空结果提示保持", async () => {
  await open();
  const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "不存在的卡片");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(container.textContent).toContain("没有符合条件的卡片。");
  expect(container.querySelectorAll("article")).toHaveLength(0);
});

test("关闭的卡片目录不枚举定义或检查权限，实际打开时按最新定义和权限渲染", async () => {
  const catalog = new Map(definitions);
  const values = vi.spyOn(catalog, "values");
  const sourceName = vi.fn((owner: string) => (owner === "kernel" ? "工作台" : owner));
  const allowed = vi.fn((type: string) => type !== habitsType);
  const props = await open({ open: false, definitions: catalog, allowed, sourceName });
  await open({ ...props, instances: [...props.instances] });
  expect(container.querySelector("dialog")).toBeNull();
  expect(values).not.toHaveBeenCalled();
  expect(sourceName).not.toHaveBeenCalled();
  expect(allowed).not.toHaveBeenCalled();

  catalog.delete(focusType);
  await open({ ...props, open: true });
  expect(values).toHaveBeenCalled();
  expect(sourceName).toHaveBeenCalledWith("kernel");
  expect(allowed).toHaveBeenCalledWith(habitsType);
  expect(allowed).not.toHaveBeenCalledWith(focusType);
  expect(container.querySelectorAll("article")).toHaveLength(1);
  expect(card("习惯").querySelector<HTMLButtonElement>('[aria-label="当前不可用 习惯"]')?.disabled).toBe(true);

  await open({ ...props, open: false });
  expect(container.querySelector("dialog")).toBeNull();
  values.mockClear();
  allowed.mockClear();
  sourceName.mockClear();
  await open({ ...props, instances: [...props.instances] });
  expect(values).not.toHaveBeenCalled();
  expect(allowed).not.toHaveBeenCalled();
  expect(sourceName).not.toHaveBeenCalled();
});

test("卡片目录的原生退出保留筛选，快速重开复用输入节点并在最终关闭后归焦", async () => {
  const animations = installFakeAnimate();
  const invoker = document.body.appendChild(document.createElement("button"));
  const finish = () =>
    act(async () => {
      for (const animation of animations) animation.finish();
    });
  try {
    invoker.focus();
    const props = await open();
    await finish();
    const field = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(field);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "专注");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.querySelectorAll("article")).toHaveLength(1);

    await open({ ...props, open: false });
    const dialog = container.querySelector("dialog")!;
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    expect(dialog.contains(field)).toBe(true);
    expect(field.value).toBe("专注");
    await open({ ...props, open: true });
    expect(container.querySelector("dialog")).toBe(dialog);
    expect(container.querySelector('input[type="search"]')).toBe(field);
    expect(field.value).toBe("");
    expect(container.querySelectorAll("article")).toHaveLength(2);
    expect(document.activeElement).toBe(field);
    await finish();

    await open({ ...props, open: false });
    await finish();
    expect(container.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(invoker);
  } finally {
    invoker.remove();
    removeFakeAnimate();
  }
});
