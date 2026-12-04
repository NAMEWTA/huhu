import { IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { ChevronDown, ChevronRight, CornerDownRight } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentById } from "../shared/catalog.js";
import { agentActivity, type AgentBranch, type DerivedSpace, type LiveTerminals, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { AgentIcon } from "./AgentIcon.js";

import { SessionMarker } from "./SessionMarker.js";
export interface AgentSelection {
  space: Space | null;
  agent: WorkbenchAgent;
}

export function usePolling(refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>, interval: number | false) {
  useEffect(() => {
    if (!interval) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refetch({ cancelRefetch: false });
    }, interval);
    return () => window.clearInterval(timer);
  }, [refetch, interval]);
}

export function useAgentTree(space: Space | null, enabled: boolean) {
  const result = useCapability<WorkbenchAgent[]>("homecli.sessions.agents", { spaceId: space?.id, spaceRevision: space?.revision }, { enabled: !!space && enabled });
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

export function AgentRow({
  node,
  selected,
  spaces,
  onOpen,
  address = false,
  showScope = true,
  showProgram = false,
  nested = false,
}: {
  node: AgentBranch;
  selected: string | null;
  spaces: (Space | DerivedSpace)[];
  onOpen(agent: WorkbenchAgent): void;
  address?: boolean;
  showScope?: boolean;
  showProgram?: boolean;
  nested?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
  const origin = sessionOriginLabel(agent);
  const space = spaces.find(({ id }) => id === agent.spaceId);
  const program = showProgram && (agent.provider === "shell" ? "Shell" : (agentById(agent.provider)?.displayName ?? agent.provider));
  return (
    <li>
      <div className="homecli-tools-tree-row homecli-agent-row" data-activity={agentActivity(agent)}>
        <button
          className="homecli-tools-item"
          type="button"
          data-testid="space-session"
          data-session-id={agent.sessionId ?? undefined}
          data-agent-id={agent.id}
          aria-current={selected && (selected === agent.id || selected === agent.sessionId) ? "true" : undefined}
          onClick={() => onOpen(agent)}
          title={[agent.title, agent.address].filter(Boolean).join(" · ")}
        >
          {nested && <CornerDownRight className="homecli-session-branch" size={14} aria-hidden />}
          <AgentIcon id={agent.provider} name={agent.title} />
          <span className="homecli-tree-details">
            <strong>{agent.title}</strong>
            {(showScope || address) && <small>{[...(showScope ? [agent.machine ?? "本机", space?.name ?? "未归类"] : []), program, agent.branch, address && agent.address].filter(Boolean).join(" · ")}</small>}
          </span>
          {origin && <small>{origin}</small>}
          <SessionMarker activity={agentActivity(agent)} text={address} />
          {address && <ChevronRight className="homecli-session-enter" size={14} aria-hidden />}
        </button>
        {children.length > 0 ? (
          <IconButton
            className="homecli-chrome-button homecli-agent-fold"
            icon={expanded ? ChevronDown : ChevronRight}
            label={expanded ? "收起子 Agent" : "展开子 Agent"}
            aria-controls={id}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          />
        ) : null}
      </div>
      {children.length > 0 ? (
        <ul id={id} className="homecli-tools-tree homecli-tools-tree-children" hidden={!expanded}>
          {children.map((child) => (
            <AgentRow key={child.agent.id} node={child} selected={selected} spaces={spaces} onOpen={onOpen} address={address} showScope={showScope} showProgram={showProgram} nested />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
