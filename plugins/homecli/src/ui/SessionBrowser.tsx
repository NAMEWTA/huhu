import { EntryInput } from "@huhu/ui/controls";
import { Button, EmptyState, RadioChoice } from "@huhu/ui";
import { Cable, ChevronDown, Inbox, ListFilter, Monitor, PanelsTopLeft, Search, Server, Terminal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { agentById } from "../shared/catalog.js";
import type { Space } from "../shared/space.js";
import { agentBranches, sessionGroups, type DerivedSpace, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { machineStateLabel } from "./machine-state-label.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentRow } from "./WorkbenchAgentTree.js";

type Machine = { id: string; name: string };
export type SessionPage = { kind: "all" | "pending" } | { kind: "inbox"; machine: Machine };

export function SessionBrowser({
  page,
  focusHeading = true,
  machines,
  spaces,
  directories,
  agents,
  onOpen,
  footer,
}: {
  page: SessionPage | undefined;
  focusHeading?: boolean;
  machines: (Machine & { state?: string })[];
  spaces: Space[];
  directories: DerivedSpace[];
  agents: WorkbenchAgent[];
  onOpen(agent: WorkbenchAgent, trigger: HTMLButtonElement): void;
  footer: ReactNode;
}) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [machine, setMachine] = useState("");
  const [status, setStatus] = useState("all");
  const [grouping, setGrouping] = useState("priority");
  const [expanded, setExpanded] = useState(false);
  const attention = status === "action";
  const filtered = !!(machine || attention);
  const caption =
    [attention && "待处理", machines.find(({ id }) => id === machine)?.name].filter(Boolean).join(" · ") || "筛选";
  const pending = page?.kind === "pending";
  const browsing = pending || page?.kind === "all";
  const title = pending ? "需要处理" : "全部会话";
  const inboxMachine = page?.kind === "inbox" ? machines.find(({ id }) => id === page.machine.id) : undefined;
  const inboxState = inboxMachine?.state ?? "disconnected";
  const inboxGroups =
    page?.kind === "inbox"
      ? directories
          .filter(({ machineId }) => (machineId ?? "local") === page.machine.id)
          .map((directory) => ({ directory, rows: agents.filter(({ spaceId }) => spaceId === directory.id) }))
      : [];
  const inboxCount = inboxGroups.reduce((count, { rows }) => count + rows.length, 0);
  useEffect(() => {
    if (page && focusHeading) heading.current?.focus({ preventScroll: true });
  }, [focusHeading, page]);
  const ownerNames = new Map(spaces.map(({ id, name }) => [id, name]));
  const grouped = (machine: string) =>
    sessionGroups(
      agents,
      ownerNames,
      { query, machine, attention: pending || attention, grouping: grouping === "space" ? "space" : "priority" },
      (provider) => agentById(provider)?.displayName ?? provider,
    );
  const groups: ReturnType<typeof sessionGroups> = !browsing
    ? []
    : grouping === "machine"
      ? machines
          .filter(({ id }) => !machine || id === machine)
          .flatMap(({ id, name }) => {
            const items = grouped(id);
            return items.length
              ? [
                  {
                    key: id,
                    title: name,
                    count: items.reduce((sum, item) => sum + item.count, 0),
                    branches: items.flatMap((item) => item.branches),
                  },
                ]
              : [];
          })
      : grouped(machine);
  const total = groups.reduce((count, group) => count + group.count, 0);
  const clear = () => {
    setMachine("");
    setStatus("all");
  };
  return (
    <>
      {browsing && (
        <section className="homecli-main homecli-session-page" aria-label={title}>
          <header className="homecli-session-heading">
            <p className="homecli-session-crumb">
              <PanelsTopLeft aria-hidden size={14} /> Home CLI <span aria-hidden>/</span> 会话
            </p>
            <h2 ref={heading} tabIndex={-1}>
              {title}
            </h2>
          </header>
          <div className="homecli-session-scroll">
            <search aria-label="会话筛选">
              <div className="homecli-session-toolbar">
                <label className="homecli-session-search">
                  <Search aria-hidden size={16} />
                  <EntryInput
                    ref={search}
                    type="search"
                    name="search"
                    aria-label="搜索会话名称、目录或终端地址"
                    placeholder="搜索会话"
                    value={query}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                  />
                </label>
                <div className="homecli-session-controls">
                  <Button
                    active={filtered}
                    controlSize="compact"
                    data-applied={filtered || undefined}
                    icon={ListFilter}
                    ref={filterToggle}
                    aria-label={`筛选会话 · ${caption}`}
                    aria-expanded={expanded}
                    aria-controls={`${id}-filters`}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {caption} <ChevronDown aria-hidden size={14} />
                  </Button>
                  <fieldset className="homecli-session-grouping">
                    <legend className="homecli-session-sr-only">会话分组方式</legend>
                    <RadioChoice
                      name={`${id}-group`}
                      value="priority"
                      label="优先级"
                      selected={grouping}
                      onSelect={setGrouping}
                    />
                    <RadioChoice
                      name={`${id}-group`}
                      value="machine"
                      label="机器"
                      selected={grouping}
                      onSelect={setGrouping}
                    />
                    <RadioChoice
                      name={`${id}-group`}
                      value="space"
                      label="Space"
                      selected={grouping}
                      onSelect={setGrouping}
                    />
                  </fieldset>
                </div>
              </div>
              <div className="homecli-session-conditions" id={`${id}-filters`} hidden={!expanded}>
                {!pending && (
                  <fieldset>
                    <legend>状态</legend>
                    <RadioChoice
                      name={`${id}-status`}
                      label="全部"
                      value="all"
                      selected={status}
                      onSelect={setStatus}
                    />
                    <RadioChoice
                      name={`${id}-status`}
                      label="待处理"
                      value="action"
                      selected={status}
                      onSelect={setStatus}
                    />
                  </fieldset>
                )}
                <fieldset>
                  <legend>机器</legend>
                  {[{ id: "", name: "全部" }, ...machines].map((item) => (
                    <RadioChoice
                      key={item.id}
                      name={`${id}-machine`}
                      label={item.name}
                      value={item.id}
                      selected={machine}
                      onSelect={setMachine}
                    />
                  ))}
                </fieldset>
                <Button
                  variant="ghost"
                  disabled={!filtered}
                  onClick={() => {
                    filterToggle.current?.focus();
                    clear();
                  }}
                >
                  清除筛选
                </Button>
              </div>
            </search>
            <span className="homecli-session-sr-only" role="status">
              {total} 个会话
            </span>
            {groups.length ? (
              groups.map(({ key, title, count, activity, branches }) => (
                <section key={key} className="homecli-session-group" data-testid="homecli-session-group">
                  <h3>
                    {activity && <SessionMarker activity={activity} decorative />}
                    {title} <small>{count}</small>
                  </h3>
                  <ul className="homecli-tools-tree">
                    {branches.map((node) => (
                      <AgentRow
                        key={node.agent.id}
                        node={node}
                        selected={null}
                        spaces={spaces}
                        onOpen={onOpen}
                        address
                        showScope={grouping === "priority"}
                      />
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <EmptyState
                icon={Terminal}
                title={query.trim() || filtered ? "没有匹配的会话" : pending ? "暂无需要处理的会话" : "暂无活跃会话"}
                action={
                  query.trim() || filtered ? (
                    <Button
                      onClick={() => {
                        search.current?.focus();
                        clear();
                        setQuery("");
                      }}
                    >
                      清空搜索与筛选
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
          {footer}
        </section>
      )}
      {page?.kind === "inbox" && (
        <section className="homecli-main homecli-session-page" aria-label={`${page.machine.name} / 未归类`}>
          <header className="homecli-session-heading">
            <div className="homecli-inbox-heading-row">
              <p className="homecli-session-crumb">
                {page.machine.id === "local" ? <Monitor aria-hidden size={14} /> : <Server aria-hidden size={14} />}
                {page.machine.name} <span aria-hidden>/</span> 外部发现
              </p>
              <span
                className="homecli-machine-summary-state homecli-machine-connection"
                role="status"
                data-state={inboxState}
              >
                <span className="homecli-machine-dot" aria-hidden />
                <span>{machineStateLabel[inboxState] ?? "未连接"}</span>
              </span>
            </div>
            <h2 ref={heading} tabIndex={-1}>
              未归类
            </h2>
            <p className="homecli-session-scope">在这台机器发现的终端按目录显示。</p>
          </header>
          <div className="homecli-session-scroll">
            {inboxGroups.map(({ directory, rows }) => (
              <section key={directory.id} className="homecli-session-group" data-testid="homecli-derived-space">
                <h3>
                  {directory.root ?? "目录待确认"} <small>{rows.length} 个会话</small>
                </h3>
                <ul className="homecli-tools-tree">
                  {agentBranches(rows, false).map((node) => (
                    <AgentRow
                      key={node.agent.id}
                      node={node}
                      selected={null}
                      spaces={[]}
                      onOpen={onOpen}
                      address
                      showScope={false}
                      showProgram
                    />
                  ))}
                </ul>
              </section>
            ))}
            {!inboxGroups.length && (
              <EmptyState icon={Inbox} title="未归类已清空" hint="新的外部终端会在核对归属后出现。" />
            )}
            <footer className="homecli-inbox-summary">
              <Cable aria-hidden size={14} />
              <span>机器 · {page.machine.name}</span>
              <span aria-hidden>／</span>
              <span>
                {inboxState === "connected" ? `${inboxCount} 个活跃会话` : `${inboxCount} 个上次可见 · 待核对`}
              </span>
              <span>当前资料库</span>
            </footer>
          </div>
          {footer}
        </section>
      )}
    </>
  );
}
