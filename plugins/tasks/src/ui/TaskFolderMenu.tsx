import type { TaskFolderTree } from "@huhu/contracts";
import { ActionMenu, type MenuAction } from "@huhu/ui";
import { Copy, FolderInput, FolderPlus, Paintbrush, Trash2 } from "lucide-react";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

export interface FolderMenuOrigin {
  folder: Folder | null;
  anchor: HTMLButtonElement;
  point?: { x: number; y: number };
}

export function TaskFolderMenu({
  origin,
  open,
  onClose,
  onClosed,
  resolveReturnFocus,
  onNew,
  onEdit,
  onMove,
  onCopy,
  onDelete,
}: {
  origin: FolderMenuOrigin;
  open: boolean;
  onClose(): void;
  onClosed(): void;
  resolveReturnFocus(): HTMLElement | null;
  onNew(parentId: string | null): void;
  onEdit(folder: Folder): void;
  onMove(folder: Folder): void;
  onCopy(folder: Folder): void;
  onDelete(folder: Folder): void;
}) {
  const { folder, anchor, point } = origin;
  // Every command in this menu opens its own real dialog. Its native initial-focus
  // rules (including Cancel for a destructive action) choose the successor, not the fading menu.
  const parentDialog = anchor.closest("dialog[open]");
  const dialogFocus = () => {
    const focus = anchor.ownerDocument.activeElement;
    if (!(focus instanceof HTMLElement)) return null;
    const dialog = focus.closest("dialog[open]");
    return dialog && dialog !== parentDialog ? focus : null;
  };
  const items: MenuAction[] = [
    { id: "create", label: t.folderMenu.create, icon: FolderPlus, run: () => onNew(folder?.id ?? null) },
  ];
  if (folder) {
    items.push(
      { id: "edit", label: t.folderMenu.edit, icon: Paintbrush, run: () => onEdit(folder) },
      { id: "move", label: t.folderMenu.move, icon: FolderInput, run: () => onMove(folder) },
      { id: "copy", label: "复制分类", icon: Copy, run: () => onCopy(folder) },
      { id: "delete", label: "删除分类", icon: Trash2, tone: "danger", run: () => onDelete(folder) },
    );
  }
  return (
    <ActionMenu
      anchor={anchor}
      {...(point && { point })}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      onClosed={onClosed}
      resolveReturnFocus={resolveReturnFocus}
      label={`${t.folderMenu.title} · ${folder?.path.join(" / ") ?? t.folderRoot}`}
      data-testid="task-folder-menu"
      items={items.map((item) => ({ ...item, resolveNextFocus: dialogFocus }))}
    />
  );
}
