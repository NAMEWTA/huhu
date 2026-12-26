// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "../src/index.js";
import { CollapsibleHeader } from "../src/image-transition.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let reduced = false;
let native = false;
const coverHeight = 200;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reduced = false;
  native = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? reduced : false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal("CSS", { supports: () => native });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => coverHeight });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "offsetHeight");
});

const onBack = vi.fn();

function mount() {
  return act(async () =>
    root.render(
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        <CollapsibleHeader
          cover={<img alt="封面" src="data:," />}
          title="海岸"
          backLabel="返回图片目录"
          onBack={onBack}
          actions={<button type="button">查看原图</button>}
          ariaLabel="海岸图片详情"
        >
          <p>正文</p>
        </CollapsibleHeader>
      </MotionProvider>,
    ),
  );
}

const scroller = () => host.querySelector<HTMLElement>(".hu-collapsible-header")!;
const fold = () => scroller().style.getPropertyValue("--hu-fold");
async function scrollTo(top: number) {
  await act(async () => {
    scroller().scrollTop = top;
    scroller().dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(20);
  });
}

test("renders a named, keyboard-focusable scroll region with cover, sticky bar, back button and body", async () => {
  onBack.mockClear();
  await mount();
  const region = host.querySelector<HTMLElement>('[role="region"]')!;
  expect(region.getAttribute("aria-label")).toBe("海岸图片详情");
  expect(region.tabIndex).toBe(0);
  region.focus();
  expect(document.activeElement).toBe(region);
  expect(host.querySelector(".hu-collapsible-header-cover img")!.getAttribute("alt")).toBe("封面");
  expect(host.querySelector("header.hu-collapsible-header-bar h1")!.textContent).toBe("海岸");
  expect(host.querySelector(".hu-collapsible-header-body")!.textContent).toBe("正文");
  const back = host.querySelector<HTMLButtonElement>('button[aria-label="返回图片目录"]')!;
  await act(async () => back.click());
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(host.querySelector("header")!.textContent).toContain("查看原图");
});

test("the fold progress follows the scroll position, is clamped and restores when scrolling back", async () => {
  await mount();
  expect(fold()).toBe("0");
  await scrollTo(100);
  expect(fold()).toBe("0.5");
  await scrollTo(150);
  expect(fold()).toBe("0.75");
  await scrollTo(9999);
  expect(fold()).toBe("1");
  await scrollTo(0);
  expect(fold()).toBe("0");
});

test("a burst of scroll events is applied once per frame", async () => {
  const raf = vi.spyOn(window, "requestAnimationFrame");
  await mount();
  raf.mockClear();
  await act(async () => {
    scroller().scrollTop = 40;
    for (let i = 0; i < 5; i++) scroller().dispatchEvent(new Event("scroll"));
  });
  expect(raf).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTime(20));
  expect(fold()).toBe("0.2");
});

test("reduced motion keeps the sticky bar and back button but never folds the cover", async () => {
  reduced = true;
  await mount();
  expect(scroller().hasAttribute("data-reduced")).toBe(true);
  await scrollTo(150);
  expect(fold()).toBe("");
  expect(host.querySelector<HTMLButtonElement>('button[aria-label="返回图片目录"]')).not.toBeNull();
  expect(host.querySelector("header.hu-collapsible-header-bar")).not.toBeNull();
});

test("when the browser drives the fold natively the script stays out of the way", async () => {
  native = true;
  await mount();
  expect(scroller().hasAttribute("data-native")).toBe(true);
  await scrollTo(100);
  expect(fold()).toBe("");
});

test("removes its scroll listener and custom property on unmount", async () => {
  await mount();
  const element = scroller();
  await scrollTo(100);
  expect(fold()).toBe("0.5");
  await act(async () => root.unmount());
  expect(element.style.getPropertyValue("--hu-fold")).toBe("");
  root = createRoot(host);
});
