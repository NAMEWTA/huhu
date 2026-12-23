import { Button, controlMotion, IconButton, useTextCopy } from "@huhu/ui";
import { host, useCapability } from "@huhu/workbench";
import { ChevronRight, Copy, CornerDownRight, ListFilter, PanelsTopLeft } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentById } from "../shared/catalog.js";
import {
  activityLabels,
  agentActivity,
  agentBranches,
  needsAction,
  type AgentBranch,
  type DerivedSpace,
  type LiveTerminals,
  type WorkbenchAgent,
} from "../shared/workbench-agents.js";
import { AgentIcon } from "./AgentIcon.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { SessionMarker } from "./SessionMarker.js";
export interface AgentSelection {
  space: Space | null;
  agent: WorkbenchAgent;
}

export function usePolling(
  refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>,
  interval: number | false,
) {
  useEffect(() => {
    if (!interval) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refetch({ cancelRefetch: false });
    }, interval);
    return () => window.clearInterval(timer);
  }, [refetch, interval]);
}

export function useAgentTree(space: Space | null, enabled: boolean) {
  const result = useCapability<WorkbenchAgent[]>(
    "homecli.sessions.agents",
    { spaceId: space?.id, spaceRevision: space?.revision },
    { enabled: !!space && enabled },
  );
  usePolling(result.refetch, space && enabled ? 6000 : false);
  return result;
}

export function useLiveAgents(enabled: boolean) {
  const result = useCapability<LiveTerminals>("homecli.sessions.live", {}, { enabled });
  usePolling(result.refetch, enabled ? 3000 : false);
  return result;
}

export function sessionOriginLabel(agent: WorkbenchAgent) {
  if (agent.controlled) return "受控任务";
  if (agent.external) return "外部";
  return null;
}

function pendingBranch(node: AgentBranch): AgentBranch[] {
  const children = node.children.flatMap(pendingBranch);
  if (!children.length && !needsAction(node.agent)) return [];
  return [{ ...node, children, count: 1 + children.reduce((sum, child) => sum + child.count, 0) }];
}

