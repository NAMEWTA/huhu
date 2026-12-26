// @vitest-environment jsdom
import { MotionProvider } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WorkbenchTourDialog } from "../src/launch/WorkbenchTourDialog.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const WIDTH = 400;
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let offset = 0;
let width = WIDTH;
let scrollCalls: ScrollToOptions[];
const resizeCallbacks = new Set<() => void>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        resizeCallbacks.add(this.callback);
      }
      disconnect() {
        resizeCallbacks.delete(this.callback);
      }
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  offset = 0;
  width = WIDTH;
  scrollCalls = [];
  // jsdom lays nothing out: the pager gets a fixed width and a writable scroll offset.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
  Object.defineProperty(HTMLElement.prototype, "scrollLeft", {
    configurable: true,
    get: () => offset,
    set: (value: number) => {
      offset = value;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    writable: true,
    value(this: HTMLElement, options: ScrollToOptions) {
      scrollCalls.push(options);
      // A smooth scroll arrives later, in steps the test drives itself; an instant one lands right away.
      if (options.behavior === "smooth") return;
      offset = options.left ?? 0;
      this.dispatchEvent(new Event("scroll"));
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  for (const key of ["clientWidth", "scrollLeft", "scrollTo", "onscrollend"])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  resizeCallbacks.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Harness({ preference = "full", onClose }: { preference?: "full" | "reduced"; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <MotionProvider preference={preference}>
      <button type="button" data-testid="invoker" onClick={() => setOpen(true)}>
        导览
      </button>
      <WorkbenchTourDialog
        open={open}
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
      />
    </MotionProvider>
  );
}

const mount = (props: Parameters<typeof Harness>[0] = {}) => act(() => root.render(<Harness {...props} />));
const open = async (props: Parameters<typeof Harness>[0] = {}) => {
  await mount(props);
  const invoker = host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!;
  invoker.focus();
  await act(async () => invoker.click());
};
const q = (testId: string) => host.querySelector<HTMLElement>(`[data-testid=${testId}]`)!;
const pager = () => q("tour-pager");
const dots = () => [...host.querySelectorAll<HTMLButtonElement>(".shell-tour-dot > button")];
const current = () => dots().findIndex((dot) => dot.getAttribute("aria-current") === "step");
const lit = () => dots().findIndex((dot) => dot.hasAttribute("data-active"));
const live = () => host.querySelector(".shell-tour-live")!.textContent;
const pages = () => [...host.querySelectorAll<HTMLElement>(".shell-tour-page")];
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const scrollTo = (left: number) =>
  act(async () => {
    offset = left;
    pager().dispatchEvent(new Event("scroll"));
  });
const scrollEnd = () => act(async () => void pager().dispatchEvent(new Event("scrollend")));
const key = (name: string, target: Element = pager()) =>
  act(
    async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })),
  );
/** Browsers that report `scrollend` expose an `onscrollend` handler property; jsdom does not. */
const supportScrollEnd = () =>
  Object.defineProperty(HTMLElement.prototype, "onscrollend", { configurable: true, writable: true, value: null });

test("three pages, the first one current, focus on the pager, no automatic movement", async () => {
  await open();
  expect(q("workbench-tour").hasAttribute("open")).toBe(true);
  expect(document.activeElement).toBe(pager());
  expect(pages()).toHaveLength(3);
  expect(dots()).toHaveLength(3);
  expect(current()).toBe(0);
  expect(lit()).toBe(0);
  expect(live()).toBe("");
  expect(pages().map((page) => page.hasAttribute("inert"))).toEqual([false, true, true]);
  expect((q("tour-prev") as HTMLButtonElement).disabled).toBe(true);
  expect(q("tour-next").textContent).toBe("下一页");
  await act(async () => void vi.advanceTimersByTime(60_000));
  expect(scrollCalls).toHaveLength(0);
});

test.each([
  ["MacIntel", ["⌘", "⇧", "N"], "Command + Shift + N"],
  ["Win32", ["Ctrl", "Shift", "N"], "Ctrl + Shift + N"],
  ["Linux x86_64", ["Ctrl", "Shift", "N"], "Ctrl + Shift + N"],
] as const)(
  "the actual second tour page uses %s key caps, not a registry modifier",
  async (platform, expected, label) => {
    const platformGetter = vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
    try {
      await open({ preference: "reduced" });
      await click(q("tour-next"));
      expect(current()).toBe(1);
      expect(pages()[1]!.hasAttribute("inert")).toBe(false);
      expect(pages()[1]!.querySelector("h3")?.textContent).toBe("用速记收集想法");
      const body = pages()[1]!.querySelector("p")!;
      expect(body.textContent).toContain("打开速记收集模板，保存后可在知识库继续编辑。");
      expect(body.textContent).not.toContain("Mod+");
      const cap = body.querySelector('[role="img"][aria-label]');
      expect(cap?.getAttribute("aria-label")).toBe(label);
      expect([...body.querySelectorAll("kbd")].map((node) => node.textContent)).toEqual(expected);
      expect(live()).toBe("第 2 页，共 3 页：用速记收集想法");
      await click(q("tour-skip"));
      expect(q("workbench-tour")).toBeNull();
      expect(document.activeElement).toBe(q("invoker"));
    } finally {
      platformGetter.mockRestore();
    }
  },
);

test("while scrolling the dots follow the candidate, the semantic page changes only after the landing", async () => {
  supportScrollEnd();
  await open();
  await click(q("tour-next"));
  expect(scrollCalls).toEqual([{ left: WIDTH, behavior: "smooth" }]);
  // The dots change when the user decides; the scroll position near page 0 does not pull them back.
  expect(lit()).toBe(1);
  await scrollTo(WIDTH * 0.2);
  expect(lit()).toBe(1);
  // The smooth scroll is half way: nothing semantic has changed yet.
  await scrollTo(WIDTH * 0.6);
  expect(lit()).toBe(1);
  expect(current()).toBe(0);
  expect(live()).toBe("");
  expect(pages()[1]!.hasAttribute("inert")).toBe(true);
  await act(async () => void vi.advanceTimersByTime(1000));
  expect(current()).toBe(0);

  await scrollTo(WIDTH);
  await scrollEnd();
  expect(current()).toBe(1);
  expect(lit()).toBe(1);
  expect(live()).toBe("第 2 页，共 3 页：用速记收集想法");
  expect(pages().map((page) => page.hasAttribute("inert"))).toEqual([true, false, true]);
  expect((q("tour-prev") as HTMLButtonElement).disabled).toBe(false);
});

test("without scrollend the landing is read shortly after the last scroll event", async () => {
  expect("onscrollend" in HTMLElement.prototype).toBe(false);
  await open();
  await scrollTo(WIDTH * 0.5);
  await scrollTo(WIDTH * 0.9);
  expect(lit()).toBe(1);
  expect(current()).toBe(0);
  await act(async () => void vi.advanceTimersByTime(99));
  expect(current()).toBe(0);
  await act(async () => void vi.advanceTimersByTime(2));
  expect(current()).toBe(1);
  expect(live()).toBe("第 2 页，共 3 页：用速记收集想法");
});

test("a swipe that returns to the same page settles on it", async () => {
  supportScrollEnd();
  await open();
  await scrollTo(WIDTH * 0.7);
  expect(lit()).toBe(1);
  await scrollTo(WIDTH * 0.1);
  await scrollEnd();
  expect(current()).toBe(0);
  expect(lit()).toBe(0);
});

test("dots, previous and next, and the arrow keys all move by user action and clamp at the ends", async () => {
  supportScrollEnd();
  await open();
  const land = async (page: number) => {
    await scrollTo(WIDTH * page);
    await scrollEnd();
  };
  await click(dots()[2]!);
  expect(scrollCalls.at(-1)).toEqual({ left: WIDTH * 2, behavior: "smooth" });
  await land(2);
  expect(current()).toBe(2);
  await click(q("tour-prev"));
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH);
  await land(1);
  await key("Home");
  expect(scrollCalls.at(-1)?.left).toBe(0);
  await land(0);
  await key("ArrowLeft");
  expect(scrollCalls.at(-1)?.left).toBe(0);
  await key("ArrowRight");
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH);
  await land(1);
  await key("End");
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH * 2);
  await land(2);
  await key("ArrowRight");
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH * 2);
  expect(current()).toBe(2);
});

