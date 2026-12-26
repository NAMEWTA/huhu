import { Button, Dialog, DialogPresence, IconButton } from "@huhu/ui";
import { GitBranch, Monitor, PanelLeft, PanelLeftClose, PanelRight, Plus } from "lucide-react";
import { AutomationPlanLink, requestOpenTask, useCapability, type ModuleProps } from "@huhu/workbench";
import type { PlanListPageSchema } from "@huhu/contracts";
import type { ComponentProps, RefObject } from "react";
import type { Space } from "../shared/space.js";
import type { WorkbenchAgent } from "../shared/workbench-agents.js";
import { SpaceActionsMenu, SpaceMark } from "./SpaceActionsMenu.js";
import { WorkspaceDirectory } from "./WorkspaceDirectory.js";
import { AgentPreviewTerminal } from "./LiveWorkspaceTerminal.js";
import type { WorkspaceSession } from "./WorkspaceCanvas.js";

type HeaderProps = {
  space: Space;
  machineName: string;
  branch: string | undefined;
  directory: string;
  scope: string;
  checkoutUnavailable: boolean;
  narrow: boolean;
  sidebarHidden: boolean;
  onToggleSidebar(): void;
  launchRef: RefObject<HTMLButtonElement | null>;
  launchDisabled: boolean;
  onLaunch(trigger: HTMLButtonElement): void;
  toolsRef: RefObject<HTMLButtonElement | null>;
  toolsOpen: boolean;
  toolsDisabled: boolean;
  inspectorId: string;
  onTools(): void;
  menu: ComponentProps<typeof SpaceActionsMenu> | undefined;
};

/** Workspace heading owns presentation; the module owns all action gates and focus references. */
export function WorkspaceHeader({
  space,
  machineName,
  branch,
  directory,
  scope,
  checkoutUnavailable,
  narrow,
  sidebarHidden,
  onToggleSidebar,
  launchRef,
  launchDisabled,
  onLaunch,
  toolsRef,
  toolsOpen,
  toolsDisabled,
  inspectorId,
  onTools,
  menu,
}: HeaderProps) {
  return (
    <header className="homecli-space-heading" data-machine={machineName} data-branch={branch}>
      {!narrow && (
        <IconButton
          icon={sidebarHidden ? PanelLeft : PanelLeftClose}
          label={sidebarHidden ? "显示侧栏" : "收起侧栏"}
          controlSize="micro"
          aria-expanded={!sidebarHidden}
          onClick={onToggleSidebar}
        />
      )}
      <SpaceMark slot={space.colorSlot} open />
      <h2 title={space.name}>{space.name}</h2>
      <WorkspaceDirectory directory={directory} scope={scope} />
      {checkoutUnavailable && <small role="status">工作树目录待核对</small>}
      <div className="homecli-space-actions-row">
        <IconButton
          ref={launchRef}
          icon={Plus}
          label="新建会话"
          disabled={launchDisabled}
          onClick={(event) => onLaunch(event.currentTarget)}
        />
        <IconButton
          ref={toolsRef}
          icon={PanelRight}
          label="工作区工具"
          aria-expanded={toolsOpen}
          aria-controls={toolsOpen ? inspectorId : undefined}
          disabled={toolsDisabled}
          onClick={onTools}
        />
        {menu && <SpaceActionsMenu {...menu} />}
      </div>
    </header>
  );
}

export function WorkspaceFooter({
  showMachine,
  machine,
  branch,
  agentCount,
  needsAttention,
  notice,
  onCommands,
}: {
  showMachine: boolean;
  machine: string;
  branch: string | undefined;
  agentCount: number;
  needsAttention: number;
  notice: string | null;
  onCommands(): void;
}) {
  return (
    <footer className="homecli-workbench-footer" data-testid="core-status">
      {showMachine && (
        <small>
          <Monitor size={12} aria-hidden /> {machine}
          {branch && (
            <>
              {" "}
              · <GitBranch size={12} aria-hidden /> {branch}
            </>
          )}
          {" · "}
          {agentCount} 个 agent{needsAttention ? `（${needsAttention} 个需要处理）` : ""}
        </small>
      )}
      <span role="status" className="homecli-footer-notice" title={notice ?? undefined}>
        {notice}
      </span>
      <Button variant="ghost" controlSize="compact" onClick={onCommands}>
        Ctrl+Shift+P 命令
      </Button>
    </footer>
  );
}

