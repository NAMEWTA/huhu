import { MoreVertical, type LucideIcon } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { ActionMenu, type ActionMenuProps, type MenuAction } from "./ActionMenu.js";
import { IconButton, type IconButtonProps } from "./ui.js";

export type ActionMenuEntry =
  | "separator"
  | { heading: string }
  | {
      id?: string;
      label: string;
      icon?: LucideIcon;
      title?: string;
      disabled?: boolean;
      checked?: boolean | "mixed";
      danger?: boolean;
      testId?: string;
      run(trigger: HTMLButtonElement): void;
      resolveNextFocus?(): HTMLElement | null;
    };

/** A stable invoker owns each menu. Command dispatch, roving focus and second-surface handoff belong to ActionMenu. */
export function ActionMenuButton({
  label,
  entries,
  icon = MoreVertical,
  align = "end",
  controlSize = "compact",
  disabled = false,
  rowAction,
  testId,
}: {
  label: string;
  entries: readonly ActionMenuEntry[];
  icon?: LucideIcon;
  align?: "start" | "end";
  controlSize?: IconButtonProps["controlSize"];
  disabled?: boolean;
  rowAction?: IconButtonProps["rowAction"];
  testId?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);
  const items: ActionMenuProps["items"] = entries.map((entry, index): ActionMenuProps["items"][number] => {
    if (entry === "separator") return { kind: "separator", id: `separator-${index}` };
    if ("heading" in entry) return { kind: "heading", id: `heading-${index}`, label: entry.heading };
    const command: MenuAction = {
      id: entry.id ?? `${index}:${entry.label}`,
      label: entry.label,
      ...(entry.icon && { icon: entry.icon }),
      ...(entry.title !== undefined && { description: entry.title }),
      ...(entry.disabled !== undefined && { disabled: entry.disabled }),
      ...(entry.checked !== undefined && { checked: entry.checked }),
      ...(entry.danger && { tone: "danger" as const }),
      ...(entry.testId !== undefined && { testId: entry.testId }),
      ...(entry.resolveNextFocus && { resolveNextFocus: entry.resolveNextFocus }),
      run: () => {
        const invoker = trigger.current;
        if (invoker?.isConnected && !invoker.disabled) entry.run(invoker);
      },
    };
    return command;
  });
  return (
    <>
      <IconButton
        ref={trigger}
        label={label}
        icon={icon}
        controlSize={controlSize}
        {...(rowAction && { rowAction })}
        disabled={disabled}
        data-testid={testId}
        aria-haspopup="menu"
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? id : undefined}
        onClick={() => setOpen((was) => !was)}
        onBlur={(event) => {
          if (!event.relatedTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === "Tab" && open) setOpen(false);
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          if (open)
            trigger.current?.ownerDocument
              .getElementById(id)
              ?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled, [aria-disabled="true"])')
              ?.focus({ preventScroll: true });
          else setOpen(true);
        }}
      />
      <ActionMenu
        id={id}
        anchor={trigger.current}
        align={align}
        open={open && !disabled}
        onOpenChange={setOpen}
        label={label}
        items={items}
        onBlur={(event) => {
          if (!event.relatedTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) event.stopPropagation();
        }}
      />
    </>
  );
}
