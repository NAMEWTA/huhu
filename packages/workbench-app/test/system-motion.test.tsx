// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { SettingsSchema } from "@huhu/contracts";
import { ContributionRegistry } from "@huhu/workbench";
import { McpSection } from "../../../plugins/mcp/src/ui/McpSection.js";
import { CrossfadeSwitch, MotionProvider, SlideDrawer } from "@huhu/ui";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SshModule } from "../../../plugins/ssh/src/ui/SshModule.js";
import { SettingsPagesContext } from "../../workbench/src/contributions.js";
import { CapabilityError } from "../../workbench/src/engine-client/client.js";
import { GatewayModule } from "../../workbench/src/gateway/GatewayModule.js";
import { HealthModule } from "../../workbench/src/health/HealthModule.js";
import { SshHostGrants } from "../../workbench/src/gateway/SshHostGrants.js";
import { NotificationBell } from "../../workbench/src/notifications/NotificationBell.js";
import { PluginCenterModule } from "../../workbench/src/plugins/PluginCenterModule.js";
import { catalogReturn } from "../../workbench/src/plugins/capability-link.js";
import { HostAccessPage } from "../../workbench/src/settings/HostAccessPage.js";
import { StoragePage } from "../../workbench/src/settings/StoragePage.js";
import { SettingsModule } from "../../workbench/src/settings/SettingsModule.js";
import { createUiStore } from "../../workbench/src/state/ui-store.js";

const fixtures = vi.hoisted(() => ({
  data: new Map<string, unknown>(),
  call: vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => ({ revision: 2 })),
  invalidateQueries: vi.fn(async (): Promise<void> => undefined),
}));
const engine = {
  vaultId: "fixture",
  endpoint: { baseUrl: "http://localhost", host: { kind: "desktop" as const, token: "fixture" }, vaultId: "fixture" },
  call: fixtures.call,
};
vi.mock("../../workbench/src/engine-client/react.js", () => ({
  useEngine: () => engine,
  useCapability: (name: string) => ({
    data: fixtures.data.get(name),
    isSuccess: fixtures.data.has(name),
    refetch: async () => undefined,
  }),
  useHasCapability: (name: string) => ["gateway.policy.update", "host.configure"].includes(name),
  useDiscoveredCapabilities: () => ({
    data: [{ name: "ssh.quickConnections.start" }],
    isPending: false,
    isError: false,
  }),
  useEngineEvents: () => undefined,
  useQueryClient: () => ({ invalidateQueries: fixtures.invalidateQueries }),
}));

const mcpRegistry = new ContributionRegistry();
mcpRegistry.register({ grantPanels: [{ id: "ssh.hosts", plugin: "kernel", component: SshHostGrants }] });
mcpRegistry.setEnabledPlugins([]);
const selectMcpTab = (label: string) =>
  click(
    [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === label)!,
  );
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let width: number;

beforeEach(() => {
  fixtures.data.clear();
  fixtures.call.mockReset();
  fixtures.call.mockResolvedValue({ revision: 2 });
  fixtures.invalidateQueries.mockClear();
  width = 650;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, width, 520));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      if (this.classList.contains("hu-slide-drawer"))
        expect(document.querySelector("dialog.hu-slide-drawer[open]")).toBeNull();
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (node: ReactNode, mode: "reduced" | "full" = "reduced") =>
  act(() => root.render(<MotionProvider preference={mode}>{node}</MotionProvider>));
const button = (label: string, within: ParentNode = container) =>
  [...within.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const click = (target: HTMLElement) =>
  act(() => {
    target.focus();
    target.click();
  });
const dialog = () => container.querySelector<HTMLDialogElement>("dialog[open]")!;
const esc = () =>
  act(() => {
    dialog().dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
  });
const noop = () => {};
const pointer = (element: Element, type: string, x: number, y = 0) =>
  act(() => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, isPrimary: true });
    element.dispatchEvent(event);
  });

test("SSH、通知灵动岛与工作台导航互斥，Esc 归还焦点且旧弹层无挂载", async () => {
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(max-width: 820px)" && width <= 820 }),
  );
  function Shell() {
    const [nav, setNav] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setNav(true)}>
          工作台导航
        </button>
        <SlideDrawer testId="workbench-drawer" open={nav} title="工作台导航" onClose={() => setNav(false)}>
          导航内容
        </SlideDrawer>
        <SshModule />
        <NotificationBell />
      </>
    );
  }
  fixtures.data.set("notifications.list", []);
  await mount(<Shell />);
  await click(button("工作台导航"));
  expect(dialog().dataset["testid"]).toBe("workbench-drawer");
  await click(button("主机目录"));
  expect(dialog().dataset["testid"]).toBe("ssh-sidebar-drawer");
  const sshDrawer = dialog();
  expect(container.querySelector('[data-testid="workbench-drawer"]')).toBeNull();
  expect(container.querySelector(".ssh-sidebar-backdrop")).toBeNull();
  const bell = container.querySelector<HTMLButtonElement>('[data-testid="bell"]')!;
  await openNotifications(bell);
  expect(dialog().dataset["testid"]).toBe("notification-panel");
  expect(dialog().dataset["side"]).toBe("top");
  expect(bell.getAttribute("aria-label")).toBe("通知，0 条未读");
  expect(bell.querySelector('[data-testid="unread-count"]')).toBeNull();
  expect(dialog().textContent).toContain("没有通知");
  expect(sshDrawer.hasAttribute("open")).toBe(false);
  expect(container.querySelectorAll("dialog[open]")).toHaveLength(1);
  await esc();
  expect(container.querySelector("dialog[open]")).toBeNull();
  expect(document.activeElement).toBe(bell);
  expect(fixtures.call).not.toHaveBeenCalled();
});

