import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { createRequestId, useEngine } from "@huhu/workbench";
import { useRef, useState } from "react";
import { folderScope } from "../shared/folders.js";
import { canOrganize } from "./TaskOrganization.js";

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
      await refresh();
      running.current = false;
      setBusy(false);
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

  function reorderTasks(tasks: readonly TaskDto[], ids: readonly string[], movedId: string) {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const rows = ids.map((id) => byId.get(id)!);
    const index = ids.indexOf(movedId);
    const moved = rows[index];
    if (!moved || rows.length !== tasks.length || rows.some((row) => !row)) return;
    const lower = rows[index - 1]?.order ?? -1;
    const upper = rows[index + 1]?.order ?? Number.MAX_SAFE_INTEGER;
    const gap = upper - lower;
    // Sparse ranks usually require one write. Equal or adjacent ranks are compacted in the requested order.
    const updates = gap > 1 ? [{ task: moved, order: lower + Math.min(1024, Math.floor(gap / 2)) }] : rows.map((task, position) => ({ task, order: (position + 1) * 1024 })).filter(({ task, order }) => task.order !== order);
    if (updates.some(({ task }) => !canOrganize(task))) {
      onError("顺序涉及只读或处于恢复保护的任务，无法调整。");
      return;
    }
    void write(async () => {
      const changed: string[] = [];
      for (const { task, order } of updates) {
        try {
          await engine.call("tasks.update", { id: task.id, expectedVersion: task.version, patch: { order } }, { write: true, intentKey: createRequestId() });
          changed.push(task.title);
        } catch (cause) {
          if (!changed.length) throw cause;
          throw new Error(`已调整 ${changed.join("、")}。未能调整「${task.title}」：${cause instanceof Error ? cause.message : String(cause)}。列表已重新读取。`);
        }
      }
    });
  }

  return { busy, moveFolder, reorderTasks };
}
