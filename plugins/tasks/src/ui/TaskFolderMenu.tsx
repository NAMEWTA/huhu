import type { TaskFolderTree } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { FolderInput, FolderPlus, Paintbrush } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

/**
 * 分类操作菜单（居中弹出）。根目录是虚拟根，只能在其下新建。
 * extra 是 nx06 的槽位：复制整棵子树、删除分类、批量选择等操作从这里追加，菜单自身不改。
 */
export function TaskFolderMenu({ folder, extra, onNew, onEdit, onMove, onClose }: { folder: Folder | null; extra?: ReactNode; onNew(parentId: string | null): void; onEdit(folder: Folder): void; onMove(folder: Folder): void; onClose(): void }) {
  return (
    <Dialog open title={t.folderMenu.title} description={folder ? folder.path.join(" / ") : t.folderRoot} testId="task-folder-menu" onClose={onClose}>
      <div className="tasks-menu-list" data-testid="task-folder-menu-items">
        <Button icon={FolderPlus} onClick={() => onNew(folder?.id ?? null)}>
          {t.folderMenu.create}
        </Button>
        {folder ? (
          <>
            <Button icon={Paintbrush} onClick={() => onEdit(folder)}>
              {t.folderMenu.edit}
            </Button>
            <Button icon={FolderInput} onClick={() => onMove(folder)}>
              {t.folderMenu.move}
            </Button>
          </>
        ) : null}
        {extra}
      </div>
    </Dialog>
  );
}