const notification = (id: string, read: boolean) => ({
  id,
  read,
  title: id,
  module: "home",
  at: "2026-12-02T00:00:00Z",
});
const readFirst = notification("已读甲", true);
const readSecond = notification("已读乙", true);
const unreadFirst = notification("未读甲", false);
const unreadSecond = notification("未读乙", false);
const noticeButtons = () => [...dialog().querySelectorAll<HTMLButtonElement>('[data-testid="notice-item"]')];
const openNotifications = async (trigger = container.querySelector<HTMLButtonElement>('[data-testid="bell"]')!) => {
  await act(async () => {
    trigger.focus();
    trigger.click();
    await vi.dynamicImportSettled();
  });
};
const clearRead = () => button("清除已读", dialog());

test("顶部未读数保留精确名称，展开不写入，按原端点打开提醒", async () => {
  const onOpenNotification = vi.fn();
  const first = {
    ...unreadFirst,
    body: "不应出现在顶栏的正文",
    module: "automations",
    occurrence: { planId: "p", occurrenceId: "a" },
  };
  fixtures.data.set("notifications.list", [
    first,
    ...Array.from({ length: 99 }, (_, i) => notification(String(i), false)),
  ]);
  await mount(<NotificationBell onOpenNotification={onOpenNotification} />);
  const bell = container.querySelector<HTMLButtonElement>('[data-testid="bell"]')!;
  expect(bell.textContent).toBe("99+");
  expect(bell.getAttribute("aria-label")).toBe("通知，100 条未读");
  await openNotifications(bell);
  expect(fixtures.call).not.toHaveBeenCalled();
  expect(noticeButtons()[0]?.querySelector("strong")?.title).toBe(first.title);
  await click(noticeButtons()[0]!);
  expect(fixtures.call).toHaveBeenCalledExactlyOnceWith("notifications.markRead", { ids: [first.id] }, { write: true });
  expect(onOpenNotification).toHaveBeenCalledExactlyOnceWith(first, expect.objectContaining({ vaultId: "fixture" }));
  expect(dialog()).toBeNull();
});

test("全部已读被拒时在岛内显示错误，保留原行并允许重试", async () => {
  fixtures.data.set("notifications.list", [unreadFirst]);
  fixtures.call.mockRejectedValueOnce(new Error("资料库只读"));
  await mount(<NotificationBell />);
  await openNotifications();
  const first = noticeButtons()[0];
  await click(button("全部标为已读", dialog()));
  expect(dialog().querySelector('[role="alert"]')?.textContent).toBe("资料库只读");
  expect(noticeButtons()[0]).toBe(first);
  expect(first?.dataset["read"]).toBe("false");
  expect(fixtures.invalidateQueries).not.toHaveBeenCalled();
  await click(button("全部标为已读", dialog()));
  expect(dialog().querySelector('[role="alert"]')).toBeNull();
  expect(fixtures.invalidateQueries).toHaveBeenCalledOnce();
});

