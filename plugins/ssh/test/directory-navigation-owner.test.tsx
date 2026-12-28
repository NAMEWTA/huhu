// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { SshModule } from "../src/ui/SshModule.js";
import type { Host } from "../src/ui/host-record.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const fixture = vi.hoisted(() => {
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
    vaultId: "fixture-directory",
    endpoint: {
      baseUrl: "http://127.0.0.1",
      vaultId: "fixture-directory",
      host: {
        kind: "browser" as const,
        sessionId: "fixture-session",
        draftScopeId: "fixture-draft",
        generation: "fixture-generation",
      },
    },
    call: fixture.call,
  };
  return {
    ...workbench,
    host: () => undefined,
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    useEngine: () => engine,
    useQueryClient: () => fixture.queryClient,
    useEngineEvents: () => undefined,
    refreshCapabilityRead: fixture.refetch,
    useCapability: (capability: string) => ({
      data: fixture.data.get(capability),
      refetch: fixture.refetch,
      isError: false,
      isPending: false,
    }),
  };
});

test("SSH 分组管理暂时隐藏再返回，保留原详情、目录搜索和滚动节点", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1200, 650));
  fixture.call.mockReset();
  fixture.data.clear();
  const hosts: Host[] = ["甲", "乙"].map((name, index): Host => ({
    id: `fixture-${index}`,
    name,
    host: `fixture-${index}.test`,
    user: "fixture",
    port: 22,
    tags: [],
    jumpHostIds: [],
    revision: `fixture-${index}`,
    auth: { kind: "agent", source: "ssh" },
    authState: {},
    configured: true,
  }));
  fixture.data.set("ssh.hosts.list", hosts);
  fixture.data.set("ssh.connections.status", []);
  fixture.data.set("ssh.workspace.runs.list", []);
  fixture.data.set("ssh.hosts.directory", {
    version: "v1",
    sort: "name-asc",
    groups: [{ groupId: "g", name: "合成分组", parentId: null }],
    hosts: hosts.map(({ id, host, name, user, port, tags }) => ({
      hostId: id,
      host,
      name,
      user,
      port,
      tags,
      groupId: "g",
      pinned: false,
    })),
  });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const button = (label: string, within: ParentNode) =>
    [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      (row) => (row.getAttribute("aria-label") ?? row.textContent)?.trim() === label,
    )!;
  const click = (node: HTMLElement) => act(() => node.click());
  try {
    await act(() => root.render(<SshModule />));
    const sidebar = container.querySelector<HTMLElement>(".ssh-sidebar")!;
    await click(button("设置", sidebar));
    const settings = container.querySelector<HTMLElement>('[aria-label="SSH 设置"]')!;
    await click(button("分组管理", settings));
    const pane = settings.querySelector<HTMLElement>('[data-testid="ssh-directory-detail"]')!;
    const master = pane.querySelector<HTMLElement>('[aria-label="SSH 主机目录"]')!;
    const search = master.querySelector<HTMLInputElement>('[data-testid="ssh-directory-search"]')!;
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "乙");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    master.scrollTop = 137;
    const selected = button("打开主机详情 乙", master);
    await click(selected);
    expect(pane.dataset["layout"]).toBe("split");
    expect(pane.querySelector(".ssh-host-overview")?.textContent).toContain("乙");

    await click(button("返回主机", settings));
    expect(settings.hidden).toBe(true);
    expect(pane.isConnected && master.isConnected && search.isConnected).toBe(true);
    await click(button("设置", sidebar));
    expect(settings.hidden).toBe(false);
    expect(settings.querySelector('[data-testid="ssh-directory-detail"]')).toBe(pane);
    expect(pane.querySelector('[aria-label="SSH 主机目录"]')).toBe(master);
    expect(master.querySelector('[data-testid="ssh-directory-search"]')).toBe(search);
    expect(button("打开主机详情 乙", master)).toBe(selected);
    expect(search.value).toBe("乙");
    expect(master.scrollTop).toBe(137);
    expect(pane.dataset["layout"]).toBe("split");
    expect(pane.querySelector(".ssh-host-overview")?.textContent).toContain("乙");
    expect(fixture.call).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

test("SSH 目录详情、触发按钮与抽屉不再内联在会话行为 owner", () => {
  const source = readFileSync(new FileURL("../src/ui/SshModule.tsx", import.meta.url), "utf8");
  expect(source).not.toMatch(/<MasterDetailPane\b|<SlideDrawer\b|icon=\{PanelLeft\}/u);
  expect(source).not.toContain("[data-host-detail]");
});
