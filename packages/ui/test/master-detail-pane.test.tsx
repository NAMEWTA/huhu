// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CrossfadeSwitch, MOTION_TOKENS, MotionProvider } from "../src/index.js";
import { MasterDetailPane, type MasterDetailLayout } from "../src/master-detail.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];
let paneWidth = 1000;
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();

class FakeResizeObserver {
  constructor(private readonly callback: (entries: { contentRect: { width: number } }[]) => void) {}
  observe() {
    observers.add(this.callback);
  }
  disconnect() {
    observers.delete(this.callback);
  }
  unobserve() {}
}

const resize = (width: number) => {
  paneWidth = width;
  act(() => {
    for (const callback of observers) callback([{ contentRect: { width } }]);
  });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("hu-master-detail") ? paneWidth : 0;
    return {
      width,
      height: 600,
      top: 0,
      left: 0,
      right: width,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });
  animations = installFakeAnimate();
  paneWidth = 1000;
  observers.clear();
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

const rows = ["a", "b", "c"];

function Harness({
  initial = null,
  onLayout,
  reduced = false,
  onBackSpy,
}: {
  initial?: string | null;
  onLayout?: (layout: MasterDetailLayout) => void;
  reduced?: boolean;
  onBackSpy?: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(initial);
  const [items, setItems] = useState(rows);
  return (
    <MotionProvider preference={reduced ? "reduced" : "full"}>
      <MasterDetailPane
        breakpoint={820}
        open={selected !== null}
        {...(onLayout && { onLayoutChange: onLayout })}
        backLabel="列表"
        onBack={() => {
          onBackSpy?.();
          setSelected(null);
        }}
        resolveReturnFocus={() =>
          host.querySelector<HTMLElement>("[data-row]") ?? host.querySelector<HTMLElement>("[data-new]")
        }
        master={
          <div data-testid="list" style={{ overflow: "auto" }}>
            <button type="button" data-new>
              新建
            </button>
            {items.map((id) => (
              <button key={id} type="button" data-row={id} onClick={() => setSelected(id)}>
                {id}
              </button>
            ))}
            <button type="button" data-testid="drop-a" onClick={() => setItems(items.filter((id) => id !== "a"))}>
              drop
            </button>
          </div>
        }
        detail={
          <section>
            <h2 tabIndex={-1} data-detail-focus data-testid="title">
              {selected ?? "空"}
            </h2>
            <input aria-label="note" />
          </section>
        }
      />
    </MotionProvider>
  );
}

const pane = () => host.querySelector<HTMLElement>(".hu-master-detail")!;
const masterEl = () => host.querySelector<HTMLElement>(".hu-master-detail-master")!;
const detailEl = () => host.querySelector<HTMLElement>(".hu-master-detail-detail")!;
const row = (id: string) => host.querySelector<HTMLButtonElement>(`[data-row="${id}"]`)!;
const back = () => host.querySelector<HTMLButtonElement>(".hu-master-detail-back");
const click = (element: Element) => act(() => (element as HTMLElement).click());
const settle = async () => {
  await act(async () => {
    for (const animation of animations) animation.finish();
  });
};

test("wide: master and detail sit side by side with no back button and nothing inert", async () => {
  await act(() => root.render(<Harness />));
  expect(pane().dataset.layout).toBe("split");
  expect(back()).toBeNull();
  expect(masterEl().hasAttribute("inert")).toBe(false);
  expect(detailEl().hasAttribute("inert")).toBe(false);
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("空");
  click(row("b"));
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("b");
  expect(animations).toHaveLength(0);
  expect(document.activeElement).not.toBe(host.querySelector("[data-testid=title]"));
});

test("the resize track sits between the panes only in split layout", async () => {
  await act(() =>
    root.render(
      <MasterDetailPane
        breakpoint={820}
        open
        master="列表"
        separator={<div data-track="" />}
        detail="详情"
        backLabel="列表"
        onBack={vi.fn()}
      />,
    ),
  );
  const master = masterEl();
  const detail = detailEl();
  expect(master.nextElementSibling?.hasAttribute("data-track")).toBe(true);
  expect(master.nextElementSibling?.nextElementSibling).toBe(detail);
  resize(819);
  expect(master.nextElementSibling).toBe(detail);
  expect(pane().querySelector("[data-track]")).toBeNull();
  resize(820);
  expect(master.nextElementSibling?.hasAttribute("data-track")).toBe(true);
  expect(master.nextElementSibling?.nextElementSibling).toBe(detail);
});

test("narrow: the detail is pushed in from the right while the master slides 7% away and dims", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  expect(pane().dataset.layout).toBe("stack");
  expect(pane().dataset.detail).toBe("closed");
  expect(detailEl().hasAttribute("inert")).toBe(true);
  expect(detailEl().getAttribute("aria-hidden")).toBe("true");
  expect(masterEl().hasAttribute("inert")).toBe(false);

  row("b").focus();
  click(row("b"));
  expect(pane().dataset.detail).toBe("open");
  expect(masterEl().hasAttribute("inert")).toBe(true);
  expect(masterEl().getAttribute("aria-hidden")).toBe("true");
  expect(detailEl().hasAttribute("inert")).toBe(false);
  expect(back()?.textContent).toBe("返回列表");
  // Focus follows once the push is on screen, not inside the press.
  expect(document.activeElement).not.toBe(host.querySelector("[data-testid=title]"));
  await act(async () => undefined);
  expect(document.activeElement).toBe(host.querySelector("[data-testid=title]"));

  const push = animations.find((animation) => animation.target === detailEl())!;
  const shift = animations.find((animation) => animation.target === masterEl())!;
  expect(push.frames).toEqual([{ transform: "translateX(100%)" }, { transform: "translateX(0%)" }]);
  expect(push.options).toMatchObject({ duration: 240, easing: MOTION_TOKENS.easeSpringSmooth });
  expect(shift.frames[0]).toEqual({ transform: "translateX(0%)" });
  expect(shift.frames[1]).toEqual({ transform: "translateX(-7%)" });
  await settle();
  expect(pane().dataset.moving).toBeUndefined();
});

