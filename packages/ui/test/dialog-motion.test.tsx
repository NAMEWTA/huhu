// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CrossfadeSwitch,
  Dialog,
  DialogPresence,
  FormDialog,
  MOTION_TOKENS,
  MotionProvider,
  SlideDrawer,
} from "../src/index.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom has no modal dialog: the polyfill keeps the open attribute in step.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  animations = installFakeAnimate();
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

interface HostProps {
  preference?: "full" | "reduced";
  busy?: boolean;
  dismissOnBackdrop?: boolean;
  onClose?: () => void;
  onClosed?: () => void;
  initialFocus?: boolean;
  explicitReturnFocus?: boolean;
}

function Harness({
  preference = "full",
  busy = false,
  dismissOnBackdrop = false,
  onClose,
  onClosed,
  initialFocus = false,
  explicitReturnFocus = false,
}: HostProps) {
  const [open, setOpen] = useState(false);
  const [reduced, setReduced] = useState(preference === "reduced");
  const later = useRef<HTMLButtonElement>(null);
  const returnTarget = useRef<HTMLButtonElement>(null);
  return (
    <MotionProvider preference={reduced ? "reduced" : "full"}>
      <button type="button" data-testid="invoker" onClick={() => setOpen(true)}>
        打开
      </button>
      <button type="button" data-testid="reduce" onClick={() => setReduced(true)} />
      <button type="button" data-testid="reopen" onClick={() => setOpen(true)} />
      {explicitReturnFocus && (
        <button type="button" data-testid="return-target" ref={returnTarget}>
          更多操作
        </button>
      )}
      <Dialog
        open={open}
        title="新建"
        busy={busy}
        dismissOnBackdrop={dismissOnBackdrop}
        {...(initialFocus && { initialFocusRef: later })}
        {...(explicitReturnFocus && { returnFocusRef: returnTarget })}
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
        {...(onClosed && { onClosed })}
        actions={
          <button type="button" ref={later} data-testid="later">
            稍后
          </button>
        }
      >
        <input aria-label="标题" />
      </Dialog>
    </MotionProvider>
  );
}

const dialog = () => host.querySelector<HTMLDialogElement>("dialog");
const click = (testId: string) => act(() => host.querySelector<HTMLElement>(`[data-testid=${testId}]`)!.click());
const settle = async () => {
  await act(async () => {
    for (const animation of animations) animation.finish();
  });
};
const cancelEvent = () => act(() => void dialog()!.dispatchEvent(new Event("cancel", { cancelable: true })));

test("deactivating a pane releases its busy drawer and nested modal, then restores their native order", async () => {
  const opened: (string | undefined)[] = [];
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    opened.push(this.dataset.testid);
    this.setAttribute("open", "");
  });
  const onClose = vi.fn();
  const onClosed = vi.fn();
  const mount = (activeKey: string) =>
    act(async () =>
      root.render(
        <MotionProvider preference="full">
          <CrossfadeSwitch
            activeKey={activeKey}
            panes={[
              {
                key: "drawer",
                node: (
                  <SlideDrawer open busy title="Drawer" onClose={onClose} onClosed={onClosed} testId="drawer">
                    <Dialog open title="Nested modal" onClose={onClose} onClosed={onClosed} testId="nested">
                      <input aria-label="Draft" defaultValue="Keep the draft" />
                    </Dialog>
                  </SlideDrawer>
                ),
              },
              { key: "other", node: <button type="button">Other pane</button> },
            ]}
          />
        </MotionProvider>,
      ),
    );
  await mount("drawer");
  expect(opened).toEqual(["drawer", "nested"]);
  const draft = host.querySelector('[aria-label="Draft"]');
  await mount("other");
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(host.querySelector('[data-pane="drawer"][data-layer="leaving"]')).not.toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  expect(onClosed).not.toHaveBeenCalled();
  opened.length = 0;
  await mount("drawer");
  expect(opened).toEqual(["drawer", "nested"]);
  expect(host.querySelector('[aria-label="Draft"]')).toBe(draft);
});

