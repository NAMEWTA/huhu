// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SshModule } from "../src/ui/SshModule.js";
import { HostSidebar } from "../src/ui/HostSidebar.js";
import { RouteChain, resolveRoute } from "../src/ui/HostOverview.js";
import type { Host } from "../src/ui/host-record.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

function makeHost(id: string, name: string, jump?: string): Host {
  return { id, name, host: `${id}.test`, user: "tester", port: 22, tags: [], jumpHostIds: jump ? [jump] : [], revision: id, auth: { kind: "agent", source: "ssh" }, authState: {}, configured: true };
}

const fake = vi.hoisted(() => {
  const refetch = vi.fn(async () => undefined);
  return {
    call: vi.fn(async () => undefined),
    refetch,
    data: new Map<string, unknown>(),
    queryClient: { invalidateQueries: refetch },
  };
});
vi.mock("@huhu/workbench", async (original) => {
  const workbench = await original<typeof import("@huhu/workbench")>();
  const engine = { vaultId: "fixture", endpoint: { baseUrl: "http://127.0.0.1" }, call: fake.call };
  return {
    ...workbench,
    host: () => undefined,
    useEngine: () => engine,
    useQueryClient: () => fake.queryClient,
    useEngineEvents: () => undefined,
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
  fake.call.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("SSH 目录按分组收起主机，搜索仍能显示命中，清空后恢复折叠", async () => {
  const select = vi.fn();
  const noop = () => undefined;
  await act(() =>
    root.render(
      <HostSidebar
        id="directory"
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
  expect(container.querySelectorAll(".ssh-host-select")).toHaveLength(1);
  await act(() => container.querySelector<HTMLButtonElement>(".ssh-host-select")!.click());
  expect(select).toHaveBeenCalledWith(prod);
  await search("no match");
  expect(container.textContent).toContain("没有匹配的主机");
  const clear = [...container.querySelectorAll("button")].find((button) => button.textContent === "清除搜索")!;
  await act(() => clear.click());
  expect([...container.querySelectorAll("button")].find((button) => button.textContent?.includes("生产环境"))?.getAttribute("aria-expanded")).toBe("false");
  expect(container.querySelectorAll(".ssh-host-select")).toHaveLength(2);
});

test("路由按拨号顺序展示并统计真实共享跳板，缺失和环路保留错误", async () => {
  const route = resolveRoute(hosts, prod.id);
  expect(route.chain.map(({ id }) => id)).toEqual([gateway.id, prod.id]);
  await act(() => root.render(<RouteChain chain={route.chain} target={prod.id} hosts={hosts} />));
  expect([...container.querySelectorAll("li strong")].map((node) => node.textContent)).toEqual(["Engine", "网关", "生产"]);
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
