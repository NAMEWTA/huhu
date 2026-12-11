import { AdjustableSeparator } from "@huhu/ui";
import type { CSSProperties } from "react";
import { COLUMN_WIDTHS, KEY_STEP, type Column } from "./columns.js";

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
  return (
    <div className="tasks-column-edge" style={style}>
      <AdjustableSeparator
        variant="edge"
        data-column={column}
        label={label}
        controls={controls}
        min={COLUMN_WIDTHS[column].min}
        max={max}
        value={value}
        step={KEY_STEP}
        edge={column === "sidebar" ? "start" : "end"}
        onChange={onChange}
        onReset={onReset}
      />
    </div>
  );
}
