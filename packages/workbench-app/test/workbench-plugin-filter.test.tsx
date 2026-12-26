// @vitest-environment jsdom
import { defaultDashboardBoard } from "@huhu/contracts";
import { checkExitParticipants, localExitRequest, type EngineEndpoint } from "@huhu/workbench";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";
import { DesktopWorkbenchApp } from "@huhu/workbench-app/desktop";

vi.mock("@huhu/plugin-notes/ui-runtime", () => ({ DocumentSessionConnection: () => null }));
vi.mock("@huhu/plugin-notes/ui-meta", () => ({
  createNotesContributions: () => ({}),
}));

function mountWorkbench() {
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

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(prefers-reduced-motion: reduce)" }),
  );
  vi.useFakeTimers();
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const advance = async (ms = 20) => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.dynamicImportSettled();
  };
  onTestFinished(async () => {
    await act(async () => {
      root.unmount();
      await vi.dynamicImportSettled();
    });
    container.remove();
    width.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  return { container, root, sockets, advance };
}

test("桌面首屏、重连和换库等待插件列表，后台刷新保留已确认贡献", async () => {
  const { container, root, sockets, advance } = mountWorkbench();
  const endpoint: EngineEndpoint = {
    baseUrl: "http://localhost:4000",
    vaultId: "vault-a",
    host: { kind: "desktop", token: "fixture-a" },
  };
  const nextVault: EngineEndpoint = {
    baseUrl: "http://localhost:4002",
    vaultId: "vault-b",
    host: { kind: "desktop", token: "fixture-b" },
  };
  const board = defaultDashboardBoard();
  board.instances.push({ instanceId: "pinned-ssh", widgetType: "widget:ssh:hosts", config: {}, hidden: false });
  board.layout.push({ instanceId: "pinned-ssh", x: 3, y: 4, w: 3, h: 3 });
  const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  const pluginRequests: { baseUrl: string; signal: AbortSignal | null | undefined; respond(data: unknown): void }[] =
    [];
  const calls: string[] = [];
  const vaultReads: { origin: string; input: unknown }[] = [];
  const activeSsh = [
    { id: "tasks", runtimeState: "active", desiredEnabled: true, title: "任务" },
    { id: "ssh", runtimeState: "active", desiredEnabled: true, title: "远程连接" },
    { id: "ledger", runtimeState: "inactive", desiredEnabled: false, title: "账本" },
  ];
  const activeLedger = [
    { id: "ssh", runtimeState: "inactive", desiredEnabled: false, title: "远程连接" },
    { id: "ledger", runtimeState: "active", desiredEnabled: true, title: "账本" },
  ];
  const coldSsh = [
    { id: "ssh", runtimeState: "inactive", desiredEnabled: true, reasonCode: "awaiting-activation", title: "远程连接" },
    activeSsh[2]!,
  ];
  vi.stubGlobal("fetch", (url: string, options?: RequestInit) => {
    const { origin, pathname } = new URL(url);
    if (pathname === "/api/v1/capabilities")
      return Promise.resolve(new Response(JSON.stringify([{ name: "ssh.hosts.list" }, { name: "tasks.create" }])));
    const { capability, input } = JSON.parse(String(options?.body)) as { capability: string; input: unknown };
    if (capability === "vault.info") vaultReads.push({ origin, input });
    calls.push(capability);
    if (capability === "plugins.list") {
      return new Promise<Response>((resolve) => {
        pluginRequests.push({ baseUrl: origin, signal: options?.signal, respond: (data) => resolve(response(data)) });
      });
    }
    if (capability === "home.dashboard.get")
      return Promise.resolve(
        response({
          vaultId: origin === nextVault.baseUrl ? nextVault.vaultId : endpoint.vaultId,
          board,
          writable: true,
          source: "stored",
        }),
      );
    if (capability === "vault.info")
      return Promise.resolve(response({ name: "测试 Vault", readOnly: origin === nextVault.baseUrl }));
    if (capability === "settings.get")
      return Promise.resolve(
        response({
          appearance:
            origin === nextVault.baseUrl ? { mode: "dark", density: "touch" } : { mode: "light", density: "compact" },
        }),
      );
    if (capability === "ssh.hosts.list") return Promise.resolve(response([]));
    return Promise.resolve(
      new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: capability } })),
    );
  });
  const show = (target: EngineEndpoint) =>
    act(async () => {
      root.render(<DesktopWorkbenchApp endpoint={target} state="ready" />);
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
  const respond = async (index: number, data: unknown) => {
    await act(async () => {
      pluginRequests[index]!.respond(data);
      await advance();
    });
    // The confirmed plugin list can mount a lazy widget in the commit above.
    // Resolve that real import before checking its original capability calls.
    await act(() => advance(0));
  };

  await show(endpoint);
  await act(async () => {
    sockets[0]!.onopen?.();
    await advance();
  });
  // Home mounts lazily. Flush its board query while the plugin response is still withheld.
  await act(() => advance());
  expect(calls).toContain("home.dashboard.get");
  expect(pluginRequests).toHaveLength(1);
  expect(calls.filter((name) => name === "settings.get")).toHaveLength(1);
  expect(vaultReads).toEqual([{ origin: endpoint.baseUrl, input: { view: "metadata" } }]);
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
      sockets[0]!.onmessage?.({
        data: JSON.stringify({
          type: "entity.changed",
          vaultId: endpoint.vaultId,
          seq,
          payload: { kind: "plugins", id: "ssh", op: "updated" },
        }),
      });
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
  expect(vaultReads.some(({ origin }) => origin === nextVault.baseUrl)).toBe(true);
  for (const { input } of vaultReads) expect(input).toEqual({ view: "metadata" });
});

