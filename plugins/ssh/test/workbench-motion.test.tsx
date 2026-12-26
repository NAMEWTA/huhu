// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CrossfadeSwitch, MotionProvider, SORTABLE_LONG_PRESS_MS } from "@huhu/ui";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { saveDevicePreferences } from "../src/ui/device-preferences.js";
import { FilesPanel } from "../src/ui/FilesPanel.js";
import { HostDirectory } from "../src/ui/HostDirectory.js";
import { HostImportDialog } from "../src/ui/HostImportDialog.js";
import { MonitorDashboard } from "../src/ui/MonitorDashboard.js";
import { ShortcutPanel } from "../src/ui/ShortcutPanel.js";
import { SshModule } from "../src/ui/SshModule.js";
import { TerminalActions } from "../src/ui/TerminalActions.js";
import { TerminalHighlightSettings } from "../src/ui/TerminalHighlightSettings.js";
import { WorkspaceLibrary } from "../src/ui/WorkspaceLibrary.js";
import { WorkspaceCanvas } from "../src/ui/WorkspaceCanvas.js";
import type { Host } from "../src/ui/host-record.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const fixtures = vi.hoisted(() => ({
  data: new Map<string, unknown>(),
  call: vi.fn(async (_cap: string, _input?: unknown): Promise<unknown> => ({ ok: true })),
}));
vi.mock("@huhu/workbench", async (original) => {
  const engine = {
    vaultId: "vault",
    endpoint: { baseUrl: "http://127.0.0.1", host: { kind: "desktop" as const, token: "fixture" } },
    call: fixtures.call,
  };
  const refetch = async () => undefined;
  const qc = { invalidateQueries: refetch };
  return {
    ...(await original<typeof import("@huhu/workbench")>()),
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    host: () => ({}),
    useEngine: () => engine,
    useEngineEvents: () => undefined,
    useQueryClient: () => qc,
    refreshCapabilityRead: refetch,
    useCapability: (name: string) => ({ data: fixtures.data.get(name), refetch }),
  };
});
vi.mock("../src/ui/FileWorkspace.js", async (original) => ({
  ...(await original<typeof import("../src/ui/FileWorkspace.js")>()),
  AttachedFiles: () => null,
}));
vi.mock("../src/ui/SshTerminalWindow.js", () => ({
  MovableSshTerminal: ({ toolbar }: { toolbar?(move: ReactNode): ReactNode }) => (
    <div data-testid="ssh-pty">{toolbar?.(null)}</div>
  ),
}));

const hosts: Host[] = ["a", "b"].map((id) => ({
  id,
  revision: id,
  name: id.toUpperCase(),
  host: id + ".test",
  user: "fixture",
  port: 22,
  tags: [],
  jumpHostIds: [],
  auth: { source: "ssh", kind: "agent" },
  authState: {},
  configured: true,
}));
const directory = {
  version: "v1",
  sort: "manual" as const,
  groups: [],
  hosts: hosts.map(({ id, host, name, port, user, tags }) => ({
    hostId: id,
    groupId: null,
    pinned: false,
    host,
    name,
    port,
    user,
    tags,
  })),
};
const noop = () => {};
const preferences = ["a", "b"].map((id) => ({
  id,
  pattern: id.toUpperCase(),
  mode: "literal" as const,
  enabled: true,
}));

function HighlightFixture({ change = noop }: { change?(next: typeof preferences): void }) {
  const [rules, setRules] = useState<typeof preferences>(preferences);
  return (
    <TerminalHighlightSettings
      label="高亮规则"
      rules={rules}
      change={(next) => {
        setRules(next as typeof preferences);
        change(next as typeof preferences);
      }}
    />
  );
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  fixtures.data.clear();
  fixtures.call.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  removeFakeAnimate();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const button = (label: string, within: ParentNode = container) =>
  [...within.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const click = (item: HTMLElement) => act(() => item.click());
async function render(node: ReactNode) {
  await act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
}
const order = () =>
  [...container.querySelectorAll<HTMLElement>("[data-sortable-id]")].map((item) => item.dataset["sortableId"]);
const handle = () => container.querySelector<HTMLButtonElement>('[data-sortable-id="a"] [data-sortable-handle]')!;

test("快捷文本与广播关闭时回焦，保留草稿并撤销上次预览", async () => {
  fixtures.data.set("ssh.shortcuts.list", { revision: "v1", shortcuts: [{ id: "a", name: "示例", text: "pwd" }] });
  await render(<TerminalActions targets={[]} onBroadcast={noop} />);
  const trigger = button("快捷文本与广播");
  await click(trigger);
  const panel = () => document.querySelector<HTMLElement>('[role="group"][aria-label="快捷文本与广播"]')!;
  await click(button("选择 示例", panel()));
  expect(panel().querySelector("pre")?.textContent).toBe("pwd");
  await act(
    () => void panel().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await click(trigger);
  expect(panel().querySelector("textarea")?.value).toBe("pwd");
  expect(panel().querySelector("pre")).toBeNull();
});

test("SSH 主机目录跨共享断点恢复桌面并保留已连接的终端", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)" ? media : Object.assign(new EventTarget(), { matches: false }),
  );
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", []);
  fixtures.data.set("ssh.shells.list", [{ id: "shell", name: "终端", state: "running", hostId: "a" }]);
  await render(<SshModule />);
  await click(button("连接"));
  fixtures.data.set("ssh.connections.status", [{ state: "connected", hostId: "a", connectionId: "connection" }]);
  await render(<SshModule />);
  const terminal = container.querySelector('[data-testid="ssh-pty"]');
  expect(terminal).not.toBeNull();
  await click(button("收起主机目录"));
  expect(container.querySelector(".ssh-sidebar")?.hasAttribute("hidden")).toBe(true);
  await click(button("展开主机目录"));
  expect(container.querySelector(".ssh-sidebar")?.hasAttribute("hidden")).toBe(false);
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
  const changeWidth = (narrow: boolean) =>
    act(() => {
      media.matches = narrow;
      media.dispatchEvent(new Event("change"));
    });
  await changeWidth(true);
  const trigger = button("主机目录");
  await click(trigger);
  const drawer = container.querySelector<HTMLDialogElement>('[data-testid="ssh-sidebar-drawer"]')!;
  expect(drawer.open).toBe(true);
  const selected = drawer.querySelector<HTMLButtonElement>('button[aria-current="true"]')!;
  expect(document.activeElement).toBe(selected);
  await click(selected);
  expect(drawer.open).toBe(false);
  expect(document.activeElement).toBe(trigger);
  await click(trigger);
  await changeWidth(false);
  expect(drawer.isConnected).toBe(false);
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
});

