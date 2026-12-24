// @vitest-environment jsdom
import { defaultDashboardBoard } from "@huhu/contracts";
import {
  captureOpenRequestSource,
  EngineClient,
  onOpenAgentSessionRequest,
  onOpenMailDeliveryRequest,
  onOpenTaskRequest,
  requestOpenAgentSession,
  requestAutomationSource,
  takeAutomationSource,
  requestOpenMailDelivery,
  requestOpenPath,
  requestOpenTask,
  takeOpenRequest,
  type EngineEndpoint,
} from "@huhu/workbench";
import { DesktopWorkbenchApp } from "@huhu/workbench-app/desktop";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";

test("real provider lifecycle discards only old cross-module delivery intents at confirmed boundaries", async () => {
  const a: EngineEndpoint = {
    baseUrl: "http://localhost:4701",
    vaultId: "intent-vault-a",
    host: { kind: "desktop", token: "first-fixture" },
  };
  const renewed: EngineEndpoint = { ...a, host: { kind: "desktop", token: "second-fixture" } };
  const b: EngineEndpoint = { ...renewed, vaultId: "intent-vault-b" };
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
  async function connect(target: EngineEndpoint, epoch: string) {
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
});
