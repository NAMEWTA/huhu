// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "../src/index.js";
import { SwipeActionRow, type SwipeActionRowProps } from "../src/swipe-row.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];
const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
  this.scrollLeft = options.left ?? 0;
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const widths: Record<string, number> = { "hu-swipe-row-delete": 96, "hu-swipe-row-lead": 126 };
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return Object.entries(widths).find(([name]) => this.classList.contains(name))?.[1] ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("hu-swipe-row-scroller") ? 400 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("hu-swipe-row-scroller")
      ? 400 + 96 + (this.querySelector(".hu-swipe-row-lead") ? 126 : 0)
      : 0;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return {
      width: 400,
      height: 52,
      top: 0,
      left: 0,
      right: 400,
      bottom: 52,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, writable: true, value: scrollTo });
  scrollTo.mockClear();
  animations = installFakeAnimate();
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

type Props = Partial<Omit<SwipeActionRowProps, "children" | "label">>;
function Row({ name, onOpenRow, ...props }: Props & { name: string; onOpenRow?: () => void }) {
  return (
    <SwipeActionRow label={name} onDelete={() => undefined} data-record-id={name} {...props}>
      <button type="button" data-testid={`face-${name}`} onClick={onOpenRow}>
        {name}
      </button>
    </SwipeActionRow>
  );
}

const mount = (node: ReactNode, preference: "full" | "reduced" = "full") =>
  act(() => root.render(<MotionProvider preference={preference}>{node}</MotionProvider>));
const row = (name: string) => host.querySelector<HTMLElement>(`[data-record-id="${name}"]`)!;
const scroller = (name: string) => row(name).querySelector<HTMLElement>(".hu-swipe-row-scroller")!;
const deleteButton = (name: string) => row(name).querySelector<HTMLButtonElement>(".hu-swipe-row-delete")!;
const more = (name: string) => row(name).querySelector<HTMLButtonElement>(".hu-swipe-row-more")!;
const scrollTo_ = (name: string, left: number) =>
  act(() => {
    const element = scroller(name);
    element.scrollLeft = left;
    element.dispatchEvent(new Event("scroll"));
  });
const touchEvent = (type: string, ...ids: number[]) =>
  Object.assign(new Event(type, { bubbles: true }), { changedTouches: ids.map((identifier) => ({ identifier })) });
const touchStart = (name: string, id = 1) => act(() => void scroller(name).dispatchEvent(touchEvent("touchstart", id)));
/** A whole swipe: the finger goes down, the test moves the scroll offset, the finger lifts. */
const touchEnd = (name: string, id = 1) => act(() => void scroller(name).dispatchEvent(touchEvent("touchend", id)));
const touchCancel = (name: string, id = 1) =>
  act(() => void scroller(name).dispatchEvent(touchEvent("touchcancel", id)));

test("a layout snap after resizing preserves the closed face and an explicitly revealed action", async () => {
  await mount(<Row name="任务" swipeRight={{ label: "完成", onTrigger: vi.fn() }} />);
  const viewport = scroller("任务");
  act(() => viewport.dispatchEvent(new Event("scrollend")));
  Object.defineProperty(viewport, "clientWidth", { configurable: true, value: 360 });
  scrollTo_("任务", 222);
  expect(viewport.scrollLeft).toBe(126);
  expect(more("任务").getAttribute("aria-expanded")).toBe("false");
  act(() => more("任务").click());
  Object.defineProperty(viewport, "clientWidth", { configurable: true, value: 480 });
  scrollTo_("任务", 126);
  expect(viewport.scrollLeft).toBe(222);
  expect(more("任务").getAttribute("aria-expanded")).toBe("true");
});

