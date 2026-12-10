// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CrossfadeSwitch, MotionProvider, type CrossfadeMode, type CrossfadeOrigin } from "../src/index.js";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  animations = installFakeAnimate();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.unstubAllGlobals();
});

function Keep() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" data-testid="keep" onClick={() => setCount(count + 1)}>
      {count}
    </button>
  );
}

const names = ["a", "b", "c"] as const;
const view = (key: string) => <input data-testid={`view-${key}`} aria-label={key} />;
const paneOf = (key: string) => host.querySelector<HTMLElement>(`[data-pane="${key}"]`);
const layers = () => Object.fromEntries([...host.querySelectorAll<HTMLElement>("[data-pane]")].map((pane) => [pane.dataset.pane, pane.dataset.layer]));

async function show(active: string, options: { mode?: CrossfadeMode; origin?: CrossfadeOrigin | null; preference?: "system" | "reduced" | "full"; retained?: boolean } = {}) {
  const panes = [...(options.retained ? [{ key: "keep", node: <Keep /> }] : []), { key: active, node: view(active) }];
  await act(() =>
    root.render(
      <MotionProvider preference={options.preference ?? "full"}>
        <CrossfadeSwitch activeKey={active} panes={panes} mode={options.mode ?? "peer"} origin={options.origin ?? null} />
      </MotionProvider>,
    ),
  );
}
const settle = (list: FakeAnimation[]) => act(async () => list.forEach((animation) => animation.finish()));

