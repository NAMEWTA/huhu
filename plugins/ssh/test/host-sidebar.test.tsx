// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SshModule } from "../src/ui/SshModule.js";
import { HostSidebar } from "../src/ui/HostSidebar.js";
import { RouteChain, resolveRoute } from "../src/ui/HostOverview.js";
import type { Host } from "../src/ui/host-record.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

function makeHost(id: string, name: string, jump?: string): Host {
  return {
    id,
    name,
    host: `${id}.test`,
    user: "tester",
    port: 22,
    tags: [],
    jumpHostIds: jump ? [jump] : [],
    revision: id,
    auth: { kind: "agent", source: "ssh" },
    authState: {},
    configured: true,
  };
}

const fake = vi.hoisted(() => {
  const refetch = vi.fn(async () => undefined);
  return {
    call: vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => undefined),
    refetch,
    data: new Map<string, unknown>(),
    zone: "Asia/Taipei" as string | null,
    connectionRead: { isError: false, isPending: false },
    queryClient: { invalidateQueries: refetch },
  };
});
vi.mock("@huhu/workbench", async (original) => {
  const workbench = await original<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "fixture",
    endpoint: {
      baseUrl: "http://127.0.0.1",
      vaultId: "fixture",
      host: {
        kind: "browser" as const,
        sessionId: "test-session",
        draftScopeId: "test-draft-scope",
        generation: "test-generation",
      },
    },
    call: fake.call,
  };
  return {
    ...workbench,
    useWorkbenchTimeZone: () => ({ zone: fake.zone }),
    host: () => undefined,
    useEngine: () => engine,
    useQueryClient: () => fake.queryClient,
    useEngineEvents: () => undefined,
    refreshCapabilityRead: fake.refetch,
    useCapability: (capability: string) => ({
      data: fake.data.get(capability),
      refetch: fake.refetch,
      ...(capability === "ssh.connections.status" && fake.connectionRead),
    }),
  };
});