test("U10 已连接按终端恢复工作视图，隔离模板、外部终端及变更的目标", async () => {
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", [{ panes: [{ sessionId: "owned" }] }]);
  fixtures.data.set(
    "ssh.shells.list",
    ["first", "second", "owned", "external"].map((id) => ({
      id,
      name: id,
      state: "running",
      hostId: "a",
      ...(id === "external" && { source: "external" }),
    })),
  );
  const status = { state: "connected", hostId: "a", connectionId: "current", route: [hosts[0]] };
  fixtures.data.set("ssh.connections.status", [status]);
  await render(<SshModule />);
  const links = () => [...container.querySelectorAll<HTMLButtonElement>("nav[aria-label='已连接'] button")];
  expect(links().map((link) => link.dataset["sessionId"])).toEqual(["first", "second"]);
  await click(links()[0]!);
  const session = container.querySelector(".ssh-connection-workspace")!;
  const terminal = session.querySelector("[data-testid='ssh-pty']");
  expect(terminal).not.toBeNull();
  const bar = session.querySelector(".ssh-session-bar")!;
  expect([...bar.querySelectorAll('[role="tab"]')].map((item) => item.textContent?.trim())).toEqual([
    "Shell",
    "并排",
    "SFTP",
  ]);
  await click(button("SFTP", bar));
  await click(button("连接信息", bar));
  const info = document.querySelector('[role="group"][aria-label="连接信息"]')!;
  expect(info.textContent).toContain("fixture@a.test:22");
  await click(button("主机概况", info));
  expect(session.getAttribute("data-view")).toBe("overview");
  await render(<SshModule active={false} />);
  await render(<SshModule />);
  await click(links()[1]!);
  await click(button("Shell", session));
  await click(links()[0]!);
  expect(session.getAttribute("data-view")).toBe("files");
  expect(session.querySelector("[data-focused='true']")?.getAttribute("data-session-id")).toBe("first");
  expect(links().filter((link) => link.getAttribute("aria-current") === "true")).toEqual([links()[0]]);
  expect(links()[1]!.textContent).toContain("返回 Shell");
  await click(links()[1]!);
  expect(session.getAttribute("data-view")).toBe("terminal");
  expect(session.querySelector("[data-focused='true']")?.getAttribute("data-session-id")).toBe("second");
  expect(links().filter((link) => link.getAttribute("aria-current") === "true")).toEqual([links()[1]]);
  expect(session.querySelector("[data-testid='ssh-pty']")).toBe(terminal);
  expect(fixtures.call.mock.calls.filter(([name]) => name === "ssh.connect" || name === "ssh.shells.open")).toEqual([]);
  fixtures.data.set("ssh.hosts.list", [{ ...hosts[0], user: "changed" }]);
  await render(<SshModule />);
  expect(links()).toHaveLength(0);
  expect(container.textContent).toContain("已连接的目标与当前配置不同");
  expect(terminal?.isConnected).toBe(false);
});

