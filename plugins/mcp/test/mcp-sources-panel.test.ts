// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import type { McpCatalogView, McpSource, McpSourceDeletePreview, McpSourcesView } from "@huhu/contracts";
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

test.each(["complete", "cancel", "unmount"])("OAuth polling preserves a slow status read until %s", async (end) => {
  const attemptId = "fixture-attempt";
  const remote: McpSource = {
    ...source,
    configuration: { ...source.configuration, authentication: { kind: "oauth" } },
  };
  const slow = Promise.withResolvers<{ state: "complete" }>();
  const signals: AbortSignal[] = [];
  const cancel = vi.fn((_input: unknown) => ({ state: "cancelled" }));
  const panel = await mount(async (name, input, options?: { signal?: AbortSignal }) => {
    if (name === "mcp.sources.list") return { ...list, sources: [{ ...list.sources[0], source: remote }] };
    if (name === "mcp.oauth.begin")
      return { attemptId, authorizationUrl: "https://example.test/authorize", expiresAt: Date.now() + 60_000 };
    if (name === "mcp.oauth.cancel") return cancel(input);
    if (name === "mcp.oauth.status") {
      if (!options?.signal) throw new Error("missing status signal");
      signals.push(options.signal);
      if (cancel.mock.calls.length) return { state: "cancelled" };
      // A refetch can replace an in-flight read only after the first result has been cached.
      return signals.length === 1 ? { state: "exchanging" } : slow.promise;
    }
    return emptyCatalog;
  });
  await waitFor(() => expect(panel.textContent).toContain("目标来源"));
  await clickButton(panel, "目标来源");
  await clickButton(panel, "登录 OAuth");
  const dialog = panel.querySelector("dialog")!;
  expect(dialog.textContent).toContain("来源凭据保存在当前资料库中");
  expect(dialog.textContent).toContain("完整副本和桌面备份包含这些凭据，普通 Git 同步不包含");
  dialog.querySelector<HTMLInputElement>('input[name="account"]')!.value = "测试账号";
  // Exercise the actual poll callback without replacing jsdom's frame clock.
  const intervals = vi.spyOn(globalThis, "setInterval");
  const cleared = vi.spyOn(globalThis, "clearInterval");
  const polls = () =>
    intervals.mock.calls.flatMap(([callback, delay], index) => {
      const id = intervals.mock.results[index]!.value;
      return delay === 1000 && !cleared.mock.calls.some(([handle]) => handle === id) ? [callback] : [];
    });
  const tick = async () => {
    const active = polls();
    expect(active).toHaveLength(1);
    await act(async () => {
      active[0]!();
    });
  };
  await clickButton(dialog, "开始登录");
  await waitFor(() => expect(dialog.textContent).toContain("正在验证授权"));
  expect(signals).toHaveLength(1);
  await tick();
  expect(signals).toHaveLength(2);

  if (end === "complete") {
    await tick();
    await tick();
    expect(signals[1]?.aborted).toBe(false);
    expect(signals).toHaveLength(2);
    slow.resolve({ state: "complete" });
    await waitFor(() => expect(dialog.textContent).toContain("认证已完成"));
  } else if (end === "cancel") {
    await clickButton(dialog, "取消");
    await waitFor(() => expect(panel.querySelector("dialog")).toBeNull());
    expect(cancel).toHaveBeenCalledWith({ attemptId });
  } else {
    await act(async () => root?.unmount());
    root = undefined;
    expect(signals[1]?.aborted).toBe(true);
  }
  expect(polls()).toHaveLength(0);
  expect(cancel).toHaveBeenCalledTimes(end === "cancel" ? 1 : 0);
});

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
  expect(dialog.textContent).toContain("资料库凭据：有绑定，将移除");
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
    expect(dialog.textContent).toContain("资料库凭据：无绑定");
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
  });
  await waitFor(() => expect(document.activeElement).toBe(tabs[1]));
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
  });
  await waitFor(() => expect(document.activeElement).toBe(rows()[1]));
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

