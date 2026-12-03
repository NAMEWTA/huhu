import { Button, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { ChevronDown, ChevronRight, History, List } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentById } from "../shared/catalog.js";
import { agentActivity, agentBranches, sessionGroups, type AgentBranch, type DerivedSpace, type LiveTerminals, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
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

export function WorkbenchAgentTree({
  data,
  selected,
  collapsed,
  spaces,
  agents,
  onOpen,
  onHistory,
  onAll,
  historyOpen,
}: {
  data: { isError: boolean; error: { message: string } | null; isFetching: boolean };
  selected: string | null;
  collapsed: boolean;
  spaces: (Space | DerivedSpace)[];
  agents: WorkbenchAgent[];
  onOpen(agent: WorkbenchAgent): void;
  onHistory(): void;
  onAll(): void;
  historyOpen: boolean;
}) {
  const [byPriority, setPriority] = useState(true);
  const active = agents.filter(({ activity, address }) => activity !== "ended" && !!address);
  const groups = collapsed
    ? [{ key: "compact", title: "", activity: undefined, count: active.length, branches: agentBranches(active, true) }]
    : sessionGroups(active, new Map(spaces.filter((item) => "revision" in item).map(({ id, name }) => [id, name])), { query: "", machine: "", attention: false, grouping: byPriority ? "priority" : "space" });
  return (
    <section className="homecli-tools-section homecli-agents-section" aria-label="Agents">
      <header className="homecli-tools-section-head">
        <strong>Agents</strong>
        {collapsed ? (
          <IconButton icon={List} label="全部会话" onClick={onAll} />
        ) : (
          <Button variant="ghost" onClick={onAll}>
            全部会话
          </Button>
        )}
        <WorkbenchMenu label="会话历史与排序" icon={History}>
          {(close) => (
            <>
              <Button
                variant="ghost"
                aria-pressed={byPriority}
                onClick={() => {
                  setPriority(true);
                  close();
                }}
              >
                按优先级
              </Button>
              <Button
                variant="ghost"
                aria-pressed={!byPriority}
                onClick={() => {
                  setPriority(false);
                  close();
                }}
              >
                按 Space 分组
              </Button>
              <hr />
              <Button
                variant="ghost"
                data-testid="homecli-history-toggle"
                aria-expanded={historyOpen}
                onClick={() => {
                  onHistory();
                  close();
                }}
              >
                会话历史…
              </Button>
            </>
          )}
        </WorkbenchMenu>
      </header>
      <div className="homecli-section-scroll">
        {data.isError ? <p role="status">无法核对会话 · {data.error?.message}</p> : null}
        {!groups.length && !collapsed ? <p className="homecli-tools-muted">{data.isFetching ? "正在核对 Agent…" : "Agent 启动后会出现在这里。"}</p> : null}
        {groups.map(({ key, title, branches, activity, count }) => (
          <div key={key}>
            {title ? (
              <div className="homecli-agent-group-label">
                {activity && <SessionMarker activity={activity} decorative />} {title} <small>{count}</small>
              </div>
            ) : null}
            <ul className="homecli-tools-tree">
              {branches.map((node) => (
                <AgentRow key={node.agent.id} node={node} selected={selected} spaces={spaces} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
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
}: {
  node: AgentBranch;
  selected: string | null;
  spaces: (Space | DerivedSpace)[];
  onOpen(agent: WorkbenchAgent): void;
  address?: boolean;
  showScope?: boolean;
  showProgram?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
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
          <AgentIcon id={agent.provider} name={agent.title} />
          <span className="homecli-tree-details">
            <strong>{agent.title}</strong>
            {(showScope || address) && <small>{[...(showScope ? [agent.machine ?? "本机", space?.name ?? "未归类"] : []), program, agent.branch, address && agent.address].filter(Boolean).join(" · ")}</small>}
          </span>
          {agent.external && <small>外部</small>}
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
            <AgentRow key={child.agent.id} node={child} selected={selected} spaces={spaces} onOpen={onOpen} address={address} showScope={showScope} showProgram={showProgram} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
