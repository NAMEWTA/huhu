import {
  type ActionMenuEntry,
  type MenuCommandItem,
  type MenuAction,
  useContainingDialogActive,
  useCrossfadePaneActive,
} from "@huhu/ui";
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
import type { TextDraft } from "./RemoteTextEditor.js";
import { useFileBatch, type FileBatchSelection } from "./FileBatch.js";
import { browserDownloads } from "./client-file-download.js";
import { t } from "./i18n.js";
import { saveDevicePreferences, useDevicePreferences } from "./device-preferences.js";
import { shownFileEntries } from "./file-preferences.js";
import { recordDirectoryMove, type DirectoryHistory, type DirectoryMove } from "./file-history.js";
import { FilePanelView } from "./FilePanelView.js";
import { FilePanelDialogs } from "./FilePanelDialogs.js";
import { bridge, followStatus, join, type HostBridge, type Pending } from "./file-panel-contract.js";

/** SSH → 文件（SFTP）：浏览、文本预览、上传、下载、新建文件夹、重命名、删除；覆盖与删除都要先确认。 */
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

  const onRemoveSelected = () => {
    if (liveSelectionScope.current === selectionScope && ready && !busy)
      setRemoveSelected({ scope: selectionScope, names: [...pickedNames] });
  };
  const onClearSelection = () => {
    if (fileSelection.clear) fileSelection.clear();
    else if (fallbackCurrent()) setSelection(undefined);
  };
  const cancelTransfer = () => void call("ssh.sftp.cancel", {}).catch(() => undefined);
  const bookmarkMessage = canPreview && bookmarkNotice?.owner === directoryOwner ? bookmarkNotice.message : undefined;

  return (
    <FilePanelView
      session={session}
      title={title}
      compact={compact}
      fit={fit}
      batch={batch}
      cwd={cwd}
      ready={ready}
      connected={connected}
      history={history}
      up={up}
      navigate={navigate}
      load={load}
      listId={listId}
      setError={setError}
      showUploadDialog={showUploadDialog}
      showFolderDialog={showFolderDialog}
      searchButton={searchButton}
      searchOpen={searchOpen}
      cancelSearch={cancelSearch}
      setSearchOpen={setSearchOpen}
      directoryKey={directoryKey}
      canPreview={canPreview}
      setBookmarkNotice={setBookmarkNotice}
      moreEntries={moreEntries}
      sftpUnavailable={sftpUnavailable}
      recursive={recursive}
      find={find}
      query={query}
      setQuery={setQuery}
      setFilter={setFilter}
      setRecursive={setRecursive}
      setMatches={setMatches}
      searching={searching}
      pickedNames={pickedNames}
      queuedTransfers={queuedTransfers}
      busy={busy}
      singleArchiveTarget={singleArchiveTarget}
      setArchiveOpen={setArchiveOpen}
      onRemoveSelected={onRemoveSelected}
      onClearSelection={onClearSelection}
      hasNotices={hasNotices}
      retiredRemovalBusy={retiredRemovalBusy}
      retiredRemovalNotice={retiredRemovalNotice}
      setRetiredRemovalNotice={setRetiredRemovalNotice}
      showFollowStatus={showFollowStatus}
      shellDirectory={shellDirectory}
      followNotice={followNotice}
      desktop={desktop}
      currentDownloads={currentDownloads}
      downloads={downloads}
      cancelTransfer={cancelTransfer}
      bookmarkMessage={bookmarkMessage}
      dialogOpen={dialogOpen}
      error={error}
      note={note}
      preferences={preferences}
      fileSessionId={fileSessionId}
      matches={matches}
      hits={hits}
      entries={entries}
      shown={shown}
      fileSelection={fileSelection}
      located={located}
      openEntry={openEntry}
      rowMenu={rowMenu}
    >
      <FilePanelDialogs
        session={session}
        fileSessionId={fileSessionId}
        cwd={cwd}
        directoryKey={directoryKey}
        previewKey={previewKey}
        engine={engine}
        ready={ready}
        connected={connected}
        desktop={desktop}
        queuedTransfers={queuedTransfers}
        busy={busy}
        error={error}
        folderDialog={folderDialog}
        folder={folder}
        setFolder={setFolder}
        showFolderDialog={showFolderDialog}
        uploadDialog={uploadDialog}
        upFrom={upFrom}
        setUpFrom={setUpFrom}
        showUploadDialog={showUploadDialog}
        pending={pending}
        setPending={setPending}
        field={field}
        setField={setField}
        downloadForm={downloadForm}
        renameForm={renameForm}
        preview={preview}
        setPreview={setPreview}
        propertyPath={propertyPath}
        setPropertyPath={setPropertyPath}
        creating={creating}
        setCreating={setCreating}
        document={document}
        setDocument={setDocument}
        drafts={drafts}
        setDrafts={setDrafts}
        copyEntry={copyEntry}
        setCopyEntry={setCopyEntry}
        archiveOpen={archiveOpen}
        setArchiveOpen={setArchiveOpen}
        entries={entries}
        backendOpen={backendOpen}
        setBackendOpen={setBackendOpen}
        removeSelected={removeSelected}
        setRemoveSelected={setRemoveSelected}
        deleteSelected={deleteSelected}
        call={call}
        load={load}
        attempt={attempt}
        enqueue={enqueue}
      />
    </FilePanelView>
  );
}