test("source editor keeps a composing name and focus through a live source readback; cancel never writes", async () => {
  const emitChange = sourceEvents();
  let current: McpSource = {
    ...source,
    configuration: {
      transport: "streamable-http",
      url: "https://example.test/mcp",
      headers: {},
      authentication: { kind: "none" },
    },
  };
  const call = vi.fn(async (name: string, input: unknown) => {
    if (name === "mcp.sources.list") {
      return {
        ...list,
        revision: current.revision,
        rejectedCount: 0,
        sources: [
          {
            ...list.sources[0],
            source: current,
            credential: { state: "unconfigured" },
            execution: null,
            exit: null,
          },
        ],
      };
    }
    if (name === "mcp.sources.update") {
      expect(input).toMatchObject({ sourceId: source.sourceId, expectedRevision: 10, displayName: "保存名称" });
      current = { ...current, revision: 11, displayName: "保存名称" };
      return { sourceId: source.sourceId };
    }
    if (name === "mcp.catalog.list") return emptyCatalog;
    if (name === "gateway.get") return { mcp: { enabled: false }, toolAccess: { state: "ready", revision: 1 } };
    if (name === "vault.info") return { readOnly: false };
    return [];
  });
  const panel = await mount(call, true, new ContributionRegistry());
  await clickButton(panel, "外部来源");
  await waitFor(() => expect(sourceSection(panel).textContent).toContain("目标来源"));
  await clickButton(sourceSection(panel), "目标来源");
  const detail = panel.querySelector<HTMLElement>('[data-testid="mcp-source-detail"]')!;
  const heading = detail.querySelector("h2")!;
  expect(document.activeElement).toBe(heading);
  await clickButton(detail, "编辑");
  const editor = panel.querySelector<HTMLDialogElement>("dialog[open]")!;
  const nameInput = editor.querySelector<HTMLInputElement>('input[name="displayName"]')!;
  const inputValue = (value: string) =>
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(nameInput, value);
  expect(nameInput.value).toBe("目标来源");
  await act(async () => {
    nameInput.focus();
    nameInput.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "临" }));
    inputValue("未保存候选");
    nameInput.dispatchEvent(
      new InputEvent("input", { bubbles: true, isComposing: true, inputType: "insertCompositionText" }),
    );
  });
  current = { ...current, revision: 10, displayName: "已读回名称" };
  await act(async () => emitChange("updated"));
  await waitFor(() => expect(heading.textContent).toBe("已读回名称"));
  expect(panel.querySelector('[data-testid="mcp-source-detail"]')).toBe(detail);
  expect(editor.querySelector('input[name="displayName"]')).toBe(nameInput);
  expect(nameInput.value).toBe("未保存候选");
  expect(document.activeElement).toBe(nameInput);
  expect(call.mock.calls.some(([name]) => name === "mcp.sources.update")).toBe(false);
  await act(async () => {
    nameInput.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "未保存候选" }));
  });
  await clickButton(editor, "取消");
  await waitFor(() => expect(panel.querySelector("dialog")).toBeNull());
  expect(call.mock.calls.some(([name]) => name === "mcp.sources.update")).toBe(false);

  await clickButton(detail, "编辑");
  const reopened = panel.querySelector<HTMLDialogElement>("dialog[open]")!;
  const savedName = reopened.querySelector<HTMLInputElement>('input[name="displayName"]')!;
  expect(savedName).not.toBe(nameInput);
  expect(savedName.value).toBe("已读回名称");
  expect(reopened.querySelector<HTMLInputElement>('input[name="namespace"]')?.readOnly).toBe(true);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(savedName, "保存名称");
    savedName.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clickButton(reopened, "保存配置");
  await waitFor(() => {
    expect(panel.querySelector("dialog")).toBeNull();
    expect(heading.textContent).toBe("保存名称");
  });
  expect(call.mock.calls.filter(([name]) => name === "mcp.sources.update")).toHaveLength(1);
  expect(call).toHaveBeenCalledWith(
    "mcp.sources.update",
    {
      sourceId: source.sourceId,
      expectedRevision: 10,
      displayName: "保存名称",
      configuration: {
        transport: "streamable-http",
        url: "https://example.test/mcp",
        headers: {},
        authentication: { kind: "none" },
      },
    },
    { write: true },
  );
});

test("read-only source workspace keeps inspection and export visible but disables actual source mutations", async () => {
  const local: McpSource = {
    ...source,
    configuration: { transport: "stdio", command: "fixture-command", args: [], environment: {} },
  };
  const remote: McpSource = { ...source, sourceId: "remote", namespace: "remote", displayName: "远端来源" };
  const call = vi.fn(async (name: string) => {
    if (name === "mcp.sources.list") {
      return {
        ...list,
        readOnly: true,
        credentialHostAvailable: false,
        rejectedCount: 1,
        sources: [
          {
            ...list.sources[0],
            source: local,
            approved: false,
            state: "approval-required",
            execution: {
              sourceRevision: 9,
              approved: false,
              configurationFingerprint: "current",
              authorizedFingerprint: "prior",
            },
            exit: null,
          },
          { ...list.sources[0], source: remote, execution: null, exit: null },
        ],
      };
    }
    return emptyCatalog;
  });
  const panel = await mount(call);
  const button = (within: ParentNode, text: string) => {
    const target = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
      (item) => item.textContent?.trim() === text,
    );
    expect(target, text).toBeDefined();
    return target!;
  };
  await waitFor(() => expect(sourceSection(panel).textContent).toContain("资料库以只读方式打开"));
  const section = sourceSection(panel);
  expect(section.textContent).toContain("已隔离 1 个无效来源");
  expect(button(section, "添加服务").disabled).toBe(true);
  expect(button(section, "导入 JSON").disabled).toBe(true);
  expect(button(section, "脱敏导出").disabled).toBe(false);
  await clickButton(section, "目标来源");
  const detail = panel.querySelector<HTMLElement>('[data-testid="mcp-source-detail"]')!;
  for (const label of ["编辑", "删除", "检查连接", "重新连接", "刷新目录", "停用来源", "核对命令并授权"]) {
    expect(button(detail, label).disabled, label).toBe(true);
  }
  expect(detail.textContent).toContain("已授权指纹prior");
  expect(detail.textContent).not.toContain("现有许可与当前修订或配置不匹配");
  expect(button(detail, "查看此来源的目录").disabled).toBe(false);

  await clickButton(section, "远端来源");
  expect(detail.querySelector("h2")?.textContent).toBe("远端来源");
  expect(button(detail, "绑定认证").disabled).toBe(true);
  expect(button(detail, "移除绑定").disabled).toBe(true);
  expect(detail.textContent).not.toContain("private-reference");
  expect(
    call.mock.calls.some(([name]) =>
      ["mcp.sources.delete", "mcp.sources.update", "mcp.credentials.put"].includes(name),
    ),
  ).toBe(false);
});