test("opens with a 10px lift and a soft backdrop, focusing the first field", async () => {
  await act(() => root.render(<Harness />));
  expect(dialog()).toBeNull();
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  invoker.focus();
  click("invoker");
  expect(dialog()?.hasAttribute("open")).toBe(true);
  expect(document.activeElement).toBe(host.querySelector("input[aria-label=标题]"));
  const [body, backdrop] = animations;
  expect(body?.target).toBe(dialog());
  expect(body?.frames).toEqual([
    { opacity: 0.25, transform: "translateY(10px)" },
    { opacity: 1, transform: "none" },
  ]);
  expect(body?.options).toMatchObject({ duration: 180, easing: MOTION_TOKENS.easeOut });
  expect(backdrop?.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  expect(backdrop?.options).toMatchObject({ pseudoElement: "::backdrop", duration: 180 });
});

test("focuses the new step's target once, even when a stable ref points at a replacement button", async () => {
  const target = { current: null as HTMLButtonElement | null };
  const mount = (step: number, pending = false) =>
    act(() =>
      root.render(
        <Dialog
          open
          title="流水平账"
          onClose={() => undefined}
          {...(step > 0 && { initialFocusRef: target })}
          actions={
            <button key={step} ref={target} disabled={pending}>
              取消
            </button>
          }
        >
          <input aria-label="备注" />
        </Dialog>,
      ),
    );
  await mount(0);
  const field = host.querySelector("input")!;
  expect(document.activeElement).toBe(field);
  await mount(1);
  expect(document.activeElement).toBe(target.current);
  field.focus();
  await mount(1);
  expect(document.activeElement).toBe(field);
  await mount(1, true);
  await mount(1);
  expect(document.activeElement).toBe(field);
  await mount(2);
  expect(document.activeElement).toBe(target.current);
});

test("closes with a 10px drop / opacity 0 over 140ms, only then closes the dialog, returns focus and reports once", async () => {
  const onClosed = vi.fn();
  await act(() => root.render(<Harness onClosed={onClosed} />));
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  invoker.focus();
  click("invoker");
  await settle();
  animations.length = 0;

  cancelEvent();
  expect(dialog()?.hasAttribute("open")).toBe(true);
  expect(dialog()?.hasAttribute("data-closing")).toBe(true);
  const [body, backdrop] = animations;
  expect(body?.frames).toEqual([
    { opacity: 1, transform: "none" },
    { opacity: 0, transform: "translateY(10px)" },
  ]);
  expect(body?.options).toMatchObject({ duration: 140, easing: "cubic-bezier(0.32, 0, 0.67, 0)", fill: "forwards" });
  expect(backdrop?.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  expect(onClosed).not.toHaveBeenCalled();

  await settle();
  expect(dialog()).toBeNull();
  expect(onClosed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(invoker);
});

test("Esc returns focus to the explicit target after the native dialog restores its invoker", async () => {
  const onClosed = vi.fn(() => document.activeElement);
  await act(() => root.render(<Harness explicitReturnFocus onClosed={onClosed} />));
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  const target = host.querySelector<HTMLButtonElement>("[data-testid=return-target]")!;
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    invoker.focus();
  });
  invoker.focus();
  click("invoker");
  await settle();

  cancelEvent();
  await settle();

  expect(document.activeElement).toBe(target);
  expect(onClosed).toHaveReturnedWith(target);
});

test("after a destructive action the dialog returns focus to the surviving folder", async () => {
  function Fixture() {
    const parent = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [removed, setRemoved] = useState(false);
    return (
      <>
        <button type="button" ref={parent} data-testid="parent">
          父分类
        </button>
        {!removed ? (
          <button type="button" data-testid="invoker" onClick={() => setOpen(true)}>
            待删除分类
          </button>
        ) : null}
        <Dialog open={open} title="删除分类" onClose={() => setOpen(false)} resolveReturnFocus={() => parent.current}>
          <button
            type="button"
            data-testid="confirm"
            onClick={() => {
              setRemoved(true);
              setOpen(false);
            }}
          >
            确认
          </button>
        </Dialog>
      </>
    );
  }

  await act(() => root.render(<Fixture />));
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  invoker.focus();
  click("invoker");
  await settle();
  click("confirm");
  expect(invoker.isConnected).toBe(false);
  await settle();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector("[data-testid=parent]"));
});

test("a normal Dialog only dismisses after the same pointer presses and releases its enabled backdrop", async () => {
  const onClose = vi.fn();
  await act(() => root.render(<Harness onClose={onClose} />));
  click("invoker");
  const body = dialog()!;
  const point = (target: Element, type: string, x: number, id = 1) =>
    act(() => {
      target.dispatchEvent(
        new PointerEvent(type, { pointerId: id, button: 0, bubbles: true, clientX: x, clientY: 50 }),
      );
    });
  vi.spyOn(body, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 20, 100, 100));
  point(body, "pointerdown", 10);
  point(body, "pointerup", 10);
  expect(onClose).not.toHaveBeenCalled();
  await act(() => root.render(<Harness onClose={onClose} dismissOnBackdrop />));
  point(body, "pointerdown", 10);
  point(body, "pointerup", 50);
  point(body.querySelector("h2")!, "pointerdown", 10);
  point(body, "pointerup", 10);
  point(body, "pointerdown", 10);
  point(body, "pointercancel", 10);
  point(body, "pointerup", 10);
  point(body, "pointerdown", 10);
  point(body, "pointerup", 10, 2);
  point(body, "pointerdown", 10);
  expect(onClose).not.toHaveBeenCalled();
  point(body, "pointerup", 10);
  expect(onClose).toHaveBeenCalledOnce();
});

