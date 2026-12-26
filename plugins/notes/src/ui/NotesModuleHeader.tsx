import { ActionMenu, Button, IconButton } from "@huhu/ui";
import { BookOpen, Brain, PanelLeft, X, type LucideIcon } from "lucide-react";
import { useRef, useState, type ComponentProps, type RefObject } from "react";
import { KnowledgeTabs } from "./KnowledgeControls.js";
import { TabStrip } from "./tabs/TabStrip.js";

type View = "files" | "wiki" | "memory";

interface NotesModuleHeaderProps {
  narrow: boolean;
  browse: boolean;
  browseTrigger: RefObject<HTMLButtonElement | null>;
  onBrowse(): void;
  documentTabs: ComponentProps<typeof TabStrip>;
  view: View;
  views: readonly {
    id: View;
    label: string;
    icon: LucideIcon;
    count?: number | string | undefined;
    emphasis?: boolean;
  }[];
  onChooseView(view: View): void;
  returnTabId: string | null;
  onReturnDocuments(): void;
  canRemember: boolean;
  rememberPending: boolean;
  hasSourceSelection: boolean;
  onRemember(): void;
}

/** Document toolbar and its compact menu own only presentation state. Navigation,
 * access, document identity and remembered text stay in NotesModule. */
export function NotesModuleHeader({
  narrow,
  browse,
  browseTrigger,
  onBrowse,
  documentTabs,
  view,
  views,
  onChooseView,
  returnTabId,
  onReturnDocuments,
  canRemember,
  rememberPending,
  hasSourceSelection,
  onRemember,
}: NotesModuleHeaderProps) {
  const switcher = useRef<HTMLDivElement>(null);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [viewsAnchor, setViewsAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <header className="notes-document-bar">
      {narrow && (
        <IconButton
          ref={browseTrigger}
          label="笔记列表"
          icon={PanelLeft}
          aria-haspopup="dialog"
          aria-expanded={browse}
          onClick={onBrowse}
        />
      )}
      <TabStrip {...documentTabs} />

      <div className="notes-kn-views" ref={switcher}>
        <KnowledgeTabs<View>
          label="知识库视图"
          value={view}
          tabs={views}
          appearance="underline"
          onChange={onChooseView}
        />
        <div className="notes-kn-menu">
          <IconButton
            ref={setViewsAnchor}
            label="知识库视图"
            icon={view === "memory" ? Brain : BookOpen}
            aria-expanded={viewsOpen}
            aria-haspopup="menu"
            onClick={() => setViewsOpen(!viewsOpen)}
          />
          <ActionMenu
            anchor={viewsAnchor}
            label="知识库视图"
            open={viewsOpen}
            onOpenChange={setViewsOpen}
            align="end"
            items={views.map(({ id, label, icon, count }) => ({
              id,
              icon,
              label: count ? `${label}（${count}）` : label,
              run: () => onChooseView(id),
            }))}
          />
        </div>
        {view !== "files" ? (
          <IconButton
            icon={X}
            label="返回文档"
            controlSize="compact"
            onClick={() => {
              onReturnDocuments();
              const target = returnTabId ? document.getElementById(returnTabId) : null;
              (
                target ??
                switcher.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
                viewsAnchor
              )?.focus();
            }}
          />
        ) : canRemember ? (
          <Button
            layout="pill"
            controlSize="compact"
            icon={Brain}
            loading={rememberPending}
            aria-label={hasSourceSelection ? "记住所选" : "记住…"}
            onPointerDown={(event) => event.preventDefault()}
            onClick={onRemember}
          >
            <span className="notes-remember-label">{hasSourceSelection ? "记住所选" : "记住…"}</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
