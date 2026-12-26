import { NewTabIconLink } from "@huhu/ui/controls";
import { ActionMenuButton, DialogPresence, Button, EmptyState, IconButton, PageHead } from "@huhu/ui";
import {
  ArrowLeftRight,
  Archive,
  Bookmark,
  ExternalLink,
  FolderOpen,
  X,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Search,
} from "lucide-react";
import { host, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useMemo, useRef, useState } from "react";
import { sshFileWindowUrl } from "../shared/file-window.js";
import type { FileDirectory, FileSession } from "../shared/files.js";
import { FilesPanel } from "./FilesPanel.js";
import { FileTable } from "./FileTable.js";
import { TransferCenter } from "./TransferCenter.js";
import { FileBatchProvider, useFileBatch } from "./FileBatch.js";
import { ArchiveTools } from "./ArchiveTools.js";
import { Toolbar } from "./Toolbar.js";
import { useDevicePreferences } from "./device-preferences.js";
import { shownFileEntries } from "./file-preferences.js";
import { recordDirectoryMove, type DirectoryHistory, type DirectoryMove } from "./file-history.js";
import "./files.css";

interface LocalBridge {
  pickOpenPath?(kind: "directory"): Promise<string | null>;
}

function localPicker() {
  return (globalThis as { huhuHost?: LocalBridge }).huhuHost?.pickOpenPath;
}

function source(session: FileSession) {
  return `${session.user}@${session.host.includes(":") ? `[${session.host}]` : session.host}:${session.port}`;
}

