import type { AriaAttributes, ComponentProps } from "react";

export type ControlSize = "standard" | "compact" | "micro" | "medium" | "large";

export interface ControlProps extends AriaAttributes {
  className?: never;
  style?: never;
  "data-testid"?: string | undefined;
}

export type ActionProps = ControlProps &
  Pick<
    ComponentProps<"button">,
    | "ref"
    | "id"
    | "role"
    | "title"
    | "type"
    | "name"
    | "value"
    | "form"
    | "formNoValidate"
    | "autoFocus"
    | "tabIndex"
    | "disabled"
    | "onClick"
    | "onDoubleClick"
    | "onFocus"
    | "onBlur"
    | "onKeyDown"
    | "onKeyUp"
    | "draggable"
    | "onDragStart"
    | "onDragEnd"
    | "onContextMenu"
    | "onMouseDown"
    | "onPointerDown"
    | "onPointerMove"
    | "onPointerUp"
    | "onLostPointerCapture"
  > & { controlSize?: ControlSize };
