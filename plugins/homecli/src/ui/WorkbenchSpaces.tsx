import { Badge, Button, IconButton } from "@huhu/ui";
import { createRequestId, useCapability, useEngine } from "@huhu/workbench";
import { ChevronDown, ChevronRight, GitBranch, Monitor, Plus, Server, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { MachineStatus, MachineTerminalView } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import type { DerivedSpace, WorkbenchAgent } from "../shared/workbench-agents.js";
import { machineStateLabel } from "./HcMachinesDialog.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";

type GitSummary = { branch: string; ahead: number; behind: number; linked: boolean };
type SpaceActions = {
  select(space: Space): void;
  edit(space: Space): void;
  hide(space: Space): void;
  close(space: Space): void;
  worktree(space: Space): void;
};

function SpaceRow({ space, selected, remote, online, needsAttention, writable, actions }: { space: Space; selected: boolean; remote: boolean; online: boolean; needsAttention: boolean; writable: boolean; actions: SpaceActions }) {
  const git = useCapability<GitSummary | null>(remote ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary", { spaceId: space.id, spaceRevision: space.revision }, { enabled: online && spaceCanLaunch(space) });
  const { branch, ahead, behind, linked } = git.data ?? {};
  const letter = Array.from(space.name.trim())[0]?.toLocaleUpperCase();
  const color = Array.from(space.id).reduce((sum, char) => sum + char.codePointAt(0)!, 0) % 6;
  return (
    <li className="homecli-space-row" data-linked={linked || undefined}>
      <WorkbenchMenu
        label={`${space.name} 的操作`}
        invoker={(open) => (
          <button
            type="button"
            className="homecli-space-item"
            data-testid="homecli-space-item"
            data-space-id={space.id}
            aria-pressed={selected}
            title={space.root}
            onClick={() => actions.select(space)}
            onContextMenu={(event) => {
              event.preventDefault();
              open();
            }}
            onKeyDown={(event) => {
              if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                event.preventDefault();
                open();
              }
            }}
          >
            {linked ? (
              <GitBranch aria-hidden size={14} />
            ) : (
              <i className="homecli-space-avatar" data-color={color} aria-hidden>
                {letter}
              </i>
            )}
            <span>{space.name}</span>
            {branch && <small title={branch}>{branch}</small>}
            {ahead ? <small className="homecli-git-ahead">↑{ahead}</small> : null}
            {behind ? <small className="homecli-git-behind">↓{behind}</small> : null}
            {needsAttention ? <span role="img" className="homecli-status-dot" data-state="action" aria-label="需要处理" /> : null}
          </button>
        )}
      >
        {(close) => (
          <>
            <Button
              variant="ghost"
              data-testid="space-edit"
              disabled={!writable || !online}
              onClick={() => {
                close();
                actions.edit(space);
              }}
            >
              编辑 Space
            </Button>
            <Button
              variant="ghost"
              disabled={!writable || !online || !branch}
              onClick={() => {
                close();
                actions.worktree(space);
              }}
            >
              新建 Worktree
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                close();
                actions.hide(space);
              }}
            >
              隐藏 Space
            </Button>
            <Button
              variant="ghost"
              disabled={!writable || !online}
              onClick={() => {
                close();
                actions.close(space);
              }}
            >
              关闭 Space
            </Button>
          </>
        )}
      </WorkbenchMenu>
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
  hidden,
  agents,
  localConnected,
  localKeep,
  desktop,
  writable,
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
  hidden: ReadonlySet<string>;
  agents: WorkbenchAgent[];
  localConnected: boolean;
  localKeep?: boolean | null | undefined;
  desktop: boolean;
  writable: boolean;
  actions: SpaceActions;
  onNew(machine?: MachineStatus): void;
  onDerived(space: DerivedSpace): void;
  onMachineTerminal(terminal: MachineTerminalView): void;
  onChanged(): void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const needs = new Set(agents.filter(({ activity }) => activity === "action").map(({ spaceId }) => spaceId));
  const groups = [{ id: "local", name: "本机", spaces: local, machine: undefined }, ...hosts.map((machine) => ({ id: machine.id, name: machine.name, spaces: target.filter(({ machineId }) => machineId === machine.id), machine }))];
  return (
    <section className="homecli-tools-section" aria-label="Spaces">
      <header className="homecli-tools-section-head">
        <strong>Spaces</strong>
        <IconButton icon={Plus} label="新建 Space" className="homecli-chrome-button" data-testid="space-new" disabled={!writable} onClick={() => onNew()} />
      </header>
      <div className="homecli-section-scroll">
        {groups.map(({ id, name, spaces, machine }) => {
          const open = !folded.has(id);
          const entries = spaces.filter((space) => !hidden.has(space.id));
          const discovered = derived.filter(({ machineId }) => machineId === (machine?.id ?? null));
          const tucked = spaces.filter((space) => hidden.has(space.id));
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
                <IconButton icon={Plus} size={13} label={`在 ${name} 新建 Space`} className="homecli-chrome-button" disabled={!writable || (!!machine && (!desktop || !connected))} onClick={() => onNew(machine)} />
                <span role="img" className="homecli-status-dot" data-state={connected ? "connected" : undefined} aria-label={connected ? "已连接" : "未连接"} />
                <IconButton icon={open ? ChevronDown : ChevronRight} size={13} label={open ? `收起 ${name}` : `展开 ${name}`} className="homecli-chrome-button" onClick={toggle} aria-expanded={open} />
              </header>
              {open ? (
                <>
                  {machine && !connected ? <MachineHelp machine={machine} desktop={desktop} onTerminal={onMachineTerminal} onChanged={onChanged} /> : null}
                  <ul className="homecli-space-group">
                    {entries.map((row) => (
                      <SpaceRow key={row.id} space={row} selected={row.id === selected} remote={!!machine} online={!machine || connected} needsAttention={needs.has(row.id)} writable={writable} actions={actions} />
                    ))}
                    {discovered.map((row) => {
                      const terminals = agents.filter(({ spaceId }) => spaceId === row.id);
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
                        <Button key={row.id} variant="ghost" onClick={() => actions.select(row)}>
                          {row.name}
                        </Button>
                      ))}
                    </details>
                  ) : null}
                </>
              ) : null}
            </section>
          );
        })}
      </div>
    </section>
  );
}
