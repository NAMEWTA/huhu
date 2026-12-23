import { ARCHIVE_ROOT, type DocTab } from "@huhu/contracts";
import { FileIcon, IconButton, TabStrip as SharedTabStrip } from "@huhu/ui";
import { Archive, Folder, Plus } from "lucide-react";
import { a } from "../archives/i18n.js";
import { documentSessions } from "../documents/useDocumentSession.js";
import { tabFilePath, tabKey } from "./docTabs.js";

interface TabStripProps {
  idBase: string;
  tabs: readonly DocTab[];
  activeKey: string | null;
  onFocus(key: string): void;
  onCloseMany(keys: readonly string[]): void;
  onCopyPath(path: string): void;
  onRevealPath(path: string): void;
  onNew: (() => void) | undefined;
}

function tabLabel(tab: DocTab): { label: string; title: string } {
  switch (tab.kind) {
    case "file": {
      const label = (tab.path.split("/").at(-1) ?? tab.path).replace(/\.md$/i, "");
      return { label, title: tab.path };
    }
    case "archives-home":
      return { label: a.homeTitle, title: `${ARCHIVE_ROOT}/` };
    case "archive-type":
      return { label: tab.type, title: `${ARCHIVE_ROOT}/${tab.type}/` };
    case "archive-record":
      return { label: tab.name, title: tabFilePath(tab) ?? tab.name };
  }
}

export function TabStrip({
  idBase,
  tabs,
  activeKey,
  onFocus,
  onCloseMany,
  onCopyPath,
  onRevealPath,
  onNew,
}: TabStripProps) {
  const byKey = new Map(tabs.map((tab) => [tabKey(tab), tab]));
  return (
    <SharedTabStrip
      idBase={idBase}
      label="打开的文档"
      testId="document-tabs"
      tabTestId="document-tab"
      tabs={tabs.map((tab) => ({
        id: tabKey(tab),
        ...tabLabel(tab),
        kind: tab.kind,
        icon:
          tab.kind === "file" ? (
            <FileIcon name={tab.path} size={14} />
          ) : tab.kind === "archives-home" ? (
            <Archive size={14} aria-hidden />
          ) : (
            <Folder size={14} aria-hidden />
          ),
      }))}
      activeId={activeKey}
      onActivate={onFocus}
      onClose={onCloseMany}
      closeImpact={async ({ id }) => {
        const tab = byKey.get(id);
        const path = tab && tabFilePath(tab);
        if (!tab || !path) return;
        const session = documentSessions.get(tab.vaultId, path);
        await session?.drainEditors();
        if (session?.getSnapshot().hasUnsaved) {
          return "有未保存的更改，关闭时会尝试保存或保留草稿";
        }
      }}
      extraActions={({ id, title }) => {
        const tab = byKey.get(id);
        const path = tab && tabFilePath(tab);
        return [
          {
            label: "复制路径",
            disabled: !title,
            run: () => {
              if (title) onCopyPath(title);
            },
          },
          {
            label: "在文件树中显示",
            disabled: !path,
            run: () => {
              if (path) onRevealPath(path);
            },
          },
        ];
      }}
      actions={<IconButton icon={Plus} label="在新标签新建笔记" disabled={!onNew} onClick={onNew} />}
    />
  );
}