test("U10 跳板首次核对显示当前跳，忽略其他尝试或已改地址的提示", async () => {
  const target = hosts[0]!;
  const server = hosts[1]!;
  fixtures.data.set("ssh.hosts.list", [target, server]);
  const prompt = {
    target,
    server,
    attemptId: "a1",
    promptId: "p1",
    hop: 0,
    keyType: "ed25519",
    fingerprint: "SHA256:fixture",
    recorded: [],
  };
  const status = {
    state: "waiting",
    hostId: target.id,
    attemptId: "a1",
    prompt,
    route: [{ ...server, stage: "trust", timeline: [] }],
  };
  fixtures.data.set("ssh.connections.status", [status]);
  await render(<SshModule />);
  const dialog = () => container.querySelector("[data-testid='hostkey-dialog']");
  expect(dialog()?.textContent).toContain("b.test:22");
  expect(dialog()?.textContent).toContain("SHA256:fixture");
  fixtures.data.set("ssh.connections.status", [{ ...status, attemptId: "a2" }]);
  await render(<SshModule />);
  expect(dialog()).toBeNull();
  fixtures.data.set("ssh.connections.status", [status]);
  fixtures.data.set("ssh.hosts.list", [{ ...target, host: "changed.test" }, server]);
  await render(<SshModule />);
  expect(dialog()).toBeNull();
  expect(fixtures.call.mock.calls.some(([name]) => name === "ssh.hostKey.decide")).toBe(false);
});

test("SSH 分栏关闭和主动断开核对运行中的终端，取消时保留原连接", async () => {
  const shell = { id: "shell", name: "终端", state: "running", hostId: "a" };
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", []);
  fixtures.data.set("ssh.shells.list", [shell]);
  await render(<SshModule />);
  await click(button("连接"));
  fixtures.data.set("ssh.connections.status", [{ state: "connected", hostId: "a", connectionId: "connection" }]);
  await render(<SshModule />);
  const terminal = container.querySelector('[data-testid="ssh-pty"]');
  const confirmation = () => container.querySelector<HTMLDialogElement>('[data-testid="ssh-end-session"][open]')!;
  fixtures.call.mockResolvedValueOnce([shell]);
  await act(async () => button("关闭 终端").click());
  expect(confirmation().textContent).toContain("关闭正在运行的终端？");
  expect(document.activeElement).toBe(button("继续使用", confirmation()));
  await click(button("继续使用", confirmation()));
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
  expect(fixtures.call.mock.calls.some(([name]) => name === "ssh.shells.close" || name === "ssh.disconnect")).toBe(
    false,
  );
  fixtures.call.mockResolvedValueOnce([shell]);
  await act(async () => button("断开连接").click());
  expect(confirmation().textContent).toContain("断开 SSH 连接？");
  await act(async () => button("断开并结束终端", confirmation()).click());
  expect(fixtures.call).toHaveBeenCalledWith(
    "ssh.disconnect",
    { hostId: "a", expected: { connection: "connection", ids: ["shell"] } },
    { write: true },
  );
  expect(fixtures.call.mock.calls.some(([name]) => name === "ssh.shells.close")).toBe(false);
});

test("U10 关闭标签只提交确认前的普通终端和连接代次，拒绝后保留标签", async () => {
  const shell = { id: "first", name: "Shell 1", state: "running", hostId: "a" };
  const shells = [shell, { ...shell, id: "template" }, { ...shell, id: "external", source: "external" }];
  const runs = [{ panes: [{ sessionId: "template" }] }];
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", runs);
  fixtures.data.set("ssh.shells.list", shells);
  fixtures.data.set("ssh.connections.status", [{ state: "connected", hostId: "a", connectionId: "original" }]);
  await render(<SshModule />);
  await click(container.querySelector<HTMLButtonElement>("nav[aria-label='已连接'] button")!);
  fixtures.call.mockResolvedValueOnce(shells).mockResolvedValueOnce(runs);
  await act(async () => button("关闭 A").click());
  const confirm = container.querySelector("dialog[open]")!;
  expect(confirm.textContent).toContain("结束 1 个运行中的终端");
  fixtures.data.set("ssh.shells.list", [...shells, { ...shell, id: "second" }]);
  await render(<SshModule />);
  fixtures.call.mockRejectedValueOnce(new Error("连接或运行中的终端已变化，请重新核对。"));
  await act(async () => button("关闭", confirm.querySelector(".hu-modal-footer")!).click());
  await vi.waitFor(() => expect(container.textContent).toContain("请重新核对"));
  expect(fixtures.call).toHaveBeenCalledWith(
    "ssh.disconnect",
    { hostId: "a", expected: { connection: "original", ids: ["first"] } },
    { write: true },
  );
  expect(fixtures.call.mock.calls.some(([name]) => name === "ssh.shells.close")).toBe(false);
  expect(container.querySelector('[data-close-tab="a"]')).not.toBeNull();
});

