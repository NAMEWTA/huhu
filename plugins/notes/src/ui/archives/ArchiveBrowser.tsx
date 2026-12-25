import { EmptyState } from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { FileText } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { a } from "./i18n.js";
import { folderName } from "./route.js";
import { ArchiveNavigationContext, type ArchiveNavigation } from "./typeChange.js";
import { ArchiveTypeView } from "./ArchiveTypeCollection.js";

/** Below this width of the notes document area (48rem) a record is pushed over its list instead of sitting beside it. */
export const ARCHIVE_BREAKPOINT = 768;

/**
 * One archive type: its record list (master) and the open record page (detail) in a MasterDetailPane.
 * Wide: both are visible, and picking a row fills the detail. Narrow: the record is pushed over the list and the back
 * button returns to the same list instance, so its search text, scroll position and the row that was pressed survive.
 * The list is never remounted when a record opens (the owner keeps this element's key per type), and the record tab
 * model stays the owner's: `record` is the page of the active record tab, `null` while the type tab itself is active.
 */
export function ArchiveBrowser({
  typePath,
  navigation,
  activePath,
  record,
  onOpenArchive,
  onOpenHome,
  onArchiveRemoved,
  onBack,
}: {
  typePath: string;
  navigation: ArchiveNavigation;
  activePath: string | null;
  record: ReactNode | null;
  onOpenArchive(path: string): void;
  onOpenHome(): void;
  onArchiveRemoved(path: string): void;
  onBack(): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const pane = (
    <MasterDetailPane
      className="notes-archive-pane"
      masterClassName="notes-archive-master"
      breakpoint={ARCHIVE_BREAKPOINT}
      masterWidth="clamp(238px, 26%, 300px)"
      open={record !== null}
      onBack={onBack}
      backLabel={folderName(typePath)}
      resolveReturnFocus={() =>
        list.current?.querySelector<HTMLElement>('[data-testid="archive-row"]') ??
        list.current?.querySelector<HTMLElement>("input")
      }
      testId="archive-browser"
      master={
        <div ref={list} className="notes-archive-list">
          <ArchiveTypeView
            path={typePath}
            activePath={activePath}
            onOpenArchive={onOpenArchive}
            onOpenHome={onOpenHome}
            onArchiveRemoved={onArchiveRemoved}
          />
        </div>
      }
      detail={record ?? <EmptyState icon={FileText} title={a.pickArchive} />}
    />
  );
  return <ArchiveNavigationContext.Provider value={navigation}>{pane}</ArchiveNavigationContext.Provider>;
}
