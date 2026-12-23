import { useWorkbenchTimeZone } from "@huhu/workbench";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Button, EmptyState, PageHead, SearchBox, Select } from "@huhu/ui";
import { Clock, FolderOpen, Globe, Pencil, Play, Plus, Server } from "lucide-react";
import { useState, type ReactNode } from "react";
import { hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { OutboundProxySummary } from "../shared/outbound-proxy.js";
import { routeForHost } from "../shared/route.js";
import type { ConnectionStatus } from "../shared/trust.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import { ActionMenu, type HostAction } from "./HostSidebar.js";
import { authAvailability, authLabels, type Host } from "./host-record.js";

function proxyDescription(proxy: OutboundProxySummary): string {
  if (proxy.source === "command") return "本机批准的 ProxyCommand";
  if (proxy.name)
    return `${proxy.source === "inherit" ? "Vault 默认代理" : "主机指定代理"} ${proxy.name}（${proxy.protocol === "socks5" ? "SOCKS5" : "HTTP CONNECT"}）`;
  return proxy.source === "inherit" ? "继承 Vault 默认，首段直连" : "按主机设置首段直连";
}

export type SshAuditEntry = { at: string; action: string; hostId: string; result?: string; detail?: string };
export type RouteDisplayHost = Pick<Host, "id" | "name" | "host" | "port" | "user" | "jumpHostIds" | "routeDisabled">;

export function resolveRoute<T extends RouteDisplayHost>(
  hosts: readonly T[],
  id: string,
): { chain: T[]; error?: string } {
  try {
    return { chain: routeForHost(new Map(hosts.map((host) => [host.id, host])), id) };
  } catch (error) {
    return { chain: [], error: error instanceof Error ? error.message : "无法解析跳板路由。" };
  }
}

export function RouteChain({
  chain,
  target,
  hosts,
  menu,
}: {
  chain: readonly RouteDisplayHost[];
  target: string;
  hosts: readonly RouteDisplayHost[];
  menu?: (host: RouteDisplayHost) => ReactNode;
}) {
  const byId = new Map(hosts.map((host) => [host.id, host]));
  const references = new Map<string, number>();
  for (const host of hosts) {
    if (host.id === target) continue;
    try {
      for (const jump of routeForHost(byId, host.id).slice(0, -1)) {
        references.set(jump.id, (references.get(jump.id) ?? 0) + 1);
      }
    } catch {
      // Invalid routes are reported when their individual host is selected.
    }
  }
  return (
    <ol className="ssh-route-chain" aria-label="完整链">
      <li>
        <strong>服务端</strong>
        <span>本机</span>
      </li>
      {chain.map((host) => {
        const shared = references.get(host.id) ?? 0;
        return (
          <li key={host.id} data-target={host.id === target}>
            <strong>{host.name}</strong>
            <code>
              {host.user}@{hostEndpoint(host)}
            </code>
            <div className="ssh-route-tags">
              {host.id === target ? (
                <Badge>目标</Badge>
              ) : (
                shared > 0 && <Badge tone="warning">共用 · 还有 {shared} 台</Badge>
              )}
            </div>
            {host.id !== target && menu && <div className="ssh-route-action">{menu(host)}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function HostOverview({
  host,
  hosts,
  group,
  state,
  outbound,
  fingerprint,
  savedFingerprints,
  onCommands,
  onTransfers,
  audit,
  tunnels,
  extra,
  onAction,
  onConnect,
  onSelect,
  onFiles,
  onSessionFiles,
  onImport,
}: {
  host: Host | null;
  hosts: readonly Host[];
  group: string;
  state: ConnectionStatus["state"] | undefined;
  outbound?: OutboundProxySummary | undefined;
  fingerprint?: string | undefined;
  savedFingerprints?: readonly string[] | undefined;
  onCommands?(): void;
  onTransfers?: (() => void) | undefined;
  audit: readonly SshAuditEntry[];
  tunnels: ReactNode;
  extra: ReactNode;
  onAction(action: HostAction): void;
  onConnect(host: Host): void;
  onSelect(host: Host): void;
  onFiles(host: Host): void;
  onSessionFiles(host: Host): void;
  onImport?: ((trigger: HTMLButtonElement) => void) | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const [query, setQuery] = useState("");
  if (!host)
    return (
      <div className="ssh-empty-host">
        {onImport && (
          <div className="ssh-empty-import">
            <Button onClick={(event) => onImport(event.currentTarget)}>导入主机</Button>
          </div>
        )}
        <EmptyState
          icon={Server}
          title="还没有主机"
          hint="新建一台主机，或用快速连接试连。"
          action={
            <Button icon={Plus} variant="primary" onClick={() => onAction({ kind: "create" })}>
              新建主机
            </Button>
          }
        />
      </div>
    );
  const { chain, error } = resolveRoute(hosts, host.id);
  const connected = state === "connected";
  const failed = state === "failed" || state === "key-changed";
  const status = connected
    ? "已连接"
    : state === "key-changed"
      ? "主机密钥发生变化"
      : failed
        ? "连接失败"
        : state === "waiting"
          ? "等待核对"
          : state === "auth-waiting"
            ? "等待认证"
            : state === "connecting"
              ? "连接中"
              : "未连接";
  const rows: { label: string; value: ReactNode }[] = [
    { label: "地址", value: <code>{host.host}</code> },
    { label: "端口", value: <code>{host.port}</code> },
    { label: "用户名", value: host.user },
    {
      label: fingerprint ? "本次核验指纹" : "已保存指纹",
      value: fingerprint ? (
        <code>{fingerprint}</code>
      ) : savedFingerprints?.length ? (
        <code>{savedFingerprints.join(" · ")}</code>
      ) : (
        "暂无可展示的记录"
      ),
    },
    {
      label: "认证",
      value: (
        <span data-testid="ssh-host-auth-state">
          {authLabels[host.auth.kind]} · {authAvailability(host)}
        </span>
      ),
    },
    { label: "分组", value: group || "未分组" },
    { label: "版本", value: <code>{host.revision}</code> },
  ];
  if (host.tags.length) rows.push({ label: "标签", value: host.tags.join("、") });
  const recent = audit
    .filter((entry) => entry.hostId === host.id && ["connect", "disconnect"].includes(entry.action))
    .slice(0, 6);
  const terms = hostSearchTerms(query);
  const matchingHosts = hosts.filter((candidate) => matchesHostSearch(candidate, terms));
  return (
    <div className="ssh-host-overview">
      <PageHead title={host.name}>
        <div className="ssh-host-subtitle">
          <code className="muted">
            <Globe size={14} aria-hidden />
            {host.user}@{hostEndpoint(host)}
          </code>
          <Badge tone={connected ? "success" : failed ? "danger" : "neutral"}>{status}</Badge>
        </div>
      </PageHead>
      <div role="group" aria-label="SSH 工具" className="ssh-toolbar ssh-host-tools" data-control-toolbar>
        <Button variant="primary" icon={Play} onClick={() => onConnect(host)}>
          {connected ? "切换到连接" : "连接"}
        </Button>
        <div className="ssh-host-picker">
          <Select
            aria-label="主机"
            value={host.id}
            onChange={(event) => {
              const next = hosts.find(({ id }) => id === event.target.value);
              if (next) onSelect(next);
            }}
          >
            {!matchingHosts.some(({ id }) => id === host.id) && <option value={host.id}>{host.name}</option>}
            {matchingHosts.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="搜索主机" />
        <Button
          icon={FolderOpen}
          aria-label={connected ? "返回会话文件" : "打开独立文件管理"}
          onClick={() => (connected ? onSessionFiles(host) : onFiles(host))}
        >
          SFTP
        </Button>
        <Button icon={Pencil} data-testid="ssh-host-edit" onClick={() => onAction({ kind: "edit", host })}>
          编辑
        </Button>
        <ActionMenu
          label="更多操作"
          actions={[
            { label: "编辑主机…", run: () => onAction({ kind: "edit", host }) },
            ...(connected ? [{ label: "打开独立文件管理", run: () => onFiles(host) }] : []),
            ...(onCommands ? [{ label: "命令", run: onCommands }] : []),
            ...(onTransfers ? [{ label: "传输中心", run: onTransfers }] : []),
            { label: "复制主机", run: () => onAction({ kind: "copy", host }) },
            { label: "删除…", danger: true, run: () => onAction({ kind: "remove", host }) },
          ]}
        />
      </div>
      {terms.length > 0 && matchingHosts.length === 0 && (
        <p className="ssh-host-filter-empty" role="status">
          没有匹配的主机
        </p>
      )}
      <div className="ssh-host-grid">
        <section className="hu-card ssh-host-card">
          <h2 className="ssh-host-summary-heading">
            <Server size={14} aria-hidden /> 连接信息
          </h2>
          <dl className="ssh-host-details">
            {rows.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="hu-card ssh-host-card" data-testid="ssh-route">
          <div className="ssh-card-heading">
            <h2>路由</h2>
            <Button variant="ghost" onClick={() => onAction({ kind: "edit", host, route: true })}>
              编辑路由
            </Button>
          </div>
          {error ? (
            <p role="alert" className="hu-callout danger">
              {error}
            </p>
          ) : (
            <>
              <RouteChain chain={chain} target={host.id} hosts={hosts} />
              {outbound && (outbound.source === "command" || outbound.name) && (
                <p className="muted">{proxyDescription(outbound)}</p>
              )}
            </>
          )}
        </section>
        <section className="hu-card ssh-host-card ssh-host-wide">
          <h2>隧道规则</h2>
          {tunnels}
        </section>
        <section className="hu-card ssh-host-card ssh-host-wide">
          <div className="ssh-card-heading">
            <h2 className="ssh-host-summary-heading">
              <Clock size={14} aria-hidden /> 最近会话
            </h2>
            {onTransfers && (
              <Button variant="ghost" onClick={onTransfers}>
                查看传输中心
              </Button>
            )}
          </div>
          {recent.length ? (
            <ul className="ssh-connection-log">
              {recent.map((entry, i) => (
                <li key={`${entry.at}:${i}`}>
                  <time dateTime={entry.at}>{formatVaultInstant(entry.at, zone, { seconds: true })}</time>{" "}
                  {entry.action === "connect" ? "连接" : "断开"} · {entry.result === "ok" ? "成功" : entry.result}{" "}
                  {entry.detail}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">还没有记录。</p>
          )}
        </section>
        {extra}
      </div>
    </div>
  );
}