const gateway = makeHost("a", "网关");
const prod = makeHost("b", "生产", gateway.id);
const backup = makeHost("c", "备份", gateway.id);
const hosts = [gateway, prod, backup];

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
beforeEach(() => {
  fake.data.clear();
  fake.call.mockReset();
  fake.zone = "Asia/Taipei";
  fake.connectionRead = { isError: false, isPending: false };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("SSH 目录按分组收起主机，搜索仍能显示命中，清空后恢复折叠", async () => {
  const select = vi.fn();
  const noop = () => undefined;
  await act(() =>
    root.render(
      <HostSidebar
        hosts={hosts}
        temporary={[]}
        directory={{
          groups: [{ groupId: "private", parentId: null, name: "生产环境" }],
          hosts: [{ hostId: prod.id, groupId: "private" }],
        }}
        statuses={new Map()}
        pending={new Set()}
        recent={[]}
        selected={undefined}
        settings={false}
        onSelect={select}
        onConnect={noop}
        onAction={noop}
        onQuick={noop}
        onSettings={noop}
        onCommands={noop}
      />,
    ),
  );
  const group = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("生产环境"))!;
  expect(group.getAttribute("aria-expanded")).toBe("true");
  await act(() => group.click());
  expect(group.getAttribute("aria-expanded")).toBe("false");
  expect(container.querySelector('[aria-label^="生产 b.test"]')).toBeNull();
  const input = container.querySelector("input")!;
  async function search(value: string) {
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  await search("生产环境 tester");
  expect(container.querySelectorAll("button:has(> .ssh-host-select)")).toHaveLength(1);
  await act(() => container.querySelector<HTMLButtonElement>("button:has(> .ssh-host-select)")!.click());
  expect(select).toHaveBeenCalledWith(prod);
  await search("no match");
  expect(container.textContent).toContain("没有匹配的主机");
  const clear = [...container.querySelectorAll("button")].find((button) => button.textContent === "清除搜索")!;
  await act(() => clear.click());
  expect(
    [...container.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("生产环境"))
      ?.getAttribute("aria-expanded"),
  ).toBe("false");
  expect(container.querySelectorAll("button:has(> .ssh-host-select)")).toHaveLength(2);
});

test("路由按拨号顺序展示并统计真实共享跳板，缺失和环路保留错误", async () => {
  const route = resolveRoute(hosts, prod.id);
  expect(route.chain.map(({ id }) => id)).toEqual([gateway.id, prod.id]);
  await act(() => root.render(<RouteChain chain={route.chain} target={prod.id} hosts={hosts} />));
  expect([...container.querySelectorAll("li strong")].map((node) => node.textContent)).toEqual([
    "服务端",
    "网关",
    "生产",
  ]);
  expect(container.textContent).toContain("共用 · 还有 1 台");
  expect(container.querySelector("[data-target=true]")?.textContent).toContain("目标");
  expect(resolveRoute([prod], prod.id).error).toContain("主机或跳板已移除");
  expect(resolveRoute([{ ...gateway, jumpHostIds: [prod.id] }, prod], prod.id).error).toContain("不能形成循环");
});

test("SSH 模块只有用户发起连接才添加会话页签", async () => {
  fake.data.set("ssh.hosts.list", [gateway]);
  await act(() => root.render(<SshModule />));
  expect(container.querySelector('[role="tab"]')).toBeNull();
  expect(container.querySelector(".ssh-host-grid")?.textContent).toContain("连接信息");
  expect(container.querySelector(".ssh-sidebar-foot")?.textContent).toContain("设置");
  expect(container.querySelector(".ssh-sidebar-foot")?.textContent).not.toContain("端口转发");
  await act(() => [...container.querySelectorAll("button")].find((button) => button.textContent === "连接")!.click());
  expect(fake.call).toHaveBeenCalledWith("ssh.connect", { hostId: gateway.id }, { write: true });
  expect(container.querySelector('[role="tab"]')?.textContent).toContain(gateway.name);
  expect(container.querySelector('[data-testid="ssh-connection-progress"]')).not.toBeNull();
});

test.each([false, true])("SSH 窄屏返回保留目录节点与同组焦点，即使邻项移动：%s", async (moveNeighbour) => {
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(max-width: 820px)" }),
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(740);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 740, 500));
  fake.data.set("ssh.hosts.list", hosts);
  const directory = {
    version: "v1",
    sort: "name-asc",
    groups: [
      { groupId: "group", name: "同组", parentId: null },
      { groupId: "other", name: "其他分组", parentId: null },
    ],
    hosts: [prod, gateway, backup].map(({ id, host, name, user, port, tags }) => ({
      hostId: id,
      host,
      name,
      user,
      port,
      tags,
      groupId: id === gateway.id && !moveNeighbour ? "other" : "group",
      pinned: false,
    })),
  };
  fake.data.set("ssh.hosts.directory", directory);
  await act(() => root.render(<SshModule />));
  const click = (node: HTMLElement) =>
    act(() => {
      node.focus();
      node.click();
    });
  const byName = (name: string) => {
    const button = [...container.querySelectorAll("button")].find(
      (node) => (node.getAttribute("aria-label") ?? node.textContent)?.trim() === name,
    );
    if (!button) throw new Error(`找不到按钮「${name}」`);
    return button;
  };
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  const toggle = byName("主机目录");
  expect(toggle.getAttribute("aria-label")).toBe("主机目录");
  await click(toggle);
  expect(container.querySelector('[data-testid="ssh-sidebar-drawer"][open]')).not.toBeNull();
  await click(byName("设置"));
  await click(byName("分组管理"));
  const detail = container.querySelector<HTMLElement>('[data-testid="ssh-directory-detail"]')!;
  const master = detail.querySelector<HTMLElement>('[aria-label="SSH 主机目录"]')!;
  const row = master.querySelector<HTMLElement>('[aria-label="打开主机详情 生产"]')!;
  master.scrollTop = 180;
  expect(detail.dataset["layout"]).toBe("stack");
  await click(row);
  expect(detail.dataset["detail"]).toBe("open");
  expect(detail.querySelector(".ssh-host-overview")?.textContent).toContain("生产");
  await click(detail.querySelector<HTMLButtonElement>(".hu-master-detail-back")!);
  expect(detail.dataset["detail"]).not.toBe("open");
  expect(detail.querySelector('[aria-label="SSH 主机目录"]')).toBe(master);
  expect(master.scrollTop).toBe(180);
  expect(document.activeElement).toBe(row);
  await click(row);
  const latest = moveNeighbour
    ? {
        ...directory,
        hosts: directory.hosts.map((entry) => (entry.hostId === gateway.id ? { ...entry, groupId: "other" } : entry)),
      }
    : directory;
  if (moveNeighbour) {
    fake.data.set("ssh.hosts.directory", latest);
    await act(() => root.render(<SshModule />));
    expect(detail.dataset["detail"]).toBe("open");
  }
  const remove = async (remaining: Host[]) => {
    fake.data.set("ssh.hosts.list", remaining);
    fake.data.set("ssh.hosts.directory", {
      ...latest,
      hosts: latest.hosts.filter(({ hostId }) => remaining.some(({ id }) => id === hostId)),
    });
    await act(() => root.render(<SshModule />));
  };
  await remove([gateway, backup]);
  expect(detail.dataset["detail"]).not.toBe("open");
  const next = master.querySelector<HTMLButtonElement>('[aria-label="打开主机详情 备份"]')!;
  expect(master.querySelector('[aria-label="打开主机详情 网关"]')).not.toBeNull();
  expect(document.activeElement).toBe(next);
  await click(next);
  const newcomer = makeHost("new", "新同组主机");
  latest.hosts.push({
    hostId: newcomer.id,
    host: newcomer.host,
    name: newcomer.name,
    user: newcomer.user,
    port: newcomer.port,
    tags: newcomer.tags,
    groupId: "group",
    pinned: false,
  });
  await remove([gateway, newcomer]);
  const replacement = master.querySelector<HTMLButtonElement>('[aria-label="打开主机详情 新同组主机"]')!;
  expect(document.activeElement).toBe(replacement);
  await click(replacement);
  await remove([gateway]);
  expect(document.activeElement).toBe(master.querySelector('[data-testid="ssh-directory-search"]'));
  expect(fake.call).not.toHaveBeenCalled();
});

