import type { ComponentProps } from "react";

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
