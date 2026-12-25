import { BrowserNavigation, createBrowserNavigation } from "@huhu/workbench/web-location";
import "@huhu/ui/styles.css";
import "@huhu/workbench/shell.css";
import { EVENT_PAYLOADS, hasPluginContributions, parseWebLocation, type PluginStatus } from "@huhu/contracts";
import { appearanceController, EmptyState, WorkbenchToaster } from "@huhu/ui";
import { describePlanTrigger } from "@huhu/plugin-automations/ui-runtime";
import { LedgerDeletionConnection, notifyLedgerConnection } from "@huhu/plugin-ledger/ui-runtime";
import { requestMailNotification } from "@huhu/plugin-mail/ui-runtime";
import { DocumentSessionConnection } from "@huhu/plugin-notes/ui-runtime";
import { readSshFileWindow, readSshTerminalWindow, readSshToolWindow } from "@huhu/plugin-ssh/shared";
import { bindTaskQuickDraftVault, TaskQuickDraftConnection, taskRunLabel } from "@huhu/plugin-tasks/ui-runtime";
import {
  AppShell,
  bindOpenRequestSource,
  captureOpenRequestSource,
  discardPendingOpenRequests,
  discardPendingAutomationSource,
  bindVaultExitScope,
  EngineProvider,
  focusOpenedModule,
  FocusPauseOnClose,
  host,
  HomeModule,
  preloadHomeModule,
  CommandPalette,
  type CommandPaletteProps,
  type PaletteSearchHit,
  requestOpenPath,
  requestOpenTask,
  writeAutomationOccurrenceLink,
  readAutomationOccurrenceLink,
  QuickActionsProvider,
  EngineClient,
  NotificationBell,
  type OpenNotification,
  ReminderToasts,
  ShellStatusBar,
  ThemeToggle,
  systemSettingsPages,
  TaskAutomationViewsContext,
  queryKey,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  WorkbenchTourDialog,
  createUiStore,
  type EngineEndpoint,
  type VaultHostState,
} from "@huhu/workbench";
import {
  Activity,
  Bell,
  Blocks,
  HeartPulse,
  House,
  Monitor,
  Cable,
  Search,
  Server,
  Settings,
  ShieldCheck,
  SquareTerminal,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type ComponentType,
  type ComponentProps,
} from "react";

import { BuiltinUiRegistry, builtinUiModules } from "./builtin-ui-registry.js";
import { deferredUi } from "@huhu/ui/deferred";
import { flushSync } from "react-dom";

const HealthModule = deferredUi("健康中心", () =>
  import("@huhu/workbench/health-module").then(({ HealthModule }) => HealthModule),
).component;
const GatewayModule = deferredUi("能力网关", () =>
  import("@huhu/workbench/gateway-module").then(({ GatewayModule }) => GatewayModule),
).component;
const PluginCenterModule = deferredUi("插件中心", () =>
  import("@huhu/workbench/plugin-center-module").then(({ PluginCenterModule }) => PluginCenterModule),
).component;
const SettingsModule = deferredUi("设置", () =>
  import("@huhu/workbench/settings-module").then(({ SettingsModule }) => SettingsModule),
).component;
const SshHostGrants = deferredUi("SSH 主机授权", () =>
  import("@huhu/workbench/ssh-host-grants").then(({ SshHostGrants }) => SshHostGrants),
).component;
const systemPages = systemSettingsPages({
  AppearancePage: deferredUi("外观", () =>
    import("@huhu/workbench/settings-appearance").then(({ AppearancePage }) => AppearancePage),
  ).component,
  VaultPage: deferredUi("当前资料库", () => import("@huhu/workbench/settings-vault").then(({ VaultPage }) => VaultPage))
    .component,
  EditorPage: deferredUi("编辑器", () => import("@huhu/workbench/settings-editor").then(({ EditorPage }) => EditorPage))
    .component,
  DateTimePage: deferredUi("日期与时间", () =>
    import("@huhu/workbench/settings-date-time").then(({ DateTimePage }) => DateTimePage),
  ).component,
  ShortcutsPage: deferredUi("快捷键", () =>
    import("@huhu/workbench/settings-shortcuts").then(({ ShortcutsPage }) => ShortcutsPage),
  ).component,
  HostAccessPage: deferredUi("网页与远程访问", () =>
    import("@huhu/workbench/settings-host-access").then(({ HostAccessPage }) => HostAccessPage),
  ).component,
  StoragePage: deferredUi("数据与存储", () =>
    import("@huhu/workbench/settings-storage").then(({ StoragePage }) => StoragePage),
  ).component,
  AboutPage: deferredUi("关于", () => import("@huhu/workbench/settings-about").then(({ AboutPage }) => AboutPage))
    .component,
});