test("J16 通知筛选后只批量处理当前结果，隐藏的已读项不可清除", async () => {
  fixtures.data.set("notifications.list", [unreadFirst, unreadSecond, readFirst]);
  await mount(<HealthModule section="notifications" ui={createUiStore()} onSection={noop} />);
  const search = container.querySelector<HTMLInputElement>('[aria-label="搜索通知内容或来源…"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, unreadFirst.title);
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(container.querySelectorAll('[data-testid="notice-item"]')).toHaveLength(1);
  expect(button("清除筛选内已读").disabled).toBe(true);
  await act(async () => button("筛选结果标为已读").click());
  expect(fixtures.call).toHaveBeenCalledWith("notifications.markRead", { ids: [unreadFirst.id] }, { write: true });
  await click(button("清空搜索"));
  expect(button("清除已读").disabled).toBe(false);
});

test("通知行打开后读回已读状态，继续复用原按钮", async () => {
  fixtures.data.set("notifications.list", [unreadFirst]);
  fixtures.call.mockResolvedValueOnce({ changed: 1 });
  const render = () => mount(<NotificationBell />);
  await render();
  await openNotifications();
  const [notice] = noticeButtons();
  expect(notice?.getAttribute("aria-description")).toBe("未读");
  await click(notice!);
  expect(fixtures.call).toHaveBeenCalledExactlyOnceWith(
    "notifications.markRead",
    { ids: [unreadFirst.id] },
    { write: true },
  );
  expect(fixtures.invalidateQueries).toHaveBeenCalledOnce();
  fixtures.data.set("notifications.list", [{ ...unreadFirst, read: true }]);
  await render();
  expect(noticeButtons()[0]).toBe(notice);
  expect(notice?.getAttribute("data-read")).toBe("true");
  expect(notice?.getAttribute("aria-description")).toBe("已读");
  await click(notice!);
  expect(fixtures.call).toHaveBeenCalledOnce();
});

test.each([true, false])("清已读逐行收缩并保留未读 DOM，回执前刷新=%s", async (refreshFirst) => {
  const original = [readFirst, unreadFirst, readSecond, unreadSecond];
  const updated = [notification("新通知", false), { ...unreadFirst }, { ...unreadSecond }];
  fixtures.data.set("notifications.list", original);
  let acknowledge!: (receipt: { changed: number }) => void;
  fixtures.call.mockReturnValueOnce(new Promise((resolve) => (acknowledge = resolve)));
  let completeRefresh!: () => void;
  fixtures.invalidateQueries.mockReturnValueOnce(new Promise<void>((resolve) => (completeRefresh = resolve)));
  const rowAnimations = new Map<Element, () => void>();
  const animate = vi.fn(function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    if (!this.hasAttribute("data-collapse-detached")) return { finished: Promise.resolve(), cancel() {} };
    expect(frames.at(-1)).toEqual({ translate: "0px 0px", scale: "1 0", opacity: 0 });
    expect(options.duration).toBe(140);
    return { finished: new Promise<void>((resolve) => rowAnimations.set(this, resolve)), cancel() {} };
  });
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  try {
    const render = () => mount(<NotificationBell />, "full");
    await render();
    await openNotifications();
    const [firstRead, firstUnread, secondRead, secondUnread] = noticeButtons() as [
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
    ];
    const firstRow = firstRead.closest(".hu-collapsible-row")!;
    const secondRow = secondRead.closest(".hu-collapsible-row")!;
    await act(async () => {
      clearRead().click();
      clearRead().click();
      firstUnread.focus();
    });
    expect(fixtures.call).toHaveBeenCalledExactlyOnceWith("notifications.clearRead", {}, { write: true });
    expect(container.querySelectorAll("dialog[open]")).toHaveLength(1);
    expect(rowAnimations.size).toBe(0);
    if (refreshFirst) {
      fixtures.data.set("notifications.list", updated);
      await render();
    }
    expect(noticeButtons()).toEqual([firstRead, firstUnread, secondRead, secondUnread]);
    await act(async () => acknowledge({ changed: 2 }));
    expect([...rowAnimations.keys()]).toEqual([firstRow, secondRow]);
    expect(noticeButtons().slice(-4)).toEqual([firstRead, firstUnread, secondRead, secondUnread]);
    expect(noticeButtons().at(-3)).toBe(firstUnread);
    expect(noticeButtons().at(-1)).toBe(secondUnread);
    for (const row of [firstRow, secondRow]) {
      expect(row.hasAttribute("data-collapsing")).toBe(true);
      expect(row.hasAttribute("inert")).toBe(true);
    }
    expect(firstRead.disabled).toBe(true);
    expect(firstUnread.closest("[inert]")).toBeNull();
    expect(dialog().querySelector(".hu-crossfade")).toBeNull();

    await act(async () => rowAnimations.get(firstRow)!());
    expect(firstRead.isConnected).toBe(false);
    expect(noticeButtons().slice(-3)).toEqual([firstUnread, secondRead, secondUnread]);
    await act(async () => rowAnimations.get(secondRow)!());
    expect(secondRead.isConnected).toBe(false);
    expect(noticeButtons().at(-2)).toBe(firstUnread);
    expect(noticeButtons().at(-1)).toBe(secondUnread);
    expect(document.activeElement).toBe(firstUnread);

    fixtures.data.set("notifications.list", updated);
    await act(async () => completeRefresh());
    await render();
    expect(noticeButtons()).toHaveLength(3);
    expect(noticeButtons()[1]).toBe(firstUnread);
    expect(noticeButtons()[2]).toBe(secondUnread);
    expect(document.activeElement).toBe(firstUnread);
  } finally {
    Reflect.deleteProperty(Element.prototype, "animate");
  }
});

test("减少动效时成功回执立即移除已读行，刷新尚未完成也不会回弹", async () => {
  fixtures.data.set("notifications.list", [readFirst, unreadFirst]);
  let completeRefresh!: () => void;
  fixtures.invalidateQueries.mockReturnValueOnce(new Promise<void>((resolve) => (completeRefresh = resolve)));
  fixtures.call.mockResolvedValueOnce({ changed: 1 });
  const animate = vi.fn();
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  try {
    await mount(<NotificationBell />);
    await openNotifications();
    const [read, unread] = noticeButtons();
    await act(async () => clearRead().click());
    expect(read!.isConnected).toBe(false);
    expect(noticeButtons()).toHaveLength(1);
    expect(noticeButtons()[0]).toBe(unread);
    expect(dialog().querySelector("[data-collapsing]")).toBeNull();
    expect(animate).not.toHaveBeenCalled();
    fixtures.data.set("notifications.list", [unreadFirst]);
    await act(async () => completeRefresh());
  } finally {
    Reflect.deleteProperty(Element.prototype, "animate");
  }
});

