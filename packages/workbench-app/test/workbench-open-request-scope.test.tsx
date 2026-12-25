// @vitest-environment jsdom
import { defaultDashboardBoard, type DesktopWorkbenchEndpoint } from "@huhu/contracts";
import {
  captureOpenRequestSource,
  EngineClient,
  onOpenAgentSessionRequest,
  onOpenMailDeliveryRequest,
  onOpenRequest,
  onOpenTaskRequest,
  requestOpenAgentSession,
  requestAutomationSource,
  takeAutomationSource,
  requestOpenMailDelivery,
  requestOpenPath,
  requestOpenTask,
  takeOpenRequest,
} from "@huhu/workbench";
import { DesktopWorkbenchApp } from "@huhu/workbench-app/desktop";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";

test("real provider lifecycle discards only old cross-module delivery intents at confirmed boundaries", async () => {
  const a: DesktopWorkbenchEndpoint = {
    baseUrl: "http://localhost:4701",
    vaultId: "intent-vault-a",
    host: { kind: "desktop", token: "first-fixture" },
  };
  const renewed: DesktopWorkbenchEndpoint = { ...a, host: { kind: "desktop", token: "second-fixture" } };
  const b: DesktopWorkbenchEndpoint = { ...renewed, vaultId: "intent-vault-b" };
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
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
  const call = vi.spyOn(EngineClient.prototype, "call");
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  let endpoint = a;
  const board = { ...defaultDashboardBoard(), instances: [], layout: [] };
  const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  const active = ["notes", "tasks", "mail", "homecli"].map((id) => ({
    id,
    runtimeState: "active",
    desiredEnabled: true,
  }));
  vi.stubGlobal("fetch", (url: string, options?: RequestInit) => {
    if (new URL(url).pathname === "/api/v1/capabilities") return Promise.resolve(new Response(JSON.stringify([])));
    const { capability } = JSON.parse(String(options?.body)) as { capability: string };
    if (capability === "plugins.list") return Promise.resolve(response(active));
    if (capability === "home.dashboard.get")
      return Promise.resolve(
        response({
          vaultId: endpoint.vaultId,
          board,
          writable: false,
          source: "stored",
        }),
      );
    if (capability === "vault.info") return Promise.resolve(response({ name: "意图测试库", readOnly: true }));
    if (capability === "settings.get") return Promise.resolve(response({}));
    return Promise.resolve(
      new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: capability } })),
    );
  });
  onTestFinished(async () => {
    await act(() => root.unmount());
    container.remove();
    width.mockRestore();
    call.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const advance = (ms = 30) => vi.advanceTimersByTimeAsync(ms);
  const frame = (socket: Socket, frame: object) =>
    act(async () => {
      socket.onmessage?.({ data: JSON.stringify(frame) });
      await advance();
    });
  async function connect(target: DesktopWorkbenchEndpoint, epoch: string) {
    endpoint = target;
    await act(async () => {
      root.render(<DesktopWorkbenchApp endpoint={target} state="ready" />);
    });
    const socket = sockets.at(-1)!;
    await act(async () => {
      socket.onopen?.();
      await advance();
    });
    await frame(socket, { type: "hello", seq: 0, epoch, vaultId: target.vaultId });
    const engine = call.mock.contexts.find((context) => context instanceof EngineClient && context.endpoint === target);
    if (!(engine instanceof EngineClient)) throw new Error("缺少真实 EngineClient");
    expect(captureOpenRequestSource(engine, "notes")()).toBe(true);
    return { socket, engine };
  }
  function queue(vaultId: string) {
    requestOpenPath("same-name.md", true);
    requestOpenTask("fixture-task");
    requestOpenMailDelivery({ vaultId, operationId: "fixture-delivery" });
    requestOpenAgentSession({ vaultId, spaceId: "fixture-space", sessionId: "fixture-session" });
  }
  function take(vaultId: string, retained: boolean) {
    expect(takeOpenRequest()).toEqual(retained ? { kind: "path", path: "same-name.md", folder: false } : null);
    const task = vi.fn();
    const mail = vi.fn();
    const agent = vi.fn();
    const releases = [onOpenTaskRequest(task), onOpenMailDeliveryRequest(mail), onOpenAgentSessionRequest(agent)];
    try {
      if (retained) {
        expect(task).toHaveBeenCalledExactlyOnceWith("fixture-task", undefined);
        expect(mail).toHaveBeenCalledExactlyOnceWith({ vaultId, operationId: "fixture-delivery" });
        expect(agent).toHaveBeenCalledExactlyOnceWith({
          vaultId,
          spaceId: "fixture-space",
          sessionId: "fixture-session",
        });
      } else {
        expect(task).not.toHaveBeenCalled();
        expect(mail).not.toHaveBeenCalled();
        expect(agent).not.toHaveBeenCalled();
      }
    } finally {
      for (const release of releases) release();
    }
  }

  const plan = { planId: "fixture-plan", source: { plugin: "notes", object: { kind: "wiki", id: "fixture-wiki" } } };
  const first = await connect(a, "scope-epoch");
  const old = captureOpenRequestSource(first.engine, "notes");
  queue(a.vaultId);
  requestAutomationSource(first.engine, plan);
  await act(async () => {
    first.socket.close();
    await advance(500);
    sockets.at(-1)!.onopen?.();
    await advance();
  });
  await frame(sockets.at(-1)!, { type: "hello", seq: 0, epoch: "scope-epoch", vaultId: a.vaultId });
  expect(old()).toBe(true);
  take(a.vaultId, true);
  expect(takeAutomationSource(first.engine, "notes")).toEqual(plan);

  queue(a.vaultId);
  requestAutomationSource(first.engine, plan);
  await frame(sockets.at(-1)!, {
    id: "policy",
    type: "knowledge.policyChanged",
    seq: 1,
    epoch: "scope-epoch",
    vaultId: a.vaultId,
    payload: {},
    at: new Date().toISOString(),
  });
  expect(old()).toBe(false);
  take(a.vaultId, false);
  expect(takeAutomationSource(first.engine, "notes")).toBeUndefined();
  const afterPolicy = captureOpenRequestSource(first.engine, "notes");
  expect(afterPolicy()).toBe(true);
  queue(a.vaultId);
  requestAutomationSource(first.engine, plan);

  const second = await connect(renewed, "new-session");
  expect(afterPolicy()).toBe(false);
  take(a.vaultId, false);
  expect(takeAutomationSource(second.engine, "notes")).toBeUndefined();
  const afterIdentity = captureOpenRequestSource(second.engine, "notes");
  queue(a.vaultId);
  requestAutomationSource(second.engine, plan);

  const third = await connect(b, "new-vault");
  expect(afterIdentity()).toBe(false);
  take(b.vaultId, false);
  expect(takeAutomationSource(third.engine, "notes")).toBeUndefined();
  expect(captureOpenRequestSource(third.engine, "notes")()).toBe(true);
  queue(b.vaultId);
  requestAutomationSource(third.engine, plan);
  take(b.vaultId, true);
  expect(takeAutomationSource(third.engine, "notes")).toEqual(plan);

  // These receivers stay installed like the shell's kept-alive panes. No
  // unmount or re-subscribe is used to make the following assertions pass.
  const mountedNote = vi.fn(() => takeOpenRequest());
  const mountedTask = vi.fn();
  const mountedMail = vi.fn();
  const mountedAgent = vi.fn();
  const mounted = [mountedNote, mountedTask, mountedMail, mountedAgent];
  const releases = [
    onOpenRequest(mountedNote),
    onOpenTaskRequest(mountedTask),
    onOpenMailDeliveryRequest(mountedMail),
    onOpenAgentSessionRequest(mountedAgent),
  ];
  const captureAll = () =>
    (["notes", "tasks", "mail", "homecli"] as const).map((target) => captureOpenRequestSource(third.engine, target));
  const expectNoMountedDelivery = () => {
    for (const receive of mounted) expect(receive).not.toHaveBeenCalled();
  };
  const expectFreshDelivery = () => {
    queue(b.vaultId);
    expect(mountedNote).toHaveBeenCalledExactlyOnceWith({ kind: "path", path: "same-name.md", folder: false });
    expect(mountedNote.mock.results[0]?.value).toEqual({ kind: "path", path: "same-name.md", folder: false });
    expect(mountedTask).toHaveBeenCalledExactlyOnceWith("fixture-task", undefined);
    expect(mountedMail).toHaveBeenCalledExactlyOnceWith({ vaultId: b.vaultId, operationId: "fixture-delivery" });
    expect(mountedAgent).toHaveBeenCalledExactlyOnceWith({
      vaultId: b.vaultId,
      spaceId: "fixture-space",
      sessionId: "fixture-session",
    });
    expect(takeOpenRequest()).toBeNull();
    for (const receive of mounted) receive.mockClear();
  };
  try {
    expectFreshDelivery();
    const beforePolicy = captureAll();
    await frame(third.socket, {
      id: "same-source-policy",
      type: "knowledge.policyChanged",
      seq: 1,
      epoch: "new-vault",
      vaultId: b.vaultId,
      payload: {},
      at: new Date().toISOString(),
    });
    expect(beforePolicy.every((current) => !current())).toBe(true);
    expect(captureAll().every((current) => current())).toBe(true);
    expectNoMountedDelivery();
    expectFreshDelivery();

    const beforeGap = captureAll();
    await frame(third.socket, {
      type: "resync",
      reason: "history-gap",
      seq: 3,
      epoch: "new-vault",
      vaultId: b.vaultId,
    });
    expect(beforeGap.every((current) => !current())).toBe(true);
    expect(captureAll().every((current) => current())).toBe(true);
    expectNoMountedDelivery();
    expectFreshDelivery();

    const beforeClosing = captureAll();
    requestAutomationSource(third.engine, plan);
    await frame(third.socket, {
      id: "source-closing",
      type: "engine.closing",
      seq: 4,
      epoch: "new-vault",
      vaultId: b.vaultId,
      payload: {},
      at: new Date().toISOString(),
    });
    expect(beforeClosing.every((current) => !current())).toBe(true);
    expect(captureAll().every((current) => !current())).toBe(true);
    queue(b.vaultId);
    requestAutomationSource(third.engine, plan);
    expectNoMountedDelivery();
    expect(takeOpenRequest()).toBeNull();
    expect(takeAutomationSource(third.engine, "notes")).toBeUndefined();

    // New owner, same Vault: the previous still-installed receiver cannot
    // consume or prevent delivery to the replacement connection.
    const replacement: DesktopWorkbenchEndpoint = { ...b, host: { kind: "desktop", token: "replacement-fixture" } };
    const fourth = await connect(replacement, "replacement-vault");
    expect(captureAll().every((current) => !current())).toBe(true);
    expect(captureOpenRequestSource(fourth.engine, "notes")()).toBe(true);
    queue(b.vaultId);
    expectNoMountedDelivery();
    take(b.vaultId, true);
  } finally {
    for (const release of releases) release();
  }
});
