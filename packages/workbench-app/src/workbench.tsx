import { prepareFeatureSkin, withFeatureSkin } from "./feature-skin.js";
import { BrowserNavigation, createBrowserNavigation } from "@huhu/workbench/web-location";
import { parseWebLocation } from "@huhu/contracts";
import { EmptyState, WorkbenchToaster } from "@huhu/ui";
import { describePlanTrigger } from "@huhu/plugin-automations/ui-runtime";
import { LedgerDeletionConnection, notifyLedgerConnection } from "@huhu/plugin-ledger/ui-runtime";
import { requestMailNotification } from "@huhu/plugin-mail/ui-runtime";
import { DocumentSessionConnection } from "@huhu/plugin-notes/ui-runtime";
import { readSshFileWindow, readSshTerminalWindow, readSshToolWindow } from "@huhu/plugin-ssh/shared";
import { bindTaskQuickDraftVault, taskRunLabel } from "@huhu/plugin-tasks/ui-runtime";
import {
  AppShell,
  bindVaultExitScope,
  EngineProvider,
  FocusPauseOnClose,
  host,
  preloadHomeModule as loadHomeModule,
  CommandPalette,
  writeAutomationOccurrenceLink,
  readAutomationOccurrenceLink,
  readAutomationPlanLink,
  clearDesktopAutomationLinks,
  QuickActionsProvider,
  EngineClient,
  NotificationBell,
  type OpenNotification,
  ReminderToasts,
  ShellStatusBar,
  ThemeToggle,
  TaskAutomationViewsContext,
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
  type ComponentType,
  type ComponentProps,
} from "react";
import { BuiltinUiRegistry, builtinUiModules } from "./builtin-ui-registry.js";
import { deferredUi } from "@huhu/ui/deferred";
import { flushSync } from "react-dom";
import { PluginFilter, VaultAppearance } from "./WorkbenchSessionBindings.js";
import { WorkbenchCommandPalette } from "./WorkbenchCommandPalette.js";

import {
  HealthModule,
  GatewayModule,
  PluginCenterModule,
  SettingsModule,
  SshHostGrants,
  systemPages,
} from "./system-views.js";

export type EngineState = "starting" | "ready" | "stopped" | "crashed";
// The preloader and the first visit share the same code and stylesheet barrier.
const { component: HomeModule, preload: preloadHomeModule } = deferredUi("工作台首页", () =>
  withFeatureSkin("home", loadHomeModule()),
);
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
  withFeatureSkin("ssh", import("@huhu/plugin-ssh/ui-file-window")).then(({ SshFileWindow }) => SshFileWindow),
).component;

export interface DesktopViews {
  vaultSwitch: typeof import("@huhu/workbench/desktop-vault-switch");
  Startup: ComponentType<{ registry: BuiltinUiRegistry }>;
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
  onConnection?(state: "connected" | "reconnecting", retry?: () => void): void;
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
    (status, retry) => {
      if (currentEndpoint.current !== endpoint) return;
      notifyLedgerConnection(endpoint, status);
      if (!browser && status === "reconnecting") resetPluginList.current?.();
      if (retry) onConnection?.(status, retry);
      else onConnection?.(status);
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

  useLayoutEffect(() => {
    if (browser) return;
    return ui.subscribe((next, previous) => {
      // 订阅已提交的模块切换，取消离开或守卫拒绝时保留原地址。
      if (previous.activeModule === "automations" && next.activeModule !== "automations") {
        clearDesktopAutomationLinks();
      }
    });
  }, [browser, ui]);
  // 仅在桌面首次连接时读取恢复地址，避免后台重连时跳离当前页面。
  const initialPlanPending = useRef(!browser);
  useEffect(() => {
    if (!endpoint) return;
    const state = ui.getState();
    if (initialPlanPending.current) clearDesktopAutomationLinks(endpoint.vaultId);
    const restorePlan =
      initialPlanPending.current && state.activeModule === "home" && readAutomationPlanLink(endpoint.vaultId);
    initialPlanPending.current = false;
    if ((restorePlan || readAutomationOccurrenceLink(endpoint.vaultId)) && state.activeModule !== "automations") {
      void state.openModule("automations");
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
            preparePanelStyles={() => prepareFeatureSkin("notifications")}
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
        {...(desktopViews &&
          !browser &&
          onVaultChange && { vaultSwitch: { ...desktopViews.vaultSwitch, onVaultChange } })}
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
      {endpoint && !browser && host() && desktopViews ? <desktopViews.Startup registry={registry} /> : null}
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
