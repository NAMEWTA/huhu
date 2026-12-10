import {
  Banner,
  ControlsProvider,
  CrossfadeSwitch,
  EmptyState,
  Hint,
  IconButton,
  MotionProvider,
  Segmented,
  SlideDrawer,
  TabLayoutContext,
  TabStrip,
  stripTabId,
  useCrossfadePaneActive,
  useNarrowNavigation,
  useWorkbenchFeedback,
  type CrossfadePane,
} from "@huhu/ui";
import { AlertCircle, ChevronRight, Compass, Folder, LayoutGrid, LogOut, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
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
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { ModuleIconsContext, SettingsPagesContext, type ContributionRegistry, type ModuleContribution } from "../contributions.js";
import { host, type VaultHostState } from "../settings/host.js";
import { useOptionalEngine } from "../engine-client/react.js";
import { useRegionCycle } from "./region-cycle.js";
import { WindowTitleBar } from "./WindowTitleBar.js";
import { focusOpenedModule } from "./destination-focus.js";
import { VaultMenu } from "./VaultMenu.js";
import { VaultSwitchContext, VaultSwitchDialog } from "./VaultSwitchDialog.js";
import { registerModuleLeaveGuard, SIDEBAR_DEFAULT, SIDEBAR_MAX, SIDEBAR_MIN, type UiState } from "../state/ui-store.js";
import { collectDirtyDocs } from "../state/flushers.js";
import { checkExitParticipants, localExitRequest } from "../state/exit-participants.js";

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
          <button type="button" className="hu-btn" onClick={() => this.setState({ error: null })}>
            重新加载模块
          </button>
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
  /** 面包屑栏右侧插槽（通知入口等，需要 EngineProvider 才能渲染）。 */
  statusSlot?: ReactNode;
  /** 底部状态栏内容（需要 EngineProvider）。 */
  statusBar?: ReactNode;
  /** 顶栏右侧的展开搜索（CommandPalette）。它需要宿主提供的引擎客户端，所以由宿主装配。 */
  search?: ReactNode;
  /** 提供后，工作台导航抽屉底部出现「工作台导览」入口。 */
  onOpenTour?(): void;
}

const EMPTY_PANE = "__empty__";
const isTerminalTab = (id: string) => id === "ssh" || id === "homecli";

function OpenModuleTab({ ui, id, children }: { ui: StoreApi<UiState>; id: string; children: ReactNode }) {
  // CrossfadeSwitch can retain its previous node until the exit completes.
  const open = useStore(ui, (state) => state.openTabs.includes(id));
  return open ? children : null;
}

function VisitedPane({ children }: { children: ReactNode }) {
  const active = useCrossfadePaneActive();
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return visited ? children : null;
}

function useVisitedModulePane(module: ModuleContribution | undefined, storedSection: string | undefined, ui: StoreApi<UiState>, navigate: (id: string, target?: string) => void, { restoreFocus = false, releaseOnClose = false } = {}) {
  const View = module?.component;
  const id = module?.id;
  const section = module?.sections?.find((item) => item.id === storedSection)?.id ?? module?.sections?.[0]?.id ?? "";
  return useMemo<CrossfadePane | undefined>(() => {
    if (!View || !id) return undefined;
    const content = (
      <VisitedPane>
        <ModuleBoundary moduleId={id}>
          <View section={section} onSection={(next) => ui.getState().setSection(id, next)} onNavigate={navigate} registerLeaveGuard={(guard) => registerModuleLeaveGuard(ui, id, guard)} />
        </ModuleBoundary>
      </VisitedPane>
    );
    return {
      key: id,
      restoreFocus,
      node: releaseOnClose ? (
        <OpenModuleTab ui={ui} id={id}>
          {content}
        </OpenModuleTab>
      ) : (
        content
      ),
    };
  }, [View, id, section, ui, navigate, restoreFocus, releaseOnClose]);
}

type NavSection = NonNullable<ModuleContribution["sections"]>[number];
type ShellNavigation = ({ kind: "workbench" } | { kind: "section"; moduleId: string }) & { narrow: boolean; open: boolean };

