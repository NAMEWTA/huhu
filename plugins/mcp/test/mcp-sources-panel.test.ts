// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import type { McpCatalogView, McpSourceDeletePreview, McpSourcesView } from "@huhu/contracts";
import { McpSection } from "../src/ui/McpSection.js";
import { StderrCapture } from "../src/engine/diagnostics.js";
import { ContributionRegistry, EngineClient, EngineProvider, EventStream } from "@huhu/workbench";
import { McpSourcesPanel } from "../src/ui/McpSourcesPanel.js";

const endpoint = {
  baseUrl: "http://127.0.0.1:1",
  host: { kind: "desktop" as const, token: "fixture" },
  vaultId: "vault-a",
};
const source = {
  sourceId: "target",
  revision: 9,
  displayName: "目标来源",
  namespace: "target",
  enabled: true,
  configuration: {
    transport: "streamable-http",
    url: "https://example.test/mcp",
    headers: {},
    authentication: { kind: "credential", reference: "private-reference", header: "Authorization" },
  },
} as const;
const list: McpSourcesView = {
  revision: 9,
  readOnly: false,
  credentialHostAvailable: true,
  sources: [
    {
      source,
      state: "ready",
      checkedAt: null,
      diagnostic: null,
      approved: true,
      credential: { state: "configured", account: "local-account" },
    },
  ],
};
const emptyCatalog: McpCatalogView = { catalogRevision: 0, policyRevision: 0, entries: [] };

let root: Root | undefined;
let removeDialogShim: (() => void) | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
  removeDialogShim?.();
  removeDialogShim = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(
  call: (name: string, input: unknown) => Promise<unknown>,
  builtinReady = true,
  registry?: ContributionRegistry,
) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom has dialog markup but lacks the native modal methods. Browser focus is exercised by the E2E spec.
  const prototype = HTMLDialogElement.prototype;
  if (typeof prototype.showModal !== "function") {
    Object.defineProperties(prototype, {
      showModal: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = true;
        },
      },
      close: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = false;
        },
      },
    });
    removeDialogShim = () => {
      Reflect.deleteProperty(prototype, "showModal");
      Reflect.deleteProperty(prototype, "close");
    };
  }
  vi.spyOn(EngineClient.prototype, "call").mockImplementation(call as EngineClient["call"]);
  if (!registry) vi.spyOn(EventStream.prototype, "start").mockImplementation(() => {});
  const element = document.body.appendChild(document.createElement("div"));
  const mounted = createRoot(element);
  root = mounted;
  await act(async () =>
    mounted.render(
      createElement(EngineProvider, {
        endpoint,
        children: registry
          ? createElement(McpSection, { registry, onNavigate: vi.fn() })
          : createElement(McpSourcesPanel, {
              page: "sources",
              onPage: vi.fn(),
              kind: "tool",
              service: "ready",
              builtin: {
                entries: builtinReady ? [] : undefined,
                catalogFailed: false,
                policy: undefined,
                restriction: undefined,
                onInspect: vi.fn(),
              },
            }),
      }),
    ),
  );
  return element;
}

async function waitFor(condition: () => void) {
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    condition();
  });
}

async function clickButton(container: ParentNode, label: string) {
  const button = [...container.querySelectorAll("button")].find((element) => element.textContent?.trim() === label);
  expect(button).toBeDefined();
  expect(button?.disabled).toBe(false);
  await act(async () => {
    button?.click();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });
}

const sourceSection = (panel: HTMLElement) =>
  [...panel.querySelectorAll("h2")].find((heading) => heading.textContent === "外部 MCP 服务")!.closest("section")!;

test("shows the table loading state while neither directory is available", async () => {
  const catalog = Promise.withResolvers<McpCatalogView>();
  const panel = await mount(async (name) => (name === "mcp.sources.list" ? list : catalog.promise), false);
  const table = panel.querySelector('table[aria-label="MCP 能力目录"]')!;
  expect(table.getAttribute("aria-busy")).toBe("true");
  expect(table.closest(".hu-data-table-frame")?.querySelector('[role="status"]')?.textContent).toBe("正在读取记录…");
  catalog.resolve(emptyCatalog);
  await waitFor(() => {
    expect(table.hasAttribute("aria-busy")).toBe(false);
    expect(panel.textContent).toContain("目录尚未完整读取");
  });
});

