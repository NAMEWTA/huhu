import { Button, ContentButton } from "@huhu/ui/controls";
import {
  AdjustableSeparator,
  Banner,
  ControlsProvider,
  CrossfadeSwitch,
  EmptyState,
  IconButton,
  MotionProvider,
  Segmented,
  SlideDrawer,
  TabLayoutContext,
  APPEARANCE_CHANGED,
  TabStrip,
  stripTabId,
  useNarrowNavigation,
  useWorkbenchFeedback,
  type CrossfadePane,
  type MenuAction,
} from "@huhu/ui";
import {
  AlertCircle,
  ChevronDown,
  Compass,
  Folder,
  House,
  Keyboard,
  LayoutGrid,
  LogOut,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
} from "lucide-react";
import {
  Component,
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ErrorInfo,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { ModuleEntryIntent } from "../contributions.js";
import { useKeepAlive, ModulePane } from "./keep-alive.js";
import type { StoreApi } from "zustand/vanilla";
import {
  ModuleIconsContext,
  SettingsPagesContext,
  type ContributionRegistry,
  type ModuleContribution,
} from "../contributions.js";
import { host, type VaultHostState } from "../settings/host.js";
import { useOptionalEngine } from "../engine-client/react.js";
import { useRegionCycle } from "./region-cycle.js";
import { railGroups, usePluginOrder } from "../plugins/plugin-order.js";
import { ModuleRail } from "./ModuleRail.js";
import { HomeQuickActions } from "../home/HomeQuickActions.js";
import { WindowTitleBar } from "./WindowTitleBar.js";
import { focusOpenedModule } from "./destination-focus.js";
import { VaultMenu } from "./VaultMenu.js";
import { VaultSwitchContext, VaultSwitchDialog } from "./VaultSwitchDialog.js";
import { SIDEBAR_DEFAULT, SIDEBAR_MAX, SIDEBAR_MIN, type UiState } from "../state/ui-store.js";
import { collectDirtyDocs, currentVaultExitScope } from "../state/flushers.js";
import { checkExitParticipants, localExitRequest, type ExitApproval } from "../state/exit-participants.js";

export const BrowserLogoutContext = createContext<(() => void) | undefined>(undefined);

class ModuleBoundary extends Component<{ children: ReactNode; moduleId: string }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(_e: Error, _i: ErrorInfo) {
    // 错误已显示在模块区域内；外壳继续可用
  }
  override componentDidUpdate(prev: { moduleId: string }) {
    if (prev.moduleId !== this.props.moduleId && this.state.error) this.setState({ error: null });
  }
  override render() {
    if (this.state.error) {
      return (
        <div className="hu-module-error" role="alert">
          <strong>这个模块出错了</strong>
          <span>{this.state.error.message}</span>
          <Button onClick={() => this.setState({ error: null })}>重新加载模块</Button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface AppShellProps {
  registry: ContributionRegistry;
  ui: StoreApi<UiState>;
  vaultName: string;
  engineState: "starting" | "ready" | "stopped" | "crashed";
  onRestartEngine?(): void;
  onVaultChange?(vault: VaultHostState): void;
  /** 标题栏中央的通知入口和面包屑栏右侧的外观控件仅在引擎就绪时挂载。 */
  notifications?: ReactNode;
  statusSlot?: ReactNode;
  /** 底部状态栏内容（需要 EngineProvider）。 */
  statusBar?: ReactNode;
  /** 顶栏右侧的展开搜索（CommandPalette）。它需要宿主提供的引擎客户端，所以由宿主装配。 */
  search?: ReactNode;
  /** 提供后，工作台侧栏展开后底部出现「工作台导览」入口。 */
  onOpenTour?(): void;
}

const EMPTY_PANE = "__empty__";
type NavSection = NonNullable<ModuleContribution["sections"]>[number];
type ShellNavigation = ({ kind: "workbench" } | { kind: "section"; moduleId: string }) & {
  narrow: boolean;
  open: boolean;
};

function SectionNavigation({
  navRef,
  label,
  moduleId,
  sections,
  current,
  currentRef,
  onSelect,
}: {
  navRef?: Ref<HTMLElement>;
  label: string;
  moduleId: string;
  sections: readonly NavSection[];
  current: string;
  currentRef?: RefObject<HTMLButtonElement | null>;
  onSelect(id: string): void;
}) {
  return (
    <nav ref={navRef} className="shell-section-nav" aria-label={label}>
      {sections.map((section, i) => (
        <Fragment key={section.id}>
          {section.group && section.group !== sections[i - 1]?.group ? (
            <div className="shell-section-nav-group">{section.group}</div>
          ) : null}
          <ContentButton
            ref={section.id === current ? currentRef : undefined}
            variant="navigation"
            data-control-hit-box=""
            data-press
            title={section.label}
            data-testid={`${moduleId}-nav-${section.id}`}
            aria-current={section.id === current ? "page" : undefined}
            onClick={() => onSelect(section.id)}
          >
            <span className="shell-nav-icon" aria-hidden>
              {section.icon}
            </span>
            <span className="shell-nav-label">{section.label}</span>
          </ContentButton>
        </Fragment>
      ))}
    </nav>
  );
}

function ModuleSidebar({
  active,
  ui,
  hidden,
  sidebarId,
  restoreSectionFocus,
  sectionNavLabel,
  sections,
  section,
  setSection,
}: {
  active: ModuleContribution;
  ui: StoreApi<UiState>;
  hidden: boolean;
  sidebarId: string;
  restoreSectionFocus: (element: HTMLElement | null) => void | (() => void);
  sectionNavLabel: string;
  sections: readonly NavSection[];
  section: string;
  setSection: (id: string) => void;
}) {
  const [preview, setSidebarPreview] = useState<number | null>(null);
  const width = useStore(ui, (state) => state.sidebarWidth);
  const follow = useStore(ui, (state) => state.followAppearance);
  const readWidth = () =>
    Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-w")) || SIDEBAR_DEFAULT;
  const [themeWidth, setThemeWidth] = useState(readWidth);
  useLayoutEffect(() => {
    const sync = () => setThemeWidth(readWidth());
    sync();
    window.addEventListener(APPEARANCE_CHANGED, sync);
    return () => window.removeEventListener(APPEARANCE_CHANGED, sync);
  }, []);
  const sidebarWidth = preview ?? (follow ? themeWidth : width);
  useLayoutEffect(() => {
    if (hidden) setSidebarPreview(null);
  }, [hidden]);
  return (
    <>
      <CrossfadeSwitch
        className="shell-sidebar-surface"
        mode="instant"
        style={{
          width: hidden ? 0 : sidebarWidth,
        }}
        activeKey={hidden ? null : active.id}
        panes={
          hidden
            ? []
            : [
                {
                  key: active.id,
                  node: (
                    <aside
                      id={`${sidebarId}-${active.id}`}
                      className="hu-primary-nav"
                      aria-label="模块侧栏"
                      data-region="sidebar"
                      style={{
                        width: sidebarWidth,
                      }}
                    >
                      <div className="hu-nav-heading">
                        <strong>{active.title}</strong>
                      </div>
                      <SectionNavigation
                        navRef={restoreSectionFocus}
                        label={sectionNavLabel}
                        moduleId={active.id}
                        sections={sections}
                        current={section}
                        onSelect={setSection}
                      />
                    </aside>
                  ),
                },
              ]
        }
      />
      {!hidden ? (
        <AdjustableSeparator
          ref={restoreSectionFocus}
          key={active.id}
          variant="divider"
          label="调整导航栏宽度"
          controls={`${sidebarId}-${active.id}`}
          value={sidebarWidth}
          min={SIDEBAR_MIN}
          max={SIDEBAR_MAX}
          step={12}
          edge="start"
          onPreviewChange={setSidebarPreview}
          onChange={ui.getState().setSidebarWidth}
          onReset={ui.getState().resetSidebarWidth}
        />
      ) : null}
    </>
  );
}

const ENGINE_TEXT = {
  ready: "引擎就绪",
  starting: "引擎启动中",
  stopped: "引擎已停止",
  crashed: "引擎已停止",
} as const;

/** 功能栏贯穿整个工作台。页签、当前位置和工具在同一网格内重排，始终保留一个模块树。 */
export function AppShell({
  registry,
  ui,
  vaultName,
  engineState,
  onRestartEngine,
  onVaultChange,
  notifications,
  statusSlot,
  statusBar,
  search,
  onOpenTour,
}: AppShellProps) {
  const requestLogout = useContext(BrowserLogoutContext);
  const feedback = useWorkbenchFeedback();
  const { modules, settingsPages, pluginsPending } = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const s = useStore(
    ui,
    useShallow(
      ({
        activeModule,
        openTabs,
        sections,
        tabLayout,
        focusMode,
        sidebarCollapsed,
        setTabLayout,
        setFocusMode,
        toggleSidebar,
        setPaletteOpen,
        setSection,
        openModule,
        closeTabs,
      }) => ({
        activeModule,
        openTabs,
        section: activeModule ? sections[activeModule] : undefined,
        tabLayout,
        focusMode,
        sidebarCollapsed,
        setTabLayout,
        setFocusMode,
        toggleSidebar,
        setPaletteOpen,
        setSection,
        openModule,
        closeTabs,
      }),
    ),
  );
  const engine = useOptionalEngine();
  const vaultId = engine?.vaultId;
  const moduleTabId = useId();
  const tabLayout = useMemo(() => ({ layout: s.tabLayout, setLayout: s.setTabLayout }), [s.tabLayout, s.setTabLayout]);
  const moduleTabs = useMemo(
    () =>
      s.openTabs.flatMap((id) => {
        const module = modules.find((item) => item.id === id);
        return module
          ? [{ id, label: module.title, icon: id === "home" ? <LayoutGrid size={14} aria-hidden /> : module.icon }]
          : [];
      }),
    [s.openTabs, modules],
  );
  const switchOwner = useMemo(() => ({ engine }), [engine]);
  const liveSwitchOwner = useRef<{ owner: typeof switchOwner; scopeCurrent: () => boolean } | null>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [switchApproval, setSwitchApproval] = useState<ExitApproval | null>(null);
  const switchChecking = useRef<{ controller: AbortController; approval: ExitApproval | null } | null>(null);
  const narrow = useNarrowNavigation();
  const railVisible = !s.focusMode && !narrow;
  const railId = useId();
  const [railExpanded, setRailExpanded] = useState(false);
  const [tabsExpanded, setTabsExpanded] = useState(false);
  const restoreQuickFocus = useRef(false);
  const [nav, setNav] = useState<ShellNavigation | null>(null);
  const navOpen = nav?.kind === "workbench" && nav.narrow === narrow && nav.open;
  const closeNavigation = () => setNav((current) => (current?.open ? { ...current, open: false } : current));
  const navButtonRef = useRef<HTMLButtonElement>(null);
  const currentNavItemRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!railVisible) {
      setRailExpanded(false);
      return;
    }
    if (!railExpanded) return;
    const collapse = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector('dialog[open], [role="menu"], [role="listbox"]')
      )
        return;
      setRailExpanded(false);
      navButtonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", collapse);
    return () => window.removeEventListener("keydown", collapse);
  }, [railVisible, railExpanded]);
  const sectionNavButtonRef = useRef<HTMLButtonElement>(null);
  const currentSectionRef = useRef<HTMLButtonElement>(null);
  const afterNavClosed = useRef<((isNarrow: boolean) => void) | null>(null);
  const finishWorkbenchNavigation = useCallback(() => {
    const next = afterNavClosed.current;
    afterNavClosed.current = null;
    next?.(narrow);
  }, [narrow]);
  useRegionCycle();
  const [switchTarget, setSwitchTarget] = useState<{ path: string; name: string } | undefined>(undefined);
  useLayoutEffect(() => {
    // Capture the real scope after the ancestor insertion effect. A picker
    // may still be pending before any switchChecking entry has been created.
    const registration = { owner: switchOwner, scopeCurrent: currentVaultExitScope() };
    liveSwitchOwner.current = registration;
    setSwitchApproval(null);
    setSwitchOpen(false);
    return () => {
      if (liveSwitchOwner.current !== registration) return;
      liveSwitchOwner.current = null;
      switchChecking.current?.controller.abort();
      switchChecking.current = null;
    };
  }, [switchOwner]);
  const switchOwnerCurrent = useCallback(() => {
    const registration = liveSwitchOwner.current;
    return registration?.owner === switchOwner && registration.scopeCurrent();
  }, [switchOwner]);
  const [vaultWritable, setVaultWritable] = useState(false);
  useEffect(() => {
    let mounted = true;
    void host()
      ?.vault.state()
      .then(
        (state) => {
          if (mounted) setVaultWritable(state.path !== null && !state.readOnly);
        },
        () => undefined,
      );
    return () => {
      mounted = false;
    };
  }, []);
  const notesActive = s.activeModule === "notes" && modules.some(({ id }) => id === "notes");
  useEffect(() => {
    void host()?.appMenu?.update(engineState === "ready", notesActive, vaultWritable);
  }, [engineState, notesActive, vaultWritable]);
  const requestVaultSwitch = useCallback(
    (target?: { path: string; name: string }) => {
      if (!switchOwnerCurrent() || !onVaultChange || switchOpen || switchChecking.current) return;
      const attempt: { controller: AbortController; approval: ExitApproval | null } = {
        controller: new AbortController(),
        approval: null,
      };
      switchChecking.current = attempt;
      let approval: ExitApproval | undefined;
      let retained = false;
      void checkExitParticipants({ ...localExitRequest("vault"), signal: attempt.controller.signal }, (accepted) => {
        approval = accepted;
      })
        .then((allowed) => {
          if (!allowed || !switchOwnerCurrent() || switchChecking.current !== attempt || !approval?.current()) return;
          retained = true;
          attempt.approval = approval;
          setSwitchApproval(approval);
          setSwitchTarget(target);
          setSwitchOpen(true);
        })
        .catch((cause: unknown) => {
          if (!attempt.controller.signal.aborted)
            feedback(cause instanceof Error ? cause.message : "无法切换资料库", "error");
        })
        .finally(() => {
          if (!retained && switchChecking.current === attempt) {
            attempt.controller.abort();
            switchChecking.current = null;
          }
        });
    },
    [feedback, onVaultChange, switchOpen, switchOwnerCurrent],
  );
  const closeVaultSwitch = useCallback((approval: ExitApproval | null) => {
    const attempt = switchChecking.current;
    if (!attempt || attempt.approval !== approval) return;
    attempt.controller.abort();
    switchChecking.current = null;
    setSwitchApproval(null);
    setSwitchOpen(false);
  }, []);
  useEffect(
    () =>
      host()?.appMenu?.onAction((action) => {
        if (action.kind === "vault") {
          if (!switchOwnerCurrent()) return;
          void host()
            ?.pickOpenPath("directory")
            .then((path) => {
              if (path) requestVaultSwitch({ path, name: path.split(/[\\/]/).filter(Boolean).at(-1) ?? path });
            })
            .catch((cause: unknown) => {
              if (switchOwnerCurrent()) feedback(cause instanceof Error ? cause.message : "无法选择目录", "error");
            });
        } else if (engineState === "ready") {
          if (action.kind === "palette") ui.getState().setPaletteOpen(true);
          if (action.kind === "focus") ui.getState().setFocusMode(!ui.getState().focusMode);
        }
      }),
    [engineState, feedback, requestVaultSwitch, switchOwnerCurrent, ui],
  );
  const moduleIcons = useMemo(() => registry.pluginIcons(), [modules, registry]);
  const active = modules.find((m) => m.id === s.activeModule) ?? null;
  const { order } = usePluginOrder(vaultId);
  const { main, system } = useMemo(() => railGroups(modules, order), [modules, order]);
  const home = modules.find((m) => m.id === "home") ?? modules[0] ?? null;
  // 设置模块的导航由注册表里可见的设置页动态生成：系统组在前，插件组在后；插件停用后它的页随之消失
  const sections = useMemo<NavSection[]>(
    () =>
      active?.id === "settings"
        ? settingsPages.map((p) => ({
            id: p.id,
            label: p.title,
            icon: p.icon,
            group: p.plugin === "kernel" ? "系统" : "插件",
          }))
        : (active?.sections ?? []),
    [active, settingsPages],
  );
  // 当前分区不在可见列表里（插件被停用、切换 Vault 等）时，回到第一项
  const stored = s.section ?? "";
  const section = sections.some((x) => x.id === stored) ? stored : (sections[0]?.id ?? "");
  /** 模块内的跳转：不走 openModule 的“目标已是当前模块就切换侧栏折叠”逻辑；设置页不存在（插件已停用）时落到第一项并提示。 */
  const navigate = useCallback(
    (id: string, target?: string, entry?: ModuleEntryIntent) => {
      const state = ui.getState();
      const select = () => {
        if (!target) return;
        if (id === "settings" && !settingsPages.some((p) => p.id === target))
          feedback("该插件未启用，对应的设置页不可用", "warning");
        else state.setSection(id, target);
      };
      if (state.activeModule !== id || entry)
        void state.openModule(id, {
          onOpen: select,
          ...(entry && { isCurrent: entry.isCurrent, beforeEnter: entry.beforeEnter }),
        });
      else select();
    },
    [feedback, settingsPages, ui],
  );
  const setSection = (id: string) => active && s.setSection(active.id, id);
  const openPaletteFromButton = ({ currentTarget }: { currentTarget: HTMLButtonElement }) => {
    currentTarget.focus({ preventScroll: true });
    s.setPaletteOpen(true);
  };
  const shellNav = active?.nav === "shell" && sections.length > 0;
  const sectionNavOpen = nav?.kind === "section" && narrow && nav.moduleId === active?.id && nav.open;
  const sectionNavLabel = `${active?.title ?? "模块"}导航`;
  useLayoutEffect(() => {
    if (
      !nav ||
      (nav.narrow === narrow && (nav.kind === "workbench" ? !railVisible : shellNav && nav.moduleId === active?.id))
    )
      return;
    setNav(null);
    const trigger = nav.kind === "section" ? sectionNavButtonRef.current : navButtonRef.current;
    (trigger ?? navButtonRef.current)?.focus({ preventScroll: true });
    // Resizing unmounts the keyed drawer before its exit animation can call onClosed.
    if (nav.kind === "workbench" && !nav.open) finishWorkbenchNavigation();
  }, [active?.id, narrow, railVisible, nav, shellNav, finishWorkbenchNavigation]);
  useLayoutEffect(() => {
    if ((!navOpen && !sectionNavOpen) || typeof ResizeObserver === "undefined") return;
    const item = navOpen ? currentNavItemRef.current : currentSectionRef.current;
    const body = item?.closest(".hu-slide-drawer-body");
    if (!body) return;
    const observer = new ResizeObserver(() => {
      const focused = body.ownerDocument.activeElement;
      if (focused && body.contains(focused)) focused.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [navOpen, sectionNavOpen]);
  const sidebarId = useId();
  const restoreSectionFocus = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    return () => {
      const doc = element.ownerDocument;
      if (!element.contains(doc.activeElement)) return;
      queueMicrotask(() => {
        if (!element.isConnected && doc.activeElement === doc.body)
          sectionNavButtonRef.current?.focus({ preventScroll: true });
      });
    };
  }, []);

  const menuItems: MenuAction[] = [
    ...(home ? [{ id: "home", icon: House, label: "返回工作台", run: () => navigate(home.id) }] : []),
    ...(engineState === "ready"
      ? [{ id: "palette", label: "搜索与命令", icon: Search, run: () => s.setPaletteOpen(true) }]
      : []),
    {
      id: "focus",
      label: s.focusMode ? "退出专注模式" : "专注模式",
      icon: s.focusMode ? Minimize2 : Maximize2,
      run: () => s.setFocusMode(!s.focusMode),
    },
    ...(onOpenTour ? [{ id: "tour", icon: Compass, label: "工作台导览", run: onOpenTour }] : []),
  ];
  const compactHeader =
    railVisible &&
    s.tabLayout === "single" &&
    engineState === "ready" &&
    moduleTabs.some(({ id }) => id === s.activeModule);

  const { retained, register, revision, safeRevision, dialog } = useKeepAlive(ui, modules, engineState === "ready");
  const panes: CrossfadePane[] = retained.map((module) => ({
    key: module.id,
    restoreFocus: module.id === "tasks",
    node: (
      <ModuleBoundary
        key={
          module.id === "safe"
            ? revision + "-" + safeRevision
            : module.id === "ssh" || module.id === "homecli"
              ? module.id
              : revision
        }
        moduleId={module.id}
      >
        <ModulePane
          module={module}
          ui={ui}
          navigate={navigate}
          register={register}
          alongsideHome={module.id === "notes" && active?.id === "home"}
          settingsSection={module.id === "settings" && active?.id === "settings" ? section : undefined}
        />
      </ModuleBoundary>
    ),
  }));
  if (!active) {
    const installedModule = s.activeModule !== null && registry.hasModule(s.activeModule);
    panes.push({
      key: EMPTY_PANE,
      node:
        installedModule && pluginsPending ? (
          <div role="status">
            <EmptyState title="正在读取插件…" />
          </div>
        ) : installedModule ? (
          <EmptyState
            title="此功能当前不可用"
            hint={registry.moduleUnavailableReason(s.activeModule!) ?? "请查看插件状态。"}
            action={<Button onClick={() => void s.openModule("plugins")}>打开插件中心</Button>}
          />
        ) : (
          <EmptyState
            title="没有打开的功能"
            hint={narrow ? "从工作台导航选择模块。" : "选择左侧的模块开始。"}
            action={<Button onClick={openPaletteFromButton}>打开功能标签</Button>}
          />
        ),
    });
  }

  // A hidden rail uses the modal host to contain focus until the chosen action can run.
  const selectFromOverlay = (id: string) => {
    afterNavClosed.current = (isNarrow) =>
      void ui.getState().openModule(id, {
        returnFocus: () => navButtonRef.current,
        isCurrent: () => registry.getSnapshot().modules.some((module) => module.id === id),
        onOpen: () => {
          if (!isNarrow) focusOpenedModule(ui, id);
        },
      });
    closeNavigation();
  };
  const rail = (
    <ModuleRail
      id={railId}
      main={main}
      system={system}
      active={s.activeModule}
      expanded={!railVisible || railExpanded}
      overlay={!railVisible}
      openModule={
        railVisible
          ? (id) =>
              void s.openModule(id, {
                returnFocus: () =>
                  Array.from(
                    document.getElementById(railId)?.querySelectorAll<HTMLElement>("[data-module-id]") ?? [],
                  ).find((el) => el.dataset.moduleId === id) ?? navButtonRef.current,
              })
          : selectFromOverlay
      }
      menuItems={menuItems}
      navigation={navButtonRef}
      currentRef={currentNavItemRef}
    >
      {narrow && engineState === "ready" && settingsPages.some(({ id }) => id === "shortcuts") && (
        <ContentButton
          variant="navigation"
          data-shell-rail-item=""
          onClick={() => {
            afterNavClosed.current = () => navigate("settings", "shortcuts");
            closeNavigation();
          }}
        >
          <span className="shell-nav-icon" aria-hidden>
            <Keyboard />
          </span>
          <span className="shell-nav-label">快捷键</span>
        </ContentButton>
      )}
      {onOpenTour && (
        <ContentButton
          variant="navigation"
          data-shell-rail-item=""
          data-testid="rail-tour"
          onClick={() => {
            if (railVisible) {
              setRailExpanded(false);
              navButtonRef.current?.focus();
              onOpenTour();
            } else {
              afterNavClosed.current = onOpenTour;
              closeNavigation();
            }
          }}
        >
          <span className="shell-nav-icon" aria-hidden>
            <Compass />
          </span>
          <span className="shell-nav-label">工作台导览</span>
        </ContentButton>
      )}
    </ModuleRail>
  );
  const shell = (
    <MotionProvider>
      <ControlsProvider>
        <ModuleIconsContext.Provider value={moduleIcons}>
          <SettingsPagesContext.Provider value={settingsPages}>
            <div
              className={`hu-app${s.focusMode ? " hu-focus-mode" : ""}`}
              data-rail={railVisible ? (railExpanded ? "expanded" : "icons") : undefined}
            >
              {railVisible && rail}
              <WindowTitleBar
                menuItems={menuItems}
                onHome={() => home && s.openModule(home.id)}
                navigation={
                  <span className="shell-navigation-trigger" data-region={railVisible ? undefined : "navigation"}>
                    <IconButton
                      ref={navButtonRef}
                      icon={railVisible && railExpanded ? PanelLeftClose : PanelLeft}
                      label="工作台导航"
                      aria-haspopup={railVisible ? undefined : "dialog"}
                      aria-controls={railVisible || navOpen ? railId : undefined}
                      aria-expanded={railVisible ? railExpanded : navOpen}
                      data-testid="workbench-nav-button"
                      onClick={() => {
                        s.setPaletteOpen(false);
                        if (railVisible) {
                          setRailExpanded((expanded) => !expanded);
                          return;
                        }
                        afterNavClosed.current = null;
                        setNav({ kind: "workbench", narrow, open: true });
                      }}
                    />
                  </span>
                }
                center={engineState === "ready" ? notifications : null}
                vault={
                  onVaultChange ? (
                    <VaultMenu vaultName={vaultName} onSwitch={requestVaultSwitch} />
                  ) : (
                    <div className="shell-vault-title" data-testid="vault-name" title={vaultName}>
                      <Folder size={13} aria-hidden />
                      <span>{vaultName}</span>
                    </div>
                  )
                }
                actions={
                  <>
                    {requestLogout && <IconButton icon={LogOut} label="退出登录" onClick={requestLogout} />}
                    {search}
                  </>
                }
              />
              {!railVisible && (
                <SlideDrawer
                  key={narrow ? "mobile-workbench" : "focus-workbench"}
                  open={navOpen}
                  side="left"
                  variant="navigation"
                  title="工作台导航"
                  testId="workbench-drawer"
                  returnFocusRef={navButtonRef}
                  initialFocusRef={currentNavItemRef}
                  onClose={closeNavigation}
                  onClosed={() => {
                    setNav((current) => (current?.kind === "workbench" && !current.open ? null : current));
                    finishWorkbenchNavigation();
                  }}
                >
                  {rail}
                </SlideDrawer>
              )}
              {narrow && active && shellNav ? (
                <SlideDrawer
                  key={active.id}
                  open={sectionNavOpen}
                  variant="navigation"
                  title={sectionNavLabel}
                  testId="section-nav-drawer"
                  returnFocusRef={sectionNavButtonRef}
                  initialFocusRef={currentSectionRef}
                  onClose={closeNavigation}
                  onClosed={() => setNav((current) => (current?.kind === "section" && !current.open ? null : current))}
                >
                  <SectionNavigation
                    label={sectionNavLabel}
                    moduleId={active.id}
                    sections={sections}
                    current={section}
                    currentRef={currentSectionRef}
                    onSelect={(id) => {
                      setSection(id);
                      closeNavigation();
                    }}
                  />
                </SlideDrawer>
              ) : null}
              {onVaultChange ? (
                <VaultSwitchDialog
                  open={switchOpen}
                  approval={switchApproval}
                  {...(switchTarget ? { target: switchTarget } : {})}
                  onClose={() => closeVaultSwitch(switchApproval)}
                  onVaultChange={(vault) => {
                    closeVaultSwitch(switchApproval);
                    onVaultChange(vault);
                  }}
                />
              ) : null}
              <div className="workbench">
                <div
                  className="shell-module-area"
                  data-inline-status={compactHeader || undefined}
                  data-tabs-expanded={tabsExpanded || undefined}
                >
                  <TabStrip
                    idBase={moduleTabId}
                    appearance="workspace"
                    testId="workbench-tabs"
                    label="已打开的功能"
                    tabs={moduleTabs}
                    activeId={s.activeModule}
                    onActivate={(id) =>
                      s.openModule(id, { returnFocus: () => document.getElementById(stripTabId(moduleTabId, id)) })
                    }
                    onClose={s.closeTabs}
                    closeLabel={(tab) => `关闭${tab.label}标签`}
                    closeImpact={async (tab) => {
                      if (tab.id !== "notes") return;
                      const dirty = await collectDirtyDocs();
                      if (dirty.length)
                        return `有未保存的更改：${dirty.map((doc) => doc.label).join("、")}。关闭时会尝试保存或保留草稿。`;
                    }}
                    leadingAction={<IconButton icon={Plus} label="打开功能标签" onClick={openPaletteFromButton} />}
                  />
                  <div className="hu-breadcrumb-bar">
                    {shellNav && (
                      <IconButton
                        ref={sectionNavButtonRef}
                        icon={narrow || s.sidebarCollapsed ? PanelLeftOpen : PanelLeftClose}
                        label={narrow ? `打开${sectionNavLabel}` : s.sidebarCollapsed ? "展开导航" : "收起导航"}
                        aria-haspopup={narrow && shellNav ? "dialog" : undefined}
                        aria-expanded={narrow && shellNav ? sectionNavOpen : undefined}
                        data-testid="section-nav-button"
                        onClick={() => {
                          if (!narrow || !active) {
                            s.toggleSidebar();
                            return;
                          }
                          s.setPaletteOpen(false);
                          setNav({ kind: "section", narrow, moduleId: active.id, open: true });
                        }}
                      />
                    )}
                    <span className="hu-breadcrumb" title={active?.title}>
                      {active?.title ?? "没有打开的功能"}
                    </span>
                    <ContentButton
                      data-phone-tabs=""
                      aria-expanded={tabsExpanded}
                      aria-label={tabsExpanded ? "收起功能标签" : "展开功能标签"}
                      aria-description={active?.title}
                      onClick={() => setTabsExpanded(!tabsExpanded)}
                    >
                      <span title={active?.title}>{active?.title ?? "标签"}</span>
                      <ChevronDown size={14} aria-hidden />
                    </ContentButton>
                    <span
                      className={engineState === "ready" ? "shell-visually-hidden" : "shell-quiet-button"}
                      data-testid="engine-state"
                      role="status"
                    >
                      {engineState !== "ready" ? <AlertCircle size={13} aria-hidden /> : null}
                      <span>{ENGINE_TEXT[engineState]}</span>
                    </span>
                    <IconButton
                      icon={s.focusMode ? Minimize2 : Maximize2}
                      label={s.focusMode ? "退出专注模式" : "专注模式"}
                      onClick={() => s.setFocusMode(!s.focusMode)}
                    />
                    <HomeQuickActions ui={ui} hidden={engineState !== "ready"} restore={restoreQuickFocus} />
                    {engineState === "ready" ? statusSlot : null}
                  </div>
                  {/* 切换插件时侧栏宽度可能变化，旧页不能留在新布局里继续绘制。 */}
                  <div className="shell-module-row">
                    {!narrow && shellNav && active ? (
                      <ModuleSidebar
                        key={active.id}
                        active={active}
                        ui={ui}
                        hidden={s.sidebarCollapsed || s.focusMode}
                        sidebarId={sidebarId}
                        restoreSectionFocus={restoreSectionFocus}
                        sectionNavLabel={sectionNavLabel}
                        sections={sections}
                        section={section}
                        setSection={setSection}
                      />
                    ) : null}
                    <main className="hu-main-shell" data-region="content">
                      {engineState !== "ready" ? (
                        <Banner
                          tone={engineState === "starting" ? "blue" : "danger"}
                          action={
                            engineState === "crashed" || engineState === "stopped" ? (
                              <Button onClick={onRestartEngine}>重启引擎</Button>
                            ) : null
                          }
                        >
                          {engineState === "starting" ? "工作台引擎正在启动…" : "工作台引擎未连接"}
                        </Banner>
                      ) : null}
                      {active?.nav === "tabs" && sections.length > 0 ? (
                        <Segmented
                          appearance="navigation"
                          label={`${active.title}页面`}
                          value={section}
                          options={sections.map((x) => ({
                            value: x.id,
                            label: x.label,
                            ...(x.tabIcon ? { icon: x.tabIcon } : {}),
                          }))}
                          onChange={setSection}
                        />
                      ) : null}
                      <div className={`shell-main-body hu-module-${active?.id ?? "none"} hu-module-section-${section}`}>
                        <CrossfadeSwitch
                          key={engineState === "ready" ? `ready:${vaultId ?? ""}` : "offline"}
                          className="shell-page-surface"
                          role={active ? "tabpanel" : undefined}
                          aria-labelledby={active ? stripTabId(moduleTabId, active.id) : undefined}
                          activeKey={active?.id ?? EMPTY_PANE}
                          panes={panes}
                          mode="instant"
                        />
                      </div>
                    </main>
                  </div>
                </div>
              </div>
              {dialog}
              <footer className="shell-status-bar">
                <span className="shell-connection" data-ready={engineState === "ready" || undefined}>
                  <span className="shell-status-dot" />
                  {ENGINE_TEXT[engineState]}
                </span>
                {engineState === "ready" ? statusBar : null}
              </footer>
            </div>
          </SettingsPagesContext.Provider>
        </ModuleIconsContext.Provider>
      </ControlsProvider>
    </MotionProvider>
  );
  return (
    <VaultSwitchContext.Provider value={onVaultChange ? requestVaultSwitch : null}>
      <TabLayoutContext.Provider value={tabLayout}>{shell}</TabLayoutContext.Provider>
    </VaultSwitchContext.Provider>
  );
}