test("a confirmation layout without the ConfirmDialog wrapper also waits for a full outside click", async () => {
  const onClose = vi.fn();
  await act(() =>
    root.render(
      <Dialog open title="提示" layout="confirmation" dismissOnBackdrop onClose={onClose}>
        说明
      </Dialog>,
    ),
  );
  const body = dialog()!;
  expect(body.getAttribute("closedby")).toBe("any");
  const pointer = (name: string) =>
    act(() => {
      body.dispatchEvent(
        new PointerEvent(name, { pointerId: 1, button: 0, bubbles: true, clientX: -10, clientY: -10 }),
      );
    });
  pointer("pointerdown");
  expect(onClose).not.toHaveBeenCalled();
  pointer("pointerup");
  expect(onClose).toHaveBeenCalledOnce();
});

test("while closing, further close requests are ignored", async () => {
  const onClose = vi.fn();
  await act(() => root.render(<Harness onClose={onClose} />));
  click("invoker");
  await settle();
  cancelEvent();
  cancelEvent();
  act(() => host.querySelector<HTMLButtonElement>("button[aria-label=关闭]")!.click());
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("busy ignores Esc, the close button and the backdrop", async () => {
  const onClose = vi.fn();
  await act(() => root.render(<Harness busy dismissOnBackdrop onClose={onClose} />));
  click("invoker");
  cancelEvent();
  act(() => void dialog()!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: -10, clientY: -10 })));
  act(() => void dialog()!.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: -10, clientY: -10 })));
  const close = host.querySelector<HTMLButtonElement>("button[aria-label=关闭]")!;
  expect(close.disabled).toBe(true);
  act(() => close.click());
  expect(onClose).not.toHaveBeenCalled();
  expect(dialog()?.getAttribute("aria-busy")).toBe("true");
});

test("reduced motion fades the dialog and backdrop for 80ms and restores focus after exit", async () => {
  const onClosed = vi.fn();
  await act(() => root.render(<Harness preference="reduced" onClosed={onClosed} />));
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  invoker.focus();
  click("invoker");
  expect(dialog()?.open).toBe(true);
  expect(animations).toHaveLength(2);
  for (const animation of animations) {
    expect(animation.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(animation.options.duration).toBe(80);
  }
  await settle();
  animations.length = 0;
  cancelEvent();
  expect(dialog()?.hasAttribute("inert")).toBe(true);
  expect(animations).toHaveLength(2);
  for (const animation of animations) {
    expect(animation.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(animation.options.duration).toBe(80);
  }
  await settle();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(invoker);
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("a preference flip while the exit is playing finishes it at once", async () => {
  const onClosed = vi.fn();
  await act(() => root.render(<Harness onClosed={onClosed} />));
  click("invoker");
  await settle();
  cancelEvent();
  expect(dialog()?.hasAttribute("data-closing")).toBe(true);
  click("reduce");
  await act(async () => undefined);
  expect(dialog()).toBeNull();
  expect(onClosed).toHaveBeenCalledTimes(1);
});

test("reopening during the exit cancels it and keeps the dialog open", async () => {
  const onClosed = vi.fn();
  await act(() => root.render(<Harness onClosed={onClosed} />));
  click("invoker");
  await settle();
  cancelEvent();
  const leaving = animations.filter((animation) => animation.state === "running");
  click("reopen");
  expect(leaving.every((animation) => animation.state === "cancelled")).toBe(true);
  expect(dialog()?.hasAttribute("data-closing")).toBe(false);
  await settle();
  expect(dialog()?.hasAttribute("open")).toBe(true);
  expect(onClosed).not.toHaveBeenCalled();
});

test.each([false, true])(
  "showModal takes the intended initial focus in one move (explicit: %s)",
  async (initialFocus) => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
      const first = this.querySelector<HTMLElement>("[autofocus]") ?? this.querySelector<HTMLElement>("button");
      first?.focus();
    });
    await act(() => root.render(<Harness initialFocus={initialFocus} />));
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    await click("invoker");
    const target = dialog()!.querySelector(initialFocus ? "[data-testid=later]" : "input");
    expect(document.activeElement).toBe(target);
    expect(focus.mock.contexts).toEqual([target]);
    expect(target!.hasAttribute("autofocus")).toBe(false);
  },
);

test("an initialFocusRef wins over the first field", async () => {
  await act(() => root.render(<Harness initialFocus />));
  click("invoker");
  expect(document.activeElement).toBe(host.querySelector("[data-testid=later]"));
});

test("unmounting while open closes the native dialog and hands focus back without waiting for an animation", async () => {
  await act(() => root.render(<Harness />));
  host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!.focus();
  click("invoker");
  const node = dialog()!;
  await act(() => root.render(<button type="button" data-testid="invoker" />));
  expect(node.hasAttribute("open")).toBe(false);
});

test("unmounting a dialog returns focus to its explicit target after native close", async () => {
  const returnTarget = { current: null as HTMLButtonElement | null };
  const mount = (open: boolean) =>
    act(() =>
      root.render(
        <>
          <button type="button" data-testid="invoker">
            打开
          </button>
          <button type="button" ref={returnTarget}>
            更多操作
          </button>
          {open && (
            <Dialog open title="删除" returnFocusRef={returnTarget} onClose={() => undefined}>
              <input aria-label="确认文字" />
            </Dialog>
          )}
        </>,
      ),
    );

  await mount(false);
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    invoker.focus();
  });
  invoker.focus();
  await mount(true);
  expect(document.activeElement).toBe(host.querySelector("input"));
  await mount(false);
  expect(document.activeElement).toBe(returnTarget.current);
});

