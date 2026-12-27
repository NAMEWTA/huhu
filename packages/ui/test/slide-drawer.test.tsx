// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, createRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ContextMenu, Hint, MOTION_TOKENS, MotionProvider, SlideDrawer, type SlideDrawerProps } from "../src/index.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];
let trigger: HTMLButtonElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  animations = installFakeAnimate();
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  trigger = host.appendChild(document.createElement("button"));
  trigger.textContent = "打开";
  trigger.focus();
  root = createRoot(host.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.unstubAllGlobals();
});

const dialog = () => document.querySelector<HTMLDialogElement>("dialog");
const base: Omit<SlideDrawerProps, "open" | "children"> = { title: "工作台导航", onClose: () => undefined };
async function render(
  props: Partial<SlideDrawerProps> & { open: boolean },
  preference: "system" | "reduced" | "full" = "full",
) {
  await act(async () => {
    root.render(
      <MotionProvider preference={preference}>
        <SlideDrawer {...base} {...props}>
          <button type="button" data-testid="first">
            首页
          </button>
          <button type="button" data-testid="second">
            邮件
          </button>
        </SlideDrawer>
      </MotionProvider>,
    );
  });
}
const settle = () =>
  act(async () =>
    animations.filter((animation) => animation.state === "running").forEach((animation) => animation.finish()),
  );
const rect = (element: Element, box: { left: number; right: number; top: number; bottom: number }) => {
  element.getBoundingClientRect = () => ({
    ...box,
    width: box.right - box.left,
    height: box.bottom - box.top,
    x: box.left,
    y: box.top,
    toJSON: () => ({}),
  });
};

test("顶部灵动岛从胶囊展开并收回，减动切换立即交还焦点", async () => {
  await render({ open: true, side: "top" });
  expect(dialog()?.dataset.side).toBe("top");
  const enter = animations[0]!;
  expect(enter.options.duration).toBe(MOTION_TOKENS.settle);
  // No measurable capsule exists in this fixture: do not fabricate an 84×30 origin.
  expect(enter.frames[0]).toMatchObject({ opacity: 0, transform: "none" });
  expect(enter.frames[1]).toMatchObject({ clipPath: "inset(0 round 26px)" });
  await settle();
  await render({ open: false, side: "top" });
  expect(animations.at(-1)?.frames).toEqual([...enter.frames].reverse());
  expect(dialog()?.hasAttribute("inert")).toBe(true);
  await render({ open: false, side: "top" }, "reduced");
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
const press = (target: Element, type: string, clientX: number, clientY = 20) =>
  act(async () => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY })));

test("06 打开：左缘滑入 180ms ease-out，初始焦点由调用方指定", async () => {
  const initial = createRef<HTMLButtonElement>();
  await render({ open: true });
  expect(dialog()!.hasAttribute("open")).toBe(true);
  expect(dialog()!.dataset.side).toBe("left");
  expect(animations[0]).toMatchObject({
    frames: [{ transform: "translateX(-100%)" }, { transform: "none" }],
    options: { duration: 180, easing: MOTION_TOKENS.easeSpringSmooth },
  });

  await render({ open: false });
  await settle();
  await render({ open: true, side: "right", initialFocusRef: initial });
  expect(dialog()!.dataset.side).toBe("right");
  expect(animations.at(-1)!.frames[0]).toEqual({ transform: "translateX(20px)", opacity: 0 });
});

