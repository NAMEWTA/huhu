import { Check, type LucideIcon } from "lucide-react";
import type { ComponentPropsWithRef } from "react";

type ContentButtonProps = Omit<ComponentPropsWithRef<"button">, "style"> & {
  /** A preview uses the same action node, with label and summary stacked. */
  layout?: "inline" | "preview";
};

/** An action whose visible contents also serve as the row, card or heading label. */
export function ContentButton({ layout = "inline", className = "", type = "button", onClick, ...props }: ContentButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`hu-content-button ${className}`.trimEnd()}
      data-content-layout={layout}
      onClick={(event) => {
        if (props["aria-disabled"] === true || props["aria-disabled"] === "true") {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}

type CompletionButtonProps = Omit<ContentButtonProps, "layout" | "children" | "disabled"> & {
  label: string;
  state: "available" | "waiting" | "complete";
};

export function CompletionButton({ className = "", label, state, ...props }: CompletionButtonProps) {
  return (
    <ContentButton {...props} className={`hu-completion-button ${className}`.trimEnd()} aria-label={label}>
      <span className="hu-completion-indicator" data-state={state} aria-hidden>
        {state === "complete" && <Check size={14} aria-hidden />}
      </span>
    </ContentButton>
  );
}

type RoundSubmitButtonProps = Omit<ContentButtonProps, "layout" | "children" | "type"> & {
  icon: LucideIcon;
  label: string;
};

export function RoundSubmitButton({ className = "", icon: Icon, label, ...props }: RoundSubmitButtonProps) {
  return (
    <ContentButton {...props} className={`hu-round-submit ${className}`.trimEnd()} type="submit" aria-label={label}>
      <Icon className="hu-control-icon" aria-hidden />
    </ContentButton>
  );
}
