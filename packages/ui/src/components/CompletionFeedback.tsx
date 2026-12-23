import { CheckCircle2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { CompletionButton, ContentButton } from "./ContentButton.js";

/** Remounting a completed row (e.g. after virtualization) must not replay a new completion. */
export function RowCompletionButton(props: ComponentProps<typeof CompletionButton>) {
  const completed = props.state === "complete";
  const [resting, setResting] = useState(completed);
  if (resting && !completed) setResting(false);
  return <CompletionButton {...props} data-resting={resting || undefined} />;
}

export function RowLinkButton(
  props: Pick<ComponentProps<typeof ContentButton>, "children" | "aria-label" | "onClick"> & { "data-testid"?: string },
) {
  return <ContentButton {...props} variant="link" data-row-action="link" />;
}

export function CompletionFeedbackIcon() {
  return <CheckCircle2 size={17} className="hu-completion-feedback" aria-hidden />;
}

/** Only a numeric change replaces the animated element. Formatting changes retain it. */
export function ChangingCount({ value, children }: { value: number; children: ReactNode }) {
  const previous = useRef(value);
  const label = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (previous.current !== value) label.current?.setAttribute("data-changed", "");
    previous.current = value;
  }, [value]);
  return (
    <span key={value} ref={label} className="hu-changing-count">
      {children}
    </span>
  );
}