test("桌面抽屉按实际标题栏下缘避让，缩放和软键盘变化重新测量，关闭后停止监听", async () => {
  host.className = "hu-app";
  const titlebar = host.appendChild(document.createElement("header"));
  titlebar.dataset.platform = "win32";
  rect(titlebar, { left: 0, right: 1000, top: 2, bottom: 46.5 });
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 850 });
  vi.stubGlobal("visualViewport", viewport);
  await render({ open: true, side: "right", variant: "panel" }, "reduced");
  const drawer = dialog()!;
  const chrome = () => drawer.style.getPropertyValue("--hu-drawer-chrome");
  expect(chrome()).toBe("47px");
  rect(titlebar, { left: 0, right: 0, top: 0, bottom: 0 });
  resize();
  expect(chrome()).toBe("40px");
  titlebar.style.setProperty("--shell-window-height", "44px");
  resize();
  expect(chrome()).toBe("44px");
  rect(titlebar, { left: 0, right: 640, top: 0, bottom: 56 });
  resize();
  expect(chrome()).toBe("56px");
  // Read viewport geometry against one frame of bounds, before writing any new inset.
  const previousBounds: string[][] = [];
  Object.defineProperty(viewport, "height", {
    get() {
      previousBounds.push([chrome(), drawer.style.getPropertyValue("--hu-drawer-viewport-top")]);
      return 390;
    },
  });
  rect(titlebar, { left: 0, right: 640, top: 0, bottom: 60 });
  viewport.offsetTop = 60;
  viewport.dispatchEvent(new Event("resize"));
  expect(previousBounds).toEqual([["56px", "0px"]]);
  expect(chrome()).toBe("60px");
  expect(drawer.style.getPropertyValue("--hu-drawer-viewport-top")).toBe("60px");
  expect(drawer.style.getPropertyValue("--hu-drawer-viewport-bottom")).toBe("450px");
  await render({ open: false }, "reduced");
  expect(disconnect).toHaveBeenCalled();
  viewport.offsetTop = 100;
  viewport.dispatchEvent(new Event("resize"));
  expect(previousBounds).toHaveLength(1);
  expect(drawer.style.getPropertyValue("--hu-drawer-viewport-bottom")).toBe("450px");
});

test("Web 标题栏无桌面平台标记，抽屉不额外占用窗控高度", async () => {
  host.className = "hu-app";
  const titlebar = host.appendChild(document.createElement("header"));
  rect(titlebar, { left: 0, right: 390, top: 0, bottom: 40 });
  await render({ open: true, side: "right" }, "reduced");
  expect(dialog()!.style.getPropertyValue("--hu-drawer-chrome")).toBe("");
});

test("初始焦点引用生效", async () => {
  const ref = createRef<HTMLButtonElement>();
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <SlideDrawer {...base} open initialFocusRef={ref}>
          <button type="button">甲</button>
          <button type="button" ref={ref}>
            乙
          </button>
        </SlideDrawer>
      </MotionProvider>,
    ),
  );
  expect(document.activeElement).toBe(ref.current);
});

