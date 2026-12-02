// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useTaskReadinessClock, useTaskToday } from "../src/ui/useTaskToday.js";
import type { TaskDto } from "@huhu/contracts";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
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

type Snapshot = Pick<TaskDto, "id" | "status" | "waitingReasons" | "startAt">;
const startAt = "2026-12-01T23:45:02Z";
const waiting: Snapshot = { id: "task-a", status: "open", startAt, waitingReasons: [`最早可做时间未到（${startAt}）`] };

function Readiness({ tasks, refresh }: { tasks: Snapshot[] | undefined; refresh(): void }) {
  useTaskReadinessClock(tasks, "2026-12-01", refresh);
  return <output>{tasks?.[0]?.waitingReasons.length ? "等待" : "可做"}</output>;
}

test("浏览器时钟快数秒，首次刷新服务端仍等待，后续复查解锁", () => {
  // Client is already past startAt while the Engine is still three seconds away.
  vi.setSystemTime(new Date("2026-12-01T23:45:02.500Z"));
  const engineReadyAt = Date.now() + 3_000;
  const stableSnapshot = [waiting];
  const refresh = vi.fn(() => show(Date.now() < engineReadyAt ? stableSnapshot : [{ ...waiting, waitingReasons: [] }]));
  const show = (tasks: Snapshot[]) => root.render(<Readiness tasks={tasks} refresh={refresh} />);
  act(() => show(stableSnapshot));
  act(() => vi.advanceTimersByTime(0));
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(container.textContent).toBe("等待");
  act(() => vi.advanceTimersByTime(1_000));
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(container.textContent).toBe("等待");
  act(() => vi.advanceTimersByTime(2_000));
  expect(refresh).toHaveBeenCalledTimes(3);
  expect(container.textContent).toBe("可做");
  act(() => vi.advanceTimersByTime(60_000));
  expect(refresh).toHaveBeenCalledTimes(3);
});

test("超过偏移窗口后停止复查，单纯前置等待不安排复查", () => {
  const refresh = vi.fn();
  act(() => root.render(<Readiness tasks={[waiting, { ...waiting, id: "prerequisite", waitingReasons: ["等待前置"] }]} refresh={refresh} />));
  for (let i = 0; i < 62; i++) act(() => vi.advanceTimersByTime(1_000));
  const calls = refresh.mock.calls.length;
  expect(calls).toBeGreaterThan(2);
  expect(calls).toBeLessThan(12);
  act(() => vi.advanceTimersByTime(120_000));
  expect(refresh).toHaveBeenCalledTimes(calls);
});
