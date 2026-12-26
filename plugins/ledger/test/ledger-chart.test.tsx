// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { MotionProvider } from "@huhu/ui";
import { expect, test, vi } from "vitest";
import { MonthlyTrend } from "../src/ui/ReportCharts.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
type Props = {
  option: object;
  onEvents: { click(point: { componentType: string; seriesIndex: number; dataIndex: number }): void };
};
const harness = vi.hoisted(() => ({ last: undefined as Props | undefined }));
vi.mock("echarts-for-react/esm/core.js", () => ({
  default: (props: Props) => {
    harness.last = props;
    return null;
  },
}));

test("未改变的月序列共用绘图参数和事件绑定，点击用最新下钻条件，币种变更重建参数", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private update: (entries: unknown[]) => void) {}
      observe(target: Element) {
        this.update([{ target, contentRect: { width: 420, height: 200 } }]);
      }
      disconnect() {}
      unobserve() {}
    },
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    const months = ["2026-01", "2026-02"].map((month) => ({
      from: month + "-01",
      to: month + "-28",
      count: 1,
      incomeMinor: "100",
      expenseMinor: "0",
      transferInMinor: "0",
      transferOutMinor: "0",
    }));
    const render = (currency: string, open: () => void) =>
      act(async () => {
        root.render(
          <MotionProvider preference="reduced">
            <MonthlyTrend id="monthly" currency={currency} months={months} open={open} />
          </MotionProvider>,
        );
      });
    const first = vi.fn(),
      next = vi.fn();
    await import("../src/ui/LedgerCanvas.js");
    await render("CNY", first);
    await vi.waitFor(() => expect(harness.last).toBeDefined());
    const initial = harness.last!;
    await render("CNY", next);
    expect(harness.last?.option).toBe(initial.option);
    expect(harness.last?.onEvents).toBe(initial.onEvents);
    initial.onEvents.click({ componentType: "series", dataIndex: 1, seriesIndex: 0 });
    expect(first).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith("2026-02 收入明细", { from: "2026-02-01", to: "2026-02-28", types: ["income"] });
    await render("JPY", next);
    expect(harness.last?.option).not.toBe(initial.option);
  } finally {
    await act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