test("清除失败保留已读和未读节点并显示错误，零变化回执也不收缩", async () => {
  fixtures.data.set("notifications.list", [readFirst, unreadFirst]);
  fixtures.call.mockRejectedValueOnce(new Error("通知写入失败"));
  await mount(<NotificationBell />, "full");
  await openNotifications();
  const [read, unread] = noticeButtons();
  await act(async () => clearRead().click());
  expect(dialog().querySelector('[role="alert"]')?.textContent).toBe("通知写入失败");
  expect(noticeButtons()[0]).toBe(read);
  expect(noticeButtons()[1]).toBe(unread);
  expect(dialog().querySelector("[data-collapsing]")).toBeNull();
  expect(clearRead().disabled).toBe(false);
  expect(fixtures.invalidateQueries).not.toHaveBeenCalled();

  fixtures.call.mockResolvedValueOnce({ changed: 0 });
  await act(async () => clearRead().click());
  expect(dialog().querySelector('[role="alert"]')).toBeNull();
  expect(noticeButtons()[0]).toBe(read);
  expect(noticeButtons()[1]).toBe(unread);
  expect(dialog().querySelector("[data-collapsing]")).toBeNull();
});

test("Host 设置显示只读原因，可写时沿用本机 CLI 保存的 HTTP 根地址", async () => {
  const config = { enabled: false, bind: "127.0.0.1", port: 0, publicOrigin: "http://localhost:8765" };
  fixtures.data.set("host.status", {
    listener: { state: "stopped", reason: "disabled", requested: config },
    engineMode: "resident",
    mcpEnabled: false,
    localMcpUrl: null,
  });
  fixtures.data.set("access.keys.list", []);
  fixtures.data.set("vault.info", { readOnly: true });
  await mount(<HostAccessPage />);
  expect(container.textContent).toContain("只读");
  expect(container.querySelector("#host-port")).toBeNull();
  expect(button("允许浏览器访问").disabled).toBe(true);
  expect(button("创建密钥").disabled).toBe(true);

  fixtures.data.set("vault.info", { readOnly: false });
  await mount(<HostAccessPage />);
  expect(button("创建密钥").disabled).toBe(false);
  await click(button("允许浏览器访问"));
  await click(button("取消更改"));
  expect(container.querySelector("#host-port")).toBeNull();
  expect(fixtures.call).not.toHaveBeenCalled();
  await click(button("允许浏览器访问"));
  expect(container.querySelector<HTMLInputElement>("#host-port")?.value).toBe("0");
  expect(button("高级选项").getAttribute("aria-expanded")).toBe("true");
  expect(container.querySelector<HTMLInputElement>("#host-origin")?.value).toBe(config.publicOrigin);
  await click(button("高级选项"));
  expect(button("高级选项").getAttribute("aria-expanded")).toBe("false");
  await click(button("高级选项"));
  expect(container.querySelector<HTMLInputElement>("#host-origin")?.value).toBe(config.publicOrigin);
  await click(button("允许浏览器访问"));
  expect(container.querySelector("#host-port")).toBeNull();
  fixtures.call.mockResolvedValueOnce({ state: "stopped" });
  await act(async () => button("应用设置").click());
  expect(fixtures.call).toHaveBeenCalledWith("host.configure", config);
});

test("设置仅保留已访问页的 DOM，减少动效时可即时返回未保存内容", async () => {
  fixtures.data.set("settings.get", {});
  const pages = [
    { id: "one", title: "甲", component: () => <input aria-label="设置草稿" /> },
    { id: "two", title: "乙", component: () => <p>乙内容</p> },
  ].map((page, order) => ({ ...page, plugin: "kernel", order, icon: null }));
  const render = (section: string) =>
    mount(
      <SettingsPagesContext.Provider value={pages}>
        <SettingsModule section={section} onSection={noop} />
      </SettingsPagesContext.Provider>,
    );
  await render("one");
  const input = container.querySelector<HTMLInputElement>('[aria-label="设置草稿"]')!;
  input.value = "未保存";
  await render("two");
  expect(input.closest("[data-pane]")?.hasAttribute("hidden")).toBe(true);
  expect(input.closest("[data-pane]")?.hasAttribute("inert")).toBe(true);
  expect(container.querySelector("[data-transition]")).toBeNull();
  await render("one");
  expect(container.querySelector('[aria-label="设置草稿"]')).toBe(input);
  expect(input.value).toBe("未保存");
  expect(fixtures.call).not.toHaveBeenCalled();
});

