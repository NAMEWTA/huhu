import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { CrossfadeSwitch } from "@huhu/ui";
import type { ReactNode } from "react";
import { longDate } from "./format.js";
import { t } from "./i18n.js";
import type { FoldersById } from "./TaskBadges.js";
import type { FolderMenuOrigin } from "./TaskFolderMenu.js";
import { FolderViewSwitch, GraphBody, MAX_LANES, type FolderView } from "./TaskFolderViews.js";
import {
  CalendarBody,
  CompletedBody,
  FolderBody,
  FolderMenuButton,
  GraphPage,
  PageShell,
  SearchBody,
  type FoldState,
  type ListStatus,
} from "./TaskPages.js";
import type { RowContext, RowData } from "./TaskRows.js";
import { NextBody, NextHeaderActions } from "./NextTaskPage.js";
import { BatchHeader, BatchToolbar } from "./TaskBatchActions.js";
import type { TaskOperation, TaskSelection } from "./TaskOrganization.js";
import type { PageKey } from "./TasksNav.js";
import { NO_FILTER, type TaskFilter } from "./task-lists.js";
import type { TaskPageProjection } from "./task-page-projection.js";

type Folder = TaskFolderTree["folders"][number];

interface TaskPageSurfaceProps {
  projection: TaskPageProjection;
  page: PageKey;
  pageTitle: string;
  searching: boolean;
  query: string;
  today: string;
  day: string;
  listTasks: TaskDto[];
  status: ListStatus;
  folderStatus: ListStatus;
  navButton: ReactNode;
  createAction: ReactNode;
  entry: ReactNode;
  ctx: RowContext;
  rowData: RowData;
  folds: FoldState;
  selectedId: string | null;
  fresh: ReadonlySet<string>;
  filter: TaskFilter;
  folders: Folder[];
  foldersById: FoldersById;
  folderId: string | null;
  folderKey: string;
  folderView: FolderView;
  folderMenuOpen: boolean;
  hasTree: boolean;
  graphCompleted: boolean;
  graphSurfaceActive: boolean;
  narrow: boolean;
  writable: boolean;
  selection: TaskSelection | undefined;
  batchDisabled: boolean;
  visible: readonly TaskDto[];
  picked: readonly TaskDto[];
  setFilter(filter: TaskFilter): void;
  onFilterOpen(): void;
  onClearSearch(): void;
  onCalendarDay(day: string | null): void;
  onFolderViewChange(view: FolderView): void;
  openFolderMenu(origin: FolderMenuOrigin): void;
  onToggleGraphCompleted(): void;
  locateFolder(id: string | null): void;
  open(task: TaskDto): void;
  refresh(): void | Promise<void>;
  toggleBatch(): void;
  selectAll(): void;
  openOrganization(operation: TaskOperation): void;
}

/** Build the controlled page element directly. CrossfadeSwitch retains that
 * original PageShell, not a new wrapper or a second stateful page owner. */