test("End, ArrowLeft and Home turn pages when focus stays on the footer's Next button", async () => {
  supportScrollEnd();
  await open();
  const land = async (index: number) => {
    await scrollTo(WIDTH * index);
    await scrollEnd();
  };
  const next = q("tour-next");
  next.focus();
  await click(next);
  await land(1);
  expect(document.activeElement).toBe(next);
  await key("End", next);
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH * 2);
  await land(2);
  expect(current()).toBe(2);
  await key("ArrowLeft", next);
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH);
  await land(1);
  await key("Home", next);
  expect(scrollCalls.at(-1)?.left).toBe(0);
  await land(0);
  expect(current()).toBe(0);
});

test("repeated arrow presses during a scroll advance from the candidate page, not the old landing", async () => {
  supportScrollEnd();
  await open();
  await key("ArrowRight");
  await scrollTo(WIDTH * 0.8);
  await key("ArrowRight");
  expect(scrollCalls.at(-1)?.left).toBe(WIDTH * 2);
});

test("the last page offers 完成; skip, Esc, the close button and the backdrop all leave from any page", async () => {
  supportScrollEnd();
  const onClose = vi.fn();
  await open({ onClose });
  await scrollTo(WIDTH * 2);
  await scrollEnd();
  expect(q("tour-next").textContent).toBe("完成");
  expect(live()).toBe("第 3 页，共 3 页：从记录回到资料");
  await click(q("tour-next"));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(q("workbench-tour")).toBeNull();

  for (const leave of [
    () => click(q("tour-skip")),
    () => act(async () => void q("workbench-tour").dispatchEvent(new Event("cancel", { cancelable: true }))),
    () => click(host.querySelector("button[aria-label=关闭]")!),
  ]) {
    await act(async () => host.querySelector<HTMLButtonElement>("[data-testid=invoker]")!.click());
    expect(q("workbench-tour")).not.toBeNull();
    await leave();
    expect(q("workbench-tour")).toBeNull();
  }
  expect(onClose).toHaveBeenCalledTimes(4);
});

