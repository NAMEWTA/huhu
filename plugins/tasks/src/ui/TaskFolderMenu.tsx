import type { TaskFolderTree } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { Copy, FolderInput, FolderPlus, Paintbrush, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

/**
 * 分类操作菜单（居中弹出）。列表页还可提供当前视图操作。
 */
export function TaskFolderMenu({
  folder,
  listActions,
  open,
  onClosed,
  onNew,
  onEdit,
  onMove,
  onCopy,
  onDelete,
  onClose,
}: {
  folder: Folder | null;
  listActions?: ReactNode;
  open: boolean;
  onClosed(): void;
  onNew(parentId: string | null): void;
  onEdit(folder: Folder): void;
  onMove(folder: Folder): void;
  onCopy(folder: Folder): void;
  onDelete(folder: Folder): void;
  onClose(): void;
}) {
  return (
    <Dialog open={open} onClosed={onClosed} title={t.folderMenu.title} description={folder ? folder.path.join(" / ") : t.folderRoot} testId="task-folder-menu" onClose={onClose}>
      <div className="tasks-menu-list" data-testid="task-folder-menu-items">
        <Button icon={FolderPlus} onClick={() => onNew(folder?.id ?? null)}>
          {t.folderMenu.create}
        </Button>
        {listActions}
        {folder ? (
          <>
            <Button icon={Paintbrush} onClick={() => onEdit(folder)}>
              {t.folderMenu.edit}
            </Button>
            <Button icon={FolderInput} onClick={() => onMove(folder)}>
              {t.folderMenu.move}
            </Button>
            <Button icon={Copy} onClick={() => onCopy(folder)}>
              复制分类
            </Button>
            <Button icon={Trash2} variant="danger" onClick={() => onDelete(folder)}>
              删除分类
            </Button>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
