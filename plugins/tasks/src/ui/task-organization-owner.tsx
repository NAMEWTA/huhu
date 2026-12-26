import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import type { useWorkbenchFeedback } from "@huhu/ui";
import { useLayoutEffect, useState, type Dispatch, type SetStateAction } from "react";
import { TaskFolderEditor, type FolderEdit } from "./TaskFolderEditor.js";
import { TaskFolderMenu, type FolderMenuOrigin } from "./TaskFolderMenu.js";
import { TaskOrganizationDialog, type OrganizationOutcome, type TaskOperation } from "./TaskOrganization.js";
import { batchTaskSelection } from "./task-lists.js";

type Folder = TaskFolderTree["folders"][number];
type Picks = ReadonlySet<string> | null;

interface TaskBatchSelectionInput {
  picks: Picks;
  setPicks: Dispatch<SetStateAction<Picks>>;
  writable: boolean;
  enabled: boolean;
  rendered(): readonly TaskDto[];
  folderIds: ReadonlySet<string | null> | undefined;
  canPick(task: TaskDto): boolean;
}

/** The navigation owner keeps the choice of whether batch mode is enabled.
 * Only eligible rendered rows can be selected, preserving their actual order. */
export function useTaskBatchSelection({
  picks,
  setPicks,
  writable,
  enabled,
  rendered,
  folderIds,
  canPick,
}: TaskBatchSelectionInput) {
  const selectable = picks !== null && enabled;
  const { visible, picked } = selectable
    ? batchTaskSelection(rendered(), folderIds, picks, canPick)
    : { visible: [], picked: [] };
  const selectedIds = new Set(picked.map(({ id }) => id));
  const eligibleIds = new Set(visible.map(({ id }) => id));
  // A folded group or refreshed classification can make a previously checked task ineligible.
  // Render with current eligibility immediately. Only prune the exact selection
  // that produced this committed view; never overwrite a newer click.
  const pruned = !writable ? null : selectable && selectedIds.size !== picks.size ? selectedIds : picks;
  useLayoutEffect(() => {
    if (picks !== pruned) setPicks((current) => (current === picks ? pruned : current));
  }, [picks, pruned, setPicks]);
  const selection = selectable
    ? {
        selected: selectedIds,
        eligible: eligibleIds,
        toggle(task: TaskDto) {
          if (!eligibleIds.has(task.id)) return;
          setPicks((current) => {
            if (!current) return null;
            const next = new Set(current);
            if (!next.delete(task.id)) next.add(task.id);
            return next;
          });
        },
      }
    : undefined;

  return { visible, picked, selection };
}

interface OrganizationScope {
  tree: TaskFolderTree | undefined;
  folders: readonly Folder[];
  tasks: readonly TaskDto[];
  writable: boolean;
  selectedId: string | null;
  folderId: string | null;
}

/** Effects are supplied by the workbench's existing navigation and refresh owners.
 * This owner coordinates dialog intent and receipt presentation, not approvals,
 * durable writes, query identity, focus resolution or editor flush. */
interface OrganizationEffects {
  openFolder(id: string | null): void;
  closeDetail(): void;
  focusTitle(): void;
  folderReturnFocus(origin: FolderMenuOrigin | undefined, removed?: boolean): HTMLElement | null;
  revealFolder(parentId: string | null): void;
  clearActionState(): void;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
  refreshOrganization(): Promise<void>;
  refreshFolders(): void;
  refresh(): Promise<void> | void;
}