export type EngineState = "starting" | "ready" | "stopped" | "crashed";
const taskAutomationViews = {
  PlanScheduleControls: deferredUi("计划调度", () =>
    import("@huhu/plugin-automations/ui-schedule").then(({ PlanScheduleControls }) => PlanScheduleControls),
  ).component,
  TaskRunDetails: deferredUi("任务运行详情", () =>
    import("@huhu/plugin-tasks/ui-dispatch").then(({ TaskRunDetails }) => TaskRunDetails),
  ).component,
  taskRunLabel,
  describePlanTrigger,
};
const SshFileWindow = deferredUi("SSH 文件", () =>
  import("@huhu/plugin-ssh/ui-file-window").then(({ SshFileWindow }) => SshFileWindow),
).component;

/** 按插件启用状态过滤 rail / 标签 / 命令（启停无需刷新页面）。 */
function PluginFilter({
  ready,
  registry,
  resetList,
  onVaultName,
}: {
  ready: boolean;
  registry: BuiltinUiRegistry;
  resetList: RefObject<(() => void) | null>;
  onVaultName(name: string): void;
}) {
  const engine = useEngine();
  const { vaultId, endpoint } = engine;
  const qc = useQueryClient();
  // Scope exists for the mounted provider lifetime, before child layout/passive effects.
  useInsertionEffect(() => {
    const release = bindOpenRequestSource(engine, (target) => registry.canDeliverIntent(target));
    return () => {
      discardPendingAutomationSource(engine);
      release();
    };
  }, [engine, registry]);
  const intentRead = useRef<{ fence: number; controller: AbortController } | null>(null);
  const stopIntentRead = useCallback(() => {
    intentRead.current?.controller.abort();
    intentRead.current = null;
  }, []);
  useLayoutEffect(() => stopIntentRead, [engine, registry, stopIntentRead]);
  useEngineEvents((event) => {
    if (event.vaultId !== vaultId) return;
    if (event.type === "plugin.stateChanged") {
      const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
      if (change.success) {
        stopIntentRead();
        const affected = registry.observePluginIntentState(change.data.id, change.data.state);
        for (const target of affected) {
          discardPendingOpenRequests(engine, target);
          discardPendingAutomationSource(engine, target);
        }
      }
    } else if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      stopIntentRead();
      if (event.type === "engine.closing") registry.closeIntentSource();
      else registry.discardPendingIntents();
      discardPendingOpenRequests(engine);
      discardPendingAutomationSource(engine);
    }
  });
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info");
  useLayoutEffect(() => onVaultName(vault.data?.name ?? "HUHU"), [onVaultName, vault.data?.name]);
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  // The normal list drives visible contributions; it may still be the read
  // that began before a disable event. If it reports a blocked plugin active,
  // independently read after observing that response before releasing the fence.
  useLayoutEffect(() => {
    if (
      !plugins.isSuccess ||
      !plugins.data.some((plugin) => plugin.runtimeState === "active" && registry.isIntentBlocked(plugin.id))
    )
      return;
    const fence = registry.intentListFence();
    if (intentRead.current?.fence === fence) return;
    stopIntentRead();
    const controller = new AbortController();
    const observation = { fence, controller };
    intentRead.current = observation;
    void engine
      .call<PluginStatus[]>("plugins.list", {}, { signal: controller.signal })
      .then((fresh) => {
        if (controller.signal.aborted || intentRead.current !== observation) return;
        registry.confirmFreshIntentList(
          fence,
          new Set(fresh.filter((plugin) => plugin.runtimeState === "active").map(({ id }) => id)),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (intentRead.current === observation) intentRead.current = null;
      });
  }, [engine, plugins.data, plugins.dataUpdatedAt, plugins.isSuccess, registry, stopIntentRead]);
  const [listGeneration, setListGeneration] = useState(0);
  useLayoutEffect(() => {
    resetList.current = () => {
      stopIntentRead();
      registry.setEnabledPlugins("pending");
      // Cancel a pre-disconnect request so its response cannot republish the previous list.
      void qc.resetQueries({ queryKey: queryKey(vaultId, "plugins.list"), exact: true });
      // A fast reconnect may batch pending and success into a single render.
      setListGeneration((generation) => generation + 1);
    };
    return () => {
      resetList.current = null;
      registry.setEnabledPlugins("pending");
    };
  }, [qc, registry, resetList, stopIntentRead, vaultId]);
  useLayoutEffect(() => {
    registry.setEnabledPlugins(
      plugins.data?.filter(hasPluginContributions).map(({ id }) => id) ?? "pending",
      new Map(plugins.data?.flatMap((plugin) => (plugin.reasonCode ? [[plugin.id, plugin.reasonCode] as const] : []))),
    );
  }, [plugins.data, registry]);
  const canWriteDrafts =
    ready &&
    endpoint.host.kind === "desktop" &&
    vault.isSuccess &&
    vault.data.readOnly === false &&
    plugins.isSuccess &&
    plugins.data.some((plugin) => plugin.id === "tasks" && plugin.runtimeState === "active");
  return canWriteDrafts ? <TaskQuickDraftConnection key={listGeneration} /> : null;
}

