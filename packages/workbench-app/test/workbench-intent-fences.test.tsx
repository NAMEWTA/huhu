// @vitest-environment jsdom
import { defaultDashboardBoard } from "@huhu/contracts";
import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { createUiStore, EngineClient, type EngineEndpoint } from "@huhu/workbench";
import { DesktopWorkbenchApp } from "@huhu/workbench-app/desktop";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";
import { onMailSearchRequest } from "../../../plugins/mail/src/ui/mail-search-command.js";
import { onWorkbenchCommand } from "../../../plugins/homecli/src/ui/workbench-command.js";
import { builtinUiModule } from "../src/builtin-ui-module.js";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

const delayed = vi.hoisted(() => {
  function gate() {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { promise, release };
  }
  return { mail: gate(), homecli: gate(), received: [] as string[] };
});

// Delay the real renderer entry boundary, with small render probes consuming
// the real command buses. The EngineProvider, registry, source filters, palette,
// navigation store, and plugin event delivery below are not mocked.
vi.mock("@huhu/plugin-mail/ui", async () => {
  await delayed.mail.promise;
  const { createElement, useEffect } = await import("react");
  const { onMailSearchRequest } = await import("../../../plugins/mail/src/ui/mail-search-command.js");
  return {
    MailModule() {
      useEffect(() => onMailSearchRequest(() => delayed.received.push("mail")), []);
      return createElement("div", { "data-testid": "intent-mail-mounted", className: "hu-module-layout" });
    },
  };
});
vi.mock("@huhu/plugin-homecli/ui", async () => {
  await delayed.homecli.promise;
  const { createElement, useEffect } = await import("react");
  const { onWorkbenchCommand } = await import("../../../plugins/homecli/src/ui/workbench-command.js");
  return {
    HomecliModule() {
      useEffect(() => onWorkbenchCommand((command) => delayed.received.push("homecli:" + command)), []);
      return createElement("div", { "data-testid": "intent-homecli-mounted", className: "hu-module-layout" });
    },
  };
});

test("active commands while their renderer is loading keep the sidebar and deliver once", async () => {
  const ui = createUiStore({ activeModule: "mail", openTabs: ["home", "mail"], sidebarCollapsed: false });
  const registry = new BuiltinUiRegistry();
  for (const entry of builtinUiModules(registry, ui, null, () => true)) registry.registerBuiltin(entry);
  registry.setEnabledPlugins(["mail", "homecli"]);
  const run = (id: string) =>
    registry
      .getSnapshot()
      .commands.find((command) => command.id === id)!
      .run();
  const mail = vi.fn();
  await run("mail.search");
  expect(ui.getState().sidebarCollapsed).toBe(false);
  const stopMail = onMailSearchRequest(mail);
  expect(mail).toHaveBeenCalledOnce();
  stopMail();
  expect(ui.getState().openModule("homecli")).toBe(true);
  const homecli = vi.fn();
  await run("homecli.files");
  // HomeCLI's contribution intentionally fires its async bus without returning it.
  await Promise.resolve();
  expect(ui.getState().sidebarCollapsed).toBe(false);
  const stopHomecli = onWorkbenchCommand(homecli);
  expect(homecli).toHaveBeenCalledExactlyOnceWith("files");
  stopHomecli();
});

test("a confirmed failure permanently invalidates dependent intents past a stale list", () => {
  const registry = new BuiltinUiRegistry();
  const dependency = builtinUiModule(
    { ...builtinPluginMeta.homecli, id: "fixture-dependency" },
    {},
    async () => ({}),
    (value) => value,
  );
  const dependent = builtinUiModule(
    { ...builtinPluginMeta.homecli, id: "fixture-dependent", dependsOn: [dependency.id] },
    {},
    async () => ({}),
    (value) => value,
  );
  registry.registerBuiltin(dependency);
  registry.registerBuiltin(dependent);
  const ids = [dependency.id, dependent.id];
  registry.setEnabledPlugins(ids);
  const before = registry.captureIntent(dependent.id, () => true);
  expect(before()).toBe(true);
  registry.observePluginIntentState(dependency.id, "failed");
  const stale = registry.intentListFence();
  expect(before()).toBe(false);
  const blocked = registry.captureIntent(dependent.id, () => true);
  registry.setEnabledPlugins(ids);
  expect(blocked()).toBe(false);
  registry.observePluginIntentState(dependency.id, "disabled");
  registry.confirmFreshIntentList(stale, new Set(ids));
  expect(registry.captureIntent(dependent.id, () => true)()).toBe(false);
  registry.observePluginIntentState(dependency.id, "active");
  expect(registry.captureIntent(dependent.id, () => true)()).toBe(true);
  expect(before()).toBe(false);
  expect(blocked()).toBe(false);
});

