import type { TaskFolderTree } from "@huhu/contracts";
import { IconButton, SortableControls, SortableList, type SortableItemControls } from "@huhu/ui";
import { ArrowUpRight, CalendarDays, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Ellipsis, FolderPlus, History, ListChecks, Search, Workflow, X } from "lucide-react";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { FolderGlyph } from "./FolderGlyph.js";
import { folderTree, type FolderNode } from "./task-lists.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];
export type PageKey = "next" | "completed" | "calendar" | "folder";
export const ROOT_KEY = "@root";

function NavLink({ icon: Icon, label, count, active, onClick, testId }: { icon: typeof ListChecks; label: string; count?: number | undefined; active: boolean; onClick(): void; testId: string }) {
  return (
    <button type="button" className={`tasks-navlink${active ? " active" : ""}`} aria-current={active ? "page" : undefined} data-testid={testId} onClick={onClick}>
      <Icon size={16} aria-hidden />
      <span className="tasks-truncate">{label}</span>
      {count === undefined ? null : <span className="tasks-count">{count}</span>}
    </button>
  );
}

/**
 * 左栏：搜索、主导航（接下来 / 已完成 / 日历）、可折叠的多级分类树（含虚拟根）。
 */
export function TasksNav({
  id,
  page,
  folderId,
  searching,
  query,
  nextCount,
  tree,
  collapsed,
  writable,
  closable,
  footer,
  onQuery,
  onPage,
  onFolder,
  onCollapsed,
  onNewFolder,
  onFolderMenu,
  onMoveFolder,
  onClose,
}: {
  id: string;
  page: PageKey;
  folderId: string | null;
  searching: boolean;
  query: string;
  nextCount: number;
  tree: TaskFolderTree | undefined;
  collapsed: ReadonlySet<string>;
  writable: boolean;
  /** 单栏时左栏是整页，需要关闭按钮。 */
  closable: boolean;
  footer?: ReactNode;
  onQuery(value: string): void;
  onPage(page: Exclude<PageKey, "folder">): void;
  onFolder(id: string | null): void;
  onCollapsed(next: ReadonlySet<string>): void;
  onNewFolder(parentId: string | null): void;
  onFolderMenu(folder: Folder | null): void;
  onMoveFolder(folder: Folder, parentId: string | null, beforeId: string | null, onMoved?: () => void): void;
  onClose(): void;
}) {
  const nodes = useMemo(() => folderTree(tree?.folders ?? []), [tree]);
  const folders = tree?.folders ?? [];
  const activeFolder = (key: string | null) => !searching && page === "folder" && folderId === key;
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (!next.delete(key)) next.add(key);
    onCollapsed(next);
  };
  const parents = [ROOT_KEY, ...folders.filter((folder) => folders.some((child) => child.parentId === folder.id)).map((folder) => folder.id)];
  const allFolded = parents.every((key) => collapsed.has(key));

  const line = (key: string | null, depth: number, name: string, count: number, children: FolderNode[], look?: Folder, controls?: SortableItemControls): ReactNode => {
    const k = key ?? ROOT_KEY;
    const open = !collapsed.has(k);
    const actions =
      controls && look
        ? {
            ...controls,
            handleProps: {
              ...controls.handleProps,
              onPointerUp(event: Parameters<typeof controls.handleProps.onPointerUp>[0]) {
                const hit =
                  controls.lifted &&
                  event.currentTarget.hasPointerCapture?.(event.pointerId) &&
                  event.currentTarget.ownerDocument
                    .elementsFromPoint?.(event.clientX, event.clientY)
                    .flatMap((element) => element.closest<HTMLElement>("[data-folder-drop]") ?? [])
                    .find((element) => element.dataset["folderDrop"] !== look.id);
                const parent = hit ? (hit.dataset["folderDrop"] === ROOT_KEY ? null : hit.dataset["folderDrop"]!) : look.parentId;
                if (!hit || parent === look.parentId) {
                  controls.handleProps.onPointerUp(event);
                  return;
                }
                // Commit either a cross-parent drop or a local reorder through the shared handle.
                controls.handleProps.onPointerCancel(event);
                onMoveFolder(look, parent, null, () => {
                  const next = new Set(collapsed);
                  if (next.delete(parent ?? ROOT_KEY)) onCollapsed(next);
                });
              },
            },
          }
        : null;
    return (
      <>
        <div
          className={`tasks-folderline${activeFolder(key) ? " active" : ""}`}
          style={{ "--depth": depth } as CSSProperties}
          data-folder-id={k}
          onContextMenu={writable ? (event) => (event.preventDefault(), onFolderMenu(look ?? null)) : undefined}
        >
          {children.length ? <IconButton icon={open ? ChevronDown : ChevronRight} size={14} label={open ? t.nav.fold(name) : t.nav.unfold(name)} aria-expanded={open} onClick={() => toggle(k)} /> : <span className="tasks-fold-space" />}
          <button type="button" className="tasks-navlink" aria-current={activeFolder(key) ? "page" : undefined} data-testid="task-folder-link" data-folder-drop={k} onClick={() => onFolder(key)}>
            <FolderGlyph icon={look?.icon ?? null} colorSlot={look?.colorSlot ?? null} root={key === null} size={18} />
            <span className="tasks-truncate">{name}</span>
            <span className="tasks-count">{count}</span>
          </button>
          {writable ? (
            <div className="tasks-folder-actions">
              {actions ? <SortableControls controls={actions} label={name} /> : null}
              <IconButton icon={Ellipsis} size={14} className="tasks-folder-more" label={t.nav.folderMenu(name)} aria-haspopup="dialog" onClick={() => onFolderMenu(look ?? null)} />
            </div>
          ) : null}
        </div>
        {children.length && open ? (
          <SortableList
            className="tasks-tree"
            aria-label={name}
            items={children}
            getId={(child) => child.folder.id}
            getLabel={(child) => child.folder.name}
            disabled={!writable}
            onReorder={(ids, { id, to }) => {
              const entry = children.find(({ folder }) => folder.id === id);
              if (entry) onMoveFolder(entry.folder, key, ids[to + 1] ?? null);
            }}
            renderItem={({ folder: child, children: descendants }, item) => line(child.id, depth + 1, child.name, child.openCount, descendants, child, item)}
          />
        ) : null}
      </>
    );
  };

  return (
    <nav id={id} className="tasks-nav" aria-label={t.nav.label} data-testid="task-nav">
      <div className="tasks-brand">
        <span className="tasks-brand-mark" aria-hidden>
          <ListChecks size={16} />
        </span>
        <strong>{t.title}</strong>
        {closable ? <IconButton icon={X} label={t.nav.close} className="tasks-nav-close" onClick={onClose} /> : null}
      </div>
      <form className="tasks-search" role="search" onSubmit={(event) => (event.preventDefault(), closable && onClose())}>
        <Search size={15} aria-hidden />
        <input
          type="search"
          value={query}
          aria-label={t.search}
          placeholder={t.searchPlaceholder}
          data-testid="task-search"
          onChange={(event) => onQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.stopPropagation();
              onQuery("");
            }
          }}
        />
      </form>
      <NavLink icon={ListChecks} label={t.categories.next} count={nextCount} active={!searching && page === "next"} testId="task-nav-next" onClick={() => onPage("next")} />
      <NavLink icon={History} label={t.categories.completed} active={!searching && page === "completed"} testId="task-nav-completed" onClick={() => onPage("completed")} />
      <NavLink icon={CalendarDays} label={t.categories.calendar} active={!searching && page === "calendar"} testId="task-nav-calendar" onClick={() => onPage("calendar")} />
      <div className="tasks-nav-title">
        <span>{t.nav.folders}</span>
        <IconButton icon={allFolded ? ChevronsUpDown : ChevronsDownUp} size={14} label={t.nav.toggleAll} disabled={!tree || folders.length === 0} onClick={() => onCollapsed(allFolded ? new Set() : new Set(parents))} />
        <IconButton icon={FolderPlus} size={14} label={t.nav.newFolder} aria-haspopup="dialog" disabled={!tree || !writable} data-testid="task-folder-new" onClick={() => onNewFolder(folderId)} />
      </div>
      {tree ? (
        <ul className="tasks-tree" aria-label={t.nav.folders}>
          <li>{line(null, 0, t.folderRoot, tree.root.openCount, nodes)}</li>
        </ul>
      ) : null}
      <div className="tasks-nav-bottom">
        {footer}
        <p>
          {t.navHintA}
          <br />
          {t.navHintB}
        </p>
      </div>
    </nav>
  );
}

export function AutomationsLink({ onClick }: { onClick(): void }) {
  return (
    <button type="button" className="tasks-navlink" data-testid="tasks-open-automations" onClick={onClick}>
      <Workflow size={16} aria-hidden />
      <span className="tasks-truncate">{t.automations}</span>
      <ArrowUpRight size={13} aria-hidden />
    </button>
  );
}