test("settling a reset on mount or after completion preserves immediate keyboard and pointer activation", async () => {
  const activate = vi.fn();
  const action = { label: "完成", onTrigger: vi.fn() };
  await mount(<Row name="任务" onOpenRow={activate} swipeRight={action} />);
  const face = row("任务").querySelector<HTMLButtonElement>('[data-testid="face-任务"]')!;
  face.focus();
  scrollTo_("任务", 126);
  act(() => scroller("任务").dispatchEvent(new Event("scrollend")));
  // A native button produces a click with detail=0 when activated with Space.
  act(() => face.click());
  expect(activate).toHaveBeenCalledTimes(1);

  await mount(<Row name="任务" onOpenRow={activate} />);
  scrollTo_("任务", 0);
  act(() => scroller("任务").dispatchEvent(new Event("scrollend")));
  act(() => face.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
  expect(activate).toHaveBeenCalledTimes(2);
});

test("a fresh press after layout scrolling activates the closed row, a swipe release does not", async () => {
  const activate = vi.fn();
  await mount(<Row name="任务" onOpenRow={activate} />);
  const face = row("任务").querySelector<HTMLButtonElement>('[data-testid="face-任务"]')!;
  const press = (pointerType: "mouse" | "touch") =>
    act(
      () =>
        void face.dispatchEvent(
          Object.assign(new Event("pointerdown", { bubbles: true }), { isPrimary: true, pointerType }),
        ),
    );
  const click = () =>
    act(() => void face.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
  scrollTo_("任务", 0);
  press("touch");
  // The resize notification is delivered after the press, at the same offset.
  scrollTo_("任务", 0);
  act(() => scroller("任务").dispatchEvent(new Event("scrollend")));
  click();
  expect(activate).toHaveBeenCalledTimes(1);
  press("touch");
  scrollTo_("任务", 30);
  click();
  expect(activate).toHaveBeenCalledTimes(1);
  press("touch");
  scrollTo_("任务", 40);
  scrollTo_("任务", 0);
  click();
  expect(activate).toHaveBeenCalledTimes(1);
  press("mouse");
  scrollTo_("任务", 1);
  click();
  expect(activate).toHaveBeenCalledTimes(2);
  scrollTo_("任务", 96);
  press("touch");
  click();
  expect(row("任务").hasAttribute("data-open")).toBe(false);
  expect(activate).toHaveBeenCalledTimes(2);
  press("touch");
  click();
  expect(activate).toHaveBeenCalledTimes(3);
});

test("names the object on both entries and keeps the delete button out of reach until revealed", async () => {
  await mount(<Row name="第一条" />);
  expect(deleteButton("第一条").getAttribute("aria-label")).toBe("删除 第一条");
  expect(deleteButton("第一条").textContent).toBe("删除第一条");
  expect(more("第一条").getAttribute("aria-label")).toBe("第一条的操作");
  expect(more("第一条").getAttribute("aria-expanded")).toBe("false");
  expect(deleteButton("第一条").tabIndex).toBe(-1);
  expect(deleteButton("第一条").getAttribute("aria-hidden")).toBe("true");
});

test("a left swipe only reveals: scrolling to the end never deletes, pressing the button requests the confirmation", async () => {
  const onDelete = vi.fn();
  await mount(<Row name="第一条" onDelete={onDelete} />);
  scrollTo_("第一条", 96);
  expect(row("第一条").hasAttribute("data-open")).toBe(true);
  expect(more("第一条").getAttribute("aria-expanded")).toBe("true");
  expect(deleteButton("第一条").tabIndex).toBe(0);
  expect(deleteButton("第一条").hasAttribute("aria-hidden")).toBe(false);
  expect(onDelete).not.toHaveBeenCalled();
  act(() => deleteButton("第一条").click());
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onDelete).toHaveBeenCalledWith(deleteButton("第一条"));
});

test("swiping back folds the row and a half-way swipe stays closed", async () => {
  await mount(<Row name="第一条" />);
  scrollTo_("第一条", 30);
  expect(row("第一条").hasAttribute("data-open")).toBe(false);
  scrollTo_("第一条", 96);
  scrollTo_("第一条", 0);
  expect(row("第一条").hasAttribute("data-open")).toBe(false);
  expect(deleteButton("第一条").tabIndex).toBe(-1);
});

test("the … button is the keyboard equivalent: it scrolls the button into view, focuses it and toggles back", async () => {
  await mount(<Row name="第一条" />);
  act(() => more("第一条").click());
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 96, behavior: "smooth" });
  expect(more("第一条").getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).toBe(deleteButton("第一条"));
  act(() => more("第一条").click());
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: "smooth" });
  expect(more("第一条").getAttribute("aria-expanded")).toBe("false");
});

