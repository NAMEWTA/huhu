import type { CapabilityCatalogEntry, PluginStatus } from "@huhu/contracts";
import { Banner, Button, CrossfadeSwitch, EmptyState, PageHead, SlideDrawer, useNarrowNavigation } from "@huhu/ui";
import { House, List, PackageOpen, RefreshCw } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useModuleIcons, useSettingsPages, type ModuleProps } from "../contributions.js";
import { type VaultMetadata, useCapability, useEngine } from "../engine-client/react.js";
import { catalogReturn, pluginInspection } from "./capability-link.js";
import { DiscoverPanel } from "./DiscoverPanel.js";
import { PluginCenterDetail } from "./PluginCenterDetail.js";
import { PluginCenterDialogs } from "./PluginCenterDialogs.js";
import { PluginCenterDirectory, type PluginFilter } from "./PluginCenterDirectory.js";
import { PluginCenterRuntimeTable } from "./PluginCenterRuntimeTable.js";
import { usePluginCenterActions, type PluginCenterRead } from "./usePluginCenterActions.js";
import { CapabilityError } from "../engine-client/client.js";
import { mergePluginOrder, sortPlugins, usePluginOrder } from "./plugin-order.js";
import "./plugin-center.css";

const titles: Record<string, string> = {
  installed: "插件中心",
  discover: "发现外部扩展",
  runtime: "插件运行时",
  permissions: "权限与依赖",
};

export function PluginCenterModule(props: ModuleProps) {
  const engine = useEngine();
  const list = useCapability<PluginStatus[]>("plugins.list");
  const preferences = useCapability<{ state: "ready" | "missing" | "unrecognized"; revision: number }>(
    "plugins.preferences.status",
  );
  const vault = useCapability<VaultMetadata>("vault.info", { view: "metadata" });
  if (
    [list.error, preferences.error, vault.error].some(
      (error) =>
        error instanceof CapabilityError && (error.code === "PERMISSION_DENIED" || error.code === "UNAUTHENTICATED"),
    )
  ) {
    return (
      <Banner
        tone="danger"
        action={
          <Button onClick={() => void Promise.all([list.refetch(), preferences.refetch(), vault.refetch()])}>
            重试读取
          </Button>
        }
      >
        当前连接无权核对插件状态，请核对权限后重试。
      </Banner>
    );
  }
  return (
    <PluginCenter
      key={`${engine.vaultId}:${engine.connectionGeneration}`}
      {...props}
      list={list}
      preferences={preferences}
      vault={vault}
    />
  );
}