test("renders visible loading and empty states for sources", async () => {
  const response = Promise.withResolvers<McpSourcesView>();
  const catalog = Promise.withResolvers<McpCatalogView>();
  const panel = await mount(async (name) => (name === "mcp.sources.list" ? response.promise : catalog.promise));
  expect(sourceSection(panel).querySelector('[role="status"]')?.textContent).toBe("正在读取外部来源…");
  response.resolve({ ...list, sources: [] });
  await waitFor(() => expect(panel.textContent).toContain("还没有外部来源。添加服务或导入已有配置。"));
  const sourceList = panel.querySelector('[aria-label="外部 MCP 服务列表"]')!.closest("section")!;
  expect(sourceList.querySelector('[role="status"]')).toBeNull();
  const catalogTable = () => panel.querySelector('table[aria-label="MCP 能力目录"]')!;
  const summary = () => panel.querySelector('[data-testid="mcp-tools"] header [role="status"]')!.textContent;
  expect(catalogTable().hasAttribute("aria-busy")).toBe(false);
  expect(summary()).toContain("已读取部分");
  catalog.resolve(emptyCatalog);
  await waitFor(() => {
    expect(panel.textContent).toContain("来源尚无已发现的能力");
    expect(catalogTable().hasAttribute("aria-busy")).toBe(false);
    expect(summary()).toContain("全目录");
    expect(sourceSection(panel).querySelector('[role="status"]')).toBeNull();
  });
});

test("renders source list read failure as an alert", async () => {
  const panel = await mount(async (name) => {
    if (name === "mcp.sources.list") throw new Error("来源暂时无法读取");
    return emptyCatalog;
  });
  await waitFor(() => {
    const alert = sourceSection(panel).querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("无法读取外部 MCP 服务。来源暂时无法读取");
    expect(alert.querySelector("button")?.textContent).toBe("重试读取来源");
    expect(panel.querySelector('[data-testid="mcp-tools"] [role="alert"]')?.textContent).toContain(
      "无法读取外部 MCP 目录。",
    );
  });
});

test("shows scoped, redacted deletion effects and submits the previewed revisions", async () => {
  const response = Promise.withResolvers<McpSourceDeletePreview>();
  let deleted = false;
  const call = vi.fn(async (name: string, _input: unknown) => {
    if (name === "mcp.sources.list") return deleted ? { ...list, sources: [] } : list;
    if (name === "mcp.sources.deletePreview") return response.promise;
    if (name === "mcp.sources.delete") {
      deleted = true;
      return { sourceId: source.sourceId };
    }
    return emptyCatalog;
  });
  const panel = await mount(call);
  await waitFor(() => expect(panel.textContent).toContain("目标来源"));
  await clickButton(panel, "目标来源");
  await clickButton(panel, "删除");
  const dialog = panel.querySelector("dialog")!;
  expect(dialog.querySelector('[role="status"]')?.textContent).toBe("正在读取删除影响…");
  expect([...dialog.querySelectorAll("button")].find((button) => button.textContent === "确认删除")?.disabled).toBe(
    true,
  );
  response.resolve({
    policyRevision: 7,
    entries: [{ kind: "tool", publicKey: "target__echo" }],
    hasExecutionApproval: false,
    clearsLocalCredential: true,
  });
  await waitFor(() => expect(dialog.textContent).toContain("将撤下 1 项开放路由"));
  expect(dialog.querySelector("ul")?.textContent).toContain("target__echo");
  expect(dialog.textContent).toContain("本机执行许可：无绑定");
  expect(dialog.textContent).toContain("本机凭据：有绑定，将移除");
  expect(dialog.textContent).not.toMatch(/private-reference|local-account|Authorization/);
  expect(call).toHaveBeenCalledWith(
    "mcp.sources.deletePreview",
    { sourceId: source.sourceId, expectedRevision: 9 },
    expect.any(Object),
  );
  await clickButton(dialog, "确认删除");
  expect(call).toHaveBeenCalledWith(
    "mcp.sources.delete",
    { sourceId: source.sourceId, expectedRevision: 9, expectedPolicyRevision: 7 },
    { write: true },
  );
  await waitFor(() => expect(panel.querySelector("dialog")).toBeNull());
});

