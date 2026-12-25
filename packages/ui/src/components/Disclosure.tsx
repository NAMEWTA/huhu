import { ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { controlMotion } from "./control-motion.js";
import { Badge, Button } from "./ui.js";

export interface DisclosureProps {
  label: ReactNode;
  children: ReactNode;
  count?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?(open: boolean): void;
  triggerRef?: Ref<HTMLButtonElement>;
  "data-testid"?: string;
}

/** Keep the panel mounted so hiding it preserves draft values and form participation. */
export function Disclosure({
  label,
  children,
  count,
  defaultOpen = false,
  open,
  onOpenChange,
  triggerRef,
  "data-testid": testId,
}: DisclosureProps) {
  const id = useId();
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const expanded = open ?? localOpen;
  const invalid = useRef<HTMLElement | null>(null);

  function change(next: boolean) {
    if (open === undefined) setLocalOpen(next);
    onOpenChange?.(next);
  }

  useLayoutEffect(() => {
    const target = invalid.current;
    if (!expanded || !target) return;
    invalid.current = null;
    if (target.hidden) {
      target.closest(".hu-date-control")?.querySelector<HTMLElement>('[data-segment][contenteditable="true"]')?.focus();
    } else {
      target.focus();
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      )
        target.reportValidity();
    }
  }, [expanded]);

  return (
    <div className="hu-disclosure" data-testid={testId}>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        layout="disclosure"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => change(!expanded)}
      >
        <ChevronRight className={`hu-control-icon ${controlMotion.chevron}`} aria-hidden />
        <span>{label}</span>
        {count !== undefined && <Badge>{count}</Badge>}
      </Button>
      <div
        id={id}
        hidden={!expanded}
        onInvalidCapture={(event) => {
          if (expanded || !(event.target instanceof HTMLElement)) return;
          // Native validation cannot focus a collapsed field. Respect earlier errors in the form.
          event.preventDefault();
          const target = event.target;
          const form = target.closest("form");
          const first =
            form &&
            [...form.elements].find(
              (field) =>
                (field instanceof HTMLInputElement ||
                  field instanceof HTMLSelectElement ||
                  field instanceof HTMLTextAreaElement) &&
                field.willValidate &&
                !field.validity.valid,
            );
          if (first && first !== target) return;
          invalid.current = target;
          change(true);
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** A native details summary retains the platform's open state and keyboard interaction. */
export function NativeDisclosureSummary({ children }: { children: ReactNode }) {
  return <summary className="hu-disclosure-summary">{children}</summary>;
}
