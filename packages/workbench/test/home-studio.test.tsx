// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FocusCard } from "../src/home/FocusCard.js";
import { HabitsCard, useHabitWork } from "../src/home/HabitsCard.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

const fixtures = vi.hoisted(() => ({
  call: vi.fn(),
  refetch: vi.fn(),
  failed: false,
  hidden: false,
  current: { running: true, remainingSec: 1500, completedToday: 0, endsAt: "2026-12-26T00:10:00Z" as string | null },
}));
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => ({ vaultId: "vault", call: fixtures.call }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useCapability: (name: string) => ({
    data: name === "home.focus.get" ? fixtures.current : { habits: [] },
    isError: fixtures.failed,
    refetch: fixtures.refetch,
  }),
}));
let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
function Cards() {
  const work = useHabitWork();
  return (
    <>
      <FocusCard title="读书计时" />
      <HabitsCard cardTitle="清晨习惯" work={work.forInstance("instance")} />
    </>
  );
}
const render = () => act(() => root.render(<Cards />));
const time = () => host.querySelector('[data-testid="focus-time"]')!;
const clock = () => host.querySelector('[data-testid="card-focus"] svg circle[stroke-dasharray]')!;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T23:57:30Z"));
  fixtures.current = { running: true, remainingSec: 1500, completedToday: 0, endsAt: "2026-12-26T00:10:00Z" };
  fixtures.failed = fixtures.hidden = false;
  fixtures.call.mockClear();
  fixtures.refetch.mockClear();
  vi.spyOn(document, "hidden", "get").mockImplementation(() => fixtures.hidden);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("专注环以实际截止时间计算，跨日唤醒立即校准，隐藏期间停表，过期不自行结算", async () => {
  await render();
  expect(time().textContent).toBe("12:30");
  expect(time().getAttribute("role")).toBe("timer");
  expect(time().getAttribute("aria-live")).toBe("off");
  expect(clock()).not.toBeNull();
  expect(clock().getAttribute("pathLength")).toBe("100");
  expect(Number(clock().getAttribute("stroke-dashoffset"))).toBeCloseTo(50);
  fixtures.hidden = true;
  await act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(time().textContent).toBe("12:30");
  vi.setSystemTime(new Date("2026-12-26T00:05:00Z"));
  fixtures.hidden = false;
  await act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(time().textContent).toBe("05:00");
  expect(Number(clock().getAttribute("stroke-dashoffset"))).toBeCloseTo(20);
  vi.setSystemTime(new Date("2026-12-26T00:15:00Z"));
  await act(() => void window.dispatchEvent(new Event("pageshow")));
  expect(time().textContent).toBe("00:00");
  expect(clock().getAttribute("stroke-dashoffset")).toBe("0");
  expect(fixtures.call).not.toHaveBeenCalled();
  fixtures.current = { running: false, remainingSec: 1500, completedToday: 1, endsAt: null };
  await render();
  expect(time().textContent).toBe("25:00");
  expect(clock().getAttribute("stroke-dashoffset")).toBe("100");
  expect(host.textContent).toContain("今日完成 1 次");
});

test("专注与习惯卡都回读实例标题，读取失败保留标题、重试和原动作", async () => {
  await render();
  for (const title of ["读书计时", "清晨习惯"]) expect(host.textContent).toContain(title);
  fixtures.failed = true;
  await render();
  for (const title of ["读书计时", "清晨习惯"]) expect(host.textContent).toContain(title);
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(2);
  await act(() => host.querySelector("button")!.click());
  expect(fixtures.refetch).toHaveBeenCalledTimes(1);
  expect(fixtures.call).not.toHaveBeenCalled();
});
