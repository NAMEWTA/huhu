import type { TabLayout } from "@huhu/ui";
import { createStore, type StoreApi } from "zustand/vanilla";
import { localExitRequest, type ExitParticipant } from "./exit-participants.js";

interface ModuleOpen {
  returnFocus?: HTMLElement | (() => HTMLElement | null);
  /** Omitted by direct activation of a rail icon: re-selecting the current module then toggles its sidebar. */
  onOpen?(): void;
  /** Deliver a verified source intent only after admission and immediately before the target activates. */
  beforeEnter?(): void;
  isCurrent?(): boolean;
  guardCurrent?: boolean;
}

export interface UiState {
  activeModule: string | null;
  openTabs: string[];
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  followAppearance: boolean;
  detailOpen: boolean;
  focusMode: boolean;
  paletteOpen: boolean;
  /** 各模块当前分区（外壳导航 / 顶部标签用）。 */
  sections: Record<string, string>;
  setSection(module: string, id: string): void;
  openModule(id: string, request?: ModuleOpen): boolean | Promise<boolean>;
  closeTabs(ids: readonly string[]): boolean | Promise<boolean>;
  tabLayout: TabLayout;
  setTabLayout(layout: TabLayout): void;
  toggleSidebar(): void;
  setSidebarWidth(w: number): void;
  resetSidebarWidth(): void;
  setDetailOpen(open: boolean): void;
  setFocusMode(on: boolean): void;
  setPaletteOpen(open: boolean): void;
}

export const SIDEBAR_MIN = 176; // 原型 navWidth：默认 220，范围 176–300
export const SIDEBAR_MAX = 300;
export const SIDEBAR_DEFAULT = 220;

export type UiPersisted = Pick<
  UiState,
  "activeModule" | "openTabs" | "sidebarCollapsed" | "sidebarWidth" | "followAppearance" | "tabLayout"
>;

const TAB_LAYOUT_KEY = "huhu.workbench.tab-layout";

function readTabLayout(): TabLayout {
  try {
    return globalThis.window?.localStorage.getItem(TAB_LAYOUT_KEY) === "multi" ? "multi" : "single";
  } catch {
    return "single";
  }
}

export interface PageChange {
  target: string | null;
  tabs: readonly string[];
  returnFocus(): HTMLElement | null;
  current(): boolean;
  commit(): boolean;
}
type Admission = (change: PageChange) => boolean | Promise<boolean>;
const admissions = new WeakMap<StoreApi<UiState>, Admission>();

/** All navigation paths, including Back and closing the active tab, pass here after the leave guard. */
export function registerPageAdmission(ui: StoreApi<UiState>, admit: Admission) {
  admissions.set(ui, admit);
  return () => {
    if (admissions.get(ui) === admit) admissions.delete(ui);
  };
}

const leaveGuards = new WeakMap<StoreApi<UiState>, Map<string, ExitParticipant>>();

export function registerModuleLeaveGuard(store: StoreApi<UiState>, module: string, guard: ExitParticipant): () => void {
  const guards = leaveGuards.get(store) ?? new Map<string, ExitParticipant>();
  leaveGuards.set(store, guards);
  guards.set(module, guard);
  return () => {
    if (guards.get(module) === guard) guards.delete(module);
  };
}

/**
 * 界面状态，按 vaultId 分片（每个 Vault 一个 store）。
 * 点击当前已选模块切换侧栏折叠；每个模块最多一个标签。
 */
