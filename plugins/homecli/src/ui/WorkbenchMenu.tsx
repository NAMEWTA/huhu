import { IconButton, Popover } from "@huhu/ui";
import { Ellipsis } from "lucide-react";
import { useState, type ReactNode } from "react";

export function WorkbenchMenu({ label, icon = Ellipsis, children, invoker, testId }: { label: string; icon?: typeof Ellipsis; children(close: () => void): ReactNode; invoker?(open: () => void): ReactNode; testId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {invoker?.(() => setOpen(true))}
      <Popover.Trigger asChild>
        <IconButton icon={icon} label={label} data-testid={testId} className="homecli-chrome-button" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="homecli-action-popover" sideOffset={4} align="end" collisionPadding={8} aria-label={label}>
          {children(() => setOpen(false))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
