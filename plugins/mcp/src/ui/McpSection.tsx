import {
  McpLocalPortSchema,
  publicHostOrigin,
  type CapabilityCatalogEntry,
  type GatewayMcpStatus,
  type HostAccessStatus,
  type WorkbenchAccessKey,
  type McpEntryKind,
  type ToolAccessSnapshot,
} from "@huhu/contracts";
import {
  Badge,
  Banner,
  Button,
  ChoiceSwitch,
  CopyFeedbackButton,
  Dialog,
  KeyValueGrid,
  Segmented,
  useCrossfadePaneActive,
} from "@huhu/ui";
import { Blocks, Plug, Settings, ShieldCheck } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  host,
  type ContributionRegistry,
  catalogReturn,
  tGateway as g,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useEngineEvents,
  useHasCapability,
  queryKey,
  useQueryClient,
  type ModuleProps,
  pluginInspection,
} from "@huhu/workbench";
import { mcpAvailability, toolDirectory, toolStatus } from "./tool-directory.js";
import { McpSourcesPanel } from "./McpSourcesPanel.js";
import { currentPublicCatalogView, rememberPublicCatalogView, takePublicCatalogView } from "./public-catalog-view.js";
import "./tool-directory.css";

type Page = "policy" | "directory" | "sources";
const pages: { value: Page; label: string }[] = [
  { value: "policy", label: "服务与策略" },
  { value: "directory", label: "工具目录" },
  { value: "sources", label: "外部来源" },
];
type McpTab = "tools" | "resources" | "templates" | "prompts";
const MCP_TABS: { value: McpTab; label: string }[] = [
  { value: "tools", label: "工具" },
  { value: "resources", label: "资源" },
  { value: "templates", label: "资源模板" },
  { value: "prompts", label: "提示词" },
];
const MCP_KIND: Record<McpTab, McpEntryKind> = {
  tools: "tool",
  resources: "resource",
  templates: "resource-template",
  prompts: "prompt",
};

