import "./notes-archive-records.css";
import { ContentButton } from "@huhu/ui/controls";
import { ARCHIVE_ROOT } from "@huhu/contracts";
import { Folder } from "lucide-react";
import { a } from "./archives/i18n.js";
import { tabFilePath, tabKey } from "./tabs/docTabs.js";
import { archiveRecordTab } from "./tabs/shellState.js";
import { ArchiveRecordView } from "./archives/ArchiveRecordView.js";
import type { useNotesTabNavigation } from "./useNotesTabNavigation.js";
import type { ArchiveNavigation } from "./archives/typeChange.js";
import type { DialogState } from "./NotesModule.js";

export { ArchivesHome } from "./archives/ArchivesHome.js";
export { ArchiveBrowser } from "./archives/ArchiveBrowser.js";

type Navigation = ReturnType<typeof useNotesTabNavigation>;
type BrowserTab = Exclude<NonNullable<Navigation["archiveTab"]>, { kind: "archives-home" }>;

export function archiveBrowserProps(
  archiveTab: BrowserTab,
  navigation: Navigation,
  archiveNavigation: ArchiveNavigation,
  setDialog: (next: DialogState) => void,
) {
  const typePath = `${ARCHIVE_ROOT}/${archiveTab.type}/`;
  return {
    navigation: archiveNavigation,
    typePath,
    activePath: archiveTab.kind === "archive-record" ? `${typePath}${archiveTab.name}/` : null,
    onOpenArchive: navigation.openArchive,
    onOpenHome: navigation.openArchivesHome,
    onArchiveRemoved: (removed: string) => {
      const gone = archiveRecordTab(archiveNavigation.vaultRef.current, removed);
      if (gone) archiveNavigation.dispatch({ type: "close", key: tabKey(gone) });
    },
    onBack: () => navigation.openArchiveType(typePath),
    record: renderNotesArchiveRecord(archiveTab, navigation, archiveNavigation, setDialog),
  };
}

function renderNotesArchiveRecord(
  archiveTab: BrowserTab,
  navigation: Navigation,
  archiveNavigation: ArchiveNavigation,
  setDialog: (next: DialogState) => void,
) {
  const {
    recordRoot,
    browseState,
    directory,
    rememberDirectory,
    openArchiveType,
    openArchive,
    openTarget,
    openNote,
    openAsMarkdown,
  } = navigation;
  const { dispatch, vaultRef, remapSelected } = archiveNavigation;
  return archiveTab.kind === "archive-record" ? (
    <>
      <div className="notes-archive-crumb-bar">
        <Folder size={13} aria-hidden />
        <ContentButton
          variant="link"
          data-testid="archive-open-markdown"
          onClick={() => openAsMarkdown(tabFilePath(archiveTab) ?? "")}
        >
          {a.openAsMarkdown}
        </ContentButton>
      </div>
      <ArchiveRecordView
        key={tabKey(archiveTab)}
        indexPath={tabFilePath(archiveTab) ?? ""}
        path={recordRoot}
        directory={{
          path: directory,
          expanded: browseState?.expanded ?? [],
          navigate: (path, expanded) => rememberDirectory(recordRoot, path, expanded),
          rename: (entry) =>
            setDialog({
              kind: "rename",
              note: {
                id: null,
                path: entry.path,
                title: entry.name,
                folder: entry.kind === "folder",
              },
            }),
          remove: (path) => setDialog({ kind: "delete", paths: [path] }),
          open: openNote,
        }}
        onOpenType={openArchiveType}
        onOpenFile={openTarget}
        onOpenFolder={(p) => {
          // 改名 / 移动：记录标签随之替换（旧名字的标签不留）；档案里的子文件夹仍按文件夹打开
          const next = archiveRecordTab(vaultRef.current, p);
          if (next && tabKey(next) !== tabKey(archiveTab)) {
            remapSelected(recordRoot.slice(0, -1), p.replace(/\/+$/, ""));
            openArchive(p);
          } else openTarget(p);
        }}
        onGone={() => {
          dispatch({ type: "close", key: tabKey(archiveTab) });
          openArchiveType(`${ARCHIVE_ROOT}/${archiveTab.type}/`);
        }}
      />
    </>
  ) : null;
}
