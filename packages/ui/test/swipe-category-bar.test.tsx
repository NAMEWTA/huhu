// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "../src/index.js";
import { SwipeCategoryBar, type SwipeCategory } from "../src/swipe-categories.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];
let reachedTx: number | null = null;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("hu-swipe-bar")
      ? 300
      : this.classList.contains("hu-swipe-indicator")
        ? 100
        : this.classList.contains("hu-swipe-track")
          ? 300
          : 0;
    return { width, height: 40, top: 0, left: 0, right: width, bottom: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element, pseudo?: string | null) => {
    const style = real(element, pseudo);
    if (reachedTx !== null && element.classList.contains("hu-swipe-indicator"))
      return { transform: `matrix(1, 0, 0, 1, ${reachedTx}, 0)` } as CSSStyleDeclaration;
    return style;
  });
  animations = installFakeAnimate();
  reachedTx = null;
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

const categories: SwipeCategory<"pending" | "processed" | "dismissed">[] = [
  { value: "pending", label: "待整理", count: 3, testId: "tab-pending" },
  { value: "processed", label: "已整理", count: 1 },
  { value: "dismissed", label: "已忽略", count: 0 },
];

function Harness({
  preference = "full",
  withPanels = true,
  onChangeSpy,
  rows = categories,
  panelLayout,
}: {
  preference?: "full" | "reduced";
  withPanels?: boolean;
  onChangeSpy?: (value: string) => void;
  rows?: SwipeCategory<"pending" | "processed" | "dismissed">[];
  panelLayout?: "fill" | "content";
}) {
  const [value, setValue] = useState<"pending" | "processed" | "dismissed">("pending");
  return (
    <MotionProvider preference={preference}>
      <SwipeCategoryBar<"pending" | "processed" | "dismissed">
        categories={rows}
        value={value}
        label="收集状态"
        {...(panelLayout && { panelLayout })}
        onChange={(next) => {
          onChangeSpy?.(next);
          setValue(next);
        }}
        {...(withPanels && { renderPanel: (key) => <ul data-testid={`list-${key}`}>{key}</ul> })}
      />
    </MotionProvider>
  );
}

const bar = () => host.querySelector<HTMLElement>(".hu-swipe-bar")!;
const tab = (value: string) => host.querySelector<HTMLButtonElement>(`[role=tab][data-value="${value}"]`)!;
const indicator = () => host.querySelector<HTMLElement>(".hu-swipe-indicator")!;
const track = () => host.querySelector<HTMLElement>(".hu-swipe-track");
const panels = () =>
  Array.from(host.querySelectorAll<HTMLElement>("[role=tabpanel]")).map((panel) => panel.dataset.value);
const settle = async () => {
  await act(async () => {
    for (const animation of animations) animation.finish();
  });
};
function pointer(
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "lostpointercapture",
  x: number,
  y = 0,
) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  Object.defineProperty(event, "isPrimary", { value: true });
  act(() => void target.dispatchEvent(event));
}

test("exposes tablist / tab / tabpanel semantics with a roving tabindex and the selected panel only", async () => {
  await act(() => root.render(<Harness />));
  expect(bar().getAttribute("role")).toBe("tablist");
  expect(bar().getAttribute("aria-label")).toBe("收集状态");
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
  expect(tab("processed").getAttribute("aria-selected")).toBe("false");
  expect(tab("pending").tabIndex).toBe(0);
  expect(tab("processed").tabIndex).toBe(-1);
  expect(tab("pending").textContent).toBe("待整理3");
  // The count is the description; the accessible name stays the label.
  expect(document.getElementById(tab("pending").getAttribute("aria-describedby")!)?.textContent).toBe("3");
  expect(tab("pending").hasAttribute("aria-controls")).toBe(false);
  expect(panels()).toEqual(["pending"]);
  const panel = host.querySelector("[role=tabpanel]")!;
  expect(panel.getAttribute("aria-labelledby")).toBe(tab("pending").id);
  expect(panel.hasAttribute("inert")).toBe(false);
  expect(track()!.style.transform).toBe("translateX(0%)");
  expect(indicator().style.transform).toBe("translateX(0%)");
});

