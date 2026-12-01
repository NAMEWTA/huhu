import { IconButton, Popover } from "@huhu/ui";
import { Ellipsis } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

export function WorkbenchMenu({
  label,
  icon = Ellipsis,
  children,
  invoker,
  testId,
}: {
  label: string;
  icon?: typeof Ellipsis;
  children(close: (after?: () => void) => void): ReactNode;
  invoker?(open: () => void): ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const afterClose = useRef<(() => void) | null>(null);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {invoker?.(() => setOpen(true))}
      <Popover.Trigger asChild>
        <IconButton icon={icon} label={label} data-testid={testId} className="homecli-chrome-button" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="homecli-action-popover"
          sideOffset={4}
          align="end"
          collisionPadding={8}
          aria-label={label}
          onCloseAutoFocus={(event) => {
            const run = afterClose.current;
            afterClose.current = null;
            if (!run) return;
            event.preventDefault();
            queueMicrotask(run);
          }}
        >
          {children((after) => {
            afterClose.current = after ?? null;
            setOpen(false);
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
