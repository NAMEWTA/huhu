import type { ArchiveTypeDto } from "@huhu/contracts";
import { useCapability, type EngineClient } from "@huhu/workbench";
import { useEffect, useEffectEvent, type Dispatch, type RefObject } from "react";
import { hasDesktopWikiDraft } from "../documents/useDocumentSession.js";
import type { useNotesExplorerLists, useNotesExplorerSearch } from "../NotesModuleExplorer.js";
import { activeTab } from "./docTabs.js";
import { saveTabs, type ShellAction, type ShellState } from "./shellState.js";

export function isTabProjectionActive(query: { isPaused: boolean; isEnabled: boolean }) {
  return !query.isPaused && query.isEnabled !== false;
}

/** 只有当前主体的文件投影能恢复浏览器标签，待核准的标签仍参与保存。 */
export function useNotesTabRestore(
  engine: EngineClient,
  shell: ShellState,
  dispatch: Dispatch<ShellAction>,
  every: ReturnType<typeof useNotesExplorerLists>["every"],
  search: ReturnType<typeof useNotesExplorerSearch>,
  pathsBeingMoved: RefObject<Set<string[]>>,
) {
  const { vaultId } = engine;
  const { indexEntries, fileRefs } = search;
  const aliveKey = isTabProjectionActive(every) && isTabProjectionActive(indexEntries) ? search.aliveKey : null;
  const waitingFor = shell.pending?.waitingFor;
  // 空类型可能没有任何可供文件索引推导目录的文件。
  const needsTypes = !!shell.pending?.saved.tabs.some((item) => item.kind === "archive-type");
  const types = useCapability<ArchiveTypeDto[]>(
    "archives.types.list",
    {},
    {
      enabled: needsTypes && (waitingFor === "types" || aliveKey !== null),
    },
  );
  const typePaths =
    needsTypes && isTabProjectionActive(types) && !types.isFetching && !types.isError ? types.data : undefined;

  // 普通文件列表不包含暂时不可读的 Wiki。只为当前编辑中的原稿保留会话，正文另按路径复核。
  const keepWikiDraft = useEffectEvent((alive: Set<string>) => {
    const tab = activeTab(shell.tabs);
    if (tab?.kind === "file" && tab.vaultId === vaultId && hasDesktopWikiDraft(engine, tab.path)) alive.add(tab.path);
  });
  useEffect(() => {
    if (aliveKey === null) return;
    const alive = new Set(aliveKey ? aliveKey.split("\n") : []);
    keepWikiDraft(alive);
    // 索引可能先看到旧路径消失。保留正在移动的标签，直到操作回执把它们重定位。
    for (const held of pathsBeingMoved.current) for (const path of held) alive.add(path);
    dispatch({ type: "prune", alive });
  }, [aliveKey, dispatch, pathsBeingMoved]);
  useEffect(() => {
    if (!waitingFor || aliveKey === null || !every.data || (waitingFor === "types" && !typePaths)) return;
    // 用原始路径逐项匹配。索引里有 Markdown 文件名不能替代 notes.list 的正文授权。
    const files = new Set(every.data.map((note) => note.path));
    for (const file of fileRefs) files.add(file.path);
    const archives = typePaths && new Set(typePaths.map((type) => type.path));
    dispatch({ type: "admit", vaultId, files, archives });
  }, [waitingFor, aliveKey, every.data, fileRefs, typePaths, vaultId, dispatch]);

  const persisted = shell.pending?.saved ?? shell.tabs;
  useEffect(() => saveTabs(engine, persisted), [engine, persisted]);
  // 仅首次恢复旧附件地址需要等待新投影。只剩类型待核准时，后台刷新不能重订并重播地址。
  return waitingFor === "files" ? aliveKey !== null : search.listsReady;
}
