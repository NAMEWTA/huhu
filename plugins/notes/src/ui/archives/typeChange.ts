import { createContext, useContext } from "react";
import { useEngine } from "@huhu/workbench";
import { documentSessions } from "../documents/useDocumentSession.js";
import { tabKey } from "../tabs/docTabs.js";
import { archiveTypeTab, type ShellAction, type ShellState } from "../tabs/shellState.js";

export interface ArchiveNavigation {
  shell: ShellState;
  dispatch(action: ShellAction): void;
  vaultRef: { readonly current: string };
  holdOpenPaths<T>(from: string, move: () => Promise<T>): Promise<T>;
  remapSelected(from: string, to: string): void;
}

export const ArchiveNavigationContext = createContext<ArchiveNavigation | undefined>(undefined);

/** The normal prefix remap covers file and record tabs. A type tab itself has no file path. */
export function remapArchiveType(navigation: ArchiveNavigation, from: string, to: string) {
  const { shell, dispatch, remapSelected } = navigation;
  const { vaultId, tabs, activeKey } = shell.tabs;
  if (vaultId !== navigation.vaultRef.current || from === to) return;
  const oldType = archiveTypeTab(vaultId, from);
  const newType = archiveTypeTab(vaultId, to);
  if (!oldType || !newType) return;
  const oldKey = tabKey(oldType);
  const newKey = tabKey(newType);
  if (tabs.some((tab) => tabKey(tab) === oldKey)) {
    // The move holds the open paths until the receipt arrives, including during index refresh.
    const next = tabs.filter((tab) => tabKey(tab) !== newKey).map((tab) => (tabKey(tab) === oldKey ? newType : tab));
    dispatch({ type: "restore", vaultId, tabs: next, activeKey: activeKey === oldKey ? newKey : activeKey });
  }
  if (shell.sidebar.views.archives.expanded.includes(from)) {
    dispatch({ type: "sidebar", action: { type: "expand", context: "archives", path: from, open: false } });
    dispatch({ type: "sidebar", action: { type: "expand", context: "archives", path: to, open: true } });
  }
  remapSelected(from, to);
}

export function useArchiveChange() {
  const { vaultId } = useEngine();
  const navigation = useContext(ArchiveNavigationContext);
  if (!navigation) throw new Error("档案类型和记录视图必须在 ArchiveBrowser 内渲染");
  return async (path: string, save: () => Promise<{ path: string }>, onRecordMoved?: (path: string) => void) => {
    const from = path.replace(/\/+$/, "");
    await navigation.holdOpenPaths(from, async () => {
      if (!(await documentSessions.flushPaths(vaultId, [from]))) {
        throw new Error("目录下有文档未能保存，请先处理未保存的修改。");
      }
      if (navigation.vaultRef.current !== vaultId) return;
      const result = await save();
      if (navigation.vaultRef.current !== vaultId) return;
      if (onRecordMoved) return onRecordMoved(result.path);
      const to = result.path.replace(/\/+$/, "");
      remapArchiveType(navigation, from, to);
    });
  };
}
