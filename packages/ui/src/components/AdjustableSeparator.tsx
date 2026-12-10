import { useRef, type CSSProperties } from "react";

interface AdjustableSeparatorProps {
  label: string;
  controls: string;
  value: number;
  min: number;
  max: number;
  step: number;
  edge: "start" | "end";
  onChange(value: number): void;
  onReset(): void;
  className?: string;
  style?: CSSProperties | undefined;
  "data-column"?: string;
}

/** A focusable vertical splitter. Its owner supplies the pane geometry and persists width changes. */
export function AdjustableSeparator({ label, controls, value, min, max, step, edge, onChange, onReset, className = "", ...props }: AdjustableSeparatorProps) {
  const drag = useRef<{ pointer: number; x: number; value: number } | null>(null);
  const direction = edge === "start" ? 1 : -1;
  const clamp = (next: number) => Math.max(min, Math.min(max, Math.round(next)));
  return (
    <div
      {...props}
      className={`hu-adjustable-separator ${className}`.trimEnd()}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.isPrimary === false) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        drag.current = { pointer: event.pointerId, x: event.clientX, value };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.pointer === event.pointerId) onChange(clamp(start.value + direction * (event.clientX - start.x)));
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key === "Home") onReset();
        else if (event.key === "End") onChange(max);
        else if (event.key === "ArrowLeft") onChange(clamp(value - direction * step));
        else if (event.key === "ArrowRight") onChange(clamp(value + direction * step));
        else return;
        event.preventDefault();
      }}
    />
  );
}
