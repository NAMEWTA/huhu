import type { CapabilityCatalogEntry, GatewayMcpStatus, ToolAccessSnapshot } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { useTextCopy, Badge, Button, SearchBox, Segmented } from "@huhu/ui";
import { useWorkbenchTimeZone, host, useCapability } from "@huhu/workbench";
import { useState } from "react";

type SharedTab = "catalog" | "config" | "gateway";
const sharedTabs: readonly { value: SharedTab; label: string }[] = [
  { value: "catalog", label: "能力目录" },
  { value: "config", label: "客户端配置" },
  { value: "gateway", label: "网关活动" },
];

type Gateway = { mcp: GatewayMcpStatus; toolAccess: ToolAccessSnapshot };
type Activity = { at: string; entry: string; capability: string; code: string };

const reasons: Record<CapabilityCatalogEntry["availability"], string> = {
  active: "",
  "plugin-disabled": "插件已停用",
  "plugin-failed": "插件启动失败",
  "handler-missing": "能力处理函数尚未注册",
};

const capabilityCategories: Record<string, string> = {
  hosts: "主机与认证",
  keys: "主机与认证",
  auth: "主机与认证",
  authentication: "主机与认证",
  hostKey: "主机与认证",
  knownHosts: "主机与认证",
  resources: "主机与连接",
  connections: "主机与连接",
  connect: "主机与连接",
  disconnect: "主机与连接",
  workspace: "工作区",
  shells: "终端与作业",
  jobs: "终端与作业",
  exec: "终端与作业",
  local: "终端与作业",
  recordings: "终端与作业",
  shortcuts: "终端与作业",
  fileSessions: "文件与传输",
  sftp: "文件与传输",
  archives: "文件与传输",
  transfers: "文件与传输",
  routes: "路由与出站代理",
  outboundProxies: "路由与出站代理",
  configSync: "路由与出站代理",
  forwarding: "转发",
  proxyShare: "转发",
  monitor: "监控",
  settings: "设置与审计",
  audit: "设置与审计",
};

function toolStatus(tool: CapabilityCatalogEntry, policy: ToolAccessSnapshot, mcpEnabled: boolean) {
  if (tool.availability !== "active") return reasons[tool.availability];
  if (!tool.exposable) return "仅供工作台使用";
  if (policy.state !== "ready") return "公共工具策略不可读";
  if (!tool.exposed) return "工具未开放";
  return mcpEnabled ? "已开放" : "已开放，MCP 已关闭";
}