test("closing hands focus back to the button that opened it, and reopening starts on the first page", async () => {
  supportScrollEnd();
  await open();
  await scrollTo(WIDTH * 2);
  await scrollEnd();
  await click(q("tour-skip"));
  expect(document.activeElement).toBe(q("invoker"));
  await click(q("invoker"));
  expect(current()).toBe(0);
  expect(live()).toBe("");
});

test("reduced motion jumps instantly and settles at once", async () => {
  await open({ preference: "reduced" });
  await click(q("tour-next"));
  expect(scrollCalls).toEqual([{ left: WIDTH, behavior: "instant" }]);
  expect(current()).toBe(1);
  expect(live()).toBe("第 2 页，共 3 页：用速记收集想法");
  await click(dots()[2]!);
  expect(scrollCalls.at(-1)).toEqual({ left: WIDTH * 2, behavior: "instant" });
  expect(current()).toBe(2);
  expect(q("tour-next").textContent).toBe("完成");
});

test("changing the width keeps the current page and does not move the semantic state", async () => {
  supportScrollEnd();
  await open();
  await click(q("tour-next"));
  await scrollTo(WIDTH);
  await scrollEnd();
  scrollCalls.length = 0;

  width = 300;
  await act(async () => resizeCallbacks.forEach((callback) => callback()));
  expect(scrollCalls).toEqual([{ left: 300, behavior: "instant" }]);
  expect(current()).toBe(1);
  expect(lit()).toBe(1);

  // A callback without a real width change does nothing.
  scrollCalls.length = 0;
  await act(async () => resizeCallbacks.forEach((callback) => callback()));
  expect(scrollCalls).toHaveLength(0);
});

test("pressing 上一页 on the first page or an arrow at an end does not wait for a scroll that never comes", async () => {
  supportScrollEnd();
  await open();
  await key("ArrowLeft");
  expect(current()).toBe(0);
  expect(lit()).toBe(0);
  expect(live()).toBe("");
  await key("ArrowRight");
  expect(lit()).toBe(1);
  await scrollTo(WIDTH);
  await scrollEnd();
  await key("End");
  await scrollTo(WIDTH * 2);
  await scrollEnd();
  await key("ArrowRight");
  expect(current()).toBe(2);
  expect(lit()).toBe(2);
  // A later user swipe is followed again once nothing is pending.
  await scrollTo(WIDTH * 0.4);
  expect(lit()).toBe(0);
});

