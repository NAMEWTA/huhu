import { ledgerMinorToDecimal } from "@huhu/contracts";
import type {
  BarSeriesOption,
  EChartsOption,
  LineSeriesOption,
  TooltipComponentFormatterCallbackParams,
  TooltipComponentOption,
} from "echarts";
import { displayMoney } from "../shared/money.js";

export type ChartTheme = {
  foreground: string;
  muted: string;
  surface: string;
  border: string;
  accent: string;
  income: string;
  expense: string;
  palette: string[];
  fontFamily: string;
};

export type MoneySeries = { name: string; amounts: string[]; color?: string; dashed?: boolean; area?: boolean };
export type MoneySlice = { name: string; amountMinor: string };
type Metric = { label: string; rule: string; score: number | null };

function base(theme: ChartTheme): EChartsOption {
  return { color: theme.palette, textStyle: { color: theme.foreground, fontFamily: theme.fontFamily } };
}

function legend(theme: ChartTheme): NonNullable<EChartsOption["legend"]> {
  return {
    type: "scroll",
    bottom: 0,
    left: "center",
    icon: "circle",
    itemWidth: 9,
    itemHeight: 9,
    itemGap: 18,
    textStyle: { color: theme.muted, overflow: "truncate", width: 112, fontFamily: theme.fontFamily },
    inactiveColor: theme.border,
    pageTextStyle: { color: theme.foreground },
    pageIconColor: theme.accent,
    pageIconInactiveColor: theme.border,
  };
}

function tooltip(theme: ChartTheme): TooltipComponentOption {
  return {
    confine: true,
    renderMode: "html",
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 10,
    padding: [8, 12],
    textStyle: { color: theme.foreground, fontFamily: theme.fontFamily },
  };
}

function textTooltip(lines: string[]) {
  const content = document.createElement("div");
  content.className = "ledger-chart-tooltip";
  for (const line of lines) {
    const row = document.createElement("div");
    row.textContent = line;
    content.append(row);
  }
  return content;
}

function chartNames(labels: string[]) {
  const used = new Set<string>();
  return labels.map((label) => {
    let name = label;
    for (let n = 2; used.has(name); n++) name = `${label}（${n}）`;
    used.add(name);
    return name;
  });
}

export function cartesianOption(
  theme: ChartTheme,
  currency: string,
  categories: string[],
  series: MoneySeries[],
  mode: "overview" | "line" | "bar" | "daily",
): EChartsOption {
  const digits = ledgerMinorToDecimal("0", currency).split(".")[1]?.length ?? 0;
  const scale = 10 ** digits;
  const tick = (value: number) => {
    const rounded = Number(value.toFixed(digits));
    return Math.abs(rounded) >= 10_000
      ? String(Number((rounded / 10_000).toFixed(digits + 4))) + "万"
      : String(rounded);
  };
  const stacked = mode === "bar";
  const compact = mode === "overview";
  const bar = mode !== "line";
  // 堆叠柱只圆最外端，避免每一段之间出现空隙。零值不占高度。
  const caps = new Map<number, number>();
  if (stacked)
    series.forEach(({ amounts }, i) =>
      amounts.forEach((value, day) => {
        if (value !== "0") caps.set(day, i);
      }),
    );
  const rounded: [number, number, number, number] = [5, 5, 0, 0];
  const names = chartNames(series.map(({ name }) => name));
  const plotted: (BarSeriesOption | LineSeriesOption)[] = series.map(({ amounts, color, dashed, area }, index) => {
    const data = amounts.map((amount) => Number(amount) / scale);
    const name = names[index]!;
    if (bar)
      return {
        name,
        type: "bar",
        ...(stacked && { stack: "total" }),
        barMaxWidth: stacked ? 24 : 16,
        barGap: "28%",
        barCategoryGap: "40%",
        data: stacked
          ? data.map((value, day) =>
              caps.get(day) === index ? { value, itemStyle: { borderRadius: rounded } } : value,
            )
          : data,
        itemStyle: { ...(color && { color }), ...(!stacked && { borderRadius: rounded }) },
        emphasis: { focus: "series" },
      };
    return {
      name,
      type: "line",
      data,
      smooth: false,
      symbol: "circle",
      symbolSize: categories.length > 12 ? 4 : 7,
      lineStyle: {
        type: dashed ? "dashed" : "solid",
        width: 2.5,
        cap: "round",
        join: "round",
        ...(color && { color }),
      },
      ...(color && { itemStyle: { color } }),
      ...(area &&
        color && {
          areaStyle: {
            opacity: 0.16,
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color },
                { offset: 1, color: theme.surface },
              ],
            },
          },
        }),
    };
  });
  return {
    ...base(theme),
    legend: legend(theme),
    grid: { top: compact ? 16 : 32, right: bar ? 10 : 26, bottom: 36, left: compact ? 10 : 4, containLabel: true },
    // Formatter amounts come from the exact DTO strings rather than the plotted coordinates.
    tooltip: {
      ...tooltip(theme),
      trigger: "axis",
      axisPointer: {
        type: bar ? "shadow" : "line",
        lineStyle: { color: theme.border },
        shadowStyle: { color: theme.border, opacity: 0.32 },
      },
      formatter: (params) => {
        const entries = Array.isArray(params) ? params : [params];
        const words = entries.flatMap(({ seriesIndex, dataIndex }) => {
          const item = series[seriesIndex ?? -1];
          const amount = item?.amounts[dataIndex];
          return item && amount !== undefined && (!bar || amount !== "0") ? [{ name: item.name, amount }] : [];
        });
        const total = words.reduce((sum, { amount }) => sum + BigInt(amount), 0n).toString();
        return textTooltip([
          entries[0]?.name ?? "",
          ...words.map(({ name, amount }) => `${name} ${displayMoney(amount, currency)}`),
          ...(stacked ? [`合计 ${displayMoney(total, currency)}`] : []),
        ]);
      },
    },
    xAxis: {
      type: "category",
      data: categories,
      boundaryGap: bar || categories.length === 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: theme.muted,
        margin: 12,
        hideOverlap: true,
        formatter: (value: string) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(5).replace("-", "/");
          if (/^\d{4}-\d{2}$/.test(value))
            return value.endsWith("-01") ? value.slice(2, 4) + "年1月" : Number(value.slice(5)) + "月";
          return value;
        },
      },
    },
    yAxis: {
      type: "value",
      show: !compact,
      name: currency,
      nameGap: 10,
      nameTextStyle: { color: theme.muted, align: "left" },
      splitNumber: 4,
      minInterval: 1 / scale,
      axisLabel: {
        color: theme.muted,
        formatter: tick,
      },
      splitLine: { lineStyle: { color: theme.border, type: "dashed" } },
    },
    series: plotted,
  };
}