export function SshSharedTools() {
  const { zone } = useWorkbenchTimeZone();
  const bridge = host();
  const gateway = useCapability<Gateway>("gateway.get", {});
  const catalog = useCapability<CapabilityCatalogEntry[]>("capabilities.list", { includeInactive: true });
  const audit = useCapability<Activity[]>("gateway.audit.list", {});
  const [copied, setCopied] = useState(false);
  const clipboard = useTextCopy(bridge?.copyText);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<SharedTab>("catalog");

  if (gateway.isError || catalog.isError) return <p role="alert">无法读取公共工具策略或能力目录。</p>;
  if (!gateway.data || !catalog.data) return <p role="status">正在读取能力网关…</p>;
  const { mcp, toolAccess } = gateway.data;
  const ssh = catalog.data.filter(({ plugin }) => plugin === "ssh");
  const query = filter.trim().toLowerCase();
  const groups = new Map<string, CapabilityCatalogEntry[]>();
  for (const tool of ssh) {
    const category = capabilityCategories[tool.name.split(".")[1] ?? ""] ?? "其他能力";
    if (!`${tool.name} ${tool.title ?? ""} ${category}`.toLowerCase().includes(query)) continue;
    const tools = groups.get(category) ?? [];
    tools.push(tool);
    groups.set(category, tools);
  }
  const active = ssh.some(({ availability }) => availability === "active");
  const recent = (audit.data ?? [])
    .filter(({ capability }) => capability.startsWith("ssh.") || capability.startsWith("ssh_"))
    .slice(0, 10);
  const http = mcp.url
    ? JSON.stringify(
        { mcpServers: { huhu: { url: mcp.url, headers: { Authorization: "Bearer <外部工具访问密钥>" } } } },
        null,
        2,
      )
    : null;

  async function copy(text: string) {
    setCopied((await clipboard.copy(text)) === "copied");
  }

  return (
    <section className="hu-settings-section hu-card" aria-label="SSH 公共工具" data-testid="ssh-shared-tools">
      <header className="ssh-panel-head">
        <h2>MCP 与共享工具权限</h2>
        <Badge tone={mcp.enabled ? "success" : "neutral"}>{mcp.enabled ? "MCP 端点已启用" : "MCP 端点已关闭"}</Badge>
      </header>
      <p className="muted">在「MCP 管理」选择工具和配置服务。CLI 使用同一份工具策略。</p>
      {toolAccess.state === "ready" ? (
        <p>
          公共工具策略版本 <strong data-testid="ssh-tool-policy-revision">{toolAccess.revision}</strong>
        </p>
      ) : (
        <p role="alert">公共工具策略不可读，外部工具已暂停。</p>
      )}
      <p className="muted">
        {!active
          ? "SSH 插件当前不可用。"
          : !ssh.some(({ exposable }) => exposable)
            ? "当前没有可开放的 SSH 工具。"
            : "在「MCP 管理」的 Tools 目录调整工具开放范围。"}
      </p>
      <dl aria-label="MCP 服务状态" className="ssh-key-details">
        <dt>MCP Streamable HTTP</dt>
        <dd>{mcp.enabled ? "端点已启用，需要服务端令牌" : "端点已关闭"}</dd>
      </dl>
      <Segmented<SharedTab> label="共享工具页签" value={tab} options={sharedTabs} onChange={setTab} />
      {tab === "catalog" && (
        <section aria-label={`SSH 能力目录（${ssh.length}）`} className="ssh-shared-panel">
          <SearchBox value={filter} onChange={setFilter} placeholder="搜索 SSH 能力" />
          {groups.size ? (
            [...groups].map(([category, tools]) => (
              <div key={category} className="ssh-capability-group">
                <h3>{category}</h3>
                <ul className="ssh-capabilities">
                  {tools.map((tool) => (
                    <li key={tool.name}>
                      <div>
                        <strong>{tool.title ?? tool.name}</strong> <code>{tool.name}</code>
                      </div>
                      <span className="muted">{toolStatus(tool, toolAccess, mcp.enabled)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p>没有匹配的 SSH 能力。</p>
          )}
        </section>
      )}
      {tab === "config" && (
        <section aria-label="客户端配置示例" className="ssh-shared-panel">
          <p>复制后填写服务端令牌。</p>
          <h3>Streamable HTTP</h3>
          <pre className="ssh-config">{http}</pre>
          <div>
            <Button
              disabled={!mcp.enabled || http === null}
              onClick={() => {
                if (http) void copy(http);
              }}
            >
              复制 HTTP 示例
            </Button>
          </div>
          {copied && <p role="status">已复制配置示例。</p>}
        </section>
      )}
      {tab === "gateway" && (
        <section aria-label="SSH 网关最近活动" className="ssh-shared-panel">
          {audit.isError ? (
            <p role="alert">无法读取网关审计。</p>
          ) : audit.isPending ? (
            <p role="status">正在读取网关审计…</p>
          ) : recent.length ? (
            <ul className="ssh-capabilities">
              {recent.map(({ at, capability, entry, code }, index) => (
                <li key={`${at}:${capability}:${index}`}>
                  <div>
                    <time dateTime={at}>{formatVaultInstant(at, zone, { seconds: true })}</time> · {entry} ·{" "}
                    <code>{capability}</code>
                  </div>
                  <span className="muted">{code}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>当前没有 SSH 网关活动。</p>
          )}
        </section>
      )}
      {clipboard.dialog}
    </section>
  );
}