export function AgentNavigation({
  agents,
  spaces,
  selected,
  onOpen,
  touch,
  unavailable,
}: {
  agents: WorkbenchAgent[];
  spaces: (Space | DerivedSpace)[];
  selected: string | null;
  touch: boolean;
  unavailable?: string | undefined;
  onOpen(agent: WorkbenchAgent, trigger: HTMLButtonElement): void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const id = useId();
  const roots = agentBranches(
    agents.filter((agent) => agent.provider !== "shell" && agent.activity !== "ended" && agent.address),
    false,
  );
  const branches = pending ? roots.flatMap(pendingBranch) : roots;
  const count = branches.reduce((sum, node) => sum + node.count, 0);
  return (
    <section className="homecli-tools-section homecli-agents" aria-label="Agents" data-testid="homecli-agents">
      <div className="homecli-tools-section-head" data-tree-row="">
        <Button
          variant="ghost"
          layout="item"
          controlSize="compact"
          aria-label="Agents"
          aria-description={unavailable ?? `${count} 个 Agent`}
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronRight className={controlMotion.chevron} size={12} aria-hidden />
          Agents{!unavailable && ` · ${count}`}
        </Button>
        <IconButton
          icon={ListFilter}
          controlSize="compact"
          label={pending ? "显示全部 Agent" : "仅看需要处理的 Agent"}
          aria-pressed={pending}
          onClick={() => {
            setPending(!pending);
            setExpanded(true);
          }}
        />
      </div>
      <div id={id} className={controlMotion.compactGroup} hidden={!expanded}>
        {expanded &&
          (branches.length ? (
            <ul className="homecli-tools-tree">
              {branches.map((node) => (
                <AgentRow
                  key={node.agent.id}
                  node={node}
                  selected={selected}
                  spaces={spaces}
                  onOpen={onOpen}
                  navigation={touch ? "touch" : "sidebar"}
                />
              ))}
            </ul>
          ) : (
            <small role="status" className="homecli-tools-muted">
              {unavailable ?? (pending ? "没有待处理任务" : "暂无运行中的 Agent")}
            </small>
          ))}
      </div>
    </section>
  );
}

function AgentActions({
  agent,
  onOpen,
}: {
  agent: WorkbenchAgent;
  onOpen(agent: WorkbenchAgent, trigger: HTMLButtonElement): void;
}) {
  const clipboard = useTextCopy(host()?.copyText);
  const [copied, setCopied] = useState(false);
  const address = agent.address;
  if (!address) return null;
  return (
    <>
      <WorkbenchMenu label={`${agent.title} 的会话操作`}>
        {(close) => (
          <>
            <Button
              variant="ghost"
              role="menuitem"
              tabIndex={-1}
              icon={PanelsTopLeft}
              disabled={!agent.sessionId && !host()}
              onClick={(event) => {
                const trigger = event.currentTarget;
                close(() => onOpen(agent, trigger));
              }}
            >
              {agent.sessionId ? "定位终端" : "预览终端"}
            </Button>
            <Button
              variant="ghost"
              role="menuitem"
              tabIndex={-1}
              icon={Copy}
              onClick={() => {
                void clipboard.copy(address).then((result) => setCopied(result === "copied"));
                close();
              }}
            >
              复制终端地址 · {address}
            </Button>
          </>
        )}
      </WorkbenchMenu>
      {copied && (
        <span role="status" className="homecli-session-sr-only">
          已复制终端地址
        </span>
      )}
      {clipboard.dialog}
    </>
  );
}

export function AgentRow({
  node,
  selected,
  spaces,
  onOpen,
  address = false,
  showScope = true,
  showProgram = false,
  nested = false,
  navigation,
}: {
  node: AgentBranch;
  selected: string | null;
  spaces: (Space | DerivedSpace)[];
  onOpen(agent: WorkbenchAgent, trigger: HTMLButtonElement): void;
  address?: boolean;
  showScope?: boolean;
  showProgram?: boolean;
  nested?: boolean;
  navigation?: "touch" | "sidebar" | undefined;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
  const origin = sessionOriginLabel(agent);
  const desktopOnly = !agent.sessionId && !host();
  const space = spaces.find(({ id }) => id === agent.spaceId);
  const program =
    showProgram && (agent.provider === "shell" ? "Shell" : (agentById(agent.provider)?.displayName ?? agent.provider));
  const details = [
    navigation && activityLabels[agentActivity(agent)],
    desktopOnly && "仅桌面可附着",
    showScope && (agent.machine ?? "本机"),
    showScope && (space?.name ?? "未归类"),
    program,
    agent.branch,
    address && agent.address,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <div className="homecli-tools-tree-row" data-activity={agentActivity(agent)}>
        <Button
          variant="ghost"
          layout="item"
          type="button"
          data-testid={navigation ? "homecli-agent" : "space-session"}
          disabled={desktopOnly}
          data-session-id={agent.sessionId ?? undefined}
          data-agent-id={agent.id}
          aria-current={selected && (selected === agent.id || selected === agent.sessionId) ? "true" : undefined}
          onClick={(event) => onOpen(agent, event.currentTarget)}
          title={[agent.title, agent.address].filter(Boolean).join(" · ")}
        >
          {nested && <CornerDownRight className="homecli-session-branch" size={14} aria-hidden />}
          <AgentIcon id={agent.provider} name={agent.title} />
          <span className="homecli-tree-details">
            <strong>{agent.title}</strong>
            {details && <small>{details}</small>}
          </span>
          {origin && <small>{origin}</small>}
          <SessionMarker activity={agentActivity(agent)} text={address} decorative={!!navigation} />
          {address && <ChevronRight className="homecli-session-enter" size={14} aria-hidden />}
        </Button>
        {children.length > 0 ? (
          <IconButton
            controlSize="compact"
            icon={ChevronRight}
            disclosure="right"
            label={expanded ? "收起子 Agent" : "展开子 Agent"}
            aria-controls={id}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          />
        ) : null}
        {navigation === "touch" && <AgentActions agent={agent} onOpen={onOpen} />}
      </div>
      {children.length > 0 ? (
        <div
          id={id}
          className={`homecli-branch ${controlMotion.reveal}`}
          data-visible={expanded || undefined}
          inert={!expanded}
        >
          <ul className="homecli-tools-tree homecli-tools-tree-children">
            {children.map((child) => (
              <AgentRow
                key={child.agent.id}
                node={child}
                selected={selected}
                spaces={spaces}
                onOpen={onOpen}
                address={address}
                showScope={showScope}
                showProgram={showProgram}
                navigation={navigation}
                nested
              />
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
