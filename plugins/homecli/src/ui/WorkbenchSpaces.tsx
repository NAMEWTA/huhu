import { Badge, Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine } from "@huhu/workbench";
import { ChevronDown, ChevronRight, GitBranch, Monitor, Plus, Server, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { MachineStatus, MachineTerminalView } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { agentBranches, type AgentBranch, type DerivedSpace, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { machineStateLabel } from "./HcMachinesDialog.js";
import { SpaceActionsMenu, SpaceMark, type SpaceActions } from "./SpaceActionsMenu.js";
import { useProjectWorktrees, worktreeForDirectory, worktreeLabel } from "./WorkspaceWorktrees.js";
import { usePolling } from "./WorkbenchAgentTree.js";
import { AgentIcon } from "./AgentIcon.js";
import type { Worktree } from "../engine/project-worktrees.js";

type GitSummary = { branch: string; ahead: number; behind: number; linked: boolean };
function SpaceSessions({ rows, onSelect }: { rows: AgentBranch[]; onSelect(agent: WorkbenchAgent): void }) {
  if (!rows.length) return null;
  return (
    <ul className="homecli-project-sessions">
      {rows.map(({ agent, children }) => (
        <li key={agent.id}>
          <button type="button" aria-label={`打开会话 ${agent.title}`} title={agent.cwd} onClick={() => onSelect(agent)}>
            <AgentIcon id={agent.provider} name={agent.title} />
            <span>{agent.title}</span>
            {agent.offline && <small>待核对</small>}
          </button>
          <SpaceSessions rows={children} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

function ProjectCheckout({ item, agents, selected, online, space, actions }: { item: Worktree; agents: WorkbenchAgent[]; selected: boolean; online: boolean; space: Space; actions: SpaceActions }) {
  const [open, setOpen] = useState(true);
  const label = worktreeLabel(item);
  const missing = item.availability === "missing";
  return (
    <li className="homecli-project-checkout">
      <div className="homecli-project-checkout-row">
        {agents.length > 0 && <IconButton icon={open ? ChevronDown : ChevronRight} size={13} className="homecli-chrome-button" label={`${open ? "收起" : "展开"} ${label} 的会话`} aria-expanded={open} onClick={() => setOpen(!open)} />}
        <button
          type="button"
          className="homecli-space-item"
          aria-pressed={selected}
          title={item.root}
          disabled={missing || !online}
          data-testid="homecli-checkout"
          data-checkout-root={item.root}
          onClick={() => actions.checkout(space, item)}
        >
          <GitBranch size={14} aria-hidden />
          <span>{label}</span>
          <small>{missing ? "目录不可用" : !online ? "待核对" : item.primary ? "主工作树" : "worktree"}</small>
        </button>
      </div>
      {open && <SpaceSessions rows={agentBranches(agents, false)} onSelect={(agent) => actions.session(space, agent)} />}
    </li>
  );
}

function SpaceRow({
  space,
  selected,
  machine,
  needsAttention,
  writable,
  desktop,
  active,
  actions,
  agents,
  selectedRoot,
}: {
  space: Space;
  selected: boolean;
  machine?: MachineStatus | undefined;
  needsAttention: boolean;
  writable: boolean;
  desktop: boolean;
  active: boolean;
  actions: SpaceActions;
  agents: WorkbenchAgent[];
  selectedRoot?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const online = !machine || machine.state === "connected";
  const git = useCapability<GitSummary | null>(machine ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary", { spaceId: space.id, spaceRevision: space.revision }, { enabled: online && spaceCanLaunch(space) });
  const { branch, ahead, behind } = git.data ?? {};
  const liveWorktrees = active && desktop && open && online && !!git.data;
  const listing = useProjectWorktrees(space, !!machine, liveWorktrees);
  usePolling(listing.refetch, liveWorktrees ? 8000 : false);
  const checkouts = listing.data?.worktrees;
  const members = new Map<string, WorkbenchAgent[]>();
  const other: WorkbenchAgent[] = [];
  for (const agent of agents) {
    const checkout = worktreeForDirectory(checkouts ?? [], agent.cwd);
    if (!checkout) other.push(agent);
    else {
      const group = members.get(checkout.root) ?? [];
      group.push(agent);
      members.set(checkout.root, group);
    }
  }
  return (
    <li>
      <div className="homecli-space-row">
        <IconButton icon={open ? ChevronDown : ChevronRight} label={`${open ? "收起" : "展开"} ${space.name} 项目`} size={13} className="homecli-chrome-button" aria-expanded={open} onClick={() => setOpen(!open)} />
        <SpaceActionsMenu
          space={space}
          machine={machine}
          branch={desktop ? branch : undefined}
          writable={writable}
          actions={actions}
          row={(bindings) => (
            <button
              type="button"
              className="homecli-space-item"
              data-testid="homecli-space-item"
              data-space-id={space.id}
              aria-pressed={selected}
              title={space.root || "目录待绑定"}
              onClick={() => {
                setOpen(true);
                actions.select(space);
              }}
              {...bindings}
            >
              <SpaceMark slot={space.colorSlot} open={open} />
              <span>{space.name}</span>
              {branch && <small title={branch}>{branch}</small>}
              {ahead ? <small className="homecli-git-ahead">↑{ahead}</small> : null}
              {behind ? <small className="homecli-git-behind">↓{behind}</small> : null}
              {needsAttention ? <span role="img" className="homecli-status-dot" data-state="action" aria-label="需要处理" /> : null}
            </button>
          )}
        />
      </div>
      {open && (
        <>
          {listing.isError && online ? (
            <p className="homecli-checkout-notice" role="status">
              {listing.error.message}
            </p>
          ) : null}
          {checkouts?.length ? (
            <ul className="homecli-project-checkouts" aria-label={`${space.name} 的工作树`}>
              {checkouts.map((item) => (
                <ProjectCheckout item={item} agents={members.get(item.root) ?? []} key={item.root} selected={selected && (selectedRoot ?? space.root) === item.root} online={online && !listing.isError} space={space} actions={actions} />
              ))}
            </ul>
          ) : null}
          {checkouts?.length && other.length ? <small className="homecli-checkout-notice">其他目录</small> : null}
          <SpaceSessions rows={agentBranches(other, false)} onSelect={(agent) => actions.session(space, agent)} />
        </>
      )}
    </li>
  );
}

function MachineHelp({ machine, desktop, onTerminal, onChanged }: { machine: MachineStatus; desktop: boolean; onTerminal(terminal: MachineTerminalView): void; onChanged(): void }) {
  const engine = useEngine();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string>();
  const needsUpdate = machine.state === "needs_update" || machine.state === "incompatible" || machine.state === "hc_missing";
  const verb = needsUpdate ? "update" : "login";
  const command = `hc machine ${verb} ${machine.name}`;
  async function act(action: "retry" | "copy" | "update" | "login") {
    setPending(true);
    setFeedback(undefined);
    try {
      const target = { id: machine.id, name: machine.name };
      if (action === "copy") {
        await navigator.clipboard.writeText(command);
        setFeedback("已复制");
      } else if (action === "retry") {
        await engine.call("homecli.machines.connect", target, { write: true });
      } else {
        onTerminal(await engine.call<MachineTerminalView>("homecli.machines.maintenance", { target, id: `hc-terminal-${createRequestId()}`, action }, { write: true }));
      }
      onChanged();
    } catch (failure) {
      setFeedback(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="homecli-machine-help">
      <p>{machine.why ?? (needsUpdate ? "更新目标机的 HC 后重新连接。" : "请核对目标机连接。")}</p>
      <code>{command}</code>
      <div className="homecli-machine-help-actions">
        <Button disabled={pending} onClick={() => void act("copy")}>
          复制
        </Button>
        {desktop && (
          <>
            <Button disabled={pending} onClick={() => void act(verb)}>
              {needsUpdate ? "更新 hc" : "在终端中登录"}
            </Button>
            <Button disabled={pending} onClick={() => void act("retry")}>
              立即重试
            </Button>
          </>
        )}
      </div>
      {feedback ? <p role="status">{feedback}</p> : null}
    </div>
  );
}

export function WorkbenchSpaces({
  local,
  target,
  derived,
  hosts,
  selected,
  selectedRoot,
  active,
  agents,
  localConnected,
  localKeep,
  desktop,
  writable,
  collapsed,
  readOnly,
  actions,
  onNew,
  onDerived,
  onMachineTerminal,
  onChanged,
}: {
  local: Space[];
  target: Space[];
  derived: DerivedSpace[];
  hosts: MachineStatus[];
  selected?: string | undefined;
  selectedRoot?: string | undefined;
  active: boolean;
  agents: WorkbenchAgent[];
  localConnected: boolean;
  localKeep?: boolean | null | undefined;
  desktop: boolean;
  writable: boolean;
  collapsed: boolean;
  readOnly: boolean;
  actions: SpaceActions;
  onNew(machine?: MachineStatus): void;
  onDerived(space: DerivedSpace): void;
  onMachineTerminal(terminal: MachineTerminalView): void;
  onChanged(): void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const bySpace = new Map<string, WorkbenchAgent[]>();
  const needs = new Set<string>();
  for (const agent of agents) {
    if (!agent.spaceId) continue;
    const group = bySpace.get(agent.spaceId) ?? [];
    group.push(agent);
    bySpace.set(agent.spaceId, group);
    if (agent.activity === "action") needs.add(agent.spaceId);
  }
  const unbound = target.filter((space) => !hosts.some(({ id }) => id === space.machineId));
  const groups = [{ id: "local", name: "本机", spaces: local, machine: undefined }, ...hosts.map((machine) => ({ id: machine.id, name: machine.name, spaces: target.filter(({ machineId }) => machineId === machine.id), machine }))];
  if (collapsed) {
    return (
      <section className="homecli-collapsed-spaces" aria-label="Spaces">
        {groups.flatMap(({ name, spaces }) =>
          spaces
            .filter(({ hidden }) => !hidden)
            .map((item) => (
              <Button key={item.id} variant="ghost" title={item.root} aria-label={`${name} / ${item.name}`} aria-pressed={selected === item.id} onClick={() => actions.select(item)}>
                <SpaceMark slot={item.colorSlot} open={selected === item.id} />
              </Button>
            )),
        )}
      </section>
    );
  }
  return (
    <section className="homecli-tools-section" aria-label="Spaces">
      <header className="homecli-tools-section-head">
        <strong>Spaces</strong>
        {readOnly && <small>Vault 只读</small>}
      </header>
      <div className="homecli-section-scroll">
        {groups.map(({ id, name, spaces, machine }) => {
          const open = !folded.has(id);
          const entries = spaces.filter((space) => !space.hidden);
          const discovered = derived.filter(({ machineId }) => machineId === (machine?.id ?? null));
          const tucked = spaces.filter((space) => space.hidden);
          const connected = machine ? machine.state === "connected" : localConnected;
          const status = machine && !connected ? (machineStateLabel[machine.state] ?? (["incompatible", "hc_missing"].includes(machine.state) ? "需要更新" : "离线")) : undefined;
          const toggle = () =>
            setFolded((prior) => {
              const result = new Set(prior);
              if (result.has(id)) result.delete(id);
              else result.add(id);
              return result;
            });
          return (
            <section key={id} aria-label={name}>
              <header className="homecli-machine-row">
                <button type="button" className="homecli-machine-name" aria-expanded={open} onClick={toggle}>
                  {machine ? <Server size={13} aria-hidden /> : <Monitor size={13} aria-hidden />}
                  <span>{name}</span>
                </button>
                {status && <small>{status}</small>}
                {(machine ? machine.keepsRunningAfterLogout : localKeep) === false && (
                  <span title="登出后可能停止">
                    <TriangleAlert size={13} aria-label="登出后可能停止" />
                  </span>
                )}
                <IconButton
                  icon={Plus}
                  size={13}
                  label={`在 ${name} 新建 Space`}
                  data-testid={id === "local" ? "space-new" : undefined}
                  className="homecli-chrome-button"
                  disabled={!writable || (!!machine && !desktop)}
                  onClick={() => onNew(machine)}
                />
                <span role="img" className="homecli-status-dot" data-state={connected ? "connected" : undefined} aria-label={connected ? "已连接" : "未连接"} />
                <IconButton icon={open ? ChevronDown : ChevronRight} size={13} label={open ? `收起 ${name}` : `展开 ${name}`} className="homecli-chrome-button" onClick={toggle} aria-expanded={open} />
              </header>
              {open ? (
                <>
                  {machine && !connected ? <MachineHelp machine={machine} desktop={desktop} onTerminal={onMachineTerminal} onChanged={onChanged} /> : null}
                  <ul className="homecli-space-group">
                    {entries.map((row) => (
                      <SpaceRow
                        key={row.id}
                        space={row}
                        selected={row.id === selected}
                        machine={machine}
                        needsAttention={needs.has(row.id)}
                        writable={writable}
                        desktop={desktop}
                        active={active}
                        actions={actions}
                        agents={bySpace.get(row.id) ?? []}
                        selectedRoot={selectedRoot}
                      />
                    ))}
                    {discovered.map((row) => {
                      const terminals = bySpace.get(row.id) ?? [];
                      return (
                        <li key={row.id} className="homecli-space-row">
                          <button type="button" className="homecli-space-item homecli-derived-space" data-testid="homecli-derived-space" data-space-id={row.id} aria-pressed={row.id === selected} onClick={() => onDerived(row)}>
                            <i className="homecli-space-avatar" aria-hidden>
                              {Array.from(row.name)[0]?.toLocaleUpperCase()}
                            </i>
                            <span className="homecli-tree-details">
                              <strong>{row.name}</strong>
                              <small title={row.root ?? undefined}>{row.root ?? "工作目录待确认"}</small>
                            </span>
                            <Badge tone={terminals.some(({ offline }) => !offline) ? "success" : "warning"}>{terminals.some(({ offline }) => !offline) ? "运行中" : "已断开"}</Badge>
                            <small aria-label={`${terminals.length} 个终端`}>{terminals.length}</small>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!(entries.length + discovered.length) && writable && (!machine || (desktop && connected)) ? (
                    <button type="button" className="homecli-space-create" onClick={() => onNew(machine)}>
                      <Plus size={12} aria-hidden />
                      在这里新建 Space
                    </button>
                  ) : null}
                  {tucked.length ? (
                    <details className="homecli-hidden-spaces">
                      <summary>已隐藏 {tucked.length}</summary>
                      {tucked.map((row) => (
                        <Button key={row.id} variant="ghost" disabled={!writable} onClick={() => actions.visibility(row, false)}>
                          <SpaceMark slot={row.colorSlot} />
                          重新显示 {row.name}
                        </Button>
                      ))}
                    </details>
                  ) : null}
                </>
              ) : null}
            </section>
          );
        })}
        {unbound.length > 0 && (
          <section aria-label="机器待绑定">
            <header className="homecli-machine-row">
              <small>机器待绑定</small>
            </header>
            {unbound.map((item) => (
              <Button key={item.id} variant="ghost" disabled={item.hidden && !writable} onClick={() => (item.hidden ? actions.visibility(item, false) : actions.select(item))}>
                <SpaceMark slot={item.colorSlot} />
                {item.hidden ? `重新显示 ${item.name}` : item.name}
              </Button>
            ))}
          </section>
        )}
      </div>
    </section>
  );
}
