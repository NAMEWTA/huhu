import { Button, ContextMenu, IconButton, useCrossfadePaneActive } from "@huhu/ui";
import { type LucideIcon, MoreVertical } from "lucide-react";
import { useId, useRef, useState } from "react";
import "./menus.css";

export type MenuItem = {
  label: string;
  run(): void;
  disabled?: boolean;
  /** 有值即为 menuitemcheckbox，由 aria-checked 呈现状态；"mixed" 表示组合偏好只开了一部分。 */
  checked?: boolean | "mixed";
  danger?: boolean;
  /** 禁用或状态说明，悬停时显示。 */
  title?: string;
  testId?: string;
  rowAction?: "on-interaction";
};
export type MenuEntry = MenuItem | "separator" | { heading: string };

export function FloatingMenu({
  label,
  entries,
  icon = MoreVertical,
  align = "end",
  disabled = false,
  className = "",
  testId,
  rowAction,
}: {
  label: string;
  entries: readonly MenuEntry[];
  icon?: LucideIcon;
  align?: "start" | "end";
  disabled?: boolean;
  className?: string;
  testId?: string;
  rowAction?: "on-interaction";
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const active = useCrossfadePaneActive();

  return (
    <>
      <IconButton
        ref={trigger}
        icon={icon}
        label={label}
        size={16}
        controlSize="compact"
        className={className}
        {...(rowAction && { rowAction })}
        aria-haspopup="menu"
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? id : undefined}
        disabled={disabled}
        data-testid={testId}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onBlur={(event) => {
          if (!event.relatedTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Tab" && open) setOpen(false);
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          if (open) menu.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
          else setOpen(true);
        }}
      />
      <ContextMenu
        id={id}
        anchor={trigger.current}
        align={align}
        open={open && !disabled}
        onOpenChange={setOpen}
        surfaceRef={menu}
        className="hu-action-menu ssh-floating-menu"
        aria-label={label}
        onClosed={() => {
          const run = afterClose.current;
          afterClose.current = null;
          if (active) run?.();
        }}
        onBlur={(event) => {
          if (!event.relatedTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) event.stopPropagation();
        }}
      >
        {entries.map((entry, index) => {
          if (entry === "separator") return <hr key={index} role="separator" />;
          if ("heading" in entry)
            return (
              <p key={index} className="ssh-floating-heading">
                {entry.heading}
              </p>
            );
          const checkable = entry.checked !== undefined;
          return (
            <Button
              key={`${index}:${entry.label}`}
              variant="ghost"
              controlSize="compact"
              role={checkable ? "menuitemcheckbox" : "menuitem"}
              aria-checked={entry.checked}
              disabled={entry.disabled}
              tabIndex={-1}
              title={entry.title}
              data-tone={entry.danger ? "danger" : undefined}
              data-testid={entry.testId}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && event.currentTarget !== event.currentTarget.ownerDocument.activeElement) event.currentTarget.focus({ preventScroll: true });
              }}
              onKeyDown={(event) => {
                if (event.key !== " " || !checkable || event.nativeEvent.isComposing || entry.disabled) return;
                event.preventDefault();
                entry.run();
              }}
              onClick={() => {
                if (!open || afterClose.current) return;
                afterClose.current = entry.run;
                setOpen(false);
              }}
            >
              <span className="ssh-menu-mark" aria-hidden="true">
                {entry.checked === true ? "✓" : entry.checked === "mixed" ? "–" : ""}
              </span>
              <span>{entry.label}</span>
            </Button>
          );
        })}
      </ContextMenu>
    </>
  );
}