test("back plays the push in reverse, keeps the old detail while leaving and returns focus to the trigger row", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  const list = host.querySelector<HTMLElement>("[data-testid=list]")!;
  list.scrollTop = 120;
  row("c").focus();
  click(row("c"));
  await settle();
  animations.length = 0;

  const readStyle = vi.spyOn(window, "getComputedStyle");
  click(back()!);
  expect(readStyle.mock.calls.some(([element]) => element === detailEl())).toBe(false);
  expect(pane().dataset.detail).toBe("closed");
  expect(pane().dataset.moving).toBe("closing");
  expect(detailEl().hasAttribute("inert")).toBe(true);
  expect(masterEl().hasAttribute("inert")).toBe(false);
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("c");
  const leave = animations.find((animation) => animation.target === detailEl())!;
  expect(leave.frames).toEqual([{ transform: "translateX(0%)" }, { transform: "translateX(100%)" }]);
  expect(document.activeElement).toBe(row("c"));
  expect(host.querySelector("[data-testid=list]")).toBe(list);
  expect(list.scrollTop).toBe(120);

  await settle();
  expect(pane().dataset.moving).toBeUndefined();
  expect(host.querySelector("[data-testid=title]")).toBeNull();
});

test("the push keeps focus on Back when it was focused before the first animation frame", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  row("b").focus();
  click(row("b"));
  const backButton = back()!;
  backButton.focus();

  await act(async () => undefined);
  expect(document.activeElement).toBe(backButton);
  click(backButton);
  expect(pane().dataset.detail).toBe("closed");
  expect(document.activeElement).toBe(row("b"));
});

test("when the trigger row is gone focus lands on the owner's fallback, never on the body", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  row("a").focus();
  click(row("a"));
  await settle();
  act(() => row("a").remove());
  click(back()!);
  expect(document.activeElement).toBe(row("b"));
});

test("without an owner answer focus falls to the first focusable of the master", async () => {
  function Bare() {
    const [open, setOpen] = useState(false);
    return (
      <MotionProvider preference="full">
        <MasterDetailPane
          breakpoint={820}
          open={open}
          backLabel="列表"
          onBack={() => setOpen(false)}
          master={
            <div>
              <button type="button" data-first>
                首个
              </button>
              <button type="button" data-open onClick={() => setOpen(true)}>
                打开
              </button>
            </div>
          }
          detail={<p>详情</p>}
        />
      </MotionProvider>
    );
  }
  await act(() => root.render(<Bare />));
  resize(700);
  click(host.querySelector("[data-open]")!);
  act(() => host.querySelector("[data-open]")!.remove());
  click(back()!);
  expect(document.activeElement).toBe(host.querySelector("[data-first]"));
});