test.each(["empty", "error"])("renders %s deletion effects", async (state) => {
  const panel = await mount(async (name) => {
    if (name === "mcp.sources.list") return list;
    if (name === "mcp.sources.deletePreview") {
      if (state === "error") throw new Error("来源已变化");
      return { policyRevision: 0, entries: [], hasExecutionApproval: false, clearsLocalCredential: false };
    }
    return emptyCatalog;
  });
  await waitFor(() => expect(panel.textContent).toContain("目标来源"));
  await clickButton(panel, "目标来源");
  await clickButton(panel, "删除");
  const dialog = panel.querySelector("dialog")!;
  if (state === "error") {
    await waitFor(() => expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("来源已变化"));
    expect([...dialog.querySelectorAll("button")].find((button) => button.textContent === "确认删除")?.disabled).toBe(
      true,
    );
  } else {
    await waitFor(() => expect(dialog.textContent).toContain("没有开放路由"));
    expect(dialog.textContent).toContain("本机凭据：无绑定");
  }
});

function sourceEvents() {
  let socket!: WebSocket;
  vi.stubGlobal(
    "WebSocket",
    class {
      constructor() {
        socket = this as unknown as WebSocket;
      }
      close() {}
    },
  );
  vi.spyOn(EngineClient.prototype, "capabilities").mockResolvedValue([]);
  return (op: string) =>
    socket.onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({
          type: "entity.changed",
          seq: 1,
          vaultId: endpoint.vaultId,
          payload: { kind: "mcp-source", id: source.sourceId, op },
        }),
      }),
    );
}

test.each(["updated", "deleted", "revision", "fingerprint", "approval"])(
  "drops a pending approval preview after %s even before opening the dialog",
  async (change) => {
    const emitChange = sourceEvents();
    const initial = {
      ...source,
      configuration: { transport: "stdio", command: "node", args: ["fixture.js"], environment: {} },
    };
    const execution = {
      sourceRevision: source.revision,
      approved: false,
      configurationFingerprint: "original",
      authorizedFingerprint: null,
    };
    const preview = Promise.withResolvers<unknown>();
    const row = { ...list.sources[0], source: initial, approved: false, execution };
    let changed = false;
    const call = vi.fn(async (name: string) => {
      if (name === "mcp.sources.list") {
        const latest = {
          ...row,
          source: { ...initial, revision: change === "revision" ? 10 : 9 },
          approved: change === "approval",
          execution: {
            ...execution,
            sourceRevision: change === "revision" ? 10 : 9,
            approved: change === "approval",
            configurationFingerprint: change === "fingerprint" ? "changed" : "original",
          },
        };
        return { ...list, rejectedCount: 1, sources: !changed ? [row] : change === "deleted" ? [] : [latest] };
      }
      if (name === "mcp.executionApproval.preview") return preview.promise;
      if (name === "mcp.catalog.list") return emptyCatalog;
      if (name === "gateway.get") return { mcp: { enabled: false }, toolAccess: { state: "ready", revision: 1 } };
      if (name === "vault.info") return { readOnly: false };
      return [];
    });
    const panel = await mount(call, true, new ContributionRegistry());
    await clickButton(panel, "外部来源");
    await waitFor(() => expect(panel.textContent).toContain("目标来源"));
    await clickButton(panel, "目标来源");
    await clickButton(panel, "核对命令并授权");
    expect(call).toHaveBeenCalledWith(
      "mcp.executionApproval.preview",
      expect.objectContaining({ sourceId: source.sourceId }),
      expect.anything(),
    );
    changed = true;
    if (change === "updated" || change === "deleted") await act(async () => emitChange(change));
    await act(async () => preview.resolve({ ...execution, source: initial }));
    await waitFor(() => expect(panel.textContent).toContain("许可或来源已变化"));
    expect(document.querySelector("dialog")).toBeNull();
    expect(panel.textContent).toContain("已隔离 1 个无效来源");
  },
);