test("a pointer activation of … reveals without stealing focus", async () => {
  await mount(<Row name="第一条" />);
  act(() => void more("第一条").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
  expect(more("第一条").getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).not.toBe(deleteButton("第一条"));
});

test("reduced motion scrolls instantly", async () => {
  await mount(<Row name="第一条" />, "reduced");
  act(() => more("第一条").click());
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 96, behavior: "instant" });
});

test("a click that ends a swipe, or taps a revealed row, never reaches the row's own control", async () => {
  const open = vi.fn();
  await mount(<Row name="第一条" onOpenRow={open} />);
  act(() => host.querySelector<HTMLElement>("[data-testid=face-第一条]")!.click());
  expect(open).toHaveBeenCalledTimes(1);
  scrollTo_("第一条", 96);
  act(() => host.querySelector<HTMLElement>("[data-testid=face-第一条]")!.click());
  expect(open).toHaveBeenCalledTimes(1);
  expect(row("第一条").hasAttribute("data-open")).toBe(false);
  // The scroll that folded the row just happened: the pointer click right after is a swipe release.
  act(
    () =>
      void host
        .querySelector<HTMLElement>("[data-testid=face-第一条]")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })),
  );
  expect(open).toHaveBeenCalledTimes(1);
});

test("revealing another row folds the previous one; a press outside folds the open one", async () => {
  await mount(
    <>
      <Row name="甲" />
      <Row name="乙" />
      <button type="button" data-testid="outside" />
    </>,
  );
  scrollTo_("甲", 96);
  scrollTo.mockClear();
  scrollTo_("乙", 96);
  expect(scrollTo.mock.calls.some(([options]) => (options as ScrollToOptions).left === 0)).toBe(true);
  expect(row("甲").hasAttribute("data-open")).toBe(false);
  expect(row("乙").hasAttribute("data-open")).toBe(true);
  act(
    () =>
      void host.querySelector("[data-testid=outside]")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })),
  );
  expect(row("乙").hasAttribute("data-open")).toBe(false);
});

test("a disabled row (read-only) keeps the button visible but unusable, with the reason", async () => {
  const onDelete = vi.fn();
  await mount(<Row name="第一条" disabled disabledReason="当前 Vault 为只读" onDelete={onDelete} />);
  expect(deleteButton("第一条").disabled).toBe(true);
  expect(deleteButton("第一条").title).toBe("当前 Vault 为只读");
  act(() => deleteButton("第一条").click());
  expect(onDelete).not.toHaveBeenCalled();
  act(() => more("第一条").click());
  expect(document.activeElement).not.toBe(deleteButton("第一条"));
});