test("03 同级切换：新旧层同时 200ms 缓出淡入淡出，离场层立即 inert 且对读屏隐藏，结束后清理", async () => {
  await show("a");
  expect(animations).toHaveLength(0);
  await show("b");

  expect(layers()).toEqual({ b: "active", a: "leaving" });
  expect(paneOf("a")!.hasAttribute("inert")).toBe(true);
  expect(paneOf("a")!.getAttribute("aria-hidden")).toBe("true");
  expect(paneOf("b")!.hasAttribute("inert")).toBe(false);
  expect(animations.map((animation) => [(animation.target as HTMLElement).dataset.pane, animation.options.duration, animation.options.easing])).toEqual([
    ["a", 200, "cubic-bezier(0.16, 1, 0.3, 1)"],
    ["b", 200, "cubic-bezier(0.16, 1, 0.3, 1)"],
  ]);
  expect(animations[0]!.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  expect(animations[1]!.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);

  await settle(animations);
  expect(layers()).toEqual({ b: "active" });
  expect(host.querySelectorAll("[inert]")).toHaveLength(0);
});

test("连续快速切三次：旧过渡立即取消，只有最后一次意图可见且可聚焦", async () => {
  await show("a");
  await show("b");
  const first = [...animations];
  await show("c");

  expect(first.every((animation) => animation.state === "cancelled")).toBe(true);
  expect(layers()).toEqual({ c: "active", b: "leaving" });
  expect(paneOf("a")).toBeNull();
  const live = animations.filter((animation) => animation.state === "running");
  expect(live.map((animation) => (animation.target as HTMLElement).dataset.pane).sort()).toEqual(["b", "c"]);

  // The abandoned transition's completion must not clean up the newer one.
  await settle(first);
  expect(layers()).toEqual({ c: "active", b: "leaving" });

  await settle(live);
  expect(layers()).toEqual({ c: "active" });
  host.querySelector<HTMLInputElement>('[data-testid="view-c"]')!.focus();
  expect(document.activeElement).toBe(host.querySelector('[data-testid="view-c"]'));
});

test("系统减少动效：直达终态，不创建任何动画", async () => {
  await show("a", { preference: "reduced" });
  await show("b", { preference: "reduced" });
  expect(animations).toHaveLength(0);
  expect(layers()).toEqual({ b: "active" });
});

test("播放途中偏好切到减少动效：取消动画并立刻只剩终态", async () => {
  await show("a");
  await show("b");
  expect(layers()).toEqual({ b: "active", a: "leaving" });
  await show("b", { preference: "reduced" });
  expect(layers()).toEqual({ b: "active" });
  expect(animations.every((animation) => animation.state === "cancelled")).toBe(true);
});

test("instant 模式不播放转场", async () => {
  await show("a", { mode: "instant" });
  await show("b", { mode: "instant" });
  expect(animations).toHaveLength(0);
  expect(layers()).toEqual({ b: "active" });
});

test("04 图标展开：以触发器中心相对工作区的坐标为缩放原点，240ms ease-out，新层先于代码加载就位", async () => {
  await show("a");
  const surface = host.querySelector<HTMLElement>(".hu-crossfade")!;
  surface.getBoundingClientRect = () => ({ left: 56, top: 78, width: 900, height: 600, right: 956, bottom: 678, x: 56, y: 78, toJSON: () => ({}) });
  await show("b", { mode: "zoom", origin: { x: 28, y: 140 } });

  const incoming = paneOf("b")!;
  expect(incoming.style.transformOrigin).toBe("-28px 62px");
  expect(incoming.dataset.layer).toBe("active");
  const zoom = animations.find((animation) => animation.target === incoming)!;
  expect(zoom.options).toMatchObject({ duration: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  expect(zoom.frames[0]).toMatchObject({ transform: "scale(0.96)" });
  expect(zoom.frames[1]).toMatchObject({ transform: "scale(1)", opacity: 1 });

  await settle(animations);
  expect(incoming.style.transformOrigin).toBe("");
  expect(layers()).toEqual({ b: "active" });
});

test("04 没有合法来源坐标时回退到 03 同级切换", async () => {
  await show("a");
  const surface = host.querySelector<HTMLElement>(".hu-crossfade")!;
  surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 900, height: 600, right: 900, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
  await show("b", { mode: "zoom", origin: null });
  expect(animations.map((animation) => animation.options.duration)).toEqual([200, 200]);
  expect(paneOf("b")!.style.transformOrigin).toBe("");
  await settle(animations);

  await show("c", { mode: "zoom", origin: { x: Number.NaN, y: 4 } });
  expect(animations.slice(2).map((animation) => animation.options.duration)).toEqual([200, 200]);
});

test("保留的窗格在被隐藏时继续挂载并保留自己的状态；它离场时同样播放一次转场", async () => {
  await show("a", { retained: true });
  await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="keep"]')!.click());
  expect(host.querySelector('[data-testid="keep"]')!.textContent).toBe("1");
  expect(paneOf("keep")!.hidden).toBe(true);
  const kept = host.querySelector('[data-testid="keep"]');

  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <CrossfadeSwitch
          activeKey="keep"
          panes={[
            { key: "keep", node: <Keep /> },
            { key: "b", node: view("b") },
          ]}
        />
      </MotionProvider>,
    ),
  );
  expect(host.querySelector('[data-testid="keep"]')).toBe(kept);
  expect(paneOf("keep")!.hidden).toBe(false);
  expect(layers().keep).toBe("active");
  await settle(animations);

  await show("b", { retained: true });
  expect(layers()).toEqual({ keep: "leaving", b: "active" });
  await settle(animations);
  expect(layers()).toEqual({ keep: "hidden", b: "active" });
  expect(host.querySelector('[data-testid="keep"]')).toBe(kept);
  expect(host.querySelector('[data-testid="keep"]')!.textContent).toBe("1");
});

test("activeKey 之外没有窗格时不报错", async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <CrossfadeSwitch activeKey="missing" panes={[]} />
      </MotionProvider>,
    ),
  );
  expect(host.querySelectorAll("[data-pane]")).toHaveLength(0);
  expect(names).toHaveLength(3);
});

test("快速反向时从两侧当前透明度接续", async () => {
  await show("a");
  await show("b");
  paneOf("a")!.style.opacity = "0.42";
  paneOf("b")!.style.opacity = "0.58";
  await show("a");
  expect(animations.at(-2)?.frames[0]).toMatchObject({ opacity: "0.58" });
  expect(animations.at(-1)?.frames[0]).toMatchObject({ opacity: "0.42" });
  await settle(animations);
  expect(layers()).toEqual({ a: "active" });
});