test("content mode sizes the track from its active panel and keeps other sliding panels out of flow", async () => {
  const style = document.head.appendChild(document.createElement("style"));
  style.textContent = readFileSync(
    new FileURL("../src/styles/components/swipe-categories.css", import.meta.url),
    "utf8",
  );
  try {
    await act(() => root.render(<Harness />));
    const active = () => host.querySelector<HTMLElement>('[role="tabpanel"]:not([inert])')!;
    expect(getComputedStyle(track()!).position).toBe("absolute");
    expect(getComputedStyle(active()).position).toBe("absolute");

    await act(() => root.render(<Harness panelLayout="content" />));
    expect(getComputedStyle(track()!).position).toBe("relative");
    expect(getComputedStyle(active()).position).toBe("relative");
    await act(() => tab("processed").click());
    const outgoing = host.querySelector<HTMLElement>('[role="tabpanel"][data-value="pending"]')!;
    expect(outgoing.hasAttribute("inert")).toBe(true);
    expect(getComputedStyle(outgoing).position).toBe("absolute");
    expect(active().dataset["value"]).toBe("processed");
    expect(getComputedStyle(active()).position).toBe("relative");
    await settle();
    expect(panels()).toEqual(["processed"]);
  } finally {
    style.remove();
  }
});

test("a click moves the underline and the content track together from the same progress", async () => {
  const onChange = vi.fn();
  await act(() => root.render(<Harness onChangeSpy={onChange} />));
  act(() => tab("dismissed").click());
  expect(onChange).toHaveBeenCalledWith("dismissed");
  expect(tab("dismissed").getAttribute("aria-selected")).toBe("true");
  expect(panels()).toEqual(["pending", "processed", "dismissed"]);
  const [line, content] = [
    animations.find((a) => a.target === indicator())!,
    animations.find((a) => a.target === track())!,
  ];
  expect(line.frames).toEqual([{ transform: "translateX(0%)" }, { transform: "translateX(200%)" }]);
  expect(content.frames).toEqual([{ transform: "translateX(0%)" }, { transform: "translateX(-200%)" }]);
  expect(line.options).toMatchObject({ duration: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  expect(content.options).toEqual(line.options);
  expect(track()!.style.transform).toBe("translateX(-200%)");
  expect(host.querySelector("[data-value=pending][role=tabpanel]")!.hasAttribute("inert")).toBe(true);
  expect(host.querySelector("[data-value=dismissed][role=tabpanel]")!.hasAttribute("inert")).toBe(false);
  await settle();
  expect(panels()).toEqual(["dismissed"]);
});

test("reduced motion goes straight to the final state", async () => {
  await act(() => root.render(<Harness preference="reduced" />));
  act(() => tab("processed").click());
  expect(animations).toHaveLength(0);
  expect(panels()).toEqual(["processed"]);
  expect(track()!.style.transform).toBe("translateX(-100%)");
  expect(indicator().style.transform).toBe("translateX(100%)");
});

test("Arrow, Home and End keys move selection with focus and skip disabled tabs", async () => {
  const rows = categories.map((category) =>
    category.value === "processed" ? { ...category, disabled: true } : category,
  );
  await act(() => root.render(<Harness preference="reduced" rows={rows} />));
  const key = (target: Element, name: string) =>
    act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
  tab("pending").focus();
  key(tab("pending"), "ArrowRight");
  expect(tab("dismissed").getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab("dismissed"));
  key(tab("dismissed"), "ArrowRight");
  expect(tab("dismissed").getAttribute("aria-selected")).toBe("true");
  key(tab("dismissed"), "ArrowLeft");
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
  key(tab("pending"), "End");
  expect(tab("dismissed").getAttribute("aria-selected")).toBe("true");
  key(tab("dismissed"), "Home");
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(tab("pending"));
});

test("dragging the bar follows the finger on a shared progress and snaps to the nearest category on release", async () => {
  const onChange = vi.fn();
  await act(() => root.render(<Harness onChangeSpy={onChange} />));
  pointer(tab("pending"), "pointerdown", 100);
  pointer(bar(), "pointermove", 103);
  expect(panels()).toEqual(["pending"]);
  pointer(bar(), "pointermove", 180);
  expect(panels()).toEqual(["pending", "processed", "dismissed"]);
  expect(indicator().style.transform).toBe("translateX(80%)");
  expect(track()!.style.transform).toBe("translateX(-80%)");
  pointer(bar(), "pointermove", 130);
  expect(indicator().style.transform).toBe("translateX(30%)");
  pointer(bar(), "pointermove", 190);
  pointer(bar(), "pointerup", 190);
  expect(onChange).toHaveBeenCalledWith("processed");
  expect(indicator().style.transform).toBe("translateX(100%)");
  const snap = animations.find((a) => a.target === indicator())!;
  expect(snap.frames).toEqual([{ transform: "translateX(90%)" }, { transform: "translateX(100%)" }]);
  expect(snap.options.duration).toBeLessThan(240);
  await settle();
  expect(panels()).toEqual(["processed"]);
});

test("a drag past the last category stays clamped and the click after a drag is swallowed", async () => {
  const onChange = vi.fn();
  await act(() => root.render(<Harness onChangeSpy={onChange} />));
  pointer(tab("pending"), "pointerdown", 0);
  pointer(bar(), "pointermove", 900);
  expect(indicator().style.transform).toBe("translateX(200%)");
  pointer(bar(), "pointerup", 900);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenLastCalledWith("dismissed");
  act(() => tab("pending").click());
  expect(onChange).toHaveBeenCalledTimes(1);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
  act(() => tab("pending").click());
  expect(onChange).toHaveBeenLastCalledWith("pending");
});

test("a short vertical movement never starts a drag and a plain press still selects", async () => {
  const onChange = vi.fn();
  await act(() => root.render(<Harness onChangeSpy={onChange} />));
  pointer(tab("processed"), "pointerdown", 100, 0);
  pointer(bar(), "pointermove", 102, 60);
  pointer(bar(), "pointerup", 102, 60);
  expect(onChange).not.toHaveBeenCalled();
  expect(panels()).toEqual(["pending"]);
  expect(animations).toHaveLength(0);
});

test("a fast reverse drag takes over from the position the glide had reached", async () => {
  await act(() => root.render(<Harness />));
  act(() => tab("dismissed").click());
  expect(animations.filter((a) => a.state === "running")).toHaveLength(2);
  reachedTx = 120; // the indicator is 100px wide: progress 1.2
  pointer(tab("processed"), "pointerdown", 200);
  expect(animations.every((a) => a.state !== "running")).toBe(true);
  expect(indicator().style.transform).toBe("translateX(120%)");
  expect(track()!.style.transform).toBe("translateX(-120%)");
  pointer(bar(), "pointermove", 160);
  expect(indicator().style.transform).toBe("translateX(80%)");
  reachedTx = null;
  pointer(bar(), "pointerup", 160);
  expect(tab("processed").getAttribute("aria-selected")).toBe("true");
  expect(indicator().style.transform).toBe("translateX(100%)");
  await settle();
  expect(panels()).toEqual(["processed"]);
});

test("the same drag snaps to the closest slot from the visible progress, before and after the prior glide settles", async () => {
  await act(() => root.render(<Harness />));
  act(() => tab("dismissed").click());
  await settle();
  act(() => tab("pending").click());
  // The controlled category has changed, but the return glide still shows progress 0.6.
  reachedTx = 60;
  pointer(tab("pending"), "pointerdown", 60);
  pointer(bar(), "pointermove", 165);
  expect(indicator().style.transform).toBe("translateX(165%)");
  reachedTx = null;
  pointer(bar(), "pointerup", 165);
  expect(tab("dismissed").getAttribute("aria-selected")).toBe("true");
  await settle();
  // Let the click suppressed by this pointer sequence expire before starting another one.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  act(() => tab("pending").click());
  await settle();
  pointer(tab("pending"), "pointerdown", 60);
  pointer(bar(), "pointermove", 165);
  pointer(bar(), "pointerup", 165);
  expect(tab("processed").getAttribute("aria-selected")).toBe("true");
  await settle();
  expect(panels()).toEqual(["processed"]);
});

test("a press that only interrupted a glide settles on the controlled category", async () => {
  await act(() => root.render(<Harness />));
  act(() => tab("dismissed").click());
  reachedTx = 150;
  pointer(bar(), "pointerdown", 100);
  pointer(bar(), "pointerup", 100);
  expect(indicator().style.transform).toBe("translateX(200%)");
});

test("an interrupted drag is restored to the controlled category", async () => {
  await act(() => root.render(<Harness preference="reduced" />));
  pointer(tab("pending"), "pointerdown", 0);
  pointer(bar(), "pointermove", 140);
  pointer(bar(), "pointercancel", 140);
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
  expect(indicator().style.transform).toBe("translateX(0%)");
  expect(panels()).toEqual(["pending"]);
});

test("without renderPanel it is only the category bar and the underline still glides", async () => {
  await act(() => root.render(<Harness withPanels={false} />));
  expect(host.querySelector(".hu-swipe-viewport")).toBeNull();
  expect(host.querySelector("[role=tabpanel]")).toBeNull();
  act(() => tab("processed").click());
  expect(animations).toHaveLength(1);
  expect(animations[0]!.target).toBe(indicator());
});

test("a press that interrupts a glide and is released outside the bar still settles on the controlled category", async () => {
  await act(() => root.render(<Harness />));
  act(() => tab("processed").click());
  reachedTx = 40;
  pointer(tab("processed"), "pointerdown", 200);
  expect(indicator().style.transform).toBe("translateX(40%)");
  // The release lands on the page, not on the bar: only the document hears it.
  reachedTx = null;
  pointer(document.body, "pointerup", 900, 400);
  expect(tab("processed").getAttribute("aria-selected")).toBe("true");
  expect(indicator().style.transform).toBe("translateX(100%)");
  expect(track()!.style.transform).toBe("translateX(-100%)");
  await settle();
  expect(panels()).toEqual(["processed"]);
});

test("a cancel outside the bar before any drag also lands on the controlled category", async () => {
  await act(() => root.render(<Harness />));
  act(() => tab("processed").click());
  reachedTx = 40;
  pointer(tab("processed"), "pointerdown", 200);
  reachedTx = null;
  pointer(document.body, "pointercancel", 900, 400);
  expect(indicator().style.transform).toBe("translateX(100%)");
  await settle();
  expect(panels()).toEqual(["processed"]);
});

test("losing the pointer capture during a drag restores the controlled category and stops dragging", async () => {
  await act(() => root.render(<Harness preference="reduced" />));
  pointer(tab("pending"), "pointerdown", 0);
  pointer(bar(), "pointermove", 140);
  expect(host.querySelector("[data-dragging]")).not.toBeNull();
  pointer(bar(), "lostpointercapture", 140);
  expect(host.querySelector("[data-dragging]")).toBeNull();
  expect(tab("pending").getAttribute("aria-selected")).toBe("true");
  expect(indicator().style.transform).toBe("translateX(0%)");
  expect(panels()).toEqual(["pending"]);
});

test("another pointer's release outside the bar is ignored", async () => {
  await act(() => root.render(<Harness preference="reduced" />));
  pointer(tab("pending"), "pointerdown", 0);
  const stray = new MouseEvent("pointerup", { bubbles: true });
  Object.defineProperty(stray, "pointerId", { value: 7 });
  act(() => void document.body.dispatchEvent(stray));
  pointer(bar(), "pointermove", 140);
  expect(host.querySelector("[data-dragging]")).not.toBeNull();
  pointer(bar(), "pointerup", 140);
});
