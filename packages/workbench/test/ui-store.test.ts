import { describe, expect, test, vi } from "vitest";
import { ContributionRegistry, SIDEBAR_MAX, SIDEBAR_MIN, createUiStore, openSettings, registerModuleLeaveGuard, type ModuleContribution } from "../src/index.js";

describe("openSettings", () => {
  test("打开设置并定位到某一页；已在设置时不切换侧栏折叠", () => {
    const s = createUiStore({ activeModule: "home", openTabs: ["home"] });
    openSettings(s, "homecli");
    expect(s.getState()).toMatchObject({ activeModule: "settings", sections: { settings: "homecli" }, sidebarCollapsed: false });
    openSettings(s, "safe");
    expect(s.getState()).toMatchObject({ activeModule: "settings", sections: { settings: "safe" }, sidebarCollapsed: false });
  });
});

describe("ui-store", () => {
  test("打开模块：每个模块最多一个标签；再点当前模块切换侧栏折叠", () => {
    const s = createUiStore();
    s.getState().openModule("tasks");
    s.getState().openModule("notes");
    s.getState().openModule("tasks");
    expect(s.getState().openTabs).toEqual(["tasks", "notes"]);
    expect(s.getState().sidebarCollapsed).toBe(false);
    s.getState().openModule("tasks");
    expect(s.getState().sidebarCollapsed).toBe(true);
  });
  test("04 来源只随真实切换落库：图标带坐标、标签与命令不带；仅带坐标的再点当前模块仍切换侧栏", async () => {
    const s = createUiStore({ activeModule: "home", openTabs: ["home"] });
    expect(s.getState().navigationOrigin).toBeNull();
    s.getState().openModule("notes", { origin: { x: 28, y: 140 } });
    expect(s.getState()).toMatchObject({ activeModule: "notes", navigationOrigin: { x: 28, y: 140 }, sidebarCollapsed: false });
    s.getState().openModule("notes", { origin: { x: 28, y: 140 } });
    expect(s.getState().sidebarCollapsed).toBe(true);
    s.getState().openModule("home");
    expect(s.getState()).toMatchObject({ activeModule: "home", navigationOrigin: null });

    const opened = vi.fn();
    s.getState().openModule("mail", { origin: { x: 1, y: 2 } });
    s.getState().openModule("tasks", { onOpen: opened });
    expect(opened).toHaveBeenCalledTimes(1);
    expect(s.getState().navigationOrigin).toBeNull();

    s.getState().openModule("mail", { origin: { x: 1, y: 2 } });
    s.getState().closeTabs(["mail"]);
    expect(s.getState().navigationOrigin).toBeNull();

    const guarded = createUiStore({ activeModule: "home", openTabs: ["home"] });
    registerModuleLeaveGuard(guarded, "home", () => false);
    expect(guarded.getState().openModule("notes", { origin: { x: 9, y: 9 } })).toBe(false);
    expect(guarded.getState()).toMatchObject({ activeModule: "home", navigationOrigin: null });
    const later = createUiStore({ activeModule: "home", openTabs: ["home"] });
    let allow!: (allowed: boolean) => void;
    registerModuleLeaveGuard(later, "home", () => new Promise<boolean>((resolve) => (allow = resolve)));
    const pending = later.getState().openModule("notes", { origin: { x: 5, y: 6 } });
    expect(later.getState().navigationOrigin).toBeNull();
    allow(true);
    await pending;
    expect(later.getState().navigationOrigin).toEqual({ x: 5, y: 6 });
  });
  test("关闭标签只关闭视图并切到相邻标签", () => {
    const s = createUiStore({ activeModule: "b", openTabs: ["a", "b"] });
    s.getState().closeTabs(["b"]);
    expect(s.getState()).toMatchObject({ activeModule: "a", openTabs: ["a"] });
    s.getState().closeTabs(["a"]);
    expect(s.getState().activeModule).toBeNull();
  });
  test("离场许可控制真实模块导航和首页标签的关闭", async () => {
    const store = createUiStore({ activeModule: "home", openTabs: ["home", "notes"] });
    let resolve!: (allowed: boolean) => void;
    let decision = new Promise<boolean>((done) => {
      resolve = done;
    });
    const unregister = registerModuleLeaveGuard(store, "home", () => decision);
    store.getState().closeTabs(["home"]);
    expect(store.getState().activeModule).toBe("home");
    resolve(false);
    await decision;
    expect(store.getState().openTabs).toEqual(["home", "notes"]);
    decision = new Promise<boolean>((done) => {
      resolve = done;
    });
    store.getState().openModule("notes");
    expect(store.getState().activeModule).toBe("home");
    resolve(true);
    await decision;
    expect(store.getState().activeModule).toBe("notes");
    unregister();
  });
  test("批量关闭只请求一次离场许可，取消保持原集合", async () => {
    const store = createUiStore({ activeModule: "b", openTabs: ["a", "b", "c"] });
    const guard = vi.fn<() => Promise<boolean>>().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    registerModuleLeaveGuard(store, "b", guard);
    await expect(store.getState().closeTabs(["a", "b"])).resolves.toBe(false);
    expect(store.getState()).toMatchObject({ activeModule: "b", openTabs: ["a", "b", "c"] });
    expect(guard).toHaveBeenCalledTimes(1);
    await expect(store.getState().closeTabs(["a", "b"])).resolves.toBe(true);
    expect(store.getState()).toMatchObject({ activeModule: "c", openTabs: ["c"] });
    expect(guard).toHaveBeenCalledTimes(2);
    expect(store.getState().closeTabs(["c"])).toBe(true);
    expect(store.getState()).toMatchObject({ activeModule: null, openTabs: [] });
  });
  test("标签排列在新 store 中读取浏览器保存的偏好", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) } });
    try {
      const store = createUiStore();
      expect(store.getState().tabLayout).toBe("single");
      store.getState().setTabLayout("multi");
      expect(createUiStore().getState().tabLayout).toBe("multi");
      store.getState().setTabLayout("single");
      expect(createUiStore().getState().tabLayout).toBe("single");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  test("侧栏宽度钳制到 200–360 并持久化", () => {
    const saved: unknown[] = [];
    const s = createUiStore({}, (p) => saved.push(p));
    s.getState().setSidebarWidth(9999);
    expect(s.getState().sidebarWidth).toBe(SIDEBAR_MAX);
    s.getState().setSidebarWidth(1);
    expect(s.getState().sidebarWidth).toBe(SIDEBAR_MIN);
    expect(saved.length).toBe(2);
    expect(createUiStore({ sidebarWidth: 300 }).getState().sidebarWidth).toBe(300);
  });
  test("命中请求等待离场许可，失效后取消，已打开模块直接接收后续请求", async () => {
    const store = createUiStore({ activeModule: "home", openTabs: ["home"] });
    const opened: string[] = [];
    let decide!: (allowed: boolean) => void;
    registerModuleLeaveGuard(
      store,
      "home",
      () =>
        new Promise<boolean>((resolve) => {
          decide = resolve;
        }),
    );
    let current = true;
    const open = (id: string) => store.getState().openModule("inbox", { onOpen: () => opened.push(id), isCurrent: () => current });
    const declined = open("first");
    expect(opened).toEqual([]);
    decide(false);
    await expect(declined).resolves.toBe(false);
    const stale = open("second");
    current = false;
    decide(true);
    await expect(stale).resolves.toBe(false);
    expect(store.getState().activeModule).toBe("home");
    expect(opened).toEqual([]);
    current = true;
    const allowed = open("third");
    decide(true);
    await expect(allowed).resolves.toBe(true);
    expect(open("fourth")).toBe(true);
    expect(opened).toEqual(["third", "fourth"]);
    expect(store.getState()).toMatchObject({ activeModule: "inbox", sidebarCollapsed: false });
  });
});

