import {
  ActionMenuButton,
  type ActionMenuEntry,
  DialogPresence,
  IconButton,
  Button,
  Dialog,
  EmptyState,
  type MenuCommandItem,
  type MenuAction,
  useContainingDialogActive,
  useCrossfadePaneActive,
} from "@huhu/ui";
import { Archive, FolderPlus, Search, Trash2, Upload, X } from "lucide-react";
import { CapabilityError, useEngine } from "@huhu/workbench";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type {
  DirectoryFollowState,
  FileDirectory,
  FileDocument,
  FileEntry,
  FileSearch,
  FileSession,
  PreparedFileDirectory,
} from "../shared/files.js";
import type { TransferRequest } from "../shared/transfers.js";
import { SftpBookmarksMenu } from "./SftpBookmarksMenu.js";
import { FileTable } from "./FileTable.js";
import { RemoteFilePreviewDrawer } from "./RemoteFilePreviewDrawer.js";
import { RemoteTextEditor, type TextDraft } from "./RemoteTextEditor.js";
import { RemoteCopyDialog } from "./RemoteCopyDialog.js";
import { FilePropertiesDialog } from "./FilePropertiesDialog.js";
import { CreateFileEntryDialog } from "./CreateFileEntryDialog.js";
import { useFileBatch, type FileBatchSelection } from "./FileBatch.js";
import { ArchiveTools } from "./ArchiveTools.js";
import { FileAddressBar } from "./FileAddressBar.js";
import { FileBackendDialog } from "./FileBackendDialog.js";
import { Toolbar } from "./Toolbar.js";
import { parentDirectory } from "./file-address.js";
import { ScpDownloadPanel } from "./ScpDownloadPanel.js";
import { ClientFileUpload } from "./ClientFileUpload.js";
import { browserDownloads } from "./client-file-download.js";
import { t } from "./i18n.js";
import { saveDevicePreferences, useDevicePreferences } from "./device-preferences.js";
import { shownFileEntries } from "./file-preferences.js";
import { recordDirectoryMove, type DirectoryHistory, type DirectoryMove } from "./file-history.js";
import { FileDirectoryTree } from "./FileDirectoryTree.js";

type Pending =
  | { kind: "overwrite"; what: string; retry: () => Promise<void> }
  | { kind: "delete"; name: string; path: string }
  | { kind: "download"; name: string; remote: string }
  | { kind: "rename"; name: string; from: string };

interface HostBridge {
  pickOpenPath?(kind: "file"): Promise<string | null>;
  pickSavePath?(name: string): Promise<string | null>;
}
const bridge = (): HostBridge => (globalThis as { huhuHost?: HostBridge }).huhuHost ?? {};

const byteCount = new Intl.NumberFormat("zh-CN");
const join = (dir: string, name: string) => (dir.endsWith("/") ? `${dir}${name}` : `${dir}/${name}`);

/** SSH → 文件（SFTP）：浏览、文本预览、上传、下载、新建文件夹、重命名、删除；覆盖与删除都要先确认。 */
const followStatus = {
  unsupported: "此 Shell 没有可用的目录集成",
  busy: "Shell 正忙或输入状态不明确",
  fullscreen: "Shell 处于全屏应用",
  ready: "Shell 已确认空闲",
  ended: "原 Shell 已关闭",
};

