// @vitest-environment jsdom
import { defaultDashboardBoard } from "@huhu/contracts";
import type { EngineEndpoint } from "@huhu/workbench";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { WorkbenchApp } from "@huhu/workbench-app";

vi.mock("@huhu/plugin-notes/ui", () => ({ DocumentSessionConnection: () => null, createNotesContributions: () => ({}) }));

test("桌面首屏、重连和换库等待插件列表，后台刷新保留已确认贡献", async () => {
  const sockets: Socket[] = [];
  class Socket {
    onopen?: () => void;
    onclose?: () => void;
    onmessage?: (message: { data: string }) => void;
    constructor() {
      sockets.push(this);
    }
    close() {
      this.onclose?.();
    }
  }

  const endpoint: EngineEndpoint = { baseUrl: "http://localhost:4000", vaultId: "vault-a", host: { kind: "desktop", token: "fixture-a" } };
  const nextVault: EngineEndpoint = { baseUrl: "http://localhost:4002", vaultId: "vault-b", host: { kind: "desktop", token: "fixture-b" } };
  const board = defaultDashboardBoard();
  board.instances.push({ instanceId: "pinned-ssh", widgetType: "widget:ssh:hosts", config: {}, hidden: false });
  board.layout.push({ instanceId: "pinned-ssh", x: 3, y: 4, w: 3, h: 3 });
  const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  const pluginRequests: { baseUrl: string; signal: AbortSignal | null | undefined; respond(data: unknown): void }[] = [];
  const calls: string[] = [];
  const activeSsh = [
    { id: "tasks", runtimeState: "active", desiredEnabled: true, title: "任务" },
    { id: "ssh", runtimeState: "active", desiredEnabled: true, title: "远程连接" },
    { id: "ledger", runtimeState: "inactive", desiredEnabled: false, title: "账本" },
  ];
  const activeLedger = [
    { id: "ssh", runtimeState: "inactive", desiredEnabled: false, title: "远程连接" },
    { id: "ledger", runtimeState: "active", desiredEnabled: true, title: "账本" },
  ];
  const coldSsh = [{ id: "ssh", runtimeState: "inactive", desiredEnabled: true, reasonCode: "awaiting-activation", title: "远程连接" }, activeSsh[2]!];
  vi.stubGlobal("fetch", (url: string, options?: RequestInit) => {
    const { origin, pathname } = new URL(url);
    if (pathname === "/api/v1/capabilities") return Promise.resolve(new Response(JSON.stringify([{ name: "ssh.hosts.list" }, { name: "tasks.create" }])));
    const { capability } = JSON.parse(String(options?.body)) as { capability: string };
    calls.push(capability);
    if (capability === "plugins.list") {
      return new Promise<Response>((resolve) => {
        pluginRequests.push({ baseUrl: origin, signal: options?.signal, respond: (data) => resolve(response(data)) });
      });
    }
    if (capability === "home.dashboard.get") return Promise.resolve(response({ vaultId: origin === nextVault.baseUrl ? nextVault.vaultId : endpoint.vaultId, board, writable: true, source: "stored" }));
    if (capability === "vault.info") return Promise.resolve(response({ name: "测试 Vault", readOnly: origin === nextVault.baseUrl }));
    if (capability === "settings.get") return Promise.resolve(response({ appearance: origin === nextVault.baseUrl ? { mode: "dark", density: "touch" } : { mode: "light", density: "compact" } }));
    if (capability === "ssh.hosts.list") return Promise.resolve(response([]));
    return Promise.resolve(new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: capability } })));
  });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("matchMedia", (query: string) => Object.assign(new EventTarget(), { matches: query === "(prefers-reduced-motion: reduce)" }));
  vi.useFakeTimers();
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const advance = (ms = 20) => vi.advanceTimersByTimeAsync(ms);
  const show = (target: EngineEndpoint) =>
    act(async () => {
      root.render(<WorkbenchApp endpoint={target} state="ready" />);
    });
  const rail = (label: string) => container.querySelector(`[data-shell-rail-item][aria-label="${label}"]`);
  const createTrigger = () => container.querySelector('[data-testid="global-create"]');
  const widget = () => container.querySelector('[data-testid="card-ssh-hosts"]');
  const pinnedCard = () => container.querySelector('[data-instance-id="pinned-ssh"]');
  const expectPending = () => {
    expect(createTrigger()).toBeNull();
    expect(rail("插件中心")).not.toBeNull();
    expect(rail("远程连接")).toBeNull();
    expect(rail("账本")).toBeNull();
    expect(widget()).toBeNull();
    expect(pinnedCard()?.textContent).toContain("正在读取卡片目录…");
  };
  const respond = (index: number, data: unknown) =>
    act(async () => {
      pluginRequests[index]!.respond(data);
      await advance();
    });

  try {
    await show(endpoint);
    await act(async () => {
      sockets[0]!.onopen?.();
      await advance();
    });
    expect(pluginRequests).toHaveLength(1);
    expectPending();
    expect(calls).not.toContain("ssh.hosts.list");

    await respond(0, coldSsh);
    expect(createTrigger()).toBeNull();
    expect(document.documentElement.dataset).toMatchObject({ mode: "light", density: "compact" });
    expect(rail("远程连接")).not.toBeNull();
    expect(rail("账本")).toBeNull();
    expect(widget()).toBeNull();
    expect(pinnedCard()?.textContent).toContain("卡片所需的插件等待按需启动");
    expect(calls).not.toContain("ssh.hosts.list");

    const pluginEvent = (seq: number) =>
      act(async () => {
        sockets[0]!.onmessage?.({ data: JSON.stringify({ type: "entity.changed", vaultId: endpoint.vaultId, seq, payload: { kind: "plugins", id: "ssh", op: "updated" } }) });
        await advance();
      });
    await pluginEvent(1);
    expect(pluginRequests).toHaveLength(2);
    await respond(1, activeSsh);
    expect(createTrigger()).not.toBeNull();
    expect(widget()).not.toBeNull();
    expect(calls).toContain("ssh.hosts.list");

    await pluginEvent(2);
    expect(pluginRequests).toHaveLength(3);
    expect(rail("远程连接")).not.toBeNull();
    expect(widget()).not.toBeNull();

    await act(async () => {
      sockets[0]!.close();
      await advance(500);
      sockets[1]!.onopen?.();
      await advance();
    });
    expect(pluginRequests[2]?.signal?.aborted).toBe(true);
    expectPending();
    await respond(2, activeSsh);
    expectPending();
    await respond(3, activeLedger);
    expect(createTrigger()).toBeNull();
    expect(rail("账本")).not.toBeNull();
    expect(rail("远程连接")).toBeNull();
    expect(pinnedCard()?.textContent).toContain("卡片所需的插件已停用");

    for (const next of [{ ...endpoint, baseUrl: "http://localhost:4001" }, nextVault]) {
      const index = pluginRequests.length;
      await show(next);
      await act(() => advance());
      expect(pluginRequests[index]?.baseUrl).toBe(next.baseUrl);
      expectPending();
      await respond(index, activeSsh);
      expect(Boolean(createTrigger())).toBe(next !== nextVault);
      expect(rail("远程连接")).not.toBeNull();
      expect(rail("账本")).toBeNull();
    }
    expect(document.documentElement.dataset).toMatchObject({ mode: "dark", density: "touch" });
  } finally {
    await act(() => root.unmount());
    container.remove();
    width.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
