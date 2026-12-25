import type { LucideIcon } from "lucide-react";
import { Fragment, useContext, useId, useLayoutEffect, useRef } from "react";
import type { AnchoredPopoverProps } from "./AnchoredPopover.js";
import { ContextMenu } from "./ContextMenu.js";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { NativeDialogActive, restoreOverlayFocus } from "./host-ui.js";

export interface MenuAction {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Supplemental detail, shown on hover and exposed as the item's accessible description. */
  description?: string;
  testId?: string;
  disabled?: boolean;
  tone?: "danger";
  run(): void;
  /** A command opening a second surface can defer until this menu has exited, then resolve its actual focus. Other commands run in the original activation event. */
  resolveNextFocus?(): HTMLElement | null;
}

interface MenuActionGroup {
  id: string;
  label: string;
  items: readonly MenuAction[];
  emptyMessage?: string;
}

export interface ActionMenuProps extends Pick<
  AnchoredPopoverProps,
  "anchor" | "point" | "align" | "open" | "onOpenChange" | "onClosed" | "resolveReturnFocus"
> {
  id?: string;
  "data-testid"?: string;
  items: readonly (MenuAction | MenuActionGroup)[];
  label: string;
}

/** Authors supply commands. The menu owns selection, close ordering, keyboard traversal and focus. */
export function ActionMenu({
  items,
  label,
  open,
  anchor,
  onOpenChange,
  onClosed,
  resolveReturnFocus,
  ...props
}: ActionMenuProps) {
  const pending = useRef<{ kind: "dispatched" } | { kind: "handoff"; item: MenuAction; restoreFocus(): void } | null>(
    null,
  );
  const active = useCrossfadePaneActive();
  const dialogActive = useContext(NativeDialogActive);
  const menuId = useId();
  useLayoutEffect(() => {
    if (open && pending.current) onOpenChange(false);
  }, [open, onOpenChange]);

  function renderItem(item: MenuAction, position: string) {
    const { id, label, icon: Icon, tone, disabled, description, testId } = item;
    const descriptionId = description ? `${menuId}-description-${position}` : undefined;
    return (
      <button
        key={id}
        type="button"
        role="menuitem"
        data-menu-action={id}
        data-testid={testId}
        data-tone={tone}
        title={description}
        aria-describedby={descriptionId}
        disabled={disabled}
        tabIndex={-1}
        onClick={() => {
          if (!open || !active || !dialogActive || disabled || pending.current) return;
          const handoff = item.resolveNextFocus;
          // Reserve before notifying the owner: repeated activation and reentrant opens must not dispatch twice.
          pending.current = handoff
            ? { kind: "handoff", item, restoreFocus: () => restoreOverlayFocus(anchor, resolveReturnFocus) }
            : { kind: "dispatched" };
          onOpenChange(false);
          if (!handoff) item.run();
        }}
      >
        {Icon ? <Icon className="hu-control-icon" aria-hidden /> : null}
        {label}
        {descriptionId ? (
          <span id={descriptionId} hidden>
            {description}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <ContextMenu
      {...props}
      anchor={anchor}
      aria-label={label}
      open={open && !pending.current}
      resolveReturnFocus={resolveReturnFocus}
      onOpenChange={onOpenChange}
      onClosed={() => {
        const chosen = pending.current;
        pending.current = null;
        onClosed?.();
        if (chosen?.kind !== "handoff" || !active || !dialogActive) return;
        chosen.restoreFocus();
        chosen.item.run();
        if (chosen.item.resolveNextFocus) queueMicrotask(() => restoreOverlayFocus(chosen.item.resolveNextFocus?.()));
      }}
    >
      {items.map((item, index) => {
        if (!("items" in item)) return renderItem(item, String(index));
        const headingId = `${menuId}-heading-${index}`;
        return (
          <Fragment key={item.id}>
            <div role="group" aria-labelledby={headingId} className="hu-action-menu-group">
              <div id={headingId} className="hu-action-menu-heading">
                {item.label}
              </div>
              {item.items.length ? (
                item.items.map((action, position) => renderItem(action, `${index}-${position}`))
              ) : item.emptyMessage ? (
                <p className="hu-action-menu-heading">{item.emptyMessage}</p>
              ) : null}
            </div>
            {index < items.length - 1 ? <hr aria-hidden="true" /> : null}
          </Fragment>
        );
      })}
    </ContextMenu>
  );
}