test("远端目录树保留唯一根节点，更多菜单同步切换目录与文件表的隐藏项", async () => {
  const key = "huhu.ssh.device-preferences.v1";
  const before = localStorage.getItem(key);
  const session = {
    fileSessionId: "a1111111-1111-4111-8111-111111111111",
    connectionId: "connection",
    hostId: "a",
    name: "A",
    host: "a.test",
    user: "fixture",
    port: 22,
    state: "ready",
  } as const;
  const roots = [
    { name: "home", type: "dir" },
    { name: ".hidden-dir", type: "dir" },
  ];
  const names = [
    { name: "visible.txt", type: "file" },
    { name: ".hidden.txt", type: "file" },
  ];
  const stats = { mode: "rwxr-xr-x", size: 0, mtime: 0 };
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(280);
  saveDevicePreferences({ showFileTree: true, showDotFiles: true });

  try {
    await fixtures.call.withImplementation(
      async (capability, input) => {
        if (capability !== "ssh.sftp.list") return { ok: true };
        if ((input as { path: string }).path === "/")
          return { path: "/", entries: roots.map((entry) => ({ ...entry, ...stats })) };
        return { path: "/home/test", entries: names.map((entry) => ({ ...entry, ...stats })) };
      },
      async () => {
        await render(<FilesPanel session={session} />);
        const tree = () => container.querySelector("file-tree-container")?.shadowRoot;
        const rootRows = () => tree()?.querySelectorAll<HTMLButtonElement>('[role="treeitem"][aria-label="根目录"]');
        const hiddenDir = () => tree()?.querySelector('[role="treeitem"][aria-label=".hidden-dir"]');
        await vi.waitFor(() => expect(rootRows()).toHaveLength(1));
        await click(rootRows()![0]!);
        await vi.waitFor(() => expect(hiddenDir()).not.toBeNull());
        expect(rootRows()).toHaveLength(1);
        expect(rootRows()![0]!.getAttribute("aria-expanded")).toBe("true");
        expect(button(".hidden.txt")).toBeDefined();

        const hiddenToggle = () =>
          [
            ...document.querySelectorAll<HTMLButtonElement>(
              '[role="menu"][aria-label="更多"] [role="menuitemcheckbox"]',
            ),
          ].find(({ textContent }) => textContent?.includes("显示隐藏文件"))!;
        await click(button("更多"));
        expect(hiddenToggle().getAttribute("aria-checked")).toBe("true");
        await act(async () => hiddenToggle().click());
        await vi.waitFor(() => expect(hiddenDir()).toBeNull());
        expect(button(".hidden.txt")).toBeUndefined();

        await click(button("更多"));
        expect(hiddenToggle().getAttribute("aria-checked")).toBe("false");
        await act(async () => hiddenToggle().click());
        await vi.waitFor(() => expect(hiddenDir()).not.toBeNull());
        expect(button(".hidden.txt")).toBeDefined();
        expect(rootRows()).toHaveLength(1);
        expect(
          fixtures.call.mock.calls.filter(([, input]) => (input as { path?: string } | undefined)?.path === "/"),
        ).toHaveLength(1);
      },
    );
  } finally {
    if (before === null) localStorage.removeItem(key);
    else localStorage.setItem(key, before);
  }
});

test("SSH 分栏的原生拖动句柄保留数据类型和交换目标", async () => {
  const onSwap = vi.fn();
  const onActive = vi.fn();
  await render(
    <WorkspaceCanvas
      layout={{ kind: "two" }}
      panes={hosts.map(({ id, name }) => ({ paneId: id, hostId: id, label: name, phase: "ready" }))}
      active="a"
      maximized={false}
      tabs="top"
      groupVerticalTabs={false}
      collapseVerticalGroups={false}
      connections={[]}
      layoutRevision="fixture"
      resizingDisabled={false}
      onActive={onActive}
      onSwap={onSwap}
      onResize={async () => undefined}
      render={(pane) => <span>{pane.label}</span>}
    />,
  );
  const handle = container.querySelector<HTMLButtonElement>('button[aria-label="拖动A分栏"]')!;
  const target = container.querySelector<HTMLElement>('[data-workspace-spot="b"]')!;
  const types: string[] = [];
  const setData = vi.fn((type: string) => types.push(type));
  const dataTransfer = { types, dropEffect: "none", effectAllowed: "none", setData };
  const drag = (element: HTMLElement, type: string) =>
    act(
      () =>
        void element.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer }),
        ),
    );

  expect(handle.draggable).toBe(true);
  drag(handle, "dragstart");
  expect(dataTransfer.effectAllowed).toBe("move");
  expect(setData).toHaveBeenCalledExactlyOnceWith("application/x-huhu-ssh-pane", "a");
  drag(target, "dragover");
  expect(dataTransfer.dropEffect).toBe("move");
  drag(target, "drop");
  drag(handle, "dragend");
  expect(onSwap).toHaveBeenCalledExactlyOnceWith("a", "b");
  expect(onActive).toHaveBeenLastCalledWith("a");
});

