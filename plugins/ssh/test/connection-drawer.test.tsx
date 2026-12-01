// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TransferLocation } from "../src/shared/transfers.js";
import type { ConnectionStatus } from "../src/shared/trust.js";
import { ConnectionWorkspace } from "../src/ui/ConnectionWorkspace.js";
import type { Host } from "../src/ui/host-record.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const call = vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => ({}));
const engine = { call, vaultId: "vault", endpoint: { baseUrl: "http://127.0.0.1:1", token: "token" } };
const data = new Map<string, unknown>();
const queries = { invalidateQueries: async () => undefined, setQueryData: () => undefined };
vi.mock("@huhu/workbench", () => ({
  useEngine: () => engine,
  useEngineEvents: () => undefined,
  useQueryClient: () => queries,
  queryKey: (...parts: unknown[]) => parts,
  useCapability: (name: string) => ({ data: data.get(name), isPending: !data.has(name), isError: false, error: null, refetch: async () => ({}) }),
  host: () => undefined,
}));
// 终端、文件、监控、传输各有自己的单测；这里只核对抽屉如何挂载并传入它们。
vi.mock("../src/ui/FileWorkspace.js", async () => {
  const { createElement } = await import("react");
  return {
    AttachedFiles: (props: { shellId?: string | null; followDirectory?: boolean; compact?: boolean }) =>
      createElement("div", { "data-testid": "attached-files", "data-shell-id": props.shellId ?? "", "data-follow": String(Boolean(props.followDirectory)), "data-compact": String(Boolean(props.compact)) }),
  };
});
vi.mock("../src/ui/MonitorSidebar.js", async () => {
  const { createElement } = await import("react");
  return {
    MonitorSidebar: (props: { shellId: string; dock?: string; onClose?: () => void }) =>
      createElement("div", { "data-testid": "monitor", "data-shell-id": props.shellId, "data-dock": props.dock ?? "", "data-closable": String(Boolean(props.onClose)) }),
  };
});
vi.mock("../src/ui/TransferCenter.js", async () => {
  const { createElement } = await import("react");
  return {
    TransferCenter: (props: { onOrigin(location: unknown): void }) =>
      createElement("button", { type: "button", "data-testid": "transfers", onClick: () => props.onOrigin({ fileSessionId: "origin-session", transferPath: "/srv/a.bin" }) }, "返回原文件会话"),
  };
});
vi.mock("../src/ui/SshTerminalWindow.js", async () => {
  const { createElement } = await import("react");
  return { MovableSshTerminal: () => createElement("div", { "data-testid": "terminal-stub" }) };
});
vi.mock("../src/ui/TerminalRecordings.js", () => ({ RecordTerminal: () => null }));
vi.mock("../src/ui/FileColumnResize.js", () => ({ FileColumnResize: () => null }));
vi.mock("../src/ui/HostSidebar.js", () => ({ ActionMenu: () => null }));
vi.mock("../src/ui/HostOverview.js", () => ({ resolveRoute: () => ({ chain: [], error: "" }) }));
vi.mock("../src/ui/HostKeyDialog.js", () => ({ hostEndpoint: (host: { host: string; port: number }) => `${host.host}:${host.port}` }));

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
  call.mockClear();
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
  vi.unstubAllGlobals();
});

const host = { id: "host", name: "ubuntu26", user: "wta", host: "ubuntu26", port: 22 } as Host;
const connected = { state: "connected", connectionId: "connection", attemptId: "attempt" } as ConnectionStatus;

async function render(overrides: { status?: ConnectionStatus; onTransferOrigin?: (location: TransferLocation) => void } = {}) {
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
        onOverview={() => {}}
        onEdit={() => {}}
      />,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return container.querySelector<HTMLElement>("aside[aria-label='SSH 面板']")!;
}
const tabs = (drawer: Element) => [...drawer.querySelectorAll<HTMLElement>("[aria-label='右侧面板'] [role='tab'], [aria-label='右侧面板'] button")];
const tabName = (tab: Element) => tab.textContent?.trim();
const choose = (drawer: Element, label: string) =>
  act(async () =>
    tabs(drawer)
      .find((tab) => tabName(tab) === label)!
      .click(),
  );

test("连接抽屉顶部按确认原型依次是文件、隧道、监控、传输四个页签", async () => {
  const drawer = await render();
  expect(tabs(drawer).map(tabName)).toEqual(["文件", "隧道", "监控", "传输"]);
  expect(drawer.querySelector("[data-panel='monitor']")?.hasAttribute("hidden")).toBe(true);
  expect(drawer.querySelector("[data-panel='transfers']")?.hasAttribute("hidden")).toBe(true);
});

test("文件页签把活动终端和目录跟随交给附属文件面板，使「终端与目录跟随」在已连接抽屉可用", async () => {
  const drawer = await render();
  const files = drawer.querySelector<HTMLElement>("[data-testid='attached-files']")!;
  expect(files.dataset["compact"]).toBe("true");
  expect(files.dataset["follow"]).toBe("true");
  expect(files.dataset["shellId"]).toBe("shell-2");
  // 点击另一个终端后，文件面板绑定到它。
  await act(async () => container.querySelector<HTMLElement>("section[aria-label='终端 1']")!.dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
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
  const drawer = await render({ status: { state: "disconnected", connectionId: "connection", attemptId: "attempt" } as ConnectionStatus });
  await choose(drawer, "监控");
  expect(drawer.querySelector("[data-testid='monitor']")).toBeNull();
  expect(drawer.querySelector("[data-panel='monitor']")?.textContent).toContain("连接已断开，监控已停用");
});
