import { ActionMenuButton, Button, EmptyState, IconButton, type ActionMenuEntry, type MenuCommandItem } from "@huhu/ui";
import { Archive, FolderPlus, Search, Trash2, Upload, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type { DirectoryFollowState, FileEntry, FileSearch, FileSession } from "../shared/files.js";
import { FileAddressBar } from "./FileAddressBar.js";
import { FileDirectoryTree } from "./FileDirectoryTree.js";
import { FileTable } from "./FileTable.js";
import type { FileBatchSelection, useFileBatch } from "./FileBatch.js";
import { SftpBookmarksMenu } from "./SftpBookmarksMenu.js";
import { ScpDownloadPanel } from "./ScpDownloadPanel.js";
import { Toolbar } from "./Toolbar.js";
import type { browserDownloads } from "./client-file-download.js";
import type { useDevicePreferences } from "./device-preferences.js";
import { parentDirectory } from "./file-address.js";
import type { DirectoryHistory, DirectoryMove } from "./file-history.js";
import { followStatus, join } from "./file-panel-contract.js";
import { t } from "./i18n.js";

const byteCount = new Intl.NumberFormat("zh-CN");

type Downloads = ReturnType<typeof browserDownloads>;

interface FilePanelViewProps {
  session: FileSession;
  title: string;
  compact: boolean;
  fit: boolean;
  batch: ReturnType<typeof useFileBatch>;
  cwd: string;
  ready: boolean;
  connected: boolean;
  history: DirectoryHistory<string>;
  up: string;
  navigate(dir: string, name?: string, direction?: DirectoryMove): Promise<boolean>;
  load(dir: string): Promise<string | undefined>;
  listId: string;
  setError(value: string | null): void;
  showUploadDialog(value: boolean): void;
  showFolderDialog(value: boolean): void;
  searchButton: RefObject<HTMLButtonElement | null>;
  searchOpen: boolean;
  cancelSearch(): Promise<void>;
  setSearchOpen(value: boolean): void;
  directoryKey: string;
  canPreview: boolean;
  setBookmarkNotice(message: string | null): void;
  moreEntries: readonly ActionMenuEntry[];
  sftpUnavailable: boolean;
  recursive: boolean;
  find(): Promise<void>;
  query: string;
  setQuery(value: string): void;
  setFilter(value: string): void;
  setRecursive(value: boolean): void;
  setMatches(value: FileSearch | undefined): void;
  searching: boolean;
  pickedNames: string[];
  queuedTransfers: boolean;
  busy: boolean;
  singleArchiveTarget: boolean;
  setArchiveOpen(value: { name?: string }): void;
  onRemoveSelected(): void;
  onClearSelection(): void;
  hasNotices: boolean;
  retiredRemovalBusy: boolean;
  retiredRemovalNotice: string | undefined;
  setRetiredRemovalNotice(value: string | undefined): void;
  showFollowStatus: boolean;
  shellDirectory: DirectoryFollowState | undefined;
  followNotice: string;
  desktop: boolean;
  currentDownloads: ReturnType<Downloads["snapshot"]>;
  downloads: Downloads;
  cancelTransfer(): void;
  bookmarkMessage: string | undefined;
  dialogOpen: boolean;
  error: string | null;
  note: string | null;
  preferences: Pick<ReturnType<typeof useDevicePreferences>, "showFileTree" | "showDotFiles">;
  fileSessionId: string;
  matches: FileSearch | undefined;
  hits: FileSearch["hits"];
  entries: FileEntry[] | null;
  shown: FileEntry[];
  fileSelection: FileBatchSelection;
  located: string | undefined;
  openEntry(entry: FileEntry): void;
  rowMenu(entry: FileEntry): readonly MenuCommandItem[];
  children: ReactNode;
}

/** Controlled renderer for the remote navigation, selection, notices and table. */
export function FilePanelView({
  session,
  title,
  compact,
  fit,
  batch,
  cwd,
  ready,
  connected,
  history,
  up,
  navigate,
  load,
  listId,
  setError,
  showUploadDialog,
  showFolderDialog,
  searchButton,
  searchOpen,
  cancelSearch,
  setSearchOpen,
  directoryKey,
  canPreview,
  setBookmarkNotice,
  moreEntries,
  sftpUnavailable,
  recursive,
  find,
  query,
  setQuery,
  setFilter,
  setRecursive,
  setMatches,
  searching,
  pickedNames,
  queuedTransfers,
  busy,
  singleArchiveTarget,
  setArchiveOpen,
  onRemoveSelected,
  onClearSelection,
  hasNotices,
  retiredRemovalBusy,
  retiredRemovalNotice,
  setRetiredRemovalNotice,
  showFollowStatus,
  shellDirectory,
  followNotice,
  desktop,
  currentDownloads,
  downloads,
  cancelTransfer,
  bookmarkMessage,
  dialogOpen,
  error,
  note,
  preferences,
  fileSessionId,
  matches,
  hits,
  entries,
  shown,
  fileSelection,
  located,
  openEntry,
  rowMenu,
  children,
}: FilePanelViewProps) {
  return (
    <section
      data-testid="files-panel"
      aria-label={title}
      className={compact ? "ssh-files ssh-files-compact" : "ssh-files"}
      {...batch.drop}
    >
      {!compact && <h2 className="ssh-files-title">{title}</h2>}
      <FileAddressBar
        path={cwd}
        ready={ready}
        canBack={history.back.length > 0}
        canForward={history.forward.length > 0}
        canUp={Boolean(parentDirectory(cwd))}
        refreshDisabled={!connected}
        onBack={() => void navigate(history.back.at(-1)!, undefined, "back")}
        onForward={() => void navigate(history.forward.at(-1)!, undefined, "forward")}
        onUp={() => void navigate(up)}
        onRefresh={() => void load(cwd)}
        onNavigate={(path) => navigate(path)}
      />
      <Toolbar label="远端文件操作" controlsId={listId}>
        <IconButton
          type="button"
          controlSize="compact"
          icon={Upload}
          label="上传"
          disabled={!ready || !cwd}
          onClick={() => {
            setError(null);
            showUploadDialog(true);
          }}
        />
        <IconButton
          type="button"
          controlSize="compact"
          icon={FolderPlus}
          label={t.files.newFolder}
          disabled={!ready || !cwd}
          onClick={() => {
            setError(null);
            showFolderDialog(true);
          }}
        />
        <span className="ssh-toolbar-divider" role="separator" aria-orientation="vertical" />
        <IconButton
          ref={searchButton}
          type="button"
          controlSize="compact"
          icon={Search}
          label="搜索"
          aria-pressed={searchOpen}
          disabled={!ready}
          onClick={() => {
            if (searchOpen) void cancelSearch();
            else setSearchOpen(true);
          }}
        />
        <SftpBookmarksMenu
          key={directoryKey}
          session={session}
          cwd={cwd}
          active={canPreview}
          navigate={(p) => void navigate(p)}
          onNotice={setBookmarkNotice}
        />
        <span className="ssh-toolbar-divider" role="separator" aria-orientation="vertical" />
        <ActionMenuButton label="更多" entries={moreEntries} />
        <span className="ssh-file-backend" title="当前文件后端">
          {!connected ? "已断开" : sftpUnavailable ? "SFTP 不可用" : "SFTP"}
        </span>
      </Toolbar>
      {searchOpen && (
        <form
          className="ssh-file-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (recursive) void find();
          }}
        >
          <Search size={14} aria-hidden />
          <input
            type="search"
            autoFocus
            maxLength={100}
            aria-label={recursive ? "递归搜索文件名" : "筛选当前目录"}
            placeholder={recursive ? "递归搜索文件名，Enter 开始" : "筛选当前目录"}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (!recursive) setFilter(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                void cancelSearch();
              }
            }}
          />
          <label className="ssh-file-recursive">
            <input
              type="checkbox"
              role="switch"
              checked={recursive}
              onChange={(event) => {
                setRecursive(event.target.checked);
                setMatches(undefined);
                setFilter(event.target.checked ? "" : query);
              }}
            />
            递归
          </label>
          {recursive && (
            <IconButton
              type="submit"
              controlSize="compact"
              icon={Search}
              label="开始搜索"
              disabled={!ready || !query.trim() || searching}
            />
          )}
          <IconButton
            type="button"
            controlSize="compact"
            icon={X}
            label="取消搜索"
            onClick={() => void cancelSearch()}
          />
        </form>
      )}
      {pickedNames.length > 0 && (
        <Toolbar label="已选文件" className="ssh-file-batch">
          <span role="status" className="ssh-file-batch-count">
            已选 {pickedNames.length} 项
          </span>
          {batch.controls}
          {queuedTransfers && (
            <Button
              variant="ghost"
              icon={Archive}
              controlSize="compact"
              disabled={!ready || busy || !singleArchiveTarget}
              onClick={() => setArchiveOpen({ name: pickedNames[0]! })}
            >
              归档
            </Button>
          )}
          <Button
            variant="danger"
            icon={Trash2}
            controlSize="compact"
            disabled={!ready || busy}
            onClick={onRemoveSelected}
          >
            删除
          </Button>
          <IconButton type="button" controlSize="compact" icon={X} label="清除选择" onClick={onClearSelection} />
        </Toolbar>
      )}
      {hasNotices && (
        <div className="ssh-files-notices">
          {retiredRemovalBusy && <p role="status">原目录已提交的删除正在结束，其余未提交条目已停止。</p>}
          {retiredRemovalNotice && (
            <div className="hu-row">
              <p role="status">{retiredRemovalNotice}</p>
              <IconButton
                icon={X}
                label="关闭原目录删除结果"
                controlSize="compact"
                onClick={() => setRetiredRemovalNotice(undefined)}
              />
            </div>
          )}
          {session.state === "disconnected" && <p role="status">原连接已断开</p>}
          {showFollowStatus && (
            <p className="muted">
              {!ready ? "文件会话不可用" : followStatus[shellDirectory?.state ?? "unsupported"]}
              {followNotice && <span role="status"> · {followNotice}</span>}
            </p>
          )}
          {!showFollowStatus && followNotice && <p role="status">{followNotice}</p>}
          {!desktop && currentDownloads.length > 0 && (
            <ul className="ssh-transfer-list" aria-label="浏览器文件下载">
              {currentDownloads.map(({ id, name, bytes, size, state, error }) => (
                <li key={id} className="hu-stack">
                  <strong>{name}</strong>
                  {(state === "downloading" || state === "saving" || state === "cancelling") && (
                    <progress
                      aria-label={`${name} 下载进度`}
                      max={Math.max(1, size)}
                      value={size === 0 && state === "saving" ? 1 : bytes}
                    />
                  )}
                  {state === "downloading" && (
                    <span>
                      {byteCount.format(bytes)} / {byteCount.format(size)} B
                    </span>
                  )}
                  {state === "selecting" && <span role="status">等待选择保存位置</span>}
                  {state === "preparing" && <span role="status">正在准备浏览器下载</span>}
                  {state === "saving" && <span role="status">正在保存到浏览器客户端</span>}
                  {state === "cancelling" && <span role="status">正在取消下载</span>}
                  {state === "done" && <span role="status">已保存文件</span>}
                  {state === "submitted" && <span role="status">已提交浏览器下载，可在下载列表查看进度</span>}
                  {state === "cancelled" && <span role="status">已取消下载</span>}
                  {state === "failed" && <span role="alert">{error}</span>}
                  {(state === "selecting" || state === "preparing" || state === "downloading") && (
                    <Button onClick={() => downloads.cancel(id)} aria-label={`取消下载 ${name}`}>
                      取消下载
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {busy ? (
            <div className="ssh-files-busy" role="status">
              <span>{t.files.working}</span>
              <Button onClick={cancelTransfer} data-testid="files-cancel">
                {t.files.cancelTransfer}
              </Button>
            </div>
          ) : null}
          {bookmarkMessage !== undefined && (
            <div role="alert" className="hu-overdue" data-testid="files-bookmark-error">
              {bookmarkMessage}
            </div>
          )}
          {!dialogOpen && error ? (
            <div role="alert" className="hu-overdue" data-testid="files-error">
              {error}
            </div>
          ) : null}
          {note ? (
            <div role="status" data-testid="files-note">
              {note}
            </div>
          ) : null}
        </div>
      )}
      {ready && preferences.showFileTree && (
        <FileDirectoryTree
          fileSessionId={fileSessionId}
          cwd={cwd}
          showDotFiles={preferences.showDotFiles}
          openPath={(path) => void navigate(path)}
        />
      )}
      <div id={listId} className="ssh-file-list">
        {connected && sftpUnavailable && <ScpDownloadPanel fileSessionId={fileSessionId} />}
        {sftpUnavailable ? null : matches && recursive ? (
          <section aria-label="文件名搜索结果" className="ssh-file-results">
            <p role="status">
              {hits.length} 项{matches.limited ? "，已达到搜索上限" : ""}
              {matches.skipped ? `，跳过 ${matches.skipped} 个目录` : ""}
            </p>
            <ul>
              {hits.map(({ folder, entry }) => (
                <li key={join(folder, entry.name)}>
                  <Button
                    variant="ghost"
                    type="button"
                    layout="item"
                    disabled={!ready}
                    onClick={() => {
                      setMatches(undefined);
                      void navigate(folder, entry.name);
                    }}
                  >
                    {join(folder, entry.name)}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : entries === null ? (
          <p role="status">…</p>
        ) : shown.length === 0 ? (
          <EmptyState title={t.files.empty} />
        ) : (
          <FileTable
            caption="远端目录项目"
            selection={fileSelection}
            entries={shown}
            disabled={!ready}
            current={located ?? null}
            onOpen={(entry) => void openEntry(entry)}
            compact={compact}
            fit={fit}
            menuActions={rowMenu}
            menuScope={JSON.stringify([fileSessionId, cwd])}
          />
        )}
      </div>
      {children}
    </section>
  );
}
