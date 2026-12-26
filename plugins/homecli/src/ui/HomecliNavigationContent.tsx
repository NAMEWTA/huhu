import { ContentButton } from "@huhu/ui/controls";
import { Button, IconButton } from "@huhu/ui";
import { Activity, Bell, FolderTree, History, PanelsTopLeft, Plus, Server } from "lucide-react";
import type { ComponentProps } from "react";
import { needsAction } from "../shared/workbench-agents.js";
import type { Space } from "../shared/space.js";
import type { SessionPage } from "./SessionBrowser.js";
import { AgentNavigation } from "./WorkbenchAgentTree.js";
import { WorkbenchSpaces } from "./WorkbenchSpaces.js";

type Props = {
  narrow: boolean;
  sidebarHidden: boolean;
  page: SessionPage | undefined;
  sessionsKnown: boolean;
  historySelected: boolean;
  history: { disabled: boolean; count: number | undefined; offline: boolean };
  launchDisabled: boolean;
  temporary: ReadonlyMap<string, Space>;
  selectedSpaceId: string | undefined;
  agentTree: ComponentProps<typeof AgentNavigation>;
  spaceList: ComponentProps<typeof WorkbenchSpaces>;
  failed: boolean;
  failureMessage: string | undefined;
  onManage(trigger: HTMLButtonElement): void;
  onLaunch(): void;
  onPage(kind: "all" | "pending"): void;
  onHistory(): void;
  onSelectTaskSpace(id: string): void;
};

/** Renders the same authorized navigation on the desktop and the retained mobile drawer.
 * The owner of workspace selection/terminal attachment still supplies all actions. */
export function HomecliNavigationContent({
  narrow,
  sidebarHidden,
  page,
  sessionsKnown,
  historySelected,
  history,
  launchDisabled,
  temporary,
  selectedSpaceId,
  agentTree,
  spaceList,
  failed,
  failureMessage,
  onManage,
  onLaunch,
  onPage,
  onHistory,
  onSelectTaskSpace,
}: Props) {
  const listed = narrow ? agentTree.agents.filter((agent) => agent.address && agent.activity !== "ended") : [];
  const pendingCount = listed.filter(needsAction).length;
  const sessionLinks = (
    <nav className="homecli-side-intro" aria-label="会话导航">
      {narrow && (
        <header className="homecli-brand">
          <strong>HomeCLI</strong>
          <IconButton icon={Server} label="机器管理" onClick={(event) => onManage(event.currentTarget)} />
          <IconButton icon={Plus} label="新建会话" disabled={launchDisabled} onClick={onLaunch} />
        </header>
      )}
      <Button
        variant="ghost"
        icon={narrow ? PanelsTopLeft : Activity}
        layout="item"
        controlSize={narrow ? "standard" : "compact"}
        aria-label="全部会话"
        aria-description={narrow && sessionsKnown ? `${listed.length} 个会话` : undefined}
        aria-current={page?.kind === "all" ? "page" : undefined}
        data-autofocus={page?.kind === "all" || undefined}
        onClick={() => onPage("all")}
      >
        <span className="homecli-sidebar-label">全部会话</span>
        {narrow && sessionsKnown && <small className="homecli-space-count">{listed.length}</small>}
      </Button>
      {narrow && (
        <>
          <Button
            variant="ghost"
            icon={History}
            layout="item"
            aria-label="会话历史"
            disabled={history.disabled}
            aria-description={history.count === undefined ? undefined : `当前目录共 ${history.count} 条历史`}
            aria-current={historySelected ? "page" : undefined}
            onClick={onHistory}
          >
            会话历史
            {history.count !== undefined && <small className="homecli-space-count">{history.count}</small>}
            {history.offline && <small className="homecli-space-count">离线</small>}
          </Button>
          {(pendingCount > 0 || page?.kind === "pending") && (
            <Button
              variant="ghost"
              icon={Bell}
              layout="item"
              aria-label="需要处理"
              data-attention=""
              aria-description={`${pendingCount} 个会话`}
              aria-current={page?.kind === "pending" ? "page" : undefined}
              onClick={() => onPage("pending")}
            >
              需要处理 <small className="homecli-space-count">{pendingCount}</small>
            </Button>
          )}
        </>
      )}
    </nav>
  );
  const agentNavigation = (narrow || !sidebarHidden) && <AgentNavigation {...agentTree} />;
  return (
    <>
      {!narrow && sessionLinks}
      <div className="homecli-tools-sidebar-scroll">
        {narrow ? sessionLinks : agentNavigation}
        {temporary.size > 0 && (
          <section aria-label="任务临时目录">
            <h3>任务临时目录</h3>
            {[...temporary.values()].map((item) => (
              <ContentButton
                key={item.id}
                variant="navigation"
                title={item.root}
                aria-current={selectedSpaceId === item.id ? "page" : undefined}
                onClick={() => onSelectTaskSpace(item.id)}
              >
                <FolderTree size={15} aria-hidden />
                {item.name}
              </ContentButton>
            ))}
          </section>
        )}
        <WorkbenchSpaces {...spaceList} />
        {narrow && agentNavigation}
        {failed ? (
          <p role="status" className="homecli-tools-muted">
            无法核对会话 · {failureMessage}
          </p>
        ) : null}
      </div>
      {!narrow && (
        <footer className="homecli-sidebar-footer">
          <Button
            icon={Server}
            variant="ghost"
            layout="item"
            controlSize="compact"
            aria-label="机器管理"
            onClick={(event) => onManage(event.currentTarget)}
          >
            <span className="homecli-sidebar-label">机器管理</span>
          </Button>
        </footer>
      )}
    </>
  );
}