test.each(["full", "reduced"] as const)("切离保活的 SSH 时立即退出模态并保留终端与主机草稿（%s）", async (motion) => {
  const animations = installFakeAnimate();
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", []);
  fixtures.data.set("ssh.shells.list", [{ id: "shell", name: "终端", state: "running", hostId: "a" }]);
  const switchTo = (activeKey: string) =>
    act(async () =>
      root.render(
        <MotionProvider preference={motion}>
          <CrossfadeSwitch
            activeKey={activeKey}
            panes={[
              { key: "ssh", node: <SshModule active={activeKey === "ssh"} /> },
              { key: "other", node: <button type="button">新模块</button> },
            ]}
          />
        </MotionProvider>,
      ),
    );
  await switchTo("ssh");
  await click(button("连接"));
  fixtures.data.set("ssh.connections.status", [{ state: "connected", hostId: "a", connectionId: "connection" }]);
  await switchTo("ssh");
  const terminal = container.querySelector('[data-testid="ssh-pty"]');
  expect(terminal).not.toBeNull();
  const modal = () => container.querySelector<HTMLDialogElement>("dialog[open]");
  await click(button("传输中心"));
  expect(modal()?.textContent).toContain("传输中心");
  await switchTo("other");
  expect(container.querySelector('[data-pane="other"][data-layer="active"]')).not.toBeNull();
  expect(modal()).toBeNull();
  if (motion === "full")
    expect(
      animations.some(({ target, state }) => target.getAttribute("data-pane") === "ssh" && state === "running"),
    ).toBe(true);
  expect(terminal?.isConnected).toBe(true);
  await switchTo("ssh");
  expect(modal()?.textContent).toContain("传输中心");
  const transfer = modal()!;
  await click(button("完成", transfer));
  await act(async () => {
    for (const animation of animations) {
      if (animation.target === transfer && animation.state === "running") animation.finish();
    }
  });
  await vi.waitFor(() => expect(transfer.open).toBe(false));

  await click(button("新建主机"));
  const field = modal()!.querySelector<HTMLInputElement>('[name="name"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "未保存主机");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await switchTo("other");
  expect(modal()).toBeNull();
  await switchTo("ssh");
  expect(modal()?.querySelector<HTMLInputElement>('[name="name"]')?.value).toBe("未保存主机");
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
});

function layoutRows() {
  for (const item of container.querySelectorAll<HTMLElement>("[data-sortable-id]")) {
    item.getBoundingClientRect = () => {
      const top = 300 + [...item.parentElement!.children].indexOf(item) * 60;
      return new DOMRect(0, top, 200, 50);
    };
  }
}

function pointer(target: HTMLElement, type: string, clientY: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 20, clientY });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: "touch" },
    isPrimary: { value: true },
  });
  return act(() => {
    target.dispatchEvent(event);
  });
}

const lists: {
  name: string;
  mount(): Promise<void>;
  savedCapability?: string;
  ids?(input: unknown): readonly string[];
}[] = [
  {
    name: "主机目录",
    mount: () =>
      render(
        <HostDirectory
          directory={directory}
          hosts={hosts}
          statuses={new Map()}
          onOpen={noop}
          onConnect={noop}
          onFiles={noop}
          onWorkspace={noop}
          onChanged={async () => {}}
        />,
      ),
    savedCapability: "ssh.hosts.organize",
    ids: (input) => (input as { operation: { hostIds: string[] } }).operation.hostIds,
  },
  {
    name: "工作区面板",
    mount: () =>
      render(
        <WorkspaceLibrary
          shown
          onHosts={noop}
          onFiles={noop}
          connections={[]}
          seed={{ ids: ["a", "b"], temporary: false }}
        />,
      ),
  },
  {
    name: "监控面板",
    async mount() {
      fixtures.data.set("ssh.monitor.panels.list", [
        { id: "panel", name: "主机监控", revision: 1, interval: 10, retention: 0, hostIds: ["a", "b"] },
      ]);
      await render(
        <MonitorDashboard
          directory={directory}
          initialPanelId="panel"
          onNavigate={undefined}
          onBack={noop}
          onReview={noop}
        />,
      );
      await click(button("编辑面板"));
    },
  },
  {
    name: "快捷命令",
    mount: () => render(<ShortcutPanel />),
    savedCapability: "ssh.shortcuts.save",
    ids: (input) => (input as { shortcuts: { id: string }[] }).shortcuts.map(({ id }) => id),
  },
  { name: "高亮规则", mount: () => render(<HighlightFixture />) },
];

