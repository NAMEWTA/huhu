import { describe, expect, test, vi } from "vitest";
import {
  ContributionRegistry,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  createUiStore,
  openSettings,
  registerModuleLeaveGuard,
  registerPageAdmission,
  type ModuleContribution,
} from "../src/index.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("openSettings", () => {
  test("打开设置并定位到某一页；已在设置时不切换侧栏折叠", () => {
    const s = createUiStore({ activeModule: "home", openTabs: ["home"] });
    openSettings(s, "homecli");
    expect(s.getState()).toMatchObject({
      activeModule: "settings",
      sections: { settings: "homecli" },
      sidebarCollapsed: false,
    });
    openSettings(s, "safe");
    expect(s.getState()).toMatchObject({
      activeModule: "settings",
      sections: { settings: "safe" },
      sidebarCollapsed: false,
    });
  });
});

describe("ui-store", () => {
  test("原任务笔记请求只在真实准入后、切换页之前交付一次；拒绝或过期不投递", async () => {
    const fresh = () => createUiStore({ activeModule: "tasks", openTabs: ["tasks"] });
    const store = fresh();
    let allowed = false;
    let current = true;
    const stopGuard = registerModuleLeaveGuard(store, "tasks", () => allowed);
    const trace: string[] = [];
    const request = {
      isCurrent: () => current,
      beforeEnter: () => {
        trace.push("before:" + store.getState().activeModule);
      },
      onOpen: () => {
        trace.push("opened:" + store.getState().activeModule);
      },
    };
    expect(await store.getState().openModule("notes", request)).toBe(false);
    expect(trace).toEqual([]);
    allowed = true;
    const pause = deferred<boolean>();
    const stopAdmission = registerPageAdmission(store, async (change) => (await pause.promise) && change.commit());
    const inFlight = store.getState().openModule("notes", request);
    expect(trace).toEqual([]);
    current = false;
    pause.resolve(true);
    expect(await inFlight).toBe(false);
    expect(store.getState().activeModule).toBe("tasks");
    expect(trace).toEqual([]);
    stopAdmission();
    current = true;
    expect(await store.getState().openModule("notes", request)).toBe(true);
    expect(trace).toEqual(["before:tasks", "opened:notes"]);
    stopGuard();
  });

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
  test("离开守卫拒绝或等待时，模块与导航选中态一起保留", async () => {
    const ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
    const opened = vi.fn();
    let allow!: (allowed: boolean) => void;
    registerModuleLeaveGuard(ui, "home", () => new Promise<boolean>((resolve) => (allow = resolve)));
    for (const approved of [false, true]) {
      const pending = ui.getState().openModule("notes", { onOpen: opened });
      expect(ui.getState().activeModule).toBe("home");
      expect(opened).not.toHaveBeenCalled();
      allow(approved);
      expect(await pending).toBe(approved);
      expect(ui.getState().activeModule).toBe(approved ? "notes" : "home");
    }
    expect(opened).toHaveBeenCalledTimes(1);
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
  test("notifies only the guard of a committed departure, never a rejected or stale request", async () => {
    const ui = createUiStore({ activeModule: "mail", openTabs: ["mail"] });
    const callbacks: number[] = [];
    const decisions: Array<ReturnType<typeof deferred<boolean>>> = [];
    registerModuleLeaveGuard(ui, "mail", (request) => {
      const n = decisions.length;
      const decision = deferred<boolean>();
      decisions.push(decision);
      request.onNavigationCommitted?.(
        () => true,
        () => callbacks.push(n),
      );
      return decision.promise;
    });
    const rejected = ui.getState().openModule("tasks");
    decisions[0]!.resolve(false);
    expect(await rejected).toBe(false);

    const deny = registerPageAdmission(ui, () => false);
    const refusedAdmission = ui.getState().openModule("tasks");
    decisions[1]!.resolve(true);
    expect(await refusedAdmission).toBe(false);
    deny();

    const same = ui.getState().openModule("mail", { guardCurrent: true });
    decisions[2]!.resolve(true);
    expect(await same).toBe(true);

    let current = true;
    const stale = ui.getState().openModule("tasks", { isCurrent: () => current });
    current = false;
    decisions[3]!.resolve(true);
    expect(await stale).toBe(false);
    expect(callbacks).toEqual([]);

    const first = ui.getState().openModule("tasks");
    const second = ui.getState().openModule("notes");
    decisions[4]!.resolve(true);
    expect(await first).toBe(true);
    decisions[5]!.resolve(true);
    expect(await second).toBe(false);
    expect(callbacks).toEqual([4]);
    expect(ui.getState().activeModule).toBe("tasks");
  });

  test.each(["approval-changed", "guard-replaced"] as const)(
    "rechecks the current guard before admission and commit: %s",
    async (kind) => {
      const ui = createUiStore({ activeModule: "mail", openTabs: ["mail"] });
      const committed = vi.fn();
      let valid = true;
      const unregister = registerModuleLeaveGuard(ui, "mail", async (request) => {
        request.onNavigationCommitted?.(() => valid, committed);
        return true;
      });
      const admitted = deferred<void>();
      const release = deferred<void>();
      let current: boolean | undefined;
      let mounted = ["mail"];
      const removeAdmission = registerPageAdmission(ui, async (change) => {
        admitted.resolve();
        await release.promise;
        current = change.current();
        if (current) mounted = [...mounted, "tasks"];
        return change.commit();
      });
      const open = ui.getState().openModule("tasks");
      await admitted.promise;
      if (kind === "approval-changed") valid = false;
      else {
        unregister();
        registerModuleLeaveGuard(ui, "mail", () => true);
      }
      release.resolve();
      expect(await open).toBe(false);
      expect(current).toBe(false);
      expect(mounted).toEqual(["mail"]);
      expect(ui.getState()).toMatchObject({ activeModule: "mail", openTabs: ["mail"] });
      expect(committed).not.toHaveBeenCalled();
      removeAdmission();
    },
  );

  test("does not notify a departure whose onOpen throws after the route action", async () => {
    const ui = createUiStore({ activeModule: "mail", openTabs: ["mail"] });
    const committed = vi.fn();
    registerModuleLeaveGuard(ui, "mail", async (request) => {
      request.onNavigationCommitted?.(() => true, committed);
      return true;
    });
    await expect(
      ui.getState().openModule("tasks", {
        onOpen: () => {
          throw new Error("synthetic onOpen failure");
        },
      }),
    ).rejects.toThrow("synthetic onOpen failure");
    expect(ui.getState().activeModule).toBe("tasks");
    expect(committed).not.toHaveBeenCalled();
  });

  test("标签排列在新 store 中读取浏览器保存的偏好", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key),
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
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
    const open = (id: string) =>
      store.getState().openModule("tasks", { onOpen: () => opened.push(id), isCurrent: () => current });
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
    expect(store.getState()).toMatchObject({ activeModule: "tasks", sidebarCollapsed: false });
  });
});

describe("ContributionRegistry", () => {
  const mod = (id: string, plugin: string, order: number): ModuleContribution => ({
    id,
    plugin,
    title: id,
    group: "primary",
    order,
    icon: null,
    component: () => null,
  });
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