/** The parent supplies the currently observed, eligible agent; no other session can be attached here. */
export function AgentPreviewDialog({
  peek,
  active,
  agent,
  spaceName,
  returnFocusRef,
  resolveReturnFocus,
  acknowledge,
  onClose,
}: {
  peek: { id: string; coreId: string } | undefined;
  active: boolean;
  agent: WorkbenchAgent | undefined;
  spaceName: string | undefined;
  returnFocusRef: RefObject<HTMLElement | null>;
  resolveReturnFocus(): HTMLElement | null;
  acknowledge(id: string, completedAt: number): void;
  onClose(): void;
}) {
  return (
    <DialogPresence>
      {(presentation) =>
        peek &&
        active && (
          <Dialog
            {...presentation}
            title="预览终端"
            testId="homecli-agent-preview"
            wide
            description={
              agent ? [agent.machine ?? "本机", spaceName, agent.address].filter(Boolean).join(" · ") : "原会话不可用"
            }
            returnFocusRef={returnFocusRef}
            resolveReturnFocus={resolveReturnFocus}
            onClose={onClose}
            actions={<Button onClick={onClose}>关闭预览</Button>}
          >
            {agent ? (
              <AgentPreviewTerminal
                key={peek.id}
                agent={agent}
                coreId={peek.coreId}
                acknowledge={acknowledge}
                onClose={onClose}
              />
            ) : (
              <p role="alert">原终端已离线、结束或失效，请重新核对会话。</p>
            )}
          </Dialog>
        )
      }
    </DialogPresence>
  );
}

function SessionPlanLinks({ sessionId, onNavigate }: { sessionId: string; onNavigate: ModuleProps["onNavigate"] }) {
  const plans = useCapability<typeof PlanListPageSchema._output>("automations.plans.list", {
    limit: 100,
    actionId: "homecli.observe.status",
    sourcePlugin: "homecli",
    sourceObject: { kind: "homecli-observation", id: sessionId },
  });
  if (!plans.data?.plans.length) return null;
  return (
    <div className="hu-row" aria-label="原会话的状态观察">
      {plans.data.plans
        .filter((p) => p.state !== "retired")
        .map((plan) => (
          <AutomationPlanLink
            key={plan.planId}
            planId={plan.planId}
            onNavigate={onNavigate}
            label={`管理观察 · ${plan.title}`}
          />
        ))}
    </div>
  );
}

/** Read-only links to the original task run and status-observation plans for this session. */
export function WorkspaceSessionLinks({
  sessionId,
  sessions,
  taskAvailable,
  automationAvailable,
  onNavigate,
}: {
  sessionId: string | null | undefined;
  sessions: readonly (WorkspaceSession & { taskRun?: { taskId: string; runId: string } })[];
  taskAvailable: boolean;
  automationAvailable: boolean;
  onNavigate: ModuleProps["onNavigate"];
}) {
  const session = sessions.find(({ id }) => id === sessionId);
  const task = session?.taskRun ?? session?.waiting?.taskRun;
  return (
    <>
      {task && onNavigate && taskAvailable ? (
        <Button
          onClick={() => {
            requestOpenTask(task.taskId, { runId: task.runId });
            onNavigate("tasks");
          }}
        >
          打开原任务
        </Button>
      ) : null}
      {sessionId && automationAvailable && onNavigate && (
        <SessionPlanLinks sessionId={sessionId} onNavigate={onNavigate} />
      )}
    </>
  );
}