function WorkbenchCommandPalette({ registry, ui }: Pick<CommandPaletteProps, "registry" | "ui">) {
  const client = useEngine();
  const current = useRef<EngineClient | null>(null);
  useLayoutEffect(() => {
    current.current = client;
    return () => {
      current.current = null;
    };
  }, [client]);

  const onOpenResult = useCallback(
    ({ kind, id, path }: PaletteSearchHit, returnFocus: () => HTMLElement | null) => {
      const open = (module: "notes" | "tasks", onOpen: () => void) => {
        const source = captureOpenRequestSource(client, module);
        return ui.getState().openModule(module, {
          returnFocus,
          onOpen: () => {
            if (!source()) return;
            onOpen();
            focusOpenedModule(ui, module);
          },
          isCurrent: () =>
            source() && current.current === client && registry.getSnapshot().modules.some(({ id }) => id === module),
        });
      };
      if (kind === "task") {
        if (id) void open("tasks", () => requestOpenTask(id));
      } else {
        void open("notes", () => requestOpenPath(path, true));
      }
    },
    [client, registry, ui],
  );

  return <CommandPalette registry={registry} ui={ui} client={client} onOpenResult={onOpenResult} />;
}

export interface DesktopViews {
  Startup: ComponentType;
  TerminalWindow: ComponentType<ComponentProps<typeof import("@huhu/plugin-ssh/ui-desktop-windows").SshTerminalWindow>>;
  ToolWindow: ComponentType<ComponentProps<typeof import("@huhu/plugin-ssh/ui-desktop-windows").SshToolWindow>>;
  WorkspaceWindow: ComponentType<
    ComponentProps<typeof import("@huhu/plugin-ssh/ui-desktop-windows").SshWorkspaceWindow>
  >;
}
export interface WorkbenchAppProps {
  endpoint: EngineEndpoint | null;
  state: EngineState;
  onVaultChange?(vault: VaultHostState): void;
  onRestartEngine?(): void;
  onConnection?(state: "connected" | "reconnecting"): void;
  browser?: boolean;
  desktopViews?: DesktopViews;
}