const a1 = {
  baseUrl: "http://localhost:4101",
  vaultId: "draft-a",
  host: { kind: "desktop", token: "test-a1" },
} as const;
const b = { baseUrl: "http://localhost:4102", vaultId: "draft-b", host: { kind: "desktop", token: "test-b" } } as const;
const a2 = {
  baseUrl: "http://localhost:4103",
  vaultId: "draft-a",
  host: { kind: "desktop", token: "test-a2" },
} as const;
const resource = "tasks-quick/next";
const draftKey = (vaultId: string, name = resource) => JSON.stringify([vaultId, name]);
const switchAllowed = () => checkExitParticipants(localExitRequest("vault"));
const closeAllowed = () => checkExitParticipants({ ...localExitRequest("vault"), reason: "window" });
const get = (id: string) => document.querySelector<HTMLElement>('[data-testid="' + id + '"]');
function expectHome() {
  expect(get("home-module")).not.toBeNull();
  expect(get("rail-module-home")?.getAttribute("aria-current")).toBe("page");
  expect(get("tasks-module")).toBeNull();
  expect(get("task-quick-title")).toBeNull();
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

async function failedQuickDraft() {
  const { root, sockets, advance } = mountWorkbench();
  const board = { ...defaultDashboardBoard(), instances: [], layout: [] };
  const values = new Map([[draftKey(b.vaultId), "B 的原值"]]);
  const calls: {
    origin: string;
    capability: string;
    input: { resource: string; value: string };
    idempotencyKey?: string;
  }[] = [];
  const state = {
    active: true,
    awaiting: false,
    readOnly: false,
    writable: true,
    listError: false,
    reject: true,
    list: undefined as Promise<void> | undefined,
    write: undefined as Promise<void> | undefined,
  };
  const close = vi.fn();
  let path = "";
  vi.stubGlobal("huhuHost", { vault: { state: async () => ({ path, readOnly: state.readOnly, recent: [] }), close } });
  const onVaultChange = vi.fn();
  const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const { origin, pathname } = new URL(url);
    const endpoint = [a1, b, a2].find((candidate) => candidate.baseUrl === origin)!;
    const { vaultId } = endpoint;
    if (new Headers(options.headers).get("authorization") !== "Bearer " + endpoint.host.token)
      throw new Error("错误的桌面连接");
    if (pathname === "/api/v1/capabilities") {
      const names = ["tasks.create", "tasks.drafts.read", ...(state.writable ? ["tasks.drafts.write"] : [])];
      return new Response(JSON.stringify(names.map((name) => ({ name }))));
    }
    const { capability, input, idempotencyKey } = JSON.parse(String(options.body)) as (typeof calls)[number];
    calls.push({ origin, capability, input, ...(idempotencyKey && { idempotencyKey }) });
    if (capability === "plugins.list") {
      await state.list;
      if (state.listError) throw new Error("无法确认插件列表");
      return ok([
        {
          id: "tasks",
          title: "任务",
          desiredEnabled: state.active || state.awaiting,
          runtimeState: state.active ? "active" : "inactive",
          ...(state.awaiting && { reasonCode: "awaiting-activation" }),
        },
      ]);
    }
    if (capability === "home.dashboard.get") return ok({ vaultId, board, writable: true, source: "stored" });
    if (capability === "vault.info") return ok({ name: vaultId, readOnly: state.readOnly });
    if (capability === "settings.get") return ok({ dateTime: { zone: "Asia/Taipei" } });
    if (capability === "tasks.list") return ok([]);
    if (capability === "tasks.folders.list")
      return ok({ root: { id: null, openCount: 0, directOpenCount: 0 }, treeVersion: "v1", folders: [] });
    if (capability === "tasks.drafts.read") return ok({ value: values.get(draftKey(vaultId, input.resource)) ?? null });
    if (capability === "tasks.drafts.write") {
      await state.write;
      if (state.reject)
        return new Response(
          JSON.stringify({
            ok: false,
            error: { code: "INTERNAL", message: "拒绝写入", details: { outcome: "not-accepted" } },
          }),
        );
      values.set(draftKey(vaultId, input.resource), input.value);
      return ok({ saved: true });
    }
    return new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: capability } }));
  });
  const tick = (ms?: number) => act(() => advance(ms));
  const show = async (endpoint: EngineEndpoint | null, vaultId = endpoint?.vaultId) => {
    if (vaultId) path = "/vaults/" + vaultId;
    await act(async () =>
      root.render(
        <DesktopWorkbenchApp
          key={path}
          endpoint={endpoint}
          state={endpoint ? "ready" : "crashed"}
          onVaultChange={onVaultChange}
        />,
      ),
    );
    if (endpoint) sockets.at(-1)!.onopen?.();
    await tick();
    await tick();
  };
  let seq = 0;
  const refresh = async () => {
    sockets.at(-1)!.onmessage?.({
      data: JSON.stringify({
        type: "plugin.stateChanged",
        vaultId: a2.vaultId,
        seq: ++seq,
        payload: { id: "tasks" },
      }),
    });
    sockets.at(-1)!.onmessage?.({
      data: JSON.stringify({ type: "vault.dirChanged", vaultId: a2.vaultId, seq: ++seq, payload: {} }),
    });
    await tick();
    await tick();
  };
  const drafts = () => calls.filter(({ capability }) => capability.startsWith("tasks.drafts."));
  await show(a1);
  await act(async () => get("rail-module-tasks")!.click());
  await tick();
  await tick();
  expect(get("tasks-module")).not.toBeNull();
  for (const text of ["第一版", "待补写的最新版"]) {
    await act(async () => {
      const field = get("task-quick-title")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  const writes = drafts().filter(({ capability }) => capability === "tasks.drafts.write");
  expect(writes).toHaveLength(2);
  const latest = writes[1]!;
  expect(latest.input.resource).toBe(resource);
  expect(JSON.parse(latest.input.value)).toMatchObject({ text: "待补写的最新版", revision: expect.any(String) });
  expect(latest.idempotencyKey).toBeTruthy();
  expect(get("tasks-module")?.textContent).toContain("尚未保存");
  const start = drafts().length;
  const recovery = () => drafts().slice(start);
  const expected = { ...latest, origin: a2.baseUrl };
  async function confirmed(count = 1, panel = false) {
    expect(values.get(draftKey(a2.vaultId))).toBe(latest.input.value);
    expect(values.get(draftKey(b.vaultId))).toBe("B 的原值");
    expect(await switchAllowed()).toBe(true);
    expect(await closeAllowed()).toBe(true);
    await tick(3100);
    const requests = recovery();
    if (panel) {
      expect((get("task-quick-title") as HTMLInputElement).value).toBe("待补写的最新版");
      // The shared settings cache lets Tasks mount while the retry is pending. It must use the
      // buffered value then, and read the committed value when the tab is actually reopened.
      expect(requests.filter(({ capability }) => capability === "tasks.drafts.read")).toEqual([]);
      await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="关闭任务标签"]')!.click());
      await tick();
      expect(get("task-quick-title")).toBeNull();
      await act(async () => get("rail-module-tasks")!.click());
      await tick();
      await tick();
      expect((get("task-quick-title") as HTMLInputElement).value).toBe("待补写的最新版");
      expect(recovery().filter(({ capability }) => capability === "tasks.drafts.read")).toEqual([
        { origin: a2.baseUrl, capability: "tasks.drafts.read", input: { resource } },
      ]);
    } else {
      expectHome();
      expect(requests.filter(({ capability }) => capability === "tasks.drafts.read")).toEqual([]);
    }
    expect(recovery().filter(({ capability }) => capability === "tasks.drafts.write")).toEqual(
      Array(count).fill(expected),
    );
    expect(
      calls.some(({ capability }) =>
        ["tasks.create", "tasks.update", "automations.plans.createUser"].includes(capability),
      ),
    ).toBe(false);
  }
  const reconnect = async () => {
    await act(async () => {
      sockets.at(-1)!.close();
      await advance(500);
      sockets.at(-1)!.onopen?.();
      await advance();
    });
    await tick();
  };
  return { show, tick, close, onVaultChange, refresh, reconnect, state, recovery, expected, confirmed };
}

test("同一路径掉线卸载任务面板后仍拦截切库和关窗，旧连接停止，恢复后自动补写", async () => {
  const { show, tick, close, onVaultChange, state, recovery, confirmed } = await failedQuickDraft();
  await show(null);
  expect(get("tasks-module")).toBeNull();
  expect(get("task-quick-title")).toBeNull();
  expect(await switchAllowed()).toBe(false);
  expect(await closeAllowed()).toBe(false);
  await tick(3100);
  expect(recovery()).toEqual([]);
  expect(await switchAllowed()).toBe(false);
  expect(await closeAllowed()).toBe(false);
  await act(async () => get("vault-name")!.click());
  await act(async () => get("vault-close")!.click());
  expect(get("svault-switch-dialog")).toBeNull();
  expect(close).not.toHaveBeenCalled();
  expect(onVaultChange).not.toHaveBeenCalled();
  state.reject = false;
  const receipt = gate();
  state.write = receipt.promise;
  await show(a2);
  expect((get("task-quick-title") as HTMLInputElement).value).toBe("待补写的最新版");
  expect(await switchAllowed()).toBe(false);
  expect(await closeAllowed()).toBe(false);
  receipt.release();
  await tick();
  await confirmed(1, true);
});

test("已处 B 可切回 A，全新首页等列表确认后立即补写最新值，回执前双拒绝", async () => {
  const { show, tick, state, recovery, expected, confirmed } = await failedQuickDraft();
  // The desktop has already replaced the path, before B's first endpoint is known.
  await show(null, b.vaultId);
  expect(await switchAllowed()).toBe(true);
  expect(await closeAllowed()).toBe(false);
  await show(b);
  await tick(3100);
  expectHome();
  expect(recovery()).toEqual([]);
  expect(await closeAllowed()).toBe(false);
  expect(await switchAllowed()).toBe(true);
  const list = gate();
  const write = gate();
  state.list = list.promise;
  state.write = write.promise;
  state.reject = false;
  await show(a2);
  expectHome();
  expect(recovery()).toEqual([]);
  expect.soft(await switchAllowed()).toBe(false);
  expect.soft(await closeAllowed()).toBe(false);
  list.release();
  await tick();
  await tick();
  expectHome();
  expect(recovery()).toEqual([expected]);
  expect(await switchAllowed()).toBe(false);
  expect(await closeAllowed()).toBe(false);
  write.release();
  await tick();
  await confirmed();
  expectHome();
});

test.each(["停用", "等待激活", "只读", "撤销写权限", "插件列表读取失败"])(
  "首页%s期间无补写，恢复后立即尝试，再次失去资格会撤销定时重试",
  async (mode) => {
    const { show, tick, state, recovery, expected, refresh, confirmed } = await failedQuickDraft();
    await show(b);
    expect(await switchAllowed()).toBe(true);
    const unavailable = {
      active: mode !== "停用" && mode !== "等待激活",
      awaiting: mode === "等待激活",
      readOnly: mode === "只读",
      writable: mode !== "撤销写权限",
      listError: mode === "插件列表读取失败",
    };
    const available = { active: true, awaiting: false, readOnly: false, writable: true, listError: false };
    Object.assign(state, unavailable);
    await show(a2);
    await tick(3100);
    expectHome();
    expect(recovery()).toEqual([]);
    expect(await switchAllowed()).toBe(false);
    expect(await closeAllowed()).toBe(false);
    Object.assign(state, available);
    await refresh();
    expect(recovery()).toEqual([expected]);
    Object.assign(state, unavailable);
    await refresh();
    await tick(3100);
    expect(recovery()).toEqual([expected]);
    expect(await switchAllowed()).toBe(false);
    expect(await closeAllowed()).toBe(false);
    Object.assign(state, available);
    state.reject = false;
    await refresh();
    await confirmed(2);
    expectHome();
  },
);

test("同一客户端的普通刷新不重复补写，事件流断开暂停，插件列表重新确认立即唤醒", async () => {
  const { show, tick, state, recovery, expected, refresh, reconnect, confirmed } = await failedQuickDraft();
  await show(b);
  expect(await switchAllowed()).toBe(true);
  await show(a2);
  expectHome();
  await refresh();
  expect(recovery()).toEqual([expected]);
  const list = gate();
  state.list = list.promise;
  await reconnect();
  await tick(3100);
  expect(recovery()).toEqual([expected]);
  expect(await switchAllowed()).toBe(false);
  expect(await closeAllowed()).toBe(false);
  list.release();
  await tick();
  await tick();
  expect(recovery()).toEqual([expected, expected]);
  state.reject = false;
  await reconnect();
  await confirmed(3);
});
