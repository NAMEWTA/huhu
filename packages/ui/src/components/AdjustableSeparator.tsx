import { useRef, useState, type ComponentProps, type Ref } from "react";

interface AdjustableSeparatorProps {
  ref?: Ref<HTMLDivElement>;
  label: string;
  controls: string;
  value: number;
  min: number;
  max: number;
  step: number;
  edge: "start" | "end";
  onChange(value: number): void;
  onReset(): void;
  /** If supplied, pointer motion is a preview and onChange commits only on release. */
  onPreviewChange?(value: number | null): void;
  variant?: "pane" | "edge" | "divider";
  "data-column"?: string;
}

/** A focusable vertical splitter. Its owner supplies the pane geometry and persists width changes. */
export function AdjustableSeparator({
  label,
  controls,
  value,
  min,
  max,
  step,
  edge,
  onChange,
  onReset,
  onPreviewChange,
  variant = "pane",
  ref,
  "data-column": column,
}: AdjustableSeparatorProps) {
  const drag = useRef<{ pointer: number; x: number; start: number; width: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  const direction = edge === "start" ? 1 : -1;
  const clamp = (next: number) => Math.max(min, Math.min(max, Math.round(next)));

  function finish(pointer: number, commit: boolean) {
    const pending = drag.current;
    if (!pending || pending.pointer !== pointer) return;
    drag.current = null;
    setResizing(false);
    if (onPreviewChange) {
      onPreviewChange(null);
      const width = clamp(pending.width);
      if (commit && width !== pending.start) onChange(width);
    } else if (!commit && pending.width !== pending.start) {
      onChange(clamp(pending.start));
    }
  }

  return (
    <div
      ref={ref}
      data-column={column}
      className="hu-adjustable-separator"
      data-separator={variant}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      data-resizing={resizing || undefined}
      onPointerDown={(event) => {
        if (drag.current || event.button !== 0 || event.isPrimary === false) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        drag.current = { pointer: event.pointerId, x: event.clientX, start: value, width: value };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setResizing(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current || current.pointer !== event.pointerId) return;
        const width = clamp(current.start + direction * (event.clientX - current.x));
        if (width === current.width) return;
        current.width = width;
        (onPreviewChange ?? onChange)(width);
      }}
      onPointerUp={(event) => finish(event.pointerId, true)}
      onPointerCancel={(event) => finish(event.pointerId, false)}
      onLostPointerCapture={(event) => finish(event.pointerId, false)}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (drag.current) {
          if (event.key !== "Escape") return;
          const { pointer } = drag.current;
          finish(pointer, false);
          if (event.currentTarget.hasPointerCapture?.(pointer)) event.currentTarget.releasePointerCapture(pointer);
        } else if (event.key === "Home") onReset();
        else if (event.key === "End") onChange(max);
        else if (event.key === "ArrowLeft") onChange(clamp(value - direction * step));
        else if (event.key === "ArrowRight") onChange(clamp(value + direction * step));
        else return;
        event.preventDefault();
      }}
    />
  );
}

type ResizeHandleProps = Pick<
  ComponentProps<"span">,
  | "aria-controls"
  | "aria-disabled"
  | "aria-valuetext"
  | "onDoubleClick"
  | "onPointerDown"
  | "onPointerMove"
  | "onPointerUp"
  | "onPointerCancel"
  | "onLostPointerCapture"
  | "onKeyDown"
> & {
  "aria-label": string;
  "aria-orientation": "vertical" | "horizontal";
  "aria-valuemin": number;
  "aria-valuemax": number;
  "aria-valuenow": number;
  className?: never;
  style?: never;
} & (
    | { variant: "grid"; gridColumn: string; gridRow: string }
    | { variant: "overlay"; bounds: { left: number; top: number; width: number; height: number } }
    | { variant: "column" | "panel" }
  );

/** Split layouts own their coordinate system and drag transactions. The handle owns the target and its feedback. */
export function ResizeHandle({ className: _className, style: _style, ...props }: ResizeHandleProps) {
  const common = {
    role: "separator",
    tabIndex: 0,
    className: "hu-resize-handle",
    "data-handle": props.variant,
  } as const;
  if (props.variant === "grid") {
    const { gridColumn, gridRow, variant: _variant, ...events } = props;
    return <span {...events} {...common} style={{ gridColumn, gridRow }} />;
  }
  if (props.variant === "overlay") {
    const {
      bounds: { left, top, width, height },
      variant: _variant,
      ...events
    } = props;
    return <span {...events} {...common} style={{ left, top, width, height }} />;
  }
  const { variant: _variant, ...events } = props;
  return <span {...events} {...common} />;
}
