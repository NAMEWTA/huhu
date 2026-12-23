import { ChevronDown, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { ActionMenu, type MenuAction } from "./ActionMenu.js";
import { IconButton } from "./ui.js";

interface RowActionsProps {
  label: string;
  items: readonly (MenuAction & { icon: LucideIcon })[];
}

/** Share the action definitions and keyboard labels across inline and overflow presentations. */
export function RowActions({ items, label }: RowActionsProps) {
  const strip = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [tight, setTight] = useState(false);
  const overflow = open || tight || items.length > 3;

  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => setTight(el.scrollWidth > el.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [items.length]);

  return (
    <div className="hu-row-actions" role="group" aria-label={label}>
      {items.length <= 3 && (
        <div ref={strip} inert={overflow} aria-hidden={overflow || undefined}>
          {items.map((item) => (
            <IconButton
              key={item.id}
              data-testid={overflow ? undefined : item.testId}
              controlSize="compact"
              data-tone={item.tone}
              icon={item.icon}
              label={item.label}
              title={item.description ?? item.label}
              disabled={item.disabled}
              onClick={() => item.run()}
            />
          ))}
        </div>
      )}
      {overflow && (
        <IconButton
          ref={setAnchor}
          controlSize="compact"
          icon={ChevronDown}
          label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      )}
      <ActionMenu anchor={anchor} align="end" open={open} onOpenChange={setOpen} label={label} items={items} />
    </div>
  );
}