test("FormDialog keeps its own props and gets the same motion", async () => {
  const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <FormDialog
          open
          title="表单"
          onClose={() => undefined}
          main={<input aria-label="名称" />}
          actions={(formId) => (
            <button type="submit" form={formId}>
              提交
            </button>
          )}
          onSubmit={onSubmit}
        />
      </MotionProvider>,
    ),
  );
  expect(animations[0]?.frames[0]).toEqual({ opacity: 0.25, transform: "translateY(10px)" });
  expect(document.activeElement).toBe(host.querySelector("input[aria-label=名称]"));
  await act(async () => host.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

test("while the exit plays the whole dialog is inert, so Esc followed by Enter cannot reach any control; reopening lifts it", async () => {
  await act(() => root.render(<Harness />));
  click("invoker");
  await settle();
  cancelEvent();
  expect(dialog()?.hasAttribute("inert")).toBe(true);
  click("reopen");
  expect(dialog()?.hasAttribute("inert")).toBe(false);
  cancelEvent();
  await settle();
  expect(dialog()).toBeNull();
});

test("反向入场时采样当前对话框矩阵与遮罩透明度", async () => {
  await act(() => root.render(<Harness />));
  click("invoker");
  await settle();
  cancelEvent();
  for (const animation of animations.slice(-2)) Object.defineProperty(animation, "playState", { value: "running" });
  const computed = window.getComputedStyle;
  const matrix = "matrix(0.99, 0, 0, 0.99, 0, 0)";
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) =>
    element === dialog()
      ? ({ opacity: pseudo ? "0.55" : "0.6", transform: matrix } as CSSStyleDeclaration)
      : computed(element, pseudo),
  );
  click("reopen");
  expect(animations.at(-2)?.frames[0]).toEqual({ opacity: "0.6", transform: matrix });
  expect(animations.at(-1)?.frames[0]).toEqual({ opacity: "0.55" });
});

test.each(["full", "reduced"] as const)(
  "conditional dialog retains its input, reverses and releases once (%s)",
  async (preference) => {
    const closed = vi.fn();
    const mount = (title: string | null, busy = false) =>
      act(() =>
        root.render(
          <MotionProvider preference={preference}>
            <DialogPresence afterClose={closed}>
              {(presentation) =>
                title && (
                  <Dialog {...presentation} title={title} onClose={() => mount(null)} busy={busy}>
                    <input defaultValue={title} aria-label="内容" />
                  </Dialog>
                )
              }
            </DialogPresence>
          </MotionProvider>,
        ),
      );
    mount("正文", true);
    cancelEvent();
    expect(dialog()?.inert).not.toBe(true);
    mount("正文");
    const native = dialog();
    const input = host.querySelector("input")!;
    input.value = "未提交的草稿";
    cancelEvent();
    expect(native?.hasAttribute("data-closing")).toBe(true);
    expect(input.isConnected).toBe(true);
    expect(animations.at(-1)?.options.duration).toBe(
      preference === "full" ? MOTION_TOKENS.exit : MOTION_TOKENS.reducedFade,
    );
    mount("正文");
    await settle();
    expect(dialog()).toBe(native);
    expect(dialog()?.hasAttribute("data-closing")).toBe(false);
    expect(host.querySelector("input")?.value).toBe("未提交的草稿");
    expect(closed).not.toHaveBeenCalled();
    cancelEvent();
    await settle();
    expect(dialog()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    mount("另一条");
    expect(host.querySelector("input")?.value).toBe("另一条");
  },
);
