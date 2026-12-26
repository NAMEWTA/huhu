import { ContentButton } from "@huhu/ui/controls";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { controlMotion, Button, Disclosure, Hint, IconButton } from "@huhu/ui";
import { useWorkbenchTimeZone, host, useCapability } from "@huhu/workbench";
import { ChevronRight, CornerDownRight, GitBranch, Inbox, Monitor, Plus, Server, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import type { MachineStatus } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import {
  activityLabels,
  agentActivity,
  agentBranches,
  needsAction,
  type AgentBranch,
  type WorkbenchAgent,
} from "../shared/workbench-agents.js";
import { machineStateLabel } from "./machine-state-label.js";
import { SpaceActionsMenu, SpaceMark, type SpaceActions } from "./SpaceActionsMenu.js";
import { useProjectWorktrees, worktreeForDirectory, worktreeLabel } from "./WorkspaceWorktrees.js";
import { sessionOriginLabel, usePolling } from "./WorkbenchAgentTree.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentIcon } from "./AgentIcon.js";
import type { Worktree } from "../engine/project-worktrees.js";

type GitSummary = { branch: string };
function SpaceSessions({
  rows,
  selected,
  onSelect,
  sessionStarts,
  nested,
}: {
  rows: AgentBranch[];
  selected: string | null;
  onSelect(agent: WorkbenchAgent): void;
  sessionStarts: ReadonlyMap<string, string>;
  nested?: boolean;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const { zone } = useWorkbenchTimeZone();
  const branch = useId();
  if (!rows.length) return null;
  return (
    <ul className="homecli-project-sessions">
      {rows.map(({ agent, children }) => {
        const origin = sessionOriginLabel(agent);
        const desktopOnly = !agent.sessionId && !host();
        const activity = agentActivity(agent);
        const started = sessionStarts.get(JSON.stringify([agent.spaceId, agent.sessionId]));
        return (
          <li key={agent.id}>
            <div className="homecli-agent-line">
              <Hint label={agent.title} side="right">
                <Button
                  variant="ghost"
                  layout="item"
                  controlSize="compact"
                  type="button"
                  aria-current={
                    selected === agent.id || (selected !== null && selected === agent.sessionId) ? "true" : undefined
                  }
                  disabled={desktopOnly}
                  aria-label={[
                    `打开会话 ${agent.title}`,
                    desktopOnly ? "仅桌面可附着" : origin,
                    activityLabels[activity],
                  ]
                    .filter(Boolean)
                    .join(" · ")}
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
                    {desktopOnly ? <small>仅桌面可附着</small> : origin && <small>{origin}</small>}
                    {started && (
                      <time
                        dateTime={started}
                        title={formatVaultInstant(started, zone, { includeYear: true, seconds: true })}
                      >
                        {formatVaultInstant(started, zone)}
                      </time>
                    )}
                    <SessionMarker activity={activity} decorative />
                  </span>
                </Button>
              </Hint>
              {children.length > 0 && (
                <IconButton
                  icon={ChevronRight}
                  disclosure="right"
                  controlSize="compact"
                  label={`${folded.has(agent.id) ? "展开" : "收起"} ${agent.title} 的子 Agent`}
                  aria-expanded={!folded.has(agent.id)}
                  aria-controls={branch + agent.id}
                  onClick={() =>
                    setFolded((current) => {
                      const next = new Set(current);
                      if (next.has(agent.id)) next.delete(agent.id);
                      else next.add(agent.id);
                      return next;
                    })
                  }
                />
              )}
            </div>
            {children.length > 0 && (
              <div
                id={branch + agent.id}
                className={`homecli-branch ${controlMotion.reveal}`}
                data-visible={!folded.has(agent.id) || undefined}
                inert={folded.has(agent.id)}
              >
                <div>
                  <SpaceSessions
                    rows={children}
                    selected={selected}
                    onSelect={onSelect}
                    sessionStarts={sessionStarts}
                    nested
                  />
                </div>
              </div>
            )}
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
  const sessionsId = useId();
  const [open, setOpen] = useState(true);
  const label = worktreeLabel(item);
  const missing = item.availability === "missing";
  return (
    <li>
      <div data-tree-row="">
        <IconButton
          icon={ChevronRight}
          disclosure="right"
          controlSize="compact"
          label={`${open ? "收起" : "展开"} ${label} 的会话`}
          aria-controls={sessionsId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
        <Button
          variant="ghost"
          type="button"
          layout="item"
          controlSize="compact"
          aria-pressed={selected}
          aria-description={`${agents.length} 个会话`}
          title={item.root}
          disabled={missing || !online}
          data-testid="homecli-checkout"
          data-checkout-root={item.root}
          onClick={() => actions.checkout(space, item, agents)}
        >
          <GitBranch size={14} aria-hidden />
          <span>{label}</span>
          <small>{missing ? "目录不可用" : !online ? "待核对" : item.primary ? "主工作树" : "工作树"}</small>
          <small className="homecli-space-count" aria-hidden>
            {agents.length}
          </small>
        </Button>
      </div>
      <div id={sessionsId} className={controlMotion.compactGroup} hidden={!open} inert={!open}>
        <SpaceSessions
          rows={agentBranches(agents, false)}
          selected={selectedSession}
          onSelect={(agent) => actions.session(space, agent)}
          sessionStarts={sessionStarts}
        />
      </div>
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
  countKnown,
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
  countKnown: boolean;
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
  const projectId = useId();
  const [expanded, setOpen] = useState<boolean>();
  const open = expanded ?? (navigation && selected);
  const online = !machine || machine.state === "connected";
  const git = useCapability<GitSummary | null>(
    machine ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary",
    { spaceId: space.id, spaceRevision: space.revision },
    { enabled: active && online && spaceCanLaunch(space) },
  );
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
      <div data-tree-row="" data-row-actions="">
        <IconButton
          icon={ChevronRight}
          disclosure="right"
          label={`${open ? "收起" : "展开"} ${space.name} 项目`}
          controlSize="compact"
          aria-controls={projectId}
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
              layout="item"
              controlSize="compact"
              data-testid="homecli-space-item"
              data-space-id={space.id}
              aria-pressed={selected}
              aria-description={countKnown ? `${agents.length} 个会话` : undefined}
              title={space.root || "目录待绑定"}
              onClick={() => {
                setOpen(true);
                actions.select(space);
              }}
              {...bindings}
            >
              <SpaceMark slot={space.colorSlot} open={open} />
              <span className="homecli-space-name">{space.name}</span>
              {needsAttention ? (
                <span role="img" className="homecli-status-dot" data-state="action" aria-label="需要处理" />
              ) : null}
              {countKnown && agents.length > 0 && (
                <small className="homecli-space-count" aria-hidden>
                  {agents.length}
                </small>
              )}
            </Button>
          )}
        />
      </div>
      <div id={projectId} className={controlMotion.compactGroup} hidden={!open} inert={!open}>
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
        <SpaceSessions
          rows={agentBranches(other, false)}
          selected={selectedSession}
          onSelect={(agent) => actions.session(space, agent)}
          sessionStarts={sessionStarts}
        />
      </div>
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
  scopedSpaceId,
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
  scopedSpaceId?: string | undefined;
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
  const machineGroup = useId();
  const bySpace = new Map<string, WorkbenchAgent[]>();
  const needs = new Set<string>();
  for (const agent of agents) {
    if (!agent.spaceId || agent.activity === "ended") continue;
    const group = bySpace.get(agent.spaceId) ?? [];
    group.push(agent);
    bySpace.set(agent.spaceId, group);
    if (needsAction(agent)) needs.add(agent.spaceId);
  }
  const byMachine = new Map(hosts.map(({ id }) => [id, [] as Space[]]));
  const unbound: Space[] = [];
  for (const space of target) (byMachine.get(space.machineId ?? "") ?? unbound).push(space);
  const groups = [
    { id: "local", name: "本机", spaces: local, machine: undefined },
    ...hosts.map((machine) => ({ id: machine.id, name: machine.name, spaces: byMachine.get(machine.id)!, machine })),
  ];
  if (collapsed) {
    return (
      <section className="homecli-collapsed-spaces" aria-label="机器与 Space">
        {groups.flatMap(({ name, spaces }) =>
          spaces
            .filter(({ hidden }) => !hidden)
            .map((item) => (
              <ContentButton
                key={item.id}
                variant="navigation"
                title={item.root}
                aria-label={`${name} / ${item.name}`}
                aria-current={selected === item.id || undefined}
                onClick={() => actions.select(item)}
              >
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
        <strong>{navigation ? "工作区" : "机器与 Space"}</strong>
        {readOnly && <small>Vault 只读</small>}
        {navigation && <IconButton icon={Plus} label="新建 Space" disabled={!writable} onClick={() => onNew()} />}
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
            <section key={id} aria-label={name} className="homecli-machine-group">
              <header className="homecli-machine-row" data-tree-row="">
                <Button
                  variant="ghost"
                  type="button"
                  layout="item"
                  controlSize="compact"
                  aria-controls={machineGroup + id}
                  aria-expanded={open}
                  onClick={toggle}
                >
                  <ChevronRight className={controlMotion.chevron} size={12} aria-hidden />
                  {machine ? <Server size={14} aria-hidden /> : <Monitor size={14} aria-hidden />}
                  <strong className="homecli-machine-name" title={name}>
                    {name}
                  </strong>
                </Button>
                <small
                  className="homecli-machine-state"
                  data-state={machine?.state ?? (connected ? "connected" : "disconnected")}
                >
                  {status}
                </small>
                {(machine ? machine.keepsRunningAfterLogout : localKeep) === false && (
                  <span title="登出后可能停止">
                    <TriangleAlert size={12} aria-label="登出后可能停止" />
                  </span>
                )}
                <IconButton
                  icon={Plus}
                  label={`在 ${name} 新建 Space`}
                  data-testid={id === "local" ? "space-new" : undefined}
                  controlSize="compact"
                  disabled={!writable || (!!machine && (!desktop || !connected))}
                  onClick={() => onNew(machine)}
                />
              </header>
              <div id={machineGroup + id} className={controlMotion.compactGroup} hidden={!open} inert={!open}>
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
                      countKnown={desktop || scopedSpaceId === row.id}
                      writable={writable}
                      desktop={desktop}
                      active={active && open}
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
                  <Button variant="ghost" icon={Inbox} layout="item" onClick={() => onInbox({ id, name })}>
                    未归类 · {loose}
                  </Button>
                )}
                {!spaces.length && !loose && connected && <p className="homecli-empty-machine">暂无 Space</p>}
                {tucked.length ? (
                  <Disclosure label="已隐藏" count={tucked.length}>
                    {tucked.map((row) => (
                      <Button
                        key={row.id}
                        variant="ghost"
                        disabled={!writable}
                        onClick={() => actions.visibility(row, false)}
                      >
                        <SpaceMark slot={row.colorSlot} />
                        重新显示 {row.name}
                      </Button>
                    ))}
                  </Disclosure>
                ) : null}
              </div>
            </section>
          );
        })}
        {unbound.length > 0 && (
          <section aria-label="机器待绑定">
            <header className="homecli-machine-row">
              <small>机器待绑定</small>
            </header>
            {unbound.map((item) => (
              <Button
                key={item.id}
                variant="ghost"
                disabled={item.hidden && !writable}
                onClick={() => (item.hidden ? actions.visibility(item, false) : actions.select(item))}
              >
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
