// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  MotionProvider,
  SORTABLE_LONG_PRESS_MS,
  SortableControls,
  SortableList,
  type SortableMove,
} from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let reduced = false;
const capture = { set: vi.fn(), release: vi.fn(), has: vi.fn(() => true) };
const animate = vi.fn(() => ({ finished: Promise.resolve() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reduced = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? reduced : false,
    addEventListener() {},
    removeEventListener() {},
  }));
  capture.set.mockClear();
  capture.release.mockClear();
  animate.mockClear();
  Object.assign(HTMLElement.prototype, {
    setPointerCapture: capture.set,
    releasePointerCapture: capture.release,
    hasPointerCapture: capture.has,
    animate,
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

const moves: { ids: string[]; move: SortableMove }[] = [];

function Harness({ initial = ["a", "b", "c"], disabled = false }: { initial?: string[]; disabled?: boolean }) {
  const [ids, setIds] = useState(initial);
  return (
    <SortableList
      items={ids}
      getId={(id) => id}
      getLabel={(id) => id.toUpperCase()}
      disabled={disabled}
      onReorder={(next, move) => {
        moves.push({ ids: next, move });
        setIds(next);
      }}
      renderItem={(id, controls) => (
        <div data-row={id}>
          <SortableControls controls={controls} label={id} />
        </div>
      )}
    />
  );
}

async function mount(props: Parameters<typeof Harness>[0] = {}) {
  moves.length = 0;
  await act(async () =>
    root.render(
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        <Harness {...props} />
      </MotionProvider>,
    ),
  );
  // Layout is not computed by jsdom: rows are 50px high with a 10px gap, starting well inside the viewport.
  for (const item of host.querySelectorAll<HTMLElement>("[data-sortable-id]")) {
    item.getBoundingClientRect = () => {
      const top = 300 + [...item.parentElement!.children].indexOf(item) * 60;
      return { top, bottom: top + 50, height: 50, left: 0, right: 200, width: 200, x: 0, y: top, toJSON: () => ({}) };
    };
  }
}

const order = () =>
  [...host.querySelectorAll<HTMLElement>("[data-sortable-id]")].map((item) => item.dataset["sortableId"]);
const item = (id: string) => host.querySelector<HTMLElement>('[data-sortable-id="' + id + '"]')!;
const handle = (id: string) =>
  host.querySelector<HTMLButtonElement>('[data-sortable-id="' + id + '"] [data-sortable-handle]')!;
const live = () => host.querySelector(".hu-sortable-live")!.textContent;

function pointer(type: string, target: Element, init: { y: number; x?: number; id?: number; kind?: string }) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: init.x ?? 20,
    clientY: init.y,
  });
  Object.defineProperties(event, {
    pointerId: { value: init.id ?? 1 },
    pointerType: { value: init.kind ?? "mouse" },
    isPrimary: { value: true },
  });
  return act(async () => {
    target.dispatchEvent(event);
  });
}

const wait = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
  });

test("触屏在手柄上按住 280ms 才拾起，随后其他项让位，释放才提议新顺序", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325, kind: "touch" });
  expect(capture.set).toHaveBeenCalledWith(1);
  await wait(SORTABLE_LONG_PRESS_MS - 1);
  expect(item("a").dataset["sortableLifted"]).toBeUndefined();
  await wait(1);
  expect(item("a").dataset["sortableLifted"]).toBe("");
  expect(live()).toBe("已拿起 A，第 1 项，共 3 项");

  await pointer("pointermove", handle("a"), { y: 395, kind: "touch" });
  expect(item("a").style.translate).toBe("0px 70px");
  expect(item("b").style.translate).toBe("0px -60px");
  expect(item("c").style.translate).toBe("");
  // The real order only changes on release.
  expect(order()).toEqual(["a", "b", "c"]);
  expect(moves).toEqual([]);

  await pointer("pointerup", handle("a"), { y: 395, kind: "touch" });
  expect(moves).toEqual([{ ids: ["b", "a", "c"], move: { id: "a", from: 0, to: 1, source: "pointer" } }]);
  expect(order()).toEqual(["b", "a", "c"]);
  for (const id of ["a", "b", "c"]) expect(item(id).style.translate).toBe("");
  expect(capture.release).toHaveBeenCalledWith(1);
  expect(live()).toBe("A，第 2 项，共 3 项");
  // The row travels from where it was released to its slot.
  expect(animate).toHaveBeenCalled();
});