function PluginCenter({
  section,
  onSection,
  onNavigate,
  list,
  preferences,
  vault,
}: ModuleProps & {
  list: PluginCenterRead<PluginStatus[]>;
  preferences: PluginCenterRead<{ state: "ready" | "missing" | "unrecognized"; revision: number }>;
  vault: PluginCenterRead<{ readOnly: boolean }>;
}) {
  const engine = useEngine();
  const icons = useModuleIcons();
  const settingsPages = useSettingsPages();

  const commands = useCapability<{ pluginId: string; id: string; title: string }[]>("plugins.commands.list");
  const [inspection] = useState(() => pluginInspection.get(engine));
  const [origin, setOrigin] = useState<PluginStatus["origin"]>("builtin");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PluginFilter>("all");
  const [selectedId, setSelectedId] = useState(inspection?.plugin);
  const [drawer, setDrawer] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const selectionFromDrawer = useRef(false);
  const focusInstalled = useRef<string | undefined>(inspection?.plugin);
  const detailHeadings = useRef(new Map<string, HTMLHeadingElement>());
  const narrow = useNarrowNavigation();
  const drawerId = useId();

  const readOnly = vault.data?.readOnly === true;
  const writeBlocked = readOnly || vault.isPending || vault.isError || list.isError;
  const { order, save } = usePluginOrder(engine.vaultId);
  const ordered = sortPlugins(list.data ?? [], order, (p) => p.id);
  const actions = usePluginCenterActions({
    engine,
    list,
    preferences,
    plugins: ordered,
    writeBlocked,
    onUninstalled: () => setSelectedId(undefined),
  });
  const { busy, feedback, setFeedback, reread, cannotChange, start, openUninstall, runCommand } = actions;
  const plugins = actions.plugins;
  const inspecting = plugins.find((plugin) => plugin.id === inspection?.plugin);
  useLayoutEffect(() => {
    if (!inspection || !list.data || pluginInspection.get(engine) !== inspection) return;
    pluginInspection.delete(engine);
    if (inspecting) setOrigin(inspecting.origin);
    else setFeedback({ text: "当前连接中找不到所属插件，请返回网关刷新目录。", error: true });
  }, [engine, inspecting, inspection, list.data]);
  const byOrigin = plugins.filter((p) => p.origin === origin);
  const term = query.trim().toLocaleLowerCase();
  const matching = (status: PluginFilter) =>
    byOrigin.filter(
      (p) =>
        (status === "all" || (status === "enabled") === p.desiredEnabled) &&
        `${p.title} ${p.id} ${p.description}`.toLocaleLowerCase().includes(term),
    );
  const visible = matching(filter);
  const current = visible.find((p) => p.id === selectedId) ?? visible[0];
  const activeSection = Object.hasOwn(titles, section) ? section : "installed";
  const installed = activeSection === "installed";
  const catalog = useCapability<CapabilityCatalogEntry[]>(
    "capabilities.list",
    { includeInactive: true },
    { enabled: installed && !!current?.contributes?.capabilities.length },
  );
  const pane = installed && current ? `plugin:${current.id}` : activeSection;
  const titleOf = (id: string) => plugins.find((p) => p.id === id)?.title ?? id;
  const counts = {
    builtin: plugins.filter((p) => p.origin === "builtin").length,
    external: plugins.filter((p) => p.origin === "external").length,
  };
  useLayoutEffect(() => {
    if (!installed || !current || current.id !== focusInstalled.current) return;
    detailHeadings.current.get(current.id)?.focus({ preventScroll: true });
    focusInstalled.current = undefined;
  }, [installed, current]);

  function switchOrigin(next: PluginStatus["origin"]) {
    setOrigin(next);
    setQuery("");
    setFilter("all");
    setSelectedId(undefined);
  }

  function select(id: string) {
    setSelectedId(id);
    setFeedback(undefined);
    if (!installed) onSection("installed");
    if (narrow) {
      selectionFromDrawer.current = true;
      setDrawer(false);
    }
  }

  function clearFilters() {
    setQuery("");
    setFilter("all");
    searchRef.current?.focus();
  }

  function reorder(ids: string[]) {
    if (current) setSelectedId(current.id);
    if (
      !save(
        mergePluginOrder(
          plugins.map((p) => p.id),
          ids,
        ),
      )
    )
      setFeedback({ text: "浏览器无法保存顺序，当前窗口已调整。", error: true });
  }

  const directory = (
    <PluginCenterDirectory
      list={list}
      matching={matching}
      selectedId={selectedId}
      origin={origin}
      counts={counts}
      visibleCount={visible.length}
      originCount={byOrigin.length}
      query={query}
      term={term}
      filter={filter}
      searchRef={searchRef}
      icons={icons}
      reread={reread}
      cannotChange={cannotChange}
      start={start}
      select={select}
      onReorder={reorder}
      switchOrigin={switchOrigin}
      setQuery={setQuery}
      setFilter={setFilter}
      clearFilters={clearFilters}
    />
  );

  function content() {
    if (activeSection === "discover")
      return (
        <DiscoverPanel
          writeBlocked={writeBlocked}
          onOpenInstalled={(id) => {
            focusInstalled.current = id;
            switchOrigin("external");
            setSelectedId(id);
            onSection("installed");
          }}
          onInstalled={(status) => {
            focusInstalled.current = status.id;
            switchOrigin("external");
            setSelectedId(status.id);
            setFeedback({
              text:
                status.runtimeState === "failed"
                  ? "扩展已安装，启动失败。"
                  : status.runtimeState === "inactive"
                    ? "扩展已安装，当前未运行。"
                    : "扩展已安装。",
            });
            onSection("installed");
          }}
        />
      );
    if (list.isPending && !list.data)
      return (
        <div className="hu-card shell-plugin-center-card" role="status" data-testid="plugin-loading">
          正在读取插件状态…
        </div>
      );
    if (list.isError && !list.data)
      return (
        <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
          无法读取插件。
        </Banner>
      );

    if (activeSection === "runtime" || activeSection === "permissions")
      return (
        <PluginCenterRuntimeTable
          activeSection={activeSection}
          title={titles[activeSection]!}
          origin={origin}
          visible={visible}
          titleOf={titleOf}
          onOpen={(id) => {
            focusInstalled.current = id;
            select(id);
          }}
        />
      );
    return current ? (
      <PluginCenterDetail
        plugin={current}
        plugins={plugins}
        icons={icons}
        settingsPages={settingsPages}
        commands={commands}
        catalog={catalog}
        titleOf={titleOf}
        onNavigate={list.isError ? undefined : onNavigate}
        headingRef={(node) => {
          if (node) detailHeadings.current.set(current.id, node);
          else detailHeadings.current.delete(current.id);
        }}
        busy={busy || list.isError}
        writeBlocked={writeBlocked}
        cannotChange={cannotChange}
        start={start}
        openUninstall={openUninstall}
        runCommand={runCommand}
      />
    ) : (
      <EmptyState icon={PackageOpen} title={term || filter !== "all" ? "没有匹配的插件" : "尚未安装外部扩展"} />
    );
  }

  return (
    <div
      className="hu-module-layout shell-system-layout shell-plugin-v3 shell-plugin-center-layout"
      data-testid="plugin-center"
    >
      {!narrow && <aside className="hu-resource-pane">{directory}</aside>}
      <div className="hu-view-content shell-plugin-center-view">
        {narrow && (
          <div className="shell-plugin-center-list-button">
            <Button
              ref={drawerTrigger}
              icon={List}
              data-testid="plugin-list-open"
              aria-expanded={drawer}
              aria-controls={drawer ? drawerId : undefined}
              onClick={() => setDrawer(true)}
            >
              插件列表
            </Button>
          </div>
        )}
        <div className="shell-plugin-center-header" data-control-toolbar="">
          <PageHead
            title={titles[activeSection]!}
            description={
              activeSection === "discover" ? "在安装前核对这个包所需的权限。" : "管理此资料库的内置功能与已安装扩展。"
            }
            actions={
              <>
                {activeSection === "discover" ? (
                  <Button onClick={() => onSection("installed")}>返回插件中心</Button>
                ) : (
                  <>
                    {onNavigate && (
                      <Button icon={House} onClick={() => onNavigate("home")}>
                        固定卡片
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      icon={PackageOpen}
                      data-testid="plugin-discover-open"
                      onClick={() => onSection("discover")}
                    >
                      发现插件
                    </Button>
                  </>
                )}
                <Button icon={RefreshCw} aria-label="刷新插件状态" onClick={() => void reread()}>
                  刷新
                </Button>
              </>
            }
          />
        </div>
        <div className="hu-scroll hu-page-gutter shell-plugin-center-content">
          {inspection && onNavigate && (
            <div>
              <Button
                onClick={() => {
                  catalogReturn.set(engine, inspection.capability);
                  onNavigate("mcp");
                }}
              >
                返回能力目录
              </Button>{" "}
              <code>{inspection.capability}</code>
            </div>
          )}
          {!visible.length && list.isSuccess && activeSection !== "discover" && (term || filter !== "all") && (
            <div>
              <Button onClick={clearFilters}>清除插件筛选</Button>
            </div>
          )}
          {readOnly && <Banner data-testid="plugin-readonly">此资料库为只读，可查看插件设置和运行状态。</Banner>}
          {vault.isError && (
            <Banner tone="danger" action={<Button onClick={() => void vault.refetch()}>重试</Button>}>
              无法读取资料库的写入状态。
            </Banner>
          )}
          {list.isError && list.data && (
            <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
              {actions.hasReceipt
                ? "已按保存回执显示本次选择，其他状态须重读后核实。"
                : "暂时无法读取最新插件状态，当前显示上次读取的结果。"}
            </Banner>
          )}
          {preferences.data?.state === "unrecognized" && (
            <Banner data-testid="plugin-preferences-unrecognized">
              无法识别插件偏好，现按插件默认展示。下次手动更改将按新格式保存。
            </Banner>
          )}
          {feedback && (
            <p
              className={`shell-plugin-center-feedback ${feedback.error ? "danger" : ""}`}
              data-testid={
                feedback.error
                  ? "plugin-change-error"
                  : feedback.command
                    ? "plugin-command-result"
                    : "plugin-action-result"
              }
              role={feedback.error ? "alert" : "status"}
            >
              {feedback.text}
            </p>
          )}
          <CrossfadeSwitch activeKey={pane} paneClassName="hu-stack" panes={[{ key: pane, node: content() }]} />
        </div>
      </div>
      {narrow && (
        <SlideDrawer
          open={drawer}
          title="插件列表"
          variant="navigation"
          testId="plugin-list-drawer"
          initialFocusRef={searchRef}
          returnFocusRef={drawerTrigger}
          onClose={() => setDrawer(false)}
          onClosed={() => {
            if (selectionFromDrawer.current && current)
              detailHeadings.current.get(current.id)?.focus({ preventScroll: true });
            selectionFromDrawer.current = false;
          }}
        >
          <div id={drawerId} className="shell-plugin-center-directory">
            {directory}
          </div>
        </SlideDrawer>
      )}
      <PluginCenterDialogs actions={actions} titleOf={titleOf} writeBlocked={writeBlocked} />
    </div>
  );
}