describe("ContributionRegistry", () => {
  const mod = (id: string, plugin: string, order: number): ModuleContribution => ({ id, plugin, title: id, group: "primary", order, icon: null, component: () => null });
  test("注册、排序、注销、按插件移除；快照引用稳定", () => {
    const r = new ContributionRegistry();
    let notified = 0;
    r.subscribe(() => notified++);
    const off = r.register({ modules: [mod("b", "p2", 2), mod("a", "p1", 1)] });
    r.setEnabledPlugins(["p1", "p2"]);
    const snap = r.getSnapshot();
    expect(snap.modules.map((m) => m.id)).toEqual(["a", "b"]);
    expect(r.getSnapshot()).toBe(snap);
    r.removePlugin("p1");
    expect(r.getSnapshot().modules.map((m) => m.id)).toEqual(["b"]);
    off();
    expect(r.getSnapshot().modules).toEqual([]);
    expect(notified).toBe(4);
  });

  test("等待插件列表时只公开 kernel 的模块、命令与可执行卡片", () => {
    const r = new ContributionRegistry();
    for (const plugin of ["kernel", "p1"]) {
      r.register({
        modules: [mod(plugin, plugin, 1)],
        commands: [{ id: plugin, plugin, title: plugin, run: () => undefined }],
        homeWidgets: [{ id: "sample", plugin, title: plugin, order: 1, component: () => null }],
      });
    }
    const expectContributors = (pluginsPending: boolean, plugins: string[]) => {
      const snapshot = r.getSnapshot();
      expect(snapshot.pluginsPending).toBe(pluginsPending);
      expect(snapshot.modules.map(({ plugin }) => plugin)).toEqual(plugins);
      expect(snapshot.commands.map(({ plugin }) => plugin)).toEqual(plugins);
      expect(snapshot.homeWidgets.map(({ plugin }) => plugin)).toEqual(plugins);
    };
    expectContributors(true, ["kernel"]);
    r.setEnabledPlugins(["p1"]);
    expectContributors(false, ["kernel", "p1"]);
    r.setEnabledPlugins("pending");
    expectContributors(true, ["kernel"]);
    r.setEnabledPlugins([]);
    expectContributors(false, ["kernel"]);
  });
});