export function WorkbenchApp(props: WorkbenchAppProps) {
  const endpoint = props.endpoint;
  const currentScope = useRef<{ key: string; desktopVaultId: string | undefined }>(undefined);
  const exitScope = endpoint
    ? endpoint.host.kind === "browser"
      ? `browser:${endpoint.vaultId}:${endpoint.host.sessionId}`
      : `desktop:${endpoint.vaultId}`
    : currentScope.current?.key;
  const desktopVaultId = endpoint
    ? endpoint.host.kind === "desktop"
      ? endpoint.vaultId
      : undefined
    : currentScope.current?.desktopVaultId;
  useInsertionEffect(() => {
    if (!exitScope) return;
    currentScope.current = { key: exitScope, desktopVaultId };
    const releaseExit = bindVaultExitScope(exitScope);
    const releaseDrafts = desktopVaultId === undefined ? undefined : bindTaskQuickDraftVault(desktopVaultId);
    return () => {
      releaseDrafts?.();
      releaseExit();
    };
  }, [exitScope, desktopVaultId]);
  return (
    <>
      <WorkbenchToaster />
      <WorkbenchView {...props} />
    </>
  );
}

function WorkbenchView(props: WorkbenchAppProps) {
  const files = readSshFileWindow(location.hash);
  const tools = props.desktopViews && !props.browser ? readSshToolWindow(location.hash) : undefined;
  const terminal = props.desktopViews && !props.browser ? readSshTerminalWindow(location.hash) : undefined;
  const target = files ?? tools ?? terminal;
  if (!target) return <WorkbenchShell {...props} />;
  const { endpoint, state, onConnection } = props;
  if (!endpoint || target.vaultId !== endpoint.vaultId) {
    return (
      <EmptyState
        title={
          state === "starting" || (state === "ready" && !endpoint)
            ? "正在连接原 SSH 会话…"
            : "原 SSH 会话所在的 Vault 未连接"
        }
      />
    );
  }
  return (
    <EngineProvider endpoint={endpoint} commitBoundary={flushSync} {...(onConnection ? { onConnection } : {})}>
      {"fileSessionId" in target ? (
        <SshFileWindow id={target.fileSessionId} />
      ) : "runId" in target ? (
        props.desktopViews && <props.desktopViews.WorkspaceWindow target={target} />
      ) : "handoffId" in target ? (
        props.desktopViews && <props.desktopViews.TerminalWindow target={target} />
      ) : (
        props.desktopViews && (
          <props.desktopViews.ToolWindow hostId={target.hostId} shellId={target.shellId} name={target.name} />
        )
      )}
    </EngineProvider>
  );
}

function VaultAppearance() {
  const { endpoint } = useEngine();
  const { data } = useCapability<{ appearance: Record<string, unknown> }>("settings.get");
  const appearance = appearanceController();
  const initial = useRef(appearance.get());
  useLayoutEffect(() => appearance.bindVault(endpoint), [appearance, endpoint]);
  useLayoutEffect(() => {
    if (data?.appearance && appearance.get() === initial.current) {
      appearance.setForVault(endpoint, data.appearance);
      initial.current = appearance.get();
    }
  }, [appearance, endpoint, data]);
  return null;
}