export function AttachedFiles({
  hostId,
  shellId,
  onOpen,
  title,
  followDirectory = false,
  onSession,
  onSftpReady,
  compact = false,
  previewActive = true,
}: {
  hostId: string;
  shellId?: string | null;
  onOpen: (session: FileSession) => void | Promise<void>;
  title?: string;
  followDirectory?: boolean;
  onSession?: (session: FileSession) => void;
  onSftpReady?: (ready: boolean) => void;
  compact?: boolean;
  previewActive?: boolean;
}) {
  const engine = useEngine();
  const [session, setSession] = useState<FileSession>();
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const [binding, setBinding] = useState(false);
  // 文件会话随组件（即连接代次）存活：活动分栏的 Shell 只经 ref 交给打开请求，切换分栏不会关闭或重建会话。
  const observedShell = useRef(shellId);
  observedShell.current = shellId;
  const bindQueue = useRef(Promise.resolve());
  const boundShell = useRef<{ id: string; shellId: string | undefined }>(undefined);
  useEffect(() => {
    let closed = false;
    let id: string | undefined;
    const close = (fileSessionId: string) =>
      void engine
        .call("ssh.fileSessions.close", { fileSessionId, attached: true }, { write: true })
        .catch(() => undefined);
    const shell = observedShell.current;
    void engine
      .call<FileSession>(
        "ssh.fileSessions.open",
        { hostId, ...(shell ? { shellId: shell } : {}), attached: true },
        { write: true },
      )
      .then(
        (value) => {
          if (closed) close(value.fileSessionId);
          else {
            id = value.fileSessionId;
            boundShell.current = { id, shellId: value.shellId };
            setSession(value);
          }
        },
        (error: unknown) => {
          if (!closed && error instanceof Error) setError(error.message);
        },
      );
    return () => {
      closed = true;
      if (id) close(id);
    };
  }, [engine, hostId]);

  // 活动分栏改变时只更新目录跟随观察的 Shell。
  const sessionId = session?.fileSessionId;
  useEffect(() => {
    if (!host() || !followDirectory || !sessionId || !shellId) return;
    let stale = false;
    setBinding(true);
    bindQueue.current = bindQueue.current
      .then(async () => {
        const origin = boundShell.current;
        if (stale || origin?.id !== sessionId || origin.shellId === shellId) return;
        const next = await engine.call<FileSession>(
          "ssh.fileSessions.bindShell",
          { fileSessionId: sessionId, shellId },
          { write: true },
        );
        if (boundShell.current === origin) origin.shellId = next.shellId;
        setSession((current) =>
          current?.fileSessionId === next.fileSessionId ? { ...current, shellId: next.shellId } : current,
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (!stale) setBinding(false);
      });
    return () => {
      stale = true;
    };
  }, [engine, followDirectory, sessionId, shellId]);

  useEngineEvents((event) => {
    if (
      event.type === "ssh.connectionChanged" &&
      "hostId" in event.payload &&
      event.payload.hostId === hostId &&
      "state" in event.payload &&
      event.payload.state === "disconnected"
    ) {
      setSession((current) => current && { ...current, state: "disconnected" });
    }
  });

  useEffect(() => {
    if (session) onSession?.(session);
  }, [session, onSession]);

  async function openIndependent() {
    if (!session || opening) return;
    setOpening(true);
    setError("");
    try {
      await onOpen(
        await engine.call<FileSession>(
          "ssh.fileSessions.open",
          { fromFileSessionId: session.fileSessionId },
          { write: true },
        ),
      );
    } catch (error) {
      if (error instanceof Error) setError(error.message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="ssh-attached-files" data-compact={compact || undefined}>
      {error && <p role="alert">{error}</p>}
      {session ? (
        <FilesPanel
          key={session.fileSessionId}
          session={session}
          title={title}
          compact={compact}
          previewActive={previewActive}
          onSftpReady={onSftpReady}
          followDirectory={followDirectory && !binding && session.shellId === shellId}
          openStandalone={{
            label: compact ? "在新页签打开独立文件视图" : "打开独立双栏",
            busy: opening,
            disabled: session.state !== "ready",
            run: () => void openIndependent(),
          }}
        />
      ) : (
        !error && <p role="status">正在绑定文件会话…</p>
      )}
    </div>
  );
}

function LocalFiles({ id }: { id: string }) {
  const engine = useEngine();
  const preferences = useDevicePreferences();
  const [parts, setParts] = useState<string[]>([]);
  const [where, setWhere] = useState<FileDirectory>();
  const [history, setHistory] = useState<DirectoryHistory<string[]>>({ back: [], forward: [] });
  const [bookmarks, setBookmarks] = useState<{ path: string; parts: string[] }[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [archive, setArchive] = useState(false);
  const picker = localPicker();
  const shown = useMemo(
    () => shownFileEntries(where?.entries ?? [], filter, { showDotFiles: preferences.showDotFiles }),
    [where?.entries, filter, preferences.showDotFiles],
  );
  const batch = useFileBatch("local", where?.path ?? "", shown, loading);
  async function navigate(next: string[], root?: string, direction: DirectoryMove = "open") {
    setLoading(true);
    setError("");
    try {
      const directory = await engine.call<FileDirectory>("ssh.fileSessions.localList", {
        fileSessionId: id,
        parts: next,
        ...(root ? { root } : {}),
      });
      setWhere(directory);
      setParts(next);
      setFilter("");
      if (root) {
        setBookmarks([]);
        setHistory({ back: [], forward: [] });
      } else if (where && (where.path !== directory.path || direction !== "open")) {
        setHistory((current) => recordDirectoryMove(current, parts, direction));
      }
    } catch (error) {
      if (error instanceof Error) setError(error.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <section aria-label="本机文件" className="ssh-files" {...batch.drop}>
      <h2 className="ssh-files-title">本机文件</h2>
      {picker ? (
        <>
          <div className="ssh-address">
            <div className="ssh-address-history" role="group" aria-label="本机目录导航">
              <IconButton
                controlSize="compact"
                icon={ArrowLeft}
                label="后退本机目录"
                disabled={loading || history.back.length === 0}
                onClick={() => void navigate(history.back.at(-1)!, undefined, "back")}
              />
              <IconButton
                controlSize="compact"
                icon={ArrowRight}
                label="前进本机目录"
                disabled={loading || history.forward.length === 0}
                onClick={() => void navigate(history.forward.at(-1)!, undefined, "forward")}
              />
              <IconButton
                controlSize="compact"
                icon={ArrowUp}
                label="返回上级"
                disabled={loading || parts.length === 0}
                onClick={() => void navigate(parts.slice(0, -1))}
              />
            </div>
            <code className="ssh-local-path" title={where?.path}>
              {where?.path ?? "未选择本机目录"}
            </code>
            <IconButton
              controlSize="compact"
              icon={FolderOpen}
              label="选择本机目录"
              disabled={loading}
              onClick={() =>
                void picker("directory")
                  .then((root) => {
                    if (root) return navigate([], root);
                  })
                  .catch(() => setError("无法打开本机目录选择器"))
              }
            />
          </div>
          <Toolbar label="本机文件操作">
            <label className="ssh-file-search ssh-local-filter">
              <Search size={14} aria-hidden />
              <input
                type="search"
                aria-label="筛选本机目录"
                placeholder="筛选本机目录"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
            <ActionMenuButton
              label="本机书签"
              icon={Bookmark}
              disabled={!where}
              entries={[
                {
                  label:
                    where && bookmarks.some(({ path }) => path === where.path)
                      ? "删除当前目录书签"
                      : "添加当前目录书签",
                  run: () =>
                    where &&
                    setBookmarks(
                      bookmarks.some(({ path }) => path === where.path)
                        ? bookmarks.filter(({ path }) => path !== where.path)
                        : [...bookmarks, { path: where.path, parts }],
                    ),
                },
                ...(bookmarks.length
                  ? ([
                      "separator",
                      ...bookmarks.map(({ path, parts }) => ({ label: path, run: () => void navigate(parts) })),
                    ] as const)
                  : []),
              ]}
            />
            <IconButton
              controlSize="compact"
              icon={Archive}
              label="本机 ZIP 归档"
              disabled={!where}
              onClick={() => setArchive(true)}
            />
          </Toolbar>
          {error && <p role="alert">{error}</p>}
          {batch.controls}
          <div className="ssh-file-list">
            {where && (
              <FileTable
                caption="本机目录项目"
                menuScope={where.path}
                entries={shown}
                selection={batch.selection}
                disabled={loading}
                compact
                onOpen={(entry) => {
                  if (entry.type === "dir") void navigate([...parts, entry.name]);
                }}
              />
            )}
          </div>
          <DialogPresence>
            {(presentation) =>
              archive && (
                <ArchiveTools
                  presentation={presentation}
                  side="local"
                  directory={where?.path ?? ""}
                  entries={where?.entries ?? []}
                  id={id}
                  ready
                  refresh={() => void navigate(parts)}
                  onClose={() => setArchive(false)}
                />
              )
            }
          </DialogPresence>
        </>
      ) : (
        <p>系统目录选取可在桌面应用中使用。</p>
      )}
    </section>
  );
}

export function SshFileWindow({ id }: { id: string }) {
  return (
    <div className="ssh-file-window">
      <FileWorkspace active selectedId={id} seed={null} />
    </div>
  );
}

export function FileWorkspace({
  active,
  selectedId,
  seed,
  onClose,
  focus,
}: {
  active: boolean;
  selectedId: string;
  seed: FileSession | null;
  onClose?: () => void;
  focus?: { id: string; path: string } | undefined;
}) {
  const engine = useEngine();
  const { remoteOnLeft } = useDevicePreferences();
  const qc = useQueryClient();
  const sessions = useCapability<FileSession[]>("ssh.fileSessions.list", {});
  const [error, setError] = useState("");
  const [reverse, setReverse] = useState(false);
  const [transfers, showTransfers] = useState(false);
  const [location, setLocation] = useState<{ id: string; path: string }>();
  const current =
    sessions.data?.find(({ fileSessionId }) => fileSessionId === selectedId) ??
    (seed?.fileSessionId === selectedId && !sessions.isFetchedAfterMount ? seed : undefined);
  const refresh = () => qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
  useEffect(() => {
    if (active) void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
  }, [active, qc, engine.vaultId, selectedId, seed]);
  useEngineEvents((event) => {
    if (
      event.type === "ssh.connectionChanged" ||
      (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "ssh-external-file-session")
    )
      void refresh();
  });

  async function close() {
    setError("");
    try {
      await engine.call("ssh.fileSessions.close", { fileSessionId: selectedId }, { write: true });
      await refresh();
      onClose?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const path = focus?.id === selectedId ? focus : location?.id === selectedId ? location : undefined;
  const remoteFirst = reverse ? !remoteOnLeft : remoteOnLeft;
  const panes =
    current && current.source !== "external"
      ? [
          <LocalFiles key="local" id={selectedId} />,
          <FilesPanel key="remote" session={current} focus={path} previewActive={active} fit />,
        ]
      : [];
  if (remoteFirst) panes.reverse();
  return (
    <section className="ssh-independent-view" aria-label="独立文件视图" data-testid="ssh-file-workspace">
      <PageHead
        title={current ? `文件 · ${current.name}` : "独立文件视图"}
        actions={!onClose && <Button onClick={() => showTransfers(!transfers)}>传输中心</Button>}
      />
      {(error || sessions.error) && <p role="alert">{error || sessions.error?.message}</p>}
      {transfers && (
        <TransferCenter
          onOrigin={(item) => {
            setLocation({ id: item.fileSessionId, path: item.transferPath });
            showTransfers(false);
            void refresh();
          }}
        />
      )}
      {!transfers && !current && !sessions.isPending && <EmptyState title="原文件会话已结束" />}
      {current && (
        <section
          hidden={transfers}
          data-file-session-id={selectedId}
          data-connection-id={current.connectionId}
          data-testid="ssh-independent-files"
          aria-label={current.name}
        >
          <header className="ssh-file-session">
            <h3 className="ssh-file-session-title">{current.name}</h3>
            <code>{source(current)}</code>
            <span role="status">{current.state === "ready" ? "原连接在线" : "原连接已断开，远端操作已停用"}</span>
            {current.shellId && (
              <span className="muted">
                来源 Shell <code>{current.shellId}</code>
              </span>
            )}
            <div className="ssh-file-session-actions" data-control-hit-box="">
              {panes.length > 0 && (
                <IconButton
                  controlSize="compact"
                  icon={ArrowLeftRight}
                  label="交换左右位置"
                  onClick={() => setReverse(!reverse)}
                />
              )}
              {onClose && !host() && (
                <NewTabIconLink
                  href={sshFileWindowUrl(window.location.href, { vaultId: engine.vaultId, fileSessionId: selectedId })}
                  icon={ExternalLink}
                  controlSize="compact"
                  label="在浏览器新标签页打开"
                />
              )}
              <IconButton
                controlSize="compact"
                icon={X}
                label={current.source === "external" ? "关闭外部文件会话" : "关闭独立文件视图"}
                onClick={() => void close()}
              />
            </div>
          </header>
          {panes.length > 0 &&
            (localPicker() ? (
              <FileBatchProvider session={current}>{panes}</FileBatchProvider>
            ) : (
              <div className="ssh-file-columns">{panes}</div>
            ))}
        </section>
      )}
    </section>
  );
}
