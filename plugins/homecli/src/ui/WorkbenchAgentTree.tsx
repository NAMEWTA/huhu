import { Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { Check, ChevronDown, ChevronRight, Eye, History, Pin, PinOff, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Space } from "../shared/space.js";
import { agentBranches, type AgentBranch, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { AgentIcon } from "./AgentIcon.js";

const label: Record<WorkbenchAgent["activity"], string> = { running: "运行中", waiting: "等待", action: "需要处理", ended: "已结束", unknown: "待核实" };
export interface AgentSelection {
  space: Space;
  agent: WorkbenchAgent;
}

function usePolling(refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>, interval: number | false) {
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

export function WorkbenchAgentTree({
  data,
  selected,
  onOpen,
  onPeek,
  onHistory,
  historyOpen,
}: {
  data: ReturnType<typeof useAgentTree>;
  selected: string | null;
  onOpen(agent: WorkbenchAgent): void;
  onPeek(agent: WorkbenchAgent): void;
  onHistory(): void;
  historyOpen: boolean;
}) {
  const [byPriority, setPriority] = useState(true);
  const [mode, setMode] = useState(false);
  const id = useId();
  return (
    <section className="homecli-tools-section" aria-label="Agents">
      <header className="homecli-tools-section-head">
        <strong>Agents</strong>
        <IconButton icon={History} label="会话历史与排序" aria-expanded={mode} aria-controls={id} onClick={() => setMode(!mode)} />
      </header>
      <div id={id} hidden={!mode} className="agent-tools-agent-actions">
        <Button aria-pressed={byPriority} onClick={() => setPriority(true)}>
          按优先级
        </Button>
        <Button aria-pressed={!byPriority} onClick={() => setPriority(false)}>
          按名称
        </Button>
        <Button
          data-testid="homecli-history-toggle"
          aria-expanded={historyOpen}
          onClick={() => {
            onHistory();
            setMode(false);
          }}
        >
          会话历史
        </Button>
      </div>
      {data.isError ? <p role="status">无法核对会话 · {data.error.message}</p> : null}
      {data.data?.length ? (
        <ul className="homecli-tools-tree">
          {agentBranches(data.data, byPriority).map((node) => (
            <AgentRow key={node.agent.id} node={node} selected={selected} onOpen={onOpen} onPeek={onPeek} />
          ))}
        </ul>
      ) : (
        <p className="homecli-tools-muted">{data.isFetching ? "正在核对 Agent…" : "启动或打开一个 Agent 后，它会出现在这里。"}</p>
      )}
    </section>
  );
}

function AgentRow({ node, selected, onOpen, onPeek }: { node: AgentBranch; selected: string | null; onOpen(agent: WorkbenchAgent): void; onPeek(agent: WorkbenchAgent): void }) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  const { agent, children } = node;
  return (
    <li>
      <div className="homecli-tools-tree-row" data-activity={agent.activity}>
        {children.length > 0 ? <IconButton icon={expanded ? ChevronDown : ChevronRight} label={expanded ? "收起子 Agent" : "展开子 Agent"} aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} /> : null}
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
          <small>
            {agent.unread ? "● " : ""}
            {label[agent.activity]}
          </small>
        </button>
        {agent.pinned ? <Pin size={12} aria-label="已固定" /> : null}
        {agent.address && agent.sessionId ? <IconButton icon={Eye} label={`Peek ${agent.title}`} onClick={() => onPeek(agent)} /> : null}
      </div>
      {children.length > 0 ? (
        <ul id={id} className="homecli-tools-tree homecli-tools-tree-children" hidden={!expanded}>
          {children.map((child) => (
            <AgentRow key={child.agent.id} node={child} selected={selected} onOpen={onOpen} onPeek={onPeek} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function AgentPeek({ selection, onClose, onKeep, writable }: { selection: AgentSelection; onClose(): void; onKeep?(): void; writable: boolean }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [error, setError] = useState<string>();
  const { space, agent } = selection;
  const scope = { spaceId: space.id, spaceRevision: space.revision, agentId: agent.id };
  const preview = useCapability<{ text: string }>("homecli.sessions.peek", scope, { enabled: !!agent.address });
  usePolling(preview.refetch, agent.address && agent.activity !== "ended" ? 2200 : false);
  async function mark(action: "pin" | "unpin" | "read") {
    try {
      setError(undefined);
      await engine.call("homecli.sessions.agentMark", { ...scope, action }, { write: true, idempotencyKey: createRequestId() });
      await qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && queryKey[1] === "homecli.sessions.agents" });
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
          <Button variant="primary" onClick={onKeep}>
            保留到分栏
          </Button>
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
