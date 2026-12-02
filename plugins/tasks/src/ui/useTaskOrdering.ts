import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { createRequestId, useEngine } from "@huhu/workbench";
import { useRef, useState } from "react";
import { folderScope } from "../shared/folders.js";

type Folder = TaskFolderTree["folders"][number];

export function useTaskOrdering(tree: TaskFolderTree | undefined, refresh: () => Promise<unknown>, onError: (error: string | null) => void) {
  const engine = useEngine();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);

  async function write(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    onError(null);
    try {
      await action();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      try {
        await refresh();
      } finally {
        running.current = false;
        setBusy(false);
      }
    }
  }

  function moveFolder(folder: Folder, parentId: string | null, beforeId: string | null, onMoved?: () => void) {
    if (!tree) return;
    if (folderScope(tree.folders, folder.id, true).has(parentId)) {
      onError("不能将分类移入自身或下级分类。");
      return;
    }
    if (tree.folders.some((entry) => entry.id !== folder.id && entry.parentId === parentId && entry.name === folder.name)) {
      onError("目标分类已有同名子分类。");
      return;
    }
    void write(async () => {
      await engine.call("tasks.folders.move", { id: folder.id, expectedVersion: folder.version, expectedTreeVersion: tree.treeVersion, parentId, placement: { beforeId } }, { write: true, intentKey: createRequestId() });
      onMoved?.();
    });
  }

  function reorderTasks(folderId: string | null, tasks: readonly TaskDto[], ids: readonly string[], movedId: string) {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    if (ids.length !== tasks.length || new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id)) || !ids.includes(movedId)) return;
    void write(async () => {
      const selection = ids.map((id) => ({ id, expectedVersion: byId.get(id)!.version }));
      await engine.call("tasks.batch.reorder", { folderId, tasks: selection, movedId }, { write: true, intentKey: createRequestId() });
    });
  }

  return { busy, moveFolder, reorderTasks };
}