test.each(lists)(
  "$name 触屏长按拖动、方向键和下移按钮产生相同顺序，取消不提交",
  async ({ mount, savedCapability, ids }) => {
    vi.useFakeTimers();
    fixtures.data.set("ssh.hosts.directory", directory);
    fixtures.data.set("ssh.shortcuts.list", {
      revision: "v1",
      shortcuts: hosts.map(({ id, name }) => ({ id, name, text: name })),
    });
    async function reset() {
      await render(null);
      await mount();
      fixtures.call.mockClear();
      layoutRows();
      expect(order()).toEqual(["a", "b"]);
    }
    const result = () =>
      savedCapability
        ? fixtures.call.mock.calls.filter(([cap]) => cap === savedCapability).map(([, input]) => ids?.(input))
        : [order()];
    await reset();
    const grip = handle();
    await pointer(grip, "pointerdown", 325);
    await act(() => vi.advanceTimersByTime(SORTABLE_LONG_PRESS_MS - 1));
    expect(grip.closest("[data-sortable-id]")?.hasAttribute("data-sortable-lifted")).toBe(false);
    await act(() => vi.advanceTimersByTime(1));
    expect(grip.closest("[data-sortable-id]")?.hasAttribute("data-sortable-lifted")).toBe(true);
    await pointer(grip, "pointermove", 406);
    await act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await pointer(grip, "pointerup", 406);
    expect(result()).toEqual(savedCapability ? [] : [["a", "b"]]);

    await pointer(grip, "pointerdown", 325);
    await act(() => vi.advanceTimersByTime(SORTABLE_LONG_PRESS_MS));
    await pointer(grip, "pointermove", 406);
    await pointer(grip, "pointerup", 406);
    expect(result()).toEqual([["b", "a"]]);

    await reset();
    await act(() => {
      handle().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    });
    expect(result()).toEqual([["b", "a"]]);

    await reset();
    await click(container.querySelector<HTMLButtonElement>('[data-sortable-id="a"] [data-sortable-move="down"]')!);
    expect(result()).toEqual([["b", "a"]]);
  },
);

test("普通 HTTP 可以添加带 UUID v4 的高亮规则草稿", async () => {
  vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xff) });
  const change = vi.fn();
  await render(<HighlightFixture change={change} />);

  await click(button("添加高亮规则"));

  const id = "ffffffff-ffff-4fff-bfff-ffffffffffff";
  expect(change).toHaveBeenCalledExactlyOnceWith([...preferences, { id, pattern: "", mode: "literal", enabled: true }]);
  expect(order()).toEqual(["a", "b", id]);
  expect(fixtures.call).not.toHaveBeenCalled();
});

test("高亮规则的行尾入口要求确认，取消和 Esc 无写入", async () => {
  const change = vi.fn();
  await render(<HighlightFixture change={change} />);
  const row = container.querySelector<HTMLElement>('[data-sortable-id="a"]')!;
  const ask = async () => {
    await click(button("删除 A", row));
    const dialog = container.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.textContent).toContain("删除高亮规则「A」");
    expect(document.activeElement).toBe(button("取消", dialog));
    return dialog;
  };
  await click(button("取消", await ask()));
  await act(() => {
    (container.querySelector("dialog[open]") ?? row).dispatchEvent(
      new Event("cancel", { bubbles: true, cancelable: true }),
    );
  });
  expect(change).not.toHaveBeenCalled();
  const dialog = await ask();
  await act(() => {
    dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
  });
  expect(change).not.toHaveBeenCalled();
  await click(button("删除高亮规则", await ask()));
  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0]?.[0]).toEqual([preferences[1]]);
  expect(order()).toEqual(["b"]);
});