test("插件中心状态可用方向键筛选，发现详情返回原卡片并在减少动效下直接落位", async () => {
  const one = {
    id: "one",
    title: "甲",
    description: "甲说明",
    version: "1",
    origin: "builtin",
    runtimeState: "active",
    desiredEnabled: true,
    dependsOn: [],
    permissions: [],
  };
  fixtures.data.set("plugins.list", [
    one,
    { ...one, id: "two", title: "乙", runtimeState: "inactive", desiredEnabled: false },
  ]);
  const example = { id: one.id, manifest: one, publisher: "Huhu", tags: [], installed: true, source: "sample" };
  const neighbour = { ...example, id: "two", manifest: { ...one, id: "two", title: "乙" } };
  fixtures.data.set("plugins.examples", [example, neighbour]);
  const render = (section: string) => mount(<PluginCenterModule section={section} onSection={noop} />);
  await render("installed");
  const filter = container.querySelector<HTMLElement>('[role="tablist"][aria-label="状态筛选"] [role="tab"]')!;
  const bar = filter.parentElement!;
  bar.getBoundingClientRect = () => new DOMRect(0, 0, 300, 40);
  await pointer(bar, "pointerdown", 100);
  await pointer(bar, "pointermove", 150);
  expect(bar.querySelector<HTMLElement>(".hu-swipe-indicator")!.style.transform).toBe("translateX(50%)");
  expect(container.querySelector<HTMLElement>(".hu-swipe-track")!.style.transform).toBe("translateX(-50%)");
  expect(container.querySelector('[role="tabpanel"][data-value="enabled"]')?.textContent).toContain("甲");
  await pointer(bar, "pointercancel", 150);
  await act(() => {
    filter.focus();
    filter.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
  });
  expect(container.querySelector('[data-testid="plugin-detail"]')?.textContent).toContain("乙");
  await render("discover");
  const pane = container.querySelector<HTMLElement>('[data-testid="plugin-discover-detail"]')!;
  expect(pane.dataset["layout"]).toBe("stack");
  const detail = button("查看详情");
  await click(detail);
  expect(pane.dataset["detail"]).toBe("open");
  await click(button("返回发现"));
  expect(pane.dataset["detail"]).not.toBe("open");
  expect(document.activeElement).toBe(detail);
  expect(container.querySelector("[data-transition]")).toBeNull();
  await click(detail);
  fixtures.data.set("plugins.examples", [neighbour]);
  await render("discover");
  expect(pane.dataset["detail"]).not.toBe("open");
  const next = button("查看详情");
  expect(document.activeElement).toBe(next);
  await click(next);
  fixtures.data.set("plugins.examples", []);
  await render("discover");
  expect(document.activeElement).toBe(container.querySelector('input[aria-label="搜索扩展"]'));
});

test("卸载扩展写入期间冻结操作，失败后显示错误并允许重试", async () => {
  const extension = {
    id: "one",
    title: "扩展甲",
    description: "",
    version: "1",
    contentDigest: "1:abc",
    installationId: "73b5bee1-2951-424f-9840-c7eafcf51496",
    origin: "external",
    runtimeState: "active",
    desiredEnabled: true,
    dependsOn: [],
    permissions: [],
  };
  fixtures.data.set("plugins.list", [extension]);
  let reject!: (reason: unknown) => void;
  fixtures.call.mockReturnValueOnce(new Promise<unknown>((_resolve, fail) => (reject = fail)));
  await mount(<PluginCenterModule section="installed" onSection={noop} />);
  const origins = container.querySelector('[role="tablist"][aria-label="插件来源"]')!;
  const external = button("外部 1", origins);
  await click(external);
  expect(external.getAttribute("aria-selected")).toBe("true");
  await click(button("卸载扩展"));
  const confirm = () => button("卸载", dialog());
  const erase = () => dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const cancel = () => button("取消", dialog());
  expect(document.activeElement).toBe(cancel());
  await pointer(dialog(), "pointerdown", -10, -10);
  expect(dialog()).not.toBeNull();
  const action = confirm();
  const target = {
    id: "one",
    expectedVersion: "1",
    expectedDigest: "1:abc",
    expectedInstallationId: extension.installationId,
  };
  await act(() => {
    action.click();
    action.click();
  });
  expect(fixtures.call).toHaveBeenCalledExactlyOnceWith(
    "plugins.uninstall",
    { ...target, eraseData: false },
    { write: true },
  );
  expect(erase().disabled).toBe(true);
  expect(cancel().disabled).toBe(true);
  expect(action.disabled).toBe(true);
  await esc();
  expect(dialog().getAttribute("aria-busy")).toBe("true");
  await act(async () => reject(new CapabilityError("INTERNAL", "卸载暂不可用", { outcome: "rejected" })));
  expect(dialog().querySelector('[role="alert"]')?.textContent).toBe("卸载暂不可用");
  expect(erase().disabled).toBe(false);
  await click(erase());
  await act(async () => confirm().click());
  expect(fixtures.call).toHaveBeenLastCalledWith("plugins.uninstall", { ...target, eraseData: true }, { write: true });
  expect(dialog()).toBeNull();
});

test("从插件返回仍挂载的能力目录时恢复筛选与焦点，后续渲染不抢焦点", async () => {
  fixtures.data.set("gateway.get", { mcp: { enabled: false } });
  fixtures.data.set("vault.info", { readOnly: false });
  fixtures.data.set("capabilities.list", [
    { name: "tasks.list", plugin: "tasks", availability: "active", exposable: true },
  ]);
  const panes = [
    { key: "mcp", node: <McpSection registry={mcpRegistry} onNavigate={noop} /> },
    { key: "plugins", node: <button>返回能力目录</button> },
  ];
  const show = (activeKey: string) => mount(<CrossfadeSwitch activeKey={activeKey} panes={panes} />);
  await show("mcp");
  await selectMcpTab("工具目录");
  await show("plugins");
  vi.spyOn(catalogReturn, "get").mockReturnValueOnce("tasks.list");
  await show("mcp");
  const input = container.querySelector<HTMLInputElement>('input[aria-label="筛选能力"]')!;
  expect(input.value).toBe("tasks.list");
  expect(document.activeElement).toBe(button("查看能力 tasks.list"));
  input.focus();
  await show("mcp");
  expect(document.activeElement).toBe(input);
});

