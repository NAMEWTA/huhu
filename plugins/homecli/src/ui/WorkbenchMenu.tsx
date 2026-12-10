import { ContextMenu, IconButton, useCrossfadePaneActive } from "@huhu/ui";
import { Ellipsis } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

export function WorkbenchMenu({ label, children, testId }: { label: string; children(close: (after?: () => void) => void): ReactNode; testId?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const afterClose = useRef<(() => void) | null>(null);
  const active = useCrossfadePaneActive();

  return (
    <>
      <IconButton
        ref={trigger}
        icon={Ellipsis}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid={testId}
        className="homecli-chrome-button"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          if (open) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
          else setOpen(true);
        }}
      />
      <ContextMenu
        id={id}
        anchor={trigger.current}
        open={open}
        onOpenChange={setOpen}
        surfaceRef={menu}
        className="hu-action-menu"
        align="end"
        aria-label={label}
        onClosed={() => {
          const run = afterClose.current;
          afterClose.current = null;
          if (active) run?.();
        }}
      >
        {children((after) => {
          afterClose.current = after ?? null;
          setOpen(false);
        })}
      </ContextMenu>
    </>
  );
}
