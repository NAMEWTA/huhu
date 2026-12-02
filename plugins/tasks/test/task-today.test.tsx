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

test("到达下一个日历日后每分钟刷新", () => {
  expect(show("UTC")).toBe("2026-12-01");
  act(() => {
    vi.advanceTimersByTime(31 * 60_000);
  });
  expect(container.querySelector("output")!.textContent).toBe("2026-12-02");
});

test("迟到的等待快照立即复核，同一时间点连续回传等待也只查一次", () => {
  const refresh = vi.fn();
  type Snapshot = Pick<TaskDto, "id" | "status" | "readiness" | "startAt">;
  const waiting: Snapshot = { id: "task-a", status: "open", readiness: "waiting", startAt: "2026-12-01T23:45:02Z" };
  function Readiness({ tasks }: { tasks: Snapshot[] | undefined }) {
    useTaskReadinessClock(tasks, "2026-12-01", refresh);
    return null;
  }
  const show = (tasks: Snapshot[] | undefined) => act(() => root.render(<Readiness tasks={tasks} />));
  show(undefined);
  act(() => vi.advanceTimersByTime(2_500));
  show([waiting]);
  act(() => vi.advanceTimersByTime(0));
  expect(refresh).toHaveBeenCalledTimes(1);
  show([{ ...waiting }]);
  act(() => vi.advanceTimersByTime(0));
  expect(refresh).toHaveBeenCalledTimes(1);

  show([waiting, { ...waiting, id: "task-b", startAt: "2026-12-01T23:45:03Z" }]);
  act(() => vi.advanceTimersByTime(500));
  expect(refresh).toHaveBeenCalledTimes(2);
  show([{ ...waiting, readiness: "ready" }]);
  act(() => vi.advanceTimersByTime(60_000));
  expect(refresh).toHaveBeenCalledTimes(2);
});
