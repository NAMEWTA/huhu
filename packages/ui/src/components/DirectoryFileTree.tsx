import { useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import { FileTree } from "./FileTree.js";
import { createFileTreeDirectories, type FileTreeEntry, type LoadFileTreePage } from "./file-tree-directory.js";
import { Button } from "./ui.js";

const EMPTY_ENTRIES: readonly FileTreeEntry[] = [];

/** 外层用来源标识作为 key，浏览状态可留在各来源的调用方。 */
export function DirectoryFileTree({
  label,
  entriesRoot,
  expanded,
  selected,
  onExpanded,
  onSelect,
  onOpenDirectory,
  refresh,
  loadPage,
  showEntry,
}: {
  label: string;
  entriesRoot?: string;
  expanded: ReadonlySet<string>;
  selected?: string | null | undefined;
  onExpanded(paths: ReadonlySet<string>): void;
  onSelect?: (path: string) => void;
  onOpenDirectory?: (path: string) => void;
  refresh?: number;
  loadPage: LoadFileTreePage;
  showEntry?: (entry: FileTreeEntry) => boolean;
}) {
  const [directories] = useState(createFileTreeDirectories);
  const snapshot = useSyncExternalStore(directories.subscribe, directories.getSnapshot, directories.getSnapshot);
  const visible = useMemo(() => {
    const paths = new Set<string>();
    if (entriesRoot && !expanded.has("")) return paths;
    paths.add("");
    // 仅列举实际出现的子目录。打开深层文件时，从已加载的最近祖先继续。
    for (const directory of paths) {
      for (const entry of snapshot.get(directory)?.page?.entries ?? EMPTY_ENTRIES) {
        if (entry.kind === "directory" && expanded.has(entry.path) && (!showEntry || showEntry(entry))) paths.add(entry.path);
      }
    }
    return paths;
  }, [entriesRoot, expanded, showEntry, snapshot]);
  useEffect(() => () => directories.abort(), [directories]);
  useEffect(() => {
    for (const path of visible) void directories.read(path, loadPage, "open");
  }, [directories, loadPage, visible]);
  const refreshVisible = useEffectEvent(() => {
    for (const path of visible) {
      if (directories.getSnapshot().has(path)) void directories.read(path, loadPage, "refresh");
    }
  });
  useEffect(() => {
    if (refresh) refreshVisible();
  }, [refresh]);

  const treeEntries = useMemo(() => {
    const entries: FileTreeEntry[] = entriesRoot ? [{ path: entriesRoot, kind: "directory" }] : [];
    for (const path of visible) {
      for (const entry of snapshot.get(path)?.page?.entries ?? EMPTY_ENTRIES) {
        if (showEntry && !showEntry(entry)) continue;
        entries.push(entriesRoot ? { ...entry, path: `${entriesRoot}/${entry.path}`, title: entry.path } : entry);
      }
    }
    return entries;
  }, [entriesRoot, showEntry, snapshot, visible]);
  const treeOpen = useMemo(() => (entriesRoot ? new Set([...expanded].map((path) => (path ? `${entriesRoot}/${path}` : entriesRoot))) : expanded), [entriesRoot, expanded]);
  const fromTree = (path: string) => (entriesRoot ? path.slice(entriesRoot.length + 1) : path);
  const treeSelected = entriesRoot ? (selected ? `${entriesRoot}/${selected}` : entriesRoot) : selected;

  return (
    <div className="hu-directory-file-tree">
      <FileTree
        label={label}
        entries={treeEntries}
        selected={treeSelected}
        expanded={treeOpen}
        onToggle={(entryPath, open) => {
          const path = fromTree(entryPath);
          const next = new Set(expanded);
          if (open) next.add(path);
          else next.delete(path);
          onExpanded(next);
        }}
        onSelect={(path) => onSelect?.(fromTree(path))}
      />
      {[...visible].map((directory) => {
        const view = snapshot.get(directory);
        const name = directory.split("/").at(-1) || entriesRoot || "当前目录";
        const page = view?.page;
        const noVisibleEntries = page && !page.nextCursor && !page.truncated && !page.entries.some((entry) => !showEntry || showEntry(entry));
        const details = [
          view?.pending ? "正在读取目录…" : undefined,
          page?.truncated ? "远端结果已截断，目录内容未完整显示。" : undefined,
          noVisibleEntries ? ((page.empty ?? page.entries.length === 0) ? "空目录" : "没有可见的条目") : undefined,
        ].filter(Boolean);
        if (!onOpenDirectory && !details.length && !view?.error && !page?.nextCursor) return null;
        return (
          <div className="hu-file-tree-directory-status" key={directory}>
            {details.length ? (
              <small role="status">
                {name} · {details.join(" · ")}
              </small>
            ) : null}
            {view?.error ? (
              <small role="alert">
                {name} · {view.error}
              </small>
            ) : null}
            {onOpenDirectory && (
              <Button variant="ghost" onClick={() => onOpenDirectory(directory)}>
                打开 {name}
              </Button>
            )}
            {page?.nextCursor ? (
              <Button variant="ghost" disabled={view?.pending} onClick={() => void directories.read(directory, loadPage, "more")}>
                加载 {name} 的下一页
              </Button>
            ) : view?.error ? (
              <Button variant="ghost" onClick={() => void directories.read(directory, loadPage, "refresh")}>
                重试 {name}
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
