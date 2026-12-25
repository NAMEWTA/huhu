// @vitest-environment jsdom
import { act } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsSchema, type CapabilityCatalogEntry } from "@huhu/contracts";
import {
  AppShell,
  createUiStore,
  ContributionRegistry,
  EngineClient,
  EngineProvider,
  type EngineEndpoint,
} from "@huhu/workbench";
import { McpModule } from "../src/ui/index.js";
import { createMcpContributions } from "../src/ui/contributions.js";

class Socket {
  static current: Socket;
  onmessage?: (message: { data: string }) => void;
  onclose?: () => void;
  onopen?: () => void;
  private seq = 0;
  constructor() {
    Socket.current = this;
  }
  send(type: string) {
    if (type !== "hello") this.seq++;
    this.onmessage?.({
      data: JSON.stringify({ type, seq: this.seq, epoch: "fixture-epoch", vaultId: displayVault, payload: {} }),
    });
  }
  close() {
    this.onclose?.();
  }
  get cursor() {
    return this.seq;
  }
}
let root: Root | undefined;
let host: HTMLDivElement;
let engine: EngineClient;
let ui: ReturnType<typeof createUiStore>;
let registry: ContributionRegistry;
let displayVault = "fixture-vault";
let revision: number;
let selected: boolean;
let permitted: boolean;
let denyOnSave: boolean;
let held: Promise<void> | undefined;
let release: (() => void) | undefined;
let writes: unknown[];
let afterBoundaryReads: string[];
const capability = (name: string, selected: boolean): CapabilityCatalogEntry => ({
  name,
  title: name,
  plugin: "notes",
  scope: "read",
  description: "ordinary public fixture",
  input: {},
  output: {},
  exposable: true,
  availability: "active",
  selected,
  exposed: selected,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  displayVault = "fixture-vault";
  revision = 1;
  selected = false;
  permitted = true;
  denyOnSave = false;
  held = undefined;
  release = undefined;
  writes = [];
  afterBoundaryReads = [];
  registry = new ContributionRegistry();
  registry.register(createMcpContributions(registry, McpModule));
  registry.register({
    modules: [
      { id: "home", plugin: "kernel", group: "primary", order: 1, icon: null, title: "Home", component: () => null },
    ],
  });
  registry.setEnabledPlugins(["mcp"]);
  ui = createUiStore({ activeModule: "mcp", openTabs: ["home", "mcp"] });
});
afterEach(async () => {
  release?.();
  await act(() => root?.unmount());
  root = undefined;
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const endpoint: EngineEndpoint = {
  baseUrl: "http://ordinary-mcp-fixture.test",
  vaultId: "fixture-vault",
  host: { kind: "desktop", token: "synthetic-fixture" },
};
function response(data: unknown, wrapped = true) {
  return new Response(JSON.stringify(wrapped ? { ok: true, data } : data), {
    headers: { "x-huhu-event-epoch": "fixture-epoch", "x-huhu-event-seq": String(Socket.current?.cursor ?? 0) },
  });
}
const fetchFixture: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  expect(url.origin).toBe(endpoint.baseUrl);
  if (url.pathname.endsWith("/capabilities")) {
    if (Socket.current?.cursor) {
      afterBoundaryReads.push("capabilities.discovered");
      await held;
    }
    return response(permitted ? ["gateway.policy.update", "gateway.get"].map((name) => ({ name })) : [], false);
  }
  expect(url.pathname).toBe("/api/v1/call");
  const request = JSON.parse(String(init?.body));
  const name = request.capability as string;
  if (Socket.current?.cursor && ["gateway.get", "capabilities.list", "vault.info"].includes(name)) {
    afterBoundaryReads.push(name);
    await held;
  }
  switch (name) {
    case "gateway.get":
      return response({
        mcp: { enabled: false },
        tokens: 0,
        toolAccess: { state: "ready", revision },
        canManageToolPolicy: permitted,
      });
    case "vault.info":
      return response({ name: "Fixture", readOnly: !permitted });
    case "host.status":
      return response({ mcpEnabled: false });
    case "access.keys.list":
      return response([]);
    case "capabilities.list":
      return response(permitted ? [capability("notes.list", selected), capability("notes.read", false)] : []);
    case "mcp.sources.list":
      return response({ revision: 0, readOnly: false, credentialHostAvailable: true, sources: [] });
    case "mcp.catalog.list":
      return response({ catalogRevision: 0, policyRevision: 0, entries: [] });
    case "settings.get":
      return response(SettingsSchema.parse({}));
    case "gateway.policy.preview":
      expect(request.input).toMatchObject({
        expectedRevision: revision,
        changes: [{ capability: "notes.list", exposed: true }],
      });
      return response({
        revision,
        catalogRevision: "fixture-catalog",
        targets: [{ capability: "notes.list", selected, exposed: true, scope: "read", risk: "normal" }],
      });
    case "gateway.policy.update":
      writes.push(request.input);
      expect(request.input).toMatchObject({
        expectedRevision: revision,
        changes: [{ capability: "notes.list", exposed: true }],
      });
      selected = true;
      revision++;
      if (denyOnSave) permitted = false;
      // Actual EngineClient/provider EventStream and AppShell receive the
      // owner's real boundary event; transport alone is a synthetic fixture.
      Socket.current.send("knowledge.policyChanged");
      return response({ revision, changed: true });
    default:
      return response([]);
  }
};
async function tick() {
  await act(async () => vi.advanceTimersByTimeAsync(40));
}
async function settle(check: () => void) {
  let failure: unknown;
  for (let n = 0; n < 10; n++) {
    await tick();
    try {
      check();
      return;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
async function mount(target: EngineEndpoint = endpoint) {
  displayVault = target.vaultId;
  engine = new EngineClient(target, fetchFixture);
  await act(() =>
    root!.render(
      <EngineProvider client={engine} commitBoundary={flushSync}>
        <AppShell registry={registry} ui={ui} vaultName="Fixture" engineState="ready" />
      </EngineProvider>,
    ),
  );
  await tick();
  await act(() => Socket.current.send("hello"));
  await tick();
}
const panel = () => host.querySelector<HTMLElement>('[data-testid="mcp-module"]');
const tab = (text: string) =>
  [...(panel()?.querySelectorAll<HTMLButtonElement>('[aria-label="MCP 子页签"] [role="tab"]') ?? [])].find(
    (x) => x.textContent?.trim() === text,
  );
const search = () => panel()?.querySelector<HTMLInputElement>('input[aria-label="筛选能力"]');
const toggle = () => panel()?.querySelector<HTMLButtonElement>('[role="switch"][aria-label="暴露 notes.list"]');
async function directory(query: string) {
  await settle(() => expect(tab("工具目录")).toBeDefined());
  await act(() => tab("工具目录")!.click());
  await settle(() => expect(search()).toBeTruthy());
  await act(() => {
    const input = search()!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await tick();
}
async function boundaryToggle() {
  await settle(() => expect(toggle()?.disabled).toBe(false));
  const old = panel();
  await act(() => toggle()!.click());
  await settle(() => {
    expect(panel()).not.toBe(old);
    expect(old?.isConnected).toBe(false);
  });
  return old;
}
test("真实Engine策略事件重挂MCP，原同显示会话的公开能力查看经新权威读回恢复，不重复工具写", async () => {
  await mount();
  await directory("notes.list");
  await boundaryToggle();
  await settle(() => {
    expect(tab("工具目录")?.getAttribute("aria-selected")).toBe("true");
    expect(search()?.value).toBe("notes.list");
    expect(toggle()?.getAttribute("aria-checked")).toBe("true");
    expect(toggle()?.disabled).toBe(false);
  });
  expect(writes).toHaveLength(1);
  expect(afterBoundaryReads).toEqual(
    expect.arrayContaining(["gateway.get", "vault.info", "capabilities.list", "capabilities.discovered"]),
  );
});
test("实际同一边界撤销编辑权或公开能力不可读，不恢复上一次目录筛选或自动写", async () => {
  await mount();
  await directory("notes.list");
  denyOnSave = true;
  await boundaryToggle();
  await settle(() => expect(tab("服务与策略")?.getAttribute("aria-selected")).toBe("true"));
  expect(search()?.value ?? "").not.toBe("notes.list");
  expect(writes).toHaveLength(1);
});
test("实际重挂恢复读取未结算时用户改选外部来源，旧回读不能替他改回目录", async () => {
  await mount();
  await directory("notes.list");
  held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await boundaryToggle();
  await act(() => tab("外部来源")!.click());
  release!();
  held = undefined;
  await settle(() => expect(tab("外部来源")?.getAttribute("aria-selected")).toBe("true"));
  await tick();
  expect(tab("外部来源")?.getAttribute("aria-selected")).toBe("true");
  expect(writes).toHaveLength(1);
});
test("普通策略边界只恢复公开目录视图，不恢复任意筛选文本", async () => {
  await mount();
  await directory("synthetic private search text");
  const old = panel();
  await act(() => Socket.current.send("knowledge.policyChanged"));
  await settle(() => {
    expect(old?.isConnected).toBe(false);
    expect(tab("工具目录")?.getAttribute("aria-selected")).toBe("true");
    expect(search()?.value).toBe("");
  });
  expect(writes).toHaveLength(0);
});
test("等待普通视图回读时实际切换新Engine和新Vault，旧会话意图不会恢复到新会话", async () => {
  await mount();
  await directory("notes.list");
  held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await boundaryToggle();
  const previousEngine = engine;
  await mount({ ...endpoint, vaultId: "fixture-vault-other" });
  release!();
  held = undefined;
  expect(engine).not.toBe(previousEngine);
  await settle(() => expect(tab("服务与策略")?.getAttribute("aria-selected")).toBe("true"));
  expect(search()?.value ?? "").not.toBe("notes.list");
  expect(writes).toHaveLength(1);
});
