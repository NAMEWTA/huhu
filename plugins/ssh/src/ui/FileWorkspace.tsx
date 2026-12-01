import { Button, EmptyState, PageHead } from "@huhu/ui";
import { host, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useState } from "react";
import { sshFileWindowUrl } from "../shared/file-window.js";
import type { FileDirectory, FileSession } from "../shared/files.js";
import { FilesPanel } from "./FilesPanel.js";
import { FileTable } from "./FileTable.js";
import { TransferCenter } from "./TransferCenter.js";
import { FileBatchProvider, useFileBatch } from "./FileBatch.js";
import { ArchiveTools } from "./ArchiveTools.js";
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
}: {
  hostId: string;
  shellId?: string | null;
  onOpen: (session: FileSession) => void | Promise<void>;
  title?: string;
  followDirectory?: boolean;
  onSession?: (session: FileSession) => void;
  onSftpReady?: (ready: boolean) => void;
  compact?: boolean;
}) {
  const engine = useEngine();
  const [session, setSession] = useState<FileSession>();
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let closed = false;
    let id: string | undefined;
    const close = (fileSessionId: string) => void engine.call("ssh.fileSessions.close", { fileSessionId, attached: true }, { write: true }).catch(() => undefined);
    void engine.call<FileSession>("ssh.fileSessions.open", { hostId, ...(shellId ? { shellId } : {}), attached: true }, { write: true }).then(
      (value) => {
        if (closed) close(value.fileSessionId);
        else {
          id = value.fileSessionId;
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
  }, [engine, hostId, shellId]);

  useEngineEvents((event) => {
    if (event.type === "ssh.connectionChanged" && "hostId" in event.payload && event.payload.hostId === hostId && "state" in event.payload && event.payload.state === "disconnected") {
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
      await onOpen(await engine.call<FileSession>("ssh.fileSessions.open", { fromFileSessionId: session.fileSessionId }, { write: true }));
    } catch (error) {
      if (error instanceof Error) setError(error.message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className={compact ? "ssh-attached-files" : undefined}>
      {error && <p role="alert">{error}</p>}
      {session ? (
        <FilesPanel
          key={session.fileSessionId}
          session={session}
          title={title}
          search
          compact={compact}
          onSftpReady={onSftpReady}
          followDirectory={followDirectory}
          toolbar={
            <Button loading={opening} disabled={session.state !== "ready"} onClick={() => void openIndependent()}>
              {compact ? "在新页签打开独立文件视图" : "打开独立双栏"}
            </Button>
          }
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
  const picker = localPicker();
  const shown = shownFileEntries(where?.entries ?? [], filter, preferences);
  const batch = useFileBatch("local", where?.path ?? "", shown, loading);
  async function navigate(next: string[], root?: string, direction: DirectoryMove = "open") {
    setLoading(true);
    setError("");
    try {
      const directory = await engine.call<FileDirectory>("ssh.fileSessions.localList", { fileSessionId: id, parts: next, ...(root ? { root } : {}) });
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
    <section aria-label="本机文件" {...batch.drop}>
      <h2>本机文件</h2>
      {batch.controls}
      {picker && <ArchiveTools side="local" directory={where?.path ?? ""} entries={where?.entries ?? []} id={id} ready refresh={() => void navigate(parts)} />}
      {picker ? (
        <>
          <div className="ssh-workspace-controls">
            <Button
              disabled={loading}
              onClick={() =>
                void picker("directory")
                  .then((root) => {
                    if (root) return navigate([], root);
                  })
                  .catch(() => setError("无法打开本机目录选择器"))
              }
            >
              选择本机目录
            </Button>
            <Button disabled={loading || history.back.length === 0} onClick={() => void navigate(history.back.at(-1)!, undefined, "back")}>
              返回目录
            </Button>
            <Button disabled={loading || history.forward.length === 0} onClick={() => void navigate(history.forward.at(-1)!, undefined, "forward")}>
              前进目录
            </Button>
            <Button disabled={loading || parts.length === 0} onClick={() => void navigate(parts.slice(0, -1))}>
              返回上级
            </Button>
            {where && (
              <Button disabled={loading || bookmarks.some(({ path }) => path === where.path)} onClick={() => setBookmarks([...bookmarks, { path: where.path, parts }])}>
                收藏本机目录
              </Button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {where && (
            <>
              <p>
                <code>{where.path}</code>
              </p>
              <label>
                筛选本机目录 <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} />
              </label>
              {bookmarks.length > 0 && (
                <div className="ssh-workspace-controls" aria-label="本机书签">
                  {bookmarks.map(({ path, parts }) => (
                    <Button disabled={loading} key={path} onClick={() => void navigate(parts)}>
                      {path}
                    </Button>
                  ))}
                </div>
              )}
              <FileTable
                caption="本机目录项目"
                entries={shown}
                selection={batch.selection}
                disabled={loading}
                onOpen={(entry) => {
                  if (entry.type === "dir") void navigate([...parts, entry.name]);
                }}
              />
            </>
          )}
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

export function FileWorkspace({ active, selectedId, seed, onClose, focus }: { active: boolean; selectedId: string; seed: FileSession | null; onClose?: () => void; focus?: { id: string; path: string } | undefined }) {
  const engine = useEngine();
  const { remoteOnLeft } = useDevicePreferences();
  const qc = useQueryClient();
  const sessions = useCapability<FileSession[]>("ssh.fileSessions.list", {});
  const [error, setError] = useState("");
  const [reverse, setReverse] = useState(false);
  const [transfers, showTransfers] = useState(false);
  const [location, setLocation] = useState<{ id: string; path: string }>();
  const current = sessions.data?.find(({ fileSessionId }) => fileSessionId === selectedId) ?? (seed?.fileSessionId === selectedId && !sessions.isFetchedAfterMount ? seed : undefined);
  const refresh = () => qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
  useEffect(() => {
    if (active) void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
  }, [active, qc, engine.vaultId, selectedId, seed]);
  useEngineEvents((event) => {
    if (event.type === "ssh.connectionChanged" || (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "ssh-external-file-session")) void refresh();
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
  const panes = current && current.source !== "external" ? [<LocalFiles key="local" id={selectedId} />, <FilesPanel key="remote" session={current} focus={path} />] : [];
  if (remoteFirst) panes.reverse();
  return (
    <section className="ssh-independent-view" aria-label="独立文件视图" data-testid="ssh-file-workspace">
      <PageHead title={current ? `文件 · ${current.name}` : "独立文件视图"} actions={!onClose && <Button onClick={() => showTransfers(!transfers)}>传输中心</Button>} />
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
        <section hidden={transfers} data-file-session-id={selectedId} data-connection-id={current.connectionId} data-testid="ssh-independent-files" aria-label={current.name}>
          <p>
            <code>{source(current)}</code> · <span role="status">{current.state === "ready" ? "原连接在线" : "原连接已断开，远端操作已停用"}</span>
          </p>
          {current.shellId && (
            <p>
              来源 Shell <code>{current.shellId}</code>
            </p>
          )}
          <div className="ssh-workspace-controls">
            {panes.length > 0 && <Button onClick={() => setReverse(!reverse)}>交换左右位置</Button>}
            {onClose && !host() && (
              <a href={sshFileWindowUrl(window.location.href, { vaultId: engine.vaultId, fileSessionId: selectedId })} target="_blank" rel="noopener noreferrer">
                在浏览器新标签页打开
              </a>
            )}
            <Button onClick={() => void close()}>{current.source === "external" ? "关闭外部文件会话" : "关闭独立文件视图"}</Button>
          </div>
          {panes.length > 0 && (localPicker() ? <FileBatchProvider session={current}>{panes}</FileBatchProvider> : <div className="ssh-file-columns">{panes}</div>)}
        </section>
      )}
    </section>
  );
}