export function renderTaskPage({
  projection: { index, folderIds, visibleSections, remaining, filtered, dayGroups, folderOpen, folderDone, searchRows },
  page,
  pageTitle,
  searching,
  query,
  today,
  day,
  listTasks,
  status,
  folderStatus,
  navButton,
  createAction,
  entry,
  ctx,
  rowData,
  folds,
  selectedId,
  fresh,
  filter,
  folders,
  foldersById,
  folderId,
  folderKey,
  folderView,
  folderMenuOpen,
  hasTree,
  graphCompleted,
  graphSurfaceActive,
  narrow,
  writable,
  selection,
  batchDisabled,
  visible,
  picked,
  setFilter,
  onFilterOpen,
  onClearSearch,
  onCalendarDay,
  onFolderViewChange,
  openFolderMenu,
  onToggleGraphCompleted,
  locateFolder,
  open,
  refresh,
  toggleBatch,
  selectAll,
  openOrganization,
}: TaskPageSurfaceProps): ReactNode {
  const activeFilters = [
    ...filter.folders.map((id) => ({
      id: `folder:${id}`,
      label: foldersById.get(id)?.path.join(" / ") ?? t.folderMissing,
      remove: () => setFilter({ ...filter, folders: filter.folders.filter((value) => value !== id) }),
    })),
    ...(filter.type
      ? [
          {
            id: "type",
            label: filter.type === "agent" ? t.agent : t.manual,
            remove: () => setFilter({ ...filter, type: "" }),
          },
        ]
      : []),
    ...filter.tags.map((tag) => ({
      id: `tag:${tag}`,
      label: `#${tag}`,
      remove: () => setFilter({ ...filter, tags: filter.tags.filter((value) => value !== tag) }),
    })),
  ];
  const folder = page === "folder" && folderId !== null ? folders.find(({ id }) => id === folderId) : undefined;
  const batchHeader = (
    <div className="tasks-batch-head">
      <BatchHeader
        active={Boolean(selection)}
        disabled={batchDisabled}
        visible={visible}
        picked={picked}
        onToggle={toggleBatch}
        onSelectAll={selectAll}
      />
    </div>
  );
  const toolbar = selection ? (
    <BatchToolbar
      tasks={picked}
      completed={page === "completed"}
      disabled={batchDisabled}
      onAction={openOrganization}
    />
  ) : null;
  const selectionTitle = selection ? `已选 ${picked.length} 项` : pageTitle;

  let pageNode: ReactNode = undefined;
  if (searching) {
    pageNode = (
      <PageShell
        page="search"
        crumb={t.title}
        title={pageTitle}
        navButton={navButton}
        actions={createAction}
        busy={status.loading}
      >
        <SearchBody
          results={searchRows}
          query={query}
          ctx={ctx}
          folds={folds}
          status={status}
          onClear={onClearSearch}
        />
      </PageShell>
    );
  } else if (page === "next") {
    pageNode = (
      <PageShell
        page="next"
        crumb={longDate(today)}
        title={pageTitle}
        navButton={navButton}
        actions={<NextHeaderActions filters={activeFilters} onOpen={onFilterOpen} />}
        entry={entry}
        busy={status.loading}
      >
        <NextBody
          sections={visibleSections}
          counts={remaining.counts}
          data={rowData}
          selectedId={selectedId}
          fresh={fresh}
          folds={folds}
          filtered={filtered}
          status={status}
          onClearFilter={() => setFilter(NO_FILTER)}
        />
      </PageShell>
    );
  } else if (page === "completed") {
    pageNode = (
      <PageShell
        page="completed"
        crumb={longDate(today)}
        title={selectionTitle}
        navButton={navButton}
        actions={
          <>
            {batchHeader}
            {!selection && createAction}
          </>
        }
        busy={status.loading}
      >
        <CompletedBody days={dayGroups} today={today} ctx={ctx} folds={folds} status={status} toolbar={toolbar} />
      </PageShell>
    );
  } else if (page === "calendar") {
    pageNode = (
      <PageShell
        page="calendar"
        crumb={longDate(today)}
        title={pageTitle}
        navButton={navButton}
        entry={entry}
        busy={status.loading}
      >
        <CalendarBody tasks={listTasks} day={day} ctx={ctx} status={status} onDay={onCalendarDay} />
      </PageShell>
    );
  } else if (index) {
    pageNode = (
      <PageShell
        page="folder"
        crumb={folder ? folder.path.slice(0, -1).join(" / ") || t.folderRoot : t.title}
        title={selectionTitle}
        navButton={navButton}
        actions={
          <>
            <FolderViewSwitch value={folderView} onChange={onFolderViewChange} />
            {batchHeader}
            <FolderMenuButton
              open={folderMenuOpen}
              disabled={!writable || !hasTree || (folderId !== null && !folder)}
              onMenu={(anchor) => openFolderMenu({ folder: folder ?? null, anchor })}
            />
          </>
        }
        entry={selection ? undefined : entry}
        busy={folderStatus.loading}
        body={
          <CrossfadeSwitch
            className="tasks-folder-views"
            activeKey={folderView}
            panes={[
              {
                key: folderView,
                node:
                  folderView === "graph" ? (
                    <GraphPage status={folderStatus}>
                      {toolbar}
                      <GraphBody
                        folderIds={folderIds}
                        index={index}
                        foldersById={foldersById}
                        onOpenFolder={locateFolder}
                        includeCompleted={graphCompleted}
                        onToggleCompleted={onToggleGraphCompleted}
                        selection={selection}
                        selectedId={selectedId}
                        surfaceActive={graphSurfaceActive}
                        across={!narrow}
                        writable={writable}
                        onOpen={open}
                        onChanged={refresh}
                      />
                    </GraphPage>
                  ) : (
                    <div
                      className="tasks-scroll"
                      tabIndex={-1}
                      aria-busy={folderStatus.loading}
                      data-testid="task-list"
                    >
                      <FolderBody
                        scopeKey={folderKey}
                        open={folderOpen}
                        done={folderDone}
                        toolbar={toolbar}
                        index={index}
                        lanes={MAX_LANES[narrow ? "narrow" : "wide"]}
                        ctx={ctx}
                        folds={folds}
                        status={folderStatus}
                        onGraph={() => onFolderViewChange("graph")}
                      />
                    </div>
                  ),
              },
            ]}
          />
        }
      ></PageShell>
    );
  }

  return pageNode;
}