export function FilesPanel({
  session,
  openStandalone,
  title = t.files.title,
  focus,
  followDirectory = false,
  compact = false,
  fit = false,
  onSftpReady,
  previewActive = true,
}: {
  session: FileSession;
  /** 把当前文件会话打开为独立文件视图；独立文件视图自身不提供。 */
  openStandalone?: { label: string; busy: boolean; disabled: boolean; run(): void } | undefined;
  title?: string | undefined;
  focus?: { path: string } | undefined;
  followDirectory?: boolean;
  compact?: boolean;
  /** 并排双栏：文件表按列宽自适应，不出现横向滚动。 */
  fit?: boolean;
  onSftpReady?: ((ready: boolean) => void) | undefined;
  /** The retained file panel can live in a DOM-mounted dock or in a native drawer. */
  previewActive?: boolean;
}) {
  const engine = useEngine();
  const desktop = Boolean(bridge().pickOpenPath);
  const downloads = browserDownloads(engine);
  const currentDownloads = useSyncExternalStore(downloads.subscribe, downloads.snapshot);
  const preferences = useDevicePreferences();
  const directoryKey = JSON.stringify([
    engine.connectionGeneration,
    engine.vaultId,
    session.connectionId,
    session.fileSessionId,
    session.hostId,
    session.host,
    session.port,
    session.user,
    session.state,
  ]);
  const directoryOwner = useMemo(() => ({ engine, key: directoryKey }), [engine, directoryKey]);
  const [publishedDirectory, setDirectory] = useState<{
    owner: typeof directoryOwner;
    directory: FileDirectory;
  } | null>(null);
  const directory = publishedDirectory?.owner === directoryOwner ? publishedDirectory.directory : null;
  const cwd = directory?.path ?? "";
  const entries = directory?.entries ?? null;
  const [error, setError] = useState<string | null>(null);
  const [bookmarkNotice, setDeviceBookmarkNotice] = useState<{ owner: typeof directoryOwner; message: string } | null>(
    null,
  );
  const setBookmarkNotice = useCallback(
    (message: string | null) =>
      setDeviceBookmarkNotice((previous) =>
        message === null
          ? previous?.owner === directoryOwner
            ? null
            : previous
          : previous?.owner === directoryOwner && previous.message === message
            ? previous
            : { owner: directoryOwner, message },
      ),
    [directoryOwner],
  );
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [document, setDocument] = useState<FileDocument>();
  const [drafts, setDrafts] = useState<ReadonlyMap<string, TextDraft>>(() => new Map());
  const [copyEntry, setCopyEntry] = useState<{ name: string; path: string }>();
  const [propertyPath, setPropertyPath] = useState<string>();
  const [creating, setCreating] = useState<{ kind: "file" | "link"; directory: string }>();
  const [folder, setFolder] = useState("");
  const [folderDialog, showFolderDialog] = useState(false);
  const [uploadDialog, showUploadDialog] = useState(false);
  const [selection, setSelection] = useState<{ owner: typeof directoryOwner; path: string; names: string[] }>();
  type RemovalScope = { owner: typeof directoryOwner; path: string; ready: boolean };
  type RemovalIntent = { scope: RemovalScope; names: string[] };
  const [removalIntent, setRemoveSelected] = useState<RemovalIntent>();
  const removalRuns = useRef(new Set<RemovalIntent>());
  const [removals, setRemovals] = useState<ReadonlySet<RemovalIntent>>(() => new Set());
  const [retiredRemovalNotice, setRetiredRemovalNotice] = useState<string>();
  const [upFrom, setUpFrom] = useState("");
  const [field, setField] = useState("");
  const [ordinaryBusy, setBusy] = useState(false);
  const [history, setHistory] = useState<DirectoryHistory<string>>({ back: [], forward: [] });
  const [searchOpen, setSearchOpen] = useState(false);
  const [recursive, setRecursive] = useState(true);
  const [archiveOpen, setArchiveOpen] = useState<{ name?: string }>();
  const [backendOpen, setBackendOpen] = useState(false);
  const listId = useId();
  const downloadForm = useId();
  const renameForm = useId();
  const searchButton = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<FileSearch>();
  const [located, setLocated] = useState<string>();
  const [sftpUnavailable, setSftpUnavailable] = useState(false);
  const [observed, setObserved] = useState<{ shellId: string | undefined; state: DirectoryFollowState }>();
  const [followNotice, setFollowNotice] = useState("");
  const lastShellCwd = useRef<string>(undefined);
  const followedShell = useRef<string>(undefined);
  const mayFollowFile = useRef(false);
  const request = useRef<AbortController>(null);
  const initialDirectory = useRef(preferences.initialRemoteDirectory);
  const connected = session.state === "ready";
  const ready = connected && !sftpUnavailable;
  // A return to the same path may restore that session's selection, but a
  // departed directory visit must never restore an unsubmitted confirmation.
  const selectionScope = useMemo<RemovalScope>(
    () => ({ owner: directoryOwner, path: cwd, ready }),
    [directoryOwner, cwd, ready],
  );
  const liveSelectionScope = useRef<RemovalScope | null>(null);
  useLayoutEffect(() => {
    liveSelectionScope.current = selectionScope;
    return () => {
      if (liveSelectionScope.current === selectionScope) liveSelectionScope.current = null;
    };
  }, [selectionScope]);
  const removeSelected = removalIntent?.scope === selectionScope ? removalIntent : undefined;
  const removalBusy = [...removals].some((intent) => intent.scope === selectionScope);
  const retiredRemovalBusy = [...removals].some((intent) => intent.scope !== selectionScope);
  const busy = ordinaryBusy || removalBusy;
  const paneActive = useCrossfadePaneActive();
  const dialogActive = useContainingDialogActive();
  const canPreview = ready && previewActive && paneActive && dialogActive;
  const previewKey = JSON.stringify([directoryKey, cwd, canPreview]);
  const previewOwner = useMemo(() => ({ directoryOwner, key: previewKey }), [directoryOwner, previewKey]);
  const previewSerial = useRef(0);
  const [requestedPreview, setPreview] = useState<{
    owner: typeof previewOwner;
    serial: number;
    name: string;
    path: string;
  } | null>(null);
  const preview = canPreview && requestedPreview?.owner === previewOwner ? requestedPreview : null;
  useEffect(() => {
    onSftpReady?.(ready && entries !== null);
  }, [onSftpReady, ready, entries]);
  const { shellId } = session;
  const activeShellId = useRef(shellId);
  activeShellId.current = shellId;
  // 附属文件会话可以改绑观察的 Shell：只采用当前 Shell 的目录状态，改绑后重新开始跟随。
  const shellDirectory = observed && observed.shellId === shellId ? observed.state : undefined;
  const canFollow = followDirectory && !!shellId && !!(globalThis as { huhuHost?: HostBridge }).huhuHost;
  useLayoutEffect(() => {
    mayFollowFile.current = canFollow && ready && preferences.followFileDirectory;
    return () => {
      mayFollowFile.current = false;
    };
  }, [canFollow, ready, preferences.followFileDirectory]);
  const shown = useMemo(
    () => shownFileEntries(entries ?? [], filter, { showDotFiles: preferences.showDotFiles }),
    [entries, filter, preferences.showDotFiles],
  );
  const hits =
    matches?.hits.filter(
      ({ entry, folder }) =>
        preferences.showDotFiles ||
        (!entry.name.startsWith(".") &&
          !folder.split("/").some((part) => part.startsWith(".") && part !== "." && part !== "..")),
    ) ?? [];
  const batch = useFileBatch("remote", cwd, shown, !ready);
  const hasFallbackSelection =
    !batch.selection && selection?.owner === directoryOwner && selection.path === cwd && selection.names.length > 0;
  // Build the membership only once a fallback selection actually exists. The
  // first unselected view never scans the entire directory for this purpose.
  const shownSelectionNames = useMemo(
    () =>
      hasFallbackSelection
        ? new Set(shown.filter(({ type }) => type === "dir" || type === "file").map(({ name }) => name))
        : undefined,
    [hasFallbackSelection, shown],
  );
  const selectedNames =
    hasFallbackSelection && shownSelectionNames ? selection!.names.filter((name) => shownSelectionNames.has(name)) : [];
  const fallbackCurrent = () => liveSelectionScope.current === selectionScope;
  const fileSelection =
    batch.selection ??
    ({
      names: selectedNames,
      disabled: !ready || busy,
      toggle: (name: string) => {
        if (!fallbackCurrent() || !selectionScope.ready) return;
        setSelection({
          owner: directoryOwner,
          path: cwd,
          names: selectedNames.includes(name)
            ? selectedNames.filter((item) => item !== name)
            : [...selectedNames, name],
        });
      },
      setAll: (names: string[]) => {
        if (fallbackCurrent() && selectionScope.ready) setSelection({ owner: directoryOwner, path: cwd, names });
      },
      clear: () => {
        if (fallbackCurrent()) setSelection(undefined);
      },
    } satisfies FileBatchSelection);
  const pickedNames = fileSelection.names;
  const { fileSessionId } = session;

  const call = useCallback(
    <T,>(cap: string, input: Record<string, unknown>) =>
      engine.call<T>(cap, { fileSessionId, ...input }, { write: true }),
    [engine, fileSessionId],
  );
  const queuedTransfers = !!bridge().pickOpenPath || !!bridge().pickSavePath;
  const load = useCallback(
    async (dir: string, reverse?: DirectoryFollowState) => {
      if (!connected) return undefined;
      request.current?.abort();
      const active = new AbortController();
      request.current = active;
      setError(null);
      try {
        const opts = { write: true, signal: active.signal };
        const expectedShellId = activeShellId.current;
        const prepared =
          reverse?.state === "ready"
            ? await engine.call<PreparedFileDirectory>(
                "ssh.fileSessions.prepareDirectory",
                {
                  fileSessionId,
                  path: dir,
                  revision: reverse.revision,
                  ...(expectedShellId && { shellId: expectedShellId }),
                },
                opts,
              )
            : undefined;
        const r = prepared ?? (await engine.call<FileDirectory>("ssh.sftp.list", { fileSessionId, path: dir }, opts));
        if (active.signal.aborted) return undefined;
        let followResult: "applied" | "skipped" | "unknown" = prepared && !prepared.skipped ? "applied" : "skipped";
        if (reverse) {
          if (prepared?.follow && mayFollowFile.current && activeShellId.current === expectedShellId) {
            try {
              const result = await engine.call<{ applied: boolean }>(
                "ssh.fileSessions.commitDirectory",
                { fileSessionId, follow: prepared.follow },
                opts,
              );
              followResult = result.applied ? "applied" : "skipped";
            } catch {
              followResult = "unknown";
            }
          } else if (prepared?.follow) followResult = "skipped";
        }
        if (active.signal.aborted) return undefined;
        setSftpUnavailable(false);
        setDirectory({ owner: directoryOwner, directory: r });
        if (reverse) {
          setFollowNotice(
            {
              applied: "",
              skipped: "文件夹已打开。本次已跳过 Shell 同步。",
              unknown: "文件夹已打开。无法确认 Shell 是否已同步。",
            }[followResult],
          );
        }
        return r.path;
      } catch (e) {
        if (!active.signal.aborted) {
          if (e instanceof CapabilityError && e.details?.reason === "sftp-unavailable") setSftpUnavailable(true);
          setError(e instanceof Error ? e.message : String(e));
        }
        return undefined;
      } finally {
        if (request.current === active) request.current = null;
      }
    },
    [engine, fileSessionId, connected, directoryOwner],
  );
  useLayoutEffect(() => () => request.current?.abort(), [directoryOwner]);
  useEffect(() => {
    void load(initialDirectory.current);
    return () => request.current?.abort();
  }, [load]);
  useEffect(() => {
    if (!focus) return;
    const index = focus.path.lastIndexOf("/");
    void load(focus.path.slice(0, index) || "/").then((dir) => {
      if (dir !== undefined) {
        setFilter("");
        setLocated(focus.path.slice(index + 1));
      }
    });
  }, [load, focus]);

  useEffect(() => {
    if (!canFollow || !ready || (!preferences.followShellDirectory && !preferences.followFileDirectory)) return;
    const active = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function readDirectory() {
      try {
        const next = await engine.call<DirectoryFollowState>(
          "ssh.fileSessions.directory",
          { fileSessionId },
          { signal: active.signal },
        );
        if (!active.signal.aborted) setObserved({ shellId, state: next });
      } catch {
        if (!active.signal.aborted) setObserved(undefined);
      } finally {
        if (!active.signal.aborted) timer = setTimeout(() => void readDirectory(), 500);
      }
    }
    void readDirectory();
    return () => {
      active.abort();
      clearTimeout(timer);
    };
  }, [
    canFollow,
    ready,
    preferences.followShellDirectory,
    preferences.followFileDirectory,
    fileSessionId,
    shellId,
    engine,
  ]);

  useEffect(() => {
    if (followedShell.current !== shellId) {
      followedShell.current = shellId;
      lastShellCwd.current = undefined;
    }
    if (!canFollow || !ready || !preferences.followShellDirectory) {
      lastShellCwd.current = undefined;
      return;
    }
    const dir = shellDirectory?.cwd;
    if (
      !dir ||
      lastShellCwd.current === dir ||
      request.current ||
      busy ||
      searching ||
      pending ||
      document ||
      preview ||
      propertyPath ||
      creating ||
      copyEntry
    )
      return;
    lastShellCwd.current = dir;
    if (dir !== cwd) void load(dir);
  }, [
    canFollow,
    ready,
    shellId,
    preferences.followShellDirectory,
    shellDirectory,
    cwd,
    load,
    busy,
    searching,
    pending,
    document,
    preview,
    propertyPath,
    creating,
    copyEntry,
  ]);

  const reverseNavigation = () =>
    canFollow && preferences.followFileDirectory
      ? (shellDirectory ?? { state: "unsupported" as const, revision: 0 })
      : undefined;

  async function navigate(dir: string, name?: string, direction: DirectoryMove = "open"): Promise<boolean> {
    setFollowNotice("");
    setPreview(null);
    const next = await load(dir, reverseNavigation());
    if (next === undefined) return false;
    if (cwd && (next !== cwd || direction !== "open"))
      setHistory((current) => recordDirectoryMove(current, cwd, direction));
    setFilter("");
    setLocated(name);
    return true;
  }

  async function find() {
    if (!ready || searching || !query.trim()) return;
    setSearching(true);
    setMatches(undefined);
    setError(null);
    try {
      setMatches(
        await engine.call<FileSearch>(
          "ssh.fileSessions.search",
          { fileSessionId, path: cwd, query: query.trim() },
          { write: true },
        ),
      );
    } catch (error) {
      if (error instanceof Error && !error.message.includes("已取消")) setError(error.message);
    } finally {
      setSearching(false);
    }
  }

  async function cancelSearch() {
    if (searching)
      await engine.call("ssh.fileSessions.cancelSearch", { fileSessionId }, { write: true }).catch(() => undefined);
    setSearchOpen(false);
    setQuery("");
    setFilter("");
    setMatches(undefined);
    queueMicrotask(() => searchButton.current?.focus());
  }

  /** 执行一个可能因“已存在”而需要确认覆盖的操作。 */
  async function attempt(what: string, run: (overwrite: boolean) => Promise<unknown>, after?: () => void) {
    setError(null);
    setNote(null);
    setBusy(true);
    const go = async (overwrite: boolean): Promise<void> => {
      setBusy(true);
      try {
        const r = await run(overwrite);
        setPending(null);
        setNote(
          r && typeof r === "object" && "size" in r ? t.files.transferred((r as { size: number }).size) : t.files.done,
        );
        after?.();
        await load(cwd);
      } catch (e) {
        if (e instanceof CapabilityError && e.code === "NAME_CONFLICT" && !overwrite)
          setPending({ kind: "overwrite", what, retry: () => go(true) });
        else setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    };
    await go(false);
  }

  async function enqueue(input: TransferRequest, after?: () => void): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await engine.call("ssh.transfers.start", input, { write: true });
      setNote("已加入传输中心");
      after?.();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const openEntry = (e: FileEntry) => {
    if (!ready || !entries?.includes(e)) return;
    if (e.type === "dir") return void navigate(join(cwd, e.name));
    setError(null);
    if (canPreview)
      setPreview({ owner: previewOwner, serial: ++previewSerial.current, name: e.name, path: join(cwd, e.name) });
  };
  async function editEntry(e: FileEntry) {
    setError(null);
    try {
      setDocument(
        await engine.call<FileDocument>("ssh.fileSessions.document.open", { fileSessionId, path: join(cwd, e.name) }),
      );
    } catch (error) {
      if (error instanceof Error) setError(error.message);
    }
  }
  const up = cwd.split("/").slice(0, -1).join("/") || "/";

  async function deleteSelected(intent: RemovalIntent) {
    if (liveSelectionScope.current !== intent.scope || !intent.scope.ready || removalRuns.current.has(intent)) return;
    const picked = new Set(pickedNames);
    if (intent.names.some((name) => !picked.has(name))) {
      setRemoveSelected((current) => (current === intent ? undefined : current));
      setError("文件选择已变化，请重新确认。");
      return;
    }
    removalRuns.current.add(intent);
    setRemovals(new Set(removalRuns.current));
    setError(null);
    setRetiredRemovalNotice(undefined);
    const failures: string[] = [];
    let completed = 0;
    const publishRetired = () =>
      setRetiredRemovalNotice(
        `原目录删除请求已结束：完成 ${completed - failures.length} 项，失败 ${failures.length} 项，未提交 ${intent.names.length - completed} 项。请在原目录核对。`,
      );
    try {
      for (const name of intent.names) {
        // An accepted operation settles normally. Only still-unsubmitted
        // names stop when the actual displayed directory or session changes.
        if (liveSelectionScope.current !== intent.scope) break;
        try {
          await call("ssh.sftp.delete", { path: join(intent.scope.path, name) });
        } catch (cause) {
          failures.push(`${name} · ${cause instanceof Error ? cause.message : String(cause)}`);
        }
        completed++;
      }
      if (liveSelectionScope.current !== intent.scope) {
        publishRetired();
        return;
      }
      setRemoveSelected((current) => (current === intent ? undefined : current));
      setSelection((current) =>
        current?.owner === intent.scope.owner && current.path === intent.scope.path ? undefined : current,
      );
      await load(intent.scope.path);
      if (liveSelectionScope.current !== intent.scope) {
        publishRetired();
        return;
      }
      if (failures.length) setError(failures.join("\n"));
      else setNote(`已删除 ${completed} 项`);
    } finally {
      removalRuns.current.delete(intent);
      setRemovals(new Set(removalRuns.current));
    }
  }

  function downloadEntry(entry: FileEntry) {
    if (!desktop) {
      void downloads.start(session, join(cwd, entry.name), entry.name, entry.size).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "浏览器下载失败。");
      });
      return;
    }
    const directory = queuedTransfers ? preferences.downloadDirectory : "";
    const separator = /^[A-Za-z]:/u.test(directory) ? "\\" : "/";
    setField(
      directory && entry.name !== "." && entry.name !== ".." && !/[\\/]/u.test(entry.name)
        ? directory.replace(/[\\/]+$/u, "") + separator + entry.name
        : "",
    );
    setPending({ kind: "download", name: entry.name, remote: join(cwd, entry.name) });
  }

  function rowMenu(entry: FileEntry): readonly MenuCommandItem[] {
    const path = join(cwd, entry.name);
    const file = entry.type === "file";
    // Handoff actions preserve the existing dialog/editor's own initial focus.
    const handoff = (item: MenuAction): MenuAction => ({ ...item, resolveNextFocus: () => null });
    const fileActions: MenuAction[] = [
      handoff({ id: "edit", label: "编辑", run: () => void editEntry(entry), disabled: !ready }),
      {
        ...(desktop ? { resolveNextFocus: () => null } : {}),
        id: "download",
        label: t.files.download,
        run: () => downloadEntry(entry),
        disabled: !ready,
      },
      ...(queuedTransfers
        ? [
            handoff({
              id: "copy",
              label: "跨 SSH 复制",
              disabled: !ready,
              run: () => {
                setError(null);
                setCopyEntry({ name: entry.name, path });
              },
            }),
          ]
        : []),
    ];
    return [
      ...(file ? [{ id: "file", label: "打开与传输", items: fileActions }] : []),
      {
        id: "metadata",
        label: "文件操作",
        items: [
          handoff({ id: "properties", label: "属性", run: () => setPropertyPath(path), disabled: !ready }),
          handoff({
            id: "rename",
            label: t.files.rename,
            disabled: !ready,
            run: () => {
              setField(entry.name);
              setPending({ kind: "rename", name: entry.name, from: path });
            },
          }),
        ],
      },
      {
        id: "remove",
        label: "删除操作",
        items: [
          handoff({
            id: "delete",
            label: t.files.delete,
            tone: "danger",
            disabled: !ready,
            run: () => setPending({ kind: "delete", name: entry.name, path }),
          }),
        ],
      },
    ];
  }

  // 目录跟随的两个方向各有设备偏好：只开一个方向时菜单显示混合态，点击后两个方向一起打开，再点一起关闭。
  const followState =
    preferences.followShellDirectory && preferences.followFileDirectory
      ? true
      : preferences.followShellDirectory || preferences.followFileDirectory
        ? ("mixed" as const)
        : false;
  const moreEntries: ActionMenuEntry[] = [
    { label: "新建文件", disabled: !ready || !cwd, run: () => setCreating({ kind: "file", directory: cwd }) },
    { label: "新建符号链接", disabled: !ready || !cwd, run: () => setCreating({ kind: "link", directory: cwd }) },
    { label: "回到登录目录", disabled: !ready, run: () => void navigate("") },
    "separator",
    {
      label: "显示隐藏文件",
      checked: preferences.showDotFiles,
      run: () => saveDevicePreferences({ showDotFiles: !preferences.showDotFiles }),
    },
    {
      label: "终端与目录跟随",
      checked: followState,
      disabled: !canFollow,
      ...(canFollow && shellDirectory?.state === "unsupported" && { title: followStatus.unsupported }),
      run: () =>
        saveDevicePreferences({
          followShellDirectory: followState !== true,
          followFileDirectory: followState !== true,
        }),
    },
    ...(queuedTransfers || (desktop && session.source !== "external")
      ? ([
          "separator",
          // 能力探测在归档弹层里报告不支持的原因，入口只随连接可用。
          ...(queuedTransfers
            ? [{ label: "远端 ZIP 归档…", disabled: !connected, run: () => setArchiveOpen({}) }]
            : []),
          ...(desktop && session.source !== "external"
            ? [{ label: "文件后端与权限…", disabled: !connected, run: () => setBackendOpen(true) }]
            : []),
        ] as ActionMenuEntry[])
      : []),
    ...(openStandalone
      ? ([
          {
            label: openStandalone.label,
            disabled: openStandalone.disabled || openStandalone.busy,
            run: openStandalone.run,
          },
        ] satisfies ActionMenuEntry[])
      : []),
  ];
  if (openStandalone) moreEntries.splice(moreEntries.length - 1, 0, "separator");
  const dialogOpen = Boolean(pending || folderDialog || uploadDialog || removeSelected || archiveOpen || backendOpen);
  const chosen = pickedNames.length === 1 ? entries?.find(({ name }) => name === pickedNames[0]) : undefined;
  const singleArchiveTarget =
    chosen?.type === "dir" || (chosen?.type === "file" && chosen.name.toLowerCase().endsWith(".zip"));
  // 默认态不被动提示「没有目录集成」：该说明放在更多菜单「终端与目录跟随」的 title；用户主动打开了文件→Shell 方向，或 Shell 有可报告的状态时才显示。
  const showFollowStatus =
    canFollow &&
    (preferences.followFileDirectory ||
      (preferences.followShellDirectory &&
        ready &&
        shellDirectory !== undefined &&
        shellDirectory.state !== "unsupported"));
  const hasNotices =
    retiredRemovalBusy ||
    !!retiredRemovalNotice ||
    busy ||
    Boolean(note) ||
    Boolean(followNotice) ||
    session.state === "disconnected" ||
    (!desktop && currentDownloads.length > 0) ||
    showFollowStatus ||
    (canPreview && bookmarkNotice?.owner === directoryOwner) ||
    (!dialogOpen && Boolean(error));

  const folderControls = (
    <form
      className="ssh-files-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        void attempt(
          folder.trim(),
          () => call("ssh.sftp.mkdir", { path: join(cwd, folder.trim()) }),
          () => {
            setFolder("");
            showFolderDialog(false);
          },
        );
      }}
    >
      <input
        className="hu-input"
        aria-label={t.files.folderName}
        data-testid="files-folder"
        placeholder={t.files.folderName}
        value={folder}
        autoFocus
        onChange={(ev) => setFolder(ev.target.value)}
      />
      <Button type="submit" variant="primary" disabled={!ready || !folder.trim() || folder.includes("/") || busy}>
        {t.files.newFolder}
      </Button>
    </form>
  );
  const uploadControls = desktop ? (
    <form
      className="ssh-files-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        const name = upFrom.split(/[\\/]/).pop() ?? "";
        if (queuedTransfers) {
          void enqueue(
            {
              source: { kind: "local", path: upFrom.trim() },
              target: { kind: "remote", path: join(cwd, name), fileSessionId },
            },
            () => {
              setUpFrom("");
              showUploadDialog(false);
            },
          );
          return;
        }
        void attempt(
          name,
          (o) => call("ssh.sftp.upload", { localPath: upFrom.trim(), remotePath: join(cwd, name), overwrite: o }),
          () => setUpFrom(""),
        );
      }}
    >
      <input
        className="hu-input"
        aria-label={t.files.uploadFrom}
        data-testid="files-upload-from"
        placeholder={t.files.uploadFrom}
        value={upFrom}
        onChange={(ev) => setUpFrom(ev.target.value)}
      />
      {bridge().pickOpenPath ? (
        <Button
          type="button"
          onClick={() =>
            void bridge()
              .pickOpenPath?.("file")
              .then((p) => {
                if (p) setUpFrom(p);
              })
          }
        >
          {t.files.choose}
        </Button>
      ) : null}
      <Button type="submit" variant="primary" disabled={!ready || !upFrom.trim() || busy} data-testid="files-upload-go">
        {t.files.uploadTo}
      </Button>
    </form>
  ) : ready && cwd.startsWith("/") ? (
    <ClientFileUpload
      session={session}
      directory={cwd}
      onUploaded={async () => {
        await load(cwd);
      }}
    />
  ) : null;

  const closePending = () => {
    if (!busy) setPending(null);
  };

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
            onClick={() => {
              if (liveSelectionScope.current === selectionScope && ready && !busy)
                setRemoveSelected({ scope: selectionScope, names: [...pickedNames] });
            }}
          >
            删除
          </Button>
          <IconButton
            type="button"
            controlSize="compact"
            icon={X}
            label="清除选择"
            onClick={() => {
              if (fileSelection.clear) fileSelection.clear();
              else if (fallbackCurrent()) setSelection(undefined);
            }}
          />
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
              <Button
                onClick={() => void call("ssh.sftp.cancel", {}).catch(() => undefined)}
                data-testid="files-cancel"
              >
                {t.files.cancelTransfer}
              </Button>
            </div>
          ) : null}
          {canPreview && bookmarkNotice?.owner === directoryOwner && (
            <div role="alert" className="hu-overdue" data-testid="files-bookmark-error">
              {bookmarkNotice.message}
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
      <DialogPresence key={previewKey}>
        {(presentation) =>
          preview && (
            <RemoteFilePreviewDrawer
              key={preview.serial}
              engine={engine}
              fileSessionId={fileSessionId}
              path={preview.path}
              name={preview.name}
              presentation={presentation}
              onClose={() => setPreview(null)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          propertyPath && (
            <FilePropertiesDialog
              presentation={presentation}
              session={session}
              path={propertyPath}
              onClose={() => setPropertyPath(undefined)}
              onSaved={() => void load(cwd)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          creating && (
            <CreateFileEntryDialog
              presentation={presentation}
              session={session}
              {...creating}
              onClose={() => setCreating(undefined)}
              onSaved={() => {
                setCreating(undefined);
                void load(cwd);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["overwrite", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "overwrite" ? (
            <Dialog
              {...presentation}
              title={t.files.overwrite(pending.what)}
              testId="files-overwrite"
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button onClick={closePending} data-testid="files-overwrite-no">
                    {t.files.cancel}
                  </Button>
                  <Button variant="danger" onClick={() => void pending.retry()} data-testid="files-overwrite-yes">
                    {t.files.overwriteYes}
                  </Button>
                </>
              }
            >
              <p>{t.files.overwrite(pending.what)}</p>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["delete", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "delete" ? (
            <Dialog
              {...presentation}
              title={t.files.confirmDelete(pending.name)}
              testId="files-delete-dialog"
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button onClick={closePending}>{t.files.cancel}</Button>
                  <Button
                    variant="danger"
                    onClick={() => void attempt(pending.name, () => call("ssh.sftp.delete", { path: pending.path }))}
                    data-testid="files-delete-yes"
                  >
                    {t.files.delete}
                  </Button>
                </>
              }
            >
              <p>{pending.name}</p>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["download", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "download" ? (
            <Dialog
              {...presentation}
              title={`${t.files.download} ${pending.name}`}
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button type="button" onClick={closePending}>
                    {t.files.cancel}
                  </Button>
                  <Button
                    type="submit"
                    form={downloadForm}
                    variant="primary"
                    disabled={!field.trim() || busy}
                    data-testid="files-download-go"
                  >
                    {t.files.download}
                  </Button>
                </>
              }
            >
              <form
                id={downloadForm}
                className="ssh-files-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const p = pending;
                  if (queuedTransfers) {
                    void enqueue(
                      {
                        source: { kind: "remote", path: p.remote, fileSessionId },
                        target: { kind: "local", path: field.trim() },
                      },
                      () => setPending(null),
                    );
                    return;
                  }
                  void attempt(
                    p.name,
                    (o) => call("ssh.sftp.download", { remotePath: p.remote, localPath: field.trim(), overwrite: o }),
                    () => setPending(null),
                  );
                }}
              >
                <input
                  className="hu-input"
                  aria-label={t.files.saveTo}
                  data-testid="files-save-to"
                  value={field}
                  onChange={(ev) => setField(ev.target.value)}
                  placeholder="/…/"
                />
                {bridge().pickSavePath ? (
                  <Button
                    type="button"
                    onClick={() =>
                      void bridge()
                        .pickSavePath?.(pending.name)
                        .then((p) => {
                          if (p) setField(p);
                        })
                    }
                  >
                    {t.files.choose}
                  </Button>
                ) : null}
              </form>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["rename", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "rename" ? (
            <Dialog
              {...presentation}
              title={`${t.files.rename} ${pending.name}`}
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button type="button" onClick={closePending}>
                    {t.files.cancel}
                  </Button>
                  <Button
                    type="submit"
                    form={renameForm}
                    variant="primary"
                    disabled={!field.trim() || field.includes("/") || busy}
                    data-testid="files-rename-go"
                  >
                    {t.files.rename}
                  </Button>
                </>
              }
            >
              <form
                id={renameForm}
                className="ssh-files-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const p = pending;
                  void attempt(
                    field.trim(),
                    (o) => call("ssh.sftp.rename", { from: p.from, to: join(cwd, field.trim()), overwrite: o }),
                    () => setPending(null),
                  );
                }}
              >
                <input
                  className="hu-input"
                  aria-label={t.files.newName}
                  data-testid="files-rename-to"
                  value={field}
                  autoFocus
                  onChange={(ev) => setField(ev.target.value)}
                />
              </form>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          document && (
            <RemoteTextEditor
              presentation={presentation}
              key={document.path}
              initial={document}
              session={session}
              restored={drafts.get(document.path)}
              onClose={() => setDocument(undefined)}
              onDraft={(draft) => setDrafts((current) => new Map(current).set(document.path, draft))}
              onSaved={() => {
                setDrafts((current) => {
                  const next = new Map(current);
                  next.delete(document.path);
                  return next;
                });
                void load(cwd);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          copyEntry && (
            <RemoteCopyDialog
              presentation={presentation}
              source={session}
              name={copyEntry.name}
              error={error}
              onClose={() => setCopyEntry(undefined)}
              onCopy={(to, path) =>
                enqueue({
                  source: { kind: "remote", fileSessionId, path: copyEntry.path },
                  target: { kind: "remote", fileSessionId: to, path },
                })
              }
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          folderDialog && (
            <Dialog {...presentation} title={t.files.newFolder} error={error} onClose={() => showFolderDialog(false)}>
              {folderControls}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          uploadDialog && (
            <Dialog {...presentation} title="上传文件" error={error} onClose={() => showUploadDialog(false)}>
              {uploadControls}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          archiveOpen &&
          queuedTransfers && (
            <ArchiveTools
              presentation={presentation}
              side="remote"
              directory={cwd}
              entries={entries ?? []}
              id={fileSessionId}
              ready={connected}
              refresh={() => void load(cwd)}
              initial={archiveOpen.name}
              onClose={() => setArchiveOpen(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["backend", fileSessionId, connected])}>
        {(presentation) =>
          backendOpen &&
          connected &&
          session.source !== "external" &&
          bridge().pickOpenPath && (
            <FileBackendDialog
              presentation={presentation}
              key={fileSessionId}
              session={session}
              onClose={() => setBackendOpen(false)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["selection", directoryKey, cwd, ready])}>
        {(presentation) =>
          ready &&
          removeSelected && (
            <Dialog
              {...presentation}
              title={`删除 ${removeSelected.names.length} 项？`}
              onClose={() => {
                if (!busy) setRemoveSelected((current) => (current === removeSelected ? undefined : current));
              }}
              actions={
                <>
                  <Button
                    disabled={busy}
                    autoFocus
                    onClick={() => setRemoveSelected((current) => (current === removeSelected ? undefined : current))}
                  >
                    取消
                  </Button>
                  <Button variant="danger" loading={busy} onClick={() => void deleteSelected(removeSelected)}>
                    删除所选
                  </Button>
                </>
              }
            >
              <ul>
                {removeSelected.names.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </Dialog>
          )
        }
      </DialogPresence>
    </section>
  );
}