test("按住期间滑动超过阈值取消拾起并交还滚动，短按也不改变顺序", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325, kind: "touch" });
  await wait(100);
  await pointer("pointermove", handle("a"), { y: 340, kind: "touch" });
  await wait(1000);
  expect(item("a").dataset["sortableLifted"]).toBeUndefined();
  expect(capture.release).toHaveBeenCalledWith(1);
  await pointer("pointerup", handle("a"), { y: 340, kind: "touch" });

  await pointer("pointerdown", handle("b"), { y: 385, kind: "touch" });
  await wait(150);
  await pointer("pointerup", handle("b"), { y: 385, kind: "touch" });
  await wait(1000);
  expect(item("b").dataset["sortableLifted"]).toBeUndefined();
  expect(moves).toEqual([]);
  expect(order()).toEqual(["a", "b", "c"]);
});

test("按住期间轻微抖动不取消，仍在 280ms 拾起", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325, kind: "touch" });
  await pointer("pointermove", handle("a"), { y: 329, kind: "touch" });
  await wait(SORTABLE_LONG_PRESS_MS);
  expect(item("a").dataset["sortableLifted"]).toBe("");
  await pointer("pointercancel", handle("a"), { y: 329, kind: "touch" });
});

test("鼠标在手柄上按下移动即拾起，微小位移不拾起", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 327 });
  expect(item("a").dataset["sortableLifted"]).toBeUndefined();
  await pointer("pointermove", handle("a"), { y: 335 });
  expect(item("a").dataset["sortableLifted"]).toBe("");
  await pointer("pointermove", handle("a"), { y: 455 });
  expect(item("c").style.translate).toBe("0px -60px");
  expect(item("b").style.translate).toBe("0px -60px");
  await pointer("pointerup", handle("a"), { y: 455 });
  expect(order()).toEqual(["b", "c", "a"]);
});

test("向上拖动让上方的项下移，释放后落在目标位", async () => {
  await mount();
  await pointer("pointerdown", handle("c"), { y: 445 });
  await pointer("pointermove", handle("c"), { y: 300 });
  expect(item("a").style.translate).toBe("0px 60px");
  expect(item("b").style.translate).toBe("0px 60px");
  await pointer("pointerup", handle("c"), { y: 300 });
  expect(moves[0]?.ids).toEqual(["c", "a", "b"]);
});

test("Esc、pointercancel 与丢失指针捕获立即取消并保持原顺序", async () => {
  await mount();
  for (const cancel of ["escape", "pointercancel", "lostpointercapture"]) {
    await pointer("pointerdown", handle("a"), { y: 325 });
    await pointer("pointermove", handle("a"), { y: 395 });
    expect(item("b").style.translate).toBe("0px -60px");
    if (cancel === "escape")
      await act(
        async () =>
          void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
      );
    else await pointer(cancel, handle("a"), { y: 395 });
    for (const id of ["a", "b", "c"]) expect(item(id).style.translate).toBe("");
    expect(item("a").dataset["sortableLifted"]).toBeUndefined();
    expect(live()).toBe("已取消移动 A");
    // A late pointerup after cancellation must not commit anything.
    await pointer("pointerup", handle("a"), { y: 395 });
    expect(moves).toEqual([]);
    expect(order()).toEqual(["a", "b", "c"]);
  }
});