test("网关主分类与 MCP 标签分别切换，策略筛选 Esc 丢弃选择，应用才刷新结果", async () => {
  const gateway = { canManageToolPolicy: true, toolAccess: { state: "ready", revision: 1 }, mcp: { enabled: false } };
  fixtures.data.set("gateway.get", gateway);
  fixtures.data.set("vault.info", { readOnly: false });
  const ui = createUiStore();
  const render = (section: string) =>
    mount(
      section === "mcp" ? (
        <McpSection registry={mcpRegistry} onNavigate={noop} />
      ) : (
        <GatewayModule section={section} onSection={noop} ui={ui} />
      ),
    );
  await render("mcp");
  expect(container.querySelector('[data-testid="gateway-module"]')).toBeNull();
  expect(container.textContent).toContain("允许外部工具访问的 SSH 主机");
  const policyNotice = "请在桌面工作台更改授权。";
  expect(container.textContent).not.toContain(policyNotice);
  fixtures.data.set("gateway.get", { ...gateway, canManageToolPolicy: false });
  await render("mcp");
  expect(container.textContent).toContain(policyNotice);
  fixtures.data.set("gateway.get", gateway);
  await render("mcp");
  expect(container.textContent).not.toContain(policyNotice);
  await selectMcpTab("工具目录");
  await selectMcpTab("资源");
  expect(container.querySelector('[data-pane="resource"][data-layer="active"]')).not.toBeNull();
  fixtures.data.set("gateway.get", { ...gateway, canManageToolPolicy: false });
  await render("mcp");
  await selectMcpTab("工具");
  expect(container.textContent).toContain("当前浏览器连接可以查看内置工具授权");
  await click(button("状态"));
  const box = () => dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  await click(box());
  await esc();
  await click(button("状态"));
  expect(box().checked).toBe(false);
  await click(box());
  const policyDialog = dialog();
  expect(policyDialog.getAttribute("closedby")).toBe("any");
  await pointer(policyDialog, "pointerdown", -10, -10);
  expect(dialog()).toBe(policyDialog);
  expect(box().checked).toBe(true);
  // Native Dialog's fallback closes only on a complete same-pointer backdrop gesture.
  await pointer(policyDialog, "pointerup", -10, -10);
  expect(dialog()).toBeNull();
  await click(button("状态"));
  expect(box().checked).toBe(false);
  await click(box());
  await click(button("应用", dialog()));
  expect(container.querySelector('button[aria-label="移除筛选 已开放"]')).not.toBeNull();
  await render("server");
  expect(container.querySelector('[data-pane="server"][data-layer="active"]')).not.toBeNull();
  expect(container.querySelector("[data-transition]")).toBeNull();
  expect(fixtures.call).not.toHaveBeenCalled();
});

test("MCP原策略仍ready而库读取未返回时，观察到加载并保持禁止写；明确只读不是加载", async () => {
  const gateway = {
    canManageToolPolicy: true,
    toolAccess: { state: "ready", revision: 1, choices: {} },
    mcp: { enabled: false },
  };
  const observer = vi.fn((_props: { writable: boolean; authorizationPending?: boolean }) => null);
  const registry = new ContributionRegistry();
  registry.register({ grantPanels: [{ id: "pending-observation", plugin: "kernel", component: observer }] });
  registry.setEnabledPlugins([]);
  fixtures.data.set("gateway.get", gateway);
  const render = () => mount(<McpSection registry={registry} onNavigate={noop} />);
  await render();
  expect(observer.mock.lastCall?.[0]).toMatchObject({ writable: false, authorizationPending: true });
  fixtures.data.set("vault.info", { readOnly: false });
  await render();
  expect(observer.mock.lastCall?.[0]).toMatchObject({ writable: true, authorizationPending: false });
  fixtures.data.set("vault.info", { readOnly: true });
  await render();
  expect(observer.mock.lastCall?.[0]).toMatchObject({ writable: false, authorizationPending: false });
  fixtures.data.delete("vault.info");
  fixtures.data.set("gateway.get", { ...gateway, canManageToolPolicy: false });
  await render();
  expect(observer.mock.lastCall?.[0]).toMatchObject({ writable: false, authorizationPending: false });
  expect(fixtures.call).not.toHaveBeenCalled();
});

test("网关授权行通过行尾入口确认撤销，失败和取消保留授权，成功才隐藏", async () => {
  const policy = {
    state: "ready" as const,
    revision: 1,
    choices: {},
    resources: { "ssh.management": [{ subject: "cli" as const, expiresOn: null }] },
  };
  await mount(<SshHostGrants policy={policy} writable desktop tokens={[]} />);
  const removal = async () => {
    await click(button("CLI（本机）的操作"));
    await click(button("删除 CLI（本机）"));
    expect(document.activeElement).toBe(button("取消", dialog()));
  };
  await removal();
  await esc();
  expect(fixtures.call).not.toHaveBeenCalled();
  await removal();
  fixtures.call.mockRejectedValueOnce(new Error("拒绝写入"));
  await click(button("确认撤销", dialog()));
  expect(dialog().textContent).toContain("拒绝写入");
  expect(button("CLI（本机）的操作")).toBeDefined();
  await click(button("确认撤销", dialog()));
  expect(fixtures.call.mock.calls.map(([cap]) => cap)).toEqual([
    "gateway.policy.preview",
    "gateway.policy.preview",
    "gateway.policy.update",
  ]);
  expect(button("CLI（本机）的操作")).toBeUndefined();
});