function WorkbenchShell({
  endpoint,
  state,
  onVaultChange,
  onRestartEngine,
  onConnection,
  browser = false,
  desktopViews,
}: WorkbenchAppProps) {
  const [vaultName, setVaultName] = useState("HUHU");
  const currentEndpoint = useRef(endpoint);
  const registryRef = useRef<BuiltinUiRegistry | null>(null);
  const notificationRequest = useRef(0);
  const resetPluginList = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    currentEndpoint.current = endpoint;
  }, [endpoint]);
  const handleConnection = useCallback<NonNullable<WorkbenchAppProps["onConnection"]>>(
    (status) => {
      if (currentEndpoint.current !== endpoint) return;
      notifyLedgerConnection(endpoint, status);
      if (!browser && status === "reconnecting") resetPluginList.current?.();
      onConnection?.(status);
    },
    [browser, endpoint, onConnection],
  );
  const ui = useMemo(() => {
    const active = (browser && parseWebLocation(location.pathname)?.module) || "home";
    return createUiStore({ activeModule: active, openTabs: active === "home" ? ["home"] : ["home", active] });
  }, [browser]);
  // Home is often the real first destination. Start its CSS and code while
  // the Engine is connecting, rather than waiting for cards or a user click.
  // A direct Notes URL has a Home tab, but a tab is not an active destination.
  useLayoutEffect(() => {
    if (ui.getState().activeModule === "home") void preloadHomeModule().catch(() => undefined);
  }, [ui]);
  const navigation = useMemo(() => (browser ? createBrowserNavigation(ui, window) : null), [browser, ui]);
  useLayoutEffect(() => navigation?.start(), [navigation]);
  const openNotification = useCallback<OpenNotification>(
    ({ id, module, occurrence }, source) => {
      const sourceRegistry = registryRef.current;
      if (!sourceRegistry || currentEndpoint.current !== source) return;
      const valid = sourceRegistry.captureIntent(
        occurrence ? "automations" : (module ?? "home"),
        () => currentEndpoint.current === source && registryRef.current === sourceRegistry,
      );
      const open = () => {
        const state = ui.getState();
        const destination = module || "home";
        return (
          state.activeModule === destination ||
          state.openModule(destination, module === "mail" ? { isCurrent: valid } : undefined)
        );
      };
      if (occurrence) {
        const request = ++notificationRequest.current;
        void ui.getState().openModule("automations", {
          guardCurrent: true,
          isCurrent: () => request === notificationRequest.current && valid(),
          onOpen: () => writeAutomationOccurrenceLink(source.vaultId, occurrence),
        });
      } else if (module === "mail")
        void requestMailNotification({ id, vaultId: source.vaultId, endpoint: source.baseUrl }, open, valid);
      else open();
    },
    [ui],
  );
  const client = useMemo(() => (endpoint ? new EngineClient(endpoint) : null), [endpoint]);
  // A new endpoint has a fresh registry and query cache. The navigation store stays with the shell.
  const registry = useMemo(() => {
    const r = new BuiltinUiRegistry();
    for (const entry of builtinUiModules(r, ui, client, () => currentEndpoint.current === endpoint))
      r.registerBuiltin(entry);
    // Gateway authorization stays inspectable and revocable while SSH is disabled.
    r.register({ grantPanels: [{ id: "ssh.hosts", plugin: "kernel", component: SshHostGrants }] });
    r.register({ settingsPages: systemPages });
    r.register({
      modules: [
        {
          id: "home",
          plugin: "kernel",
          title: "工作台",
          group: "primary",
          order: 0,
          icon: <House size={18} aria-hidden />,
          component: (props) => <HomeModule ui={ui} registry={r} {...props} />,
        },
      ],
    });
    r.register({
      modules: [
        {
          id: "health",
          plugin: "kernel",
          title: "健康中心",
          group: "system",
          order: 50,
          icon: <Activity size={18} aria-hidden />,
          nav: "shell",
          description: "状态、诊断与问题恢复",
          sections: [
            { id: "all", label: "系统状态", icon: <HeartPulse size={16} aria-hidden /> },
            { id: "logs", label: "事件日志", icon: <Activity size={16} aria-hidden /> },
            { id: "notifications", label: "通知", icon: <Bell size={16} aria-hidden /> },
          ],
          component: (p) => <HealthModule {...p} ui={ui} onOpenNotification={openNotification} />,
        },
      ],
    });
    r.register({
      modules: [
        {
          id: "gateway",
          plugin: "kernel",
          title: "能力网关",
          group: "system",
          order: 20,
          nav: "tabs",
          sections: [
            { id: "cli", label: "CLI", tabIcon: SquareTerminal },
            { id: "server", label: "服务端", tabIcon: Server },
            { id: "desktop", label: "桌面宿主", tabIcon: Monitor },
          ],
          description: "一套能力，多个入口",
          icon: <Cable size={18} aria-hidden />,
          component: (p) => <GatewayModule {...p} ui={ui} />,
        },
      ],
    });
    r.register({
      modules: [
        {
          id: "plugins",
          plugin: "kernel",
          title: "插件中心",
          group: "system",
          order: 10,
          icon: <Blocks size={18} aria-hidden />,
          nav: "tabs",
          sections: [
            { id: "installed", label: "已安装", tabIcon: Blocks },
            { id: "discover", label: "发现插件", tabIcon: Search },
            { id: "runtime", label: "运行时", tabIcon: Activity },
            { id: "permissions", label: "权限与依赖", tabIcon: ShieldCheck },
          ],
          description: "每项能力都有清晰的生命周期",
          component: PluginCenterModule,
        },
      ],
    });
    r.register({
      modules: [
        {
          id: "settings",
          plugin: "kernel",
          title: "设置",
          group: "system",
          order: 90,
          icon: <Settings size={18} aria-hidden />,
          nav: "shell",
          description: "你的工作方式，由你定义",
          component: SettingsModule,
        },
      ],
    });
    return r;
  }, [client, endpoint, openNotification, ui]);
  useLayoutEffect(() => {
    registryRef.current = registry;
    return () => {
      if (registryRef.current === registry) registryRef.current = null;
    };
  }, [registry]);

  useEffect(() => {
    if (endpoint && readAutomationOccurrenceLink(endpoint.vaultId) && ui.getState().activeModule !== "automations") {
      void ui.getState().openModule("automations");
    }
  }, [endpoint, ui]);

  useEffect(() => {
    if (browser || !endpoint) return;
    return host()?.onAutomationNotification?.(({ vaultId, id, occurrence }) => {
      if (vaultId === endpoint.vaultId) openNotification({ id, module: "automations", occurrence }, endpoint);
    });
  }, [browser, endpoint, openNotification]);

  const shellState: EngineState = endpoint ? state : state === "ready" ? "starting" : state;
  const [tourOpen, setTourOpen] = useState(false);
  const shell = (
    <>
      <AppShell
        registry={registry}
        ui={ui}
        engineState={shellState}
        {...(onRestartEngine ? { onRestartEngine } : {})}
        vaultName={vaultName}
        statusSlot={<ThemeToggle />}
        notifications={
          <NotificationBell
            key={endpoint?.vaultId}
            onOpenCenter={() =>
              ui.getState().openModule("health", { onOpen: () => ui.getState().setSection("health", "notifications") })
            }
            onOpenNotification={openNotification}
          />
        }
        statusBar={<ShellStatusBar ui={ui} />}
        search={
          endpoint ? (
            <WorkbenchCommandPalette registry={registry} ui={ui} />
          ) : (
            <CommandPalette registry={registry} ui={ui} />
          )
        }
        {...(onVaultChange && { onVaultChange })}
        onOpenTour={() => setTourOpen(true)}
      />
      <WorkbenchTourDialog open={tourOpen} onClose={() => setTourOpen(false)} />
    </>
  );
  const withFilter = (
    <>
      {endpoint ? <VaultAppearance /> : null}
      {endpoint ? <LedgerDeletionConnection /> : null}
      {endpoint ? <DocumentSessionConnection /> : null}
      {endpoint && !browser && host() && desktopViews ? <desktopViews.Startup /> : null}
      {shell}
      {endpoint ? (
        <PluginFilter
          ready={shellState === "ready"}
          registry={registry}
          resetList={resetPluginList}
          onVaultName={setVaultName}
        />
      ) : null}
      {endpoint ? <FocusPauseOnClose /> : null}
      {endpoint ? (
        <ReminderToasts
          onOpenTasks={() => ui.getState().openModule("tasks")}
          onOpenNotification={openNotification}
          {...(!browser && {
            onDesktopNotification: (notice, vaultId) =>
              void host()
                ?.showAutomationNotification?.(notice, vaultId)
                .catch(() => undefined),
          })}
        />
      ) : null}
    </>
  );
  return client ? (
    <EngineProvider client={client} onConnection={handleConnection} commitBoundary={flushSync}>
      <BrowserNavigation.Provider value={navigation}>
        <TaskAutomationViewsContext.Provider value={taskAutomationViews}>
          <QuickActionsProvider registry={registry} ready={shellState === "ready"}>
            {withFilter}
          </QuickActionsProvider>
        </TaskAutomationViewsContext.Provider>
      </BrowserNavigation.Provider>
    </EngineProvider>
  ) : (
    shell
  );
}
