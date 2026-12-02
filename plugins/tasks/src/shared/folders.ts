import type { TaskFolderTree } from "@huhu/contracts";

export function compareTaskOrder(a: { order: number; id: string }, b: { order: number; id: string }): number {
  return a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** The folders are supplied in parent-first order. Null selects the root. */
export function folderScope(folders: TaskFolderTree["folders"], parent: string | null, includeDescendants: boolean): ReadonlySet<string | null> {
  const scope = new Set([parent]);
  if (includeDescendants) {
    for (const folder of folders) {
      if (scope.has(folder.parentId)) scope.add(folder.id);
    }
  }
  return scope;
}
