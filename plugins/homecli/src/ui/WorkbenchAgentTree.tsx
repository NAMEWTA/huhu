import { Button, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { ChevronDown, ChevronRight, History } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentBranches, type AgentBranch, type DerivedSpace, type LiveTerminals, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { AgentIcon } from "./AgentIcon.js";

const label: Record<WorkbenchAgent["activity"], string> = { running: "运行中", waiting: "空闲", action: "需要处理", ended: "已结束", unknown: "待核实" };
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
  historyOpen,
}: {
  data: { isError: boolean; error: { message: string } | null; isFetching: boolean };
  selected: string | null;
  collapsed: boolean;
  spaces: (Space | DerivedSpace)[];
  agents: WorkbenchAgent[];
  onOpen(agent: WorkbenchAgent): void;
  onHistory(): void;
  historyOpen: boolean;
}) {
  const [byPriority, setPriority] = useState(true);
  const branches = agentBranches(
    agents.filter(({ activity, address }) => activity !== "ended" && !!address),
    byPriority,
  );
  const groups = new Map<string, AgentBranch[]>();
  const priority = (node: AgentBranch) => (node.priority >= 4 ? "需要处理" : node.priority >= 3 ? "运行中" : "空闲");
  for (const node of branches) {
    const title = collapsed ? "" : byPriority ? priority(node) : (spaces.find(({ id }) => id === node.agent.spaceId)?.name ?? node.agent.machine ?? "本机");
    const items = groups.get(title);
    if (items) items.push(node);
    else groups.set(title, [node]);
  }
  return (
    <section className="homecli-tools-section homecli-agents-section" aria-label="Agents">
      <header className="homecli-tools-section-head">
        <strong>Agents</strong>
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
        {!branches.length && !collapsed ? <p className="homecli-tools-muted">{data.isFetching ? "正在核对 Agent…" : "Agent 启动后会出现在这里。"}</p> : null}
        {[...groups].map(([title, nodes]) => (
          <div key={title}>
            {title ? (
              <div className="homecli-agent-group-label">
                {title} <small>{nodes.length}</small>
              </div>
            ) : null}
            <ul className="homecli-tools-tree">
              {nodes.map((node) => (
                <AgentRow key={node.agent.id} node={node} selected={selected} spaces={spaces} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function AgentRow({ node, selected, spaces, onOpen }: { node: AgentBranch; selected: string | null; spaces: (Space | DerivedSpace)[]; onOpen(agent: WorkbenchAgent): void }) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
  const space = spaces.find(({ id }) => id === agent.spaceId);
  return (
    <li>
      <div className="homecli-tools-tree-row homecli-agent-row" data-activity={agent.activity}>
        <button
          className="homecli-tools-item"
          type="button"
          data-testid="space-session"
          data-session-id={agent.sessionId ?? undefined}
          aria-current={selected && (selected === agent.id || selected === agent.sessionId) ? "true" : undefined}
          onClick={() => onOpen(agent)}
          title={[agent.title, agent.address].filter(Boolean).join(" · ")}
        >
          <AgentIcon id={agent.provider} name={agent.title} />
          <span className="homecli-tree-details">
            <strong>{agent.title}</strong>
            {space || agent.machine ? <small>{[agent.machine ?? "本机", space?.name].filter(Boolean).join(" · ")}</small> : null}
          </span>
          <span role="img" className="homecli-status-dot" data-state={agent.offline ? undefined : agent.activity} aria-label={agent.offline ? "已断开" : label[agent.activity]} />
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
            <AgentRow key={child.agent.id} node={child} selected={selected} spaces={spaces} onOpen={onOpen} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
