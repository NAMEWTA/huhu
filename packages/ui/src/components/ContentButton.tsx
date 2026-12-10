import { Check, type LucideIcon } from "lucide-react";
import type { AriaAttributes, ComponentPropsWithRef, CSSProperties, ReactNode } from "react";

interface ActionProps extends AriaAttributes, Pick<ComponentPropsWithRef<"button">, "ref" | "id" | "title" | "disabled" | "onClick" | "onFocus" | "onBlur" | "onKeyDown" | "onKeyUp"> {
  className?: never;
  style?: never;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}

type ContentVariant = "text" | "row" | "preview" | "navigation" | "disclosure" | "property" | "link" | "chip" | "compact-chip" | "card" | "footer" | "calendar-day";

interface ContentButtonProps extends ActionProps {
  children: ReactNode;
  variant?: ContentVariant;
  tone?: "accent" | "warning" | "danger" | undefined;
}

function ActionButton({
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
  "data-content-variant"?: ContentVariant;
  "data-content-tone"?: ContentButtonProps["tone"];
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
export function ContentButton({ variant = "text", tone, children, ...props }: ContentButtonProps) {
  return (
    <ActionButton action={props} decoration={variant === "footer" ? "hu-control-content hu-card-footer-link" : "hu-control-content"} data-content-variant={variant} data-content-tone={tone}>
      {children}
    </ActionButton>
  );
}

interface CompletionButtonProps extends Omit<ActionProps, "disabled"> {
  label: string;
  state: "available" | "waiting" | "complete";
}

export function CompletionButton({ label, state, ...props }: CompletionButtonProps) {
  return (
    <ActionButton action={props} decoration="hu-control-completion" aria-label={label}>
      <span className="hu-completion-indicator" data-state={state} aria-hidden>
        {state === "complete" && <Check size={14} aria-hidden />}
      </span>
    </ActionButton>
  );
}

interface RoundSubmitButtonProps extends ActionProps {
  icon: LucideIcon;
  label: string;
  /** Pixel diameter of the visible circle. The core enforces the coarse-pointer hit size. */
  diameter?: number;
}

export function RoundSubmitButton({ icon: Icon, label, diameter, ...props }: RoundSubmitButtonProps) {
  return (
    <ActionButton action={props} decoration="hu-control-round-submit" type="submit" aria-label={label} {...(diameter !== undefined && { geometry: { inlineSize: diameter, blockSize: diameter } })}>
      <Icon className="hu-control-icon" aria-hidden />
    </ActionButton>
  );
}