test("reduced motion lands in the final state without animations", async () => {
  await act(() => root.render(<Harness reduced />));
  resize(700);
  row("b").focus();
  click(row("b"));
  expect(animations).toHaveLength(0);
  expect(pane().dataset.detail).toBe("open");
  expect(pane().dataset.moving).toBeUndefined();
  click(back()!);
  expect(animations).toHaveLength(0);
  expect(document.activeElement).toBe(row("b"));
  expect(host.querySelector("[data-testid=title]")).toBeNull();
});

test("a preference flip while a push is playing finishes it at once", async () => {
  function Flip() {
    const [reduced, setReduced] = useState(false);
    const [open, setOpen] = useState(false);
    return (
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        <button type="button" data-testid="flip" onClick={() => setReduced(true)} />
        <MasterDetailPane
          breakpoint={820}
          open={open}
          backLabel="列表"
          onBack={() => setOpen(false)}
          master={
            <button type="button" data-open onClick={() => setOpen(true)}>
              开
            </button>
          }
          detail={<p>详情</p>}
        />
      </MotionProvider>
    );
  }
  await act(() => root.render(<Flip />));
  resize(700);
  click(host.querySelector("[data-open]")!);
  expect(animations.filter((animation) => animation.state === "running")).toHaveLength(2);
  expect(pane().dataset.moving).toBe("opening");
  click(host.querySelector("[data-testid=flip]")!);
  await act(async () => undefined);
  expect(animations.every((animation) => animation.state === "finished")).toBe(true);
  expect(pane().dataset.moving).toBeUndefined();
  expect(pane().dataset.detail).toBe("open");
});

test("mounting already narrow and open paints the detail without a push", async () => {
  paneWidth = 700;
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <MasterDetailPane
          breakpoint={820}
          open
          backLabel="列表"
          onBack={() => undefined}
          master={<p>列表</p>}
          detail={<p>详情</p>}
        />
      </MotionProvider>,
    ),
  );
  expect(pane().dataset.detail).toBe("open");
  expect(animations).toHaveLength(0);
});

test("open A, back, open B quickly keeps only the last intent", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  click(row("a"));
  click(back()!);
  click(row("b"));
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("b");
  expect(pane().dataset.detail).toBe("open");
  const running = animations.filter((animation) => animation.state === "running");
  expect(running).toHaveLength(2);
  expect(running.every((animation) => animation.frames.length === 2)).toBe(true);
  const stale = animations.filter((animation) => animation.state === "cancelled");
  expect(stale.length).toBeGreaterThanOrEqual(2);
  await settle();
  expect(pane().dataset.moving).toBeUndefined();
  expect(detailEl().hasAttribute("inert")).toBe(false);
});

test("crossing the breakpoint keeps selection and context and never animates", async () => {
  const layouts: MasterDetailLayout[] = [];
  await act(() => root.render(<Harness onLayout={(layout) => layouts.push(layout)} />));
  click(row("b"));
  const list = host.querySelector<HTMLElement>("[data-testid=list]")!;
  list.scrollTop = 80;

  resize(700);
  expect(layouts).toEqual(["stack"]);
  expect(pane().dataset.detail).toBe("open");
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("b");
  expect(animations).toHaveLength(0);

  resize(1000);
  expect(layouts).toEqual(["stack", "split"]);
  expect(pane().dataset.layout).toBe("split");
  expect(masterEl().hasAttribute("inert")).toBe(false);
  expect(detailEl().hasAttribute("inert")).toBe(false);
  expect(host.querySelector("[data-testid=title]")?.textContent).toBe("b");
  expect(host.querySelector("[data-testid=list]")).toBe(list);
  expect(list.scrollTop).toBe(80);
  expect(animations).toHaveLength(0);
});

test("a zero-width (hidden) box keeps the last layout", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  resize(0);
  expect(pane().dataset.layout).toBe("stack");
});

test("Esc inside the detail goes back, except from a dialog or while composing", async () => {
  const onBack = vi.fn();
  await act(() => root.render(<Harness onBackSpy={onBack} />));
  resize(700);
  click(row("b"));
  const input = host.querySelector<HTMLInputElement>("input[aria-label=note]")!;
  const esc = (target: Element, init: KeyboardEventInit = {}) =>
    act(
      () =>
        void target.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init }),
        ),
    );
  esc(input, { isComposing: true });
  expect(onBack).not.toHaveBeenCalled();
  const dialog = document.createElement("dialog");
  const field = dialog.appendChild(document.createElement("input"));
  detailEl().appendChild(dialog);
  esc(field);
  expect(onBack).not.toHaveBeenCalled();
  esc(input);
  expect(onBack).toHaveBeenCalledTimes(1);
});

