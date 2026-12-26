import { ActionMenuButton, DialogPresence, IconButton } from "@huhu/ui";
import { Archive, Bookmark, FolderOpen, ArrowLeft, ArrowRight, ArrowUp, Search } from "lucide-react";
import { useEngine } from "@huhu/workbench";
import { useMemo, useState } from "react";
import type { FileDirectory } from "../shared/files.js";
import { FileTable } from "./FileTable.js";
import { useFileBatch } from "./FileBatch.js";
import { ArchiveTools } from "./ArchiveTools.js";
import { Toolbar } from "./Toolbar.js";
import { useDevicePreferences } from "./device-preferences.js";
import { shownFileEntries } from "./file-preferences.js";
import { recordDirectoryMove, type DirectoryHistory, type DirectoryMove } from "./file-history.js";

interface LocalBridge {
  pickOpenPath?(kind: "directory"): Promise<string | null>;
}

export function localPicker() {
  return (globalThis as { huhuHost?: LocalBridge }).huhuHost?.pickOpenPath;
}

export function LocalFiles({ id }: { id: string }) {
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
