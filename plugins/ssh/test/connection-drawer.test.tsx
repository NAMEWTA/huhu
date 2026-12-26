// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TransferLocation } from "../src/shared/transfers.js";
import type { ConnectionStatus } from "../src/shared/trust.js";
import { ConnectionProgress, connectionCancelled } from "../src/ui/ConnectionProgress.js";
import { ConnectionWorkspace, type ResumeSession } from "../src/ui/ConnectionWorkspace.js";
import type { Host } from "../src/ui/host-record.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const hostState = vi.hoisted(() => ({ desktop: true }));
const call = vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => ({}));
const engine = {
  call,
  vaultId: "vault",
  endpoint: { baseUrl: "http://127.0.0.1:1", vaultId: "vault", host: { kind: "desktop" as const, token: "token" } },
};
const data = new Map<string, unknown>();
const queries = { invalidateQueries: async () => undefined, setQueryData: () => undefined };
vi.mock("@huhu/workbench", async (original) => ({
  terminalToken: (await original<typeof import("@huhu/workbench")>()).terminalToken,
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
  useEngine: () =>
    hostState.desktop
      ? engine
      : {
          ...engine,
          endpoint: {
            ...engine.endpoint,
            host: { kind: "browser", sessionId: "session", draftScopeId: "scope", generation: "generation" },
          },
        },
  useEngineEvents: () => undefined,
  useQueryClient: () => queries,
  queryKey: (...parts: unknown[]) => parts,
  refreshCapabilityRead: async () => undefined,
  useCapability: (name: string) => ({
    data: data.get(name),
    isPending: !data.has(name),
    isError: false,
    error: null,
    refetch: async () => ({}),
  }),
  host: () => (hostState.desktop ? {} : undefined),
}));
// 终端、文件、监控、传输各有自己的单测；这里只核对抽屉如何挂载并传入它们。
vi.mock("../src/ui/FileWorkspace.js", async () => {
  const { createElement, useEffect } = await import("react");
  return {
    AttachedFiles: function AttachedFiles({
      shellId,
      followDirectory,
      compact,
      onSession,
    }: {
      shellId?: string | null;
      followDirectory?: boolean;
      compact?: boolean;
      onSession(session: unknown): void;
    }) {
      useEffect(() => {
        onSession({ state: "ready", connectionId: "connection", fileSessionId: "files" });
      }, [onSession]);
      return createElement("div", {
        "data-testid": "attached-files",
        "data-shell-id": shellId ?? "",
        "data-follow": String(Boolean(followDirectory)),
        "data-compact": String(Boolean(compact)),
      });
    },
  };
});
vi.mock("../src/ui/MonitorSidebar.js", async () => {
  const { createElement } = await import("react");
  return {
    MonitorSidebar: (props: { shellId: string; dock?: string; onClose?: () => void }) =>
      createElement("div", {
        "data-testid": "monitor",
        "data-shell-id": props.shellId,
        "data-dock": props.dock ?? "",
        "data-closable": String(Boolean(props.onClose)),
      }),
  };
});
vi.mock("../src/ui/TransferCenter.js", async () => {
  const { createElement } = await import("react");
  return {
    TransferCenter: (props: { onOrigin(location: unknown): void }) =>
      createElement(
        "button",
        {
          type: "button",
          "data-testid": "transfers",
          onClick: () => props.onOrigin({ fileSessionId: "origin-session", transferPath: "/srv/a.bin" }),
        },
        "返回原文件会话",
      ),
  };
});
vi.mock("../src/ui/SshTerminalWindow.js", async () => {
  const { createElement } = await import("react");
  return {
    MovableSshTerminal: ({ toolbar }: { toolbar: (move: ReactNode) => ReactNode }) =>
      createElement(
        "div",
        { "data-testid": "terminal-stub" },
        toolbar(null),
        createElement("input", { "data-testid": "terminal-test-input" }),
      ),
  };
});
vi.mock("../src/ui/TerminalRecordings.js", () => ({ RecordTerminal: () => null }));
vi.mock("../src/ui/HostSidebar.js", async (original) => ({
  ...(await original<typeof import("../src/ui/HostSidebar.js")>()),
  ActionMenu: () => null,
}));
vi.mock("../src/ui/HostOverview.js", () => ({ resolveRoute: () => ({ chain: [], error: "" }) }));
vi.mock("../src/ui/HostKeyDialog.js", () => ({
  hostEndpoint: (host: { host: string; port: number }) => `${host.host}:${host.port}`,
}));

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
      this.querySelector("button")?.focus();
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  call.mockClear();
  hostState.desktop = true;
  data.clear();
  data.set("ssh.shells.list", [
    { id: "shell-1", name: "终端 1", state: "running" },
    { id: "shell-2", name: "终端 2", state: "running" },
  ]);
  data.set("ssh.forwarding.runs.list", []);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const host = { id: "host", name: "ubuntu26", user: "wta", host: "ubuntu26", port: 22 } as Host;
