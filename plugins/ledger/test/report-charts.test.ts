// @vitest-environment jsdom
import type { EChartsOption, TooltipComponentFormatterCallbackParams } from "echarts";
import { expect, test } from "vitest";
import { cartesianOption, pieOption, radarOption, type ChartTheme } from "../src/ui/report-chart-options.js";

const theme: ChartTheme = {
  foreground: "text",
  muted: "muted",
  surface: "surface",
  border: "line",
  accent: "accent",
  income: "income",
  expense: "expense",
  palette: ["one", "two"],
  fontFamily: "sans-serif",
};

function tooltip(option: EChartsOption, params: TooltipComponentFormatterCallbackParams) {
  const config = Array.isArray(option.tooltip) ? option.tooltip[0] : option.tooltip;
  if (typeof config?.formatter !== "function") throw new Error("Missing tooltip formatter");
  return config.formatter(params, "");
}

const point = (
  dataIndex: number,
  seriesIndex: number,
  name: string,
  extras: { percent?: number } = {},
): Exclude<TooltipComponentFormatterCallbackParams, unknown[]> => ({
  dataIndex,
  seriesIndex,
  name,
  componentType: "series",
  componentSubType: "",
  componentIndex: 0,
  data: 0,
  value: 0,
  $vars: [],
  ...extras,
});

test("overview compares adjacent income and expense bars with exact amounts in the tooltip", () => {
  const option = cartesianOption(
    theme,
    "TWD",
    ["2026-01"],
    [
      { name: "收入", amounts: ["9007199254740993123"], color: theme.income },
      { name: "支出", amounts: ["2"], color: theme.expense },
    ],
    "overview",
  );
  expect(option.xAxis).toMatchObject({ type: "category", data: ["2026-01"] });
  expect(option.yAxis).toMatchObject({ type: "value", show: false });
  expect(option.series).toMatchObject([
    { type: "bar", itemStyle: { color: "income" } },
    { type: "bar", data: [0.02], itemStyle: { color: "expense" } },
  ]);
  expect(option.series).not.toContainEqual(expect.objectContaining({ stack: expect.anything() }));
  const body = tooltip(option, [point(0, 0, "2026-01"), point(0, 1, "2026-01")]);
  expect(body).toBeInstanceOf(HTMLElement);
  expect((body as HTMLElement).textContent).toContain("TWD 90071992547409931.23");
});

test("stacked bars add exact values before formatting and duplicate legends remain independent", () => {
  const option = cartesianOption(
    theme,
    "JPY",
    ["2026-01-01"],
    [
      { name: "分类", amounts: ["9007199254740993"] },
      { name: "分类", amounts: ["2"] },
    ],
    "bar",
  );
  expect(option.series).toMatchObject([
    { name: "分类", type: "bar", stack: "total" },
    { name: "分类（2）", type: "bar", stack: "total" },
  ]);
  expect(option.series).toMatchObject([
    { barMaxWidth: 24, data: [expect.any(Number)] },
    { barMaxWidth: 24, data: [{ value: 2, itemStyle: { borderRadius: [5, 5, 0, 0] } }] },
  ]);
  const body = tooltip(option, [point(0, 0, "2026-01-01"), point(0, 1, "2026-01-01")]) as HTMLElement;
  expect(body.lastElementChild?.textContent).toBe("合计 JPY 9007199254740995");
});

test("donut slices keep precision and treat category labels as text; radar omits unavailable axes", () => {
  const label = "<img src=broken>";
  const pie = pieOption(theme, "CNY", [{ name: label, amountMinor: "9007199254740993" }]);
  expect(pie.series).toMatchObject([{ type: "pie", radius: ["52%", "76%"] }]);
  const body = tooltip(pie, point(0, 0, label, { percent: 100 })) as HTMLElement;
  expect(body.querySelector("img")).toBeNull();
  expect(body.textContent).toContain(label);
  expect(body.textContent).toContain("CNY 90071992547409.93 · 100%");

  const metrics = [
    { label: "储蓄", rule: "", score: 40 },
    { label: "保障", rule: "", score: null },
    { label: "杠杆", rule: "", score: 70 },
    { label: "投资", rule: "", score: 20 },
  ];
  const radar = radarOption(theme, metrics);
  expect(radar.radar).toMatchObject({
    indicator: [
      { name: "储蓄", max: 100 },
      { name: "杠杆", max: 100 },
      { name: "投资", max: 100 },
    ],
  });
  expect(radar.series).toMatchObject([{ type: "radar", data: [{ value: [40, 70, 20] }] }]);
});

test("每日收支各自从零基线比较，保留横向短标签和完整时点提示", () => {
  const config = cartesianOption(
    theme,
    "CNY",
    ["2026-12-01", "2026-12-21"],
    [
      { name: "收入", amounts: ["3000", "0"] },
      { name: "支出", amounts: ["250", "13000"] },
    ],
    "daily",
  );
  expect(config.series).toMatchObject([
    { type: "bar", barMaxWidth: 16, data: [30, 0] },
    { type: "bar", barMaxWidth: 16, data: [2.5, 130] },
  ]);
  expect(config.series).not.toContainEqual(expect.objectContaining({ stack: expect.anything() }));
  const axis = config.xAxis as { axisLabel: { formatter(label: string): string } };
  expect(axis.axisLabel.formatter("2026-12-21")).toBe("12/21");
  const tip = tooltip(config, [point(1, 1, "2026-12-21")]) as HTMLElement;
  expect(tip.textContent).toContain("2026-12-21");
  expect(tip.textContent).toContain("支出 CNY 130.00");
  expect(tip.textContent).not.toContain("合计");
});

test.each([
  ["CNY", 0.1 + 0.2, "0.3", 0.01],
  ["KWD", -0.00000001, "0", 0.001],
  ["KWD", 12345.678, "1.2345678万", 0.001],
  ["JPY", 10001, "1.0001万", 1],
] as const)("金额轴用 %s 的最小单位去浮点尾数，万元刻度不丢有效位", (currency, value, label, interval) => {
  const option = cartesianOption(theme, currency, ["2026-01"], [{ name: "账户", amounts: ["1"] }], "bar");
  expect(option.yAxis).toMatchObject({ name: currency, minInterval: interval });
  const axis = option.yAxis as { axisLabel: { formatter(value: number): string } };
  expect(axis.axisLabel.formatter(value)).toBe(label);
});