test("设置普通动效使用两层 200ms 交叉渐变，减少动效立即回到一层", async () => {
  fixtures.data.set("settings.get", {});
  const animations = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({
    finished: new Promise(() => {}),
    cancel() {},
  }));
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animations });
  try {
    const pages = [
      { id: "one", title: "甲", component: () => <p>甲</p> },
      { id: "two", title: "乙", component: () => <p>乙</p> },
    ].map((page, order) => ({ ...page, plugin: "kernel", order, icon: null }));
    const render = (section: string, mode: "reduced" | "full") =>
      mount(
        <SettingsPagesContext.Provider value={pages}>
          <SettingsModule section={section} onSection={noop} />
        </SettingsPagesContext.Provider>,
        mode,
      );
    await render("one", "full");
    await render("two", "full");
    expect(animations).toHaveBeenCalledTimes(2);
    for (const [, options] of animations.mock.calls) expect(options.duration).toBe(200);
    const leaving = container.querySelector('[data-pane="one"][data-layer="leaving"]');
    expect(leaving?.hasAttribute("inert")).toBe(true);
    await render("two", "reduced");
    expect(container.querySelector("[data-transition]")).toBeNull();
    expect(container.querySelectorAll('[data-layer="active"]')).toHaveLength(1);
  } finally {
    Reflect.deleteProperty(Element.prototype, "animate");
  }
});

test("J16 取消中止请求，迟到的结果不覆盖重试，未连接、已锁定和演示项不画勾", async () => {
  const checks = [
    { id: "herdr", title: "Herdr Core", status: "ok", detail: "未运行，打开 Agent 终端时按需启动" },
    { id: "safe", title: "保险箱", status: "ok", detail: "已锁定" },
    { id: "watcher", title: "文件监听", status: "ok", detail: "仅演示" },
    { id: "index", title: "索引", status: "ok", detail: "已索引 3 个文件" },
  ];
  const done = { overall: "ok", checks };
  let finish!: (result: unknown) => void;
  fixtures.call
    .mockResolvedValueOnce(done)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValueOnce(done);
  const navigate = vi.fn();
  await mount(<HealthModule section="all" ui={createUiStore()} onSection={noop} onNavigate={navigate} />);
  const run = container.querySelector<HTMLButtonElement>('[data-testid="health-run"]')!;
  const save = button("导出诊断");
  expect(save.disabled).toBe(true);
  expect(container.querySelectorAll('[data-status="unchecked"]')).toHaveLength(6);
  const waiting = () => container.querySelectorAll('[data-testid="health-check"] [aria-hidden="true"][data-visible]');
  expect(waiting()).toHaveLength(0);
  await act(async () => run.click());
  expect(container.querySelectorAll('[data-result="info"]')).toHaveLength(3);
  expect(container.querySelectorAll('[data-result="ok"]')).toHaveLength(1);
  expect(save.disabled).toBe(false);
  await click(button("索引 · 前往数据与存储"));
  expect(navigate).toHaveBeenCalledWith("settings", "data");
  await click(run);
  expect(container.textContent).not.toContain("已索引 3 个文件");
  expect(container.querySelectorAll('ol[aria-busy="true"] [data-result="running"]')).toHaveLength(6);
  expect(waiting()).toHaveLength(6);
  expect(waiting()[0]?.textContent).toBe("等待读取诊断结果");
  expect(save.disabled).toBe(true);
  const options = (fixtures.call.mock.calls[1] as unknown[])[2] as { signal: AbortSignal };
  await click(run);
  expect(options.signal.aborted).toBe(true);
  expect(waiting()).toHaveLength(0);
  expect(container.querySelector('[data-testid="health-overall"]')?.textContent).toBe("已取消");
  await act(async () => run.click());
  expect(container.textContent).toContain("连接中断");
  await act(async () => finish(done));
  expect(container.textContent).toContain("连接中断");
  expect(save.disabled).toBe(true);
  await act(async () => run.click());
  expect(container.textContent).toContain("已锁定");
  expect(save.disabled).toBe(false);
});

test("J16 导出受限不打开保存窗口，取消选择后仍可重试", async () => {
  const saveTextFile = vi.fn(async () => false);
  vi.stubGlobal("huhuHost", { saveTextFile });
  fixtures.call
    .mockResolvedValueOnce({ overall: "ok", checks: [] })
    .mockRejectedValueOnce(new Error("导出受限"))
    .mockResolvedValueOnce({ checks: [] });
  await mount(<HealthModule section="all" ui={createUiStore()} onSection={noop} />);
  await act(async () => button("运行诊断").click());
  const save = button("导出诊断");
  await act(async () => save.click());
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("导出受限");
  expect(saveTextFile).not.toHaveBeenCalled();
  await act(async () => save.click());
  expect(saveTextFile).toHaveBeenCalledOnce();
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(save.disabled).toBe(false);
});

