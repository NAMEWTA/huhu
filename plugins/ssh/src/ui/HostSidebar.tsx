import { ContentButton } from "@huhu/ui/controls";
import { controlMotion, ActionMenu as CoreActionMenu, Button, EmptyState, IconButton, SearchBox } from "@huhu/ui";
import { ChevronRight, Clock, Command, Ellipsis, Play, Plus, Server, Settings2, Zap } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import { directoryGroupPath, hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { ConnectionStatus } from "../shared/trust.js";
import type { Host } from "./host-record.js";

type Directory = {
  groups: readonly { groupId: string; name: string; parentId: string | null }[];
  hosts: readonly { hostId: string; groupId: string | null }[];
};
export interface SessionLink {
  id: string;
  name: string;
  detail: string;
  selected: boolean;
  activate(): void;
}

export type HostAction = { kind: "create" } | { kind: "edit" | "copy" | "remove"; host: Host; route?: boolean };
type HostActionItem = { label: string; run(): void; danger?: boolean; disabled?: boolean };

export function ActionMenu({
  label,
  actions,
  children,
}: {
  label: string;
  actions: readonly HostActionItem[];
  children?(open: (trigger: HTMLElement, point?: { x: number; y: number }) => void): ReactNode;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number }>();
  const [open, setOpen] = useState(false);
  function show(trigger: HTMLElement, at?: { x: number; y: number }) {
    setAnchor(trigger);
    setPoint(at);
    setOpen(true);
  }
  return (
    <>
      {children ? (
        children(show)
      ) : (
        <IconButton
          icon={Ellipsis}
          label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={(event) => {
            if (open) setOpen(false);
            else show(event.currentTarget);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault();
            show(event.currentTarget);
          }}
        />
      )}
      <CoreActionMenu
        label={label}
        anchor={anchor}
        open={open}
        onOpenChange={setOpen}
        align={point ? "start" : "end"}
        {...(point && { point })}
        items={actions.map(({ label: item, run, danger, disabled }) => ({
          id: item,
          label: item,
          run,
          disabled: disabled ?? false,
          ...(danger && { tone: "danger" }),
        }))}
      />
    </>
  );
}

export function connectionTone(state: ConnectionStatus["state"] | undefined) {
  switch (state) {
    case "connected":
      return "on";
    case "connecting":
    case "waiting":
    case "auth-waiting":
      return "busy";
    case "key-changed":
    case "failed":
      return "off";
    default:
      return "idle";
  }
}

export function ConnectionDot({ tone, label }: { tone: ReturnType<typeof connectionTone>; label?: string }) {
  const busy = tone === "busy";
  return (
    <span
      className={`ssh-dot${busy ? " hu-status-pulse" : ""}`}
      data-tone={tone}
      data-pulse={busy ? "brief" : undefined}
      role={label ? "img" : undefined}
      aria-label={label}
    />
  );
}

export function HostSidebar({
  hosts,
  directory,
  statuses,
  pending,
  recent,
  selected,
  settings,
  temporary,
  connected = [],
  tabs,
  status,
  hidden,
  onSelect,
  onConnect,
  onAction,
  onQuick,
  onSettings,
  onCommands,
  commandRef,
}: {
  hosts: readonly Host[];
  directory: Directory | undefined;
  statuses: ReadonlyMap<string, ConnectionStatus>;
  pending: ReadonlySet<string>;
  recent: readonly string[];
  selected: string | undefined;
  settings: boolean;
  connected?: readonly SessionLink[];
  hidden?: boolean;
  tabs?: ReactNode;
  status?: ReactNode;
  temporary: readonly { id: string; name: string; selected: boolean; activate(): void }[];
  onSelect(host: Host): void;
  onConnect(host: Host): void;
  onAction(action: HostAction): void;
  onQuick(): void;
  onSettings(): void;
  onCommands(): void;
  commandRef?: Ref<HTMLButtonElement>;
}) {
  const [query, search] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const terms = hostSearchTerms(query);
  const groups = new Map(directory?.groups.map((group) => [group.groupId, group]));
  const placements = new Map(directory?.hosts.map((host) => [host.hostId, host.groupId]));
  const order = new Map(directory?.hosts.map((host, index) => [host.hostId, index]));
  const sorted = [...hosts].sort(
    (a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || a.name.localeCompare(b.name),
  );
  const lists = new Map<string | null, Host[]>();
  for (const host of sorted) {
    const groupId = placements.get(host.id) ?? null;
    const path = directoryGroupPath(groups, groupId);
    if (!matchesHostSearch({ ...host, tags: [...host.tags, path] }, terms)) continue;
    const list = lists.get(groupId) ?? [];
    list.push(host);
    lists.set(groupId, list);
  }
  const recentHosts = recent
    .map((id) => hosts.find((host) => host.id === id))
    .filter((host): host is Host => Boolean(host));
  function hostRow(host: Host) {
    const tone = pending.has(host.id) ? "busy" : connectionTone(statuses.get(host.id)?.state);
    const state = { on: "已连接", busy: "连接中", off: "连接失败", idle: "未连接" }[tone];
    return (
      <li
        key={host.id}
        className={`ssh-host-row ${controlMotion.highlight}`}
        data-row-actions=""
        data-selected={selected === host.id}
      >
        <ActionMenu
          label={`${host.name}的操作`}
          actions={[
            { label: "连接", run: () => onConnect(host) },
            { label: "编辑…", run: () => onAction({ kind: "edit", host }) },
            { label: "复制主机", run: () => onAction({ kind: "copy", host }) },
            { label: "删除…", danger: true, run: () => onAction({ kind: "remove", host }) },
          ]}
        >
          {(open) => (
            <Button
              variant="ghost"
              type="button"
              layout="item"
              aria-current={selected === host.id}
              data-autofocus={selected === host.id || undefined}
              aria-label={`${host.name} ${host.host} · ${state}`}
              onClick={() => onSelect(host)}
              onKeyDown={(event) => {
                if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
                event.preventDefault();
                open(event.currentTarget);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                event.currentTarget.focus();
                open(
                  event.currentTarget,
                  event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined,
                );
              }}
            >
              <span className="ssh-host-select">
                <ConnectionDot tone={tone} label={state} />
                <strong>{host.name}</strong>
                <code title={`${host.user}@${host.host} · 端口 ${host.port}`}>{host.host}</code>
              </span>
            </Button>
          )}
        </ActionMenu>
        <IconButton
          icon={Play}
          rowAction="on-interaction"
          label={`连接 ${host.name}`}
          onClick={() => onConnect(host)}
        />
      </li>
    );
  }
  return (
    <aside className="ssh-sidebar" aria-label="远程连接" hidden={hidden}>
      <div className="ssh-sidebar-head" data-control-toolbar>
        <h2>远程连接</h2>
        <IconButton icon={Zap} label="快速连接" onClick={onQuick} />
        <IconButton icon={Plus} label="新建主机" variant="primary" onClick={() => onAction({ kind: "create" })} />
      </div>
      {tabs}
      {connected.length > 0 && (
        <nav aria-label="已连接" className="ssh-connected">
          <h3 className="ssh-group-head">已连接 · {connected.length}</h3>
          {connected.map(({ id, name, detail, selected, activate }) => (
            <Button
              key={id}
              variant="ghost"
              layout="item"
              rowAppearance="navigation-link"
              aria-current={selected}
              data-autofocus={selected || undefined}
              data-session-id={id}
              title={`${name} · ${detail}`}
              onClick={activate}
            >
              <span className="ssh-host-select">
                <ConnectionDot tone="on" />
                <strong>{name}</strong>
                <code>{detail}</code>
              </span>
            </Button>
          ))}
        </nav>
      )}
      <span className="ssh-host-search">
        <SearchBox value={query} onChange={search} placeholder="搜索主机、地址、备注" />
      </span>
      <nav className="ssh-host-tree" aria-label="主机目录">
        <h3 className="ssh-group-head">主机目录</h3>
        {terms.length === 0 && recentHosts.length > 0 && (
          <section aria-label="最近">
            <h3 className={`ssh-group-head ${controlMotion.highlight}`}>
              <Clock size={13} aria-hidden /> 最近
            </h3>
            <ul>{recentHosts.slice(0, 5).map(hostRow)}</ul>
          </section>
        )}
        {[...lists].map(([groupId, list]) => {
          const key = groupId ?? "";
          const expanded = terms.length > 0 || !collapsed.has(key);
          return (
            <section key={key}>
              <Button
                variant="ghost"
                type="button"
                layout="item"
                controlSize="compact"
                aria-expanded={expanded}
                onClick={() =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
              >
                <ChevronRight className={controlMotion.chevron} size={12} aria-hidden />
                <span>{directoryGroupPath(groups, groupId) || "未分组"}</span>
                <span className="ssh-group-count">{list.length}</span>
              </Button>
              {expanded && <ul>{list.map(hostRow)}</ul>}
            </section>
          );
        })}
        {temporary.length > 0 && (
          <section aria-label="临时主机">
            <h3 className={`ssh-group-head ${controlMotion.highlight}`}>临时</h3>
            <ul>
              {temporary.map(({ id, name, selected, activate }) => (
                <li className="ssh-host-row" key={id} data-selected={selected}>
                  <Button
                    variant="ghost"
                    type="button"
                    layout="item"
                    aria-current={selected}
                    data-autofocus={selected || undefined}
                    onClick={activate}
                  >
                    <span className="ssh-host-select">
                      <ConnectionDot tone="idle" />
                      <strong>{name}</strong>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {lists.size === 0 && (terms.length > 0 || temporary.length === 0) && (
          <EmptyState
            variant="compact"
            icon={Server}
            title={terms.length ? "没有匹配的主机" : "还没有主机"}
            action={
              terms.length > 0 ? (
                <Button onClick={() => search("")}>清除搜索</Button>
              ) : (
                <Button onClick={() => onAction({ kind: "create" })}>新建</Button>
              )
            }
          />
        )}
      </nav>
      <div className="ssh-sidebar-foot">
        <ContentButton
          variant="navigation"
          aria-current={settings ? "page" : undefined}
          data-autofocus={settings || undefined}
          onClick={onSettings}
        >
          <Settings2 className="hu-control-icon" aria-hidden /> 设置
        </ContentButton>
        <ContentButton ref={commandRef} variant="navigation" onClick={onCommands}>
          <Command className="hu-control-icon" aria-hidden /> 命令 <kbd>Ctrl K</kbd>
        </ContentButton>
      </div>
      {status}
    </aside>
  );
}
