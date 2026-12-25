import { Check, type LucideIcon } from "lucide-react";
import type { AriaAttributes, ComponentPropsWithRef, CSSProperties, ReactNode } from "react";

interface ActionProps
  extends
    AriaAttributes,
    Pick<
      ComponentPropsWithRef<"button">,
      "ref" | "id" | "title" | "disabled" | "onClick" | "onFocus" | "onBlur" | "onKeyDown" | "onKeyUp"
    > {
  className?: never;
  style?: never;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}

type ContentVariant =
  | "text"
  | "selectable"
  | "row"
  | "preview"
  | "navigation"
  | "disclosure"
  | "property"
  | "link"
  | "chip"
  | "compact-chip"
  | "card"
  | "sample"
  | "footer"
  | "calendar-day";

type ContentButtonProps = ActionProps & {
  tabIndex?: 0 | -1;
  children: ReactNode;
  tone?: "accent" | "warning" | "danger" | undefined;
} & (
    | { variant?: Exclude<ContentVariant, "navigation" | "link">; readState?: never; linkLayout?: never }
    | { variant: "navigation"; readState?: "read" | "unread" | undefined; linkLayout?: never }
    | { variant: "link"; linkLayout?: "full-row" | undefined; readState?: never }
    | {
        variant: "option";
        readState?: never;
        linkLayout?: never;
        id: string;
        "aria-selected": boolean;
        onPointerMove?: ComponentPropsWithRef<"button">["onPointerMove"];
      }
  );

function renderAction({
  action,
  decoration,
  geometry,
  type = "button",
  children,
  ...appearance
}: {
  action: ActionProps;
  type?: "button" | "submit";
  decoration: string;
  geometry?: CSSProperties;
  children: ReactNode;
  "data-content-variant"?: ContentButtonProps["variant"];
  role?: "option";
  tabIndex?: -1;
  onMouseDown?: ComponentPropsWithRef<"button">["onMouseDown"];
  "data-content-tone"?: ContentButtonProps["tone"];
  "data-content-read"?: "read" | "unread" | undefined;
  "data-content-link-layout"?: "full-row" | undefined;
}) {
  const { style: _style, className: _className, onClick, ...props } = action;
  return (
    <button
      {...props}
      {...appearance}
      type={type}
      className={decoration}
      style={geometry}
      onClick={(event) => {
        if (props["aria-disabled"] === true || props["aria-disabled"] === "true") {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {children}
    </button>
  );
}

/** A button whose contents also serve as the visible row, card, or heading label. */
export function ContentButton({
  variant = "text",
  tone,
  readState,
  linkLayout,
  children,
  ...props
}: ContentButtonProps) {
  return renderAction({
    action: props,
    children,
    decoration: variant === "footer" ? "hu-control-content hu-card-footer-link" : "hu-control-content",
    "data-content-variant": variant,
    "data-content-tone": tone,
    "data-content-read": variant === "navigation" ? readState : undefined,
    "data-content-link-layout": variant === "link" ? linkLayout : undefined,
    // With aria-activedescendant, the combobox keeps DOM focus while the pointer chooses an option.
    ...(variant === "option" && { role: "option", tabIndex: -1, onMouseDown: (event) => event.preventDefault() }),
  });
}

/** Cover a positioned card with a named action without nesting the card's heading inside a button. */
export function CardActionButton({ label, ...props }: ActionProps & { label: string }) {
  return renderAction({
    action: { ...props, "aria-label": label },
    decoration: "hu-control-card-action",
    children: null,
  });
}

interface CompletionButtonProps extends Omit<ActionProps, "disabled"> {
  label: string;
  state: "available" | "waiting" | "complete";
}

export function CompletionButton({ label, state, ...props }: CompletionButtonProps) {
  return renderAction({
    action: { ...props, "aria-label": label },
    decoration: "hu-control-completion",
    children: (
      <span className="hu-completion-indicator" data-state={state} aria-hidden>
        {state === "complete" && <Check size={12} aria-hidden />}
      </span>
    ),
  });
}

interface RoundSubmitButtonProps extends ActionProps {
  icon: LucideIcon;
  label: string;
  /** Pixel diameter of the visible circle. The core enforces the coarse-pointer hit size. */
  diameter?: number;
}

export function RoundSubmitButton({ icon: Icon, label, diameter, ...props }: RoundSubmitButtonProps) {
  return renderAction({
    action: { ...props, "aria-label": label },
    decoration: "hu-control-round-submit",
    type: "submit",
    ...(diameter !== undefined && { geometry: { inlineSize: diameter, blockSize: diameter } }),
    children: <Icon className="hu-control-icon" aria-hidden />,
  });
}
