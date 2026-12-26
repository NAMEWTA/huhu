// @vitest-environment jsdom

import { MotionProvider } from "@huhu/ui";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OkBlob } from "../src/vendor/open-knowledge/app/src/components/OkBlob";
import { IDLE_RESET_MS } from "../src/vendor/open-knowledge/app/src/components/ok-blob-logic";

const start = vi.fn();
const frame = vi.fn(() => 23);
const cancel = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal("requestAnimationFrame", frame);
  vi.stubGlobal("cancelAnimationFrame", cancel);
  // jsdom has SVG elements but no SMIL clock. Observe starts on the real drawing nodes.
  Object.defineProperty(SVGElement.prototype, "beginElementAt", { configurable: true, value: start });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(SVGElement.prototype, "beginElementAt");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test("blink, escalating clicks and one burst per rapid sequence start on mount, even after idle", () => {
  const rage = vi.fn();
  const { getByRole } = render(
    <MotionProvider preference="full">
      <OkBlob aria-label="Agent" onRage={rage} />
    </MotionProvider>,
  );
  const icon = getByRole("img", { name: "Agent" });
  expect(icon.querySelectorAll(".ok-blob-eye [type=scale]")).toHaveLength(2);
  expect(start).toHaveBeenCalledWith(1.68);
  expect(start).toHaveBeenCalledWith(1.72);
  expect(icon.querySelector("[repeatCount]")).toBeNull();
  act(() => {
    vi.advanceTimersByTime(10_000);
  });
  for (const duration of ["500ms", "550ms", "650ms"]) {
    start.mockClear();
    fireEvent.click(icon);
    expect(icon.querySelector(".ok-blob-group > [type=scale]")?.getAttribute("dur")).toBe(duration);
    expect(start).toHaveBeenCalledWith(0);
  }
  const burst = icon.querySelector('[data-slot="ok-blob-burst"]');
  expect(burst?.querySelectorAll("circle")).toHaveLength(16);
  expect(rage).toHaveBeenCalledTimes(1);
  fireEvent.click(icon);
  expect(icon.querySelector('[data-slot="ok-blob-burst"]')).toBe(burst);
  expect(rage).toHaveBeenCalledTimes(2);
  act(() => {
    vi.advanceTimersByTime(IDLE_RESET_MS);
  });
  expect(icon.querySelector("circle")).toBeNull();
  expect(icon.querySelector(".ok-blob-happy-eye.ok-blob-eye-hidden")).toBeTruthy();
});

test("reduced motion stops an active celebration and tracking, with static expressions and callbacks intact", () => {
  const rage = vi.fn();
  const view = (preference: "full" | "reduced") => (
    <MotionProvider preference={preference}>
      <OkBlob celebrateSignal={1} onRage={rage} />
    </MotionProvider>
  );
  const { container, rerender } = render(view("full"));
  const svg = container.querySelector("svg")!;
  expect(svg.querySelectorAll("circle")).toHaveLength(16);
  fireEvent.mouseMove(document, { clientX: 160 });
  expect(frame).toHaveBeenCalled();
  rerender(view("reduced"));
  expect(cancel).toHaveBeenCalledWith(23);
  expect(svg.querySelector("circle, animate, [type=scale]")).toBeNull();
  frame.mockClear();
  fireEvent.mouseMove(document, { clientX: 202 });
  expect(frame).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(IDLE_RESET_MS);
  });
  for (let i = 0; i < 3; i++) fireEvent.click(svg);
  expect(rage).toHaveBeenCalledOnce();
  expect(svg.querySelector(".ok-blob-happy-eye:not(.ok-blob-eye-hidden)")).toBeTruthy();
  expect(svg.querySelector("circle, animate, [type=scale]")).toBeNull();
  rerender(view("full"));
  expect(svg.querySelector("circle, .ok-blob-group > [type=scale]")).toBeNull();
  fireEvent.click(svg);
  expect(svg.querySelector(".ok-blob-group > [type=scale]")).toBeTruthy();
  expect(svg.querySelectorAll("circle")).toHaveLength(16);
  rerender(view("reduced"));
  rerender(view("full"));
  expect(svg.querySelector(".ok-blob-group > [type=scale]")).toBeNull();
});

test("sleeping keeps closed eyes and static letters under reduced motion", () => {
  const view = (preference: "full" | "reduced") => (
    <MotionProvider preference={preference}>
      <OkBlob variant="sleeping" celebrateSignal={1} />
    </MotionProvider>
  );
  const { container, rerender } = render(view("full"));
  const svg = container.querySelector("svg")!;
  fireEvent.click(svg);
  expect(svg.querySelector("circle, .ok-blob-group > [type=scale]")).toBeNull();
  expect(svg.querySelector(".ok-blob-body [type=scale]")?.getAttribute("dur")).toBe("4800ms");
  expect(svg.querySelectorAll("text animate")).toHaveLength(2);
  expect(start).toHaveBeenCalledWith(1.2);
  rerender(view("reduced"));
  expect(svg.querySelector("animate, [type=scale], [type=translate]")).toBeNull();
  expect(svg.querySelectorAll(".ok-blob-sleeping-eye")).toHaveLength(2);
  expect(svg.querySelectorAll('text[opacity="0.7"]')).toHaveLength(2);
});

test("hiding and unmounting cancel outstanding frames and timers without replaying a previous signal", () => {
  const hidden = vi.spyOn(document, "hidden", "get");
  const { container, unmount } = render(
    <MotionProvider preference="full">
      <OkBlob celebrateSignal={1} />
    </MotionProvider>,
  );
  const svg = container.querySelector("svg")!;
  expect(svg.querySelector("circle")).toBeTruthy();
  fireEvent.mouseMove(document, { clientX: 97 });
  hidden.mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  expect(cancel).toHaveBeenCalledWith(23);
  expect(svg.querySelector("circle, animate, [type=scale]")).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  expect(svg.querySelector("circle")).toBeNull();
  expect(svg.querySelector(".ok-blob-eye [type=scale]")).toBeTruthy();
  fireEvent.click(svg);
  fireEvent.mouseMove(document, { clientX: 105 });
  cancel.mockClear();
  unmount();
  expect(cancel).toHaveBeenCalledWith(23);
  expect(vi.getTimerCount()).toBe(0);
  frame.mockClear();
  fireEvent.mouseMove(document, { clientX: 201 });
  expect(frame).not.toHaveBeenCalled();
});
