import { McpLocalPortSchema, publicHostOrigin, type CapabilityCatalogEntry, type GatewayMcpStatus, type HostAccessStatus, type WorkbenchAccessKey, type McpEntryKind, type ToolAccessSnapshot } from "@huhu/contracts";
import { Badge, Button, ChoiceSwitch, CopyFeedbackButton, CrossfadeSwitch, DataTable, Dialog, EmptyState, Field, PageHead, Segmented } from "@huhu/ui";
import { Activity, Blocks, Code2, Command, Database, Folder, HeartPulse, Monitor, Play, Plug, Server, Settings, ShieldCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleProps } from "../contributions.js";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useHasCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { tGateway as g } from "../i18n/zh-CN.js";
import { host } from "../settings/host.js";
import { openSettings, type UiState } from "../state/ui-store.js";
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
export function GatewayModule({ section, ui }: ModuleProps & { ui: StoreApi<UiState> }) {
  const engine = useEngine();
  const canUpdatePolicy = useHasCapability("gateway.policy.update");
  const publicHost = useCapability<HostAccessStatus>("host.status");
  const qc = useQueryClient();
  const caps = useCapability<CapabilityCatalogEntry[]>("capabilities.list", { includeInactive: true });
  const gw = useCapability<{ mcp: GatewayMcpStatus; tokens: number; toolAccess: ToolAccessSnapshot; canManageToolPolicy: boolean }>("gateway.get", {});
  const canManagePolicy = canUpdatePolicy && gw.data?.canManageToolPolicy === true;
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
  const mcp = gw.data?.mcp;
  const canEditVault = vault.data?.readOnly === false;
  const toolPolicyRestriction = vault.data?.readOnly
    ? "Vault 以只读方式打开，可以查看已有授权。"
    : !canManagePolicy
      ? "当前浏览器连接可以查看内置工具授权。请在桌面工作台更改授权。"
      : canEditVault
        ? undefined
        : "Vault 状态暂不可用，工具授权无法修改。";
  const [configOpen, setConfigOpen] = useState(false);
  const [portDraft, setPortDraft] = useState("");
  const [invalidPort, setInvalidPort] = useState(false);
  const portId = useId();
  const portInput = useRef<HTMLInputElement>(null);
  async function configurePort(): Promise<void> {
    if (!mcp) return;
    const port = McpLocalPortSchema.safeParse(Number(portDraft));
    if (!port.success) {
      setInvalidPort(true);
      setError("请输入 1–65535 范围内且浏览器允许的 HTTP 端口。");
      portInput.current?.focus();
      return;
    }
    const status = await act<GatewayMcpStatus>("gateway.mcp.update", { enabled: mcp.enabled, port: port.data });
    if (status) setConfigOpen(false);
  }
  const listener = publicHost.data?.listener;
  const publicOrigin = listener && publicHostOrigin(listener, engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined);
  const mcpAddress = mcp?.enabled ? (publicOrigin ? publicOrigin + "/mcp" : publicHost.data?.localMcpUrl) : undefined;
  const clientConfig = mcpAddress ? JSON.stringify({ mcpServers: { huhu: { url: mcpAddress, headers: { Authorization: "Bearer <在“Host 与访问”中创建的 Tool Key>" } } } }, null, 2) : "";
  const all = caps.data ?? [];
  const open = all.filter((c) => c.exposed).length;
  const eligible = all.filter((c) => c.exposable).length;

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
      setInvoked({ ok: true, code: "OK", body: JSON.stringify(data, null, 2) ?? "null" });
    } catch (e) {
      setInvoked({ ok: false, code: e instanceof CapabilityError ? e.code : "ERROR", body: e instanceof Error ? e.message : String(e) });
    }
    await refresh();
  }

  const tester = (
    <section className="hu-panel-frame shell-capability-tester" id="capability-tester">
      <div className="shell-card-head">
        <h2>
          <Code2 size={17} aria-hidden /> {g.bench}
        </h2>
        <Badge>共享应用服务</Badge>
      </div>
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
    </section>
  );

  return (
    <div className="hu-module-layout" data-testid="gateway-module">
      <div className="hu-view-content interfaces-view">
        <PageHead eyebrow="ONE CAPABILITY, EVERYWHERE" title={TITLE[section] ?? TITLE["mcp"]!} description="统一注册、统一鉴权、统一应用服务。任何客户端都可以调用，无需绑定大模型。" />
        <div className="shell-system-scroll hu-scroll">
          {error ? (
            <div role="alert" className="hu-callout danger">
              <p>{error}</p>
            </div>
          ) : null}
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
                            <h2>公开 Host</h2>
                            <p>
                              {publicHost.data?.listener.state === "running"
                                ? `监听 ${publicHost.data.listener.bind}，端口 ${publicHost.data.listener.port}`
                                : publicHost.data?.listener.state === "error"
                                  ? publicHost.data.listener.message
                                  : publicHost.isPending
                                    ? "正在读取监听状态…"
                                    : "公开监听已停止。"}
                            </p>
                          </div>
                          <Button icon={Settings} onClick={() => openSettings(ui, "host-access")}>
                            Host 与访问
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
                        {(audit.data ?? []).length === 0 ? (
                          <EmptyState icon={Activity} title="还没有外部调用" />
                        ) : (
                          <DataTable
                            label="外部调用记录"
                            rows={(audit.data ?? []).slice(0, 500)}
                            rowKey={(r) => `${r.at}-${r.capability}-${r.entry}-${r.ms}`}
                            rowTestId="audit-row"
                            columns={[
                              { id: "at", header: "时间", width: 150, cell: (r) => r.at.slice(5, 19).replace("T", " ") },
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
                    <>
                      <section className="hu-card hu-gateway-overview">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Monitor size={26} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>Electron Desktop</h2>
                            <p>React Renderer → Typed Preload → Main Adapter → Engine（HTTP 能力调度）</p>
                          </div>
                          <Badge tone="success">Electron Vault 端口已接入</Badge>
                        </div>
                      </section>
                      <div className="shell-desktop-layer-grid">
                        {[
                          ["Renderer", Monitor, "React 视图与交互状态", "不直接访问文件、数据库、凭据或进程。"],
                          ["Preload Bridge", ShieldCheck, "窄接口 / 输入验证", "按能力提供类型化入口，禁止暴露任意 invoke。"],
                          ["Main / Runtime", Blocks, "装配 / 调度 / 生命周期", "Engine 在独立进程里托管插件与能力调度，Main 只负责窗口与系统集成。"],
                          ["Infrastructure", Database, "文件 / 进程 / 网络", "通过端口注入。其他宿主可以替换适配实现。"],
                        ].map(([title, Icon, strong, text]) => {
                          const I = Icon as typeof Monitor;
                          return (
                            <div className="hu-card shell-desktop-layer" key={String(title)}>
                              <I size={24} aria-hidden />
                              <h3>{String(title)}</h3>
                              <strong>{String(strong)}</strong>
                              <p>{String(text)}</p>
                            </div>
                          );
                        })}
                      </div>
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
                  ) : (
                    <>
                      <section className="hu-card hu-gateway-overview">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Plug size={24} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>MCP Server</h2>
                            <p>当前 Vault · Streamable HTTP · 能力按模块授权</p>
                          </div>
                          <Badge tone={open ? "success" : "neutral"}>{`可调用工具 ${open}/${eligible}`}</Badge>
                          <ChoiceSwitch checked={mcp?.enabled ?? false} label={g.mcpEnabled} onChange={(enabled) => void act("gateway.mcp.update", { enabled })} />
                        </div>
                        <p className="small muted">
                          {mcp?.enabled ? "使用 Tool Key 连接已开放的工具。" : "MCP 服务当前关闭。"}
                          {mcp?.enabled && publicOrigin && <code> {publicOrigin}/mcp · 公开</code>}
                          {publicHost.data?.localMcpUrl && (
                            <>
                              {" "}
                              <code>{publicHost.data.localMcpUrl} · 仅本机</code>
                            </>
                          )}
                        </p>
                        {mcp?.restartRequired && (
                          <p role="status" className="small muted">
                            重启 Engine 后将使用端口 {mcp.configuredPort}。
                          </p>
                        )}
                        <div className="shell-gateway-meta" data-control-toolbar="">
                          <button
                            type="button"
                            data-testid="gateway-mcp-config"
                            disabled={!mcp}
                            onClick={() => {
                              setPortDraft(String(mcp?.configuredPort ?? mcp?.activePort ?? ""));
                              setInvalidPort(false);
                              setError(null);
                              setConfigOpen(true);
                            }}
                          >
                            <Settings size={14} aria-hidden /> 配置本机端点
                          </button>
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
                          <button type="button" onClick={() => ui.getState().openModule("plugins")}>
                            <Blocks size={14} aria-hidden /> 管理所属插件
                          </button>
                        </div>
                      </section>
                      <Dialog
                        open={configOpen}
                        title="MCP 配置"
                        description="端口设置在 Engine 下次启动时生效。"
                        error={error}
                        onClose={() => setConfigOpen(false)}
                        testId="gateway-mcp-dialog"
                        actions={
                          <Button type="submit" form={portId}>
                            保存端口
                          </Button>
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
                            aria-invalid={invalidPort || undefined}
                            value={portDraft}
                            onChange={(event) => {
                              setPortDraft(event.target.value);
                              if (invalidPort) {
                                setInvalidPort(false);
                                setError(null);
                              }
                            }}
                          />
                        </form>
                      </Dialog>
                      <div className="hu-capabilities-toolbar">
                        <Segmented<McpTab> label="MCP 条目类型" value={mcpTab} onChange={setMcpTab} options={MCP_TABS} />
                      </div>
                      <McpSourcesPanel
                        kind={MCP_KIND[mcpTab]}
                        published={mcp?.enabled ?? false}
                        builtin={{ entries: caps.data, catalogFailed: caps.isError, policy: gw.data?.toolAccess, restriction: toolPolicyRestriction }}
                        resourcePanels={<SshHostGrants policy={gw.data?.toolAccess} writable={canEditVault && canUpdatePolicy} desktop={canManagePolicy} tokens={keys.data?.filter((key) => key.purpose === "tool")} />}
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
