import type { LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import type { AnchoredPopoverProps } from "./AnchoredPopover.js";
import { ContextMenu } from "./ContextMenu.js";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { restoreOverlayFocus } from "./host-ui.js";

export interface MenuAction {
  id: string;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  tone?: "danger";
  run(): void;
  /** A command that moves focus after it commits can provide its new destination. */
  resolveNextFocus?(): HTMLElement | null;
}

export interface ActionMenuProps extends Pick<AnchoredPopoverProps, "anchor" | "point" | "align" | "open" | "onOpenChange" | "onClosed" | "resolveReturnFocus"> {
  id?: string;
  "data-testid"?: string;
  items: readonly MenuAction[];
  label: string;
}

/** Authors supply commands. The menu owns selection, close ordering, keyboard traversal and focus. */
export function ActionMenu({ items, label, open, anchor, onOpenChange, onClosed, resolveReturnFocus, ...props }: ActionMenuProps) {
  const pending = useRef<{ item: MenuAction; restoreFocus(): void } | null>(null);
  const active = useCrossfadePaneActive();
  useLayoutEffect(() => {
    if (open && pending.current) onOpenChange(false);
  }, [open, onOpenChange]);

  return (
    <ContextMenu
      {...props}
      anchor={anchor}
      className="hu-action-menu"
      aria-label={label}
      open={open && !pending.current}
      resolveReturnFocus={resolveReturnFocus}
      onOpenChange={onOpenChange}
      onClosed={() => {
        const chosen = pending.current;
        pending.current = null;
        onClosed?.();
        if (!chosen || !active) return;
        chosen.restoreFocus();
        chosen.item.run();
        if (chosen.item.resolveNextFocus) queueMicrotask(() => restoreOverlayFocus(chosen.item.resolveNextFocus?.()));
      }}
    >
      {items.map((item) => {
        const { id, label, icon: Icon, tone, disabled } = item;
        return (
          <button
            key={id}
            type="button"
            role="menuitem"
            data-menu-action={id}
            data-tone={tone}
            disabled={disabled}
            tabIndex={-1}
            onClick={() => {
              if (!open || disabled || pending.current) return;
              pending.current = { item, restoreFocus: () => restoreOverlayFocus(anchor, resolveReturnFocus) };
              onOpenChange(false);
            }}
          >
            {Icon ? <Icon className="hu-control-icon" aria-hidden /> : null}
            {label}
          </button>
        );
      })}
    </ContextMenu>
  );
}