function SectionNavigation({
  label,
  moduleId,
  sections,
  current,
  currentRef,
  onSelect,
}: {
  label: string;
  moduleId: string;
  sections: readonly NavSection[];
  current: string;
  currentRef?: RefObject<HTMLButtonElement | null>;
  onSelect(id: string): void;
}) {
  return (
    <nav className="shell-section-nav" aria-label={label}>
      {sections.map((section, i) => (
        <Fragment key={section.id}>
          {section.group && section.group !== sections[i - 1]?.group ? <div className="shell-section-nav-group">{section.group}</div> : null}
          <button
            ref={section.id === current ? currentRef : undefined}
            type="button"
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
          </button>
        </Fragment>
      ))}
    </nav>
  );
}

const ENGINE_TEXT = { ready: "引擎就绪", starting: "引擎启动中", stopped: "引擎已停止", crashed: "引擎已停止" } as const;

/** 应用外壳（原型 App）：窗口栏 → 左侧图标栏 + 主区（标签条 → 面包屑栏 → 模块页面）。模块各自带自己的导航栏。 */
export function AppShell({ registry, ui, vaultName, engineState, onRestartEngine, onVaultChange, statusSlot, statusBar, search, onOpenTour }: AppShellProps) {
  const requestLogout = useContext(BrowserLogoutContext);
  const feedback = useWorkbenchFeedback();
  const { modules, settingsPages, pluginsPending } = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const s = useStore(ui);
  const vaultId = useOptionalEngine()?.vaultId;
  const moduleTabId = useId();
  const tabLayout = useMemo(() => ({ layout: s.tabLayout, setLayout: s.setTabLayout }), [s.tabLayout, s.setTabLayout]);
  const moduleTabs = useMemo(
    () =>
      s.openTabs.flatMap((id) => {
        const module = modules.find((item) => item.id === id);
        return module ? [{ id, label: module.title, icon: module.icon }] : [];
      }),
    [s.openTabs, modules],
  );
  const [switchOpen, setSwitchOpen] = useState(false);
  const switchChecking = useRef<AbortController | null>(null);
  const narrow = useNarrowNavigation();
  const [nav, setNav] = useState<ShellNavigation | null>(null);
  const navOpen = nav?.kind === "workbench" && nav.narrow === narrow && nav.open;
  const closeNavigation = () => setNav((current) => (current?.open ? { ...current, open: false } : current));
  const navButtonRef = useRef<HTMLButtonElement>(null);
  const currentNavItemRef = useRef<HTMLButtonElement>(null);
  const sectionNavButtonRef = useRef<HTMLButtonElement>(null);
  const currentSectionRef = useRef<HTMLButtonElement>(null);
  const afterNavClosed = useRef<(() => void) | null>(null);
  useRegionCycle();
  const [switchTarget, setSwitchTarget] = useState<{ path: string; name: string } | undefined>(undefined);
  useLayoutEffect(
    () => () => {
      switchChecking.current?.abort();
      switchChecking.current = null;
    },
    [vaultId],
  );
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
      if (!onVaultChange || switchOpen || switchChecking.current) return;
      const attempt = new AbortController();
      switchChecking.current = attempt;
      void checkExitParticipants({ ...localExitRequest("vault"), signal: attempt.signal })
        .then((allowed) => {
          if (!allowed || attempt.signal.aborted) return;
          setSwitchTarget(target);
          setSwitchOpen(true);
        })
        .catch((cause: unknown) => {
          if (!attempt.signal.aborted) feedback(cause instanceof Error ? cause.message : "无法切换资料库", "error");
        })
        .finally(() => {
          if (switchChecking.current === attempt) switchChecking.current = null;
        });
    },
    [feedback, onVaultChange, switchOpen],
  );
  useEffect(
    () =>
      host()?.appMenu?.onAction((action) => {
        if (action.kind === "vault") {
          void host()
            ?.pickOpenPath("directory")
            .then((path) => {
              if (path) requestVaultSwitch({ path, name: path.split(/[\\/]/).filter(Boolean).at(-1) ?? path });
            });
        } else if (engineState === "ready") {
          if (action.kind === "palette") ui.getState().setPaletteOpen(true);
          if (action.kind === "focus") ui.getState().setFocusMode(!ui.getState().focusMode);
        }
      }),
    [engineState, requestVaultSwitch, ui],
  );
  const moduleIcons = useMemo(() => {
    const map: Record<string, ReactNode> = {};
    for (const m of modules) map[m.plugin] ??= m.icon; // 一个插件有多个模块时取第一个
    return map;
  }, [modules]);
  const active = modules.find((m) => m.id === s.activeModule) ?? null;
  const Active = active?.component;
  const main = modules.filter((m) => m.group !== "system");
  const system = modules.filter((m) => m.group === "system");
  const home = modules.find((m) => m.id === "home") ?? modules[0] ?? null;
  // 设置模块的导航由注册表里可见的设置页动态生成：系统组在前，插件组在后；插件停用后它的页随之消失
  const sections = useMemo<NavSection[]>(
    () => (active?.id === "settings" ? settingsPages.map((p) => ({ id: p.id, label: p.title, icon: p.icon, group: p.plugin === "kernel" ? "系统" : "插件" })) : (active?.sections ?? [])),
    [active, settingsPages],
  );
  // 当前分区不在可见列表里（插件被停用、切换 Vault 等）时，回到第一项
  const stored = (active && s.sections[active.id]) || "";
  const section = sections.some((x) => x.id === stored) ? stored : (sections[0]?.id ?? "");
  /** 模块内的跳转：不走 openModule 的“目标已是当前模块就切换侧栏折叠”逻辑；设置页不存在（插件已停用）时落到第一项并提示。 */
  const navigate = useCallback(
    (id: string, target?: string) => {
      const state = ui.getState();
      if (target) {
        if (id === "settings" && !settingsPages.some((p) => p.id === target)) feedback("该插件未启用，对应的设置页不可用", "warning");
        else state.setSection(id, target);
      }
      if (ui.getState().activeModule !== id) state.openModule(id);
    },
    [feedback, settingsPages, ui],
  );
  const setSection = (id: string) => active && s.setSection(active.id, id);
  const openPaletteFromButton = ({ currentTarget }: { currentTarget: HTMLButtonElement }) => {
    currentTarget.focus({ preventScroll: true });
    s.setPaletteOpen(true);
  };
  // Settings and Home can share an open editor. The exit transaction then sees both the board and the note.
  const showNotes = active?.id === "notes";
  const notesVisited = useRef(false);
  const alongsideNotes = active?.id === "settings" || active?.id === "home";
  useEffect(() => {
    if (!alongsideNotes) notesVisited.current = showNotes;
  }, [alongsideNotes, showNotes]);
  const retainNotes = showNotes || (alongsideNotes && notesVisited.current);
  const Notes = retainNotes && s.openTabs.includes("notes") ? modules.find((module) => module.id === "notes")?.component : undefined;
  const shellNav = active?.nav === "shell" && sections.length > 0;
  const sectionNavOpen = nav?.kind === "section" && narrow && nav.moduleId === active?.id && nav.open;
  const sectionNavLabel = `${active?.title ?? "模块"}导航`;
  useLayoutEffect(() => {
    if (!nav || (nav.narrow === narrow && (nav.kind === "workbench" || (shellNav && nav.moduleId === active?.id)))) return;
    afterNavClosed.current = null;
    setNav(null);
    const trigger = nav.kind === "section" ? sectionNavButtonRef.current : navButtonRef.current;
    trigger?.focus({ preventScroll: true });
  }, [active?.id, narrow, nav, shellNav]);
  const resizing = useRef<{ id: number; x: number; width: number } | null>(null);
  const [isResizing, setResizing] = useState(false);
  useEffect(() => {
    if (narrow || s.focusMode || s.sidebarCollapsed || !shellNav) {
      resizing.current = null;
      setResizing(false);
    }
  }, [narrow, s.focusMode, s.sidebarCollapsed, shellNav]);
  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    resizing.current = { id: e.pointerId, x: e.clientX, width: s.sidebarWidth };
    setResizing(true);
  };
  const endResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (resizing.current?.id !== e.pointerId) return;
    if (e.type === "pointercancel") s.setSidebarWidth(resizing.current.width);
    resizing.current = null;
    setResizing(false);
  };

  const railItem = (m: (typeof modules)[number]) => {
    const badge = m.badge?.() ?? null;
    const on = m.id === s.activeModule;
    return (
      <Hint key={m.id} label={m.title} side="right">
        <button
          className={`shell-rail-item${on ? " active" : ""}`}
          type="button"
          data-press
          aria-label={m.title}
          data-module-id={m.id}
          aria-current={on ? "page" : undefined}
          onClick={(event) => {
            // Pointer and keyboard activation both expand from the icon's measured centre, relative to the workspace later.
            const box = event.currentTarget.getBoundingClientRect();
            void s.openModule(m.id, { origin: { x: box.left + box.width / 2, y: box.top + box.height / 2 } });
          }}
        >
          {m.icon}
          {badge ? <span className="shell-rail-dot" aria-label={`${badge} 项待处理`} /> : null}
        </button>
      </Hint>
    );
  };

  const findOpenModule = (id: string) => (s.openTabs.includes(id) ? modules.find((module) => module.id === id) : undefined);
  const homePane = useVisitedModulePane(findOpenModule("home"), s.sections.home, ui, navigate);
  const inboxPane = useVisitedModulePane(findOpenModule("inbox"), s.sections.inbox, ui, navigate, { restoreFocus: true, releaseOnClose: true });
  // Mounting the Tasks list with a large Vault takes longer than one frame, so a visited Tasks tab stays mounted
  // and switching back to it only reveals it.
  const tasksPane = useVisitedModulePane(findOpenModule("tasks"), s.sections.tasks, ui, navigate, { restoreFocus: true, releaseOnClose: true });
  const panes: CrossfadePane[] = [];
  if (Notes && engineState === "ready") {
    panes.push({
      key: "notes",
      node: (
        <ModuleBoundary moduleId="notes">
          <Notes active={showNotes || active?.id === "home"} section={s.sections.notes ?? ""} onSection={(id) => s.setSection("notes", id)} onNavigate={navigate} />
        </ModuleBoundary>
      ),
    });
  }
  if (engineState === "ready") {
    if (homePane) panes.push(homePane);
    if (inboxPane) panes.push(inboxPane);
    if (tasksPane) panes.push(tasksPane);
    for (const module of modules) {
      if (!isTerminalTab(module.id) || !s.openTabs.includes(module.id)) continue;
      const Terminal = module.component;
      panes.push({
        key: module.id,
        node: (
          <OpenModuleTab ui={ui} id={module.id}>
            <ModuleBoundary moduleId={module.id}>
              <Terminal
                active={module.id === active?.id}
                section={s.sections[module.id] ?? module.sections?.[0]?.id ?? ""}
                onSection={(id) => s.setSection(module.id, id)}
                onNavigate={navigate}
                registerLeaveGuard={(guard) => registerModuleLeaveGuard(ui, module.id, guard)}
              />
            </ModuleBoundary>
          </OpenModuleTab>
        ),
      });
    }
    if (Active && active && !showNotes && !isTerminalTab(active.id) && active.id !== homePane?.key && active.id !== inboxPane?.key && active.id !== tasksPane?.key) {
      panes.push({
        key: active.id,
        node: (
          <ModuleBoundary moduleId={active.id}>
            <Active section={section} onSection={setSection} onNavigate={navigate} registerLeaveGuard={(guard) => registerModuleLeaveGuard(ui, active.id, guard)} />
          </ModuleBoundary>
        ),
      });
    }
  }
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
            action={
              <button type="button" className="hu-btn" onClick={() => void s.openModule("plugins")}>
                打开插件中心
              </button>
            }
          />
        ) : (
          <EmptyState
            title="没有打开的功能"
            hint={narrow ? "从工作台导航选择模块。" : "选择左侧的模块开始。"}
            action={
              <button type="button" className="hu-btn" onClick={openPaletteFromButton}>
                打开功能标签
              </button>
            }
          />
        ),
    });
  }

  const shell = (
    <MotionProvider>
      <ControlsProvider>
        <ModuleIconsContext.Provider value={moduleIcons}>
          <SettingsPagesContext.Provider value={settingsPages}>
            <div className={`hu-app${s.focusMode ? " hu-focus-mode" : ""}`}>
              <WindowTitleBar
                onHome={() => home && s.openModule(home.id)}
                navigation={
                  <IconButton
                    ref={navButtonRef}
                    icon={LayoutGrid}
                    label="工作台导航"
                    aria-haspopup="dialog"
                    aria-expanded={navOpen}
                    data-testid="workbench-nav-button"
                    onClick={() => {
                      s.setPaletteOpen(false);
                      afterNavClosed.current = null;
                      setNav({ kind: "workbench", narrow, open: true });
                    }}
                  />
                }
                center={
                  onVaultChange ? (
                    <VaultMenu vaultName={vaultName} onSwitch={requestVaultSwitch} />
                  ) : (
                    <div className="shell-vault-title" data-testid="vault-name">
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
              <SlideDrawer
                key={narrow ? "mobile-workbench" : "desktop-workbench"}
                open={navOpen}
                side="left"
                {...(narrow ? { variant: "navigation" } : {})}
                title="工作台导航"
                className="shell-workbench-drawer"
                testId="workbench-drawer"
                returnFocusRef={navButtonRef}
                initialFocusRef={currentNavItemRef}
                onClose={closeNavigation}
                onClosed={() => {
                  setNav((current) => (current?.kind === "workbench" && !current.open ? null : current));
                  const next = afterNavClosed.current;
                  afterNavClosed.current = null;
                  next?.();
                }}
              >
                <nav className="shell-drawer-nav" aria-label="工作台导航">
                  {[...main, ...system].map((m) => {
                    const on = m.id === s.activeModule;
                    return (
                      <button
                        key={m.id}
                        ref={on ? currentNavItemRef : undefined}
                        type="button"
                        data-press
                        data-testid={`drawer-module-${m.id}`}
                        aria-current={on ? "page" : undefined}
                        onClick={() => {
                          // Leave guards can open their own dialogs, so run them after releasing the modal.
                          afterNavClosed.current = () =>
                            void ui.getState().openModule(m.id, {
                              onOpen: () => {
                                if (!narrow) focusOpenedModule(ui, m.id);
                              },
                            });
                          closeNavigation();
                        }}
                      >
                        <span className="shell-nav-icon" aria-hidden>
                          {m.icon}
                        </span>
                        <span className="shell-nav-label">{m.title}</span>
                      </button>
                    );
                  })}
                  {onOpenTour ? (
                    <button
                      type="button"
                      data-press
                      data-testid="drawer-tour"
                      onClick={() => {
                        afterNavClosed.current = onOpenTour;
                        closeNavigation();
                      }}
                    >
                      <span className="shell-nav-icon" aria-hidden>
                        <Compass />
                      </span>
                      <span className="shell-nav-label">工作台导览</span>
                    </button>
                  ) : undefined}
                </nav>
              </SlideDrawer>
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
                  {...(switchTarget ? { target: switchTarget } : {})}
                  onClose={() => setSwitchOpen(false)}
                  onVaultChange={(vault) => {
                    setSwitchOpen(false);
                    onVaultChange(vault);
                  }}
                />
              ) : null}
              <div className="workbench">
                {!s.focusMode && !narrow ? (
                  <nav className="rail" aria-label="功能图标栏" data-region="rail">
                    <div className="hu-rail-scroll">{main.map(railItem)}</div>
                    <div className="hu-rail-bottom">{system.map(railItem)}</div>
                  </nav>
                ) : null}
                <div className="shell-module-area">
                  <TabStrip
                    idBase={moduleTabId}
                    className="shell-tab-strip"
                    testId="workbench-tabs"
                    label="已打开的功能"
                    tabs={moduleTabs}
                    activeId={s.activeModule}
                    onActivate={s.openModule}
                    onClose={s.closeTabs}
                    closeLabel={(tab) => `关闭${tab.label}标签`}
                    closeImpact={async (tab) => {
                      if (tab.id !== "notes") return;
                      const dirty = await collectDirtyDocs();
                      if (dirty.length) return `有未保存的更改：${dirty.map((doc) => doc.label).join("、")}。关闭时会尝试保存或保留草稿。`;
                    }}
                    actions={
                      <>
                        <IconButton icon={Plus} label="打开功能标签" onClick={openPaletteFromButton} />
                        {shellNav ? (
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
                        ) : null}
                        <IconButton icon={s.focusMode ? Minimize2 : Maximize2} label={s.focusMode ? "退出专注模式" : "专注模式"} onClick={() => s.setFocusMode(!s.focusMode)} />
                      </>
                    }
                  />
                  <div className="shell-module-row">
                    {!narrow && shellNav && active ? (
                      <>
                        <CrossfadeSwitch
                          className="shell-sidebar-surface"
                          style={{ width: s.sidebarCollapsed || s.focusMode ? 0 : s.sidebarWidth === SIDEBAR_DEFAULT ? "var(--sidebar-w, 220px)" : s.sidebarWidth }}
                          activeKey={s.sidebarCollapsed || s.focusMode ? null : active.id}
                          panes={
                            s.sidebarCollapsed || s.focusMode
                              ? []
                              : [
                                  {
                                    key: active.id,
                                    node: (
                                      <aside className="hu-primary-nav" aria-label="模块侧栏" data-region="sidebar" style={{ width: s.sidebarWidth === SIDEBAR_DEFAULT ? "var(--sidebar-w, 220px)" : s.sidebarWidth }}>
                                        <div className="hu-nav-heading">
                                          <strong>{active.title}</strong>
                                        </div>
                                        <SectionNavigation label={sectionNavLabel} moduleId={active.id} sections={sections} current={section} onSelect={setSection} />
                                      </aside>
                                    ),
                                  },
                                ]
                          }
                        />
                        {!s.focusMode && !s.sidebarCollapsed ? (
                          <div
                            className="shell-column-resizer"
                            role="separator"
                            aria-label="调整导航栏宽度"
                            aria-orientation="vertical"
                            aria-valuenow={s.sidebarWidth}
                            aria-valuemin={SIDEBAR_MIN}
                            aria-valuemax={SIDEBAR_MAX}
                            tabIndex={0}
                            data-resizing={isResizing || undefined}
                            onPointerDown={startResize}
                            onPointerMove={(event) => {
                              const drag = resizing.current;
                              if (drag?.id === event.pointerId) s.setSidebarWidth(drag.width + event.clientX - drag.x);
                            }}
                            onPointerUp={endResize}
                            onPointerCancel={endResize}
                            onLostPointerCapture={endResize}
                            onDoubleClick={() => s.setSidebarWidth(SIDEBAR_DEFAULT)}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowRight") s.setSidebarWidth(s.sidebarWidth + 12);
                              if (e.key === "ArrowLeft") s.setSidebarWidth(s.sidebarWidth - 12);
                            }}
                          />
                        ) : null}
                      </>
                    ) : null}
                    <main className="hu-main-shell" data-region="content">
                      <div className="hu-breadcrumb-bar">
                        <div className="hu-breadcrumb">
                          <Folder size={13} aria-hidden />
                          <span>{vaultName}</span>
                          <ChevronRight size={12} aria-hidden />
                          <span className="current">{active?.title ?? "—"}</span>
                        </div>
                        <div className="row">
                          <span className={engineState === "ready" ? "shell-visually-hidden" : "shell-quiet-button"} data-testid="engine-state" role="status">
                            {engineState !== "ready" ? <AlertCircle size={13} aria-hidden /> : null}
                            <span>{ENGINE_TEXT[engineState]}</span>
                          </span>
                          {engineState === "ready" ? statusSlot : null}
                        </div>
                      </div>
                      {engineState !== "ready" ? (
                        <Banner
                          tone={engineState === "starting" ? "blue" : "danger"}
                          action={
                            engineState === "crashed" || engineState === "stopped" ? (
                              <button type="button" className="hu-btn" onClick={onRestartEngine}>
                                重启引擎
                              </button>
                            ) : null
                          }
                        >
                          {engineState === "starting" ? "工作台引擎正在启动…" : "工作台引擎未连接"}
                        </Banner>
                      ) : null}
                      {active?.nav === "tabs" && sections.length > 0 ? (
                        <Segmented
                          className="hu-module-local-tabs"
                          label={`${active.title}页面`}
                          value={section}
                          options={sections.map((x) => ({ value: x.id, label: x.label, ...(x.tabIcon ? { icon: x.tabIcon } : {}) }))}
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
                          mode={s.navigationOrigin ? "zoom" : "peer"}
                          origin={s.navigationOrigin}
                        />
                      </div>
                    </main>
                  </div>
                </div>
              </div>
              <footer className="shell-status-bar">{engineState === "ready" ? statusBar : null}</footer>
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
