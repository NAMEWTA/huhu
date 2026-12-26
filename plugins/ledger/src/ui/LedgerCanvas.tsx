import { BarChart, LineChart, PieChart, RadarChart } from "echarts/charts";
import { GridComponent, LegendComponent, RadarComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import ReactECharts from "echarts-for-react/esm/core.js";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent,
  CanvasRenderer,
]);

const replaceMerge = ["series"];
const style = { width: "100%", height: "100%" };
export type ChartSelection = { componentType: string; dataIndex: number; seriesIndex: number };

export default function LedgerCanvas({
  option,
  chartRef,
  onSelect,
}: {
  option: EChartsOption;
  chartRef: RefObject<ReactECharts | null>;
  onSelect?: ((point: ChartSelection) => void) | undefined;
}) {
  const current = useRef(onSelect);
  useLayoutEffect(() => {
    current.current = onSelect;
  }, [onSelect]);
  const selectable = !!onSelect;
  const onEvents = useMemo(
    () =>
      selectable
        ? {
            click: (point: ChartSelection) => {
              if (point.componentType === "series") current.current?.(point);
            },
          }
        : {},
    [selectable],
  );
  return (
    <ReactECharts
      echarts={echarts}
      option={option}
      replaceMerge={replaceMerge}
      lazyUpdate
      autoResize={false}
      ref={chartRef}
      onEvents={onEvents}
      style={style}
    />
  );
}