test("real plugin events fence delayed mail and HomeCLI page intents before plugin list settles", async () => {
  const endpoint: EngineEndpoint = {
    baseUrl: "http://localhost:4691",
    vaultId: "intent-fixture",
    host: { kind: "desktop", token: "fixture-intent" },
  };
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
  // jsdom lacks the native title-bar dialog lifecycle.
  const prototype = HTMLDialogElement.prototype;
  const { showModal, close } = prototype;
  Object.assign(prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  onTestFinished(() => {
    Object.assign(prototype, { showModal, close });
  });
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(prefers-reduced-motion: reduce)" }),
  );
  vi.useFakeTimers();
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const advance = () => vi.advanceTimersByTimeAsync(25);
  const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  const status = (id: string, runtimeState = "active") => ({
    id,
    runtimeState,
    desiredEnabled: runtimeState === "active",
  });
  const active = [status("mail"), status("homecli")];
  const failed = [status("mail"), status("homecli", "inactive")];
  const lists: { signal: AbortSignal | null | undefined; received: boolean; respond(data: unknown): void }[] = [];
  const call = vi.spyOn(EngineClient.prototype, "call");
  vi.stubGlobal("fetch", (url: string, options?: RequestInit) => {
    const { pathname } = new URL(url);
    if (pathname === "/api/v1/capabilities") return Promise.resolve(new Response(JSON.stringify([])));
    const { capability } = JSON.parse(String(options?.body)) as { capability: string };
    if (capability === "plugins.list")
      return new Promise<Response>((resolve) => {
        const item = {
          signal: options?.signal,
          received: false,
          respond(data: unknown) {
            item.received = true;
            resolve(response(data));
          },
        };
        lists.push(item);
      });
    if (capability === "home.dashboard.get")
      return Promise.resolve(
        response({
          vaultId: endpoint.vaultId,
          board: defaultDashboardBoard(),
          writable: true,
          source: "stored",
        }),
      );
    if (capability === "vault.info") return Promise.resolve(response({ name: "意图测试库", readOnly: false }));
    if (capability === "settings.get") return Promise.resolve(response({}));
    return Promise.resolve(
      new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: capability } })),
    );
  });
  onTestFinished(async () => {
    delayed.mail.release();
    delayed.homecli.release();
    await act(() => root.unmount());
    await vi.dynamicImportSettled();
    container.remove();
    width.mockRestore();
    call.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  let seq = 0;
  const event = (id: string, state: "active" | "disabled" | "failed") =>
    act(async () => {
      sockets[0]!.onmessage?.({
        data: JSON.stringify({
          id: "intent-" + ++seq,
          type: "plugin.stateChanged",
          seq,
          vaultId: endpoint.vaultId,
          at: new Date().toISOString(),
          payload: { id, state },
        }),
      });
      await advance();
    });
  const respond = (item: (typeof lists)[number], data: unknown) =>
    act(async () => {
      item.respond(data);
      await advance();
    });
  const pending = () => lists.filter((item) => !item.received && !item.signal?.aborted);
  const run = async (title: string) => {
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="search-toggle"]')!.click();
      await advance();
    });
    expect(container.querySelector<HTMLDialogElement>('dialog[data-testid="palette-dialog"]')?.open).toBe(true);
    const command = [
      ...container.querySelectorAll<HTMLElement>('[data-testid="palette-item"][data-group="command"]'),
    ].find((element) => element.querySelector("strong")?.textContent === title);
    expect(command).toBeDefined();
    await act(async () => {
      command!.click();
      await advance();
    });
  };
  const releaseRenderer = (release: () => void) =>
    act(async () => {
      release();
      await vi.dynamicImportSettled();
      await advance();
    });

  await act(async () => {
    root.render(<DesktopWorkbenchApp endpoint={endpoint} state="ready" />);
  });
  await act(async () => {
    sockets[0]!.onopen?.();
    await advance();
  });
  expect(pending().length).toBeGreaterThan(0);
  await respond(pending()[0]!, active);

  await run("搜索已缓存邮件");
  expect(container.textContent).toContain("正在加载邮件");
  await event("mail", "disabled");
  // Keep the old active list visible and issue another command while blocked.
  await run("搜索已缓存邮件");
  await event("mail", "active");
  // The list can coalesce disable and enable into a single active result;
  // neither the accepted old request nor the one made while blocked may revive.
  await releaseRenderer(delayed.mail.release);
  expect(container.querySelector('[data-testid="intent-mail-mounted"]')).not.toBeNull();
  expect(delayed.received).toEqual([]);
  await run("搜索已缓存邮件");
  expect(delayed.received).toEqual(["mail"]);

  for (const item of pending()) await respond(item, active);
  await run("打开 Agent 工作区文件");
  expect(container.textContent).toContain("正在加载智能体");
  await event("homecli", "failed");
  const previousList = pending().at(-1)!;
  expect(previousList).toBeDefined();
  await respond(previousList, active);
  // The response that began before the event fence is not a proof that the
  // failed plugin is active. A later independent real list call is held here.
  const listCalls = call.mock.calls.filter(([capability]) => capability === "plugins.list");
  const proofIndex = listCalls.findLastIndex(([, , options]) => !options?.observeCursor);
  expect(proofIndex).toBeGreaterThanOrEqual(0);
  const freshProof = lists[proofIndex]!;
  expect(freshProof).toBeDefined();
  expect(freshProof).not.toBe(previousList);
  expect(freshProof.received).toBe(false);
  await releaseRenderer(delayed.homecli.release);
  expect(container.querySelector('[data-testid="intent-homecli-mounted"]')).not.toBeNull();
  expect(delayed.received).toEqual(["mail"]);
  await run("打开 Agent 工作区文件");
  expect(delayed.received).toEqual(["mail"]);
  await respond(freshProof, failed);
  await run("打开 Agent 工作区文件");
  expect(delayed.received).toEqual(["mail"]);
  await event("homecli", "active");
  await run("打开 Agent 工作区文件");
  expect(delayed.received).toEqual(["mail", "homecli:files"]);
});
