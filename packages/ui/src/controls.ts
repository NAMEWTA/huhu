import type { AriaAttributes, ReactElement } from "react";
import { Button as CoreButton, type ButtonProps as CoreButtonProps } from "./components/ui.js";

/** Ordinary actions share the native button and its states. Layout belongs to the caller's container. */
export interface ButtonProps
  extends
    AriaAttributes,
    Pick<
      CoreButtonProps,
      | "children"
      | "ref"
      | "id"
      | "title"
      | "type"
      | "name"
      | "value"
      | "form"
      | "disabled"
      | "loading"
      | "onClick"
      | "onFocus"
      | "onBlur"
      | "onKeyDown"
      | "onKeyUp"
      | "draggable"
      | "onDragStart"
      | "onDragEnd"
      | "variant"
      | "icon"
      | "controlSize"
    > {
  "data-testid"?: string;
  className?: never;
  style?: never;
}

export const Button: (props: ButtonProps) => ReactElement = CoreButton;

export { CompletionButton, ContentButton, RoundSubmitButton } from "./components/ContentButton.js";
export { NewTabIconLink } from "./components/IconLink.js";
export { useControlErrorMotion } from "./components/control-error-motion.js";
