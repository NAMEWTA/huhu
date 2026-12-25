// @vitest-environment jsdom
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
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    host: () => undefined,
    useEngine: () => engine,
    useQueryClient: () => fake.queryClient,
    useEngineEvents: () => undefined,
    refreshCapabilityRead: fake.refetch,
    useCapability: (capability: string) => ({ data: fake.data.get(capability), refetch: fake.refetch }),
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
