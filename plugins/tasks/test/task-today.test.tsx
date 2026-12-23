// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useTaskDayRefresh, useTaskToday } from "../src/ui/useTaskToday.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

function Today({ zone }: { zone: string | null | undefined }) {
  return <output>{String(useTaskToday(zone))}</output>;
}

function show(zone: string | null | undefined): string {
  act(() => root.render(<Today zone={zone} />));
  return container.querySelector("output")!.textContent!;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T23:45:00Z"));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

test("全局时区未知时不计算今天，也不退回浏览器时区", () => {
  expect(show(undefined)).toBe("null");
  expect(show(null)).toBe("null");
});

test("今天只由全局时区决定，同一时刻在不同时区得到不同日期", () => {
  expect(show("Asia/Taipei")).toBe("2026-12-02");
  expect(show("America/New_York")).toBe("2026-12-01");
});

test("在工作台时区的午夜刷新日期", () => {
  expect(show("UTC")).toBe("2026-12-01");
  act(() => {
    vi.advanceTimersByTime(15 * 60_000 - 1);
  });
  expect(container.querySelector("output")!.textContent).toBe("2026-12-01");
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(container.querySelector("output")!.textContent).toBe("2026-12-02");
});

test("跨日只重读一次，同日不安排就绪轮询", () => {
  const refresh = vi.fn();
  function Board() {
    const day = useTaskToday("UTC");
    useTaskDayRefresh(day, refresh);
    return <output>{day}</output>;
  }
  act(() => root.render(<Board />));
  act(() => vi.advanceTimersByTime(899_999));
  expect(refresh).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(container.textContent).toBe("2026-12-02");
  expect(refresh).toHaveBeenCalledOnce();
});
