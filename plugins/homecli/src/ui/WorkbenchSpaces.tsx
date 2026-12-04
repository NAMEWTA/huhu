import { Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine } from "@huhu/workbench";
import { ChevronDown, ChevronRight, CornerDownRight, GitBranch, Inbox, Monitor, Plus, Server, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { MachineStatus, MachineTerminalView } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { activityLabels, agentActivity, agentBranches, type AgentBranch, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { HcUpdateControl } from "./HcUpdateControl.js";
import { machineStateLabel } from "./HcMachinesDialog.js";
import { SpaceActionsMenu, SpaceMark, type SpaceActions } from "./SpaceActionsMenu.js";
import { useProjectWorktrees, worktreeForDirectory, worktreeLabel } from "./WorkspaceWorktrees.js";
import { sessionOriginLabel, usePolling } from "./WorkbenchAgentTree.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentIcon } from "./AgentIcon.js";
import type { Worktree } from "../engine/project-worktrees.js";

type GitSummary = { branch: string };
function SpaceSessions({ rows, selected, onSelect, nested }: { rows: AgentBranch[]; selected: string | null; onSelect(agent: WorkbenchAgent): void; nested?: boolean }) {
  if (!rows.length) return null;
  return (
    <ul className="homecli-project-sessions">
      {rows.map(({ agent, children }) => {
        const origin = sessionOriginLabel(agent);
        const activity = agentActivity(agent);
        return (
          <li key={agent.id}>
            <button
              type="button"
              aria-current={selected === agent.id || (selected !== null && selected === agent.sessionId) ? "true" : undefined}
              aria-label={[`打开会话 ${agent.title}`, origin, activityLabels[activity]].filter(Boolean).join(" · ")}
              title={[agent.title, agent.address].filter(Boolean).join(" · ")}
              data-testid="space-session"
              data-session-id={agent.sessionId ?? undefined}
              onClick={() => onSelect(agent)}
            >
              {nested && <CornerDownRight size={12} aria-hidden />}
              <AgentIcon id={agent.provider} name={agent.title} />
              <span>{agent.title}</span>
              {origin && <small>{origin}</small>}
              <SessionMarker activity={activity} decorative />
            </button>
            <SpaceSessions rows={children} selected={selected} onSelect={onSelect} nested />
          </li>
        );
      })}
    </ul>
  );
}

function ProjectCheckout({
  item,
  agents,
  selected,
  selectedSession,
  online,
  space,
  actions,
}: {
  item: Worktree;
  agents: WorkbenchAgent[];
  selected: boolean;
  selectedSession: string | null;
  online: boolean;
  space: Space;
  actions: SpaceActions;
}) {
  const [open, setOpen] = useState(true);
  const label = worktreeLabel(item);
  const missing = item.availability === "missing";
  return (
    <li className="homecli-project-checkout">
      <div className="homecli-project-checkout-row">
        <IconButton icon={open ? ChevronDown : ChevronRight} size={13} className="homecli-chrome-button" label={`${open ? "收起" : "展开"} ${label} 的会话`} aria-expanded={open} onClick={() => setOpen(!open)} />
        <button
          type="button"
          className="homecli-space-item"
          aria-pressed={selected}
          aria-description={`${agents.length} 个会话`}
          title={item.root}
          disabled={missing || !online}
          data-testid="homecli-checkout"
          data-checkout-root={item.root}
          onClick={() => actions.checkout(space, item)}
        >
          <GitBranch size={14} aria-hidden />
          <span>{label}</span>
          <small>{missing ? "目录不可用" : !online ? "待核对" : item.primary ? "主工作树" : "worktree"}</small>
          <small className="homecli-space-count" aria-hidden>
            {agents.length}
          </small>
        </button>
      </div>
      {open && <SpaceSessions rows={agentBranches(agents, false)} selected={selectedSession} onSelect={(agent) => actions.session(space, agent)} />}
    </li>
  );
}

function SpaceRow({
  space,
  remote,
  selected,
  machine,
  localHcVersion,
  needsAttention,
  writable,
  desktop,
  active,
  actions,
  agents,
  selectedRoot,
  selectedSession,
}: {
  space: Space;
  remote: boolean;
  selected: boolean;
  machine?: MachineStatus | undefined;
  localHcVersion?: string | null | undefined;
  needsAttention: boolean;
  writable: boolean;
  desktop: boolean;
  active: boolean;
  actions: SpaceActions;
  agents: WorkbenchAgent[];
  selectedRoot?: string | undefined;
  selectedSession: string | null;
}) {
  const [open, setOpen] = useState(false);
  const online = !machine || machine.state === "connected";
  const git = useCapability<GitSummary | null>(machine ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary", { spaceId: space.id, spaceRevision: space.revision }, { enabled: online && spaceCanLaunch(space) });
  const branch = git.data?.branch;
  const liveWorktrees = active && desktop && open && online && !!git.data;
  const listing = useProjectWorktrees(space, !!machine, liveWorktrees);
  usePolling(listing.refetch, liveWorktrees ? 8000 : false);
  const checkouts = listing.data?.worktrees;
  const members = new Map<string, WorkbenchAgent[]>();
  const other: WorkbenchAgent[] = [];
  for (const agent of agents) {
    const checkout = worktreeForDirectory(checkouts ?? [], agent.checkoutRoot ?? agent.cwd);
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
          remote={remote}
          machine={machine}
          localHcVersion={localHcVersion}
          branch={desktop ? branch : undefined}
          writable={writable}
          canMaintain={desktop && writable}
          actions={actions}
          row={(bindings) => (
            <button
              type="button"
              className="homecli-space-item"
              data-testid="homecli-space-item"
              data-space-id={space.id}
              aria-pressed={selected}
              aria-description={`${agents.length} 个会话`}
              title={space.root || "目录待绑定"}
              onClick={() => {
                setOpen(true);
                actions.select(space);
              }}
              {...bindings}
            >
              <SpaceMark slot={space.colorSlot} open={open} />
              <span>{space.name}</span>
              {needsAttention ? <span role="img" className="homecli-status-dot" data-state="action" aria-label="需要处理" /> : null}
              <small className="homecli-space-count" aria-hidden>
                {agents.length}
              </small>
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
                <ProjectCheckout
                  item={item}
                  agents={members.get(item.root) ?? []}
                  key={item.root}
                  selected={selected && (selectedRoot ?? space.root) === item.root}
                  selectedSession={selectedSession}
                  online={online && !listing.isError}
                  space={space}
                  actions={actions}
                />
              ))}
            </ul>
          ) : null}
          {checkouts?.length && other.length ? <small className="homecli-checkout-notice">其他目录</small> : null}
          <SpaceSessions rows={agentBranches(other, false)} selected={selectedSession} onSelect={(agent) => actions.session(space, agent)} />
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
  async function act(action: "retry" | "copy" | "login") {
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
            {needsUpdate ? (
              <HcUpdateControl machine={machine} onChanged={onChanged} />
            ) : (
              <Button disabled={pending} onClick={() => void act("login")}>
                在终端中登录
              </Button>
            )}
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
  looseCounts,
  hosts,
  selected,
  selectedRoot,
  selectedSession,
  active,
  agents,
  localConnected,
  localHcVersion,
  localKeep,
  desktop,
  writable,
  collapsed,
  readOnly,
  actions,
  onNew,
  onInbox,
  onMachineTerminal,
  onChanged,
}: {
  local: Space[];
  target: Space[];
  looseCounts: ReadonlyMap<string, number>;
  hosts: MachineStatus[];
  selected?: string | undefined;
  selectedRoot?: string | undefined;
  selectedSession: string | null;
  active: boolean;
  agents: WorkbenchAgent[];
  localConnected: boolean;
  localHcVersion?: string | null | undefined;
  localKeep?: boolean | null | undefined;
  desktop: boolean;
  writable: boolean;
  collapsed: boolean;
  readOnly: boolean;
  actions: SpaceActions;
  onNew(machine?: MachineStatus): void;
  onInbox(machine: { id: string; name: string }): void;
  onMachineTerminal(terminal: MachineTerminalView): void;
  onChanged(): void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const bySpace = new Map<string, WorkbenchAgent[]>();
  const needs = new Set<string>();
  for (const agent of agents) {
    if (!agent.spaceId || agent.activity === "ended") continue;
    const group = bySpace.get(agent.spaceId) ?? [];
    group.push(agent);
    bySpace.set(agent.spaceId, group);
    if (agentActivity(agent) === "action") needs.add(agent.spaceId);
  }
  const unbound = target.filter((space) => !hosts.some(({ id }) => id === space.machineId));
  const groups = [{ id: "local", name: "本机", spaces: local, machine: undefined }, ...hosts.map((machine) => ({ id: machine.id, name: machine.name, spaces: target.filter(({ machineId }) => machineId === machine.id), machine }))];
  if (collapsed) {
    return (
      <section className="homecli-collapsed-spaces" aria-label="机器与 Space">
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
    <section className="homecli-tools-section" aria-label="机器与 Space">
      <header className="homecli-tools-section-head">
        <strong>机器与 Space</strong>
        {readOnly && <small>Vault 只读</small>}
      </header>
      <div className="homecli-section-scroll">
        {groups.map(({ id, name, spaces, machine }) => {
          const open = !folded.has(id);
          const entries = spaces.filter((space) => !space.hidden);
          const loose = looseCounts.get(id) ?? 0;
          const tucked = spaces.filter((space) => space.hidden);
          const connected = machine ? machine.state === "connected" : localConnected;
          const status = machine ? (machineStateLabel[machine.state] ?? "需要更新") : connected ? "已连接" : "未连接";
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
                  {open ? <ChevronDown size={12} aria-hidden /> : <ChevronRight size={12} aria-hidden />}
                  {machine ? <Server size={15} aria-hidden /> : <Monitor size={15} aria-hidden />}
                  <span>{name}</span>
                </button>
                <small className="homecli-machine-state" data-state={machine?.state}>
                  {status}
                </small>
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
                  disabled={!writable || (!!machine && (!desktop || !connected))}
                  onClick={() => onNew(machine)}
                />
              </header>
              {open ? (
                <>
                  {machine && !connected ? <MachineHelp machine={machine} desktop={desktop && !readOnly} onTerminal={onMachineTerminal} onChanged={onChanged} /> : null}
                  <ul className="homecli-space-group">
                    {entries.map((row) => (
                      <SpaceRow
                        key={row.id}
                        space={row}
                        remote={id !== "local"}
                        selected={row.id === selected}
                        machine={machine}
                        localHcVersion={localHcVersion}
                        needsAttention={needs.has(row.id)}
                        writable={writable}
                        desktop={desktop}
                        active={active}
                        actions={actions}
                        agents={bySpace.get(row.id) ?? []}
                        selectedRoot={selectedRoot}
                        selectedSession={selectedSession}
                      />
                    ))}
                  </ul>
                  {loose > 0 && (
                    <Button variant="ghost" icon={Inbox} className="homecli-inbox-link" onClick={() => onInbox({ id, name })}>
                      未归类 · {loose}
                    </Button>
                  )}
                  {!spaces.length && <p className="homecli-machine-empty">暂无 Space</p>}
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