export function pieOption(theme: ChartTheme, currency: string, slices: MoneySlice[]): EChartsOption {
  const names = chartNames(slices.map(({ name }) => name));
  return {
    ...base(theme),
    tooltip: {
      ...tooltip(theme),
      trigger: "item",
      formatter: (params) => {
        const point = Array.isArray(params) ? params[0] : params;
        const slice = slices[point?.dataIndex ?? -1];
        return slice
          ? textTooltip([slice.name, `${displayMoney(slice.amountMinor, currency)} · ${point?.percent ?? 0}%`])
          : "";
      },
    },
    legend: legend(theme),
    series: [
      {
        type: "pie",
        radius: ["52%", "76%"],
        center: ["50%", "45%"],
        bottom: 24,
        itemStyle: { borderRadius: 6, borderColor: theme.surface, borderWidth: 2 },
        label: { show: false },
        emphasis: {
          label: { show: true, color: theme.foreground, position: "center", width: 96, overflow: "truncate" },
          scaleSize: 4,
        },
        data: slices.map(({ amountMinor }, index) => ({ name: names[index]!, value: Number(amountMinor) })),
      },
    ],
  };
}

export function radarOption(theme: ChartTheme, metrics: Metric[]): EChartsOption {
  const available = metrics.filter((metric) => metric.score !== null);
  return {
    ...base(theme),
    tooltip: {
      ...tooltip(theme),
      trigger: "item",
      formatter: (_params: TooltipComponentFormatterCallbackParams) =>
        textTooltip(available.map(({ label, score }) => `${label} ${score} / 100`)),
    },
    radar: {
      radius: "56%",
      shape: "circle",
      splitNumber: 4,
      indicator: available.map(({ label }) => ({ name: label, max: 100 })),
      axisName: { color: theme.muted },
      axisLine: { lineStyle: { color: theme.border } },
      splitLine: { lineStyle: { color: theme.border } },
      splitArea: { show: false },
    },
    series: [
      {
        type: "radar",
        data: [
          {
            name: "财务健康",
            value: available.map(({ score }) => score!),
            itemStyle: { color: theme.accent },
            lineStyle: { color: theme.accent },
            areaStyle: { color: theme.accent, opacity: 0.2 },
          },
        ],
      },
    ],
  };
}