test("新建主机关闭后恢复非敏感部分，密码清空且成功保存清除草稿", async () => {
  fake.data.set("ssh.hosts.list", []);
  fake.call.mockResolvedValue({ hostId: "saved" });
  await act(() => root.render(<SshModule />));
  const open = () => act(() => container.querySelector<HTMLButtonElement>('[aria-label="新建主机"]')!.click());
  const dialog = () => container.querySelector<HTMLDialogElement>("dialog[open]")!;
  const input = (selector: string) => dialog().querySelector<HTMLInputElement>(selector)!;
  const fill = (selector: string, value: string) =>
    act(() => {
      const field = input(selector);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await open();
  await fill('[name="name"]', "草稿主机");
  await fill('[name="host"]', "example.test");
  await fill('[name="user"]', "fixture");
  await fill('[name="port"]', "2222");
  await fill('[name="tags"]', "开发");
  await fill('[type="password"]', "fixture-secret");
  const backdrop = dialog();
  expect(backdrop.getAttribute("closedby")).toBe("any");
  // jsdom has no layout; use the same concrete dialog rect as the shared
  // Dialog gesture tests. The actual mounted dialog still owns every event.
  vi.spyOn(backdrop, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 20, 100, 100));
  const pointer = (type: "pointerdown" | "pointerup" | "pointercancel", x: number) =>
    act(() => {
      backdrop.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
          button: 0,
          buttons: type === "pointerdown" ? 1 : 0,
          bubbles: true,
          clientX: x,
          clientY: 50,
        }),
      );
    });
  await pointer("pointerdown", 10);
  expect(dialog()).toBe(backdrop);
  await pointer("pointerup", 50);
  expect(dialog()).toBe(backdrop);
  await pointer("pointerdown", 10);
  await pointer("pointercancel", 10);
  expect(dialog()).toBe(backdrop);
  expect(input('[name="name"]').value).toBe("草稿主机");
  expect(input('[type="password"]').value).toBe("fixture-secret");
  expect(fake.call).not.toHaveBeenCalled();

  await pointer("pointerdown", 10);
  expect(dialog()).toBe(backdrop);
  await pointer("pointerup", 10);
  expect(dialog()).toBeNull();
  await open();
  expect(input('[name="name"]').value).toBe("草稿主机");
  expect(input('[name="port"]').value).toBe("2222");
  expect(input('[name="tags"]').value).toBe("开发");
  expect(input('[type="password"]').value).toBe("");
  await act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(fake.call).not.toHaveBeenCalled();
  await open();
  await act(async () => dialog().querySelector<HTMLButtonElement>('[data-testid="ssh-host-save"]')!.click());
  expect(fake.call).toHaveBeenCalledWith(
    "ssh.hosts.configure",
    expect.objectContaining({ name: "草稿主机", port: 2222, credentials: [] }),
    { write: true },
  );
  await open();
  expect(input('[name="name"]').value).toBe("");
});

