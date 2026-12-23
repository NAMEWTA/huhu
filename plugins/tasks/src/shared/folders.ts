import type { TaskFolderTree } from "@huhu/contracts";

export function compareTaskOrder(a: { order: number; id: string }, b: { order: number; id: string }): number {
  return a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** The folders are supplied in parent-first order. Null selects the root. */
export function folderScope(
  folders: readonly TaskFolderTree["folders"][number][],
  parent: string | null,
  includeDescendants: boolean,
): ReadonlySet<string | null> {
  const scope = new Set([parent]);
  if (includeDescendants) {
    for (const folder of folders) {
      if (scope.has(folder.parentId)) scope.add(folder.id);
    }
  }
  return scope;
}

interface TaskFolderScope {
  folderIds: ReadonlySet<string | null>;
  unavailableFolderIds: ReadonlySet<string>;
}

/** Browsing the root also includes tasks whose original folder no longer exists. */
export function taskFolderScope(
  folders: readonly TaskFolderTree["folders"][number][],
  selectedId: string | null,
  tasks: Iterable<{ folderId: string | null }>,
): TaskFolderScope {
  const unavailableFolderIds = new Set<string>();
  if (selectedId !== null) {
    const folderIds = folders.some(({ id }) => id === selectedId)
      ? folderScope(folders, selectedId, true)
      : new Set<string | null>();
    return { folderIds, unavailableFolderIds };
  }

  const known = folderScope(folders, null, true);
  for (const { folderId } of tasks) {
    if (folderId !== null && !known.has(folderId)) unavailableFolderIds.add(folderId);
  }
  return { folderIds: new Set([...known, ...unavailableFolderIds]), unavailableFolderIds };
}