test("MCP tabs separate grant subjects, virtualize 160 tools and drop stale confirmation on a live source update", async () => {
  const registry = new ContributionRegistry();
  registry.setEnabledPlugins(["example"]);
  const release = registry.register({
    grantPanels: [
      {
        id: "example.hosts",
        plugin: "example",
        component: ({ tokens }) =>
          createElement("output", null, "可授权密钥 " + tokens?.map(({ name }) => name).join(",")),
      },
    ],
  });
  const emitChange = sourceEvents();
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(900);
  const writeText = vi.fn(async () => {});
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  let revision = 1;
  const current = () => ({
    ...source,
    revision,
    configuration: { transport: "stdio", command: "node", args: ["fixture.js"], environment: {} },
  });
  const execution = () => ({
    sourceRevision: revision,
    approved: false,
    configurationFingerprint: "配置-" + revision,
    authorizedFingerprint: "旧许可",
  });
  const capture = new StderrCapture();
  capture.append(Buffer.from("连接失败\nfixtureOnlyValue\n"));
  const { stderr } = capture.finish({ command: "node", args: ["--clientSecret=fixtureOnlyValue"] }, true);
  expect(stderr).toBe("连接失败\n[已脱敏]");
  const panel = await mount(
    async (name) => {
      switch (name) {
        case "mcp.sources.list":
          return {
            ...list,
            sources: [
              {
                ...list.sources[0],
                source: current(),
                approved: false,
                execution: execution(),
                exit: { code: 23, signal: null, error: null, stderr, truncated: true },
              },
            ],
          };
        case "mcp.executionApproval.preview":
          return { ...execution(), source: current() };
        case "mcp.catalog.list":
          return {
            ...emptyCatalog,
            entries: Array.from({ length: 160 }, (_, i) => ({
              sourceId: source.sourceId,
              kind: "tool",
              upstreamIdentity: "item_" + i,
              publicKey: "target__item_" + i,
              description: "fixture",
              selected: false,
            })),
          };
        case "access.keys.list":
          return [
            { purpose: "web", name: "不可授予" },
            { purpose: "web", name: "网页" },
            { id: "tool", purpose: "tool", name: "工具甲" },
          ];
        case "vault.info":
          return { readOnly: false };
        case "gateway.get":
          return { mcp: { enabled: false }, toolAccess: { state: "ready", revision: 1 } };
        case "capabilities.list":
          return [];
        default:
          return {};
      }
    },
    true,
    registry,
  );
  const tabs = Array.from(panel.querySelectorAll<HTMLButtonElement>('[aria-label="MCP 子页签"] [role="tab"]'));
  expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["服务与策略", "工具目录", "外部来源"]);
  await waitFor(() => {
    expect(panel.textContent).toContain("Web 密钥2");
    expect(panel.textContent).toContain("工具密钥1");
    expect(panel.querySelector("output")?.textContent).toEqual("可授权密钥 工具甲");
  });
  await act(async () => release());
  expect(panel.querySelector("output")).toBeNull();
  await act(async () => {
    tabs[0]!.focus();
    tabs[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(document.activeElement).toBe(tabs[1]);
  await act(async () => tabs[1]!.click());
  const rows = () => panel.querySelectorAll<HTMLElement>('[data-testid="cap-row"]');
  await waitFor(() => {
    expect(panel.querySelector('[aria-label="MCP 能力目录"]')?.getAttribute("aria-rowcount")).toBe("161");
    expect(rows().length).toBeGreaterThan(1);
    expect(rows().length).toBeLessThan(160);
  });
  await act(async () => {
    rows()[0]!.focus();
    rows()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 35));
  });
  expect(document.activeElement).toBe(rows()[1]);
  const search = panel.querySelector<HTMLInputElement>('input[aria-label="筛选能力"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "item_159");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(rows()).toHaveLength(1);
  expect(rows()[0]!.dataset["cap"]).toBe("target__item_159");
  await act(async () => tabs[0]!.click());
  expect(search.closest("[hidden]")).not.toBeNull();
  await act(async () => tabs[1]!.click());
  expect(search.isConnected && search.value).toBe("item_159");
  await clickButton(panel, "管理外部来源");
  expect(tabs[2]!.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement?.textContent).toBe("外部 MCP 服务");
  await clickButton(panel, "目标来源");
  expect(panel.textContent).toContain("当前配置指纹配置-1");
  expect(panel.textContent).toContain("已授权指纹旧许可");
  await clickButton(panel, "复制脱敏诊断");
  expect(panel.textContent).not.toContain("fixtureOnlyValue");
  expect(writeText).toHaveBeenCalledExactlyOnceWith(stderr);
  await clickButton(panel, "核对命令并授权");
  await waitFor(() => expect(document.querySelector("dialog")?.textContent).toContain("配置-1"));
  revision++;
  await act(async () => emitChange("updated"));
  await waitFor(() => {
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(panel.textContent).toContain("当前配置指纹配置-2");
    expect(panel.textContent).toContain("来源已更新，请重新核对后确认。");
  });
});