// The historical source exceeded the hard 950-LF component cap. This is
// architecture-only red, not a claim that the original editor behavior failed.
test("A23 SSH 主机编辑器的连接字段有独立的有界展示所有者", () => {
  const source = readFileSync(new FileURL("../src/ui/HostEditorDialog.tsx", import.meta.url), "utf8");
  expect(source.split("\n").length - 1).toBeLessThanOrEqual(950);
  const owner = readFileSync(new FileURL("../src/ui/HostEditorConnectionFields.tsx", import.meta.url), "utf8");
  expect(owner.split("\n").length - 1).toBeLessThanOrEqual(450);
  for (const component of ["HostEndpointFields", "HostRouteFields", "HostAdvancedFields"]) {
    expect(source.match(new RegExp(`<${component}\\b`, "g"))).toHaveLength(1);
  }
  expect(owner).not.toMatch(/\b(?:useState|useEffect|useLayoutEffect|useEngine|useCapability)\s*\(/);
});

test("主机连接字段在输入法、取消重开及保存错误后保持原焦点与完整普通配置", async () => {
  fake.data.set("ssh.hosts.list", [gateway]);
  fake.data.set("ssh.hosts.directory", {
    version: "v1",
    sort: "manual",
    groups: [{ groupId: "lab", parentId: null, name: "合成分组" }],
    hosts: [
      {
        hostId: gateway.id,
        groupId: null,
        pinned: false,
        host: gateway.host,
        name: gateway.name,
        port: gateway.port,
        user: gateway.user,
        tags: gateway.tags,
      },
    ],
  });
  fake.call.mockResolvedValue({ hostId: "saved" });
  await act(() => root.render(<SshModule />));
  const trigger = () => container.querySelector<HTMLButtonElement>('[aria-label="新建主机"]')!;
  const dialog = () => container.querySelector<HTMLDialogElement>('dialog[open][data-testid="ssh-host-dialog"]')!;
  const input = (name: string) => dialog().querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const radio = (label: string) => {
    const control = [...dialog().querySelectorAll("label")]
      .find((node) => node.textContent?.trim() === label)
      ?.querySelector<HTMLInputElement>('input[type="radio"]');
    if (!control) throw new Error(`找不到单选按钮「${label}」`);
    return control;
  };
  const fieldSelect = (label: string) => {
    const id = [...dialog().querySelectorAll("label")].find((node) => node.textContent?.trim() === label)?.htmlFor;
    const select = [...dialog().querySelectorAll("select")].find((node) => node.id === id);
    expect(select).toBeDefined();
    return select!;
  };
  const fill = (name: string, value: string) =>
    act(() => {
      const field = input(name);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const select = (field: HTMLSelectElement, value: string) =>
    act(() => {
      field.value = value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  const open = async () => {
    await act(() => {
      trigger().focus();
      trigger().click();
    });
    expect(dialog()).not.toBeNull();
    expect(document.activeElement).toBe(input("name"));
  };
  const openAdvanced = async () => {
    const disclosure = [...dialog().querySelectorAll("button")].find((node) => node.textContent?.trim() === "高级")!;
    expect(disclosure).toBeDefined();
    if (disclosure.getAttribute("aria-expanded") === "false") await act(() => disclosure.click());
    expect(disclosure.getAttribute("aria-expanded")).toBe("true");
  };
  const close = async () => {
    const current = dialog();
    await act(() => current.dispatchEvent(new Event("cancel", { cancelable: true })));
    await vi.waitFor(() => expect(dialog()).toBeNull());
    expect(document.activeElement).toBe(trigger());
  };

  await open();
  const firstName = input("name");
  await act(() => firstName.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  await fill("name", "合成主机");
  const imeEscape = new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true });
  await act(() => firstName.dispatchEvent(imeEscape));
  expect(imeEscape.defaultPrevented).toBe(true);
  expect(dialog()).not.toBeNull();
  expect(document.activeElement).toBe(firstName);
  await act(() => firstName.dispatchEvent(new CompositionEvent("compositionend", { data: "合成主机", bubbles: true })));
  await fill("host", "ordinary.example.test");
  await fill("user", "tester");
  expect(input("port").min).toBe("1");
  expect(input("port").max).toBe("65535");
  await fill("port", "65536");
  expect(input("port").validity.rangeOverflow).toBe(true);
  await fill("port", "2207");
  await select(fieldSelect("认证方式"), "agent");
  await act(() => radio("经跳板").click());
  const jump = dialog().querySelector<HTMLSelectElement>('[data-testid="ssh-jump-picker"] select')!;
  await select(jump, gateway.id);
  expect(dialog().querySelector('[data-testid="ssh-route-preview"]')?.textContent).toContain(gateway.name);
  await act(() => radio("直连").click());
  expect(radio("直连").checked).toBe(true);
  await act(() => radio("经跳板").click());
  expect(dialog().querySelector<HTMLSelectElement>('[data-testid="ssh-jump-picker"] select')?.value).toBe(gateway.id);
  await openAdvanced();
  await select(fieldSelect("分组"), "lab");
  await fill("tags", "开发，测试，开发");
  await fill("connectTimeoutSec", "12.5");
  await fill("keepaliveIntervalSec", "31");
  await fill("keepaliveCountMax", "3");
  expect(input("port").form).toBe(input("keepaliveCountMax").form);
  expect(fake.call).not.toHaveBeenCalled();
  await close();
  expect(fake.call).not.toHaveBeenCalled();

  // Independently exercise the dialog's real Cancel button, not a substitute
  // Escape event. The same non-sensitive draft must still reopen.
  await open();
  expect(input("name").value).toBe("合成主机");
  const cancel = [...dialog().querySelectorAll("button")].find((node) => node.textContent?.trim() === "取消")!;
  expect(cancel).toBeDefined();
  await act(() => cancel.click());
  await vi.waitFor(() => expect(dialog()).toBeNull());
  expect(document.activeElement).toBe(trigger());
  expect(fake.call).not.toHaveBeenCalled();

  await open();
  await openAdvanced();
  expect(input("name").value).toBe("合成主机");
  expect(input("host").value).toBe("ordinary.example.test");
  expect(input("user").value).toBe("tester");
  expect(input("port").value).toBe("2207");
  expect(input("tags").value).toBe("开发，测试，开发");
  expect(input("connectTimeoutSec").value).toBe("12.5");
  expect(input("keepaliveIntervalSec").value).toBe("31");
  expect(input("keepaliveCountMax").value).toBe("3");
  expect(fieldSelect("认证方式").value).toBe("agent");
  expect(fieldSelect("分组").value).toBe("lab");
  expect(radio("经跳板").checked).toBe(true);
  expect(dialog().querySelector<HTMLSelectElement>('[data-testid="ssh-jump-picker"] select')?.value).toBe(gateway.id);
  const configure = {
    expectedRevision: null,
    name: "合成主机",
    host: "ordinary.example.test",
    user: "tester",
    port: 2207,
    tags: ["开发", "测试"],
    connectTimeoutSec: 12.5,
    keepaliveIntervalSec: 31,
    keepaliveCountMax: 3,
    jumpHostIds: [gateway.id],
    routeDisabled: false,
    authKind: "agent",
    credentials: [],
  };
  const save = () =>
    act(async () => dialog().querySelector<HTMLButtonElement>('[data-testid="ssh-host-save"]')!.click());
  fake.call.mockRejectedValueOnce(new Error("ordinary fixture rejected"));
  await save();
  const error = dialog().querySelector<HTMLElement>('.hu-field-error[role="alert"]');
  expect(error?.textContent).toBe("无法确认保存结果。请核对主机目录。");
  expect(document.activeElement).toBe(error);
  expect(input("port").value).toBe("2207");
  expect(input("connectTimeoutSec").value).toBe("12.5");
  expect(fake.call).toHaveBeenCalledTimes(1);
  expect(fake.call).toHaveBeenNthCalledWith(1, "ssh.hosts.configure", configure, { write: true });
  await save();
  await vi.waitFor(() => expect(dialog()).toBeNull());
  expect(fake.call).toHaveBeenCalledTimes(3);
  expect(fake.call).toHaveBeenNthCalledWith(2, "ssh.hosts.configure", configure, { write: true });
  expect(fake.call).toHaveBeenNthCalledWith(
    3,
    "ssh.hosts.organize",
    { expectedVersion: "v1", operation: { type: "hosts.move", hostIds: ["saved"], groupId: "lab" } },
    { write: true },
  );
  await open();
  expect(input("name").value).toBe("");
  expect(input("port").value).toBe("22");
});

test("A23 SSH 状态栏、浏览器设置分类与普通审计展示只使用本次读回", async () => {
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  fake.data.set("ssh.hosts.list", [gateway, prod]);
  const renderModule = () => act(async () => root.render(<SshModule />));
  const button = (name: string, within: ParentNode = container) =>
    [...within.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent?.trim() === name)!;
  const footer = () => container.querySelector<HTMLElement>(".ssh-module-status")!;
  fake.connectionRead = { isError: false, isPending: true };
  await renderModule();
  const originalFooter = footer();
  expect(originalFooter.textContent).toContain("正在读取引擎");
  expect(originalFooter.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("busy");
  fake.connectionRead = { isError: true, isPending: false };
  await renderModule();
  expect(footer()).toBe(originalFooter);
  expect(footer().textContent).toContain("引擎不可用");
  expect(footer().querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("off");
  fake.connectionRead = { isError: false, isPending: false };
  fake.data.set("ssh.connections.status", [{ state: "connected", hostId: gateway.id, connectionId: "existing" }]);
  fake.data.set("ssh.workspace.runs.list", []);
  fake.data.set("ssh.audit.list", [
    { at: "2026-12-01T16:01:02.000Z", action: "connect", hostId: gateway.id, result: "ok", detail: "合成回执" },
    { at: "2026-12-01T15:59:59.000Z", action: "disconnect", hostId: "missing", result: "closed" },
  ]);
  await renderModule();
  expect(footer()).toBe(originalFooter);
  expect(footer().textContent).toContain("引擎就绪");
  expect(footer().textContent).toContain("1 个连接");
  expect(footer().textContent).toContain("2 台主机");
  expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBeNull();

  await act(() => button("设置").click());
  const setting = container.querySelector<HTMLElement>('[aria-label="SSH 设置"]')!;
  const categories = setting.querySelector('[aria-label="SSH 设置分类"]')!;
  expect([...categories.querySelectorAll("button")].map((entry) => entry.textContent?.trim())).toEqual([
    "授权",
    "已知主机",
    "会话日志",
    "快捷命令",
    "监控与工作区模板",
    "分组管理",
    "设备与连接",
  ]);
  await act(() => button("会话日志", categories).click());
  expect(container.querySelector('[aria-label="SSH 设置"]')).toBe(setting);
  expect(setting.dataset["section"]).toBe("logs");
  expect(button("会话日志", categories).getAttribute("aria-current")).toBe("true");
  const audit = setting.querySelector<HTMLElement>('[data-testid="ssh-audit"]')!;
  const rows = () => [...audit.querySelectorAll<HTMLElement>('[data-testid="ssh-audit-row"]')];
  const cells = (row: HTMLElement) => [...row.querySelectorAll("td")].map((cell) => cell.textContent);
  expect(rows()).toHaveLength(2);
  expect(cells(rows()[0]!)).toEqual([expect.stringContaining("12月2日 00:01:02"), "connect", "网关", "ok · 合成回执"]);
  expect(cells(rows()[1]!)).toEqual([expect.stringContaining("12月1日 23:59:59"), "disconnect", "—", "closed"]);
  fake.zone = null;
  await renderModule();
  expect(setting.querySelector('[data-testid="ssh-audit"]')).toBe(audit);
  expect(audit.textContent).toContain("时间暂不可用，请核对资料库时区。");
  expect(cells(rows()[0]!)[0]).toBe("时间暂不可用");
  fake.zone = "Asia/Taipei";
  await renderModule();
  expect(cells(rows()[0]!)[0]).toContain("12月2日 00:01:02");
  await act(() => button("返回主机", setting).click());
  expect(setting.hidden).toBe(true);
  expect(setting.querySelector('[data-testid="ssh-audit"]')).toBeNull();
  expect(footer()).toBe(originalFooter);
  expect(fake.call).not.toHaveBeenCalled();
});