test("without swipeRight there is no leading panel and release does nothing", async () => {
  const onTrigger = vi.fn();
  await mount(<Row name="第一条" />);
  expect(row("第一条").querySelector(".hu-swipe-row-lead")).toBeNull();
  touchEnd("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
});

test("swipeRight: the row rests on its face, a release past the threshold triggers once and springs back", async () => {
  const onTrigger = vi.fn();
  const onOpenRow = vi.fn();
  await mount(<Row name="第一条" onOpenRow={onOpenRow} swipeRight={{ label: "完成", onTrigger }} />);
  const lead = row("第一条").querySelector<HTMLElement>(".hu-swipe-row-lead")!;
  expect(lead.getAttribute("aria-hidden")).toBe("true");
  expect(lead.textContent).toBe("完成");
  // 90px threshold, leading panel 1.4x as wide so the pull can pass it.
  expect(scroller("第一条").scrollLeft).toBe(126);
  touchStart("第一条");
  scrollTo_("第一条", 126 - 60);
  expect(row("第一条").hasAttribute("data-armed")).toBe(false);
  touchEnd("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
  touchStart("第一条");
  scrollTo_("第一条", 126 - 90);
  expect(row("第一条").hasAttribute("data-armed")).toBe(false);
  touchEnd("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
  touchStart("第一条");
  scrollTo_("第一条", 126 - 91);
  expect(row("第一条").hasAttribute("data-armed")).toBe(true);
  scrollTo_("第一条", 126 - 75);
  expect(row("第一条").hasAttribute("data-armed")).toBe(false);
  scrollTo_("第一条", 126 - 91);
  scrollTo.mockClear();
  touchEnd("第一条");
  expect(onTrigger).toHaveBeenCalledTimes(1);
  expect(row("第一条").hasAttribute("data-armed")).toBe(false);
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 126, behavior: "smooth" });
  // The tap that ends the swipe arrives as a pointer click.
  act(
    () =>
      void host
        .querySelector<HTMLElement>("[data-testid=face-第一条]")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })),
  );
  expect(onOpenRow).not.toHaveBeenCalled();
});

test("swipeRight honours a custom threshold and springs back instantly under reduced motion", async () => {
  const onTrigger = vi.fn();
  await mount(<Row name="第一条" swipeRight={{ label: "完成", threshold: 50, onTrigger }} />, "reduced");
  expect(scroller("第一条").scrollLeft).toBe(70);
  touchStart("第一条");
  scrollTo_("第一条", 70 - 55);
  scrollTo.mockClear();
  touchEnd("第一条");
  expect(onTrigger).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 70, behavior: "instant" });
});

test("only a receipt-driven collapse shrinks the row: compositor frames end the row once after layout has settled", async () => {
  const onCollapsed = vi.fn();
  await mount(<Row name="第一条" onCollapsed={onCollapsed} />);
  expect(animations).toHaveLength(0);
  await mount(<Row name="第一条" collapsing onCollapsed={onCollapsed} />);
  expect(animations).toHaveLength(1);
  expect(animations[0]?.target).toBe(row("第一条"));
  expect(animations[0]?.frames).toEqual([
    { translate: "0px 0px", scale: "1 1", opacity: 1 },
    { translate: "0px 0px", scale: "1 0", opacity: 0 },
  ]);
  expect(animations[0]?.options).toMatchObject({
    duration: 140,
    easing: "cubic-bezier(0.32, 0, 0.67, 0)",
    fill: "forwards",
  });
  expect(onCollapsed).not.toHaveBeenCalled();
  await act(async () => animations[0]!.finish());
  expect(onCollapsed).toHaveBeenCalledTimes(1);
});

test("a batch of removed siblings goes out of flow together and preserves the next row's first painted position", async () => {
  vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
    let top = 0;
    for (let previous = this.previousElementSibling; previous; previous = previous.previousElementSibling) {
      if (!previous.hasAttribute("data-collapse-detached")) top += 60;
    }
    return new DOMRect(0, top, 400, 52);
  });
  const onCollapsed = vi.fn();
  await mount(
    <>
      <Row name="甲" collapsing onCollapsed={onCollapsed} />
      <Row name="乙" collapsing onCollapsed={onCollapsed} />
      <Row name="丙" />
    </>,
  );
  expect(row("甲").hasAttribute("data-collapse-detached")).toBe(true);
  expect(row("乙").hasAttribute("data-collapse-detached")).toBe(true);
  expect(animations.find(({ target }) => target === row("丙"))?.frames).toEqual([
    { translate: "0px 120px" },
    { translate: "0px 0px" },
  ]);
  expect(onCollapsed).not.toHaveBeenCalled();
  await act(async () => {
    for (const animation of animations) animation.finish();
  });
  expect(onCollapsed).toHaveBeenCalledTimes(2);
});