export function McpSection({
  onNavigate,
  registry,
}: Pick<ModuleProps, "onNavigate"> & { registry: ContributionRegistry }) {
  const engine = useEngine();
  const { grantPanels } = useSyncExternalStore(registry.subscribe, registry.getSnapshot, registry.getSnapshot);
  const active = useCrossfadePaneActive();
  const [page, setPage] = useState<Page>(() => (catalogReturn.has(engine) ? "directory" : "policy"));
  const [openedCatalog, setOpenedCatalog] = useState(page !== "policy");
  const [restoredPublicQuery, setRestoredPublicQuery] = useState<string>();
  const publicFilter = useRef<string | null>(null);
  const rememberFilter = useCallback((name: string | null) => {
    publicFilter.current = name;
  }, []);
  const recoveringView = useRef<AbortController | undefined>(undefined);
  function selectPage(next: Page) {
    // User navigation takes precedence over a late read-only recovery.
    recoveringView.current?.abort();
    recoveringView.current = undefined;
    if (next !== "policy") setOpenedCatalog(true);
    setPage(next);
  }
  function inspectPlugin(plugin: string, capability: string) {
    pluginInspection.set(engine, { plugin, capability });
    onNavigate?.("plugins", "installed");
  }
  const desktop = engine.endpoint.host.kind === "desktop";
  const canConfigure = useHasCapability("gateway.mcp.update");
  const canUpdatePolicy = useHasCapability("gateway.policy.update");
  // The same discovered-capabilities query already used by both checks.
  // Observe its readiness, rather than interpreting a missing value as denial.
  const discovered = useDiscoveredCapabilities();
  const publicHost = useCapability<HostAccessStatus>("host.status");
  const qc = useQueryClient();
  const caps = useCapability<CapabilityCatalogEntry[]>("capabilities.list", { includeInactive: true });
  const gw = useCapability<{
    mcp: GatewayMcpStatus;
    tokens: number;
    toolAccess: ToolAccessSnapshot;
    canManageToolPolicy: boolean;
  }>("gateway.get", {});
  const canManagePolicy = !gw.isError && canUpdatePolicy && gw.data?.canManageToolPolicy === true;
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const keys = useCapability<WorkbenchAccessKey[]>("access.keys.list");
  const [error, setError] = useState<string | null>(null);
  const [mcpTab, setMcpTab] = useState<McpTab>("tools");
  useLayoutEffect(() => {
    if (active && catalogReturn.has(engine)) {
      selectPage("directory");
      setMcpTab("tools");
    }
  }, [active, engine]);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const mcp = gw.isError ? undefined : gw.data?.mcp;
  const hostStatus = publicHost.isError ? undefined : publicHost.data;
  const service = mcpAvailability(mcp, hostStatus);
  const canEditVault = !vault.isError && vault.data?.readOnly === false;
  // Policy changes may reset vault.info before gateway.get has refreshed.
  // Distinguish incomplete observations from definitive denial; neither is writable.
  const authorizationPending =
    !gw.isError &&
    !vault.isError &&
    !discovered.isError &&
    (gw.data === undefined || gw.data.canManageToolPolicy === true) &&
    (vault.data === undefined || vault.data.readOnly === false) &&
    (discovered.data === undefined || canUpdatePolicy) &&
    (gw.data === undefined || vault.data === undefined || discovered.data === undefined);

  useEngineEvents((event) => {
    if (
      event.type !== "knowledge.policyChanged" ||
      !active ||
      page !== "directory" ||
      mcpTab !== "tools" ||
      !canManagePolicy ||
      !canEditVault ||
      gw.data?.toolAccess.state !== "ready" ||
      caps.isError ||
      !caps.data
    )
      return;
    // Only the current authorized pane's public builtin filter. Other text,
    // selections, external source data, mutations and authorization are reset
    // by the existing policy boundary just as before.
    const name = publicFilter.current;
    const builtin =
      name && caps.data.some((entry) => entry.name === name && entry.exposable && entry.availability === "active")
        ? name
        : null;
    rememberPublicCatalogView(engine, builtin);
  });
  useLayoutEffect(() => {
    if (!active || catalogReturn.has(engine)) return;
    const intent = takePublicCatalogView(engine);
    if (!intent) return;
    const controller = new AbortController();
    recoveringView.current = controller;
    // Only the four exact existing authority reads. Cancel observations that
    // started before the policy boundary, then re-read once through the usual
    // query owners, so the restored view uses those same current values.
    void (async () => {
      const keys = [
        queryKey(engine.vaultId, "vault.info"),
        queryKey(engine.vaultId, "gateway.get"),
        queryKey(engine.vaultId, "capabilities.list", { includeInactive: true }),
        queryKey(engine.vaultId, "capabilities.discovered", { connection: engine.connectionGeneration }),
      ];
      await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey, exact: true })));
      if (
        controller.signal.aborted ||
        recoveringView.current !== controller ||
        !currentPublicCatalogView(engine, intent)
      )
        return;
      const [freshVault, freshGateway, freshCatalog, freshDiscovered] = await Promise.all([
        vault.refetch({ cancelRefetch: true, throwOnError: true }),
        gw.refetch({ cancelRefetch: true, throwOnError: true }),
        caps.refetch({ cancelRefetch: true, throwOnError: true }),
        discovered.refetch({ cancelRefetch: true, throwOnError: true }),
      ]);
      if (
        controller.signal.aborted ||
        recoveringView.current !== controller ||
        !currentPublicCatalogView(engine, intent) ||
        !freshVault.isSuccess ||
        freshVault.data?.readOnly !== false ||
        !freshGateway.isSuccess ||
        freshGateway.data?.canManageToolPolicy !== true ||
        freshGateway.data.toolAccess?.state !== "ready" ||
        !freshDiscovered.isSuccess ||
        !freshDiscovered.data?.some(({ name }) => name === "gateway.policy.update") ||
        !freshCatalog.isSuccess ||
        !freshCatalog.data ||
        (intent.capability !== null &&
          !freshCatalog.data.some(
            (entry) => entry.name === intent.capability && entry.exposable && entry.availability === "active",
          ))
      )
        return;
      setRestoredPublicQuery(intent.capability ?? "");
      setOpenedCatalog(true);
      setPage("directory");
      setMcpTab("tools");
    })()
      .catch(() => {
        // Unknown/denied authority leaves the default page. No old view data or
        // previous policy receipt is published by this optional route recovery.
      })
      .finally(() => {
        if (recoveringView.current === controller) recoveringView.current = undefined;
      });
    return () => controller.abort();
  }, [active, engine, qc, vault.refetch, gw.refetch, caps.refetch, discovered.refetch]);

  useLayoutEffect(() => {
    if (openedCatalog && page === "directory" && restoredPublicQuery !== undefined) {
      // The synchronously mounted tool pane consumed its initial query.
      // Never leave a second initial-value handoff for later user navigation.
      setRestoredPublicQuery(undefined);
    }
  }, [openedCatalog, page, restoredPublicQuery]);

  const canEditMcp = canConfigure && canEditVault && !!mcp;
  const mcpPlugin = caps.isError
    ? undefined
    : caps.data?.find((entry) => entry.name === "mcp.sources.list" && entry.plugin === "mcp");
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
      setError(null);
      await engine.call<GatewayMcpStatus>(
        "gateway.mcp.update",
        { enabled, ...(port !== undefined && { port }) },
        { write: true },
      );
      await refresh();
      setConfigOpen(false);
      setRequested(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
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
  const publicOrigin =
    listener &&
    publicHostOrigin(listener, engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined);
  const mcpAddress = service === "ready" ? (publicOrigin ? publicOrigin + "/mcp" : hostStatus?.localMcpUrl) : undefined;
  const clientConfig = mcpAddress
    ? JSON.stringify(
        {
          mcpServers: {
            huhu: {
              url: mcpAddress,
              headers: { Authorization: "Bearer <在“网页与远程访问”中创建的外部工具访问密钥>" },
            },
          },
        },
        null,
        2,
      )
    : "";
  const eligible = useMemo(() => caps.data?.filter((entry) => entry.exposable), [caps.data]);
  const readyPolicy = !gw.isError && gw.data?.toolAccess?.state === "ready" ? gw.data.toolAccess : undefined;
  const sshHosts = readyPolicy?.resources?.["ssh.hosts"]?.length ?? 0;
  const callable = useMemo(
    () =>
      !caps.isError && eligible && readyPolicy && service !== "unknown"
        ? toolDirectory(eligible, undefined, []).rows.filter((row) => toolStatus(row, service, sshHosts) === "可调用")
            .length
        : undefined,
    [caps.isError, eligible, readyPolicy, service, sshHosts],
  );
  const serviceLabel = service === "ready" ? "已运行" : service === "closed" ? "已关闭" : "状态待核实";

  return (
    <>
      <Segmented<Page> label="MCP 子页签" value={page} onChange={selectPage} options={pages} />
      {(gw.isError || publicHost.isError || vault.isError) && (
        <Banner tone="danger" action={<Button onClick={() => void refresh()}>重试读取状态</Button>}>
          {gw.isError ? "无法读取网关状态。" : publicHost.isError ? "无法读取宿主监听状态。" : "无法读取资料库状态。"}
        </Banner>
      )}
      <div hidden={page !== "policy"}>
        <div className="hu-stack">
          <section className="hu-card hu-mcp-overview" aria-label="MCP 服务概览">
            <div className="row">
              <span className="hu-mcp-icon">
                <Plug size={24} aria-hidden />
              </span>
              <div className="hu-flex-fill">
                <h2>MCP 服务</h2>
                <p>
                  当前资料库 · {desktop ? `本机端口 ${mcp?.activePort ?? "未就绪"}` : "浏览器连接"} · {serviceLabel}
                </p>
              </div>
              <Badge tone={callable ? "success" : "neutral"}>
                {callable === undefined ? "内置工具可调用数待核实" : `内置可调用工具 ${callable}/${eligible?.length}`}
              </Badge>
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
            <KeyValueGrid
              items={[
                {
                  label: "Web 密钥",
                  value:
                    keys.isError || !keys.data ? "待核实" : keys.data.filter((key) => key.purpose === "web").length,
                },
                {
                  label: "工具密钥",
                  value:
                    keys.isError || !keys.data ? "待核实" : keys.data.filter((key) => key.purpose === "tool").length,
                },
                { label: "任务委派", value: "需单独授权" },
              ]}
            />
            <p className="small muted">
              {service === "ready"
                ? "使用外部工具访问密钥连接已开放的工具。"
                : service === "closed"
                  ? "MCP 服务当前关闭。可先查看目录和开放选择。"
                  : "入口尚未就绪，暂不能复制配置。"}
              {service === "ready" && publicOrigin && <code> {publicOrigin}/mcp · 公开</code>}
              {service === "ready" && hostStatus?.localMcpUrl && <code> {hostStatus.localMcpUrl} · 仅本机</code>}
            </p>
            {!mcp?.enabled && mcpPlugin?.availability !== "active" && !caps.isPending && (
              <Banner>
                {mcpPlugin?.availability === "plugin-disabled"
                  ? "MCP 插件已停用。请先在“管理所属插件”中启用，再启动服务。"
                  : "尚未确认 MCP 插件可运行，请检查所属插件及能力目录。"}
              </Banner>
            )}
            {desktop && mcp && !mcp.activePort && <Banner>当前端口不能用于 MCP。请配置本机端口并重新启动。</Banner>}
            {listener?.state === "error" && <Banner tone="danger">浏览器访问异常。{listener.message}</Banner>}
            {mcp?.restartRequired && (
              <p role="status" className="small muted">
                下次启动后将使用端口 {mcp.configuredPort}。
              </p>
            )}
            <div className="hu-mcp-actions" data-control-toolbar="">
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
          {grantPanels.map(({ id, component: Panel }) => (
            <Panel
              key={id}
              policy={gw.isError ? undefined : gw.data?.toolAccess}
              writable={canEditVault && canManagePolicy}
              authorizationPending={authorizationPending}
              desktop={canManagePolicy}
              tokens={
                keys.isError
                  ? null
                  : keys.data?.filter((key) => key.purpose === "tool").map(({ id, name }) => ({ id, name }))
              }
            />
          ))}
        </div>
      </div>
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
            <Button
              variant="primary"
              disabled={!canEditMcp || requested === null || (requested && !canStart)}
              loading={savingPort}
              onClick={() => requested !== null && void updateMcp(requested)}
            >
              {requested ? "启动服务" : "停止服务"}
            </Button>
          </>
        }
      >
        <p>
          {requested
            ? "持有有效外部工具访问密钥的客户端可按当前资料库授权调用已开放的工具。"
            : "客户端将无法通过 MCP 调用当前资料库的工具。已保存的开放选择会保留。"}
        </p>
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
      <div hidden={page !== "directory"}>
        <div className="hu-mcp-tabs">
          <Segmented<McpTab> label="MCP 条目类型" value={mcpTab} onChange={setMcpTab} options={MCP_TABS} />
        </div>
      </div>
      {openedCatalog && (
        <div hidden={page === "policy"}>
          <McpSourcesPanel
            page={page === "sources" ? "sources" : "directory"}
            onPage={selectPage}
            kind={MCP_KIND[mcpTab]}
            service={service}
            builtin={{
              entries: caps.data,
              catalogFailed: caps.isError,
              policy: gw.isError ? undefined : gw.data?.toolAccess,
              restriction: toolPolicyRestriction,
              onInspect: inspectPlugin,
              onPublicFilter: rememberFilter,
              ...(restoredPublicQuery !== undefined && { initialPublicQuery: restoredPublicQuery }),
            }}
          />
        </div>
      )}
      <div className="hu-callout">
        <ShieldCheck size={17} aria-hidden />
        <p>发现工具与调用都会检查模块状态和工具开放设置。任务派遣需要单独授权，执行回执由所属模块签收。</p>
      </div>
    </>
  );
}
