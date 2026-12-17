import { McpLocalPortSchema, publicHostOrigin, type CapabilityCatalogEntry, type GatewayMcpStatus, type HostAccessStatus, type WorkbenchAccessKey, type McpEntryKind, type ToolAccessSnapshot } from "@huhu/contracts";
import { Disclosure, formatVaultInstant, Badge, Banner, Button, ChoiceSwitch, CopyFeedbackButton, CrossfadeSwitch, DataTable, Dialog, EmptyState, Field, PageHead, Segmented } from "@huhu/ui";
import { Activity, Blocks, Command, Folder, HeartPulse, Monitor, Play, Plug, Server, Settings, ShieldCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleProps } from "../contributions.js";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useHasCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";
import { tGateway as g } from "../i18n/zh-CN.js";
import { host } from "../settings/host.js";
import { openSettings, type UiState } from "../state/ui-store.js";
import { pluginInspection } from "../plugins/capability-link.js";
import { mcpAvailability, toolDirectory, toolStatus } from "./tool-directory.js";
import { CliSection } from "./CliSection.js";
import { SshHostGrants } from "./SshHostGrants.js";
import { McpSourcesPanel } from "./McpSourcesPanel.js";

interface AuditRow {
  at: string;
  entry: string;
  capability: string;
  code: string;
  ms: number;
}
function maskCredentialText(value: string) {
  return value.replace(/huhu_[\w-]{32}|Bearer\s+[^\s"]+/gi, "已隐藏");
}

function maskCredentials(key: string, value: unknown) {
  if (/^(?:password|passphrase|secret|token|(?:access|refresh|id)[_-]?token|authorization|cookie|api[_-]?key|private[_-]?key)$/i.test(key)) return "已隐藏";
  return typeof value === "string" ? maskCredentialText(value) : value;
}

type Verdict = { found: boolean; identities: { identity: string; allowed: boolean; reason: string }[] };

type McpTab = "tools" | "resources" | "templates" | "prompts";
const MCP_TABS: { value: McpTab; label: string }[] = [
  { value: "tools", label: "Tools" },
  { value: "resources", label: "Resources" },
  { value: "templates", label: "Templates" },
  { value: "prompts", label: "Prompts" },
];
const MCP_KIND: Record<McpTab, McpEntryKind> = { tools: "tool", resources: "resource", templates: "resource-template", prompts: "prompt" };
const TITLE: Record<string, string> = { mcp: "HUHU MCP 服务", cli: "CLI 命令行", server: "服务端", desktop: "桌面宿主" };

/** 能力网关（原型 Interfaces）：MCP / CLI / 服务端 / 桌面宿主四个分区。不可开放的能力（保险箱明文、Agent/SSH 执行）没有开关。 */
export function GatewayModule({ section, ui, onNavigate }: ModuleProps & { ui: StoreApi<UiState> }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const desktop = engine.endpoint.host.kind === "desktop";
  function inspectPlugin(plugin: string, capability: string) {
    pluginInspection.set(engine, { plugin, capability });
    if (onNavigate) onNavigate("plugins", "installed");
    else ui.getState().openModule("plugins");
  }
  const canConfigure = useHasCapability("gateway.mcp.update");
  const canUpdatePolicy = useHasCapability("gateway.policy.update");
  const publicHost = useCapability<HostAccessStatus>("host.status");
  const qc = useQueryClient();
  const caps = useCapability<CapabilityCatalogEntry[]>("capabilities.list", { includeInactive: true });
  const gw = useCapability<{ mcp: GatewayMcpStatus; tokens: number; toolAccess: ToolAccessSnapshot; canManageToolPolicy: boolean }>("gateway.get", {});
  const canManagePolicy = !gw.isError && canUpdatePolicy && gw.data?.canManageToolPolicy === true;
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const keys = useCapability<WorkbenchAccessKey[]>("access.keys.list");
  const cancelDanger = useRef<HTMLButtonElement>(null);
  const [clearingAudit, setClearingAudit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mcpTab, setMcpTab] = useState<McpTab>("tools");
  const [bench, setBench] = useState("");
  const [argsText, setArgsText] = useState("{}");
  const [invoked, setInvoked] = useState<{ ok: boolean; code: string; body: string } | null>(null);
  const audit = useCapability<AuditRow[]>("gateway.audit.list", {});
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  async function act<T>(cap: string, input: unknown): Promise<T | null> {
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }
  const mcp = gw.isError ? undefined : gw.data?.mcp;
  const hostStatus = publicHost.isError ? undefined : publicHost.data;
  const service = mcpAvailability(mcp, hostStatus);
  const canEditVault = !vault.isError && vault.data?.readOnly === false;
  const canEditMcp = canConfigure && canEditVault && !!mcp;
  const mcpPlugin = caps.isError ? undefined : caps.data?.find((entry) => entry.name === "mcp.sources.list" && entry.plugin === "mcp");
  const canStart = !!mcp?.activePort && mcpPlugin?.availability === "active";
  const [requested, setRequested] = useState<boolean | null>(null);
  const cancelToggle = useRef<HTMLButtonElement>(null);
  const toolPolicyRestriction = vault.data?.readOnly
    ? "资料库以只读方式打开，可以查看已有授权。"
    : !canEditVault || !gw.data || gw.isError
      ? "资料库或网关状态暂不可用，工具授权无法修改。"
      : !canManagePolicy
        ? "当前浏览器连接可以查看内置工具授权。请在桌面工作台更改授权。"
        : undefined;
  const [configOpen, setConfigOpen] = useState(false);
  const [savingPort, setSavingPort] = useState(false);
  const portWrite = useRef(false);
  const [portDraft, setPortDraft] = useState("");
  const [invalidPort, setInvalidPort] = useState(false);
  const portId = useId();
  const portInput = useRef<HTMLInputElement>(null);
  async function updateMcp(enabled: boolean, port?: number): Promise<void> {
    if (!canEditMcp || portWrite.current || (enabled && !canStart && port === undefined)) return;
    portWrite.current = true;
    setSavingPort(true);
    try {
      if (await act<GatewayMcpStatus>("gateway.mcp.update", { enabled, ...(port !== undefined && { port }) })) {
        setConfigOpen(false);
        setRequested(null);
      }
    } finally {
      portWrite.current = false;
      setSavingPort(false);
    }
  }
  function closeConfiguration() {
    if (portWrite.current) return;
    setConfigOpen(false);
    setRequested(null);
    setInvalidPort(false);
    setError(null);
  }
  async function configurePort(): Promise<void> {
    if (!mcp || !canEditMcp || portWrite.current) return;
    const port = McpLocalPortSchema.safeParse(Number(portDraft));
    if (!port.success) {
      setInvalidPort(true);
      setError("请输入 1–65535 范围内且浏览器允许的 HTTP 端口。");
      portInput.current?.focus();
      return;
    }
    await updateMcp(mcp.enabled, port.data);
  }
  const listener = hostStatus?.listener;
  const publicOrigin = listener && publicHostOrigin(listener, engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined);
  const mcpAddress = service === "ready" ? (publicOrigin ? publicOrigin + "/mcp" : hostStatus?.localMcpUrl) : undefined;
  const clientConfig = mcpAddress ? JSON.stringify({ mcpServers: { huhu: { url: mcpAddress, headers: { Authorization: "Bearer <在“网页与远程访问”中创建的外部工具访问密钥>" } } } }, null, 2) : "";
  const eligible = caps.data?.filter((entry) => entry.exposable);
  const readyPolicy = !gw.isError && gw.data?.toolAccess?.state === "ready" ? gw.data.toolAccess : undefined;
  const sshHosts = readyPolicy?.resources?.["ssh.hosts"]?.length ?? 0;
  const callable = !caps.isError && eligible && readyPolicy && service !== "unknown" ? toolDirectory(eligible, undefined, []).rows.filter((row) => toolStatus(row, service, sshHosts) === "可调用").length : undefined;
  const serviceLabel = service === "ready" ? "已运行" : service === "closed" ? "已关闭" : "状态待核实";

  const argsError = (() => {
    try {
      const v: unknown = JSON.parse(argsText);
      return v !== null && typeof v === "object" && !Array.isArray(v) ? null : "参数必须是 JSON 对象";
    } catch {
      return "不是合法的 JSON";
    }
  })();
  async function invoke(): Promise<void> {
    if (argsError || !bench.trim()) return;
    try {
      const data = await engine.call<unknown>(bench.trim(), JSON.parse(argsText), { write: true });
      setInvoked({ ok: true, code: "OK", body: JSON.stringify(data, maskCredentials, 2) ?? "null" });
    } catch (e) {
      setInvoked({ ok: false, code: e instanceof CapabilityError ? e.code : "ERROR", body: maskCredentialText(e instanceof Error ? e.message : String(e)) });
    }
    await refresh();
  }

  const tester = desktop ? (
    <div className="hu-panel-frame shell-capability-tester" role="group" aria-label="开发者测试台">
      <Disclosure label="开发者测试台">
        <p className="hu-hint-text">{g.benchHint}</p>
        <form
          className="shell-tester-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void act<Verdict>("gateway.check", { capability: bench.trim() }).then((r) => setVerdict(r));
          }}
        >
          <div className="hu-stack">
            <Field label="能力">
              <input
                aria-label={g.bench}
                placeholder="tasks.create"
                value={bench}
                onChange={(e) => {
                  setBench(e.target.value);
                  setInvoked(null);
                  setVerdict(null);
                }}
              />
            </Field>
            <Button type="submit" variant="primary" icon={Play} disabled={!bench.trim()}>
              {g.check}
            </Button>
          </div>
          <div className="shell-tester-output">
            {verdict ? (
              verdict.found ? (
                verdict.identities.map((v) => (
                  <div key={v.identity} className="row" data-testid="bench-row" data-identity={v.identity} data-allowed={v.allowed}>
                    <strong>{v.identity}</strong>
                    <Badge tone={v.allowed ? "success" : "danger"}>{v.allowed ? g.allowed : g.denied}</Badge>
                    <span className="small muted">{v.reason}</span>
                  </div>
                ))
              ) : (
                <p role="status" data-testid="bench-notfound">
                  {g.notFound}
                </p>
              )
            ) : (
              <div className="shell-tester-empty">
                <Plug size={27} aria-hidden />
                <p>
                  选择能力并发起检查
                  <br />
                  这里会显示每个入口是否允许调用
                </p>
              </div>
            )}
          </div>
        </form>
        <form
          className="tester-invoke"
          onSubmit={(e) => {
            e.preventDefault();
            void invoke();
          }}
        >
          <Field label="参数（JSON）" error={argsError}>
            <textarea aria-label="调用参数 JSON" rows={5} spellCheck={false} className="mono" value={argsText} onChange={(e) => (setArgsText(e.target.value), setInvoked(null))} />
          </Field>
          <div className="row">
            <Button type="submit" variant="primary" icon={Play} disabled={!bench.trim() || argsError !== null} data-testid="bench-invoke">
              调用
            </Button>
            <span className="small muted">测试台以桌面身份调用，与外部开放状态无关；写入类调用会真实执行。</span>
          </div>
          {invoked ? (
            <div className="shell-tester-output" data-testid="bench-result" data-ok={invoked.ok}>
              <Badge tone={invoked.ok ? "success" : "danger"}>{invoked.ok ? "成功" : `失败 · ${invoked.code}`}</Badge>
              <pre className="code-block">{invoked.body}</pre>
            </div>
          ) : null}
        </form>
      </Disclosure>
    </div>
  ) : null;

  return (
    <div className="hu-module-layout" data-testid="gateway-module">
      <div className="hu-view-content shell-interfaces-view">
        <PageHead title={TITLE[section] ?? TITLE["mcp"]!} />
        <div className="shell-system-scroll hu-scroll">
          {error && !configOpen && requested === null && !clearingAudit ? (
            <div role="alert" className="hu-callout danger">
              <p>{error}</p>
            </div>
          ) : null}
          {(gw.isError || publicHost.isError || vault.isError) && (
            <Banner tone="danger" action={<Button onClick={() => void refresh()}>重试读取状态</Button>}>
              {gw.isError ? "无法读取网关状态。" : publicHost.isError ? "无法读取宿主监听状态。" : "无法读取资料库状态。"}
            </Banner>
          )}
          <CrossfadeSwitch
            activeKey={TITLE[section] ? section : "mcp"}
            paneClassName="hu-stack"
            panes={[
              {
                key: TITLE[section] ? section : "mcp",
                node:
                  section === "cli" ? (
                    <CliSection />
                  ) : section === "server" ? (
                    <>
                      <section className="hu-card hu-gateway-overview">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Server size={24} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>浏览器访问</h2>
                            <p>
                              {publicHost.isError
                                ? "监听状态未知。"
                                : publicHost.data?.listener.state === "running"
                                  ? `监听 ${publicHost.data.listener.bind}，端口 ${publicHost.data.listener.port}`
                                  : publicHost.data?.listener.state === "error"
                                    ? publicHost.data.listener.message
                                    : publicHost.isPending
                                      ? "正在读取监听状态…"
                                      : publicHost.data?.listener.state === "starting"
                                        ? "正在启动…"
                                        : publicHost.data?.listener.state === "closing"
                                          ? "正在停止…"
                                          : "浏览器访问已停止。"}
                            </p>
                          </div>
                          <Button icon={Settings} onClick={() => openSettings(ui, "host-access")}>
                            网页与远程访问
                          </Button>
                        </div>
                      </section>
                      <section className="hu-panel-frame" data-testid="gateway-audit">
                        <div className="shell-card-head">
                          <h2>调用记录</h2>
                          <Button
                            disabled={(audit.data ?? []).length === 0}
                            data-testid="audit-clear"
                            onClick={() => {
                              setError(null);
                              setClearingAudit(true);
                            }}
                          >
                            清空
                          </Button>
                        </div>
                        <p className="hu-hint-text">只记录外部入口（CLI / MCP / HTTP）的调用：时间、入口、能力、结果与耗时，不含输入内容。</p>
                        {audit.isError ? (
                          <Banner tone="danger" action={<Button onClick={() => void audit.refetch()}>重试读取记录</Button>}>
                            无法读取调用记录。
                          </Banner>
                        ) : audit.isPending ? (
                          <p role="status">正在读取调用记录…</p>
                        ) : (audit.data ?? []).length === 0 ? (
                          <EmptyState icon={Activity} title="还没有外部调用" />
                        ) : (
                          <DataTable
                            label="外部调用记录"
                            rows={(audit.data ?? []).slice(0, 500)}
                            rowKey={(r) => `${r.at}-${r.capability}-${r.entry}-${r.ms}`}
                            rowTestId="audit-row"
                            columns={[
                              { id: "at", header: "时间", width: 185, cell: (r) => formatVaultInstant(r.at, zone, { seconds: true }) },
                              { id: "entry", header: "入口", width: 90, cell: (r) => r.entry },
                              { id: "capability", header: "能力", width: 260, cell: (r) => <code>{r.capability}</code> },
                              { id: "code", header: "结果", width: 130, cell: (r) => <Badge tone={r.code === "OK" ? "success" : "danger"}>{r.code}</Badge> },
                              { id: "ms", header: "耗时", width: 90, cell: (r) => `${r.ms} ms` },
                            ]}
                          />
                        )}
                      </section>
                      {tester}
                    </>
                  ) : section === "desktop" ? (
                    !desktop ? (
                      <Banner>本机交互入口仅在桌面工作台可用。</Banner>
                    ) : (
                      <>
                        <section className="hu-card hu-gateway-overview">
                          <div className="row">
                            <span className="shell-plugin-large-icon">
                              <Monitor size={26} aria-hidden />
                            </span>
                            <div className="hu-flex-fill">
                              <h2>本机工作台</h2>
                              <p>从系统文件管理器打开资料库，或前往设置调整连接。</p>
                            </div>
                          </div>
                        </section>
                        <section className="hu-panel-frame shell-system-section">
                          <div className="shell-card-head">
                            <h2>桌面交互入口</h2>
                          </div>
                          <div className="shell-desktop-action-grid">
                            <Button icon={Folder} onClick={() => openSettings(ui, "vault")}>
                              Vault配置
                            </Button>
                            <Button icon={Command} onClick={() => ui.getState().setPaletteOpen(true)}>
                              命令面板
                            </Button>
                            <Button icon={Blocks} onClick={() => ui.getState().openModule("plugins")}>
                              插件生命周期
                            </Button>
                            <Button icon={HeartPulse} onClick={() => ui.getState().openModule("health")}>
                              宿主诊断
                            </Button>
                          </div>
                        </section>
                      </>
                    )
                  ) : (
                    <>
                      <section className="hu-card hu-gateway-overview hu-mcp-overview" aria-label="MCP 服务概览">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Plug size={24} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>MCP Server</h2>
                            <p>
                              当前资料库 · {desktop ? `本机端口 ${mcp?.activePort ?? "未就绪"}` : "浏览器连接"} · {serviceLabel}
                            </p>
                          </div>
                          <Badge tone={callable ? "success" : "neutral"}>{callable === undefined ? "内置工具可调用数待核实" : `内置可调用工具 ${callable}/${eligible?.length}`}</Badge>
                          <ChoiceSwitch
                            checked={mcp?.enabled ?? false}
                            label={g.mcpEnabled}
                            disabled={!canEditMcp || savingPort || (!mcp?.enabled && !canStart)}
                            onChange={(enabled) => {
                              setError(null);
                              setRequested(enabled);
                            }}
                          />
                        </div>
                        <p className="small muted">
                          {service === "ready" ? "使用外部工具访问密钥连接已开放的工具。" : service === "closed" ? "MCP 服务当前关闭。可先查看目录和开放选择。" : "入口尚未就绪，暂不能复制配置。"}
                          {service === "ready" && publicOrigin && <code> {publicOrigin}/mcp · 公开</code>}
                          {service === "ready" && hostStatus?.localMcpUrl && <code> {hostStatus.localMcpUrl} · 仅本机</code>}
                        </p>
                        {!mcp?.enabled && mcpPlugin?.availability !== "active" && !caps.isPending && (
                          <Banner>{mcpPlugin?.availability === "plugin-disabled" ? "MCP 插件已停用。请先在“管理所属插件”中启用，再启动服务。" : "尚未确认 MCP 插件可运行，请检查所属插件及能力目录。"}</Banner>
                        )}
                        {desktop && mcp && !mcp.activePort && <Banner>当前端口不能用于 MCP。请配置本机端口并重新启动。</Banner>}
                        {listener?.state === "error" && <Banner tone="danger">浏览器访问异常。{listener.message}</Banner>}
                        {mcp?.restartRequired && (
                          <p role="status" className="small muted">
                            下次启动后将使用端口 {mcp.configuredPort}。
                          </p>
                        )}
                        <div className="shell-gateway-meta" data-control-toolbar="">
                          <Button
                            icon={Settings}
                            data-testid="gateway-mcp-config"
                            disabled={!canEditMcp || savingPort}
                            onClick={() => {
                              setPortDraft(String(mcp?.configuredPort ?? mcp?.activePort ?? ""));
                              setInvalidPort(false);
                              setError(null);
                              setConfigOpen(true);
                            }}
                          >
                            配置本机端口
                          </Button>
                          <div data-testid="gateway-mcp-copy">
                            <CopyFeedbackButton
                              key={mcpAddress}
                              label="复制客户端配置"
                              text="复制客户端配置"
                              disabled={!mcpAddress}
                              value={clientConfig}
                              writeText={host()?.copyText}
                              successMessage="客户端配置已复制"
                              errorMessage="复制失败：剪贴板不可用"
                            />
                          </div>
                          <Button icon={Blocks} onClick={() => inspectPlugin("mcp", "mcp.sources.list")}>
                            管理所属插件
                          </Button>
                        </div>
                      </section>
                      <Dialog
                        open={requested !== null}
                        title={requested ? "启动 MCP 服务？" : "停止 MCP 服务？"}
                        initialFocusRef={cancelToggle}
                        busy={savingPort}
                        error={error}
                        onClose={closeConfiguration}
                        actions={
                          <>
                            <Button ref={cancelToggle} disabled={savingPort} onClick={closeConfiguration}>
                              取消
                            </Button>
                            <Button variant="primary" disabled={!canEditMcp || requested === null || (requested && !canStart)} loading={savingPort} onClick={() => requested !== null && void updateMcp(requested)}>
                              {requested ? "启动服务" : "停止服务"}
                            </Button>
                          </>
                        }
                      >
                        <p>{requested ? "持有有效外部工具访问密钥的客户端可按当前资料库授权调用已开放的工具。" : "客户端将无法通过 MCP 调用当前资料库的工具。已保存的开放选择会保留。"}</p>
                      </Dialog>
                      <Dialog
                        open={configOpen}
                        initialFocusRef={portInput}
                        title="MCP 配置"
                        description="端口设置在应用下次启动时生效。"
                        error={error}
                        busy={savingPort}
                        onClose={closeConfiguration}
                        testId="gateway-mcp-dialog"
                        actions={
                          <>
                            <Button disabled={savingPort} onClick={closeConfiguration}>
                              取消
                            </Button>
                            <Button variant="primary" type="submit" form={portId} loading={savingPort} disabled={!canEditMcp}>
                              保存端口
                            </Button>
                          </>
                        }
                      >
                        <form
                          id={portId}
                          className="hu-field"
                          noValidate
                          onSubmit={(event) => {
                            event.preventDefault();
                            void configurePort();
                          }}
                        >
                          <label className="hu-field-label" htmlFor={`${portId}-value`}>
                            本机端口
                          </label>
                          <input
                            id={`${portId}-value`}
                            ref={portInput}
                            type="number"
                            required
                            min={1}
                            max={65535}
                            step={1}
                            aria-invalid={invalidPort}
                            aria-describedby={`${portId}-hint`}
                            disabled={savingPort}
                            value={portDraft}
                            onChange={(event) => {
                              setPortDraft(event.target.value);
                              if (invalidPort) {
                                setInvalidPort(false);
                                setError(null);
                              }
                            }}
                          />
                          <span className="hu-hint-text" id={`${portId}-hint`}>
                            取值为 1–65535，需使用浏览器允许的 HTTP 端口。
                          </span>
                        </form>
                      </Dialog>
                      <div className="hu-capabilities-toolbar">
                        <Segmented<McpTab> label="MCP 条目类型" value={mcpTab} onChange={setMcpTab} options={MCP_TABS} />
                      </div>
                      <McpSourcesPanel
                        kind={MCP_KIND[mcpTab]}
                        service={service}
                        builtin={{
                          entries: caps.data,
                          catalogFailed: caps.isError,
                          policy: gw.isError ? undefined : gw.data?.toolAccess,
                          restriction: toolPolicyRestriction,
                          onInspect: inspectPlugin,
                        }}
                        resourcePanels={
                          <SshHostGrants
                            policy={gw.isError ? undefined : gw.data?.toolAccess}
                            writable={canEditVault && canManagePolicy}
                            desktop={canManagePolicy}
                            tokens={keys.isError ? null : keys.data?.filter((key) => key.purpose === "tool")}
                          />
                        }
                      />
                      <div className="hu-callout shell-system-note">
                        <ShieldCheck size={17} aria-hidden />
                        <p>发现工具与调用都会检查模块状态和工具开放设置。任务派遣需要单独授权，执行回执由所属模块签收。</p>
                      </div>
                      {tester}
                    </>
                  ),
              },
            ]}
          />
        </div>
        <Dialog
          open={clearingAudit}
          title="清空网关调用记录？"
          initialFocusRef={cancelDanger}
          error={error}
          busy={deleting}
          onClose={() => {
            setClearingAudit(false);
          }}
          actions={
            <>
              <Button
                ref={cancelDanger}
                disabled={deleting}
                onClick={() => {
                  setClearingAudit(false);
                }}
              >
                取消
              </Button>
              <Button
                variant="danger"
                loading={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    const result = await act("gateway.audit.clear", {});
                    if (result !== null) {
                      setClearingAudit(false);
                    }
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                确认清空
              </Button>
            </>
          }
        >
          <p>该操作会移除现有调用记录。</p>
        </Dialog>
      </div>
    </div>
  );
}