test("Esc 取消后的回位尚未结束时，可立即再次拖动并按正常位置排序", async () => {
  await mount();
  const offsets = new Map<HTMLElement, number>();
  Object.assign(HTMLElement.prototype, {
    animate(this: HTMLElement, frames: { translate: string[] }) {
      offsets.set(this, Number.parseFloat(frames.translate[0]!.split(" ")[1]!));
      let resolve!: () => void;
      const finished = new Promise<void>((done) => (resolve = done));
      return {
        finished,
        finish: () => {
          offsets.delete(this);
          resolve();
        },
      };
    },
  });
  for (const id of ["a", "b", "c"]) {
    const element = item(id);
    const measure = element.getBoundingClientRect;
    element.getBoundingClientRect = () => {
      const base = measure();
      const offset = offsets.get(element) ?? Number.parseFloat(element.style.translate.split(" ")[1] ?? "0");
      return new DOMRect(base.x, base.y + offset, base.width, base.height);
    };
  }
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  await act(
    async () =>
      void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  await pointer("pointerup", handle("a"), { y: 395 });
  expect(order()).toEqual(["a", "b", "c"]);
  expect(offsets.size).toBeGreaterThan(0);

  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  await pointer("pointerup", handle("a"), { y: 395 });
  expect(order()).toEqual(["b", "a", "c"]);
});

test("其他指针不能接管或结束当前拖动", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325, id: 1 });
  await pointer("pointermove", handle("a"), { y: 395, id: 1 });
  await pointer("pointerdown", handle("b"), { y: 385, id: 2 });
  await pointer("pointerup", handle("a"), { y: 395, id: 2 });
  expect(item("a").dataset["sortableLifted"]).toBe("");
  await pointer("pointerup", handle("a"), { y: 395, id: 1 });
  expect(order()).toEqual(["b", "a", "c"]);
});

test("手柄上的方向键调序，焦点留在同一手柄，位置稍后播报一次", async () => {
  await mount();
  handle("b").focus();
  await act(async () => {
    handle("b").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  });
  expect(order()).toEqual(["b", "a", "c"]);
  expect(moves[0]?.move).toEqual({ id: "b", from: 1, to: 0, source: "keyboard" });
  expect(document.activeElement).toBe(handle("b"));
  expect(live()).toBe("");
  await wait(500);
  expect(live()).toBe("B，第 1 项，共 3 项");

  // Only plain arrows reorder, and the ends stay put.
  await act(async () => {
    handle("b").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", shiftKey: true, bubbles: true, cancelable: true }),
    );
    handle("b").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  });
  expect(order()).toEqual(["b", "a", "c"]);
  expect(moves).toHaveLength(1);
});

test("上移与下移按钮得到同一顺序，端点禁用，点击后焦点留在可用的按钮上", async () => {
  await mount();
  const button = (name: string) =>
    [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (element) => element.getAttribute("aria-label") === name,
    )!;
  expect(button("上移a").disabled).toBe(true);
  expect(button("下移c").disabled).toBe(true);
  button("下移b").focus();
  await act(async () => button("下移b").click());
  expect(order()).toEqual(["a", "c", "b"]);
  // The activated button became disabled at the end, so focus moves to its sibling control on the same row.
  expect(document.activeElement).toBe(button("上移b"));
  await act(async () => button("上移b").click());
  expect(order()).toEqual(["a", "b", "c"]);
  expect(moves.map(({ move }) => move.source)).toEqual(["button", "button"]);
});

test("减少动效：不做位移动画与让位过渡，终态与业务结果不变", async () => {
  reduced = true;
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  expect(item("b").style.getPropertyValue("--hu-sortable-shift-duration")).toBe("var(--motion-instant)");
  await pointer("pointerup", handle("a"), { y: 395 });
  expect(order()).toEqual(["b", "a", "c"]);
  await act(async () => {
    handle("a").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  });
  expect(order()).toEqual(["a", "b", "c"]);
  expect(animate).not.toHaveBeenCalled();
});

test("正常动效：键盘调序让相关行滑到新位置，拖动让位使用 translate 过渡", async () => {
  await mount();
  await act(async () => {
    handle("b").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  });
  expect(animate).toHaveBeenCalledWith(
    { translate: ["0px 60px", "0px 0px"] },
    expect.objectContaining({ duration: 240 }),
  );
  expect(animate).toHaveBeenCalledWith(
    { translate: ["0px -60px", "0px 0px"] },
    expect.objectContaining({ duration: 240 }),
  );
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  expect(item("b").style.getPropertyValue("--hu-sortable-shift-duration")).toBe("var(--motion-spatial-fast)");
  expect(item("a").style.getPropertyValue("--hu-sortable-shift-duration")).toBe("var(--motion-instant)");
  await pointer("pointerdown", handle("a"), { y: 325, id: 2 });
  await pointer("pointercancel", handle("a"), { y: 395 });
});