const mid = async (index: number) => {
  // A button asks for page `index`; the smooth scroll is under way when the test takes over.
  await click(dots()[index]!);
  expect(lit()).toBe(index);
};

test.each([
  ["pointerdown", () => new Event("pointerdown", { bubbles: true })],
  ["touchstart", () => new Event("touchstart", { bubbles: true })],
  ["wheel", () => new Event("wheel", { bubbles: true })],
])("a %s on the pager during a button's scroll gives the dots back to the real position", async (_name, make) => {
  supportScrollEnd();
  await open();
  await mid(2);
  await scrollTo(WIDTH * 0.3);
  expect(lit()).toBe(2);
  await act(async () => void pager().dispatchEvent(make()));
  expect(lit()).toBe(0);
  expect(current()).toBe(0);
  // The user drags on: the dots now follow the finger instead of the abandoned command.
  await scrollTo(WIDTH * 0.7);
  expect(lit()).toBe(1);
  await scrollTo(WIDTH);
  await scrollEnd();
  expect(current()).toBe(1);
  expect(lit()).toBe(1);
});

test("a scroll that turns away from the button's goal ends the command even without a pointer event", async () => {
  supportScrollEnd();
  await open();
  await mid(2);
  await scrollTo(WIDTH * 0.8);
  expect(lit()).toBe(2);
  await scrollTo(WIDTH * 0.4);
  expect(lit()).toBe(0);
  await scrollTo(WIDTH * 0.9);
  expect(lit()).toBe(1);
});

test("skipping during a button's scroll and reopening leaves no pending target or late timer behind", async () => {
  expect("onscrollend" in HTMLElement.prototype).toBe(false);
  await open();
  await mid(2);
  await scrollTo(WIDTH * 0.5);
  await click(q("tour-skip"));
  // Even a landing that is still due must not reach the next opening.
  await act(async () => void vi.advanceTimersByTime(1000));
  offset = 0;
  await click(q("invoker"));
  expect(current()).toBe(0);
  expect(lit()).toBe(0);
  expect(live()).toBe("");
  await act(async () => void vi.advanceTimersByTime(1000));
  expect(live()).toBe("");
  expect(current()).toBe(0);
  // The first drag of the new opening is tracked at once: nothing is left from the old command.
  await scrollTo(WIDTH * 0.7);
  expect(lit()).toBe(1);
  expect(current()).toBe(0);
});

test("unmounting during a button's scroll cancels the fallback timer", async () => {
  await open();
  await mid(2);
  const before = vi.getTimerCount();
  await scrollTo(WIDTH * 0.5);
  expect(vi.getTimerCount()).toBe(before + 1);
  await act(async () => root.render(null));
  expect(vi.getTimerCount()).toBeLessThan(before + 1);
});

test("reduced motion switching on during a smooth scroll jumps to the target page and settles it", async () => {
  supportScrollEnd();
  await open();
  await mid(2);
  await scrollTo(WIDTH * 0.5);
  expect(current()).toBe(0);
  expect(live()).toBe("");
  await mount({ preference: "reduced" });
  expect(scrollCalls.at(-1)).toEqual({ left: WIDTH * 2, behavior: "instant" });
  expect(offset).toBe(WIDTH * 2);
  expect(current()).toBe(2);
  expect(lit()).toBe(2);
  expect(live()).toBe("第 3 页，共 3 页：从记录回到资料");
  expect(pages().map((page) => page.hasAttribute("inert"))).toEqual([true, true, false]);
  expect(q("tour-next").textContent).toBe("完成");
  // The late landing of the abandoned smooth scroll changes nothing.
  await scrollEnd();
  expect(current()).toBe(2);
});

test("reduced motion switching on with no scroll under way moves nothing", async () => {
  await open();
  const before = scrollCalls.length;
  await mount({ preference: "reduced" });
  expect(scrollCalls).toHaveLength(before);
  expect(current()).toBe(0);
  expect(live()).toBe("");
});
