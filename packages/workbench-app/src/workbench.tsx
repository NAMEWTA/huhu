import { BrowserNavigation, createBrowserNavigation } from "@huhu/workbench/web-location";
import "@huhu/ui/styles.css";
import "@huhu/workbench/shell.css";
import { hasPluginContributions, parseWebLocation, type PluginStatus } from "@huhu/contracts";
import { appearanceController, EmptyState, WorkbenchToaster } from "@huhu/ui";
import { contributions as automationsUi, PlanScheduleControls, describePlanTrigger } from "@huhu/plugin-automations/ui";
import { createHomecliContributions } from "@huhu/plugin-homecli/ui";
import { createLedgerContributions, LedgerDeletionConnection, notifyLedgerConnection } from "@huhu/plugin-ledger/ui";
import { createMailContributions, requestMailNotification } from "@huhu/plugin-mail/ui";
import { createMcpContributions } from "@huhu/plugin-mcp/ui";
import { DocumentSessionConnection, createNotesContributions } from "@huhu/plugin-notes/ui";
import { createSafeContributions } from "@huhu/plugin-safe/ui";
import { readSshFileWindow, readSshTerminalWindow, readSshToolWindow } from "@huhu/plugin-ssh/shared";
import { contributions as sshUi, SshFileWindow, SshStartup, SshTerminalWindow, SshToolWindow, SshWorkspaceWindow } from "@huhu/plugin-ssh/ui";
import { contributions as versioningUi } from "@huhu/plugin-versioning/ui";
import { bindTaskQuickDraftVault, createTasksContributions, TaskQuickDraftConnection, TaskRunDetails, taskRunLabel } from "@huhu/plugin-tasks/ui";
import {
  AppShell,
  bindVaultExitScope,
  ContributionRegistry,
  SshHostGrants,
  EngineProvider,
  focusOpenedModule,
  FocusPauseOnClose,
  HealthModule,
  host,
  HomeModule,
  CommandPalette,
  type CommandPaletteProps,
  type PaletteSearchHit,
  requestOpenPath,
  requestOpenTask,
  writeAutomationOccurrenceLink,
  readAutomationOccurrenceLink,
  QuickActionsProvider,
  EngineClient,
  GatewayModule,
  NotificationBell,
  type OpenNotification,
  ReminderToasts,
  ShellStatusBar,
  ThemeToggle,
  PluginCenterModule,
  SettingsModule,
  systemSettingsPages,
  TaskAutomationViewsContext,
  queryKey,
  useCapability,
  useEngineEvents,
  useHasCapability,
  useEngine,
  useQueryClient,
  WorkbenchTourDialog,
  createUiStore,
  type EngineEndpoint,
  type VaultHostState,
} from "@huhu/workbench";
import { Activity, Bell, Blocks, HeartPulse, House, Monitor, Cable, Search, Server, Settings, ShieldCheck, SquareTerminal } from "lucide-react";
import { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

export type EngineState = "starting" | "ready" | "stopped" | "crashed";
const taskAutomationViews = { PlanScheduleControls, TaskRunDetails, taskRunLabel, describePlanTrigger };

/** 与邮件账号栏共用同一个查询。未启动、未授权或任一账号的摘要未知时不推测未读数。 */
function useMailUnread() {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const permitted = useHasCapability("mail.accounts.list");
  const enabled = permitted && plugins.data?.some((plugin) => plugin.id === "mail" && plugin.runtimeState === "active") === true;
  const accounts = useCapability<{ accounts: { mailbox?: { unread: number } | null }[] }>("mail.accounts.list", { includeMailboxSummary: true }, { enabled });
  useEngineEvents((event) => {
    if (!enabled || event.type !== "entity.changed" || !("kind" in event.payload)) return;
    const { kind } = event.payload;
    if (kind === "mail-message" || kind === "mail-mailbox" || kind === "mail-account" || kind === "mail-cache") void accounts.refetch({ cancelRefetch: false });
  });
  const rows = accounts.data?.accounts;
  if (!enabled || accounts.isError || !rows?.every((row) => row.mailbox)) return null;
  return rows.reduce((total, row) => total + (row.mailbox?.unread ?? 0), 0);
}

/** 按插件启用状态过滤 rail / 标签 / 命令（启停无需刷新页面）。 */
function PluginFilter({ ready, registry, resetList, onVaultName }: { ready: boolean; registry: ContributionRegistry; resetList: RefObject<(() => void) | null>; onVaultName(name: string): void }) {
  const { vaultId, endpoint } = useEngine();
  const qc = useQueryClient();
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info");
  useLayoutEffect(() => onVaultName(vault.data?.name ?? "HUHU"), [onVaultName, vault.data?.name]);
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const [listGeneration, setListGeneration] = useState(0);
  useLayoutEffect(() => {
    resetList.current = () => {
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
  }, [qc, registry, resetList, vaultId]);
  useLayoutEffect(() => {
    registry.setEnabledPlugins(plugins.data?.filter(hasPluginContributions).map(({ id }) => id) ?? "pending", new Map(plugins.data?.flatMap((plugin) => (plugin.reasonCode ? [[plugin.id, plugin.reasonCode] as const] : []))));
  }, [plugins.data, registry]);
  const canWriteDrafts = ready && endpoint.host.kind === "desktop" && vault.isSuccess && vault.data.readOnly === false && plugins.isSuccess && plugins.data.some((plugin) => plugin.id === "tasks" && plugin.runtimeState === "active");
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
    ({ kind, id, path }: PaletteSearchHit) => {
      const open = (module: string, onOpen: () => void) =>
        ui.getState().openModule(module, {
          onOpen: () => {
            onOpen();
            focusOpenedModule(ui, module);
          },
          isCurrent: () => current.current === client && registry.getSnapshot().modules.some(({ id }) => id === module),
        });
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

interface AppProps {
  endpoint: EngineEndpoint | null;
  state: EngineState;
  onVaultChange?(vault: VaultHostState): void;
  onRestartEngine?(): void;
  onConnection?(state: "connected" | "reconnecting"): void;
  browser?: boolean;
}

export function WorkbenchApp(props: AppProps) {
  const endpoint = props.endpoint;
  const currentScope = useRef<{ key: string; desktopVaultId: string | undefined }>(undefined);
  const exitScope = endpoint ? (endpoint.host.kind === "browser" ? `browser:${endpoint.vaultId}:${endpoint.host.sessionId}` : `desktop:${endpoint.vaultId}`) : currentScope.current?.key;
  const desktopVaultId = endpoint ? (endpoint.host.kind === "desktop" ? endpoint.vaultId : undefined) : currentScope.current?.desktopVaultId;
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

function WorkbenchView(props: AppProps) {
  const files = readSshFileWindow(location.hash);
  const tools = props.browser ? undefined : readSshToolWindow(location.hash);
  const terminal = props.browser ? undefined : readSshTerminalWindow(location.hash);
  const target = files ?? tools ?? terminal;
  if (!target) return <WorkbenchShell {...props} />;
  const { endpoint, state, onConnection } = props;
  if (!endpoint || target.vaultId !== endpoint.vaultId) {
    return <EmptyState title={state === "starting" || (state === "ready" && !endpoint) ? "正在连接原 SSH 会话…" : "原 SSH 会话所在的 Vault 未连接"} />;
  }
  return (
    <EngineProvider endpoint={endpoint} {...(onConnection ? { onConnection } : {})}>
      {"fileSessionId" in target ? (
        <SshFileWindow id={target.fileSessionId} />
      ) : "runId" in target ? (
        <SshWorkspaceWindow target={target} />
      ) : "handoffId" in target ? (
        <SshTerminalWindow target={target} />
      ) : (
        <SshToolWindow hostId={target.hostId} shellId={target.shellId} name={target.name} />
      )}
    </EngineProvider>
  );
}

function WorkbenchShell({ endpoint, state, onVaultChange, onRestartEngine, onConnection, browser = false }: AppProps) {
  const [vaultName, setVaultName] = useState("HUHU");
  const currentEndpoint = useRef(endpoint);
  const notificationRequest = useRef(0);
  const resetPluginList = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    currentEndpoint.current = endpoint;
  }, [endpoint]);
  const handleConnection = useCallback<NonNullable<AppProps["onConnection"]>>(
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
  const navigation = useMemo(() => (browser ? createBrowserNavigation(ui, window) : null), [browser, ui]);
  useLayoutEffect(() => navigation?.start(), [navigation]);
  const openNotification = useCallback<OpenNotification>(
    ({ id, module, occurrence }, source) => {
      const open = () => {
        const state = ui.getState();
        const destination = module || "home";
        return state.activeModule === destination || state.openModule(destination);
      };
      if (occurrence) {
        const request = ++notificationRequest.current;
        void ui.getState().openModule("automations", {
          guardCurrent: true,
          isCurrent: () => request === notificationRequest.current && currentEndpoint.current?.vaultId === source.vaultId && currentEndpoint.current.baseUrl === source.baseUrl,
          onOpen: () => writeAutomationOccurrenceLink(source.vaultId, occurrence),
        });
      } else if (module === "mail") void requestMailNotification({ id, vaultId: source.vaultId, endpoint: source.baseUrl }, open);
      else open();
    },
    [ui],
  );
  const client = useMemo(() => (endpoint ? new EngineClient(endpoint) : null), [endpoint]);
  // A new endpoint has a fresh registry and query cache. The navigation store stays with the shell.
  const registry = useMemo(() => {
    const r = new ContributionRegistry();
    r.register(
      createNotesContributions((onOpen) => {
        void ui.getState().openModule("notes", { onOpen, isCurrent: () => currentEndpoint.current === endpoint && r.hasVisiblePlugin("notes") });
      }),
    );
    r.register(
      createTasksContributions((onOpen) => {
        void ui.getState().openModule("tasks", { onOpen, isCurrent: () => currentEndpoint.current === endpoint && r.hasVisiblePlugin("tasks") });
      }),
    );
    // 通过当前页的离开检查后，再让账本命令设置新记录标志。取消时不留下待打开的表单。
    const ledger = createLedgerContributions(() => ui.getState().setSection("ledger", "records"));
    r.register({
      ...ledger,
      commands: ledger.commands.map((command) => ({
        ...command,
        run: () => {
          void ui.getState().openModule("ledger", {
            isCurrent: () => currentEndpoint.current === endpoint && r.hasVisiblePlugin("ledger"),
            onOpen: command.run,
          });
        },
      })),
    });
    const mail = createMailContributions(() => ui.getState().openModule("mail"));
    r.register({ ...mail, modules: mail.modules.map((module) => ({ ...module, badge: useMailUnread })) });
    r.register(createSafeContributions(() => (currentEndpoint.current === endpoint && r.hasVisiblePlugin("safe") ? client : null)));
    r.register(createHomecliContributions(() => ui.getState().openModule("homecli")));
    r.register(automationsUi);
    r.register(sshUi);
    // Gateway authorization stays inspectable and revocable while SSH is disabled.
    r.register({ grantPanels: [{ id: "ssh.hosts", plugin: "kernel", component: SshHostGrants }] });
    r.register(versioningUi);
    r.register(createMcpContributions(r));
    r.register({ settingsPages: systemSettingsPages() });
    r.register({
      modules: [
        {
          id: "home",
          plugin: "kernel",
          title: "工作台",
          group: "primary",
          order: 0,
          icon: <House size={18} aria-hidden />,
          component: () => <HomeModule ui={ui} registry={r} />,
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

  // 引擎就绪后应用该 Vault 保存的外观设置
  useLayoutEffect(() => {
    if (!client) return;
    const appearanceRead = new AbortController();
    const appearance = appearanceController();
    const initialAppearance = appearance.get();
    const releaseVaultAppearance = appearance.bindVault(client.endpoint);
    void client
      .call<{ appearance: Record<string, unknown> }>("settings.get", {}, { signal: appearanceRead.signal })
      .then((settings) => {
        if (!appearanceRead.signal.aborted && appearance.get() === initialAppearance) appearance.setForVault(client.endpoint, settings.appearance);
      })
      .catch(() => undefined);
    return () => {
      appearanceRead.abort();
      releaseVaultAppearance();
    };
  }, [client]);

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
        notifications={<NotificationBell key={endpoint?.vaultId} onOpenCenter={() => ui.getState().openModule("health", { onOpen: () => ui.getState().setSection("health", "notifications") })} onOpenNotification={openNotification} />}
        statusBar={<ShellStatusBar ui={ui} />}
        search={endpoint ? <WorkbenchCommandPalette registry={registry} ui={ui} /> : <CommandPalette registry={registry} ui={ui} />}
        {...(onVaultChange && { onVaultChange })}
        onOpenTour={() => setTourOpen(true)}
      />
      <WorkbenchTourDialog open={tourOpen} onClose={() => setTourOpen(false)} />
    </>
  );
  const withFilter = (
    <>
      {endpoint ? <LedgerDeletionConnection /> : null}
      {endpoint ? <DocumentSessionConnection /> : null}
      {endpoint && !browser && host() ? <SshStartup /> : null}
      {shell}
      {endpoint ? <PluginFilter ready={shellState === "ready"} registry={registry} resetList={resetPluginList} onVaultName={setVaultName} /> : null}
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
    <EngineProvider key={client.connectionGeneration} endpoint={client.endpoint} onConnection={handleConnection}>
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
