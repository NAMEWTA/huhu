import { ActionMenu, type MenuAction } from "@huhu/ui";
import { n } from "./i18n.js";
import type { NoteRef } from "./NoteExplorer.js";
import type { DialogState } from "./NotesModule.js";

export type NoteMenuAction = Omit<MenuAction, "id">;

export interface NoteContextMenuProps {
  menu: {
    note: NoteRef;
    anchor: HTMLElement;
    open: boolean;
    point?: { x: number; y: number };
    actions?: readonly NoteMenuAction[];
  } | null;
  onOpen(path: string): void;
  onDialog(d: Exclude<DialogState, null>): void;
  onCreate(folder: string): void;
  onClose(): void;
  onClosed(): void;
  onDuplicate(path: string): void;
  onFavorite(note: NoteRef): void;
}

export function NoteContextMenu({
  menu,
  onOpen,
  onDialog,
  onCreate,
  onClose,
  onClosed,
  onDuplicate,
  onFavorite,
}: NoteContextMenuProps) {
  const note = menu?.note;
  const items: MenuAction[] = menu?.actions?.map((action) => ({ ...action, id: action.label })) ?? [];
  if (note) {
    items.push(
      ...(note.folder
        ? [
            { id: "new-note", label: n.newNote, run: () => onCreate(note.path) },
            { id: "new-folder", label: n.newFolder, run: () => onDialog({ kind: "folder", parent: note.path }) },
          ]
        : [{ id: "open", label: n.menu.open, run: () => onOpen(note.path) }]),
      { id: "rename", label: n.menu.rename, run: () => onDialog({ kind: "rename", note }) },
      { id: "move", label: n.menu.move, run: () => onDialog({ kind: "move", note }) },
    );
    if (!note.folder && !note.file) {
      items.push(
        { id: "duplicate", label: n.menu.duplicate, run: () => onDuplicate(note.path) },
        { id: "save-version", label: n.menu.saveVersion, run: () => onDialog({ kind: "version", note }) },
        { id: "favorite", label: note.favorite ? n.menu.unstar : n.menu.star, run: () => onFavorite(note) },
      );
    }
    items.push({
      id: "delete",
      label: n.menu.trash,
      tone: "danger",
      run: () => onDialog({ kind: "delete", paths: [note.path] }),
    });
  }
  return (
    <ActionMenu
      data-notes-toolbar-menu={menu?.actions ? "" : undefined}
      anchor={menu?.anchor ?? null}
      {...(menu?.point && { point: menu.point })}
      align="end"
      open={menu?.open ?? false}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onClosed={onClosed}
      label="文件操作菜单"
      items={items}
    />
  );
}