test("主机导入保留选中的文件并通过 StepFlow 往返，关闭不发确认写入", async () => {
  const close = vi.fn();
  fixtures.call.mockResolvedValueOnce({
    format: "openssh",
    filename: "config",
    token: "preview",
    issues: [],
    rows: [],
  });
  await render(<HostImportDialog open onClose={close} onResult={async () => {}} />);
  const currentStep = () => container.querySelector('[aria-current="step"]')?.textContent;
  expect(currentStep()).toContain("选择文件");
  const file = container.querySelector('input[type="file"]')!;
  Object.defineProperty(file, "files", { value: [new File(["Host fixture"], "config")] });
  await act(() => {
    file.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await click(button("预览文件"));
  await vi.waitFor(() => expect(currentStep()).toContain("核对并导入"));
  expect(fixtures.call).toHaveBeenCalledOnce();
  await click(button("返回选文件"));
  expect(currentStep()).toContain("选择文件");
  expect(container.querySelector('input[type="file"]')).toBe(file);
  await click(button("继续核对"));
  expect(currentStep()).toContain("核对并导入");
  await click(button("取消"));
  expect(close).toHaveBeenCalledOnce();
  expect(fixtures.call.mock.calls.map(([name]) => name)).toEqual(["ssh.hosts.import.preview"]);
});

test("主机目录命令保留分组待补齐请求，重试前后焦点回到同一入口", async () => {
  const [existing, imported] = hosts;
  fixtures.data.set("ssh.hosts.list", [existing]);
  fixtures.data.set("ssh.hosts.directory", directory);
  fixtures.call.mockResolvedValueOnce({
    format: "openssh",
    filename: "config",
    token: "preview",
    issues: [],
    rows: [{ index: 1, location: { kind: "line", index: 1 }, state: "ready", issues: [], profile: imported }],
  });
  fixtures.call.mockResolvedValueOnce({
    imported: [imported],
    groups: { state: "pending", message: "分组目录不可写" },
  });
  fixtures.call.mockResolvedValueOnce({ imported: [imported], groups: { state: "saved" } });
  await render(<SshModule />);

  const commands = [...container.querySelectorAll("button")].find((item) =>
    item.textContent?.trim().startsWith("命令"),
  )!;
  const dialog = () => container.querySelector<HTMLDialogElement>('[data-testid="ssh-import-dialog"][open]');
  commands.focus();
  await click(commands);
  await click(button("导入主机"));
  const file = dialog()!.querySelector('input[type="file"]')!;
  Object.defineProperty(file, "files", { value: [new File(["Host fixture"], "config")] });
  await act(() => {
    file.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => {
    button("预览文件", dialog()!).click();
    await vi.waitFor(() => expect(fixtures.call.mock.calls[0]?.[0]).toBe("ssh.hosts.import.preview"));
  });
  await act(async () => button("导入所选主机", dialog()!).click());
  expect(dialog()?.querySelector('[role="status"]')?.textContent).toContain("已保存 1 台主机，分组待补齐。");
  const dismiss = [...dialog()!.querySelectorAll("button")].find((item) => item.textContent?.trim() === "关闭")!;
  dismiss.focus();
  await click(dismiss);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(commands);

  await click(commands);
  await click(button("补齐导入分组"));
  expect(dialog()?.textContent).toContain("分组目录不可写");
  const retry = button("重试保存分组", dialog()!);
  retry.focus();
  await act(async () => retry.click());
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(commands);
  const confirmations = fixtures.call.mock.calls.filter(([name]) => name === "ssh.hosts.import.confirm");
  expect(confirmations).toHaveLength(2);
  expect(confirmations[1]?.[1]).toEqual(confirmations[0]?.[1]);
  expect(container.querySelector('[role="status"]')?.textContent).toContain("已导入 1 台主机。");
  await click(commands);
  expect(button("导入主机")).toBeDefined();
  expect(button("补齐导入分组")).toBeUndefined();
});

test("A23 SSH 已打开页签跨普通设置显示与回读保持原节点、选中与焦点", async () => {
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", []);
  fixtures.data.set("ssh.shells.list", [{ id: "existing-shell", name: "已有终端", state: "running", hostId: "a" }]);
  const status = { state: "connected", hostId: "a", connectionId: "existing-connection", route: [hosts[0]] };
  fixtures.data.set("ssh.connections.status", [status]);
  await render(<SshModule />);
  const link = container.querySelector<HTMLButtonElement>(
    'nav[aria-label="已连接"] [data-session-id="existing-shell"]',
  )!;
  expect(link).not.toBeNull();
  await click(link);
  const tab = container.querySelector<HTMLButtonElement>('[data-testid="ssh-session-tab"]')!;
  const terminal = container.querySelector('[data-testid="ssh-pty"]');
  expect(tab).not.toBeNull();
  expect(terminal).not.toBeNull();
  expect(tab.getAttribute("aria-selected")).toBe("true");
  expect(tab.getAttribute("data-strip-tab")).toBe("a");
  tab.focus();
  fixtures.data.set("ssh.connections.status", [{ ...status }]);
  await render(<SshModule />);
  expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBe(tab);
  expect(document.activeElement).toBe(tab);
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);

  await click(button("设置"));
  const setting = container.querySelector<HTMLElement>('[aria-label="SSH 设置"]')!;
  expect(setting.hidden).toBe(false);
  expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBe(tab);
  expect(tab.getAttribute("aria-selected")).toBe("false");
  expect(terminal?.isConnected).toBe(true);
  await click(button("会话日志", setting));
  expect(setting.dataset["section"]).toBe("logs");
  await click(button("返回会话", setting));
  expect(setting.hidden).toBe(true);
  expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBe(tab);
  expect(tab.getAttribute("aria-selected")).toBe("true");
  expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
  expect(
    fixtures.call.mock.calls.filter(([name]) =>
      ["ssh.connect", "ssh.disconnect", "ssh.shells.open", "ssh.shells.close"].includes(name),
    ),
  ).toEqual([]);
});

test("A23 SSH 远程命令对话框保留同一请求、取消状态与已打开终端，实际退出后可再次打开", async () => {
  fixtures.data.set("ssh.hosts.list", hosts);
  fixtures.data.set("ssh.workspace.runs.list", []);
  fixtures.data.set("ssh.shells.list", [{ id: "existing-shell", name: "已有终端", state: "running", hostId: "a" }]);
  fixtures.data.set("ssh.connections.status", [
    { state: "connected", hostId: "a", connectionId: "existing-connection", route: [hosts[0]] },
  ]);
  let finishExec!: (value: unknown) => void;
  const pending = new Promise<unknown>((resolve) => {
    finishExec = resolve;
  });
  await fixtures.call.withImplementation(
    async (name) => {
      if (name === "ssh.exec.run") return pending;
      if (name === "ssh.exec.cancel") return { requested: true };
      return { ok: true };
    },
    async () => {
      await render(<SshModule />);
      const link = container.querySelector<HTMLButtonElement>(
        'nav[aria-label="已连接"] [data-session-id="existing-shell"]',
      )!;
      expect(link).not.toBeNull();
      await click(link);
      const tab = container.querySelector('[data-testid="ssh-session-tab"]');
      const terminal = container.querySelector('[data-testid="ssh-pty"]');
      expect(tab).not.toBeNull();
      expect(terminal).not.toBeNull();
      const openExec = async () => {
        await click(button("会话操作"));
        await click(button("执行远程命令…", document));
        const dialog = container.querySelector<HTMLDialogElement>("dialog[open]")!;
        expect(dialog).not.toBeNull();
        expect(dialog.textContent).toContain("执行远程命令");
        return dialog;
      };
      const dialog = await openExec();
      const field = dialog.querySelector<HTMLInputElement>('input[aria-label="命令"]')!;
      expect(field.value).toBe("");
      await act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "echo fixture");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await click(button("运行", dialog));
      const requested = fixtures.call.mock.calls.find(([name]) => name === "ssh.exec.run");
      expect(requested?.[1]).toMatchObject({ hostId: "a", command: "echo fixture", timeoutSec: 60 });
      const execId = (requested?.[1] as { execId?: unknown } | undefined)?.execId;
      expect(typeof execId).toBe("string");
      expect(button("运行", dialog).disabled).toBe(true);
      await click(button("关闭", dialog));
      expect(dialog.open).toBe(true);
      expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBe(tab);
      expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
      await click(button("取消远程命令", dialog));
      expect(fixtures.call.mock.calls.filter(([name]) => name === "ssh.exec.cancel")).toHaveLength(1);
      expect(fixtures.call).toHaveBeenCalledWith("ssh.exec.cancel", { execId }, { write: true });
      expect(button("正在等待退出", dialog).disabled).toBe(true);
      await act(async () => {
        finishExec({
          execId,
          state: "unknown",
          reason: "cancel-unconfirmed",
          exitCode: null,
          exitSignal: null,
          stopRequested: "cancel",
          ms: 1,
          stdout: {
            fromCursor: 3,
            nextCursor: 9,
            endCursor: 9,
            skippedBytes: 3,
            truncated: true,
            text: "fixture-output",
          },
          stderr: {
            fromCursor: 0,
            nextCursor: 1,
            endCursor: 1,
            skippedBytes: 0,
            truncated: false,
            text: "fixture-error",
          },
        });
      });
      expect(dialog.textContent).toContain("已请求取消，远端退出状态未知");
      expect(dialog.textContent).toContain("标准输出已截断，跳过 3 字节。");
      expect(dialog.querySelector('[data-testid="exec-output"]')?.textContent).toBe("fixture-output");
      expect(dialog.querySelector('[data-testid="exec-stderr"]')?.textContent).toBe("fixture-error");
      await click(button("关闭", dialog));
      await vi.waitFor(() => expect(dialog.open).toBe(false));
      const reopened = await openExec();
      expect(reopened.querySelector<HTMLInputElement>('input[aria-label="命令"]')?.value).toBe("");
      expect(reopened.querySelector('[data-testid="exec-output"]')).toBeNull();
      expect(container.querySelector('[data-testid="ssh-session-tab"]')).toBe(tab);
      expect(container.querySelector('[data-testid="ssh-pty"]')).toBe(terminal);
      expect(fixtures.call.mock.calls.filter(([name]) => name === "ssh.exec.run")).toHaveLength(1);
      expect(
        fixtures.call.mock.calls.filter(([name]) =>
          ["ssh.connect", "ssh.disconnect", "ssh.shells.open", "ssh.shells.close"].includes(name),
        ),
      ).toEqual([]);
    },
  );
});

test("SSH 命令忽略文件会话名大小写，方向键定位，输入法确认不会误运行", async () => {
  fixtures.data.set("ssh.fileSessions.list", [
    { name: "Prod-A", fileSessionId: "first" },
    { name: "PROD-B", fileSessionId: "second" },
  ]);
  await render(<SshModule />);
  const commands = [...container.querySelectorAll("button")].find((item) =>
    item.textContent?.trim().startsWith("命令"),
  )!;
  await click(commands);
  const input = container.querySelector<HTMLInputElement>('input[aria-label="搜索命令或主机"]')!;
  const change = (value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const key = (name: string, isComposing = false) =>
    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key: name, isComposing, bubbles: true, cancelable: true }),
      );
    });
  input.focus();
  await change(" prod ");
  const rows = [...container.querySelectorAll<HTMLButtonElement>(".ssh-command-results button")];
  expect(rows.map((item) => item.textContent)).toEqual(["独立文件会话 · Prod-A", "独立文件会话 · PROD-B"]);
  await key("ArrowDown");
  expect(document.activeElement).toBe(rows[0]);
  await key("ArrowDown");
  expect(document.activeElement).toBe(rows[1]);
  await key("ArrowUp");
  expect(document.activeElement).toBe(rows[0]);
  await key("ArrowUp");
  expect(document.activeElement).toBe(input);
  await change("打开传输中心");
  await key("Enter", true);
  expect(input.isConnected).toBe(true);
  await key("Enter");
  expect(container.querySelector("dialog[open]")?.textContent).toContain("传输中心");
  expect(input.isConnected).toBe(false);
});
