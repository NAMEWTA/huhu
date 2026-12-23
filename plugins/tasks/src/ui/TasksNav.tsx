import { EntryInput } from "@huhu/ui/controls";
import { ContentButton } from "@huhu/ui/controls";
import type { TaskFolderTree } from "@huhu/contracts";
import { IconButton } from "@huhu/ui";
import { TaskCount } from "./TaskRows.js";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  FolderPlus,
  History,
  ListChecks,
  Search,
  Workflow,
} from "lucide-react";
import { useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { FolderGlyph } from "./FolderGlyph.js";
import type { FolderMenuOrigin } from "./TaskFolderMenu.js";
import { folderTree, type FolderNode } from "./task-lists.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];
export type PageKey = "next" | "completed" | "calendar" | "folder";
export const ROOT_KEY = "@root";

function NavLink({
  icon: Icon,
  label,
  count,
  active,
  onClick,
  testId,
}: {
  icon: typeof ListChecks;
  label: string;
  count?: number | undefined;
  active: boolean;
  onClick(): void;
  testId: string;
}) {
  return (
    <ContentButton
      variant="navigation"
      data-control-hit-box=""
      aria-current={active ? "page" : undefined}
      data-testid={testId}
      onClick={onClick}
    >
      <Icon size={16} aria-hidden />
      <span className="tasks-truncate">{label}</span>
      {count === undefined ? null : <TaskCount count={count} />}
    </ContentButton>
  );
}

interface FolderNavigation {
  activeId: string | null | undefined;
  collapsed: ReadonlySet<string>;
  toggle(key: string): void;
  onFolder(id: string | null): void;
  onMenu?(origin: FolderMenuOrigin): void;
  activeMenuFolder: string | undefined;
}

function FolderBranch({
  folder,
  count,
  children,
  depth,
  navigation,
}: {
  folder: Folder | null;
  count: number;
  children: FolderNode[];
  depth: number;
  navigation: FolderNavigation;
}) {
  const branchId = useId();
  const id = folder?.id ?? null;
  const key = id ?? ROOT_KEY;
  const path = folder?.path.join(" / ") ?? t.folderRoot;
  const active = navigation.activeId === id;
  const expanded = !navigation.collapsed.has(key);
  return (
    <li>
      <div
        className={`tasks-folderline${active ? " active" : ""}`}
        style={{ "--depth": Math.min(depth, 8) } as CSSProperties}
        data-folder-id={key}
        data-row-actions=""
        data-control-hit-box=""
        onContextMenu={
          navigation.onMenu
            ? (event) => {
                event.preventDefault();
                const anchor = event.currentTarget.querySelector<HTMLButtonElement>("[data-folder-menu]");
                if (anchor) navigation.onMenu?.({ folder, anchor, point: { x: event.clientX, y: event.clientY } });
              }
            : undefined
        }
        onKeyDown={(event) => {
          if (
            !navigation.onMenu ||
            event.nativeEvent.isComposing ||
            (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))
          )
            return;
          const anchor =
            event.target instanceof HTMLButtonElement
              ? event.target
              : event.currentTarget.querySelector<HTMLButtonElement>("[data-folder-menu]");
          if (!anchor) return;
          event.preventDefault();
          navigation.onMenu({ folder, anchor });
        }}
      >
        {children.length ? (
          <IconButton
            icon={ChevronRight}
            controlSize="micro"
            disclosure="right"
            label={expanded ? t.nav.fold(path) : t.nav.unfold(path)}
            aria-expanded={expanded}
            aria-controls={branchId}
            onClick={() => navigation.toggle(key)}
          />
        ) : (
          <span className="tasks-fold-space" />
        )}
        <ContentButton
          variant="navigation"
          aria-current={active ? "page" : undefined}
          aria-label={`${path}，未完成 ${count} 项`}
          data-testid="task-folder-link"
          title={path}
          onClick={() => navigation.onFolder(id)}
        >
          <FolderGlyph icon={folder?.icon ?? null} colorSlot={folder?.colorSlot ?? null} root={id === null} size={18} />
          <span className="tasks-truncate">{folder?.name ?? t.folderRoot}</span>
          <TaskCount count={count} />
        </ContentButton>
        {navigation.onMenu ? (
          <div className="tasks-folder-actions" data-row-action-group="">
            <IconButton
              icon={Ellipsis}
              data-folder-menu=""
              rowAction="always"
              controlSize="micro"
              label={t.nav.folderMenu(path)}
              aria-haspopup="menu"
              aria-expanded={navigation.activeMenuFolder === key}
              onClick={(event) => navigation.onMenu?.({ folder, anchor: event.currentTarget })}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (navigation.activeMenuFolder !== key) navigation.onMenu?.({ folder, anchor: event.currentTarget });
              }}
            />
          </div>
        ) : null}
      </div>
      {children.length ? (
        <ul id={branchId} className="tasks-tree" hidden={!expanded}>
          {expanded
            ? children.map((child) => (
                <FolderBranch
                  key={child.folder.id}
                  folder={child.folder}
                  count={child.folder.openCount}
                  children={child.children}
                  depth={depth + 1}
                  navigation={navigation}
                />
              ))
            : null}
        </ul>
      ) : null}
    </li>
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
  completedCount,
  tree,
  collapsed,
  writable,
  drawer,
  footer,
  onQuery,
  onPage,
  onFolder,
  onCollapsed,
  onNewFolder,
  onFolderMenu,
  activeMenuFolder,
  onClose,
}: {
  id: string;
  page: PageKey;
  folderId: string | null;
  searching: boolean;
  query: string;
  nextCount: number | undefined;
  completedCount: number | undefined;
  tree: TaskFolderTree | undefined;
  collapsed: ReadonlySet<string>;
  writable: boolean;
  drawer: boolean;
  footer?: ReactNode;
  onQuery(value: string): void;
  onPage(page: Exclude<PageKey, "folder">): void;
  onFolder(id: string | null): void;
  onCollapsed(next: ReadonlySet<string>): void;
  onNewFolder(parentId: string | null): void;
  onFolderMenu(origin: FolderMenuOrigin): void;
  activeMenuFolder?: string | undefined;
  onClose(): void;
}) {
  const nodes = useMemo(() => folderTree(tree?.folders ?? []), [tree]);
  const folders = tree?.folders ?? [];
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (!next.delete(key)) next.add(key);
    onCollapsed(next);
  };
  const parents = [...new Set(folders.map((folder) => folder.parentId ?? ROOT_KEY))];
  const allFolded = parents.every((key) => collapsed.has(key));

  const navigation: FolderNavigation = {
    activeId: !searching && page === "folder" ? folderId : undefined,
    collapsed,
    toggle,
    onFolder,
    activeMenuFolder,
    ...(writable && { onMenu: onFolderMenu }),
  };

  return (
    <nav id={id} className="tasks-nav" aria-label={t.nav.label} data-testid="task-nav">
      {drawer ? null : (
        <div className="tasks-brand">
          <strong>{t.title}</strong>
        </div>
      )}
      <form
        className="tasks-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (drawer) onClose();
        }}
      >
        <Search size={15} aria-hidden />
        <EntryInput
          type="search"
          value={query}
          aria-label={t.search}
          placeholder={t.searchPlaceholder}
          data-testid="task-search"
          data-autofocus={drawer ? "" : undefined}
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
      <NavLink
        icon={ListChecks}
        label={t.categories.next}
        count={nextCount}
        active={!searching && page === "next"}
        testId="task-nav-next"
        onClick={() => onPage("next")}
      />
      <NavLink
        icon={History}
        label={t.categories.completed}
        count={completedCount}
        active={!searching && page === "completed"}
        testId="task-nav-completed"
        onClick={() => onPage("completed")}
      />
      <NavLink
        icon={CalendarDays}
        label={t.categories.calendar}
        active={!searching && page === "calendar"}
        testId="task-nav-calendar"
        onClick={() => onPage("calendar")}
      />
      <div className="tasks-nav-title">
        <span>{t.nav.folders}</span>
        <IconButton
          icon={allFolded ? ChevronsUpDown : ChevronsDownUp}
          label={t.nav.toggleAll}
          disabled={!tree || folders.length === 0}
          onClick={() => onCollapsed(allFolded ? new Set() : new Set(parents))}
        />
        <IconButton
          icon={FolderPlus}
          label={t.nav.newFolder}
          aria-haspopup="dialog"
          disabled={!tree || !writable}
          data-testid="task-folder-new"
          onClick={() => onNewFolder(navigation.activeId ?? null)}
        />
      </div>
      {tree ? (
        <ul className="tasks-tree" aria-label={t.nav.folders}>
          <FolderBranch folder={null} count={tree.root.openCount} children={nodes} depth={0} navigation={navigation} />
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
    <ContentButton variant="navigation" data-testid="tasks-open-automations" onClick={onClick}>
      <Workflow size={16} aria-hidden />
      <span className="tasks-truncate">{t.automations}</span>
      <ArrowUpRight size={13} aria-hidden />
    </ContentButton>
  );
}
