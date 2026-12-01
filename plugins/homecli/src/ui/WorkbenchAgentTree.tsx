import { Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { ArrowUpRight, Check, ChevronDown, ChevronRight, History, Pin, PinOff, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentBranches, type AgentBranch, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { AgentIcon } from "./AgentIcon.js";

const label: Record<WorkbenchAgent["activity"], string> = { running: "运行中", waiting: "空闲", action: "需要处理", ended: "已结束", unknown: "待核实" };
export interface AgentSelection {
  space: Space | null;
  global?: boolean;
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
  const result = useCapability<WorkbenchAgent[]>("homecli.sessions.live", {}, { enabled });
  usePolling(result.refetch, enabled ? 3000 : false);
  return result;
}

export function WorkbenchAgentTree({
  data,
  selected,
  collapsed,
  spaces,
  onOpen,
  onHistory,
  historyOpen,
}: {
  data: ReturnType<typeof useAgentTree>;
  selected: string | null;
  collapsed: boolean;
  spaces: Space[];
  onOpen(agent: WorkbenchAgent): void;
  onHistory(): void;
  historyOpen: boolean;
}) {
  const [byPriority, setPriority] = useState(true);
  const branches = agentBranches(
    (data.data ?? []).filter(({ activity, address }) => activity !== "ended" && !!address),
    byPriority,
  );
  const groups = new Map<string, AgentBranch[]>();
  const priority = (node: AgentBranch) => (node.agent.pinned ? "已钉住" : node.priority >= 4 ? "需要处理" : node.priority >= 3 ? "运行中" : "空闲");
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
        {data.isError ? <p role="status">无法核对会话 · {data.error.message}</p> : null}
        {!branches.length && !collapsed ? <p className="homecli-tools-muted">{data.isFetching ? "正在核对 Agent…" : "Agent 启动后会出现在这里。"}</p> : null}
        {[...groups].map(([title, nodes]) => (
          <div key={title} className="homecli-agent-group">
            {title ? (
              <div className="homecli-agent-group-label">
                {title} <small>{nodes.length}</small>
              </div>
            ) : null}
            <ul className="homecli-tools-tree">
              {nodes.map((node) => (
                <AgentRow key={node.agent.id} node={node} selected={selected} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function age(at?: number) {
  if (!at) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - at) / 60_000));
  return minutes < 1 ? "刚刚" : minutes < 60 ? `${minutes}分` : minutes < 1440 ? `${Math.floor(minutes / 60)}时` : `${Math.floor(minutes / 1440)}天`;
}

function AgentRow({ node, selected, onOpen }: { node: AgentBranch; selected: string | null; onOpen(agent: WorkbenchAgent): void }) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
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
          <span>{agent.title}</span>
          {agent.machine ? <small className="homecli-agent-machine">{agent.machine}</small> : null}
          {agent.createdAt ? <small className="homecli-agent-age">{age(agent.createdAt)}</small> : null}
          <i className="homecli-status-dot" data-state={agent.activity} aria-label={label[agent.activity]} />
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
        {agent.pinned ? <Pin size={11} className="homecli-agent-pin" aria-label="已固定" /> : null}
      </div>
      {children.length > 0 ? (
        <ul id={id} className="homecli-tools-tree homecli-tools-tree-children" hidden={!expanded}>
          {children.map((child) => (
            <AgentRow key={child.agent.id} node={child} selected={selected} onOpen={onOpen} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function AgentPeek({ selection, onClose, onKeep, writable, canSplit }: { selection: AgentSelection; onClose(): void; onKeep?(direction?: "right" | "down"): void; canSplit?: boolean; writable: boolean }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [error, setError] = useState<string>();
  const { space, agent } = selection;
  const scope = { ...(!selection.global && space && { spaceId: space.id, spaceRevision: space.revision }), agentId: agent.id };
  const preview = useCapability<{ text: string }>("homecli.sessions.peek", scope, { enabled: !!agent.address });
  usePolling(preview.refetch, agent.address && agent.activity !== "ended" ? 2200 : false);
  async function mark(action: "pin" | "unpin" | "read") {
    try {
      setError(undefined);
      await engine.call("homecli.sessions.agentMark", { ...scope, action }, { write: true, idempotencyKey: createRequestId() });
      await qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && ["homecli.sessions.agents", "homecli.sessions.live"].includes(String(queryKey[1])) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <section className="homecli-tools-peek" aria-label="Peek">
      <header className="homecli-tools-section-head">
        <strong>{agent.title}</strong>
        <small>
          {agent.address} · {label[agent.activity]}
        </small>
        <IconButton icon={X} label="关闭 Peek" onClick={onClose} />
      </header>
      {error || preview.isError ? <p role="alert">{error ?? preview.error?.message}</p> : null}
      {agent.address ? <pre aria-label="只读终端屏幕">{preview.data?.text ?? (preview.isFetching ? "正在核对原终端…" : "")}</pre> : <p role="status">终端代次尚未核对。</p>}
      <footer className="row">
        {onKeep && agent.activity !== "ended" && agent.activity !== "unknown" ? (
          <WorkbenchMenu icon={ArrowUpRight} label="保留到分栏">
            {(close) => (
              <>
                <Button
                  variant="ghost"
                  onClick={() => {
                    close();
                    onKeep();
                  }}
                >
                  新标签
                </Button>
                {canSplit ? (
                  <>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        close();
                        onKeep("right");
                      }}
                    >
                      右侧分栏
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        close();
                        onKeep("down");
                      }}
                    >
                      下方分栏
                    </Button>
                  </>
                ) : null}
              </>
            )}
          </WorkbenchMenu>
        ) : null}
        {writable && agent.address ? (
          <>
            <Button icon={agent.pinned ? PinOff : Pin} onClick={() => void mark(agent.pinned ? "unpin" : "pin")}>
              {agent.pinned ? "取消固定" : "固定"}
            </Button>
            <Button icon={Check} disabled={!agent.unread} onClick={() => void mark("read")}>
              标为已读
            </Button>
          </>
        ) : null}
      </footer>
    </section>
  );
}
