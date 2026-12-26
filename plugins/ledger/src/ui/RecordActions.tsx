import { ActionMenu, IconButton, type MenuAction } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import type { RecordView } from "../shared/entries.js";

export function RecordActions({
  row,
  locked,
  edit,
  items,
}: {
  row: RecordView;
  locked: boolean;
  edit(): void;
  items: MenuAction[];
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const label = `${row.title}的更多操作`;
  return (
    <div className="ledger-record-actions">
      <Button disabled={locked} variant="ghost" controlSize="compact" aria-label={`编辑 ${row.title}`} onClick={edit}>
        编辑
      </Button>
      <IconButton
        ref={setAnchor}
        icon={MoreHorizontal}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      <ActionMenu anchor={anchor} align="end" label={label} open={open} onOpenChange={setOpen} items={items} />
    </div>
  );
}