const pressEscape = (target: EventTarget) => {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => void target.dispatchEvent(event));
  return event.defaultPrevented;
};

test("document Esc skips a leaving or hidden pane and goes back once the pane is active again", async () => {
  const onBack = vi.fn();
  const panes = [
    { key: "items", node: <Harness initial="b" onBackSpy={onBack} /> },
    {
      key: "other",
      node: (
        <button type="button" data-other>
          其他模块
        </button>
      ),
    },
  ];
  const show = (activeKey: string) =>
    act(() =>
      root.render(
        <MotionProvider preference="full">
          <CrossfadeSwitch activeKey={activeKey} panes={panes} />
        </MotionProvider>,
      ),
    );
  await show("items");
  resize(700);
  expect(pane().dataset.detail).toBe("open");

  await show("other");
  const other = host.querySelector("[data-other]")!;
  expect(pane().closest("[data-pane]")?.getAttribute("data-layer")).toBe("leaving");
  expect(pressEscape(other)).toBe(false);
  await settle();
  expect(pane().closest("[data-pane]")?.getAttribute("data-layer")).toBe("hidden");
  expect(pressEscape(other)).toBe(false);
  expect(onBack).not.toHaveBeenCalled();
  expect(pane().dataset.detail).toBe("open");

  await show("items");
  expect(pressEscape(document.body)).toBe(true);
  expect(onBack).toHaveBeenCalledOnce();
  expect(pane().dataset.detail).toBe("closed");
});

test("document Esc goes back when there is no CrossfadeSwitch parent", async () => {
  const onBack = vi.fn();
  await act(() => root.render(<Harness initial="b" onBackSpy={onBack} />));
  resize(700);
  expect(pressEscape(document.body)).toBe(true);
  expect(onBack).toHaveBeenCalledOnce();
});

test("Esc does nothing in the split layout", async () => {
  const onBack = vi.fn();
  await act(() => root.render(<Harness initial="a" onBackSpy={onBack} />));
  act(
    () =>
      void host
        .querySelector("input")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(onBack).not.toHaveBeenCalled();
});

test("narrowing with the list row focused moves focus to the detail instead of losing it", async () => {
  await act(() => root.render(<Harness />));
  row("b").focus();
  await click(row("b"));
  expect(pane().dataset.layout).toBe("split");
  row("b").focus();
  expect(document.activeElement).toBe(row("b"));
  resize(700);
  expect(pane().dataset.layout).toBe("stack");
  expect(masterEl().hasAttribute("inert")).toBe(true);
  expect(document.activeElement).toBe(host.querySelector("[data-testid=title]"));
});

test("narrowing with the list row focused while no detail is open leaves focus on the row", async () => {
  await act(() => root.render(<Harness />));
  row("b").focus();
  resize(700);
  expect(pane().dataset.detail).toBe("closed");
  expect(document.activeElement).toBe(row("b"));
});

test("widening while the back button is focused hands focus to the detail's focus target, never the body", async () => {
  await act(() => root.render(<Harness initial="b" />));
  resize(700);
  await settle();
  expect(back()).not.toBeNull();
  back()!.focus();
  expect(document.activeElement).toBe(back());
  resize(1000);
  expect(back()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector("[data-testid=title]"));
  expect(document.activeElement).not.toBe(document.body);
});

test("widening with focus in the detail's field keeps it", async () => {
  await act(() => root.render(<Harness initial="b" />));
  resize(700);
  const field = host.querySelector<HTMLInputElement>("input[aria-label=note]")!;
  field.focus();
  resize(1000);
  expect(document.activeElement).toBe(field);
});

test("a second press on the exposed background during a push keeps focus in the detail through widening", async () => {
  await act(() => root.render(<Harness />));
  resize(700);
  row("b").focus();
  click(row("b"));
  const title = host.querySelector<HTMLElement>("[data-testid=title]")!;
  expect(pane().dataset.moving).toBe("opening");
  await act(async () => undefined);
  expect(document.activeElement).toBe(title);

  // The master is inert, so a press on the area still uncovered by the detail hits the pane background.
  const secondPress = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, detail: 2 });
  act(() => {
    if (pane().dispatchEvent(secondPress)) title.blur();
  });
  expect(document.activeElement).toBe(title);

  resize(1000);
  expect(pane().dataset.layout).toBe("split");
  expect(document.activeElement).toBe(title);
});
