import type { McpCatalogView, McpSource, McpSourceView } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Banner, Button, CopyFeedbackButton, KeyValueGrid } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import type { ComponentProps, Ref } from "react";
import type { SourcesView } from "../shared/source-view.js";

type SourceRow = SourcesView["sources"][number];
type Authentication = Exclude<McpSource["configuration"], { transport: "stdio" }>["authentication"];
type CheckAction = "mcp.sources.check" | "mcp.sources.reconnect" | "mcp.sources.refresh";

interface SourceWorkspaceActions {
  add(): void;
  importSources(): void;
  exportSources(): Promise<void>;
  retry(): void;
  select(sourceId: string): void;
  edit(): void;
  deleteSource(source: McpSource): void;
  check(view: SourceRow, action: CheckAction): Promise<void>;
  toggleEnabled(source: McpSource): void;
  confirmApproval(view: SourceRow): Promise<void>;
  bindCredential(): void;
  removeBinding(source: McpSource): void;
  viewDirectory(sourceId: string): void;
}

interface SourceWorkspaceProps {
  hidden: boolean;
  sources: { data: SourcesView | undefined; isPending: boolean; isError: boolean; errorMessage: string | null };
  catalog: { data: McpCatalogView | undefined; isError: boolean };
  directory: SourcesView["sources"];
  active: SourceRow | undefined;
  zone: string | null;
  states: Record<McpSourceView["state"], string>;
  auth: Authentication | undefined;
  isOAuth: boolean;
  locked: boolean;
  busy: boolean;
  sourceHeading: Ref<HTMLHeadingElement>;
  detailHeading: Ref<HTMLHeadingElement>;
  deleteAction: Ref<HTMLButtonElement>;
  copyText: ComponentProps<typeof CopyFeedbackButton>["writeText"];
  actions: SourceWorkspaceActions;
}

const credentialStates: Record<string, string> = {
  configured: "已绑定",
  unconfigured: "未绑定",
  "temporarily-unavailable": "本机凭据不可用",
  "needs-reconfiguration": "需重新绑定",
  corrupt: "凭据不可读取",
};

const address = (source: McpSource) =>
  source.configuration.transport === "stdio" ? source.configuration.command : source.configuration.url;

/** The source workspace is a retained presentation. The Panel remains the
 * sole query, operation, dialog, approval and selected-source owner. */