test("collapse under reduced motion is immediate and a preference flip mid-way ends it", async () => {
  const onCollapsed = vi.fn();
  await mount(<Row name="第一条" collapsing onCollapsed={onCollapsed} />, "reduced");
  expect(animations).toHaveLength(0);
  expect(onCollapsed).toHaveBeenCalledTimes(1);

  const flipped = vi.fn();
  await mount(<Row key="flip" name="乙" collapsing onCollapsed={flipped} />, "full");
  expect(flipped).not.toHaveBeenCalled();
  await mount(<Row key="flip" name="乙" collapsing onCollapsed={flipped} />, "reduced");
  expect(flipped).toHaveBeenCalledTimes(1);
});

test("the stylesheet gates the swipe to coarse pointers and keeps native vertical panning", () => {
  const css = readFileSync(new FileURL("../src/styles/components/swipe-row.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.hu-swipe-row-scroller \{[^}]*overflow-x: hidden;/);
  expect(css).toMatch(/@media \(any-pointer: coarse\) \{\s*\.hu-swipe-row-scroller \{\s*overflow-x: auto;/);
  expect(css).toContain("scroll-snap-type: x mandatory");
  expect(css).toContain("touch-action: pan-x pan-y;");
});

test("swipeRight: touchcancel past the threshold only springs back, and a release without a start does nothing", async () => {
  const onTrigger = vi.fn();
  await mount(<Row name="第一条" swipeRight={{ label: "完成", onTrigger }} />);
  touchStart("第一条");
  scrollTo_("第一条", 126 - 110);
  scrollTo.mockClear();
  touchCancel("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 126, behavior: "smooth" });
  // The cancelled gesture is gone: a stray release afterwards cannot complete it.
  touchEnd("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
  scrollTo_("第一条", 126 - 110);
  touchEnd("第一条");
  expect(onTrigger).not.toHaveBeenCalled();
});

test("swipeRight: only the finger that started the swipe ends it, and one swipe triggers once until the row is back at rest", async () => {
  const onTrigger = vi.fn();
  await mount(<Row name="第一条" swipeRight={{ label: "完成", onTrigger }} />);
  touchStart("第一条", 1);
  touchStart("第一条", 2);
  scrollTo_("第一条", 126 - 110);
  touchEnd("第一条", 2);
  expect(onTrigger).not.toHaveBeenCalled();
  touchEnd("第一条", 1);
  expect(onTrigger).toHaveBeenCalledTimes(1);

  // Still springing back (the scroll offset has not returned): a second gesture cannot trigger again.
  touchStart("第一条", 3);
  touchEnd("第一条", 3);
  expect(onTrigger).toHaveBeenCalledTimes(1);

  // Back at rest: the lock opens and the next swipe works.
  scrollTo_("第一条", 126);
  touchStart("第一条", 4);
  scrollTo_("第一条", 126 - 110);
  touchEnd("第一条", 4);
  expect(onTrigger).toHaveBeenCalledTimes(2);
});

test("a keyboard activation right after a programmatic scroll opens the row, while a pointer click there is swallowed", async () => {
  const activate = vi.fn();
  await mount(<Row name="任务" onOpenRow={activate} />);
  const face = row("任务").querySelector<HTMLButtonElement>('[data-testid="face-任务"]')!;
  act(() => scroller("任务").dispatchEvent(new Event("scroll")));
  act(() => face.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })));
  expect(activate).not.toHaveBeenCalled();
  act(() => face.click());
  expect(activate).toHaveBeenCalledTimes(1);
});

test("标记行由核心绘制选中态，确认操作可回到始终可见的触发点", async () => {
  const onDelete = vi.fn();
  await mount(<Row name="第一条" variant="marked" selected returnFocus="trigger" onDelete={onDelete} />);
  expect(row("第一条").getAttribute("data-swipe-variant")).toBe("marked");
  expect(row("第一条").hasAttribute("data-selected")).toBe(true);
  act(() => more("第一条").click());
  expect(document.activeElement).toBe(deleteButton("第一条"));
  act(() => deleteButton("第一条").click());
  expect(onDelete).toHaveBeenCalledExactlyOnceWith(more("第一条"));
});
