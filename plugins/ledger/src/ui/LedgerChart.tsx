import { APPEARANCE_CHANGED, MOTION_TOKENS, useCrossfadePaneActive, useMotionPolicy } from "@huhu/ui";
import type { EChartsOption } from "echarts";
import type ReactECharts from "echarts-for-react/esm/core.js";
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { ChartSelection } from "./LedgerCanvas.js";
import type { ChartTheme } from "./report-chart-options.js";

const LedgerCanvas = lazy(() => import("./LedgerCanvas.js"));

export function LedgerChart({
  id,
  build,
  onSelect,
  compact = false,
}: {
  id: string;
  build(theme: ChartTheme): EChartsOption;
  onSelect?(point: ChartSelection): void;
  compact?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReactECharts>(null);
  const [theme, setTheme] = useState<ChartTheme>();
  const [sized, setSized] = useState(false);
  const active = useCrossfadePaneActive();
  const { reduced } = useMotionPolicy();

  useEffect(() => {
    const element = container.current;
    if (!element || !active) return;
    const updateTheme = () => {
      const styles = getComputedStyle(element);
      const token = (name: string) => styles.getPropertyValue(name).trim();
      setTheme({
        foreground: token("--text"),
        muted: token("--muted"),
        surface: token("--panel"),
        border: token("--line"),
        accent: token("--accent"),
        income: token("--success-text"),
        expense: token("--danger-text"),
        palette: Array.from({ length: 8 }, (_, index) => token(`--tag-${index + 1}`)),
        fontFamily: styles.fontFamily,
      });
    };
    const resize = ([entry]: ResizeObserverEntry[]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      setSized(true);
      // 图表可能在快速换月时重建。按当前挂载的画布取实例，避免缩放已离场的那一份。
      const chart = chartRef.current?.getEchartsInstance();
      if (chart && !chart.isDisposed() && (chart.getWidth() !== width || chart.getHeight() !== height))
        chart.resize({ width, height });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    updateTheme();
    window.addEventListener(APPEARANCE_CHANGED, updateTheme);
    return () => {
      observer.disconnect();
      window.removeEventListener(APPEARANCE_CHANGED, updateTheme);
    };
  }, [active]);

  const option = useMemo<EChartsOption | undefined>(
    () =>
      sized && theme
        ? {
            ...build(theme),
            animation: !reduced,
            animationDuration: MOTION_TOKENS.enter,
            animationDurationUpdate: MOTION_TOKENS.peer,
            animationEasing: "cubicOut",
            animationEasingUpdate: "cubicOut",
          }
        : undefined,
    [build, sized, theme, reduced],
  );
  return (
    <div
      ref={container}
      className={compact ? "ledger-chart ledger-chart-compact" : "ledger-chart"}
      data-testid={`ledger-chart-${id}`}
      aria-hidden="true"
    >
      {option && (
        <Suspense fallback={null}>
          <LedgerCanvas option={option} chartRef={chartRef} onSelect={onSelect} />
        </Suspense>
      )}
    </div>
  );
}

/** hideCaption：外层卡片已显示同一标题时，只把标题留给读屏器，避免重复。 */
export function ReportTable({
  title,
  hideCaption = false,
  children,
}: {
  title: string;
  hideCaption?: boolean;
  children: ReactNode;
}) {
  const caption = useId();
  return (
    <div className="hu-data-table-scroll ledger-chart-table" role="region" aria-labelledby={caption} tabIndex={0}>
      <table className="hu-table">
        <caption id={caption} {...(hideCaption && { className: "ledger-caption-hidden" })}>
          {title}
        </caption>
        {children}
      </table>
    </div>
  );
}
