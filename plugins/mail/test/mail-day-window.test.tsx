// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { ModuleReadsActive } from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MailPeriod } from "../src/shared/mail-calendar.js";
import { useMailDayWindow } from "../src/ui/mail-observation.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let renders: number;
let last: ReturnType<typeof useMailDayWindow>;
function Fixture({ period }: { period: MailPeriod }) {
  last = useMailDayWindow(period, "America/New_York");
  renders++;
  return (
    <output>
      {last?.from ?? "all"}:{last?.through ?? "all"}
    </output>
  );
}
const render = (period: MailPeriod, active = true) =>
  act(() =>
    root.render(
      <ModuleReadsActive.Provider value={active}>
        <Fixture period={period} />
      </ModuleReadsActive.Provider>,
    ),
  );
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2026-03-08T04:58:30.000Z"));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  renders = 0;
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("全部邮件没有时钟，有限日期窗口同日不渲染，Vault午夜及 DST 后真实边界才发布", async () => {
  await render("all");
  const beforeAll = renders;
  const idleTimers = vi.getTimerCount();
  await act(async () => vi.advanceTimersByTimeAsync(60_000));
  expect(renders).toBe(beforeAll);
  expect(vi.getTimerCount()).toBe(idleTimers);
  await render("yesterday");
  expect(last).toEqual({ zone: "America/New_York", from: "2026-03-06", through: "2026-03-06" });
  const beforeBoundary = renders;
  await act(async () => vi.advanceTimersByTimeAsync(30_000));
  expect(last?.through).toBe("2026-03-07");
  expect(renders).toBeGreaterThan(beforeBoundary);
  const beforeSameDay = renders;
  await act(async () => vi.advanceTimersByTimeAsync(60_000));
  expect(renders).toBe(beforeSameDay);

  // The next local midnight occurs after a 23-hour civil day, not 24 elapsed hours.
  vi.setSystemTime(new Date("2026-03-09T03:59:45.000Z"));
  await act(() => window.dispatchEvent(new Event("focus")));
  expect(last?.through).toBe("2026-03-07");
  await act(async () => vi.advanceTimersByTimeAsync(30_000));
  expect(last?.through).toBe("2026-03-08");

  await render("today", false);
  const parked = renders;
  await act(async () => vi.advanceTimersByTimeAsync(60_000));
  expect(renders).toBe(parked);
  expect(vi.getTimerCount()).toBe(idleTimers);
  vi.setSystemTime(new Date("2026-03-10T05:00:00.000Z"));
  await render("today", true);
  expect(last).toEqual({ zone: "America/New_York", from: "2026-03-10", through: "2026-03-10" });
});