const connected = { state: "connected", connectionId: "connection", attemptId: "attempt" } as ConnectionStatus;

async function render(
  overrides: {
    status?: ConnectionStatus;
    resume?: ResumeSession;
    onTransferOrigin?: (location: TransferLocation) => void;
  } = {},
) {
  await act(async () => {
    root.render(
      <ConnectionWorkspace
        host={host}
        status={overrides.status ?? connected}
        active
        tunnels={<p data-testid="tunnels">隧道列表</p>}
        onDisconnect={() => {}}
        onReconnect={() => {}}
        workspaceShells={new Set()}
        onFiles={() => {}}
        onTransfers={() => {}}
        onTransferOrigin={overrides.onTransferOrigin ?? (() => {})}
        onExec={() => {}}
        overview={<p data-testid="overview">主机概况</p>}
        resume={overrides.resume}
        onEdit={() => {}}
      />,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return container.querySelector<HTMLElement>("aside[aria-label='SSH 面板']")!;
}
const tabs = (drawer: Element) => [
  ...drawer.querySelectorAll<HTMLElement>("[aria-label='右侧面板'] [role='tab'], [aria-label='右侧面板'] button"),
];
const tabName = (tab: Element) => tab.textContent?.trim();
const choose = (drawer: Element, label: string) =>
  act(async () =>
    tabs(drawer)
      .find((tab) => tabName(tab) === label)!
      .click(),
  );

test("S13 调宽、收起、重新并排不换文件和终端节点", async () => {
  const drawer = await render();
  const files = drawer.querySelector('[data-testid="attached-files"]');
  const terminal = container.querySelector('[data-testid="terminal-stub"]');
  const separator = () => drawer.querySelector<HTMLElement>('[role="separator"]')!;
  expect(separator().getAttribute("aria-controls")).toBe(drawer.id);
  expect(separator().getAttribute("aria-valuenow")).toBe("350");
  for (const [key, size] of [
    ["ArrowLeft", "366"],
    ["ArrowRight", "350"],
    ["Home", "220"],
    ["End", "560"],
  ] as const) {
    await act(() => void separator().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
    expect(separator().getAttribute("aria-valuenow")).toBe(size);
  }
  await act(() => drawer.querySelector<HTMLButtonElement>('[aria-label="收起面板"]')!.click());
  expect(drawer.hidden).toBe(true);
  await act(() => container.querySelector<HTMLButtonElement>('[aria-label="切换文件面板"]')!.click());
  expect(separator().getAttribute("aria-valuenow")).toBe("560");
  expect(drawer.querySelector('[data-testid="attached-files"]')).toBe(files);
  expect(container.querySelector('[data-testid="terminal-stub"]')).toBe(terminal);
  expect(call).not.toHaveBeenCalled();
});

test("仅剩文件会话时断开仍提示传输风险，取消后保留会话", async () => {
  const drawer = await render();
  const files = drawer.querySelector('[data-testid="attached-files"]');
  data.set("ssh.shells.list", []);
  await render();
  call.mockResolvedValueOnce([]);
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="断开连接"]')!.click());
  const dialog = container.querySelector<HTMLDialogElement>('[data-testid="ssh-end-session"][open]')!;
  expect(dialog.textContent).toContain("传输可能中断");
  await act(() => [...dialog.querySelectorAll("button")].find((button) => button.textContent === "继续使用")!.click());
  expect(drawer.querySelector('[data-testid="attached-files"]')).toBe(files);
  expect(call).toHaveBeenCalledTimes(1);
});

test("连接失败时直接展开脱敏日志，按资料库时间显示该跳阶段", async () => {
  const status: ConnectionStatus = {
    hostId: host.id,
    state: "failed",
    message: "认证失败",
    attemptId: "attempt-private",
    route: [
      {
        id: host.id,
        host: host.host,
        port: host.port,
        user: host.user,
        name: "private-hop",
        auth: "agent",
        stage: "failed",
        timeline: [{ at: "2026-12-16T11:09:01Z", stage: "failed" }],
      },
    ],
  };
  await act(() =>
    root.render(<ConnectionProgress host={host} hosts={[host]} status={status} pending={false} actions={null} />),
  );
  const log = container.querySelector(".ssh-connection-log")!;
  expect(log.textContent).toContain("12月16日 19:09:01");
  expect(log.textContent).toContain("第 1 跳 · 失败");
  expect(log.textContent).not.toMatch(/private|ubuntu26|wta|AM|PM/);
  const trigger = container.querySelector<HTMLButtonElement>("[aria-expanded]")!;
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await act(() => trigger.click());
  expect(log.closest("[hidden]")).not.toBeNull();
});

test("连接抽屉顶部按确认原型依次是文件、隧道、监控、传输四个页签", async () => {
  const drawer = await render();
  expect(tabs(drawer).map(tabName)).toEqual(["文件", "隧道", "监控", "传输"]);
  expect(drawer.querySelector("[data-panel='monitor']")).toBeNull();
  expect(drawer.querySelector("[data-panel='transfers']")).toBeNull();
});

test("文件页签把活动终端和目录跟随交给附属文件面板，使「终端与目录跟随」在已连接抽屉可用", async () => {
  const drawer = await render();
  const files = drawer.querySelector<HTMLElement>("[data-testid='attached-files']")!;
  expect(files.dataset["compact"]).toBe("true");
  expect(files.dataset["follow"]).toBe("true");
  expect(files.dataset["shellId"]).toBe("shell-2");
  // 点击另一个终端后，文件面板绑定到它。
  await act(async () =>
    container
      .querySelector<HTMLElement>("section[aria-label='终端 1']")!
      .dispatchEvent(new FocusEvent("focusin", { bubbles: true })),
  );
  expect(drawer.querySelector<HTMLElement>("[data-testid='attached-files']")?.dataset["shellId"]).toBe("shell-1");
});

test("监控页签挂载当前活动终端的紧凑监控，离开页签即卸载以释放采样会话", async () => {
  const drawer = await render();
  expect(drawer.querySelector("[data-testid='monitor']")).toBeNull();
  await choose(drawer, "监控");
  const monitor = drawer.querySelector<HTMLElement>("[data-testid='monitor']")!;
  expect(monitor.dataset["shellId"]).toBe("shell-2");
  expect(monitor.dataset["dock"]).toBe("");
  expect(monitor.dataset["closable"]).toBe("false");
  expect(drawer.querySelector("[data-panel='monitor']")?.hasAttribute("hidden")).toBe(false);
  await choose(drawer, "文件");
  expect(drawer.querySelector("[data-testid='monitor']")).toBeNull();
});

test("传输页签挂载传输中心，并通过 onTransferOrigin 回到原文件会话", async () => {
  const origin = vi.fn();
  const drawer = await render({ onTransferOrigin: origin });
  expect(drawer.querySelector("[data-testid='transfers']")).toBeNull();
  await choose(drawer, "传输");
  await act(async () => drawer.querySelector<HTMLElement>("[data-testid='transfers']")!.click());
  expect(origin).toHaveBeenCalledWith({ fileSessionId: "origin-session", transferPath: "/srv/a.bin" });
  // 文件页签底栏的传输中心入口仍在。
  await choose(drawer, "文件");
  expect(drawer.querySelector(".ssh-panel-footer")?.textContent).toContain("传输中心");
});

test("连接断开后监控页签给出说明而不是挂载采样", async () => {
  const drawer = await render({
    status: { state: "disconnected", connectionId: "connection", attemptId: "attempt" } as ConnectionStatus,
  });
  await choose(drawer, "监控");
  expect(drawer.querySelector("[data-testid='monitor']")).toBeNull();
  expect(drawer.querySelector("[data-panel='monitor']")?.textContent).toContain("连接已断开，监控已停用");
});

test("独立 Web 的传输页签说明浏览器传输在文件页签进行，不挂载必被拒绝的桌面传输队列", async () => {
  hostState.desktop = false;
  const drawer = await render();
  await choose(drawer, "传输");
  expect(drawer.querySelector("[data-testid='transfers']")).toBeNull();
  expect(drawer.querySelector("[data-panel='transfers']")?.textContent).toContain("浏览器文件传输");
  expect(drawer.querySelector("[data-panel='transfers']")?.textContent).toContain("「文件」页签");
  expect(drawer.querySelector(".ssh-panel-footer")?.querySelector("button")).toBeNull();
});

const escape = (target: Element) => {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

/** 窄窗口：抽屉默认收起，点「切换文件面板」后以模态覆盖层展开。 */
async function openNarrowDrawer() {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  await render();
  const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="切换文件面板"]')!;
  const drawer = container.querySelector<HTMLDialogElement>("dialog[data-variant='panel']")!;
  expect(drawer.open).toBe(false);
  await act(async () => toggle.click());
  expect(drawer.open).toBe(true);
  expect(drawer.dataset.side).toBe("right");
  return { drawer, toggle };
}

test("S13 从抽屉切到三个会话视图保留终端输入和文件节点，恢复时只接受当前连接的终端", async () => {
  const { drawer, toggle } = await openNarrowDrawer();
  const files = drawer.querySelector("[data-testid='attached-files']");
  expect(files).not.toBeNull();
  await act(async () => void drawer.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(document.activeElement).toBe(toggle);
  const input = container.querySelector<HTMLInputElement>("[data-testid='terminal-test-input']")!;
  input.value = "未发送的输入";
  const views = [...container.querySelectorAll<HTMLButtonElement>("[aria-label='会话视图'] [role='tab']")];
  expect(views.map(tabName)).toEqual(["Shell", "并排", "SFTP"]);
  for (const view of views) {
    await act(async () => view.click());
    expect(view.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector("[data-testid='attached-files']")).toBe(files);
    expect(container.querySelector("[data-testid='terminal-test-input']")).toBe(input);
    expect(input.value).toBe("未发送的输入");
    if (tabName(view) === "并排") {
      expect(drawer.open).toBe(true);
      await act(async () => void drawer.dispatchEvent(new Event("cancel", { cancelable: true })));
    }
  }
  await render({ resume: { connection: "old", view: "terminal", shellId: "shell-1" } });
  expect(container.querySelector(".ssh-terminal-grid")?.hasAttribute("hidden")).toBe(true);
  await render({ resume: { connection: "connection", view: "split", shellId: "shell-1" } });
  expect(container.querySelector(".ssh-terminal-grid")?.hasAttribute("hidden")).toBe(false);
  expect(container.querySelector("[data-focused='true']")?.getAttribute("data-session-id")).toBe("shell-1");
  expect(container.querySelector("[data-testid='attached-files']")).toBe(files);
  expect(files?.getAttribute("data-shell-id")).toBe("shell-1");
  expect(call).not.toHaveBeenCalled();
  await render({ status: { state: "disconnected", hostId: "host", attemptId: "attempt" } });
  expect(input.isConnected).toBe(false);
  expect(files?.isConnected).toBe(false);
});

test("窄窗抽屉：原生取消收起抽屉，焦点回到面板入口，文件会话保持挂载", async () => {
  const { drawer, toggle } = await openNarrowDrawer();
  const files = drawer.querySelector("[data-testid='attached-files']");
  expect(files).not.toBeNull();
  await act(async () => void drawer.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(drawer.open).toBe(false);
  expect(document.activeElement).toBe(toggle);
  await act(async () => toggle.click());
  expect(drawer.querySelector("[data-testid='attached-files']")).toBe(files);
});

test("窄窗抽屉：内部对话框的 cancel 不收起抽屉", async () => {
  const { drawer } = await openNarrowDrawer();
  const inner = document.createElement("dialog");
  drawer.append(inner);
  const event = new Event("cancel", { bubbles: true, cancelable: true });
  await act(async () => void inner.dispatchEvent(event));
  expect(drawer.open).toBe(true);
  expect(event.defaultPrevented).toBe(false);
  inner.remove();
});

test("最大化分栏：打开的菜单或对话框先响应 Esc，之后才取消最大化", async () => {
  await render();
  const maximize = container.querySelector<HTMLButtonElement>("button[aria-label='最大化 终端 2']")!;
  await act(async () => maximize.click());
  expect(container.querySelector("section[aria-label='终端 1']")?.hasAttribute("hidden")).toBe(true);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("open", "");
  container.append(dialog);
  await act(async () => void escape(container.querySelector("section[aria-label='终端 2']")!));
  expect(container.querySelector("section[aria-label='终端 1']")?.hasAttribute("hidden")).toBe(true);
  dialog.remove();
  await act(async () => void escape(container.querySelector("section[aria-label='终端 2']")!));
  expect(container.querySelector("section[aria-label='终端 1']")?.hasAttribute("hidden")).toBe(false);
});

test("主动取消连接显示「已取消」而不是连接失败；真正的失败仍是失败", () => {
  expect(
    connectionCancelled({
      state: "failed",
      message: "SSH 连接已取消",
      connectionId: "c",
      attemptId: "a",
    } as ConnectionStatus),
  ).toBe(true);
  expect(
    connectionCancelled({
      state: "failed",
      message: "认证失败",
      connectionId: "c",
      attemptId: "a",
    } as ConnectionStatus),
  ).toBe(false);
  expect(connectionCancelled({ state: "connected", connectionId: "c", attemptId: "a" } as ConnectionStatus)).toBe(
    false,
  );
});

test("右侧面板切换只淡化工具区域，终端保留原输入 DOM 和选区", async () => {
  const drawer = await render();
  const terminal = container.querySelector<HTMLInputElement>("[data-testid='terminal-test-input']")!;
  terminal.value = "输入保留";
  terminal.setSelectionRange(1, 3);
  const count = container.querySelectorAll("[data-testid='terminal-stub']").length;
  await choose(drawer, "隧道");
  await choose(drawer, "监控");
  await choose(drawer, "文件");
  expect(container.querySelector("[data-testid='terminal-test-input']")).toBe(terminal);
  expect(container.querySelectorAll("[data-testid='terminal-stub']")).toHaveLength(count);
  expect(terminal.closest(".hu-crossfade")).toBeNull();
  expect(terminal.value).toBe("输入保留");
  expect([terminal.selectionStart, terminal.selectionEnd]).toEqual([1, 3]);
});

test("停靠后同一 SSH 面板离开模态层，保持原文件控件、焦点和终端，缩窄后可再次打开", async () => {
  let measure: (() => void) | undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: () => void) {}
      observe(node: Element) {
        if (node.classList.contains("ssh-connection-workspace")) measure = this.callback;
      }
      disconnect() {}
      unobserve() {}
    },
  );
  const { drawer, toggle } = await openNarrowDrawer();
  const terminal = container.querySelector<HTMLInputElement>("[data-testid=terminal-test-input]")!;
  const panel = drawer.querySelector<HTMLElement>("aside[aria-label='SSH 面板']")!;
  const files = panel.querySelector<HTMLElement>("[data-testid=attached-files]")!;
  files.tabIndex = 0;
  files.focus();
  expect(document.activeElement).toBe(files);
  async function resize(width: number) {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    expect(measure).toBeDefined();
    await act(async () => {
      measure!();
    });
  }
  await resize(1500);
  expect(panel.closest("dialog, [inert], [hidden], [aria-hidden=true]")).toBeNull();
  expect(container.querySelector(".ssh-panel-dock aside")).toBe(panel);
  expect(document.activeElement).toBe(files);
  expect(container.querySelector("dialog[open]")).toBeNull();
  await resize(390);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);
  await act(async () => toggle.click());
  const modal = container.querySelector<HTMLDialogElement>("dialog[data-variant=panel][open]")!;
  expect(modal.querySelector("[data-testid=attached-files]")).toBe(files);
  expect(container.querySelector("[data-testid=terminal-test-input]")).toBe(terminal);
  await act(async () => void modal.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(document.activeElement).toBe(toggle);
  await resize(1500);
  terminal.focus();
  await resize(390);
  expect(document.activeElement).toBe(terminal);
  expect(call).not.toHaveBeenCalled();
});
