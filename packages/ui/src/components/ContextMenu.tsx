import { AnchoredPopover, type AnchoredPopoverProps } from "./AnchoredPopover.js";
import { restoreOverlayFocus } from "./host-ui.js";

export function ContextMenu({
  onKeyDown,
  onOpenChange,
  anchor,
  returnFocus,
  resolveReturnFocus,
  ...props
}: AnchoredPopoverProps) {
  return (
    <AnchoredPopover
      variant="menu"
      {...props}
      anchor={anchor}
      returnFocus={returnFocus ?? anchor}
      resolveReturnFocus={resolveReturnFocus}
      role="menu"
      onOpenChange={onOpenChange}
      onKeyDown={(event) => {
        if (event.target instanceof Element && event.target.closest('[role="menu"]') !== event.currentTarget) return;
        onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === "Tab") {
          event.preventDefault();
          restoreOverlayFocus(returnFocus ?? anchor, resolveReturnFocus);
          onOpenChange(false);
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const items = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            '[role^="menuitem"]:not(:disabled, [aria-disabled="true"])',
          ),
        ];
        if (!items.length) return;
        const current = items.indexOf(event.currentTarget.ownerDocument.activeElement as HTMLElement);
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End" || (current < 0 && direction < 0)
              ? items.length - 1
              : (current + direction + items.length) % items.length;
        event.preventDefault();
        const item = items[next]!;
        item.focus({ preventScroll: true });
        item.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }}
    />
  );
}