test("Esc 只发出关闭请求；父级关闭后滑出 140ms，结束才关闭对话框、恢复触发器焦点并通知 onClosed", async () => {
  const onClose = vi.fn();
  const onClosed = vi.fn();
  const returnFocusRef = { current: trigger };
  await render({ open: true, onClose, onClosed, returnFocusRef });
  await settle();
  dialog()!.querySelector<HTMLElement>('[data-testid="first"]')!.focus();

  const cancel = new Event("cancel", { cancelable: true });
  await act(async () => void dialog()!.dispatchEvent(cancel));
  expect(cancel.defaultPrevented).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(dialog()!.hasAttribute("open")).toBe(true);

  await render({ open: false, onClose, onClosed, returnFocusRef });
  const exit = animations.at(-1)!;
  expect(exit).toMatchObject({
    frames: [{ transform: "none" }, { transform: "translateX(-100%)" }],
    options: { duration: 140, easing: "cubic-bezier(0.32, 0, 0.67, 0)" },
  });
  expect(dialog()!.hasAttribute("data-closing")).toBe(true);
  expect(onClosed).not.toHaveBeenCalled();

  await settle();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("遮罩只接受同一主指针的完整外按外放", async () => {
  const onClose = vi.fn();
  await render({ open: true, onClose });
  const element = dialog()!;
  rect(element, { left: 0, right: 320, top: 0, bottom: 600 });
  const point = (type: string, pointerId: number, button = 0) =>
    act(
      () =>
        void element.dispatchEvent(
          Object.assign(new MouseEvent(type, { bubbles: true, clientX: 500, clientY: 20, button }), {
            pointerId,
            isPrimary: true,
          }),
        ),
    );
  await point("pointerdown", 1);
  await point("pointerup", 2);
  await point("pointerdown", 3, 2);
  await point("pointerup", 3, 2);
  expect(onClose).not.toHaveBeenCalled();
  await point("pointerdown", 4);
  await point("pointerup", 4);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("遮罩与关闭按钮关闭；点在抽屉内部不关闭；忙碌时全部忽略", async () => {
  const onClose = vi.fn();
  await render({ open: true, onClose });
  const element = dialog()!;
  rect(element, { left: 0, right: 320, top: 0, bottom: 600 });

  await press(element, "pointerdown", 200);
  await press(element, "pointerup", 200);
  expect(onClose).not.toHaveBeenCalled();

  await press(element, "pointerdown", 500);
  await press(element, "pointerup", 500);
  expect(onClose).toHaveBeenCalledTimes(1);

  await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!.click());
  expect(onClose).toHaveBeenCalledTimes(2);

  await render({ open: true, onClose, busy: true });
  await press(element, "pointerdown", 500);
  await press(element, "pointerup", 500);
  const cancel = new Event("cancel", { cancelable: true });
  await act(async () => void element.dispatchEvent(cancel));
  expect(cancel.defaultPrevented).toBe(true);
  expect(document.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!.disabled).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(2);
});

test("输入法合成期间的 Esc 留给输入法", async () => {
  await render({ open: true });
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, isComposing: true });
  await act(async () => void dialog()!.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
});

test("减少动效：没有动画，关闭立即完成并恢复焦点", async () => {
  const onClosed = vi.fn();
  const returnFocusRef = { current: trigger };
  await render({ open: true, onClosed, returnFocusRef }, "reduced");
  expect(animations).toHaveLength(0);
  await render({ open: false, onClosed, returnFocusRef }, "reduced");
  expect(animations).toHaveLength(0);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("滑出途中偏好改为减少动效：立刻完成", async () => {
  const onClosed = vi.fn();
  await render({ open: true, onClosed });
  await settle();
  await render({ open: false, onClosed });
  expect(dialog()).not.toBeNull();
  await render({ open: false, onClosed }, "reduced");
  await act(async () => undefined);
  expect(dialog()).toBeNull();
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("滑出途中重新打开：取消离场，不触发 onClosed", async () => {
  const onClosed = vi.fn();
  await render({ open: true, onClosed });
  await settle();
  await render({ open: false, onClosed });
  const exit = animations.at(-1)!;
  await render({ open: true, onClosed });
  expect(exit.state).toBe("cancelled");
  expect(dialog()!.hasAttribute("open")).toBe(true);
  expect(dialog()!.hasAttribute("data-closing")).toBe(false);
  await settle();
  expect(onClosed).not.toHaveBeenCalled();
});

test("同屏互斥：后打开的抽屉请求先打开的抽屉关闭", async () => {
  const closeFirst = vi.fn();
  const closeSecond = vi.fn();
  const pair = (firstOpen: boolean, secondOpen: boolean) =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <SlideDrawer {...base} title="导航" open={firstOpen} onClose={closeFirst}>
            内容
          </SlideDrawer>
          <SlideDrawer {...base} title="通知" side="right" open={secondOpen} onClose={closeSecond}>
            内容
          </SlideDrawer>
        </MotionProvider>,
      ),
    );
  await pair(true, false);
  await pair(true, true);
  expect(closeFirst).toHaveBeenCalledTimes(1);
  expect(closeSecond).not.toHaveBeenCalled();
});

const openDialogs = () => document.querySelectorAll("dialog[open]");
const duo = (
  props: {
    first: Partial<SlideDrawerProps> & { open: boolean };
    second: Partial<SlideDrawerProps> & { open: boolean };
  },
  preference: "reduced" | "full" = "full",
) =>
  act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        <SlideDrawer {...base} title="导航" {...props.first}>
          内容
        </SlideDrawer>
        <SlideDrawer {...base} title="通知" side="right" {...props.second}>
          内容
        </SlideDrawer>
      </MotionProvider>,
    ),
  );

test("互斥：前一只正忙时后一只不打开，只通知它的所有者关闭，任何时刻最多一个原生模态", async () => {
  const closeSecond = vi.fn();
  await duo({ first: { open: true, busy: true }, second: { open: false } });
  await settle();
  expect(openDialogs()).toHaveLength(1);
  await duo({ first: { open: true, busy: true }, second: { open: true, onClose: closeSecond } });
  expect(closeSecond).toHaveBeenCalledTimes(1);
  expect(openDialogs()).toHaveLength(1);
  expect(document.querySelector("dialog[open] h2")?.textContent).toBe("导航");
  await duo({ first: { open: true, busy: true }, second: { open: false } });
  expect(openDialogs()).toHaveLength(1);
});

test("互斥：前一只接受关闭但所有者没有立刻撤下它时，后一只打开前它已被立即关闭", async () => {
  const closeFirst = vi.fn();
  await duo({ first: { open: true, onClose: closeFirst }, second: { open: false } });
  await settle();
  await duo({ first: { open: true, onClose: closeFirst }, second: { open: true } });
  expect(closeFirst).toHaveBeenCalledTimes(1);
  expect(openDialogs()).toHaveLength(1);
  expect(document.querySelector("dialog[open] h2")?.textContent).toBe("通知");
});

test("互斥：前一只正在播放退出时，后一只打开会立刻结束它，onClosed 只调用一次，同一时刻只有一个模态", async () => {
  const onClosed = vi.fn();
  await duo({ first: { open: true, onClosed }, second: { open: false } });
  await settle();
  await duo({ first: { open: false, onClosed }, second: { open: false } });
  expect(openDialogs()).toHaveLength(1);
  await duo({ first: { open: false, onClosed }, second: { open: true } });
  expect(openDialogs()).toHaveLength(1);
  expect(document.querySelector("dialog[open] h2")?.textContent).toBe("通知");
  expect(onClosed).toHaveBeenCalledTimes(1);
  await settle();
  expect(onClosed).toHaveBeenCalledTimes(1);
  expect(openDialogs()).toHaveLength(1);
});

test("导航抽屉将当前项滚入视口，并在原生归焦后回到指定入口", async () => {
  const initial = createRef<HTMLButtonElement>();
  const scroll = vi.fn();
  const previous = host.appendChild(document.createElement("button"));
  const onClosed = vi.fn();
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementationOnce(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    previous.focus();
  });

  const show = (open: boolean) =>
    act(() =>
      root.render(
        <MotionProvider preference="full">
          <SlideDrawer
            {...base}
            open={open}
            variant="navigation"
            initialFocusRef={initial}
            returnFocusRef={{ current: trigger }}
            onClosed={onClosed}
          >
            <button
              type="button"
              ref={(button) => {
                initial.current = button;
                if (button) button.scrollIntoView = scroll;
              }}
            >
              当前项
            </button>
          </SlideDrawer>
        </MotionProvider>,
      ),
    );

  previous.focus();
  await show(true);
  expect(document.activeElement).toBe(initial.current);
  expect(scroll).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  expect(animations.at(-1)!.options.duration).toBe(240);
  await settle();
  await show(false);
  expect(animations.at(-1)!.options.duration).toBe(200);
  await settle();
  expect(document.activeElement).toBe(trigger);
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("导航抽屉的提示仍挂载时，第一次 Escape 只退子菜单并回到原行", async () => {
  const current = createRef<HTMLButtonElement>();
  const closeDrawer = vi.fn();
  const change = vi.fn();
  const mount = (open: boolean) =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <SlideDrawer {...base} open variant="navigation" initialFocusRef={current} onClose={closeDrawer}>
            <Hint label="当前会话">
              <button type="button" ref={current}>
                原会话
              </button>
            </Hint>
            <ContextMenu
              anchor={current.current}
              open={open}
              onOpenChange={change}
              aria-label="会话操作"
              autoFocus={false}
            >
              <button type="button" role="menuitem">
                编辑
              </button>
            </ContextMenu>
          </SlideDrawer>
        </MotionProvider>,
      ),
    );
  await mount(false);
  expect(dialog()!.querySelector('[role="tooltip"]')?.textContent).toBe("当前会话");
  await mount(true);
  expect(dialog()!.querySelector('[role="menu"]')).not.toBeNull();
  await act(() => {
    current.current!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(closeDrawer).not.toHaveBeenCalled();
  expect(change).toHaveBeenCalledExactlyOnceWith(false);
  await mount(false);
  expect(document.activeElement).toBe(current.current);
  await act(() => {
    current.current!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(closeDrawer).toHaveBeenCalledOnce();
});

test("导航抽屉的当前项显示提示时，Esc 仍请求关闭抽屉", async () => {
  const current = createRef<HTMLButtonElement>();
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <SlideDrawer {...base} open variant="navigation" initialFocusRef={current} onClose={onClose}>
          <Hint label="当前会话">
            <button type="button" ref={current}>
              会话
            </button>
          </Hint>
        </SlideDrawer>
      </MotionProvider>,
    ),
  );
  expect(document.activeElement).toBe(current.current);
  expect(dialog()!.querySelector('[role="tooltip"]')?.textContent).toBe("当前会话");

  await act(() => {
    current.current!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, isComposing: true }),
    );
  });
  expect(onClose).not.toHaveBeenCalled();
  await act(() => {
    current.current!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("窄栏日历横滑不拖动抽屉，下一次点日期仍能触发", async () => {
  const onClose = vi.fn();
  const select = vi.fn();
  await act(() =>
    root.render(
      <SlideDrawer open title="日记" onClose={onClose}>
        <div className="hu-calendar-scroll">
          <button type="button" onClick={select}>
            7
          </button>
        </div>
      </SlideDrawer>,
    ),
  );
  const element = dialog()!;
  element.getBoundingClientRect = () => new DOMRect(0, 0, 292, 700);
  const grid = element.querySelector<HTMLElement>(".hu-calendar-scroll")!;
  Object.defineProperties(grid, { scrollWidth: { value: 308 }, clientWidth: { value: 267 } });
  const day = grid.querySelector("button")!;
  const touch = (type: string, x: number, pointerId: number) =>
    act(
      () =>
        void day.dispatchEvent(
          Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 130 }), {
            pointerId,
            pointerType: "touch",
            isPrimary: true,
          }),
        ),
    );
  await touch("pointerdown", 160, 1);
  await touch("pointermove", 52, 1);
  expect(element.hasAttribute("data-dragging")).toBe(false);
  await touch("pointercancel", 52, 1);
  await touch("pointerdown", 52, 2);
  await touch("pointerup", 52, 2);
  await act(() => void day.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
  expect(onClose).not.toHaveBeenCalled();
  expect(select).toHaveBeenCalledOnce();
});

test("左侧抽屉的触摸拖动实时跟随，取消回位，越阈只请求关闭一次", async () => {
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <SlideDrawer open title="手势" onClose={onClose}>
        <p>内容</p>
      </SlideDrawer>,
    ),
  );
  const element = dialog()!;
  element.getBoundingClientRect = () => new DOMRect(0, 0, 320, 700);
  const event = (type: string, x: number, y = 130) =>
    act(() => {
      const pointer = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
      Object.assign(pointer, { pointerId: 4, pointerType: "touch", isPrimary: true });
      element.dispatchEvent(pointer);
    });

  await event("pointerdown", 200);
  await event("pointermove", 198, 180);
  expect(element.hasAttribute("data-dragging")).toBe(false);
  await event("pointerup", 198, 180);

  await event("pointerdown", 200);
  await event("pointermove", 148);
  expect(element.style.transform).toBe("translateX(-52px)");
  await event("pointercancel", 148);
  expect(element.style.transform).toBe("");
  expect(onClose).not.toHaveBeenCalled();

  await event("pointerdown", 200);
  await event("pointermove", 55);
  await event("pointerup", 55);
  await event("lostpointercapture", 55);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("A18 顶层仅把手向上 54px 收起：正文滚动、横移、向下及取消不触发关闭", async () => {
  const onClose = vi.fn();
  await render({ open: true, side: "top", onClose });
  await settle();
  const el = dialog()!,
    body = el.querySelector<HTMLElement>(".hu-slide-drawer-body")!;
  const grip = el.querySelector<HTMLElement>("[data-top-drag-handle]");
  expect(grip).not.toBeNull();
  if (!grip) throw Error("missing real drawer grip");
  const point = (target: HTMLElement, name: string, x: number, y: number) =>
    act(() => {
      target.dispatchEvent(
        Object.assign(new MouseEvent(name, { bubbles: true, clientX: x, clientY: y, button: 0 }), {
          pointerId: 8,
          pointerType: "touch",
          isPrimary: true,
        }),
      );
    });
  const gesture = async (target: HTMLElement, x: number, y: number, up: string = "pointerup") => {
    await point(target, "pointerdown", 100, 200);
    await point(target, "pointermove", x, y);
    await point(target, up, x, y);
  };
  await gesture(body, 100, 80);
  await gesture(body, 280, 200);
  await gesture(grip, 260, 200);
  await point(grip, "pointerdown", 100, 200);
  await point(grip, "pointermove", 280, 136);
  expect(el.style.transform).toBe("");
  await point(grip, "pointerup", 280, 136);
  await gesture(grip, 100, 270);
  expect(el.style.transform).toBe("");
  expect(onClose).not.toHaveBeenCalled();
  await point(grip, "pointerdown", 100, 200);
  await point(grip, "pointermove", 100, 159);
  expect(el.style.transform).toBe("translateY(-41px)");
  await point(grip, "pointercancel", 100, 159);
  expect(el.style.transform).toBe("");
  expect(onClose).not.toHaveBeenCalled();
  await gesture(grip, 95, 147);
  expect(onClose).not.toHaveBeenCalled();
  await point(grip, "pointerdown", 100, 200);
  await point(grip, "pointermove", 100, 136);
  await render({ open: true, side: "top", onClose, busy: true });
  expect(el.style.transform).toBe("");
  await render({ open: true, side: "top", onClose });
  await point(grip, "pointerup", 100, 136);
  expect(onClose).not.toHaveBeenCalled();
  await gesture(grip, 102, 146);
  await point(grip, "lostpointercapture", 102, 146);
  expect(onClose).toHaveBeenCalledTimes(1);
  await render({ open: true, side: "top", onClose, busy: true });
  await gesture(grip, 100, 100);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("A18 胶囊移动或改变尺寸时，进出场都使用当前真实边界", async () => {
  const original = HTMLElement.prototype.getBoundingClientRect;
  let capsule = new DOMRect(332, 12, 80, 28);
  const mock = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === trigger) return capsule;
    if (this instanceof HTMLDialogElement) return new DOMRect(200, 40, 400, 300);
    return original.call(this);
  });
  try {
    await render({ open: true, side: "top", returnFocusRef: { current: trigger } });
    expect(animations[0]?.frames[0]).toMatchObject({
      clipPath: "inset(0px 160px 272px 160px round 14px)",
      transform: "translate(-28px, -28px)",
    });
    await settle();
    capsule = new DOMRect(460, 20, 48, 24);
    await render({ open: false, side: "top", returnFocusRef: { current: trigger } });
    expect(animations.at(-1)?.frames[1]).toMatchObject({
      clipPath: "inset(0px 176px 276px 176px round 12px)",
      transform: "translate(84px, -20px)",
    });
  } finally {
    mock.mockRestore();
  }
});