export function McpSourcesWorkspace({
  hidden,
  sources,
  catalog,
  directory,
  active,
  zone,
  states,
  auth,
  isOAuth,
  locked,
  busy,
  sourceHeading,
  detailHeading,
  deleteAction,
  copyText,
  actions,
}: SourceWorkspaceProps) {
  return (
    <div hidden={hidden}>
      <div className="hu-stack">
        <section className="hu-panel-frame">
          <div className="hu-card-head">
            <h2 ref={sourceHeading} tabIndex={-1}>
              外部 MCP 服务
            </h2>
            <div className="row">
              <Button onClick={actions.add} disabled={locked}>
                添加服务
              </Button>
              <Button onClick={actions.importSources} disabled={locked}>
                导入 JSON
              </Button>
              <Button onClick={() => void actions.exportSources()} disabled={!sources.data || sources.isError || busy}>
                脱敏导出
              </Button>
            </div>
          </div>
          {sources.data?.rejectedCount ? (
            <Banner>已隔离 {sources.data.rejectedCount} 个无效来源。请检查来源配置，其余来源仍可使用。</Banner>
          ) : null}
          {sources.data?.readOnly ? <p role="status">资料库以只读方式打开，可以查看配置和目录。</p> : null}
          {sources.isPending ? (
            <p role="status">正在读取外部来源…</p>
          ) : sources.isError ? (
            <Banner tone="danger" action={<Button onClick={actions.retry}>重试读取来源</Button>}>
              无法读取外部 MCP 服务。{sources.errorMessage}
            </Banner>
          ) : (
            <DataTable
              label="外部 MCP 服务列表"
              scrollLabel="滚动查看外部 MCP 服务"
              rows={directory}
              rowKey={({ source }) => source.sourceId}
              empty={<p>还没有外部来源。添加服务或导入已有配置。</p>}
              columns={[
                {
                  id: "service",
                  header: "服务",
                  width: 220,
                  cell: ({ source }) => (
                    <Button
                      variant="ghost"
                      onClick={() => actions.select(source.sourceId)}
                      aria-label={`查看 ${source.displayName}`}
                    >
                      {source.displayName}
                    </Button>
                  ),
                },
                {
                  id: "transport",
                  header: "传输与地址",
                  width: 250,
                  cell: ({ source }) => (
                    <>
                      {source.configuration.transport} · <code>{address(source)}</code>
                    </>
                  ),
                },
                {
                  id: "state",
                  header: "连接状态",
                  width: 150,
                  cell: (entry) => (
                    <Badge tone={entry.state === "ready" ? "success" : "neutral"}>{states[entry.state]}</Badge>
                  ),
                },
                {
                  id: "auth",
                  header: "认证",
                  width: 160,
                  cell: (entry) => {
                    const config = entry.source.configuration;
                    return config.transport === "stdio"
                      ? entry.approved
                        ? "已授权执行"
                        : "待执行授权"
                      : config.authentication.kind === "none"
                        ? "无认证"
                        : config.authentication.kind === "environment"
                          ? "环境变量引用"
                          : (credentialStates[entry.credential.state] ?? entry.credential.state);
                  },
                },
                {
                  id: "checked",
                  header: "最近检查 / 目录",
                  width: 190,
                  cell: (entry) => {
                    if (catalog.isError || !catalog.data) return "目录状态待核实";
                    const items = catalog.data.entries.filter((item) => item.sourceId === entry.source.sourceId);
                    return (
                      <>
                        {entry.checkedAt ? formatVaultInstant(entry.checkedAt, zone) : "尚未检查"} ·{" "}
                        {items.filter((item) => item.selected).length}/{items.length} 已选择
                      </>
                    );
                  },
                },
              ]}
            />
          )}
        </section>
        {active ? (
          <section className="hu-card hu-stack" data-testid="mcp-source-detail">
            <div className="hu-card-head">
              <h2 ref={detailHeading} tabIndex={-1} title={active.source.displayName}>
                {active.source.displayName}
              </h2>
              <div className="row">
                <Button onClick={actions.edit} disabled={locked}>
                  编辑
                </Button>
                <Button
                  ref={deleteAction}
                  variant="danger"
                  disabled={locked}
                  onClick={() => actions.deleteSource(active.source)}
                >
                  删除
                </Button>
              </div>
            </div>
            <p>
              <code>{active.source.namespace}</code> · {active.source.enabled ? "已启用" : "未启用"} ·{" "}
              {states[active.state]}
            </p>
            <p>{active.diagnostic ?? active.checkedAt ?? "尚未检查连接"}</p>
            <KeyValueGrid
              items={[
                { label: "来源修订", value: active.source.revision },
                ...(active.execution
                  ? [
                      { label: "当前配置指纹", value: active.execution.configurationFingerprint, truncate: true },
                      {
                        label: "已授权指纹",
                        value: active.execution.authorizedFingerprint ?? "未授权",
                        truncate: true,
                      },
                    ]
                  : []),
                ...(active.exit
                  ? [
                      { label: "退出码", value: active.exit.code ?? "无" },
                      { label: "退出信号", value: active.exit.signal ?? "无" },
                      { label: "进程错误", value: active.exit.error ?? "无" },
                    ]
                  : []),
              ]}
            />
            {active.exit?.stderr && (
              <div>
                <h3>标准错误（已脱敏{active.exit.truncated ? "，已截断" : ""}）</h3>
                <pre tabIndex={0} aria-label="已脱敏的标准错误">
                  {active.exit.stderr}
                </pre>
                <CopyFeedbackButton
                  label="复制脱敏诊断"
                  text="复制脱敏诊断"
                  value={active.exit.stderr}
                  writeText={copyText}
                  successMessage="已复制脱敏诊断"
                  errorMessage="复制失败，请手动复制"
                />
              </div>
            )}
            <div className="row">
              <Button disabled={locked} onClick={() => void actions.check(active, "mcp.sources.check")}>
                检查连接
              </Button>
              <Button disabled={locked} onClick={() => void actions.check(active, "mcp.sources.reconnect")}>
                重新连接
              </Button>
              <Button disabled={locked} onClick={() => void actions.check(active, "mcp.sources.refresh")}>
                刷新目录
              </Button>
              <Button disabled={locked} onClick={() => actions.toggleEnabled(active.source)}>
                {active.source.enabled ? "停用来源" : "启用来源"}
              </Button>
            </div>
            <h3>认证与本机许可</h3>
            {active.execution?.authorizedFingerprint && !active.approved && !sources.data?.readOnly && (
              <Banner>现有许可与当前修订或配置不匹配。请重新核对命令和配置指纹后授权。</Banner>
            )}
            {active.source.configuration.transport === "stdio" ? (
              <Button disabled={locked} onClick={() => void actions.confirmApproval(active)}>
                {active.approved ? "撤销本机许可" : "核对命令并授权"}
              </Button>
            ) : auth?.kind === "none" ? (
              <p>无认证</p>
            ) : auth?.kind === "environment" ? (
              <p>
                环境变量引用 · <code>{auth.name}</code>
              </p>
            ) : (
              <>
                <p>
                  {credentialStates[active.credential.state] ?? active.credential.state}
                  {active.credential.account ? ` · ${active.credential.account}` : ""}
                </p>
                <div className="row">
                  <Button disabled={locked || !sources.data?.credentialHostAvailable} onClick={actions.bindCredential}>
                    {isOAuth ? "登录 OAuth" : "绑定认证"}
                  </Button>
                  {active.credential.account ? (
                    <Button disabled={locked} onClick={() => actions.removeBinding(active.source)}>
                      {isOAuth ? "注销 OAuth" : "移除绑定"}
                    </Button>
                  ) : null}
                </div>
              </>
            )}
            <Button onClick={() => actions.viewDirectory(active.source.sourceId)}>
              查看此来源的目录
            </Button>
          </section>
        ) : null}
      </div>
    </div>
  );
}
