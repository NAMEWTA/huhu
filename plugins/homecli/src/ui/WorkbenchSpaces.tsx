import { ContentButton } from "@huhu/ui/controls";
import { controlMotion, Button, EmptyState, Hint, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { ChevronRight, CornerDownRight, GitBranch, Inbox, Monitor, Plus, Server, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { MachineStatus } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { activityLabels, agentActivity, agentBranches, type AgentBranch, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { machineStateLabel } from "./HcMachinesDialog.js";
import { SpaceActionsMenu, SpaceMark, type SpaceActions } from "./SpaceActionsMenu.js";
import { useProjectWorktrees, worktreeForDirectory, worktreeLabel } from "./WorkspaceWorktrees.js";
import { sessionOriginLabel, usePolling } from "./WorkbenchAgentTree.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentIcon } from "./AgentIcon.js";
import type { Worktree } from "../engine/project-worktrees.js";

type GitSummary = { branch: string };
function SpaceSessions({ rows, selected, onSelect, sessionStarts, nested }: { rows: AgentBranch[]; selected: string | null; onSelect(agent: WorkbenchAgent): void; sessionStarts: ReadonlyMap<string, string>; nested?: boolean }) {
  if (!rows.length) return null;
  return (
    <ul className="homecli-project-sessions">
      {rows.map(({ agent, children }) => {
        const origin = sessionOriginLabel(agent);
        const activity = agentActivity(agent);
        const started = sessionStarts.get(JSON.stringify([agent.spaceId, agent.sessionId]));
        return (
          <li key={agent.id}>
            <Hint label={agent.title} side="right">
              <Button
                variant="ghost"
                type="button"
                aria-current={selected === agent.id || (selected !== null && selected === agent.sessionId) ? "true" : undefined}
                aria-label={[`打开会话 ${agent.title}`, origin, activityLabels[activity]].filter(Boolean).join(" · ")}
                title={[agent.title, agent.address].filter(Boolean).join(" · ")}
                data-testid="space-session"
                data-session-id={agent.sessionId ?? undefined}
                onClick={() => onSelect(agent)}
              >
                <span className="homecli-session-glyph">
                  {nested && <CornerDownRight size={12} aria-hidden />}
                  <AgentIcon id={agent.provider} name={agent.title} size={14} />
                </span>
                <span className="homecli-session-title">{agent.title}</span>
                <span className="homecli-session-end">
                  {origin && <small>{origin}</small>}
                  {started && (
                    <time dateTime={started} title={new Date(started).toLocaleString("zh-CN")}>
                      {new Date(started).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                    </time>
                  )}
                  <SessionMarker activity={activity} decorative />
                </span>
              </Button>
            </Hint>
            <SpaceSessions rows={children} selected={selected} onSelect={onSelect} sessionStarts={sessionStarts} nested />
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
  sessionStarts,
  online,
  space,
  actions,
}: {
  item: Worktree;
  agents: WorkbenchAgent[];
  selected: boolean;
  selectedSession: string | null;
  sessionStarts: ReadonlyMap<string, string>;
  online: boolean;
  space: Space;
  actions: SpaceActions;
}) {
  const [open, setOpen] = useState(true);
  const label = worktreeLabel(item);
  const missing = item.availability === "missing";
  return (
    <li>
      <div className="homecli-project-checkout-row">
        <IconButton
          icon={ChevronRight}
          iconClassName={controlMotion.chevron}
          controlSize="compact"
          className="homecli-chrome-button homecli-tree-toggle"
          label={`${open ? "收起" : "展开"} ${label} 的会话`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
        <Button
          variant="ghost"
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
          <small>{missing ? "目录不可用" : !online ? "待核对" : item.primary ? "主工作树" : "工作树"}</small>
          <small className="homecli-space-count" aria-hidden>
            {agents.length}
          </small>
        </Button>
      </div>
      {open && <SpaceSessions rows={agentBranches(agents, false)} selected={selectedSession} onSelect={(agent) => actions.session(space, agent)} sessionStarts={sessionStarts} />}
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
  navigation,
  sessionStarts,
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
  navigation: boolean;
  sessionStarts: ReadonlyMap<string, string>;
}) {
  const [expanded, setOpen] = useState<boolean>();
  const open = expanded ?? (navigation && selected);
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
        <IconButton
          icon={ChevronRight}
          iconClassName={controlMotion.chevron}
          label={`${open ? "收起" : "展开"} ${space.name} 项目`}
          controlSize="compact"
          className="homecli-chrome-button homecli-tree-toggle"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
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
            <Button
              variant="ghost"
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
            </Button>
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
                  sessionStarts={sessionStarts}
                  online={online && !listing.isError}
                  space={space}
                  actions={actions}
                />
              ))}
            </ul>
          ) : null}
          {checkouts?.length && other.length ? <small className="homecli-checkout-notice">其他目录</small> : null}
          <SpaceSessions rows={agentBranches(other, false)} selected={selectedSession} onSelect={(agent) => actions.session(space, agent)} sessionStarts={sessionStarts} />
        </>
      )}
    </li>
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
  sessionStarts,
  localConnected,
  localHcVersion,
  localKeep,
  desktop,
  writable,
  collapsed,
  navigation = false,
  readOnly,
  actions,
  onNew,
  onInbox,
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
  sessionStarts: ReadonlyMap<string, string>;
  localConnected: boolean;
  localHcVersion?: string | null | undefined;
  localKeep?: boolean | null | undefined;
  desktop: boolean;
  writable: boolean;
  collapsed: boolean;
  navigation?: boolean;
  readOnly: boolean;
  actions: SpaceActions;
  onNew(machine?: MachineStatus): void;
  onInbox(machine: { id: string; name: string }): void;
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
              <ContentButton key={item.id} variant="navigation" title={item.root} aria-label={`${name} / ${item.name}`} aria-current={selected === item.id || undefined} onClick={() => actions.select(item)}>
                <SpaceMark slot={item.colorSlot} open={selected === item.id} />
              </ContentButton>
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
                <Button variant="ghost" type="button" className="homecli-machine-name" aria-expanded={open} onClick={toggle}>
                  <ChevronRight className={controlMotion.chevron} size={12} aria-hidden />
                  {machine ? <Server size={16} aria-hidden /> : <Monitor size={16} aria-hidden />}
                  <span>{name}</span>
                </Button>
                <small className="homecli-machine-state" data-state={machine?.state}>
                  {status}
                </small>
                {(machine ? machine.keepsRunningAfterLogout : localKeep) === false && (
                  <span title="登出后可能停止">
                    <TriangleAlert size={12} aria-label="登出后可能停止" />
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
                        navigation={navigation}
                        sessionStarts={sessionStarts}
                      />
                    ))}
                  </ul>
                  {loose > 0 && (
                    <Button variant="ghost" icon={Inbox} className="homecli-inbox-link" onClick={() => onInbox({ id, name })}>
                      未归类 · {loose}
                    </Button>
                  )}
                  {!spaces.length && <EmptyState variant="compact" icon={Inbox} title="暂无 Space" />}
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