test("禁用或只读：手柄与按钮不可用，指针和键盘都无法改变顺序", async () => {
  await mount({ disabled: true });
  expect(handle("a").disabled).toBe(true);
  expect([...host.querySelectorAll<HTMLButtonElement>("[data-sortable-move]")].every((button) => button.disabled)).toBe(
    true,
  );
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  await pointer("pointerup", handle("a"), { y: 395 });
  await act(async () => {
    handle("a").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
  });
  expect(moves).toEqual([]);
  expect(order()).toEqual(["a", "b", "c"]);
});

test("拖动中变为禁用会立即放下当前拾起", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325 });
  await pointer("pointermove", handle("a"), { y: 395 });
  await act(async () => root.render(<Harness disabled />));
  expect(item("a").dataset["sortableLifted"]).toBeUndefined();
  expect(item("b").style.translate).toBe("");
});

test("触屏手柄在拾起之前保留原生纵向滚动：CSS 是 pan-y，拾起前的 touchmove 不被拦截，拾起后才被拦截", async () => {
  const css = readFileSync(new FileURL("../src/styles/components/sortable.css", import.meta.url), "utf8");
  const rule = /\[data-sortable-handle\]\s*\{[^}]*\}/.exec(css)![0];
  expect(rule).toContain("touch-action: pan-y");
  expect(rule).not.toContain("touch-action: none");

  await mount();
  const touchmove = () => {
    const event = new Event("touchmove", { bubbles: true, cancelable: true });
    handle("a").dispatchEvent(event);
    return event.defaultPrevented;
  };
  await pointer("pointerdown", handle("a"), { y: 325, kind: "touch" });
  expect(touchmove()).toBe(false);
  await wait(SORTABLE_LONG_PRESS_MS);
  expect(item("a").dataset["sortableLifted"]).toBe("");
  expect(touchmove()).toBe(true);
  await pointer("pointerup", handle("a"), { y: 325, kind: "touch" });
  expect(touchmove()).toBe(false);
});

test("提前滑动取消拾起之后，同一手势的 touchmove 仍留给浏览器滚动", async () => {
  await mount();
  await pointer("pointerdown", handle("a"), { y: 325, kind: "touch" });
  await pointer("pointermove", handle("a"), { y: 290, kind: "touch" });
  await wait(SORTABLE_LONG_PRESS_MS + 20);
  expect(item("a").dataset["sortableLifted"]).toBeUndefined();
  const event = new Event("touchmove", { bubbles: true, cancelable: true });
  handle("a").dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
});

test("动效偏好在位移动画播放中变为减少：在途的 FLIP 立刻到终态", async () => {
  const playing: { finish: ReturnType<typeof vi.fn>; finished: Promise<void> }[] = [];
  Object.assign(HTMLElement.prototype, {
    animate: vi.fn(() => {
      const animation = { finish: vi.fn(), finished: new Promise<void>(() => undefined) };
      playing.push(animation);
      return animation;
    }),
  });
  let setPreference!: (value: "full" | "reduced") => void;
  function Switch() {
    const [preference, set] = useState<"full" | "reduced">("full");
    setPreference = set;
    return (
      <MotionProvider preference={preference}>
        <Harness />
      </MotionProvider>
    );
  }
  await act(async () => root.render(<Switch />));
  // jsdom lays nothing out: rows are positioned by their index, so a reorder moves them.
  for (const row of host.querySelectorAll<HTMLElement>("[data-sortable-id]")) {
    row.getBoundingClientRect = () => {
      const top = 300 + [...row.parentElement!.children].indexOf(row) * 60;
      return { top, bottom: top + 50, height: 50, left: 0, right: 200, width: 200, x: 0, y: top, toJSON: () => ({}) };
    };
  }
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[data-sortable-id="a"] [data-sortable-move="down"]')!.click(),
  );
  expect(playing.length).toBeGreaterThan(0);
  await act(async () => setPreference("reduced"));
  for (const animation of playing) expect(animation.finish).toHaveBeenCalledTimes(1);
});
