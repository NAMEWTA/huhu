import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { COLUMN_WIDTHS, stepColumn, type Column } from "./columns.js";

/**
 * 栏间分隔线（ARIA 可聚焦 separator）：指针拖动、双击还原标准宽度、方向键每次 16px、Home 还原、End 到上限。
 * 值只表达“这一栏”的宽度，上下限由容器剩余空间决定。
 */
export function ColumnSeparator({
  column,
  label,
  controls,
  value,
  max,
  style,
  onChange,
  onReset,
}: {
  column: Column;
  label: string;
  controls: string;
  value: number;
  max: number;
  style?: CSSProperties;
  onChange(width: number): void;
  onReset(): void;
}) {
  const bounds = COLUMN_WIDTHS[column];
  const drag = useRef<{ pointer: number; x: number; value: number } | null>(null);
  const sign = column === "sidebar" ? 1 : -1;
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    onChange(Math.max(bounds.min, Math.min(max, Math.round(start.value + sign * (event.clientX - start.x)))));
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = stepColumn(column, value, event.key, max);
    if (next === null) return;
    event.preventDefault();
    if (event.key === "Home") onReset();
    else onChange(next);
  };
  return (
    <div
      className="tasks-column-edge"
      data-column={column}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={bounds.min}
      aria-valuemax={max}
      aria-valuenow={value}
      style={style}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        drag.current = { pointer: event.pointerId, x: event.clientX, value };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={onReset}
      onKeyDown={key}
    />
  );
}