test("J16 全文重建以实际完成回执为准，迟到的取消失败不能覆盖结果", async () => {
  fixtures.data.set("vault.info", {
    name: "演示库",
    counts: { files: 3, notes: 2 },
    readOnly: false,
    indexing: false,
    indexScopeAllowed: true,
  });
  fixtures.data.set("vault.managedFiles", { files: [] });
  fixtures.data.set("vault.pendingOperations", []);
  let complete!: (data: unknown) => void;
  let cancel!: (data: unknown) => void;
  fixtures.call
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          cancel = resolve;
        }),
    );
  fixtures.data.set("settings.get", SettingsSchema.parse({}));
  const pages = [{ id: "data", plugin: "kernel", title: "数据与存储", icon: null, order: 60, component: StoragePage }];
  await mount(
    <SettingsPagesContext.Provider value={pages}>
      <SettingsModule section="data" onSection={noop} />
    </SettingsPagesContext.Provider>,
  );
  await click(button("索引与恢复"));
  expect(button("从原始文件重建索引").disabled).toBe(false);
  await click(button("从原始文件重建索引"));
  await click(button("取消重建"));
  expect(button("取消重建").disabled).toBe(true);
  await act(async () => complete({ completed: true }));
  await act(async () => cancel({ cancelled: false }));
  expect(container.querySelector('[data-testid="storage-reindex-msg"]')?.textContent).toBe("索引已重建");
  expect(fixtures.call.mock.calls.map(([cap]) => cap)).toEqual(["vault.reindex", "vault.reindexCancel"]);
  fixtures.call.mockResolvedValueOnce({ completed: false });
  await act(async () => button("从原始文件重建索引").click());
  expect(container.querySelector('[data-testid="storage-reindex-msg"]')?.textContent).toContain("已取消重建");
});

test("健康中心恢复动作失败时保留检查结果，重试成功后才重新诊断", async () => {
  const health = {
    overall: "error",
    checks: [
      {
        id: "herdr",
        title: "Herdr Core",
        status: "error",
        detail: "暂时无法连接",
        action: { label: "重启 Core", target: "homecli", capability: "homecli.runtime.coreRestart" },
      },
    ],
  };
  fixtures.call
    .mockResolvedValueOnce(health)
    .mockRejectedValueOnce(new Error("重启请求被拒绝"))
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({ overall: "ok", checks: [] });
  await mount(<HealthModule section="all" ui={createUiStore()} onSection={noop} />);
  await act(async () => button("运行诊断").click());
  const issue = container.querySelector('[data-testid="health-check"][data-status="error"]');
  expect(issue?.textContent).toContain("HomeCLI");
  await click(button("重启 HomeCLI"));
  expect(fixtures.call).toHaveBeenCalledTimes(1);
  await act(async () => button("确认重启（会中断运行中的终端）").click());
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("重启请求被拒绝");
  expect(container.querySelector('[data-testid="health-check"][data-status="error"]')).toBe(issue);
  expect(fixtures.call.mock.calls.map(([capability]) => capability)).toEqual([
    "health.run",
    "homecli.runtime.coreRestart",
  ]);
  await act(async () => button("重试恢复").click());
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelector('[data-testid="health-overall"]')?.textContent).toBe("资料库状态良好");
  expect(fixtures.call.mock.calls.map(([capability]) => capability)).toEqual([
    "health.run",
    "homecli.runtime.coreRestart",
    "homecli.runtime.coreRestart",
    "health.run",
  ]);
});

test("取消 MCP 服务编辑时保留离场表单，重新打开使用新草稿", async () => {
  fixtures.data.set("gateway.get", { mcp: { enabled: false } });
  fixtures.data.set("mcp.sources.list", { sources: [], readOnly: false });
  const endings: Array<() => void> = [];
  const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value(this: Element, _frames: Keyframe[], options: KeyframeAnimationOptions) {
      const finished =
        this instanceof HTMLDialogElement && options.duration === 140
          ? new Promise<void>((resolve) => endings.push(resolve))
          : Promise.resolve();
      return { finished, cancel() {} };
    },
  });
  try {
    await mount(<McpSection registry={mcpRegistry} onNavigate={noop} />, "full");
    await selectMcpTab("外部来源");
    const trigger = button("添加服务");
    await click(trigger);
    const current = dialog();
    const name = current.querySelector<HTMLInputElement>('input[name="displayName"]')!;
    name.value = "暂存名称";
    await esc();
    expect(current).toBe(dialog());
    expect(current.hasAttribute("data-closing")).toBe(true);
    expect(current.hasAttribute("inert")).toBe(true);
    expect(name.value).toBe("暂存名称");
    await act(async () => {
      for (const finish of endings) finish();
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await click(trigger);
    expect(dialog().querySelector<HTMLInputElement>('input[name="displayName"]')?.value).toBe("");
    expect(fixtures.call).not.toHaveBeenCalled();
  } finally {
    if (originalAnimate) Object.defineProperty(Element.prototype, "animate", originalAnimate);
    else Reflect.deleteProperty(Element.prototype, "animate");
  }
});
