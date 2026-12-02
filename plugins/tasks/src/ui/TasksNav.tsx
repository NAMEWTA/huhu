import type { TaskFolderTree } from "@huhu/contracts";
import { IconButton } from "@huhu/ui";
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
 * 分类外观与「…」菜单只给出入口；复制/删除/批量等菜单项由 nx06 经 FolderMenu 的 extra 槽接入。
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

  const line = (key: string | null, depth: number, name: string, count: number, children: FolderNode[], look?: Folder): ReactNode => {
    const k = key ?? ROOT_KEY;
    const open = !collapsed.has(k);
    return (
      <li key={k}>
        <div className={`tasks-folderline${activeFolder(key) ? " active" : ""}`} style={{ "--depth": depth } as CSSProperties} data-folder-id={k} onContextMenu={writable ? (event) => (event.preventDefault(), onFolderMenu(look ?? null)) : undefined}>
          {children.length ? <IconButton icon={open ? ChevronDown : ChevronRight} size={14} label={open ? t.nav.fold(name) : t.nav.unfold(name)} aria-expanded={open} onClick={() => toggle(k)} /> : <span className="tasks-fold-space" />}
          <button type="button" className="tasks-navlink" aria-current={activeFolder(key) ? "page" : undefined} data-testid="task-folder-link" onClick={() => onFolder(key)}>
            <FolderGlyph icon={look?.icon ?? null} color={look?.color ?? null} root={key === null} />
            <span className="tasks-truncate">{name}</span>
            <span className="tasks-count">{count}</span>
          </button>
          <IconButton icon={Ellipsis} size={14} className="tasks-folder-more" label={t.nav.folderMenu(name)} aria-haspopup="dialog" disabled={!writable} onClick={() => onFolderMenu(look ?? null)} />
        </div>
        {children.length && open ? (
          <ul className="tasks-tree">
            {children.map((child) => line(child.folder.id, depth + 1, child.folder.name, child.folder.openCount, child.children, child.folder))}
          </ul>
        ) : null}
      </li>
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
          {line(null, 0, t.folderRoot, tree.root.openCount, nodes)}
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