export function createUiStore(
  initial: Partial<UiPersisted> = {},
  onPersist?: (s: UiPersisted) => void,
): StoreApi<UiState> {
  const leave = (
    from: string | null,
    action: () => void,
    isCurrent?: () => boolean,
    destination?: { target: string | null; tabs: readonly string[] },
    focus?: ModuleOpen["returnFocus"],
  ) => {
    const admit = admissions.get(store);
    const original = store.getState().openTabs;
    const trigger = globalThis.document?.activeElement;
    const guard = from ? leaveGuards.get(store)?.get(from) : undefined;
    const approvals: Array<{ current(): boolean; notify(): void }> = [];
    const current = () =>
      admissions.get(store) === admit &&
      store.getState().activeModule === from &&
      store.getState().openTabs === original &&
      isCurrent?.() !== false &&
      (!approvals.length ||
        (from !== null &&
          leaveGuards.get(store)?.get(from) === guard &&
          approvals.every((approval) => approval.current())));
    const commit = () => {
      if (!current()) return false;
      action();
      // Guard approval, settlement and same-module actions are not departures.
      // Preserve action/onOpen errors: never consume a guard callback for a failed action.
      if (from !== store.getState().activeModule) {
        for (const approval of approvals.splice(0)) approval.notify();
      }
      return true;
    };
    const proceed = (allowed: boolean) => {
      if (!allowed || !current()) return false;
      return admit && destination
        ? admit({
            ...destination,
            current,
            commit,
            returnFocus:
              typeof focus === "function" ? focus : () => focus ?? (trigger instanceof HTMLElement ? trigger : null),
          })
        : commit();
    };
    const request = localExitRequest("navigation");
    if (from && destination && destination.target !== from)
      request.onNavigationCommitted = (current, notify) => approvals.push({ current, notify });
    const result = guard?.(request);
    return result instanceof Promise ? result.then(proceed, () => false) : proceed(result !== false);
  };
  const store: StoreApi<UiState> = createStore<UiState>((set, get) => ({
    activeModule: initial.activeModule ?? null,
    openTabs: initial.openTabs ?? [],
    sidebarCollapsed: initial.sidebarCollapsed ?? false,
    sidebarWidth: clampWidth(initial.sidebarWidth ?? SIDEBAR_DEFAULT),
    followAppearance: initial.followAppearance ?? initial.sidebarWidth === undefined,
    tabLayout: initial.tabLayout ?? readTabLayout(),
    setTabLayout: (tabLayout) => {
      set({ tabLayout });
      try {
        globalThis.window?.localStorage.setItem(TAB_LAYOUT_KEY, tabLayout);
      } catch {
        // The current session still keeps the preference if storage is unavailable.
      }
    },
    detailOpen: false,
    focusMode: false,
    paletteOpen: false,
    sections: {},
    setSection: (module, id) => set({ sections: { ...get().sections, [module]: id } }),
    openModule: (id, request) => {
      const s = get();
      if (request?.isCurrent?.() === false) return false;
      if (s.activeModule === id) {
        const enterCurrent = () => {
          request?.beforeEnter?.();
          request?.onOpen?.();
        };
        if (request?.guardCurrent) return leave(id, enterCurrent, request.isCurrent);
        if (request?.beforeEnter || request?.onOpen) enterCurrent();
        else set({ sidebarCollapsed: !s.sidebarCollapsed });
        return true;
      }
      return leave(
        s.activeModule,
        () => {
          request?.beforeEnter?.();
          const { openTabs } = get();
          set({ activeModule: id, openTabs: openTabs.includes(id) ? openTabs : [...openTabs, id], detailOpen: false });
          request?.onOpen?.();
        },
        request?.isCurrent,
        { target: id, tabs: s.openTabs.includes(id) ? s.openTabs : [...s.openTabs, id] },
        request?.returnFocus,
      );
    },
    closeTabs: (ids) => {
      const requested = new Set(ids);
      const { activeModule, openTabs } = get();
      if (!openTabs.some((id) => requested.has(id))) return false;
      const closesActive = activeModule !== null && requested.has(activeModule);
      const close = () => {
        const current = get();
        const tabs = current.openTabs.filter((id) => !requested.has(id));
        const active = closesActive ? (tabs.at(-1) ?? null) : current.activeModule;
        set({ openTabs: tabs, activeModule: active, detailOpen: closesActive ? false : current.detailOpen });
      };
      if (closesActive) {
        const tabs = openTabs.filter((id) => !requested.has(id));
        return leave(activeModule, close, undefined, { target: tabs.at(-1) ?? null, tabs });
      }
      close();
      return true;
    },
    toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    setSidebarWidth: (w) => set({ sidebarWidth: clampWidth(w), followAppearance: false }),
    resetSidebarWidth: () => set({ followAppearance: true }),
    setDetailOpen: (open) => set({ detailOpen: open }),
    setFocusMode: (on) => set({ focusMode: on }),
    setPaletteOpen: (open) => set({ paletteOpen: open }),
  }));
  if (onPersist) {
    store.subscribe((s) =>
      onPersist({
        activeModule: s.activeModule,
        openTabs: s.openTabs,
        sidebarCollapsed: s.sidebarCollapsed,
        sidebarWidth: s.sidebarWidth,
        followAppearance: s.followAppearance,
        tabLayout: s.tabLayout,
      }),
    );
  }
  return store;
}

/** 打开设置并定位到某一页（不走 openModule 的“再次点击折叠侧栏”逻辑）。页不存在时由外壳回退到第一项。 */
export function openSettings(ui: StoreApi<UiState>, page?: string): void {
  const s = ui.getState();
  const select = () => {
    if (page) s.setSection("settings", page);
  };
  if (s.activeModule === "settings") select();
  else void s.openModule("settings", { onOpen: select });
}

function clampWidth(w: number): number {
  return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));
}