export function useTaskOrganization(
  { tree, folders, tasks, writable, selectedId, folderId }: OrganizationScope,
  {
    openFolder,
    closeDetail,
    focusTitle,
    folderReturnFocus,
    revealFolder,
    clearActionState,
    feedback,
    refreshOrganization,
    refreshFolders,
    refresh,
  }: OrganizationEffects,
) {
  const [organization, setOrganization] = useState<{
    operation: TaskOperation;
    next?: TaskOperation | null;
    origin?: FolderMenuOrigin;
    removed?: boolean;
  } | null>(null);
  const [operationRevision, setOperationRevision] = useState(0);
  const [folderEdit, setFolderEdit] = useState<{
    edit: FolderEdit;
    open: boolean;
    savedId?: string;
    origin?: FolderMenuOrigin;
  } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ origin: FolderMenuOrigin; open: boolean } | null>(null);

  function openOrganization(operation: TaskOperation, origin?: FolderMenuOrigin) {
    setOrganization({ operation, ...(origin && { origin }) });
  }

  function closeOrganization(next: TaskOperation | null = null) {
    setOrganization((current) => {
      if (!current) return null;
      const removed =
        current.removed ||
        (next?.kind === "receipt" && next.receipt.foldersRemoved.includes(current.origin?.folder?.id ?? ""));
      return { ...current, next, removed };
    });
  }

  function finishOrganization() {
    const next = organization?.next;
    if (next === undefined) return;
    if (next?.kind === "copy-result") openFolder(next.receipt.folderId);
    if (next?.kind === "receipt") {
      if (selectedId && next.receipt.items.some(({ id, result }) => id === selectedId && result.status === "removed"))
        closeDetail();
      if (folderId && next.receipt.foldersRemoved.includes(folderId)) openFolder(null);
    }
    if (!next && organization?.operation.kind === "copy-result") focusTitle();
    setOperationRevision((revision) => revision + 1);
    setOrganization((current) =>
      current === organization && current
        ? next
          ? {
              operation: next,
              ...(current.origin && { origin: current.origin }),
              ...(current.removed && { removed: true }),
            }
          : null
        : current,
    );
  }

  function organizationChanged(result: OrganizationOutcome) {
    clearActionState();
    if (typeof result === "string") {
      feedback(result, "success", { duration: 4000 });
      closeOrganization();
    } else {
      closeOrganization(result);
    }
    void refreshOrganization();
  }

  function openFolderMenu(origin: FolderMenuOrigin) {
    setFolderMenu((current) => ({
      origin,
      open: !current?.open || current.origin.anchor !== origin.anchor || Boolean(origin.point),
    }));
  }

  function openFolderEditor(edit: FolderEdit, origin?: FolderMenuOrigin) {
    setFolderEdit({ edit, open: true, ...(origin && { origin }) });
  }

  const menuNode =
    folderMenu && tree ? (
      <TaskFolderMenu
        origin={folderMenu.origin}
        open={folderMenu.open}
        onClosed={() =>
          setFolderMenu((current) => (current?.origin === folderMenu.origin && !current.open ? null : current))
        }
        resolveReturnFocus={() => folderReturnFocus(folderMenu.origin)}
        onCopy={(folder) =>
          openOrganization({ kind: "copy", folder, treeVersion: tree.treeVersion }, folderMenu.origin)
        }
        onDelete={(folder) => openOrganization({ kind: "folder-delete", folder }, folderMenu.origin)}
        onClose={() => setFolderMenu((current) => (current?.open ? { ...current, open: false } : current))}
        onNew={(parentId) => openFolderEditor({ mode: "create", parentId }, folderMenu.origin)}
        onEdit={(folder) => openFolderEditor({ mode: "edit", folder }, folderMenu.origin)}
        onMove={(folder) => openFolderEditor({ mode: "move", folder }, folderMenu.origin)}
      />
    ) : null;
  const folderEditorNode =
    tree && folderEdit ? (
      <TaskFolderEditor
        edit={folderEdit.edit}
        open={folderEdit.open}
        resolveReturnFocus={() => folderReturnFocus(folderEdit.origin)}
        tree={tree}
        onClose={() => setFolderEdit({ ...folderEdit, open: false })}
        onClosed={() => {
          if (folderEdit.open) return;
          if (folderEdit.savedId && folderEdit.edit.mode === "create") openFolder(folderEdit.savedId);
          setFolderEdit((current) => (current === folderEdit ? null : current));
        }}
        onSaved={(saved) => {
          if (folderEdit.edit.mode !== "edit") revealFolder(saved.parentId);
          setFolderEdit({ ...folderEdit, open: false, savedId: saved.id });
          const verb = folderEdit.edit.mode === "create" ? "新建" : folderEdit.edit.mode === "move" ? "移动" : "更新";
          feedback(`已${verb}分类「${saved.name}」`, "success");
          refreshFolders();
          void refresh();
        }}
      />
    ) : null;
  const organizationNode = organization ? (
    <TaskOrganizationDialog
      key={operationRevision}
      operation={organization.operation}
      open={organization.next === undefined}
      resolveReturnFocus={() => folderReturnFocus(organization.origin, organization.removed)}
      folders={folders}
      tasks={tasks}
      writable={writable}
      onClose={() => closeOrganization()}
      onClosed={finishOrganization}
      onChanged={organizationChanged}
      onRepreview={closeOrganization}
      onRefresh={() => void refreshOrganization()}
    />
  ) : null;

  return {
    openOrganization,
    openFolderMenu,
    openFolderEditor,
    folderMenuOpen: Boolean(folderMenu?.open && folderMenu.origin.anchor.dataset.testid === "task-folder-menu-open"),
    activeMenuFolder: folderMenu?.open
      ? folderMenu.origin.anchor.closest<HTMLElement>("[data-folder-id]")?.dataset.folderId
      : undefined,
    menuNode,
    folderEditorNode,
    organizationNode,
  };
}
