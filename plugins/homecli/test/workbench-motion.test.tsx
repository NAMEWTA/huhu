// @vitest-environment jsdom
import postcss from "postcss";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useRef, useState, type ReactNode } from "react";
import { CrossfadeSwitch, MotionProvider, type MotionPreference } from "@huhu/ui";
import { type TerminalViewProps } from "@huhu/ui/terminal";
import { CapabilityError, createUiStore } from "@huhu/workbench";
import { BrowserNavigation, createBrowserNavigation } from "@huhu/workbench/web-location";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";
import { AssignSessionDialog } from "../src/ui/AssignSessionDialog.js";
import { AgentEnvironmentSettings } from "../src/ui/AgentEnvironmentSettings.js";
import { HcMachinesDialog } from "../src/ui/HcMachinesDialog.js";
import { SessionBrowser } from "../src/ui/SessionBrowser.js";
import { SpaceActionsMenu, type SpaceActions } from "../src/ui/SpaceActionsMenu.js";
import { closeDestination, closeWorkspace, pendingClose } from "../src/ui/workspace-close.js";
import type { WorkbenchAgent } from "../src/shared/workbench-agents.js";
import { LiveWorkspaceTerminal } from "../src/ui/LiveWorkspaceTerminal.js";
import { HomecliModule } from "../src/ui/HomecliModule.js";
import { LaunchMenu } from "../src/ui/LaunchMenu.js";
import { ScopedTerminal } from "../src/ui/ScopedTerminal.js";
import { emptyAgentSettings } from "../src/shared/settings.js";
import { rememberSpaceFocus, rememberSpaceSelection, readSpaceSelection } from "../src/ui/space-navigation.js";
import { TargetHistory } from "../src/ui/TargetHistory.js";
import { HistoryPanel, type HistoryMemory } from "../src/ui/history/HistoryPanel.js";
import { locatePane, paneCheckout, paneToolKey, resolveSavedFocus } from "../src/ui/pane-tools.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const fake = vi.hoisted(() => ({
  desktop: false,
  connectionGeneration: 1,
  data: new Map<string, unknown>(),
  fetching: new Set<string>(),
  historyCountReads: vi.fn<(input: unknown, enabled: boolean | undefined) => void>(),
  errors: new Map<string, Error>(),
  call: vi.fn(
    async (
      _capability: string,
      _input?: unknown,
      _options?: { signal?: AbortSignal; write?: boolean },
    ): Promise<unknown> => ({}),
  ),
  terminalView: vi.fn<(props: TerminalViewProps) => void>(),
  qc: {
    cancelQueries: vi.fn(async () => undefined),
    invalidateQueries: vi.fn(async () => undefined),
    getQueryData: vi.fn(),
    setQueryData: vi.fn(),
  },
  refetch: vi.fn(async () => undefined),
}));

vi.mock("@huhu/workbench", async (original) => {
  const actual = await original<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "fixture",
    get connectionGeneration() {
      return fake.connectionGeneration;
    },
    endpoint: {
      baseUrl: "http://127.0.0.1",
      vaultId: "fixture",
      host: {
        kind: "browser" as const,
        sessionId: "test-session",
        draftScopeId: "test-draft-scope",
        generation: "test-generation",
      },
    },
    call: fake.call,
  };
  return {
    ...actual,
    host: () => (fake.desktop ? {} : undefined),
    useEngine: () => engine,
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    useEngineEvents: () => undefined,
    useQueryClient: () => fake.qc,
    useHasCapability: (name: string) => fake.data.get(name) !== false,
    useCapability: (name: string, input?: { spaceId?: string; limit?: number }, options?: { enabled?: boolean }) => {
      if (name === "homecli.history.local.list" && input?.limit === 1) fake.historyCountReads(input, options?.enabled);
      const data = fake.data.get(`${name}:${input?.spaceId}`) ?? fake.data.get(name);
      const error = fake.errors.get(name);
      return {
        data,
        isFetching: fake.fetching.has(name),
        isSuccess: data !== undefined && !error,
        isError: !!error,
        error,
        refetch: fake.refetch,
      };
    },
  };
});
vi.mock("@huhu/ui/terminal", async (original) => ({
  ...(await original<typeof import("@huhu/ui/terminal")>()),
  TerminalView: (props: TerminalViewProps) => {
    fake.terminalView(props);
    return <div data-testid="homecli-pty" data-visible={props.visible} data-paused={props.paused} />;
  },
}));

let outer: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  localStorage.clear();
  fake.desktop = false;
  fake.connectionGeneration = 1;
  fake.data.clear();
  localStorage.clear();
  fake.fetching.clear();
  fake.historyCountReads.mockClear();
  fake.errors.clear();
  fake.call.mockReset();
  fake.call.mockImplementation(async (name) =>
    name === "homecli.history.local.list"
      ? fake.data.get(name)
      : name === "homecli.history.local.read"
        ? { messages: [], truncated: false }
        : {},
  );
  fake.terminalView.mockClear();
  fake.qc.getQueryData.mockReset();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  outer = document.body.appendChild(document.createElement("div"));
  root = createRoot(outer);
});
afterEach(async () => {
  await act(() => root.unmount());
  outer.remove();
  removeFakeAnimate();
  vi.unstubAllGlobals();
});

function stubNarrowNavigation() {
  const media = Object.assign(new EventTarget(), { media: "(max-width: 820px)", matches: true });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === media.media ? media : Object.assign(new EventTarget(), { media: query, matches: false }),
  );
  return media;
}

const mount = (node: ReactNode, preference: MotionPreference = "reduced") =>
  act(async () => root.render(<MotionProvider preference={preference}>{node}</MotionProvider>));
const button = (label: string) =>
  [...outer.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const toolTab = (label: string) =>
  [...outer.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="工作区工具"] [role="tab"]')].find(
    (item) => item.textContent?.trim() === label,
  )!;
const click = (node: HTMLElement) => act(async () => node.click());
const dialog = () => outer.querySelector<HTMLDialogElement>("dialog[open]")!;
const dismiss = async (kind: "escape" | "backdrop") => {
  const target = dialog();
  if (kind === "escape") {
    await act(async () => target.dispatchEvent(new Event("cancel", { cancelable: true })));
    return;
  }
  const point = (name: "pointerdown" | "pointerup") =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(name, { pointerId: 1, button: 0, bubbles: true, clientX: -10, clientY: -10 }),
      );
    });
  await point("pointerdown");
  expect(dialog()).toBe(target);
  await point("pointerup");
};
const fill = (node: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });
const chooseOption = (select: HTMLSelectElement, value: string) =>
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const space = {
  id: "local",
  name: "开发",
  root: "/work/example",
  machineId: "local",
  createdAt: "2026-01-01",
  revision: 1,
  colorSlot: 0,
  hidden: false,
};
const capability = (name: string) => fake.call.mock.calls.filter(([id]) => id === name);

test("已安装的默认智能体置顶并选中，手动切回普通终端后保持选择", async () => {
  const detected = [{ id: "claude", displayName: "Claude Code", installed: true }];
  const settings = { ...emptyAgentSettings(), defaultAgent: "claude" as const };
  await mount(
    <LaunchMenu
      trigger={null}
      machine="本机"
      space="开发"
      root="/work/example"
      destination={{ target: { kind: "tab" } }}
      detected={detected}
      settings={settings}
      onLaunch={() => {}}
      onClose={() => {}}
      onOpenSettings={() => {}}
    />,
  );
  const shortcuts = [...dialog().querySelectorAll<HTMLInputElement>('input[name="provider"]')];
  expect(shortcuts[0]?.value).toBe("claude");
  expect(shortcuts[0]?.checked).toBe(true);
  await click(shortcuts.find(({ value }) => value === "shell")!);
  expect(shortcuts.find(({ value }) => value === "shell")?.checked).toBe(true);
});

test("新建会话按原型排列程序，使用 HC 返回的可用模板", async () => {
  const launch = vi.fn();
  const render = (templates: { name: string; description: string; error?: string }[]) =>
    mount(
      <LaunchMenu
        trigger={null}
        machine="本机"
        space="开发"
        root="/work/example"
        destination={{ target: { kind: "tab" } }}
        templates={templates}
        detected={[
          { id: "codex", displayName: "Codex", installed: true },
          { id: "claude", displayName: "Claude Code", installed: false },
        ]}
        settings={emptyAgentSettings()}
        onLaunch={launch}
        onClose={() => undefined}
        onOpenSettings={() => undefined}
      />,
    );
  await render([]);
  expect(button("取消").classList.contains("hu-btn-ghost")).toBe(true);
  const choices = [...dialog().querySelectorAll<HTMLInputElement>('input[name="provider"]')];
  expect(choices.map(({ value }) => value)).toEqual(["codex", "shell", "template"]);
  expect(choices.find(({ value }) => value === "shell")?.checked).toBe(true);
  await click(choices.find(({ value }) => value === "template")!);
  expect(dialog().textContent).toContain("目标机没有可用的会话模板。");
  expect(button("启动会话").disabled).toBe(true);
  await render([{ name: "reviewer", description: "代码审查" }]);
  expect(dialog().querySelector<HTMLSelectElement>('select[name="template"]')?.value).toBe("reviewer");
  await click(button("启动会话"));
  expect(launch).toHaveBeenCalledExactlyOnceWith({
    target: { kind: "tab" },
    provider: "template",
    options: { template: "reviewer" },
  });
});

test("保存的焦点按会话定位移动后的唯一窗格，检出和进程分别隔离工具状态", () => {
  const pane = { kind: "leaf", id: "leaf", sessionId: "managed" } as const;
  const layout = { tabs: [{ id: "new-tab", pane }] };
  expect(resolveSavedFocus(layout, { tab: "old-tab", leaf: "leaf", sessionId: "managed" })).toEqual({
    tab: "new-tab",
    leaf: "leaf",
  });
  expect(resolveSavedFocus(layout, { tab: "new-tab", leaf: "leaf", sessionId: "replaced" })).toBeUndefined();
  expect(locatePane({ tabs: [...layout.tabs, { id: "duplicate", pane }] }, "managed")).toBeUndefined();

  const review = {
    root: "/work/review",
    branch: "review",
    head: "1234567",
    availability: "available",
    primary: false,
  } as const;
  expect(paneCheckout(space.root, "/work/review/src", [review])).toMatchObject({
    checkoutRoot: review.root,
    unavailable: false,
  });
  expect(paneCheckout(space.root, "/work/review-other", [review]).unavailable).toBe(true);
  expect(paneCheckout(space.root, "/work/review/src", [{ ...review, availability: "missing" }]).unavailable).toBe(true);
  const key = (leaf: string, generation: string, root?: string) =>
    paneToolKey("fixture", space, { leaf, sessionId: "managed", generation }, root);
  expect(
    new Set([key("leaf", "one"), key("other", "one"), key("leaf", "two"), key("leaf", "one", review.root)]).size,
  ).toBe(4);
});

test("在同一标签切换窗格会取消旧目录读取，并分别恢复文件树展开项和变更草稿", async () => {
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  const main = space.root;
  const review = "/work/review";
  const left = { kind: "leaf", id: "left", sessionId: "one" };
  const right = { kind: "leaf", id: "right", sessionId: "two" };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: {
      tabs: [
        {
          id: "mixed",
          pane: { kind: "split", id: "divider", axis: "columns", ratio: 0.5, first: left, second: right },
        },
      ],
    },
  });
  fake.data.set("homecli.sessions.list", [
    { id: "one", spaceId: space.id, name: "左终端", cwd: main, provider: "shell", terminalId: "t1", state: "running" },
    {
      id: "two",
      spaceId: space.id,
      name: "右终端",
      cwd: review,
      provider: "codex",
      terminalId: "t2",
      state: "running",
      waiting: { active: true, kind: "permission", msg: "待核对" },
    },
  ]);
  fake.data.set("homecli.sessions.live", {
    coreId: "fixture-core",
    spaces: [],
    agents: [
      {
        id: "agent-one",
        sessionId: "one",
        parentId: null,
        spaceId: space.id,
        title: "左栏终端的实时标题",
        address: "t1",
        cwd: main,
        provider: "shell",
        activity: "running",
      },
      {
        id: "agent-two",
        sessionId: "two",
        parentId: null,
        spaceId: space.id,
        title: "右栏终端的实时标题",
        address: "t2",
        cwd: review,
        provider: "codex",
        activity: "action",
      },
    ],
  });
  fake.data.set("homecli.workspaces.local.gitSummary", { branch: "main" });
  fake.data.set("homecli.workspaces.local.worktree.list", {
    worktrees: [
      { root: main, branch: "main", head: "1234567", availability: "available", primary: true },
      { root: review, branch: "review", head: "1234568", availability: "available", primary: false },
    ],
  });
  fake.data.set("homecli.workspaces.local.changes", {
    revision: "status",
    branch: "main",
    files: [{ path: "same.md", state: "M" }],
  });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
  let release!: (value: unknown) => void;
  let initial = true;
  const head = { id: "1".repeat(40), parents: ["2".repeat(40)], author: "A", at: "2026-12-01", subject: "右侧 HEAD" };
  const parent = { ...head, id: head.parents[0], parents: [], subject: "右侧前一提交" };
  fake.call.mockImplementation(async (name, value) => {
    if (name === "homecli.workspaces.local.gitHistory") {
      const { request, checkoutRoot } = value as { request: { kind: string; id?: string }; checkoutRoot?: string };
      if (checkoutRoot !== review) return {};
      if (request.kind === "history")
        return {
          kind: "history",
          head: head.id,
          branch: "refs/heads/review",
          commits: [head, parent],
          refs: [],
          next: null,
        };
      if (request.kind === "commit") {
        const commit = request.id === parent.id ? parent : head;
        return {
          kind: "commit",
          commit: { ...commit, message: commit.subject },
          parent: request.id === parent.id ? null : parent.id,
          changes: [{ path: "src/source.md", oldPath: null, status: "A", additions: 1, deletions: 0 }],
          restricted: false,
          truncated: false,
        };
      }
      return {
        kind: "file",
        id: request.id,
        parent: request.id === parent.id ? null : parent.id,
        path: "src/source.md",
        oldPath: null,
        before: { kind: "absent" },
        after: { kind: "text", text: "图谱中的版本" },
      };
    }
    if (name === "homecli.workspaces.review.diff") {
      const { checkoutRoot } = value as { checkoutRoot?: string };
      const text = checkoutRoot === review ? "右栏审查内容" : "左栏审查内容";
      return {
        isRepo: true,
        hasHead: true,
        files: [
          { path: "aaa.md", status: "added", hunks: [], additions: 0, deletions: 0 },
          {
            path: "src/same.md",
            status: "modified",
            hunks: [{ header: "@@", lines: [{ kind: "add", newLine: 1, text }] }],
            additions: 1,
            deletions: 0,
          },
        ],
      };
    }
    if (name === "homecli.workspaces.review.comments") return [];
    if (name === "homecli.workspaces.local.commit") return { commit: "abc123" };
    if (name !== "homecli.workspaces.local.files.list") return {};
    const input = value as { checkoutRoot?: string; directory: string };
    if (!input.checkoutRoot && initial) {
      initial = false;
      return new Promise((resolve) => {
        release = resolve;
      });
    }
    if (input.checkoutRoot) return { entries: [{ path: "right.md", kind: "file" }] };
    return { entries: input.directory ? [{ path: "src/main.md", kind: "file" }] : [{ path: "src", kind: "dir" }] };
  });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const pane = (id: string) => outer.querySelector<HTMLElement>(`[data-pane-id="${id}"]`)!;
  const terminalTab = outer.querySelector('[data-testid="homecli-workspace-tabstrip"] [role="tab"]')!;
  expect(terminalTab.closest(".hu-tabstrip")?.getAttribute("data-appearance")).toBe("workspace");
  const focus = (id: string) => act(async () => pane(id).focus());
  const row = (path: string) =>
    outer.querySelector("file-tree-container")?.shadowRoot?.querySelector<HTMLElement>(`[data-item-path="${path}"]`);
  const activeToolCount = () =>
    outer.querySelector('[aria-expanded="true"] > .homecli-tool-group-head .homecli-tool-group-count')?.textContent;
  await click(button("工作区工具"));
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(terminalTab.getAttribute("aria-label")).toBe("左终端 · 2 栏");
  await focus("right");
  expect(terminalTab.getAttribute("aria-label")).toBe("右终端 · 2 栏");
  const tabLabel = terminalTab.querySelector(".hu-tabstrip-label")!;
  const tabStatus = terminalTab.querySelector('[data-testid="session-waiting"]')!;
  expect(tabLabel.textContent).toBe("右终端 · 2 栏");
  expect(tabStatus.getAttribute("aria-label")).toBe("等待输入");
  expect(tabLabel.nextElementSibling).toBe(tabStatus);
  expect(terminalTab.getAttribute("title")).toBe("右终端 · 2 栏 · t2 · 需要你操作");
  expect(terminalTab.querySelector("[data-provider-icon]")?.getAttribute("data-provider-icon")).toBe("codex");
  expect(pane("right").textContent).toContain("等待输入");
  await vi.waitFor(() => expect(row("right.md")).toBeTruthy());
  expect(activeToolCount()).toBe("1");
  expect(capability("homecli.workspaces.local.files.list").at(-1)?.[1]).toMatchObject({ checkoutRoot: review });
  await act(async () => release({ entries: [{ path: "late-left.md", kind: "file" }] }));
  expect(row("late-left.md")).toBeNull();
  await focus("left");
  await vi.waitFor(() => expect(row("src/")).toBeTruthy());
  await click(row("src/")!);
  await vi.waitFor(() => expect(row("src/main.md")).toBeTruthy());
  await focus("right");
  const paletteButton = button("转到工作区或 Agent（Ctrl+K）");
  await act(async () => paletteButton.focus());
  await click(paletteButton);
  await fill(dialog().querySelector<HTMLInputElement>('input[type="search"]')!, "t1");
  const hit = dialog().querySelector<HTMLButtonElement>("button[data-agent-command-active]")!;
  expect(hit.textContent).toContain("左栏终端的实时标题");
  expect(hit.textContent).toContain("t1");
  await click(hit);
  expect(pane("left").dataset.active).toBe("true");
  await vi.waitFor(() => expect(row("src/main.md")).toBeTruthy());

  await click(toolTab("变更"));
  expect(activeToolCount()).toBe("1");
  const draft = () => dialog().querySelector<HTMLInputElement>('input[name="message"]')!;
  await click(button("提交…"));
  await fill(draft(), "左栏草稿");
  await click(button("取消"));
  await focus("right");
  await click(button("提交…"));
  expect(draft().value).toBe("");
  await fill(draft(), "右栏草稿");
  await focus("left");
  await click(button("提交…"));
  expect(draft().value).toBe("左栏草稿");
  await click(button("取消"));
  await focus("right");
  expect(draft().value).toBe("右栏草稿");
  expect(dialog().textContent).toContain(review);
  await focus("left");
  expect(dialog()).toBeNull();
  await focus("right");
  await click(button("提交所选 1 个文件"));
  expect(capability("homecli.workspaces.local.commit")).toEqual([
    [
      "homecli.workspaces.local.commit",
      {
        spaceId: space.id,
        spaceRevision: space.revision,
        checkoutRoot: review,
        paths: ["same.md"],
        message: "右栏草稿",
        revision: "status",
      },
      { write: true },
    ],
  ]);

  const graph = () => outer.querySelector<HTMLElement>('[data-testid="commit-graph"]')!;
  const changes = () => outer.querySelector<HTMLElement>('aside[aria-label="工作区变更"]')!;
  expect(changes().querySelector("header strong")?.textContent).toBe("工作区工具");
  expect(changes().querySelector(".homecli-tools-scope strong")?.textContent).toBe("工作区变更");
  const terminal = pane("right").querySelector('[data-testid="homecli-pty"]');
  const graphTrigger = button("打开图谱");
  expect(graphTrigger.closest("header")?.textContent).toContain("未提交变更");
  await click(graphTrigger);
  expect(graph().tagName).toBe("SECTION");
  expect(graph().closest(".homecli-graph-main")).toBeTruthy();
  expect(graph().querySelector("header .hu-graph-crumb small")?.textContent).toBe("本机/Home CLI / 工作区变更");
  expect(graph().querySelector("header [role='status']")?.textContent).toBe("已连接");
  expect(graph().querySelector("header .hu-graph-source strong")?.textContent).toBe(space.name);
  expect(graph().querySelector("header .hu-graph-source code")?.textContent).toBe(review);
  expect(changes().hidden).toBe(true);
  expect(pane("right").querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  const comparison = () => graph().querySelector('[aria-label="差异 src/source.md"]');
  await vi.waitFor(() => expect(comparison()?.textContent).toContain("图谱中的版本"));
  expect(graph().querySelector("header .hu-graph-source")?.textContent).toContain("review");
  fake.data.set("homecli.runtime.coreStatus", { state: "disconnected", version: null });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const graphConnection = graph().querySelector("header [role='status']")!;
  expect(graphConnection.textContent).toBe("未连接");
  expect(graphConnection.closest(".homecli-machine-connection")?.getAttribute("data-state")).toBe("disconnected");
  const graphTree = graph().querySelector("file-tree-container")?.shadowRoot;
  await vi.waitFor(() =>
    expect(graphTree?.querySelector('[role="treeitem"][data-item-path="src/"]')?.getAttribute("aria-expanded")).toBe(
      "true",
    ),
  );
  expect(
    graphTree?.querySelector('[role="treeitem"][data-item-path="src/source.md"]')?.getAttribute("aria-selected"),
  ).toBe("true");
  const modeTabs =
    comparison()?.querySelectorAll<HTMLButtonElement>('header [aria-label="差异布局"] [role="tab"]') ?? [];
  const split = [...modeTabs].find((tab) => tab.textContent?.trim() === "并排")!;
  await click(split);
  expect(split.getAttribute("aria-selected")).toBe("true");
  await vi.waitFor(() => expect(button("右侧前一提交")).toBeDefined());
  await click(button("右侧前一提交"));
  await vi.waitFor(() => expect(comparison()?.textContent).toContain("图谱中的版本"));
  await click(button("返回工作区变更"));
  expect(changes().hidden).toBe(false);
  expect(document.activeElement).toBe(graphTrigger);
  expect(pane("right").dataset.active).toBe("true");
  expect(pane("right").querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  await focus("left");
  await focus("right");
  await click(button("打开图谱"));
  await vi.waitFor(() => expect(button("右侧前一提交")?.getAttribute("aria-pressed")).toBe("true"));
  await click(button("返回工作区变更"));
  const reviewPanel = () => outer.querySelector('[data-testid="review-panel"]');
  for (const [leaf, checkoutRoot, text] of [
    ["left", undefined, "左栏审查内容"],
    ["right", review, "右栏审查内容"],
  ] as const) {
    await focus(leaf);
    const menu = pane(leaf).querySelector<HTMLButtonElement>('[data-testid="workspace-pane-menu"]')!;
    async function toggleReview() {
      await click(menu);
      const toggle = document.querySelector<HTMLButtonElement>('[data-testid="homecli-review-toggle"]')!;
      await click(toggle);
    }
    await toggleReview();
    const currentRow = () =>
      reviewPanel()
        ?.querySelector("file-tree-container")
        ?.shadowRoot?.querySelector<HTMLButtonElement>('[role="treeitem"][data-item-path="src/same.md"]');
    await vi.waitFor(() => expect(currentRow()?.getAttribute("aria-label")).toContain("same.md"));
    await act(
      () =>
        void currentRow()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true })),
    );
    expect(reviewPanel()?.textContent).toContain(text);
    if (checkoutRoot === review) {
      const original = reviewPanel();
      const reviewTrigger = button("提交图谱");
      await click(reviewTrigger);
      expect(graph().closest(".homecli-inspector")).toBeTruthy();
      await click(button("返回审阅"));
      expect(document.activeElement).toBe(reviewTrigger);
      expect(reviewPanel()).toBe(original);
      expect(reviewPanel()?.textContent).toContain(text);
      expect(pane("right").querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
    }
    expect(capability("homecli.workspaces.review.diff").at(-1)?.[1]).toMatchObject({ checkoutRoot });
    await toggleReview();
    expect(reviewPanel()).toBeNull();
  }
  await click(toolTab("历史"));
  expect(capability("homecli.history.local.list").at(-1)?.[1]).toMatchObject({
    checkoutRoot: review,
    allSpaces: false,
  });
});

const graphCore = (id: string) => ({ id, host: "fixture", version: "1.0.0" });
const graphMachine = { id: "host-box", name: "box", state: "connected" };
const graphHosts = (id: string | null, machines: unknown[] = []) => ({
  ownership: "owned",
  engineHost: "fixture",
  local: { os: "linux", arch: "x64", keepsRunningAfterLogout: true },
  core: id ? graphCore(id) : null,
  machines,
  recent: [],
});
const graphCheckout = (root: string, primary = true) => ({
  root,
  branch: primary ? "main" : "linked",
  head: "1".repeat(40),
  primary,
  availability: "available",
});
const graphLayout = (spaceId: string, writable: boolean, tabs: unknown[] = []) => ({
  spaceId,
  writable,
  version: 1,
  layout: { tabs },
});
const graphHistory = (id: string, subject: string) => ({
  kind: "history",
  head: id,
  branch: "refs/heads/main",
  commits: [{ id, parents: [], author: "Fixture", at: "2026-12-01T00:00:00.000Z", subject }],
  refs: [],
  next: null,
});

function pendingGraphHistory() {
  const reads: {
    name: string;
    scope: unknown;
    signal: AbortSignal;
    resolve(value: ReturnType<typeof graphHistory>): void;
  }[] = [];
  fake.call.mockImplementation(async (name, input, options) => {
    if (name === "homecli.runtime.status")
      return {
        host: "fixture",
        phase: "ready",
        executable: { path: "/fixture/core", version: "1.0.0", source: "existing", manager: null },
        daemon: { version: "1.0.0", generation: 1 },
        ownership: "owned",
      };
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name.startsWith("homecli.layout.")) return [];
    if (!name.endsWith(".gitHistory")) return {};
    const request = (input as { request: { kind: string; id?: string } }).request;
    // Real CommitGraph issues read-only calls with a cancellable signal. Keep
    // the history response in flight over the ordinary query arrival.
    expect(options?.write).not.toBe(true);
    if (request.kind === "history") {
      if (!options?.signal) throw new Error("图谱读取缺少取消信号");
      const signal = options.signal;
      return new Promise<ReturnType<typeof graphHistory>>((resolve) => {
        reads.push({ name, scope: input, signal, resolve });
      });
    }
    if (request.kind !== "commit" || !request.id) throw new Error("未模拟图谱请求");
    return {
      kind: "commit",
      commit: {
        id: request.id,
        parents: [],
        author: "Fixture",
        at: "2026-12-01T00:00:00.000Z",
        subject: "提交详情",
        message: "提交详情",
      },
      parent: null,
      changes: [],
      restricted: false,
      truncated: false,
    };
  });
  return reads;
}

const graphPane = () => outer.querySelector<HTMLElement>('[data-testid="commit-graph"]');
const changesPane = () => outer.querySelector<HTMLElement>('aside[aria-label="工作区变更"]');
async function openChangesGraph() {
  // Same user entry as U01: command palette, then one graph click.
  await click(button("Ctrl+Shift+P 命令"));
  await click([...dialog().querySelectorAll("button")].find((item) => item.textContent?.trim() === "工作区变更")!);
  expect(dialog()).toBeNull();
  const trigger = button("打开图谱");
  expect(trigger).toBeDefined();
  await click(trigger);
  expect(graphPane()?.textContent).toContain("正在读取提交");
  expect(changesPane()?.hidden).toBe(true);
}

test.each([
  "core-arrives",
  "repo-arrives",
  "empty-layout-arrives",
  "known-core-changes",
  "connection-replaced",
  "checkout-changes",
  "pane-pending",
  "local-revoked",
] as const)("U01 首次打开图谱时，迟到来源与真实来源变更分别处理（%s）", async (mode) => {
  const local = "homecli.workspaces.local";
  const listing = "homecli.workspaces.local.worktree.list";
  const layout = "homecli.layout.local.get";
  const sessions = "homecli.sessions.list";
  const linked = "/work/linked";
  const original = graphCheckout(space.root);
  const next = graphCheckout(linked, false);
  const inventory = graphHosts(mode === "core-arrives" ? null : "fixture-core");
  const layoutPending = mode === "empty-layout-arrives" || mode === "pane-pending";
  fake.desktop = true;
  fake.data.set("homecli.machines.list", inventory);
  fake.data.set("homecli.runtime.coreStatus", {
    state: mode === "core-arrives" ? "disconnected" : "connected",
    version: mode === "core-arrives" ? null : "1.0.0",
  });
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set(`${local}.gitSummary`, { branch: "main", ahead: 0, behind: 0, linked: false });
  fake.data.set(`${local}.changes`, { revision: "status", branch: "main", files: [] });
  if (layoutPending) fake.fetching.add(layout);
  else fake.data.set(layout, graphLayout(space.id, true));
  if (mode === "repo-arrives") fake.fetching.add(listing);
  else fake.data.set(listing, { repository: space.root, worktrees: [original, next] });
  rememberSpaceSelection("fixture", space.id);

  const reads = pendingGraphHistory();
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  const expectScope = (index: number, checkoutRoot?: string) =>
    expect(reads[index]).toMatchObject({
      name: `${local}.gitHistory`,
      scope: { spaceId: space.id, spaceRevision: space.revision, checkoutRoot, request: { kind: "history" } },
    });
  const oldId = "1".repeat(40);
  const newId = "2".repeat(40);
  await render();
  await openChangesGraph();
  await vi.waitFor(() => expect(reads).toHaveLength(1));
  expectScope(0);

  if (mode === "core-arrives") {
    // The connection badge and inventory identity are separate capabilities.
    fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
    await render();
    expect(graphPane()?.querySelector("header [role=status]")?.textContent).toBe("已连接");
    expect(reads).toHaveLength(1);
    expect(reads[0]!.signal.aborted).toBe(false);
    fake.data.set("homecli.machines.list", graphHosts("fixture-core"));
  } else if (mode === "repo-arrives") {
    fake.fetching.delete(listing);
    fake.data.set(listing, { repository: space.root, worktrees: [original, next] });
  } else if (mode === "empty-layout-arrives") {
    fake.fetching.delete(layout);
    fake.data.set(layout, graphLayout(space.id, true));
  } else if (mode === "known-core-changes") {
    fake.data.set("homecli.machines.list", graphHosts("other-fixture-core"));
  } else if (mode === "connection-replaced") {
    // The engine connection generation is part of the directory identity,
    // even if the workspace and current Core id do not change.
    ++fake.connectionGeneration;
  } else if (mode === "local-revoked") {
    // A genuine list permission error may coexist with cached metadata.
    fake.errors.set("homecli.workspaces.local.list", new CapabilityError("PERMISSION_DENIED", "目录访问已撤销"));
  } else {
    const tab = { id: "main", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } };
    const session = {
      id: "shell",
      spaceId: space.id,
      name: "原终端",
      cwd: mode === "checkout-changes" ? linked : space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
      generation: "1",
    };
    fake.fetching.delete(layout);
    fake.data.set(layout, graphLayout(space.id, true, [tab]));
    if (mode === "pane-pending") fake.fetching.add(sessions);
    else fake.data.set(sessions, [session]);
  }
  await render();

  if (mode === "core-arrives" || mode === "repo-arrives") {
    // Late metadata of this same local directory must not return the user
    // to changes. Unknown identity changes require a fresh scoped read.
    expect(graphPane(), outer.textContent ?? "").not.toBeNull();
    expect(changesPane()?.hidden).toBe(true);
    expect(reads[0]!.signal.aborted).toBe(true);
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    expectScope(1);
    await act(async () => reads[0]!.resolve(graphHistory(oldId, "迟到的旧图谱")));
    expect(graphPane()?.querySelector(`tr[data-commit="${oldId}"]`)).toBeNull();
    expect(graphPane()?.textContent).toContain("正在读取提交");
    await act(async () => reads[1]!.resolve(graphHistory(newId, "重新核对的本地图谱")));
    await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${newId}"]`) ?? null).not.toBeNull());
    expect(graphPane()?.textContent).not.toContain("迟到的旧图谱");
    if (mode === "core-arrives") {
      // The adoption must be one-way. This now-known Core is latched to
      // the open intent; a later replacement cannot inherit the wildcard.
      fake.data.set("homecli.machines.list", graphHosts("other-fixture-core"));
      await render();
      expect(graphPane()).toBeNull();
      expect(changesPane()?.hidden).toBe(false);
      expect(reads[1]!.signal.aborted).toBe(true);
      expect(outer.textContent).not.toContain("重新核对的本地图谱");
      expect(reads).toHaveLength(2);
      fake.data.set("homecli.machines.list", graphHosts(null));
      await render();
      fake.data.set("homecli.machines.list", graphHosts("fixture-core"));
      await render();
      expect(graphPane()).toBeNull();
      expect(reads).toHaveLength(2);
    }
  } else if (mode === "empty-layout-arrives") {
    // An empty layout contributes no new pane or checkout identity.
    expect(graphPane()).not.toBeNull();
    expect(reads).toHaveLength(1);
    expect(reads[0]!.signal.aborted).toBe(false);
    await act(async () => reads[0]!.resolve(graphHistory(oldId, "同一目录的图谱")));
    await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${oldId}"]`) ?? null).not.toBeNull());
  } else {
    expect(graphPane()).toBeNull();
    expect(reads[0]!.signal.aborted).toBe(true);
    await act(async () => reads[0]!.resolve(graphHistory(oldId, "迟到的旧图谱")));
    expect(graphPane()).toBeNull();
    expect(outer.textContent).not.toContain("迟到的旧图谱");
    expect(reads).toHaveLength(1);
    if (mode === "local-revoked") {
      const trigger = button("打开图谱");
      // Cached metadata may leave the trigger mounted. It still cannot
      // authorize any history read until the current scope is confirmed.
      if (trigger) await click(trigger);
      expect(graphPane()).toBeNull();
      expect(reads).toHaveLength(1);
      fake.errors.delete("homecli.workspaces.local.list");
      await render();
      expect(graphPane()).toBeNull();
    }
    if (mode === "pane-pending") {
      expect(outer.textContent).toContain("正在核对原分栏的工作树");
      expect(button("打开图谱")).toBeUndefined();
      fake.fetching.delete(sessions);
      fake.data.set(sessions, [
        {
          id: "shell",
          spaceId: space.id,
          name: "原终端",
          cwd: space.root,
          provider: "shell",
          terminalId: "t1",
          state: "running",
          generation: "1",
        },
      ]);
      await render();
      expect(graphPane()).toBeNull();
    }
    // A genuinely different source, or a pane whose directory was not
    // confirmed, may be opened only by an explicit current-source action.
    await click(button("打开图谱"));
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    expectScope(1, mode === "checkout-changes" ? linked : undefined);
    await act(async () => reads[1]!.resolve(graphHistory(newId, "新来源的图谱")));
    await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${newId}"]`) ?? null).not.toBeNull());
    expect(graphPane()?.textContent).not.toContain("迟到的旧图谱");
  }
  expect(capability(`${local}.commit`)).toHaveLength(0);
});

test("U01 目标机图谱断连后隔离迟到的读取，恢复时核对原目标且不写入", async () => {
  const owner = { ...space, id: "remote-fixture", machineId: graphMachine.id };
  const remote = "homecli.workspaces";
  fake.desktop = true;
  fake.data.set("homecli.machines.list", graphHosts("fixture-core", [graphMachine]));
  fake.data.set("homecli.workspaces.local.list", []);
  fake.data.set("homecli.workspaces.list", [owner]);
  fake.data.set("homecli.layout.get", graphLayout(owner.id, false));
  fake.data.set(`${remote}.gitSummary`, { branch: "main", ahead: 0, behind: 0, linked: false });
  fake.data.set(`${remote}.worktrees`, { repository: owner.root, worktrees: [graphCheckout(owner.root)] });
  fake.data.set(`${remote}.changes`, { revision: "status", branch: "main", files: [{ path: "draft.md", state: "M" }] });
  rememberSpaceSelection("fixture", owner.id);
  const reads = pendingGraphHistory();
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  await openChangesGraph();
  expect(button("提交…")).toBeUndefined();
  await vi.waitFor(() => expect(reads).toHaveLength(1));
  const expectTarget = (index: number) =>
    expect(reads[index]).toMatchObject({
      name: `${remote}.gitHistory`,
      scope: {
        spaceId: owner.id,
        spaceRevision: owner.revision,
        checkoutRoot: undefined,
        request: { kind: "history" },
      },
    });
  expectTarget(0);
  fake.data.set("homecli.machines.list", graphHosts("fixture-core", [{ ...graphMachine, state: "disconnected" }]));
  await render();
  expect(graphPane()).toBeNull();
  expect(outer.textContent).toContain("目标机离线，无法读取提交图谱");
  expect(reads[0]!.signal.aborted).toBe(true);
  await act(async () => reads[0]!.resolve(graphHistory("3".repeat(40), "迟到的离线图谱")));
  expect(outer.textContent).not.toContain("迟到的离线图谱");
  fake.data.set("homecli.machines.list", graphHosts("fixture-core", [graphMachine]));
  await render();
  await vi.waitFor(() => expect(reads).toHaveLength(2));
  expectTarget(1);
  const id = "4".repeat(40);
  await act(async () => reads[1]!.resolve(graphHistory(id, "原目标重新核对")));
  await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${id}"]`) ?? null).not.toBeNull());
  expect(graphPane()?.textContent).not.toContain("迟到的离线图谱");
  expect(capability("homecli.workspaces.local.gitHistory")).toHaveLength(0);
  expect(capability(`${remote}.commit`)).toHaveLength(0);
});

test("工作空间工具可用方向键切换焦点，打开与关闭辅助栏时保留原终端", async () => {
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "shell",
      spaceId: space.id,
      name: "原终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", [
    {
      id: "agent",
      sessionId: "shell",
      spaceId: space.id,
      title: "原终端",
      provider: "shell",
      address: "t1",
      parentId: null,
      cwd: space.root,
      activity: "running",
      controlled: true,
    },
  ]);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  expect(terminal).not.toBeNull();
  const sidebar = outer.querySelector('aside[aria-label="Home CLI 导航"]')!;
  expect(sidebar.querySelector("button[aria-label='全部会话']")).not.toBeNull();
  expect(sidebar.querySelector('section[aria-label="机器与 Space"]')).not.toBeNull();
  expect(sidebar.querySelector('[data-testid="homecli-space-item"]')?.getAttribute("aria-description")).toBe(
    "1 个会话",
  );
  const toggleProject = button("展开 开发 项目");
  const group = document.getElementById(toggleProject.getAttribute("aria-controls")!)!;
  expect(group.hidden).toBe(true);
  await click(toggleProject);
  expect(group.hidden).toBe(false);
  const toggleMachine = sidebar.querySelector<HTMLButtonElement>(
    'section[aria-label="本机"] header button[aria-controls]',
  )!;
  const machineGroup = document.getElementById(toggleMachine.getAttribute("aria-controls")!)!;
  await click(toggleMachine);
  expect(machineGroup.hidden).toBe(true);
  await click(toggleMachine);
  expect(machineGroup.hidden).toBe(false);
  expect(toggleProject.getAttribute("aria-expanded")).toBe("true");
  expect(group.isConnected).toBe(true);
  const row = sidebar.querySelector('[data-session-id="shell"]');
  expect(row?.getAttribute("aria-current")).toBe("true");
  expect(row?.getAttribute("aria-label")).toBe("打开会话 原终端 · 受控任务 · 运行中");
  expect(row?.querySelector("small")?.textContent).toBe("受控任务");

  const press = (node: HTMLElement, key: string) =>
    act(() => void node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
  await click(button("工作区工具"));
  const filesTab = toolTab("文件");
  const tablist = filesTab.closest<HTMLElement>('[role="tablist"]')!;
  expect(tablist.classList.contains("hu-segmented-underline")).toBe(true);
  const last = toolTab("历史");
  const box = (left: number, right: number) =>
    ({ left, right, top: 0, bottom: 24, width: right - left, height: 24 }) as DOMRect;
  Object.defineProperties(tablist, { clientWidth: { value: 80 }, scrollWidth: { value: 112 } });
  tablist.getBoundingClientRect = () => box(0, 80);
  last.getBoundingClientRect = () => box(76, 112);
  await act(() => filesTab.focus());
  await press(filesTab, "ArrowRight");
  await act(() => vi.waitFor(() => expect(document.activeElement).toBe(toolTab("变更"))));
  await click(filesTab);
  expect(filesTab.getAttribute("aria-selected")).toBe("true");
  const filesPanel = outer.querySelector('aside[aria-label="工作区文件"]');
  expect(filesPanel?.querySelector("header strong")?.textContent).toBe("工作区工具");
  expect(
    [...filesPanel!.querySelectorAll(".homecli-tool-group-head strong")].map((heading) => heading.textContent),
  ).toEqual(["工作区文件", "Git 变更", "预览与审查"]);
  expect(filesPanel?.querySelector('[role="tabpanel"]')?.getAttribute("aria-label")).toBe("文件");
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  await click(last);
  expect(tablist.scrollLeft).toBe(32);
  expect(outer.querySelector('aside[aria-label="会话历史"]')).not.toBeNull();
  expect(outer.querySelector('aside[aria-label="工作区文件"]')).toBeNull();
  await click(button("工作区工具"));
  expect(outer.querySelector('aside[aria-label="会话历史"]')).toBeNull();
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
});

test("U01 工具宽度按实际测量的轨道约束，指针切换、取消、浮层和收起均保留布局状态", async () => {
  // jsdom has no CSS layout. Supply the measured inputs only, then exercise
  // real HomecliModule and AdjustableSeparator DOM/keyboard/pointer state.
  const coarse = Object.assign(new EventTarget(), { media: "(pointer: coarse)", matches: false });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === coarse.media ? coarse : Object.assign(new EventTarget(), { media: query, matches: false }),
  );
  let resizeBody: (() => void) | undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(element: Element) {
        if (element.classList.contains("homecli-space-body"))
          resizeBody = () => this.callback([], this as unknown as ResizeObserver);
      }
      disconnect() {}
    },
  );
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "shell",
      spaceId: space.id,
      name: "原终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", [
    {
      id: "agent",
      sessionId: "shell",
      spaceId: space.id,
      title: "原终端",
      provider: "shell",
      address: "t1",
      parentId: null,
      cwd: space.root,
      activity: "running",
      controlled: true,
    },
  ]);
  fake.data.set("homecli.workspaces.local.changes", { revision: "status", branch: "main", files: [] });
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.workspaces.local.files.list") return { entries: [] };
    if (name === "homecli.workspaces.local.gitHistory")
      return { kind: "history", head: null, branch: null, commits: [], refs: [], next: null };
    return {};
  });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const body = outer.querySelector<HTMLElement>(".homecli-space-body")!;
  const content = body.querySelector<HTMLElement>(".homecli-space-content")!;
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  expect(terminal).not.toBeNull();
  expect(resizeBody).toBeDefined();
  let bodyWidth = 656;
  Object.defineProperty(body, "clientWidth", { configurable: true, get: () => bodyWidth });
  body.style.columnGap = "12px";
  await act(() => resizeBody!());

  const separator = () => outer.querySelector<HTMLElement>('[role="separator"][aria-label="调整工作区工具宽度"]');
  const panel = () => outer.querySelector<HTMLElement>("aside[aria-label='工作区变更']");
  const graph = () => outer.querySelector<HTMLElement>('[data-testid="commit-graph"]');
  const expectWidth = (value: number, max: number) => {
    expect(separator()?.getAttribute("data-separator")).toBe("pane");
    expect(separator()?.getAttribute("aria-valuenow")).toBe(String(value));
    expect(separator()?.getAttribute("aria-valuemax")).toBe(String(max));
    expect(body.style.getPropertyValue("--inspector-width")).toBe(`${value}px`);
  };
  const press = (key: string) =>
    act(() => void separator()!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
  const pointer = (type: string, clientX: number) =>
    act(() => {
      const event = new MouseEvent(type, { button: 0, clientX, bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        pointerType: { value: coarse.matches ? "touch" : "mouse" },
        isPrimary: { value: true },
      });
      separator()!.dispatchEvent(event);
    });

  await click(button("工作区工具"));
  await click(toolTab("变更"));
  expectWidth(310, 324);
  await press("End");
  expectWidth(324, 324);
  const trigger = button("打开图谱");
  await act(() => trigger.focus());
  await click(trigger);
  await vi.waitFor(() => expect(graph()?.textContent).toContain("当前范围没有提交"));
  const opened = graph();
  expect(opened).not.toBeNull();
  expect(panel()?.hidden).toBe(true);

  // A pointer-class change can change the CSS track without changing the
  // container's width. The remembered preference is not overwritten.
  await act(() => {
    body.style.columnGap = "44px";
    coarse.matches = true;
    coarse.dispatchEvent(new Event("change"));
  });
  expectWidth(292, 292);
  expect(graph()).toBe(opened);
  await act(() => {
    body.style.columnGap = "12px";
    coarse.matches = false;
    coarse.dispatchEvent(new Event("change"));
  });
  expectWidth(324, 324);
  expect(graph()).toBe(opened);

  // A real pointer-cancel event restores the width from before the drag.
  await pointer("pointerdown", 200);
  await pointer("pointermove", 232);
  expectWidth(292, 324);
  await pointer("pointercancel", 232);
  expectWidth(324, 324);
  await press("Home");
  expectWidth(310, 324);
  await press("ArrowLeft");
  expectWidth(324, 324);

  await act(() => {
    bodyWidth = 590;
    resizeBody!();
  });
  expect(separator()).toBeNull();
  expect(body.getAttribute("data-overlay")).toBe("true");
  expect(outer.querySelector(".homecli-inspector")?.getAttribute("role")).toBe("dialog");
  expect(content.hasAttribute("inert")).toBe(true);
  expect(graph()).toBe(opened);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  await act(() => {
    bodyWidth = 656;
    resizeBody!();
  });
  expectWidth(324, 324);
  expect(body.hasAttribute("data-overlay")).toBe(false);
  expect(content.hasAttribute("inert")).toBe(false);
  expect(graph()).toBe(opened);

  await click(button("返回工作区变更"));
  expect(graph()).toBeNull();
  expect(panel()?.hidden).toBe(false);
  expect(document.activeElement).toBe(trigger);
  await click(button("工作区工具"));
  expect(separator()).toBeNull();
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  await click(button("工作区工具"));
  expectWidth(324, 324);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  expect(capability("homecli.workspaces.local.commit")).toHaveLength(0);
});

test("手机会话抽屉聚焦当前会话，选择归焦并跨断点保留实际终端节点", async () => {
  const media = stubNarrowNavigation();
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "shell",
      spaceId: space.id,
      name: "原终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", [
    {
      id: "agent",
      sessionId: "shell",
      spaceId: space.id,
      title: "原终端",
      provider: "shell",
      address: "t1",
      parentId: null,
      cwd: space.root,
      activity: "running",
      controlled: true,
    },
  ]);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  expect(terminal).not.toBeNull();
  const trigger = button("会话导航");
  await click(trigger);
  const current = dialog().querySelector<HTMLButtonElement>('[data-testid="space-session"][aria-current="true"]')!;
  expect(document.activeElement).toBe(current);
  await click(current);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);

  await click(trigger);
  await act(() => {
    media.matches = false;
    media.dispatchEvent(new Event("change"));
  });
  expect(outer.querySelector('[data-testid="homecli-sidebar-drawer"]')).toBeNull();
  expect(outer.querySelector('aside[aria-label="Home CLI 导航"]')).not.toBeNull();
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
});

test("触屏会话导航可进入 Agents，保留需要处理的子项及其父级，回到原窗格不重复附着", async () => {
  stubNarrowNavigation();
  const parent: WorkbenchAgent = {
    id: "root",
    sessionId: "guide",
    spaceId: space.id,
    title: "导览",
    provider: "codex",
    address: "t1",
    parentId: null,
    activity: "running",
  };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "map", sessionId: "guide" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "guide",
      spaceId: space.id,
      name: "导览",
      cwd: space.root,
      provider: "codex",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", [
    parent,
    { ...parent, parentId: "root", id: "child", sessionId: null, address: "t2", title: "核图", activity: "action" },
    { ...parent, id: "other", sessionId: null, address: "t3", title: "待命项", activity: "waiting" },
    { ...parent, id: "shell", provider: "shell", sessionId: "shell", address: "t4" },
  ]);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const original = outer.querySelector('[data-testid="homecli-pty"]');
  expect(original).not.toBeNull();
  const trigger = button("会话导航");
  await click(trigger);
  await click(button("Agents"));
  const group = dialog().querySelector('[data-testid="homecli-agents"]')!;
  expect(group.querySelectorAll('[data-testid="homecli-agent"]')).toHaveLength(3);
  await click(button("仅看需要处理的 Agent"));
  expect(group.querySelectorAll('[data-testid="homecli-agent"]')).toHaveLength(2);
  const child = group.querySelector('[data-agent-id="child"]')!;
  expect(child.textContent).toContain("等待输入");
  expect(child.textContent).toContain("仅桌面可附着");
  expect(child.hasAttribute("disabled")).toBe(true);
  expect(button("打开会话 核图 · 仅桌面可附着 · 等待输入").disabled).toBe(true);
  await click(button("核图 的会话操作"));
  const preview = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(
    (item) => item.textContent?.trim() === "预览终端",
  );
  expect(preview?.disabled).toBe(true);
  await click(button("核图 的会话操作"));
  await click(button("收起子 Agent"));
  expect(child.closest("[inert]")).not.toBeNull();
  await click(button("展开子 Agent"));
  expect(child.closest("[inert]")).toBeNull();
  await click(group.querySelector<HTMLButtonElement>('[data-agent-id="root"]')!);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(original);
  expect(capability("homecli.sessions.attach")).toHaveLength(0);
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
});

test("触屏按授权工作区排列入口，待处理只列等待输入与未读完成，历史返回时保留原终端", async () => {
  stubNarrowNavigation();
  const live: WorkbenchAgent = {
    id: "live",
    sessionId: "guide",
    spaceId: space.id,
    provider: "codex",
    title: "导览",
    address: "t1",
    parentId: null,
    activity: "running",
  };
  const agents: WorkbenchAgent[] = [
    live,
    { ...live, id: "review", address: "t2", sessionId: "review", activity: "action", title: "校样" },
    { ...live, id: "done", address: "t3", sessionId: "done", activity: "done", completedAt: 17, title: "排版" },
    { ...live, id: "standby", address: "t4", sessionId: null, activity: "waiting", title: "待命项" },
    { ...live, id: "ended", address: "t5", sessionId: "ended", activity: "ended" },
    {
      ...live,
      id: "other",
      address: "t6",
      sessionId: "other",
      activity: "action",
      spaceId: "other",
      title: "其他目录",
    },
  ];
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "map", sessionId: "guide" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "guide",
      spaceId: space.id,
      name: "导览",
      cwd: space.root,
      provider: "codex",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", agents);
  fake.data.set("homecli.history.local.list", {
    total: 0,
    entries: [],
    nextOffset: null,
    skipped: 0,
    limitedProviders: [],
  });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  expect(terminal).not.toBeNull();
  const trigger = button("会话导航");
  await click(trigger);
  const drawer = dialog();
  const links = [...drawer.querySelectorAll(".homecli-side-intro > button")];
  expect(links.map((link) => link.getAttribute("aria-label"))).toEqual(["全部会话", "会话历史", "需要处理"]);
  expect(links.map((link) => link.querySelector("small")?.textContent)).toEqual(["4", "0", "2"]);
  expect(
    [...drawer.querySelectorAll(".homecli-tools-section")].map((section) => section.getAttribute("aria-label")),
  ).toEqual(["机器与 Space", "Agents"]);
  expect(drawer.textContent).not.toContain("其他目录");
  await click(button("需要处理"));
  const listed = () =>
    [...outer.querySelectorAll<HTMLElement>(".homecli-session-page [data-agent-id]")]
      .map((item) => item.dataset.agentId)
      .sort();
  expect(listed()).toEqual(["done", "review"]);
  await click(trigger);
  expect(button("需要处理").getAttribute("aria-current")).toBe("page");
  await click(button("全部会话"));
  expect(listed()).toEqual(["done", "live", "review", "standby"]);
  expect(outer.querySelector<HTMLButtonElement>('.homecli-session-page [data-agent-id="standby"]')?.disabled).toBe(
    true,
  );
  await click(trigger);
  await click(button("会话历史"));
  expect(outer.querySelector(".homecli-session-page")).toBeNull();
  expect(toolTab("历史").getAttribute("aria-selected")).toBe("true");
  expect(capability("homecli.history.local.list").at(-1)?.[1]).toMatchObject({ spaceId: space.id, allSpaces: false });
  await click(trigger);
  await click(button("Agents"));
  await click(dialog().querySelector<HTMLButtonElement>('[data-agent-id="live"]')!);
  expect(outer.querySelector('[data-testid="homecli-history"]')).toBeNull();
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  expect(capability("homecli.sessions.attach")).toHaveLength(0);
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
});

test("触屏不显示未绑定目录的缓存或推测数量，只读空间仍可查看历史", async () => {
  stubNarrowNavigation();
  fake.data.set("homecli.runtime.coreStatus", { state: "connected" });
  fake.data.set("homecli.workspaces.local.list", [
    { ...space, root: "", binding: { status: "needs-binding", reason: "missing" } },
  ]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: false, version: 0, layout: { tabs: [] } });
  fake.data.set("homecli.sessions.agents", [
    {
      id: "old",
      spaceId: space.id,
      sessionId: "old",
      address: "t1",
      title: "旧目录任务",
      provider: "pi",
      activity: "action",
    },
  ]);
  fake.data.set("homecli.history.local.list", {
    total: 7,
    entries: [],
    nextOffset: null,
    skipped: 0,
    limitedProviders: [],
  });
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  await click(button("会话导航"));
  await click(button("Agents"));
  expect(dialog().textContent).toContain("请选择已绑定的工作区");
  expect(dialog().textContent).not.toContain("旧目录任务");
  expect(dialog().querySelector('[aria-label="需要处理"]')).toBeNull();
  expect(button("会话历史").disabled).toBe(true);
  expect(button("会话历史").querySelector("small")).toBeNull();
  expect(dialog().querySelector('[data-testid="homecli-space-item"]')?.getAttribute("aria-description")).toBeNull();
  fake.data.set("homecli.workspaces.local.list", [{ ...space, revision: 2 }]);
  fake.data.set("homecli.sessions.agents", []);
  fake.data.set("vault.info", { readOnly: true });
  await render();
  expect(button("会话历史").disabled).toBe(false);
  expect(button("会话历史").querySelector("small")?.textContent).toBe("7");
  expect(button("新建会话").disabled).toBe(true);
  expect(button("新建 Space").disabled).toBe(true);
  expect(dialog().textContent).toContain("暂无运行中的 Agent");
});

test("会话导航历史数量只来自当前授权目录的在前台读取，失效与后台均不显示缓存数量", async () => {
  stubNarrowNavigation();
  fake.data.set("homecli.runtime.coreStatus", { state: "connected" });
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: false, version: 0, layout: { tabs: [] } });
  fake.data.set("homecli.sessions.agents", []);
  fake.data.set("vault.info", { readOnly: true });
  const result = { total: 7, entries: [], nextOffset: null, skipped: 0, limitedProviders: [] };
  fake.data.set("homecli.history.local.list", result);
  const render = (active = true) => mount(<HomecliModule section="" onSection={() => {}} active={active} />);
  const latestCount = () => fake.historyCountReads.mock.calls.at(-1);
  await render();
  expect(latestCount()?.[1]).toBe(false);
  await click(button("会话导航"));
  expect(latestCount()?.[0]).toMatchObject({ spaceId: space.id, allSpaces: false, offset: 0, limit: 1 });
  expect(latestCount()?.[1]).toBe(true);
  expect(button("会话历史").querySelector("small")?.textContent).toBe("7");
  expect(button("会话历史").disabled).toBe(false);
  expect(button("新建会话").disabled).toBe(true);
  fake.fetching.add("homecli.history.local.list");
  await render();
  expect(latestCount()?.[1]).toBe(true);
  expect(button("会话历史").querySelector("small")).toBeNull();
  expect(button("会话历史").getAttribute("aria-description")).toBeNull();
  fake.fetching.clear();
  fake.errors.set("homecli.history.local.list", new Error("本次目录数量未核实"));
  await render();
  expect(button("会话历史").querySelector("small")).toBeNull();
  fake.errors.delete("homecli.history.local.list");
  fake.data.set("homecli.history.local.list", { ...result, total: 0 });
  await render();
  expect(button("会话历史").querySelector("small")?.textContent).toBe("0");
  await render(false);
  expect(latestCount()?.[1]).toBe(false);
  expect(fake.call.mock.calls.filter(([, , options]) => options?.write)).toEqual([]);
});

test("任务临时目录只展示真实受控会话的唯一位置，选择后不成为普通启动空间", async () => {
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected" });
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
  const valid = {
    id: "task-one",
    spaceId: "space-task" + "1".repeat(32),
    name: "任务终端",
    provider: "shell",
    cwd: "/fixture/authorized-task",
    terminalId: "terminal-one",
    generation: "generation-one",
    controlled: true,
    state: "running",
  };
  fake.data.set("homecli.sessions.list", [
    valid,
    { ...valid, id: "same-owner", cwd: "/fixture/duplicate-task" },
    {
      ...valid,
      id: "not-controlled",
      spaceId: "space-task" + "2".repeat(32),
      cwd: "/fixture/not-controlled",
      controlled: false,
    },
    {
      ...valid,
      id: "no-generation",
      spaceId: "space-task" + "3".repeat(32),
      cwd: "/fixture/no-generation",
      generation: undefined,
    },
    {
      ...valid,
      id: "no-terminal",
      spaceId: "space-task" + "4".repeat(32),
      cwd: "/fixture/no-terminal",
      terminalId: null,
    },
    { ...valid, id: "not-task", spaceId: "ordinary", cwd: "/fixture/not-task" },
  ]);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const directory = outer.querySelector<HTMLElement>('section[aria-label="任务临时目录"]')!;
  expect([...directory.querySelectorAll("button")].map((row) => row.textContent?.trim())).toEqual(["authorized-task"]);
  await click(directory.querySelector<HTMLButtonElement>("button")!);
  expect(directory.querySelector("button")?.getAttribute("aria-current")).toBe("page");
  expect(outer.querySelector<HTMLButtonElement>('.homecli-space-heading button[aria-label="新建会话"]')?.disabled).toBe(
    true,
  );
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
  expect(fake.call.mock.calls.filter(([, , options]) => options?.write)).toEqual([]);
});

// These cases keep automatic preparation separate from explicit user intent.
function prepareRuntimeView() {
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
  fake.call.mockImplementation(async (name) =>
    name === "homecli.runtime.status"
      ? {
          host: "fixture",
          phase: "idle",
          executable: { path: "/fixture/hc", version: "1.0.0", source: "fixture", manager: null },
          daemon: null,
          ownership: "owned",
        }
      : {},
  );
  return (active = true) => mount(<HomecliModule section="" onSection={() => {}} active={active} />);
}

test("连接状态未核实及已核实连接时不自动准备，显式重新检测仍实际发出原操作", async () => {
  const render = prepareRuntimeView();
  fake.fetching.add("homecli.runtime.coreStatus");
  await render();
  expect(capability("homecli.runtime.prepare")).toHaveLength(0);
  expect(capability("homecli.runtime.status").length).toBeGreaterThan(0);
  fake.fetching.clear();
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  await render();
  expect(fake.call.mock.calls.filter(([, , options]) => options?.write)).toEqual([]);
  const retry = button("重新检测终端服务");
  expect(retry.disabled).toBe(false);
  await click(retry);
  expect(capability("homecli.runtime.prepare")).toEqual([["homecli.runtime.prepare", {}, { write: true }]]);
  fake.data.set("homecli.runtime.coreStatus", { state: "idle", version: null });
  await render();
  // An explicit preparation already took ownership of this visit.
  expect(capability("homecli.runtime.prepare")).toHaveLength(1);
});

test("普通工作区核实未运行的状态后每连接与激活代次自动准备一次，轮询不重发", async () => {
  const render = prepareRuntimeView();
  fake.fetching.add("homecli.runtime.coreStatus");
  await render();
  expect(capability("homecli.runtime.prepare")).toHaveLength(0);
  fake.fetching.clear();
  fake.data.set("homecli.runtime.coreStatus", { state: "idle", version: null });
  await render();
  expect(capability("homecli.runtime.prepare")).toEqual([["homecli.runtime.prepare", {}, { write: true }]]);
  fake.fetching.add("homecli.runtime.coreStatus");
  await render();
  fake.fetching.clear();
  await render();
  expect(capability("homecli.runtime.prepare")).toHaveLength(1);
  fake.connectionGeneration++;
  fake.data.set("homecli.runtime.coreStatus", { state: "unavailable", version: null });
  await render();
  expect(capability("homecli.runtime.prepare")).toHaveLength(2);
  await render(false);
  expect(capability("homecli.runtime.prepare")).toHaveLength(2);
  await render();
  expect(capability("homecli.runtime.prepare")).toHaveLength(3);
});

test("任务临时目录即使连接后来失去或原投影消失也不自动准备，回普通空间才启动", async () => {
  const render = prepareRuntimeView();
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  const task = {
    id: "task-one",
    spaceId: "space-task" + "1".repeat(32),
    name: "任务终端",
    provider: "shell",
    cwd: "/fixture/task-directory",
    terminalId: "terminal-one",
    generation: "generation-one",
    controlled: true,
    state: "running",
  };
  fake.data.set("homecli.sessions.list", [task]);
  await render();
  const directory = outer.querySelector<HTMLElement>('section[aria-label="任务临时目录"]')!;
  await click(directory.querySelector<HTMLButtonElement>("button")!);
  expect(directory.querySelector("button")?.getAttribute("aria-current")).toBe("page");
  fake.data.set("homecli.runtime.coreStatus", { state: "idle", version: null });
  await render();
  expect(fake.call.mock.calls.filter(([, , options]) => options?.write)).toEqual([]);
  fake.data.set("homecli.sessions.list", []);
  await render();
  expect(outer.querySelector('section[aria-label="任务临时目录"]')).toBeNull();
  expect(fake.call.mock.calls.filter(([, , options]) => options?.write)).toEqual([]);
  await click(outer.querySelector<HTMLButtonElement>("[data-space-id='local']")!);
  expect(capability("homecli.runtime.prepare")).toEqual([["homecli.runtime.prepare", {}, { write: true }]]);
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
});

test("后台窗格和抽屉后的完成结果保持未读，查看后空闲，下一轮恢复待处理", async () => {
  stubNarrowNavigation();
  const agent: WorkbenchAgent = {
    id: "guide-process",
    sessionId: "guide",
    spaceId: space.id,
    title: "导览",
    provider: "pi",
    address: "t1",
    parentId: null,
    activity: "done",
    completedAt: 12,
  };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "map", sessionId: "guide" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "guide",
      spaceId: space.id,
      name: "导览",
      cwd: space.root,
      provider: "pi",
      terminalId: "t1",
      state: "running",
    },
  ]);
  const render = (active: boolean, row: WorkbenchAgent) => {
    fake.data.set("homecli.sessions.agents", [row]);
    return mount(<HomecliModule section="" active={active} onSection={() => {}} />);
  };
  await render(true, agent);
  const header = () => outer.querySelector(".homecli-tabs .homecli-session-status")?.getAttribute("aria-label");
  expect(header()).toBe("未读完成");
  await click(button("会话导航"));
  const terminal = fake.terminalView.mock.lastCall![0];
  await act(() => terminal.onConnectionStateChange?.("open"));
  expect(header()).toBe("未读完成");
  await dismiss("escape");
  expect(header()).toBe("空闲");
  await render(false, { ...agent, completedAt: 13 });
  expect(header()).toBe("未读完成");
  await render(true, { ...agent, completedAt: 13 });
  expect(header()).toBe("空闲");
  await render(true, { ...agent, activity: "action" });
  expect(header()).toBe("等待输入");
  await render(false, { ...agent, completedAt: 13 });
  expect(header()).toBe("未读完成");
});

test("子 Agent 预览只在连接打开后读本轮结果，关闭归焦且原分栏不卸载", async () => {
  fake.desktop = true;
  const parent: WorkbenchAgent = {
    id: "root",
    sessionId: "guide",
    spaceId: space.id,
    title: "导览",
    provider: "codex",
    address: "t1",
    parentId: null,
    activity: "action",
  };
  const child: WorkbenchAgent = {
    ...parent,
    parentId: parent.id,
    id: "child",
    sessionId: null,
    title: "子任务",
    address: "t2",
    activity: "done",
    completedAt: 1,
  };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "map", sessionId: "guide" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "guide",
      spaceId: space.id,
      name: "导览",
      cwd: space.root,
      provider: "codex",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.call.mockImplementation(async (name) => (name === "homecli.sessions.attach" ? { sessionId: "attached" } : {}));
  const render = (completedAt: number) => {
    fake.data.set("homecli.sessions.live", {
      coreId: "fixture",
      spaces: [],
      agents: [parent, { ...child, completedAt }],
    });
    return mount(<HomecliModule section="" onSection={() => {}} />);
  };
  await render(1);
  const original = outer.querySelector('[data-testid="homecli-pty"]');
  expect(original).not.toBeNull();
  await click(button("Agents"));
  const trigger = outer.querySelector<HTMLButtonElement>('[data-testid="homecli-agent"][data-agent-id="child"]')!;
  trigger.focus();
  await click(trigger);
  expect(dialog().textContent).toContain("未读完成");
  expect(capability("homecli.sessions.attach")).toEqual([
    ["homecli.sessions.attach", { agentId: child.id }, expect.anything()],
  ]);
  const terminal = fake.terminalView.mock.calls
    .map(([props]) => props)
    .find(({ sessionId }) => sessionId === "attached")!;
  await act(() => terminal.onConnectionStateChange?.("open"));
  expect(dialog().textContent).toContain("空闲");
  await click(button("关闭预览"));
  expect(document.activeElement).toBe(trigger);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(original);
  await render(1);
  expect(trigger.textContent).toContain("空闲");
  expect(outer.querySelector('[data-agent-id="root"]')?.textContent).toContain("等待输入");
  await render(2);
  expect(trigger.textContent).toContain("未读完成");
  await click(trigger);
  await dismiss("escape");
  expect(trigger.textContent).toContain("未读完成");
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
  expect(capability("homecli.layout.local.place")).toHaveLength(0);
});

test("浏览器深链优先于本机记忆，返回聚焦原 Space，失效链接不附着其它终端", async () => {
  stubNarrowNavigation();
  const other = { ...space, id: "other", name: "另一工作区" };
  fake.data.set("homecli.workspaces.local.list", [other, space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: {
      tabs: [
        { id: "first", pane: { kind: "leaf", id: "first-pane", sessionId: "first-session" } },
        { id: "second", pane: { kind: "leaf", id: "second-pane", sessionId: "second-session" } },
      ],
    },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "first-session",
      spaceId: space.id,
      name: "第一终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
    },
    {
      id: "second-session",
      spaceId: space.id,
      name: "第二终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t2",
      state: "running",
    },
  ]);
  rememberSpaceSelection("fixture", other.id);
  const path = "/homecli/local/pane/second/second-pane/second-session";
  window.history.replaceState({ huhuPosition: 1 }, "", path);
  const navigation = createBrowserNavigation(createUiStore({ activeModule: "homecli" }), window);
  const stop = navigation.start();
  const push = vi.spyOn(window.history, "pushState");
  const pop = (next: string, index: number) =>
    act(async () => {
      window.history.replaceState({ huhuPosition: index }, "", next);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
  const pane = () => outer.querySelector<HTMLElement>('[data-testid="workspace-pane"][data-active="true"]');
  try {
    await mount(
      <BrowserNavigation.Provider value={navigation}>
        <HomecliModule section="" onSection={() => {}} />
      </BrowserNavigation.Provider>,
    );
    expect(pane()?.dataset.sessionId).toBe("second-session");
    expect(readSpaceSelection("fixture")).toBe(space.id);
    await pop("/homecli", 0);
    expect(pane()).toBeNull();
    expect(dialog().dataset.testid).toBe("homecli-sidebar-drawer");
    expect(document.activeElement?.getAttribute("data-space-id")).toBe(space.id);
    await pop(path, 1);
    expect(pane()?.dataset.sessionId).toBe("second-session");
    await pop("/homecli/local/pane/second/second-pane/missing-session", 2);
    expect(pane()).toBeNull();
    expect(outer.querySelector('[role="alert"]')?.textContent).toBe("链接中的会话或分栏当前不可用。");
    expect(push).not.toHaveBeenCalled();
  } finally {
    stop();
    push.mockRestore();
    window.history.replaceState({}, "", "/");
  }
});

test("终端选区菜单用方向键移动，Escape 回到原终端且没有发送输入", async () => {
  await mount(
    <ScopedTerminal
      workspace={{ id: space.id, revision: space.revision }}
      baseUrl="http://127.0.0.1:8765"
      token={undefined}
      sessionId="test-shell"
      ariaLabel="Shell"
    />,
  );
  const surface = outer.querySelector<HTMLElement>(".homecli-scoped-terminal")!;
  const terminal = fake.terminalView.mock.lastCall![0];
  const send = Object.assign(
    vi.fn(() => "sent" as const),
    { sendKeys: vi.fn() },
  );
  await act(() => {
    terminal.onTerminalControl?.({ id: "grant", canInput: true });
    terminal.onTerminalInput?.(send);
    surface.focus();
    terminal.onContextRequest?.({ x: 20, y: 30, selection: "已选终端输出" });
  });
  const menu = document.querySelector('[role="menu"][aria-label="终端操作"]')!;
  const [copy, paste] = [...menu.querySelectorAll('[role="menuitem"]')];
  expect(document.activeElement).toBe(copy);
  await act(() =>
    copy!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
  );
  expect(document.activeElement).toBe(paste);
  await act(() =>
    paste!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  expect(menu.isConnected).toBe(false);
  expect(document.activeElement).toBe(surface);
  expect(send).not.toHaveBeenCalled();
});

test("手机终端控制条复用本会话的输入授权，观察和隐藏时撤下", async () => {
  stubNarrowNavigation();
  const render = (visible: boolean, paused = false) =>
    mount(
      <ScopedTerminal
        workspace={{ id: space.id, revision: space.revision }}
        baseUrl="http://127.0.0.1:8765"
        token={undefined}
        sessionId="test-shell"
        ariaLabel="Shell"
        visible={visible}
        paused={paused}
      />,
    );
  const toolbar = () => outer.querySelector('[aria-label="Shell 输入控制"]');
  const send = Object.assign(
    vi.fn(() => "sent" as const),
    { sendKeys: vi.fn() },
  );
  await render(true);
  expect(toolbar()).toBeNull();
  const terminal = fake.terminalView.mock.lastCall![0];
  await act(() => {
    terminal.onTerminalControl?.({ id: "grant", canInput: true });
    terminal.onTerminalInput?.(send);
  });
  expect(toolbar()?.textContent).toContain("127.0.0.1:8765");
  await click(button("Esc"));
  await click(button("↑"));
  expect(send.sendKeys.mock.calls).toEqual([["\u001b"], ["\u001b[A"]]);
  const inputTrigger = button("输入文本");
  await act(() => inputTrigger.focus());
  await click(inputTrigger);
  const field = dialog().querySelector("textarea")!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "中文主题");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(button("插入终端"));
  expect(send.mock.calls).toEqual([["中文主题", false]]);
  expect(document.activeElement).toBe(inputTrigger);
  await render(false);
  expect(toolbar()).toBeNull();
  await render(true, true);
  expect(toolbar()).toBeNull();
  await render(true);
  expect(fake.terminalView.mock.lastCall![0].onTerminalInput).toBe(terminal.onTerminalInput);
  await act(() => terminal.onTerminalControl?.({ id: "observer", canInput: false }));
  expect(toolbar()).toBeNull();
});

test("窄屏取消删除 Space 后，焦点归还页头或打开会话抽屉的按钮", async () => {
  stubNarrowNavigation();
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
  await mount(<HomecliModule section="" onSection={() => {}} />);

  const menuButton = 'button[aria-label="开发 的 Space 操作"]';
  const cancelDelete = async (trigger: HTMLButtonElement) => {
    await click(trigger);
    const remove = [...document.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')].find(
      (item) => item.textContent?.trim() === "删除 Space 配置…",
    )!;
    await click(remove);
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(dialog()?.dataset.testid).toBe("space-delete-dialog");
    await dismiss("escape");
    expect(dialog()).toBeNull();
  };

  const navigation = button("会话导航");
  await click(navigation);
  await cancelDelete(dialog().querySelector<HTMLButtonElement>(menuButton)!);
  expect(document.activeElement).toBe(navigation);

  const heading = outer.querySelector<HTMLButtonElement>(`.homecli-space-heading ${menuButton}`)!;
  await cancelDelete(heading);
  expect(document.activeElement).toBe(heading);
});

test.each(["ended", "running"] as const)("停止回执为 %s 时按原有工作空间关闭预览决定是否删除", async (state) => {
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", [space]);
  const layout = {
    spaceId: space.id,
    writable: true,
    version: 3,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } }] },
  };
  fake.data.set("homecli.layout.local.get", layout);
  fake.data.set("homecli.sessions.list", [
    {
      id: "shell",
      spaceId: space.id,
      name: "原终端",
      cwd: space.root,
      provider: "shell",
      terminalId: "t1",
      state: "running",
    },
  ]);
  fake.data.set("homecli.sessions.agents", [
    {
      id: "agent",
      sessionId: "shell",
      spaceId: space.id,
      title: "原终端",
      provider: "shell",
      address: "t1",
      parentId: null,
      cwd: space.root,
      activity: "running",
    },
  ]);
  const impact = {
    confirmation: "fixture-review",
    machine: "本机",
    tabs: 1,
    terminals: [{ address: "t1", name: "原终端", state: "running", action: "terminate", ownership: "manual" }],
    closesTab: true,
    closesSpace: true,
  };
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.layout.local.get") return layout;
    if (name === "homecli.layout.local.closePreview") return impact;
    if (name === "homecli.layout.local.close")
      return { ...layout, results: [{ address: "t1", name: "原终端", state }] };
    return {};
  });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  await click(button("开发 的 Space 操作"));
  const remove = [...document.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')].find(
    (item) => item.textContent?.trim() === "删除 Space 配置…",
  )!;
  expect(remove.disabled).toBe(false);
  await click(remove);
  await act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });
  expect(dialog().textContent).toContain("原终端");
  await act(async () => button("查看停止范围").click());
  expect(capability("homecli.layout.local.get").at(-1)?.[1]).toEqual({ spaceId: space.id });
  expect(capability("homecli.workspaces.local.delete")).toHaveLength(0);
  await act(async () => button("停止后删除配置").click());
  expect(capability("homecli.layout.local.close").at(-1)?.[1]).toMatchObject({
    selection: { kind: "space" },
    confirmation: impact.confirmation,
  });
  expect(capability("homecli.workspaces.local.delete")).toHaveLength(state === "ended" ? 1 : 0);
  if (state === "running") expect(dialog().textContent).toContain("仍在运行");
});

test("Escape 先收起文件面板内的工作树提示或预览，再关闭文件面板", async () => {
  fake.desktop = true;
  fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
  fake.data.set("homecli.workspaces.local.worktree.list", {
    repository: space.root,
    worktrees: [{ root: space.root, branch: "main", head: null, primary: true, availability: "available" }],
  });
  fake.data.set("homecli.workspaces.local.files.open", { kind: "text", text: "预览内容" });
  fake.call.mockResolvedValue({ entries: [{ path: "readme.md", kind: "file" }] });
  rememberSpaceSelection("fixture", space.id);
  const escape = (target: HTMLElement) =>
    act(
      () =>
        void target.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true, cancelable: true }),
        ),
    );
  await mount(<HomecliModule section="" onSection={() => {}} />);
  await act(() => button("工作区工具").focus());
  await click(button("工作区工具"));
  const panel = () => outer.querySelector('aside[aria-label="工作区文件"]');
  expect(panel()?.querySelector('[aria-label="刷新目录"]')).toBeNull();
  const worktree = button("新建 Git 工作树");
  await act(() => worktree.focus());
  const hint = () => document.querySelector(".hu-tooltip[data-dismiss=instant][role=tooltip]");
  await vi.waitFor(() => expect(hint()?.textContent).toBe("新建 Git 工作树"));
  await escape(worktree);
  expect(hint()).toBeNull();
  expect(panel()).not.toBeNull();

  const shadow = outer.querySelector("file-tree-container")?.shadowRoot;
  const row = () => shadow?.querySelector<HTMLButtonElement>('[data-item-path="readme.md"]');
  await vi.waitFor(() => expect(row()).toBeDefined());
  await act(() => row()!.focus());
  await click(row()!);
  const preview = () => panel()?.querySelector('[aria-label="所选文件"]');
  expect(preview()?.textContent).toContain("预览内容");
  expect(preview()?.querySelector('[aria-label="返回文件树"]')).toBeNull();
  await escape(row()!);
  expect(panel()).not.toBeNull();
  expect(preview()).toBeNull();
  expect(row()!.getAttribute("aria-selected")).toBe("true");
  expect(shadow?.activeElement).toBe(row());
  await escape(row()!);
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(button("工作区工具"));
});

const shellTheme = {
  id: "shell-theme",
  revision: "shell-theme-rev",
  name: "Shell 主题",
  provider: "shell",
  ordinary: [{ name: "HUHU_FIXTURE_THEME", value: "fixture-apricot" }],
};
const codexTheme = {
  ...shellTheme,
  id: "codex-theme",
  revision: "codex-theme-rev",
  name: "Codex 主题",
  provider: "codex",
};

test("启动选项按程序筛选普通环境，保留选中检出和分栏方向且只提交一次", async () => {
  fake.desktop = true;
  fake.data.set("homecli.sessions.environments.list", { profiles: [shellTheme, codexTheme] });
  const launch = vi.fn();
  await mount(
    <LaunchMenu
      trigger={null}
      machine="box"
      space="开发"
      root="/srv/app"
      destination={{ target: { kind: "leaf", tab: "main", leaf: "shell", direction: "right" } }}
      split={{ kind: "leaf", tab: "main", leaf: "shell" }}
      worktrees={[
        { root: "/srv/app", branch: "main", head: "1234567", availability: "available", primary: true },
        { root: "/srv/review", branch: "review", head: "1234567", availability: "available", primary: false },
      ]}
      detected={[{ id: "codex", displayName: "Codex", installed: true }]}
      settings={emptyAgentSettings()}
      onLaunch={launch}
      onOpenSettings={() => undefined}
      onClose={() => undefined}
    />,
  );
  const form = dialog().querySelector("form")!;
  const select = (name: string) => form.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
  const environment = select("environment");
  expect(environment.classList.contains("hu-select")).toBe(true);
  expect(environment.labels?.[0]?.firstChild?.textContent).toBe("启动环境");
  expect([...environment.options].map(({ value }) => value)).toEqual(["", shellTheme.id]);
  await chooseOption(environment, shellTheme.id);
  expect(launch).not.toHaveBeenCalled();
  await chooseOption(select("checkout"), "/srv/review");
  await chooseOption(select("position"), "up");
  await click(form.querySelector<HTMLInputElement>('input[value="codex"]')!);
  expect(environment.value).toBe("");
  expect([...environment.options].map(({ value }) => value)).toEqual(["", codexTheme.id]);
  await chooseOption(environment, codexTheme.id);
  const argumentsField = form.elements.namedItem("args") as HTMLTextAreaElement;
  argumentsField.value = "--fixture\nliteral words";
  const selection = {
    provider: "codex",
    checkoutRoot: "/srv/review",
    target: { kind: "leaf", tab: "main", leaf: "shell", direction: "up" },
    options: {
      args: ["--fixture", "literal words"],
      environment: { id: codexTheme.id, revision: codexTheme.revision },
    },
  };
  await act(() => {
    for (let count = 0; count < 2; count++)
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(launch.mock.calls).toEqual([[selection]]);
  expect(form.textContent).not.toContain("使用启动环境…");
});

test.each([false, true])(
  "桌面分栏使用原 Space 和布局版本直启，失败留在原工作区（选择环境=%s）",
  async (useEnvironment) => {
    fake.desktop = true;
    fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
    fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
    fake.data.set("homecli.workspaces.list", []);
    fake.data.set("homecli.workspaces.local.list", [space]);
    fake.data.set("homecli.layout.local.get", {
      spaceId: space.id,
      writable: true,
      version: 7,
      layout: { tabs: [{ id: "before", pane: { id: "pane", kind: "leaf", sessionId: "shell" } }] },
    });
    fake.data.set("homecli.sessions.list", [
      { id: "shell", spaceId: space.id, name: "原终端", provider: "shell", state: "exited", cwd: space.root },
    ]);
    fake.data.set("homecli.sessions.environments.list", { profiles: [shellTheme] });
    const message = "启动环境已变化，请重新选择";
    fake.call.mockImplementation(async (name) => {
      if (name === "homecli.sessions.launchInWorkspace") throw new CapabilityError("VERSION_CONFLICT", message);
      return {};
    });
    rememberSpaceSelection("fixture", space.id);
    await mount(<HomecliModule section="" onSection={() => {}} />);
    const tab = () =>
      outer.querySelector('[data-testid="homecli-workspace-tabstrip"] [role="tab"][aria-selected="true"]');
    const originalTab = tab();
    expect(originalTab?.textContent).toContain("原终端");
    const trigger = button("新建会话");
    expect(trigger.disabled).toBe(false);
    await click(trigger);
    if (useEnvironment)
      await chooseOption(
        dialog().querySelector<HTMLSelectElement>('[data-testid="launch-environment"]')!,
        shellTheme.id,
      );
    await click(button("启动会话"));
    expect(capability("homecli.sessions.launchInWorkspace")).toEqual([
      [
        "homecli.sessions.launchInWorkspace",
        {
          spaceId: space.id,
          spaceRevision: space.revision,
          baseVersion: 7,
          requestId: expect.any(String),
          target: { kind: "tab" },
          provider: "shell",
          ...(useEnvironment && { environment: { id: shellTheme.id, revision: shellTheme.revision } }),
        },
        { write: true },
      ],
    ]);
    expect(capability("homecli.sessions.launchProtected")).toHaveLength(0);
    expect(capability("homecli.sessions.environments.preview")).toHaveLength(0);
    expect(dialog()).toBeNull();
    expect(outer.querySelector('[role="alert"]')?.textContent).toBe(message);
    expect(tab()).toBe(originalTab);
  },
);

test("跨程序搜索保留各自模型与提示词，空结果回车不启动，提交只采用当前程序", async () => {
  const launch = vi.fn();
  await mount(
    <LaunchMenu
      trigger={null}
      machine="本机"
      space="开发"
      root="/app"
      destination={{ target: { kind: "tab" } }}
      detected={["claude", "codex"].map((id) => ({ id, displayName: id, installed: true }))}
      settings={emptyAgentSettings()}
      onLaunch={launch}
      onOpenSettings={() => undefined}
      onClose={() => undefined}
    />,
  );
  const form = dialog().querySelector("form")!;
  const pick = (value: string) => click(form.querySelector<HTMLInputElement>('input[value="' + value + '"]')!);
  const prompt = () => form.querySelector<HTMLTextAreaElement>("textarea[name=prompt]")!;
  const setPrompt = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(prompt(), text);
      prompt().dispatchEvent(new Event("input", { bubbles: true }));
    });
  await pick("claude");
  await pick("opus");
  await setPrompt("审阅");
  const search = form.querySelector<HTMLInputElement>('input[type="search"]')!;
  await fill(search, "no-such-program-xyz");
  const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  await act(() => void search.dispatchEvent(enter));
  expect(enter.defaultPrevented).toBe(true);
  expect(launch).not.toHaveBeenCalled();
  await fill(search, "gpt-6.2");
  await pick("gpt-6.2-sol");
  expect(form.querySelector<HTMLInputElement>('input[value="codex"]')!.checked).toBe(true);
  expect(prompt().value).toBe("");
  await setPrompt("编写");
  await pick("claude");
  expect(prompt().value).toBe("审阅");
  expect(form.querySelector<HTMLInputElement>('input[type="radio"][value="opus"]')!.checked).toBe(true);
  await pick("codex");
  await act(() => void form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(launch.mock.calls).toEqual([
    [{ provider: "codex", target: { kind: "tab" }, options: { model: "gpt-6.2-sol", prompt: "编写", fast: false } }],
  ]);
});

test("模型搜索有内容时 Esc 只需一次关闭启动表单并归还焦点", async () => {
  const launch = vi.fn();
  function Launcher() {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button type="button" ref={trigger} onClick={() => setOpen(true)}>
          新建目标标签
        </button>
        {open && (
          <LaunchMenu
            trigger={trigger.current}
            machine="box"
            space="开发"
            root="/srv/app"
            destination={{ target: { kind: "tab" } }}
            detected={[{ id: "codex", displayName: "Codex", installed: true }]}
            settings={emptyAgentSettings()}
            onLaunch={launch}
            onOpenSettings={() => undefined}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }
  await mount(<Launcher />);
  const trigger = button("新建目标标签");
  await click(trigger);
  await click(dialog().querySelector<HTMLInputElement>('input[value="codex"]')!);
  const search = dialog().querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(() => search.focus());
  await fill(search, "GPT-6.2");
  await act(() =>
    search.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true }),
    ),
  );
  expect(dialog()).not.toBeNull();
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(() => search.dispatchEvent(escape));
  expect(escape.defaultPrevented).toBe(true);
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(launch).not.toHaveBeenCalled();
});

test.each([false, true])(
  "后台刷新布局时打开启动表单，关闭后等待入口恢复可用，尊重用户的新焦点（切走=%s）",
  async (focusElsewhere) => {
    fake.desktop = true;
    fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
    fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
    fake.data.set("homecli.workspaces.list", []);
    fake.data.set("homecli.workspaces.local.list", [space]);
    fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
    rememberSpaceSelection("fixture", space.id);
    const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
    fake.fetching.add("homecli.layout.local.get");
    await render();
    const trigger = button("新建会话");
    expect(trigger.disabled).toBe(false);
    await act(() => trigger.focus());
    await click(trigger);
    const input = dialog().querySelector<HTMLInputElement>('input[name="name"]')!;
    await act(() => input.focus());
    expect(document.activeElement).toBe(input);
    fake.data.set("homecli.runtime.coreStatus", { state: "disconnected" });
    await render();
    expect(trigger.disabled).toBe(true);
    await dismiss("escape");
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(document.body);

    const anotherTrigger = button("全部会话");
    if (focusElsewhere) await act(() => anotherTrigger.focus());
    fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
    await render();
    expect(trigger.disabled).toBe(false);
    expect(document.activeElement).toBe(focusElsewhere ? anotherTrigger : trigger);
  },
);

test.each(["placed", "parked", "replaced"])(
  "从历史定位原进程，已移出布局时创建唯一标签，拒绝代次变化（%s）",
  async (state) => {
    fake.desktop = true;
    fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
    fake.data.set("homecli.workspaces.list", []);
    fake.data.set("homecli.workspaces.local.list", [space]);
    const first = { kind: "leaf", id: "first", sessionId: "other" };
    const original = { kind: "leaf", id: "original", sessionId: "source" };
    const tabs = [{ id: "one", pane: first }];
    if (state !== "parked") tabs.push({ id: "two", pane: original });
    fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 1, layout: { tabs } });
    fake.data.set(
      "homecli.sessions.list",
      [first, original].map(({ sessionId }) => ({
        id: sessionId,
        spaceId: space.id,
        cwd: space.root,
        name: sessionId,
        provider: "claude",
        state: "running",
        generation: "g1",
        terminalId: sessionId === "source" ? "t2" : "t1",
      })),
    );
    const entry = {
      historyId: "record",
      revision: "r1",
      title: "原会话",
      provider: "claude",
      nativeSessionId: "native",
      cwd: space.root,
      updatedAt: "2026-12-01",
      active: true,
    };
    const location = {
      spaceId: space.id,
      sessionId: "source",
      terminalId: "t2",
      generation: state === "replaced" ? "g2" : "g1",
      tab: state === "parked" ? null : "two",
      leaf: state === "parked" ? null : original.id,
    };
    fake.call.mockImplementation(async (name) => {
      if (name === "homecli.history.local.list")
        return { entries: [entry], nextOffset: null, skipped: 0, limitedProviders: [] };
      if (name === "homecli.history.local.read") return { messages: [], truncated: false };
      if (name === "homecli.history.locate") return location;
      if (name === "homecli.layout.local.place") {
        const saved = {
          spaceId: space.id,
          writable: true,
          version: 2,
          layout: { tabs: [...tabs, { id: "two", pane: original }] },
        };
        fake.data.set("homecli.layout.local.get", saved);
        return saved;
      }
      return {};
    });
    rememberSpaceSelection("fixture", space.id);
    await mount(<HomecliModule section="" onSection={() => {}} />);
    await click(button("工作区工具"));
    await click(toolTab("历史"));
    await click(button("查看记录 原会话"));
    await click(button("前往会话"));
    expect(capability("homecli.history.locate")[0]?.[1]).toMatchObject({
      spaceId: space.id,
      historyId: "record",
      historyRevision: "r1",
    });
    expect(capability("homecli.history.workspaceLaunch")).toHaveLength(0);
    expect(outer.querySelector('[data-testid="homecli-history"]')).toBeNull();
    expect(capability("homecli.layout.local.place")).toHaveLength(state === "parked" ? 1 : 0);
    if (state === "replaced") expect(outer.textContent).toContain("原会话已变化");
    const active = outer.querySelector('[data-testid="workspace-pane"][data-active="true"]');
    expect(active?.getAttribute("data-session-id")).toBe(state !== "replaced" ? "source" : "other");
    if (state !== "replaced") expect(document.activeElement).toBe(active);
  },
);

test("在同一检出切换分栏后，重选原生历史能看到运行中会话的定位入口", async () => {
  fake.desktop = true;
  fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set("homecli.workspaces.local.list", [space]);
  const fork = { kind: "leaf", id: "fork", sessionId: "child" };
  const restored = { kind: "leaf", id: "restored", sessionId: "source" };
  const pane = { kind: "split", id: "split", axis: "columns", ratio: 0.5, first: fork, second: restored };
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "tab", pane }] },
  });
  fake.data.set(
    "homecli.sessions.list",
    [fork, restored].map(({ sessionId }) => ({
      id: sessionId,
      spaceId: space.id,
      cwd: space.root,
      name: sessionId,
      provider: "claude",
      state: "running",
    })),
  );
  const entry = {
    historyId: "original",
    title: "Claude 原始历史",
    provider: "claude",
    nativeSessionId: "native",
    cwd: space.root,
    updatedAt: "2026-12-01",
    active: false,
    canResume: true,
  };
  const readHistory = (active: boolean) =>
    fake.data.set("homecli.history.local.list", {
      entries: [{ ...entry, active }],
      total: 1,
      nextOffset: null,
      skipped: 0,
      limitedProviders: [],
    });
  readHistory(false);
  rememberSpaceSelection("fixture", space.id);
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  await click(button("历史"));
  await click(button("查看记录 Claude 原始历史"));
  expect(button("在原目录恢复")).toBeDefined();

  // Core 探测完成时本机目录没有改变。详情必须从新查询中重新确认。
  const reads = capability("homecli.history.local.read").length;
  fake.data.set("homecli.machines.list", {
    engineHost: "fixture",
    core: { id: "late", version: "0.1.23" },
    machines: [],
  });
  await render();
  expect(capability("homecli.history.local.read")).toHaveLength(reads + 1);
  expect(button("在原目录恢复")).toBeDefined();

  readHistory(true);
  await act(() => outer.querySelector<HTMLElement>('[data-pane-id="restored"]')!.focus());
  expect(outer.querySelector('[data-testid="history-transcript"]')).toBeNull();
  await click(button("查看记录 Claude 原始历史"));
  expect(button("前往会话")).toBeDefined();
});

async function historyChoices() {
  expect(outer.querySelector('[aria-label="历史提供方"]')).toBeNull();
  await click(button("筛选历史"));
  const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="筛选历史"]')!;
  const choice = (title: string) =>
    [...dialog.querySelectorAll("button")].find((node) => node.textContent?.trim() === title)!;
  expect(dialog.querySelectorAll('[aria-pressed="true"]')).toHaveLength(4);
  await click(choice("清空"));
  return choice;
}

test("新建 Space 遮罩和 Esc 关闭后保留名称及目录，创建后清空", async () => {
  fake.call.mockResolvedValue(space);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const open = () =>
    act(() =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "n", ctrlKey: true, shiftKey: true, cancelable: true })),
    );
  const name = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作空间名称"]')!;
  const folder = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作目录"]')!;
  await open();
  await fill(folder(), "/work/inferred");
  expect(name().value).toBe("inferred");
  await fill(name(), "开发");
  await fill(folder(), "/work/example");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(name().value).toBe("开发");
  expect(folder().value).toBe("/work/example");
  await dismiss("escape");
  expect(capability("homecli.workspaces.local.save")).toHaveLength(0);
  await open();
  await click(button("创建 Space"));
  expect(capability("homecli.workspaces.local.save")).toEqual([
    ["homecli.workspaces.local.save", { name: "开发", root: "/work/example" }, { write: true }],
  ]);
  await open();
  expect(name().value).toBe("");
  expect(folder().value).toBe("");
});

test("未连接远端的 Space 菜单禁用删除并展示连接原因", async () => {
  const target = { ...space, id: "offline", name: "离线项目", machineId: "host-box" };
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.workspaces.list", [target]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, version: 0, layout: { tabs: [] }, writable: true });
  fake.data.set("homecli.machines.list", {
    machines: [{ id: target.machineId, name: "box", state: "unreachable", why: "连接超时" }],
  });

  await mount(<HomecliModule section="" onSection={() => {}} />);
  const row = outer.querySelector<HTMLButtonElement>('[data-space-id="offline"]')!;
  await act(() => row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  for (const name of ["删除 Space 配置…"]) {
    expect(items.find((entry) => entry.textContent?.trim() === name)).toMatchObject({
      disabled: true,
      title: "连接超时",
    });
  }
});

test("侧栏仅显示机器状态，Space 离线提示可打开登录入口", async () => {
  const target = { ...space, id: "offline", machineId: "host-box" };
  const machine = { id: target.machineId, name: "box", state: "needs_login", why: "SSH 凭证过期" };
  const machines = { core: { version: "0.1.22" }, machines: [machine], recent: [], engineHost: "fixture" };
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", []);
  fake.data.set("homecli.workspaces.list", [target]);
  fake.data.set("homecli.machines.list", machines);
  fake.call.mockImplementation(async (name, input) => {
    if (name === "homecli.machines.list") return machines;
    if (name === "homecli.machines.maintenance")
      return { id: (input as { id: string }).id, label: "登录 box", address: "t1", machineId: null };
    return {};
  });
  rememberSpaceSelection("fixture", target.id);
  await mount(<HomecliModule section="" onSection={() => {}} />);

  const sidebar = outer.querySelector('aside[aria-label="Home CLI 导航"] section[aria-label="box"]')!;
  expect(sidebar.querySelector("header")?.textContent).toContain("需要登录");
  expect(sidebar.textContent).not.toMatch(/SSH 凭证过期|在终端中登录|立即重试/);
  const notice = outer.querySelector(".homecli-relay-notice")!;
  expect(notice.textContent).toContain("SSH 凭证过期");
  const manage = notice.querySelector("button")!;
  expect(manage.textContent).toBe("机器管理");
  expect(manage.tabIndex).toBe(0);
  manage.focus();
  expect(document.activeElement).toBe(manage);
  await click(manage);

  const machineRow = dialog().querySelector('[data-machine-id="host-box"]')!;
  expect(document.activeElement).toBe(machineRow.querySelector("button[aria-expanded]"));
  expect(machineRow.querySelector(".homecli-machine-failure")?.textContent).toBe("SSH 凭证过期");
  const login = button("登录");
  expect(login.tabIndex).toBe(0);
  login.focus();
  expect(document.activeElement).toBe(login);
  await click(login);
  expect(capability("homecli.machines.maintenance")).toEqual([
    [
      "homecli.machines.maintenance",
      { target: { id: machine.id, name: machine.name }, action: "login", id: expect.any(String) },
      { write: true },
    ],
  ]);
  expect(dialog().querySelector('section[aria-label="登录 box"] [data-testid="homecli-pty"]')).not.toBeNull();
});

test("远端未连接显示空心点和离线提示，同代接回采用实际活动状态", async ({ onTestFinished }) => {
  const style = document.head.appendChild(document.createElement("style"));
  const entry = new FileURL("../src/ui/workbench-tools.css", import.meta.url);
  const css = postcss.parse(readFileSync(entry, "utf8"));
  css.walkAtRules("import", (rule) => {
    const local = /^"(\.\/[a-z0-9-]+\.css)"$/.exec(rule.params)?.[1];
    if (!local) throw new Error("Expected a local HomeCLI style owner");
    rule.replaceWith(...postcss.parse(readFileSync(new FileURL(local, entry), "utf8")).nodes);
  });
  style.textContent = css.toString() + "\n:root { --faint: #666; --success-text: #080; }";
  onTestFinished(() => style.remove());
  const target = { ...space, id: "offline", machineId: "host-box" };
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.workspaces.list", [target]);
  fake.data.set("homecli.layout.get", {
    spaceId: target.id,
    version: 1,
    layout: { tabs: [{ id: "tab", pane: { kind: "leaf", id: "leaf", sessionId: "shell" } }] },
    writable: false,
  });
  const machine = { id: target.machineId, name: "box", state: "unreachable", why: "连接超时" };
  fake.data.set("homecli.machines.list", { machines: [machine] });
  const terminal = { id: "shell", machineId: target.machineId, label: "构建检查", address: "box/t1", cwd: target.root };
  let ready = false;
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.layout.terminals")
      return {
        ready,
        terminals: [{ ...terminal, connection: ready ? "live" : "unknown", ...(ready && { attention: "done:7" }) }],
      };
    if (name === "homecli.machines.connect") return machine;
    if (name.startsWith("homecli.layout.")) return [];
    return {};
  });
  rememberSpaceSelection("fixture", target.id);

  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  const sidebar = outer.querySelector('aside[aria-label="Home CLI 导航"] section[aria-label="box"]')!;
  expect(sidebar.querySelector("header")?.textContent).toContain("连接失败");
  expect(sidebar.textContent).not.toMatch(/连接超时|在终端中登录|立即重试/);
  const frame = outer.querySelector(".homecli-space-frame")!;
  const notice = frame.querySelector(".homecli-relay-notice")!;
  expect(notice.previousElementSibling?.classList.contains("homecli-space-heading")).toBe(true);
  expect(frame.querySelector('[aria-label="工作区工具"]')).not.toBeNull();
  const retry = notice.querySelector("button")!;
  expect(notice.querySelector('[role="status"]')?.nextElementSibling).toBe(retry);
  expect(retry.textContent).toBe("重新连接");
  expect(notice.textContent).toContain("显示上次布局，终端状态待核对。");
  expect(notice.textContent).toContain("连接超时");
  expect(retry.tabIndex).toBe(0);
  retry.focus();
  expect(document.activeElement).toBe(retry);
  await click(retry);
  expect(capability("homecli.machines.connect")).toEqual([
    ["homecli.machines.connect", { id: machine.id, name: machine.name }, { write: true }],
  ]);
  fake.data.set("homecli.machines.list", { machines: [{ id: target.machineId, name: "box", state: "disconnected" }] });
  await render();
  const sidebarState = sidebar.querySelector(".homecli-machine-state");
  expect(sidebarState?.textContent).toBe("未连接");
  expect(sidebarState?.childElementCount).toBe(0);
  const paneStatus = () => outer.querySelector(".homecli-tabs .homecli-session-status")!;
  expect(paneStatus().getAttribute("aria-label")).toBe("待核对");
  expect(paneStatus().querySelector('.homecli-session-marker[data-state="unknown"]')).not.toBeNull();
  const renderer = outer.querySelector('[data-testid="homecli-pty"]');

  ready = true;
  fake.data.set("homecli.machines.list", { machines: [{ id: target.machineId, name: "box", state: "connected" }] });
  await render();
  expect(frame.querySelector(".homecli-relay-notice")).toBeNull();
  expect(paneStatus().getAttribute("aria-label")).toBe("未读完成");
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(renderer);

  fake.data.set("homecli.sessions.live", {
    coreId: "box-core",
    spaces: [],
    agents: [
      {
        id: "agent",
        sessionId: terminal.id,
        parentId: null,
        address: terminal.address,
        provider: "shell",
        title: terminal.label,
        activity: "running",
        machineId: target.machineId,
        spaceId: target.id,
      },
    ],
  });
  await render();
  expect(paneStatus().getAttribute("aria-label")).toBe("运行中");
});

test("归入 Space 对话框为目标选择器提供原型文案与关联标签", async () => {
  const agent: WorkbenchAgent = {
    id: "external",
    parentId: null,
    sessionId: null,
    provider: "shell",
    address: "t1",
    title: "外部 Shell",
    activity: "running",
  };
  const onAssigned = vi.fn();
  fake.call.mockResolvedValue(space);
  await mount(
    <AssignSessionDialog
      agent={agent}
      spaces={[space]}
      trigger={{ current: null }}
      onClose={() => undefined}
      onAssigned={onAssigned}
    />,
  );
  const select = dialog().querySelector("select")!;
  expect([...select.labels!].map(({ textContent }) => textContent)).toEqual(["这台机器上的 Space"]);
  expect(button("继续").disabled).toBe(true);
  await act(() => {
    select.value = space.id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await click(button("继续"));
  expect(capability("homecli.sessions.assignSpace")).toEqual([
    [
      "homecli.sessions.assignSpace",
      { agentId: agent.id, spaceId: space.id, spaceRevision: space.revision },
      { write: true },
    ],
  ]);
  expect(onAssigned).toHaveBeenCalledWith(space);
});

test("全部会话组合条件、折叠摘要与两种清除操作保留所选分组", async () => {
  fake.desktop = true;
  const open = vi.fn();
  const agents: WorkbenchAgent[] = [
    {
      id: "one",
      parentId: null,
      sessionId: "s1",
      provider: "codex",
      address: "t1",
      spaceId: space.id,
      title: "修订本机",
      activity: "action",
    },
    {
      id: "two",
      parentId: null,
      sessionId: null,
      provider: "Claude-Code",
      address: "box/t2",
      machine: "box",
      machineId: "box",
      title: "修订目标机",
      activity: "action",
      external: true,
    },
    {
      id: "three",
      parentId: "two",
      sessionId: null,
      provider: "pi",
      address: "box/t3",
      machine: "box",
      machineId: "box",
      title: "等待",
      activity: "waiting",
      controlled: true,
    },
  ];
  await mount(
    <SessionBrowser
      page={{ kind: "all" }}
      machines={[
        { id: "local", name: "本机" },
        { id: "box", name: "box" },
      ]}
      spaces={[space]}
      directories={[]}
      agents={agents}
      onOpen={open}
      footer={null}
    />,
  );
  const search = outer.querySelector<HTMLInputElement>('input[type="search"]')!;
  const pick = (value: string) => click(outer.querySelector<HTMLInputElement>(`input[value="${value}"]`)!);
  const listed = () =>
    [...outer.querySelectorAll<HTMLElement>("[data-agent-id]")].map(({ dataset }) => dataset.agentId);
  expect(document.activeElement).toBe(outer.querySelector(".homecli-session-heading h2"));
  expect(outer.querySelector(".homecli-session-crumb")?.textContent).toContain("会话");
  expect(
    [...outer.querySelectorAll<HTMLElement>("[data-provider-icon]")].map(({ dataset }) => dataset.providerIcon).sort(),
  ).toEqual(["claude", "codex", "pi"]);
  expect(outer.querySelector('[data-agent-id="two"] .homecli-session-branch')).toBeNull();
  expect(outer.querySelector('[data-agent-id="three"] .homecli-session-branch')?.getAttribute("aria-hidden")).toBe(
    "true",
  );
  expect(outer.querySelector('[data-agent-id="one"]')?.textContent).not.toContain("受控任务");
  expect(outer.querySelector('[data-agent-id="two"]')?.textContent).toContain("外部");
  expect(outer.querySelector('[data-agent-id="three"]')?.textContent).toContain("受控任务");
  const nested = outer.querySelector('[data-agent-id="three"]')!;
  await click(button("收起子 Agent"));
  expect(nested.closest("[inert]")).not.toBeNull();
  await click(button("展开子 Agent"));
  expect(outer.querySelector('[data-agent-id="three"]')).toBe(nested);
  expect(nested.closest("[inert]")).toBeNull();
  expect(open).not.toHaveBeenCalled();
  await fill(search, "修订");
  await click(button("筛选会话 · 筛选"));
  await pick("action");
  await pick("box");
  const toggle = button("筛选会话 · 待处理 · box");
  await click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(toggle.dataset.applied).toBe("true");
  expect(listed()).toEqual(["two"]);
  await pick("space");
  expect(listed()).toEqual(["two"]);
  await click(outer.querySelector<HTMLElement>('[data-agent-id="two"]')!);
  expect(open).toHaveBeenCalledWith(agents[1], outer.querySelector('[data-agent-id="two"]'));
  await click(toggle);
  await click(button("清除筛选"));
  expect(search.value).toBe("修订");
  expect(listed().sort()).toEqual(["one", "two"]);
  await fill(search, "不存在");
  await click(button("清空搜索与筛选"));
  expect(document.activeElement).toBe(search);
  expect(search.value).toBe("");
  expect(outer.querySelector<HTMLInputElement>('input[value="space"]')?.checked).toBe(true);
  expect(listed().sort()).toEqual(["one", "three", "two"]);
});

test("未归类标明外部发现和程序，行末箭头与原终端共用入口", async () => {
  fake.desktop = true;
  const open = vi.fn();
  const machine = { id: "host-box", name: "box" };
  const directory = { id: "directory", name: "ops", root: "/srv/ops", machineId: machine.id };
  const agent: WorkbenchAgent = {
    id: "one",
    parentId: null,
    sessionId: null,
    provider: "pi",
    address: "box/t2",
    machineId: machine.id,
    title: "部署检查",
    activity: "waiting",
    spaceId: directory.id,
    external: true,
  };
  const other = { ...directory, id: "other", machineId: "other-machine" };
  const render = (state: string) =>
    mount(
      <SessionBrowser
        page={{ kind: "inbox", machine }}
        machines={[{ ...machine, state }]}
        spaces={[]}
        directories={[directory, other]}
        agents={[agent, { ...agent, id: "other", spaceId: other.id, machineId: other.machineId }]}
        onOpen={open}
        footer={null}
      />,
    );
  await render("connected");
  expect(outer.querySelector(".homecli-session-crumb")?.textContent).toContain("外部发现");
  expect(document.activeElement?.textContent).toBe("未归类");
  expect(outer.querySelector('.homecli-inbox-heading-row [role="status"]')?.textContent).toBe("已连接");
  expect(outer.querySelector(".homecli-inbox-summary")?.textContent).toContain("机器 · box／1 个活跃会话");
  const row = outer.querySelector<HTMLButtonElement>('[data-agent-id="one"]')!;
  expect(row.textContent).toContain("Pi · box/t2");
  expect(row.querySelector('[data-provider-icon="pi"]')).not.toBeNull();
  expect(row.querySelector(".homecli-session-enter")?.getAttribute("aria-hidden")).toBe("true");
  await click(row);
  expect(open).toHaveBeenCalledExactlyOnceWith(agent, row);
  await render("disconnected");
  const connection = outer.querySelector('.homecli-inbox-heading-row [role="status"]')!;
  expect(connection.textContent).toBe("未连接");
  expect(connection.getAttribute("data-state")).toBe("disconnected");
  expect(connection.querySelector('.homecli-machine-dot[aria-hidden="true"]')).not.toBeNull();
  expect(outer.querySelector(".homecli-inbox-summary")?.textContent).toContain("1 个上次可见 · 待核对");
});

test("缺少机器绑定的远端 Space 不会出现本机更新入口", async () => {
  const noop = () => undefined;
  const manage = vi.fn();
  const actions: SpaceActions = {
    select: noop,
    edit: noop,
    visibility: noop,
    remove: noop,
    manage,
    worktree: noop,
    checkout: noop,
    session: noop,
  };
  const render = (remote: boolean) =>
    mount(
      <SpaceActionsMenu
        space={{ ...space, machineId: "ab12cd34ef56" }}
        remote={remote}
        localHcVersion="0.1.22"
        actions={actions}
        writable
        canMaintain
      />,
    );
  await render(true);
  await click(button("开发 的 Space 操作"));
  const menu = document.querySelector('[role="menu"][aria-label="开发 的 Space 操作"]')!;
  expect(menu.querySelector('[aria-label="检测与更新"]')).toBeNull();
  await render(false);
  expect(menu.querySelector('[aria-label="检测与更新"]')).not.toBeNull();
  expect(menu.querySelector(".homecli-space-menu-machine")?.textContent).toContain("机器管理 · 服务版本 0.1.22");
  expect(menu.querySelector(".homecli-space-menu-title code")?.getAttribute("title")).toBe(space.root);
  await click(menu.querySelector<HTMLButtonElement>('[aria-label="管理机器 本机"]')!);
  await vi.waitFor(() => expect(manage).toHaveBeenCalledExactlyOnceWith("local", expect.any(HTMLElement)));
});

test.each(["homecli.machines.options", "homecli.machines.open"])(
  "机器管理等待 %s 时 Escape 归焦入口，旧请求不影响重开",
  async (slow) => {
    fake.desktop = true;
    const machines = { engineHost: "fixture", core: null, machines: [], recent: [] };
    fake.data.set("homecli.machines.list", machines);
    fake.data.set("homecli.workspaces.local.list", [space]);
    fake.data.set("homecli.layout.local.get", { spaceId: space.id, version: 0, layout: { tabs: [] }, writable: true });
    let release!: (value: unknown) => void;
    const delayed = new Promise((resolve) => {
      release = resolve;
    });
    fake.call.mockImplementation(async (name) => {
      if (name === slow && capability(slow).length === 1) return delayed;
      if (name === "homecli.machines.options") return { aliases: [], sshAvailable: true, platform: "win32" };
      if (name === "homecli.machines.list") return machines;
      return {};
    });
    await mount(<HomecliModule section="" onSection={() => {}} />);
    const manage = button("机器管理");
    manage.focus();
    await click(manage);
    expect(capability(slow)).toHaveLength(1);
    expect(button("添加机器").disabled).toBe(true);
    dialog().querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!.focus();
    await dismiss("escape");
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(manage);
    await click(manage);
    const reopened = dialog();
    expect(button("添加机器").disabled).toBe(false);
    await act(async () => release({ aliases: [], sshAvailable: false, platform: "linux" }));
    expect(dialog()).toBe(reopened);
    expect(dialog().textContent).not.toContain("缺少 OpenSSH");
    expect(capability("homecli.machines.open")).toHaveLength(slow === "homecli.machines.open" ? 2 : 1);
  },
);

test("机器管理写入期间仍阻止 Escape 关闭", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.machines.add") {
      await pending;
      return { kind: "added" };
    }
    return { engineHost: "fixture", core: null, machines: [], recent: [], aliases: [] };
  });
  await mount(<HcMachinesDialog desktop />);
  await click(button("机器管理"));
  await click(button("添加机器"));
  await fill(dialog().querySelector<HTMLInputElement>('input[name="target"]')!, "fixture");
  await click(button("添加"));
  expect(capability("homecli.machines.add")).toHaveLength(1);
  await dismiss("escape");
  expect(dialog().getAttribute("aria-busy")).toBe("true");
  await act(async () => finish());
  await dismiss("escape");
  expect(dialog()).toBeNull();
});

test("机器管理在收起的本机行提供检测图标", async () => {
  fake.desktop = true;
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.machines.list")
      return { core: { version: "0.1.22" }, machines: [], recent: [], engineHost: "fixture" };
    if (name === "homecli.machines.options") return { aliases: [], sshAvailable: true, platform: "linux" };
    if (name === "homecli.machines.checkUpdate") return { phase: "latest", version: "0.1.22", latest: "0.1.22" };
    return {};
  });
  await mount(<HcMachinesDialog desktop />);
  const manage = button("机器管理");
  expect(manage.querySelector("svg.lucide-server")).not.toBeNull();
  await click(manage);
  const row = dialog().querySelector('[data-machine-id="local"]')!;
  expect(row.querySelector("details")).toBeNull();
  expect(row.textContent).not.toContain("删除机器");
  const summary = row.querySelector('button[aria-expanded="false"]')!;
  expect(summary.textContent).toContain("本机终端服务");
  expect(summary.getAttribute("data-button-layout")).toBe("disclosure");
  expect(summary.querySelector(':scope > .hu-motion-chevron[aria-hidden="true"]')).not.toBeNull();
  expect(summary.querySelector("button")).toBeNull();
  const check = row.querySelector<HTMLButtonElement>('button[aria-label="检测与更新"]')!;
  expect(check.getAttribute("data-row-action")).toBe("always");
  expect(check.textContent).toBe("");
  await click(check);
  expect(capability("homecli.machines.checkUpdate")).toEqual([["homecli.machines.checkUpdate", {}, { write: true }]]);
  expect(summary.getAttribute("aria-expanded")).toBe("false");
  const add = button("添加机器");
  const form = dialog().querySelector<HTMLFormElement>('form[aria-label="添加机器"]')!;
  expect(form.closest("[hidden]")).not.toBeNull();
  await click(add);
  expect(add.getAttribute("aria-expanded")).toBe("true");
  expect(form.closest("[hidden]")).toBeNull();
  expect(document.activeElement).toBe(form.querySelector("select"));
});

test("机器管理区分连接失败、未连接、正在连接与登录，并收拢维护操作", async () => {
  const machines = ["unreachable", "disconnected", "connecting", "needs_login", "host_key"].map((state) => ({
    id: `host-${state}`,
    name: state,
    target: `${state}.example`,
    version: "0.1.22",
    state,
    why: state === "unreachable" ? "SSH 连接超时" : undefined,
  }));
  fake.desktop = true;
  fake.call.mockImplementation(async (name) =>
    name === "homecli.machines.list"
      ? { core: { version: "0.1.22" }, machines, recent: [], engineHost: "fixture" }
      : {},
  );
  await mount(<HcMachinesDialog desktop requestedMachine={{ id: "local", request: "open" }} />);
  const row = (state: string) => dialog().querySelector(`[data-machine-id="host-${state}"]`)!;
  expect(row("unreachable").querySelector("button[aria-expanded]")?.textContent).toContain("连接失败");
  expect(row("unreachable").textContent).toContain("SSH 连接超时");
  expect(row("unreachable").querySelector('[aria-label="重试连接 unreachable"]')).not.toBeNull();
  expect(row("disconnected").querySelector("button[aria-expanded]")?.textContent).toContain("未连接");
  expect(row("disconnected").querySelector('[aria-label="连接 disconnected"]')).not.toBeNull();
  expect(row("connecting").querySelector<HTMLButtonElement>('[aria-label="连接 connecting"]')?.disabled).toBe(true);
  expect(row("needs_login").querySelector('[aria-label="连接 needs_login"]')).toBeNull();
  expect(row("needs_login").textContent).toContain("登录");
  expect(row("host_key").textContent).toContain("确认指纹");
  const maintenance = row("unreachable").querySelector<HTMLButtonElement>('button[aria-expanded="false"]')!;
  expect(row("unreachable").textContent).not.toContain("打开 Shell");
  await click(maintenance);
  expect(maintenance.getAttribute("aria-expanded")).toBe("true");
  expect(row("unreachable").textContent).toContain("打开 Shell");
  expect(row("unreachable").textContent).toContain("检测与更新");
});

const failedMachine = {
  id: "host-ubuntu26",
  name: "ubuntu26",
  state: "unreachable",
  target: "fixture",
  why: "连接超时",
};
const inventory = {
  core: { id: "fixture-core", version: "0.1.23" },
  engineHost: "fixture",
  machines: [failedMachine],
  recent: [{ id: "session", address: "t1", label: "登录" }],
};

test("连接失败行直接删除，取消和 Esc 不写入，确认只提交一次并刷新列表和本机定位", async () => {
  const changed = vi.fn();
  let removed = false;
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.machines.list") return removed ? { ...inventory, machines: [] } : inventory;
    if (name === "homecli.machines.change") removed = true;
    return { ok: true };
  });
  await mount(<HcMachinesDialog desktop requestedMachine={{ id: "local", request: "open" }} onChanged={changed} />);
  const row = dialog().querySelector('[data-machine-id="host-ubuntu26"]')!;
  const trigger = button("删除机器 ubuntu26");
  expect(row.contains(trigger)).toBe(true);
  expect(trigger.closest("details, [hidden]")).toBeNull();
  expect(trigger.querySelector("svg")).not.toBeNull();
  expect(row.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe("false");
  const recent = button("近期终端");
  const list = document.getElementById(recent.getAttribute("aria-controls")!)!;
  expect(list.hidden).toBe(true);
  await click(recent);
  expect(recent.getAttribute("aria-expanded")).toBe("true");
  expect(list.hidden).toBe(false);
  for (const cancel of ["取消", "Esc"]) {
    await click(trigger);
    const confirmation = button("确认删除").closest("dialog")!;
    expect(confirmation.textContent).toContain("删除机器「ubuntu26」");
    expect(confirmation.textContent).toContain("远端文件和 SSH 主机配置均保留");
    expect(document.activeElement).toBe(button("取消"));
    if (cancel === "取消") await click(button("取消"));
    else
      await act(async () => {
        confirmation.dispatchEvent(new Event("cancel", { cancelable: true }));
      });
    expect(document.activeElement).toBe(trigger);
    expect(capability("homecli.machines.change")).toHaveLength(0);
  }
  rememberSpaceSelection("fixture", "remote");
  fake.qc.getQueryData
    .mockReturnValueOnce([{ ...space, id: "remote", machineId: failedMachine.id }])
    .mockReturnValueOnce([{ ...space, hidden: true, id: "hidden" }, { ...space, root: "", id: "missing" }, space]);
  await click(trigger);
  const confirm = button("确认删除");
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  expect(capability("homecli.machines.change")).toEqual([
    [
      "homecli.machines.change",
      { action: "remove", target: { id: failedMachine.id, name: failedMachine.name } },
      { write: true },
    ],
  ]);
  expect(row.isConnected).toBe(false);
  expect(document.activeElement).toBe(dialog().querySelector('[data-machine-id="local"] button[aria-expanded]'));
  expect(readSpaceSelection("fixture")).toBe(space.id);
  expect(changed).toHaveBeenCalledWith(failedMachine.id);
  expect(fake.qc.setQueryData).toHaveBeenCalledWith(
    ["fixture", "homecli.machines.list", {}],
    expect.objectContaining({ machines: [] }),
  );
});

test.each([true, false])("删除报错后重查，在册状态为 %s 时按实际列表恢复入口", async (registered) => {
  let attempted = false;
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.machines.list") return attempted && !registered ? { ...inventory, machines: [] } : inventory;
    if (name === "homecli.machines.change") {
      attempted = true;
      throw new Error("删除响应丢失");
    }
    return {};
  });
  await mount(<HcMachinesDialog desktop requestedMachine={{ id: "local", request: "open" }} />);
  await click(button("删除机器 ubuntu26"));
  await click(button("确认删除"));
  expect(dialog().textContent).toContain("删除响应丢失");
  expect(capability("homecli.machines.list")).toHaveLength(2);
  expect(capability("homecli.machines.change")).toHaveLength(1);
  expect(Boolean(button("删除机器 ubuntu26"))).toBe(registered);
  if (registered) expect(button("删除机器 ubuntu26").disabled).toBe(false);
});

test.each([
  { desktop: true, readOnly: true, allowed: true, reason: "资料库只读" },
  { desktop: false, readOnly: false, allowed: false, reason: "桌面应用" },
  { desktop: true, readOnly: false, allowed: false, reason: "没有机器管理权限" },
])("限制管理时说明 $reason 并隐藏删除操作", async ({ desktop, readOnly, allowed, reason }) => {
  fake.data.set("vault.info", { readOnly });
  fake.data.set("homecli.machines.change", allowed);
  fake.call.mockImplementation(async () => inventory);
  await mount(<HcMachinesDialog desktop={desktop} />);
  await click(button("机器管理"));
  expect(dialog().textContent).toContain("ubuntu26");
  expect(dialog().textContent).toContain(reason);
  expect(dialog().querySelector('[aria-label^="删除机器"]')).toBeNull();
  expect(capability("homecli.machines.open")).toHaveLength(0);
});

test("关闭时保留同标签邻叶，依次选择右邻、左邻与空态", () => {
  const tabs = ["a", "b", "c"].map((id) => ({ id, pane: { kind: "leaf" as const, id, sessionId: id } }));
  const before = { tabs };
  expect(closeDestination(before, { tabs: [tabs[0]!, tabs[2]!] }, "b", "b")?.tab).toBe("c");
  expect(closeDestination(before, { tabs: [tabs[0]!] }, "b", "b")?.tab).toBe("a");
  expect(closeDestination(before, { tabs: [] }, "b", "b")).toBeNull();
});

test("关闭响应丢失后沿用预检代次，拒绝复用同一标签的新会话", async () => {
  const key = "test-lost-close";
  let sessionId = "original";
  const call = vi.fn(async (name: string) => {
    if (name.endsWith("Preview"))
      return { confirmation: "verified", terminals: [{ action: "terminate", sessionId, generation: "g1" }] };
    throw new Error("连接已断开");
  });
  const engine = { call } as unknown as Parameters<typeof closeWorkspace>[0];
  const input = {
    spaceId: "demo",
    baseVersion: 1,
    selection: { kind: "tabs" as const, ids: ["tab"] },
    controls: { original: "secret" },
  };
  await expect(closeWorkspace(engine, false, input, key)).rejects.toThrow("连接已断开");
  const intent = pendingClose(key)!;
  expect(intent.generations).toEqual({ original: "g1" });
  expect(intent.controls).toBeUndefined();
  sessionId = "replacement";
  await expect(closeWorkspace(engine, false, intent, key, true)).rejects.toThrow("原标签的会话已变化");
  expect(call.mock.calls.filter(([name]) => name.endsWith(".close"))).toHaveLength(1);
  expect(pendingClose(key)).toBeUndefined();
});

test("任务停止复用原运行，不发完成请求，重查不重复停止", async () => {
  const stop = { taskId: "task", runId: "run", dispatchId: "dispatch", stopId: "stop" };
  const call = vi.fn(async (name: string) =>
    name.endsWith("Preview")
      ? { confirmation: "verified", terminals: [{ action: "stop-task", stop }] }
      : { results: [{ state: "running" }] },
  );
  const engine = { call } as unknown as Parameters<typeof closeWorkspace>[0];
  const input = {
    spaceId: "demo",
    baseVersion: 1,
    selection: { kind: "space" as const },
    generations: { session: "original" },
  };
  await closeWorkspace(engine, false, input, "test-close");
  await closeWorkspace(engine, false, input, "test-close", true);
  expect(call.mock.calls.map(([name]) => name).filter((name) => name.startsWith("tasks."))).toEqual([
    "tasks.dispatch.stop",
    "tasks.dispatch.stop.read",
  ]);
  expect(call).toHaveBeenLastCalledWith("homecli.layout.local.close", expect.objectContaining({ inspect: true }), {
    write: true,
  });
});

test("首次停止未送达服务时，核对返回 NOT_FOUND 会清除滞留关闭意图允许重试", async () => {
  const stop = { taskId: "task", runId: "run", dispatchId: "dispatch", stopId: "stop-unsent" };
  const key = "test-close-unsent";
  let dropped = true;
  const call = vi.fn(async (name: string) => {
    if (name.endsWith("Preview"))
      return {
        confirmation: "verified",
        terminals: [{ sessionId: "session", generation: "g1", action: "stop-task", stop }],
      };
    if (name === "tasks.dispatch.stop" && dropped) {
      dropped = false;
      throw new Error("连接断开");
    }
    if (name === "tasks.dispatch.stop.read") throw new CapabilityError("NOT_FOUND", "未找到停止记录");
    return { results: [{ state: "ended" }] };
  });
  const engine = { call } as unknown as Parameters<typeof closeWorkspace>[0];
  const input = {
    spaceId: "demo",
    baseVersion: 1,
    selection: { kind: "tabs" as const, ids: ["tab-a"] },
    generations: { session: "g1" },
  };
  await expect(closeWorkspace(engine, false, input, key)).rejects.toThrow("连接断开");
  expect(pendingClose(key)).toBeDefined();
  await expect(closeWorkspace(engine, false, pendingClose(key)!, key, true)).rejects.toThrow("原停止请求未送达服务");
  expect(pendingClose(key)).toBeUndefined();
});

test("临时附着断线后保留原终端画面，重新连接等待新的控制租约", async () => {
  const agent: WorkbenchAgent = {
    id: "original",
    sessionId: null,
    parentId: null,
    address: "box/t3",
    machineId: "host-box",
    activity: "running",
    title: "原 Shell",
    provider: "shell",
  };
  const render = (offline: boolean) =>
    mount(
      <LiveWorkspaceTerminal
        selection={{ agent, owner: space, connection: "same", sessionId: "session", request: "focus", coreId: "core" }}
        visible
        endpoint={{
          baseUrl: "http://127.0.0.1",
          vaultId: "fixture",
          host: {
            kind: "browser" as const,
            sessionId: "test-session",
            draftScopeId: "test-draft-scope",
            generation: "test-generation",
          },
        }}
        ended={false}
        offline={offline}
        onClose={() => undefined}
        onReconnect={() => undefined}
      />,
    );
  await render(false);
  await act(() => {
    const terminal = fake.terminalView.mock.lastCall![0];
    terminal.onConnectionStateChange?.("open");
    terminal.onTerminalControl?.({ id: "old", canInput: true });
  });
  expect(outer.textContent).toContain("已附着 · 可交互输入");
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  await render(true);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  expect(terminal?.getAttribute("data-paused")).toBe("true");
  expect(outer.textContent).toContain("待核对");
  await render(false);
  expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  expect(terminal?.getAttribute("data-paused")).toBe("false");
  expect(outer.textContent).toContain("正在附着");
  expect(outer.textContent).not.toContain("已附着 · 可交互输入");
});

test("外部终端只读观察，返回不结束进程", async () => {
  fake.desktop = true;
  fake.call.mockImplementation(async (name) =>
    name === "homecli.sessions.attach" ? { sessionId: "session" } : { ok: true },
  );
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 1, layout: { tabs: [] } });
  fake.data.set("homecli.sessions.live", {
    coreId: "fixture-core",
    spaces: [],
    agents: [
      {
        id: "agent",
        sessionId: null,
        external: true,
        parentId: null,
        address: "t1",
        provider: "shell",
        title: "原终端",
        spaceId: space.id,
        activity: "running",
      },
    ],
  });
  await mount(<HomecliModule section="" onSection={() => {}} />);
  await click(button("展开 开发 项目"));
  await click(outer.querySelector<HTMLButtonElement>('[data-testid="space-session"]')!);
  expect([...outer.querySelectorAll("h2")].filter((element) => element.textContent === space.name)).toHaveLength(1);
  expect(fake.terminalView.mock.lastCall?.[0].observe).toBe(true);
  expect(outer.querySelector("[data-close-tab]")).toBeNull();
  await click(button("返回"));
  expect(capability("homecli.layout.local.close")).toHaveLength(0);
});

test("仅 Windows Engine 本机 Shell 重排光标行，宿主信息到达后保留原终端", async () => {
  const first = {
    id: "one",
    spaceId: space.id,
    name: "本机终端",
    provider: "shell",
    terminalId: "t1",
    state: "running",
  };
  const second = { ...first, id: "two", name: "助手", provider: "codex", terminalId: "t2" };
  const leaf = (sessionId: string) => ({ kind: "leaf", id: "pane-" + sessionId, sessionId });
  const pane = {
    kind: "split",
    id: "divider",
    axis: "columns",
    ratio: 0.5,
    first: leaf(first.id),
    second: leaf(second.id),
  };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "tab", pane }] },
  });
  fake.data.set("homecli.sessions.list", [first, second]);
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  const display = (id: string) =>
    fake.terminalView.mock.calls.findLast(([props]) => props.sessionId === id)![0].displayOptions;
  await render();
  const original = outer.querySelector('[data-pane-id="pane-one"] [data-testid="homecli-pty"]');
  expect(original).not.toBeNull();
  expect(display(first.id)?.reflowCursorLine).toBeUndefined();
  for (const os of ["win32", "linux", "darwin"]) {
    fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [], local: { os } });
    await render();
    expect(outer.querySelector('[data-pane-id="pane-one"] [data-testid="homecli-pty"]')).toBe(original);
    expect(display(first.id)?.reflowCursorLine).toBe(os === "win32" ? true : undefined);
    expect(display(second.id)?.reflowCursorLine).toBeUndefined();
  }
});

test("关闭最后一个会话不被迟到导航选回", async () => {
  const session = {
    id: "shell",
    spaceId: space.id,
    name: "原终端",
    cwd: space.root,
    provider: "shell",
    terminalId: "t1",
    state: "running",
    generation: "g1",
  };
  const before = {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "main", pane: { kind: "leaf", id: "pane", sessionId: session.id } }] },
  };
  const after = { ...before, version: 2, layout: { tabs: [] } };
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", before);
  fake.data.set("homecli.sessions.list", [session]);
  rememberSpaceSelection("fixture", space.id);
  rememberSpaceFocus("fixture", space.id, { tab: "main", leaf: "pane", sessionId: session.id });
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.layout.local.closePreview")
      return { confirmation: "verified", terminals: [{ action: "terminate", address: "t1", generation: "g1" }] };
    if (name === "homecli.layout.local.close") {
      fake.data.set("homecli.layout.local.get", after);
      return { ...after, results: [{ address: "t1", name: session.name, state: "ended" }] };
    }
    return fake.data.get(name) ?? {};
  });
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  await click(outer.querySelector<HTMLButtonElement>('[data-close-tab="main"]')!);
  expect(capability("homecli.layout.local.close")).toHaveLength(1);
  expect(capability("homecli.layout.local.close")[0]?.[1]).toMatchObject({
    confirmation: "verified",
    generations: { shell: "g1" },
  });
  await mount(<div />);
  fake.data.set("homecli.sessions.list", [{ ...session }]);
  await render();
  expect(outer.querySelector(".homecli-workspace-empty")?.textContent).toContain("新建会话");
  expect(outer.querySelector("[data-close-tab]")).toBeNull();
  expect(capability("homecli.layout.local.place")).toHaveLength(0);
});

test("本机进程退出后原标签显示已结束，另一标签仍显示运行中并可打开", async () => {
  const first = {
    id: "one",
    spaceId: space.id,
    name: "第一终端",
    provider: "shell",
    terminalId: "t1",
    state: "running",
  };
  const second = { ...first, id: "two", name: "第二终端", terminalId: "t2" };
  const tabs = [first, second].map(({ id }) => ({ id, pane: { kind: "leaf", id: `pane-${id}`, sessionId: id } }));
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 1, layout: { tabs } });
  fake.data.set("homecli.sessions.list", [first, second]);
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await render();
  const tab = (name: string) =>
    outer.querySelector<HTMLButtonElement>(`[data-testid="workspace-tab"][aria-label="${name}"]`)!;
  expect(tab(first.name).querySelector(".homecli-session-status")?.getAttribute("aria-label")).toBe("运行中");
  const firstPane = outer.querySelector('[data-pane-id="pane-one"]')!;
  expect(firstPane.querySelector('[data-testid="homecli-pty"]')).not.toBeNull();

  fake.data.set("homecli.sessions.list", [
    { ...first, state: "exited", exitCode: 126, waiting: { active: true, kind: "permission", msg: null } },
    second,
  ]);
  await render();
  expect(tab(first.name).querySelector(".homecli-session-status")?.getAttribute("aria-label")).toBe("已结束");
  expect(tab(first.name).title).toContain("已结束");
  expect(tab(first.name).querySelector('[data-testid="session-waiting"]')).toBeNull();
  expect(firstPane.textContent).toContain("这个会话已经结束（退出码 126）");
  expect(firstPane.textContent).toContain("启动程序或依赖未能执行");
  expect(capability("homecli.sessions.output")).toHaveLength(0);
  fake.call.mockResolvedValueOnce({ text: "无法启动示例程序", complete: true });
  await click(firstPane.querySelector<HTMLButtonElement>(".homecli-exit-output button")!);
  expect(capability("homecli.sessions.output")[0]?.[1]).toEqual({ id: first.id, lines: 40 });
  expect(firstPane.querySelector("pre")?.textContent).toBe("无法启动示例程序");
  expect(firstPane.querySelector('[data-testid="homecli-pty"]')).toBeNull();

  expect(tab(second.name).querySelector(".homecli-session-status")?.getAttribute("aria-label")).toBe("运行中");
  await click(tab(second.name));
  expect(outer.querySelector('[data-pane-id="pane-two"] [data-testid="homecli-pty"]')).not.toBeNull();
});

test.each(["full", "reduced"] as const)(
  "切离保活的 HomeCLI 时立即退出模态并保留终端与 Space 草稿（%s）",
  async (motion) => {
    const animations = installFakeAnimate();
    fake.data.set("homecli.workspaces.local.list", [space]);
    fake.data.set("homecli.layout.local.get", {
      spaceId: space.id,
      writable: true,
      version: 1,
      layout: { tabs: [{ id: "tab", pane: { kind: "leaf", id: "pane", sessionId: "session" } }] },
    });
    fake.data.set("homecli.sessions.list", [
      {
        id: "session",
        spaceId: space.id,
        provider: "codex",
        name: "开发终端",
        state: "running",
        terminalId: "terminal",
      },
    ]);
    const switchTo = (activeKey: string) =>
      mount(
        <CrossfadeSwitch
          activeKey={activeKey}
          panes={[
            {
              key: "homecli",
              node: <HomecliModule section="" onSection={() => {}} active={activeKey === "homecli"} />,
            },
            { key: "other", node: <button type="button">新模块</button> },
          ]}
        />,
        motion,
      );
    await switchTo("homecli");
    const terminal = outer.querySelector('[data-testid="homecli-pty"]');
    expect(terminal).not.toBeNull();
    await act(() =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "n", ctrlKey: true, shiftKey: true, cancelable: true })),
    );
    await fill(dialog().querySelector<HTMLInputElement>('[aria-label="工作空间名称"]')!, "未保存 Space");
    await fill(dialog().querySelector<HTMLInputElement>('[aria-label="工作目录"]')!, "/work/draft");
    await switchTo("other");
    expect(outer.querySelector('[data-pane="other"][data-layer="active"]')).not.toBeNull();
    expect(dialog()).toBeNull();
    if (motion === "full")
      expect(
        animations.some(({ target, state }) => target.getAttribute("data-pane") === "homecli" && state === "running"),
      ).toBe(true);
    expect(terminal?.isConnected).toBe(true);
    await switchTo("homecli");
    expect(dialog().querySelector<HTMLInputElement>('[aria-label="工作空间名称"]')?.value).toBe("未保存 Space");
    expect(dialog().querySelector<HTMLInputElement>('[aria-label="工作目录"]')?.value).toBe("/work/draft");
    expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  },
);

test("添加机器关闭后恢复目标及名称，添加成功清空草稿", async () => {
  fake.call.mockImplementation(async (name) =>
    name === "homecli.machines.add"
      ? { kind: "added" }
      : { engineHost: "fixture", core: null, machines: [], recent: [], aliases: [] },
  );
  await mount(<HcMachinesDialog desktop />);
  const open = async () => {
    await click(button("机器管理"));
    await click(button("添加机器"));
  };
  const input = (name: string) => dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  await open();
  await fill(input("target"), "ssh-fixture");
  await fill(input("name"), "developer");
  await fill(input("session"), "develop");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(input("target").value).toBe("ssh-fixture");
  expect(input("name").value).toBe("developer");
  expect(input("session").value).toBe("develop");
  await dismiss("escape");
  expect(capability("homecli.machines.add")).toHaveLength(0);
  await open();
  await click(button("添加"));
  expect(capability("homecli.machines.add")).toHaveLength(1);
  expect(input("target").value).toBe("");
  expect(input("name").value).toBe("");
});

test("当前设备重开同一 Vault 的 Space 和标签，隐藏或待绑定选择打开可选列表", async () => {
  const another = { ...space, id: "another", name: "另一个项目", colorSlot: 1 };
  const layout = (tab: string, leaf: string, sessionId: string) => ({
    id: tab,
    pane: { id: leaf, kind: "leaf", sessionId },
  });
  fake.data.set("homecli.workspaces.local.list", [space, another]);
  fake.data.set("homecli.layout.local.get", {
    spaceId: another.id,
    writable: true,
    version: 1,
    layout: { tabs: [layout("first", "first-pane", "one"), layout("second", "second-pane", "two")] },
  });
  fake.data.set("homecli.sessions.list", [
    { id: "one", spaceId: another.id, name: "第一终端", provider: "shell" },
    { id: "two", spaceId: another.id, name: "第二终端", provider: "shell" },
  ]);
  rememberSpaceSelection("fixture", another.id);
  rememberSpaceFocus("fixture", another.id, { tab: "second", leaf: "second-pane", sessionId: "two" });
  rememberSpaceSelection("other-vault", space.id);
  const module = (key: string) => mount(<HomecliModule key={key} section="" onSection={() => {}} />);
  await module("reopen");
  expect(outer.querySelector(".homecli-space-heading h2")?.textContent).toBe("另一个项目");
  expect(
    outer.querySelector('[data-testid="homecli-workspace-tabstrip"] [role="tab"][aria-selected="true"]')?.textContent,
  ).toContain("第二终端");
  expect(readSpaceSelection("other-vault")).toBe(space.id);
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);

  fake.data.set("homecli.workspaces.local.list", [space, { ...another, hidden: true }]);
  await module("hidden");
  expect(outer.querySelector(".homecli-space-heading")).toBeNull();
  expect(outer.textContent).toContain("重新显示 另一个项目");

  rememberSpaceSelection("fixture", another.id);
  fake.data.set("homecli.workspaces.local.list", [
    space,
    { ...another, root: "", binding: { status: "needs-binding", reason: "missing" } },
  ]);
  await module("unbound");
  expect(outer.querySelector(".homecli-space-heading")).toBeNull();
  expect(outer.textContent).toContain("另一个项目");
});

test("从另一个项目直接选中工作树，定位目标项目的活动分栏", async () => {
  const other = { ...space, id: "other", name: "另一个项目", root: "/other", revision: 2 };
  const main = { root: other.root, branch: "main", head: null, primary: true, availability: "available" };
  const review = { ...main, root: "/linked", branch: "review", primary: false };
  const first = { kind: "leaf", id: "left", sessionId: "main" };
  const second = { kind: "leaf", id: "right", sessionId: "review" };
  const pane = { kind: "split", id: "split", axis: "columns", ratio: 0.5, first, second };
  const sessions = [main, review].map(({ branch, root }) => ({
    id: branch,
    spaceId: other.id,
    name: branch,
    cwd: root + "/src",
    provider: "shell",
    terminalId: "t-" + branch,
    state: "running",
  }));
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  fake.data.set("homecli.machines.list", { engineHost: "fixture", machines: [] });
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set("homecli.workspaces.local.list", [space, other]);
  fake.data.set("homecli.workspaces.local.gitSummary", { branch: "main" });
  fake.data.set("homecli.workspaces.local.worktree.list", {
    repository: space.root,
    worktrees: [{ ...main, root: space.root }],
  });
  fake.data.set("homecli.workspaces.local.worktree.list:other", { repository: other.root, worktrees: [main, review] });
  fake.data.set("homecli.layout.local.get", { spaceId: space.id, writable: true, version: 0, layout: { tabs: [] } });
  fake.data.set("homecli.layout.local.get:other", {
    spaceId: other.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "tab", pane }] },
  });
  fake.data.set("homecli.sessions.list", sessions);
  fake.data.set("homecli.sessions.live", {
    coreId: "fixture-core",
    spaces: [],
    agents: sessions.map(({ id, spaceId, cwd, provider, terminalId }) => ({
      id: "agent-" + id,
      sessionId: id,
      spaceId,
      cwd,
      provider,
      title: id,
      address: terminalId,
      parentId: null,
      activity: "running",
    })),
  });
  fake.call.mockResolvedValue({ spaceId: other.id, spaceRevision: other.revision, worktree: review });
  rememberSpaceSelection("fixture", space.id);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  await click(button("展开 另一个项目 项目"));
  await click(outer.querySelector<HTMLElement>('[data-checkout-root="/linked"]')!);
  expect(outer.querySelector(".homecli-space-heading code")?.textContent).toBe(review.root);
  expect(outer.querySelector('[data-pane-id="right"]')?.getAttribute("data-active")).toBe("true");
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
});

test.each([false, true])("Space 选择空关联检出后更新标题并提供单个工作树启动入口（远端=%s）", async (remote) => {
  const owner = remote ? { ...space, machineId: "host-box" } : space;
  const prefix = remote ? "homecli.workspaces" : "homecli.workspaces.local";
  const machine = remote ? "box" : "本机";
  const primary = { root: space.root, branch: "main", head: null, primary: true, availability: "available" };
  const checkout = { ...primary, root: "/work/review", branch: "feat/review", primary: false };
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  fake.data.set("homecli.machines.list", {
    engineHost: "fixture",
    machines: remote ? [{ id: owner.machineId, name: machine, state: "connected" }] : [],
  });
  fake.data.set("homecli.workspaces.list", remote ? [owner] : []);
  fake.data.set("homecli.workspaces.local.list", remote ? [] : [owner]);
  fake.data.set(remote ? "homecli.layout.get" : "homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 0,
    layout: { tabs: [] },
  });
  fake.data.set(`${prefix}.gitSummary`, { branch: "main", ahead: 0, behind: 0, linked: false });
  fake.data.set(remote ? "homecli.workspaces.worktrees" : "homecli.workspaces.local.worktree.list", {
    repository: space.root,
    worktrees: [primary, checkout],
  });
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name.startsWith("homecli.layout.")) return [];
    return { spaceId: space.id, spaceRevision: space.revision, worktree: checkout };
  });
  rememberSpaceSelection("fixture", space.id);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  await click(button("展开 开发 项目"));
  const header = outer.querySelector(".homecli-space-heading")!;
  expect(header.getAttribute("data-machine")).toBe(machine);
  expect(header.querySelector("code")?.textContent).toBe(space.root);
  await click(outer.querySelector<HTMLElement>('[data-checkout-root="/work/review"]')!);
  expect(header.querySelector("code")?.textContent).toBe(checkout.root);
  expect(header.getAttribute("data-branch")).toContain("feat/review");
  expect(header.querySelector("h2")?.textContent).toBe("开发");
  expect(header.querySelector('[aria-label="开发 的 Space 操作"]')).not.toBeNull();
  const launchButtons = [...outer.querySelectorAll("button")].filter(({ textContent }) =>
    /^(启动第一个会话|在此工作树启动)$/u.test(textContent?.trim() ?? ""),
  );
  expect(launchButtons.map(({ textContent }) => textContent?.trim())).toEqual(["在此工作树启动"]);
  const mainLaunch = button("新建会话");
  await vi.waitFor(() => expect(mainLaunch.disabled).toBe(false));
  await act(() => mainLaunch.focus());
  await click(mainLaunch);
  expect(dialog().querySelector("code")?.textContent).toBe(checkout.root);
  await dismiss("escape");
  await vi.waitFor(() => expect(document.activeElement).toBe(mainLaunch));
  await click(launchButtons[0]!);
  expect(dialog().querySelector("code")?.textContent).toBe(checkout.root);
});

test("新建环境保留普通变量草稿，提交后清空", async () => {
  fake.desktop = true;
  fake.data.set("homecli.sessions.environments.list", { localAvailable: true, profiles: [] });
  await mount(<AgentEnvironmentSettings />);
  const open = () => click(button("新建启动环境"));
  const name = () => dialog().querySelector<HTMLInputElement>("form > label input")!;
  const variable = (index: number, field: number) =>
    dialog().querySelectorAll<HTMLFieldSetElement>("fieldset")[index]!.querySelectorAll("input")[field]!;
  await open();
  await fill(name(), "开发配置");
  await click(button("添加普通变量"));
  await fill(variable(0, 0), "DEBUG");
  await fill(variable(0, 1), "1");
  expect(dialog().textContent).not.toContain("添加保护变量");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(name().value).toBe("开发配置");
  expect(variable(0, 1).value).toBe("1");
  await click(button("保存启动环境"));
  expect(capability("homecli.sessions.environments.save")).toEqual([
    [
      "homecli.sessions.environments.save",
      { expectedRevision: null, name: "开发配置", provider: "codex", ordinary: [{ name: "DEBUG", value: "1" }] },
      { write: true },
    ],
  ]);
  await open();
  expect(name().value).toBe("");
  expect(dialog().querySelector("fieldset")).toBeNull();
});

test("本机历史的固定按钮与查看按钮独立，固定保留预览且只写一次", async () => {
  const entry = {
    historyId: "item",
    revision: "r1",
    nativeSessionId: "native",
    provider: "claude",
    pinned: false,
    title: "原始提问",
    cwd: space.root,
    updatedAt: "2026-01-01",
  };
  fake.data.set("homecli.history.local.list", {
    entries: [entry],
    total: 1,
    nextOffset: null,
    skipped: 0,
    limitedProviders: [],
  });
  await mount(<HistoryPanel space={space} writable canLaunch planLaunch={() => null} onLocate={async () => {}} />);
  const view = button("查看记录 原始提问");
  const pin = button("固定会话 原始提问");
  const row = view.closest("li")!;
  expect(row.classList.contains("hu-control-action-row")).toBe(true);
  expect(row.contains(pin)).toBe(true);
  expect(view.contains(pin)).toBe(false);
  expect(pin.getAttribute("data-row-action")).toBe("on-interaction");
  expect(view.getAttribute("aria-expanded")).toBe("false");
  await click(view);
  await click(pin);
  expect(capability("homecli.history.local.pin")).toEqual([
    [
      "homecli.history.local.pin",
      {
        spaceId: space.id,
        checkoutRoot: undefined,
        provider: "claude",
        nativeSessionId: "native",
        historyId: "item",
        historyRevision: "r1",
        allSpaces: false,
        pinned: true,
      },
      { write: true, signal: expect.any(AbortSignal) },
    ],
  ]);
  expect(view.getAttribute("aria-expanded")).toBe("true");
  expect(outer.querySelector('[data-testid="history-transcript"]')).not.toBeNull();
  await click(view);
  expect(outer.querySelector('[data-testid="history-transcript"]')).toBeNull();
});

test.each(["只能预览", "无法创建分支"])("历史恢复与分支分别关联禁用原因，分支提示为 %s", async (forkBlocked) => {
  const entry = {
    historyId: "item",
    revision: "r1",
    nativeSessionId: "native",
    provider: "claude",
    title: "原始提问",
    cwd: space.root,
    updatedAt: "2026-01-01",
    pinned: false,
    canResume: false,
    canFork: false,
    resumeBlocked: "只能预览",
    forkBlocked,
  };
  fake.data.set("homecli.history.local.list", { entries: [entry], nextOffset: null, skipped: 0, limitedProviders: [] });
  await mount(<HistoryPanel space={space} writable canLaunch planLaunch={() => null} />);
  await click(button("查看记录 原始提问"));
  for (const [label, reason] of [
    ["在原目录恢复", entry.resumeBlocked],
    ["分支为新会话", forkBlocked],
  ] as const) {
    const action = button(label);
    expect(action.disabled).toBe(true);
    expect(document.getElementById(action.getAttribute("aria-describedby")!)?.textContent).toBe(reason);
  }
});

test("目录历史重新授权后恢复第二批详情和返回位置，修订变化不复用原记录", async () => {
  const memory = new Map<string, HistoryMemory>();
  const other = { ...space, id: "other", root: "/other" };
  const rows = Array.from({ length: 24 }, (_, n) => ({
    title: "会话" + n,
    historyId: "id-" + n,
    nativeSessionId: "native-" + n,
    revision: "r1",
    provider: "pi",
    cwd: space.root,
    updatedAt: "2026-01-01",
    pinned: false,
  }));
  const show = async (owner: typeof space, entries = rows) => {
    fake.data.set("homecli.history.local.list", { entries, nextOffset: null, skipped: 0, limitedProviders: [] });
    await mount(
      <HistoryPanel space={owner} writable canLaunch directoryKey={owner.id} memory={memory} planLaunch={() => null} />,
    );
  };
  const list = () => outer.querySelector<HTMLElement>(".homecli-history-results")!;
  const detail = () => outer.querySelector('[data-testid="history-transcript"]');
  await show(space);
  await click(button("加载更多"));
  list().scrollTop = 420;
  await click(button("查看记录 会话17"));
  expect(detail()).not.toBeNull();
  await show(other, []);
  expect(detail()).toBeNull();
  const reads = capability("homecli.history.local.read").length;
  await show(space);
  expect(detail()).not.toBeNull();
  expect(capability("homecli.history.local.read")).toHaveLength(reads + 1);
  await click(button("返回历史"));
  await vi.waitFor(() => expect(document.activeElement).toBe(button("查看记录 会话17")));
  expect(list().scrollTop).toBe(420);
  expect(outer.querySelectorAll('[data-testid="history-item"]')).toHaveLength(24);
  await click(button("查看记录 会话17"));
  await show(other, []);
  await show(
    space,
    rows.map((row) => ({ ...row, revision: "r2" })),
  );
  expect(detail()).toBeNull();
  expect(capability("homecli.history.local.read")).toHaveLength(reads + 2);
  await click(button("查看记录 会话17"));
  await show(other, []);
  await show(space, []);
  expect(detail()).toBeNull();
  expect(button("查看记录 会话17")).toBeUndefined();
  expect(capability("homecli.history.workspaceLaunch")).toHaveLength(0);
});

test("按程序筛选历史时重新核对授权并撤下过期结果", async () => {
  const history = (title: string, provider: string) => ({
    historyId: title,
    title,
    provider,
    cwd: space.root,
    updatedAt: "2026-01-01",
  });
  fake.data.set("homecli.history.local.list", {
    entries: [history("已授权", "claude"), history("其它提供方", "pi")],
    skipped: 0,
    limitedProviders: [],
    nextOffset: null,
  });
  fake.qc.getQueryData.mockReturnValue({ entries: [history("已撤权", "claude")] });
  await mount(
    <HistoryPanel space={space} writable canLaunch planLaunch={() => null} onLocate={async () => {}} />,
    "full",
  );
  expect(outer.textContent).toContain("已授权");
  expect(outer.textContent).not.toContain("已撤权");
  const choices = await historyChoices();
  expect(capability("homecli.history.local.list")).toHaveLength(1);
  fake.call.mockRejectedValueOnce(new Error("已撤销授权"));
  await click(choices("Claude Code"));
  expect(capability("homecli.history.local.list").at(-1)?.[1]).toMatchObject({
    provider: "claude",
    spaceId: space.id,
    allSpaces: false,
    offset: 0,
    limit: 50,
  });
  expect(outer.textContent).toContain("已撤销授权");
  expect(outer.querySelector('[data-testid="history-item"]')).toBeNull();
});

test("按宿主偏移追加超过 50 条历史，交界重复只显示一次，筛选重置为 12 条", async () => {
  const entries = Array.from({ length: 57 }, (_, n) => ({
    title: `记录${n}`,
    historyId: String(n),
    provider: "pi",
    cwd: space.root,
    updatedAt: "2026-01-01",
    pinned: n === 56,
  }));
  fake.call.mockImplementation(async (_, args) => {
    const { offset } = args as { offset: number };
    return {
      entries: offset ? entries.slice(49) : entries.slice(0, 50),
      nextOffset: offset ? null : 71,
      limitedProviders: [],
      skipped: 0,
    };
  });
  await mount(<HistoryPanel space={space} writable canLaunch planLaunch={() => null} onLocate={async () => {}} />);
  const titles = () => [...outer.querySelectorAll('[data-testid="history-title"]')].map((node) => node.textContent);
  expect(titles()).toHaveLength(12);
  expect(capability("homecli.history.local.list").map(([, input]) => input)).toMatchObject([
    { offset: 0 },
    { offset: 71 },
  ]);
  for (let index = 0; index < 4; index++) await click(button("加载更多"));
  expect(titles()).toEqual([entries.at(-1)!.title, ...entries.slice(0, -1).map(({ title }) => title)]);
  await fill(outer.querySelector('input[type="search"]')!, "记录");
  expect(titles()).toHaveLength(12);
  await click(button("刷新历史"));
  expect(capability("homecli.history.workspaceLaunch")).toHaveLength(0);
});

test("目标机历史筛选单个程序时只读取选中的提供方", async () => {
  fake.call.mockImplementation(async (_name, args) => {
    const { provider } = args as { provider: string };
    return {
      limited: false,
      entries: [
        {
          ...target,
          vaultId: "fixture",
          sourceId: provider,
          provider,
          title: `目标会话 ${provider}`,
          cwd: "/work/example",
          updatedAt: "2026-01-01",
          nativeSessionId: provider,
        },
      ],
    };
  });
  const target = { machineId: "remote", spaceId: "space", spaceRevision: 7 };
  const show = (revision = target.spaceRevision) =>
    mount(
      <TargetHistory
        space={{ ...space, machineId: target.machineId, id: target.spaceId, revision }}
        machine="开发机"
        connected
        onTerminal={async () => {}}
      />,
      "full",
    );
  await show();
  const pin = button("固定会话 目标会话 claude");
  expect(
    pin.closest("li.hu-control-action-row")?.querySelector('[data-button-layout="history"]')?.textContent,
  ).toContain("目标会话 claude");
  expect(pin.disabled).toBe(true);
  const reads = () => capability("homecli.history.list");
  const initial = reads().length;
  expect(initial).toBeGreaterThan(1);
  const choices = await historyChoices();
  expect(reads()).toHaveLength(initial);
  let finish!: (result: unknown) => void;
  fake.call.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await click(choices("Claude Code"));
  expect(reads()).toHaveLength(initial + 1);
  expect(reads().at(-1)?.[1]).toEqual({ ...target, provider: "claude" });
  expect(outer.textContent).not.toContain("目标会话 codex");
  expect(outer.querySelector("ul.homecli-history-rows")?.hasAttribute("inert")).toBe(true);
  await act(() =>
    finish({
      limited: false,
      entries: [
        {
          ...target,
          vaultId: "fixture",
          sourceId: "fresh",
          provider: "claude",
          title: "已刷新",
          cwd: "/work/example",
          updatedAt: "2026-01-02",
          nativeSessionId: "fresh",
        },
      ],
    }),
  );
  expect(outer.textContent).toContain("已刷新");
  fake.call.mockReturnValueOnce(new Promise(() => {}));
  await show(8);
  expect(outer.textContent).not.toContain("已刷新");
  expect(outer.textContent).not.toContain("目标会话 claude");
});

// The tool pane derives its ordinary read owner from the committed pane and
// checked worktree inventory. A failed refresh must not silently jump to the
// root repository, even while a prior linked-worktree response is in flight.
test("关联工作树读取失败保留原目录边界，核对恢复后只应显式重开原图谱", async () => {
  const local = "homecli.workspaces.local";
  const listing = "homecli.workspaces.local.worktree.list";
  const linked = "/work/linked";
  const main = graphCheckout(space.root);
  const review = graphCheckout(linked, false);
  const shell = {
    id: "shell-linked",
    spaceId: space.id,
    name: "关联工作树终端",
    cwd: linked + "/src",
    provider: "shell",
    terminalId: "terminal-linked",
    state: "running",
    generation: "first",
  };
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  fake.data.set("homecli.machines.list", graphHosts("fixture-core"));
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set(
    "homecli.layout.local.get",
    graphLayout(space.id, true, [{ id: "linked-tab", pane: { kind: "leaf", id: "linked-leaf", sessionId: shell.id } }]),
  );
  fake.data.set("homecli.sessions.list", [shell]);
  fake.data.set(`${local}.gitSummary`, { branch: "main", ahead: 0, behind: 0, linked: false });
  fake.data.set(`${local}.changes`, { revision: "status", branch: "review", files: [] });
  fake.data.set(listing, { repository: space.root, worktrees: [main, review] });
  rememberSpaceSelection("fixture", space.id);
  const reads = pendingGraphHistory();
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
  const owner = {
    spaceId: space.id,
    spaceRevision: space.revision,
    checkoutRoot: linked,
    request: { kind: "history" },
  };
  await render();
  await openChangesGraph();
  await vi.waitFor(() => expect(reads).toHaveLength(1));
  expect(reads[0]).toMatchObject({ name: `${local}.gitHistory`, scope: owner });
  expect(reads[0]!.signal.aborted).toBe(false);

  // A failed current inventory may retain the previous query value. It is
  // not permission to keep reading, or to fall back to the primary checkout.
  fake.errors.set(listing, new CapabilityError("PERMISSION_DENIED", "工作树清单当前不可用"));
  await render();
  expect(reads[0]!.signal.aborted).toBe(true);
  expect(graphPane()).toBeNull();
  expect(outer.textContent).toContain("原工作树目录不可用");
  expect(outer.textContent).toContain(shell.cwd);
  expect(button("打开图谱")).toBeUndefined();
  await act(async () => reads[0]!.resolve(graphHistory("3".repeat(40), "失效工作树的迟到结果")));
  expect(outer.textContent).not.toContain("失效工作树的迟到结果");
  expect(reads).toHaveLength(1);

  fake.errors.delete(listing);
  fake.data.set(listing, { repository: space.root, worktrees: [main] });
  fake.fetching.add(listing);
  await render();
  expect(outer.textContent).toContain("正在核对原分栏的工作树");
  expect(graphPane()).toBeNull();
  expect(reads).toHaveLength(1);

  fake.fetching.delete(listing);
  fake.data.set(listing, { repository: space.root, worktrees: [main, { ...review, availability: "missing" }] });
  await render();
  expect(outer.textContent).toContain("原工作树目录不可用");
  expect(button("打开图谱")).toBeUndefined();
  expect(reads).toHaveLength(1);

  fake.data.set(listing, { repository: space.root, worktrees: [main, review] });
  await render();
  expect(graphPane()).toBeNull();
  expect(reads).toHaveLength(1);
  await click(button("打开图谱"));
  await vi.waitFor(() => expect(reads).toHaveLength(2));
  expect(reads[1]).toMatchObject({ name: `${local}.gitHistory`, scope: owner });
  expect(reads[1]!.signal.aborted).toBe(false);
  const id = "4".repeat(40);
  await act(async () => reads[1]!.resolve(graphHistory(id, "重新核对同一关联工作树")));
  await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${id}"]`) ?? null).not.toBeNull());
  expect(outer.textContent).not.toContain("失效工作树的迟到结果");
  expect(capability(`${local}.commit`)).toHaveLength(0);
  expect(capability("homecli.layout.local.save")).toHaveLength(0);
  expect(capability("homecli.sessions.launchInWorkspace")).toHaveLength(0);
});

// A20/A23: the original six overlays have one stable presentation owner.
// This structural witness deliberately fails at the old inline markup before
// trying to read the new owner; it is not a user-visible behavior failure.
test("A20 六个工作台模态的展示由独立常驻所有者承载", () => {
  const moduleSource = readFileSync(new FileURL("../src/ui/HomecliModule.tsx", import.meta.url), "utf8");
  expect(moduleSource.match(/<DialogPresence\b/g) ?? []).toHaveLength(0);
  expect(moduleSource.match(/<WorkspaceOverlayDialogs\b/g) ?? []).toHaveLength(1);
  const owner = readFileSync(new FileURL("../src/ui/WorkspaceOverlayDialogs.tsx", import.meta.url), "utf8");
  expect(owner.match(/<DialogPresence\b/g) ?? []).toHaveLength(6);
  expect(owner).not.toMatch(/\b(?:useEffect|useLayoutEffect|useState|useReducer|useRef|useEngine)\s*\(/);
});

test("工作台模态跨退出动画和重新打开保留原草稿、归还焦点且终端不卸载", async () => {
  const animations = installFakeAnimate();
  fake.desktop = true;
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  fake.data.set("homecli.machines.list", graphHosts("fixture-core"));
  fake.data.set("homecli.workspaces.local.list", [space]);
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set("homecli.layout.local.get", {
    spaceId: space.id,
    writable: true,
    version: 1,
    layout: { tabs: [{ id: "tab", pane: { kind: "leaf", id: "pane", sessionId: "shell" } }] },
  });
  fake.data.set("homecli.sessions.list", [
    {
      id: "shell",
      spaceId: space.id,
      provider: "shell",
      name: "持续的原终端",
      terminalId: "owned-terminal",
      cwd: space.root,
      state: "running",
      generation: "same-generation",
    },
  ]);
  fake.data.set("homecli.runtime.catalog.detect", [{ id: "codex", displayName: "Codex", installed: true }]);
  rememberSpaceSelection("fixture", space.id);
  const render = () => mount(<HomecliModule section="" onSection={() => {}} />, "full");
  await render();
  const terminal = outer.querySelector('[data-testid="homecli-pty"]');
  expect(terminal).not.toBeNull();
  const command = button("Ctrl+Shift+P 命令");
  const launch = button("新建会话");
  const stableTerminal = () => {
    expect(terminal?.isConnected).toBe(true);
    expect(outer.querySelector('[data-testid="homecli-pty"]')).toBe(terminal);
  };
  const openSpace = async () => {
    await act(() => command.focus());
    await act(() =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "n",
          ctrlKey: true,
          shiftKey: true,
          cancelable: true,
        }),
      ),
    );
    expect(dialog()?.dataset.testid).toBe("space-dialog");
  };
  const folder = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作目录"]')!;
  const name = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作空间名称"]')!;
  const closeAnimated = async (invoker: HTMLElement) => {
    const target = dialog();
    expect(target.open).toBe(true);
    await dismiss("escape");
    expect(target.open).toBe(true);
    expect(target.hasAttribute("data-closing")).toBe(true);
    expect(target.hasAttribute("inert")).toBe(true);
    stableTerminal();
    const exits = animations.filter((animation) => animation.target === target && animation.state === "running");
    expect(exits.length).toBeGreaterThan(0);
    await act(async () => exits.forEach((animation) => animation.finish()));
    await vi.waitFor(() => expect(dialog()).toBeNull());
    expect(document.activeElement).toBe(invoker);
    stableTerminal();
  };

  await openSpace();
  expect(document.activeElement).toBe(folder());
  await fill(folder(), "/fixture/overlay-draft");
  await fill(name(), "未提交的 Space");
  await act(() => name().focus());
  const first = dialog();
  // Same current connection, ordinary refreshed status; no remount of the
  // active editor, its focused field, or the underlying PTY.
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.1" });
  await render();
  expect(dialog()).toBe(first);
  expect(document.activeElement).toBe(name());
  expect(name().value).toBe("未提交的 Space");
  stableTerminal();
  await closeAnimated(command);

  await click(command);
  const search = dialog().querySelector<HTMLInputElement>('[aria-label="搜索命令"]')!;
  expect(document.activeElement).toBe(search);
  await fill(search, "工作区");
  stableTerminal();
  await closeAnimated(command);

  expect(launch.disabled).toBe(false);
  await act(() => launch.focus());
  await click(launch);
  expect(dialog()?.dataset.testid).toBe("launch-menu");
  expect(dialog().contains(document.activeElement)).toBe(true);
  stableTerminal();
  await closeAnimated(launch);

  await openSpace();
  expect(document.activeElement).toBe(folder());
  expect(folder().value).toBe("/fixture/overlay-draft");
  expect(name().value).toBe("未提交的 Space");
  await closeAnimated(command);
  for (const cap of [
    "homecli.workspaces.local.save",
    "homecli.workspaces.local.delete",
    "homecli.sessions.assignSpace",
    "homecli.sessions.rename",
    "homecli.sessions.launchInWorkspace",
  ])
    expect(capability(cap)).toHaveLength(0);
});

test("空工作区的主操作与平台快捷键共用新建 Space 草稿，只读时不能点击创建", async () => {
  fake.desktop = true;
  fake.data.set("homecli.workspaces.local.list", []);
  fake.data.set("homecli.workspaces.list", []);
  const renderEmpty = () => mount(<HomecliModule section="" onSection={() => {}} />);
  await renderEmpty();
  const launch = () => outer.querySelector<HTMLButtonElement>(".homecli-workspace-empty .hu-empty-state button")!;
  expect(launch()?.textContent).toContain("新建 Space");
  expect(outer.querySelector(".homecli-workspace-empty kbd:last-child")?.textContent).toBe("N");
  await click(launch());
  const name = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作空间名称"]')!;
  await fill(name(), "草稿");
  await dismiss("escape");
  await act(() =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "n", ctrlKey: true, shiftKey: true, cancelable: true })),
  );
  expect(name().value).toBe("草稿");
  await dismiss("escape");
  fake.data.set("vault.info", { readOnly: true });
  await renderEmpty();
  expect(launch().disabled).toBe(true);
  await click(launch());
  expect(dialog()).toBeNull();
  expect(capability("homecli.workspaces.local.save")).toHaveLength(0);
});

test("恢复历史可取消，提交前来源失权在确认框内提示并阻止启动", async () => {
  const entry = {
    historyId: "history-example",
    revision: "r1",
    nativeSessionId: "native-example",
    provider: "claude",
    title: "原始提问",
    cwd: space.root,
    updatedAt: "2026-01-01",
    pinned: false,
    canResume: true,
    canFork: true,
  };
  const page = { entries: [entry], nextOffset: null, skipped: 0, limitedProviders: [] };
  const tab = vi.fn(async () => {});
  fake.data.set("homecli.history.local.list", page);
  await mount(<HistoryPanel space={space} writable canLaunch planLaunch={() => ({ tab })} />);
  await click(button("查看记录 原始提问"));
  await click(button("在原目录恢复"));
  const confirm = () => outer.querySelector<HTMLDialogElement>('[data-testid="history-launch"][open]')!;
  const cancel = () => [...confirm().querySelectorAll("button")].find((action) => action.textContent === "取消");
  expect(cancel()).toBeDefined();
  await click(cancel()!);
  expect(confirm()).toBeNull();
  expect(tab).not.toHaveBeenCalled();
  await click(button("在原目录恢复"));
  fake.data.set("homecli.history.local.list", { ...page, entries: [] });
  const form = confirm().querySelector("form")!;
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(confirm()?.querySelector('[role="alert"]')?.textContent).toContain("来源文件缺失或已撤权");
  expect(tab).not.toHaveBeenCalled();
});

test("分栏重命名能取消，提交失败保留名称和行内错误，撤权后阻止再次提交", async () => {
  const { PaneRenameDialog } = await import("../src/ui/PaneRenameDialog.js");
  const onClose = vi.fn();
  const onSave = vi.fn(async (_name: string) => {
    throw new Error("连接已失效");
  });
  const show = (allowed: boolean) =>
    mount(
      <PaneRenameDialog
        presentation={{ open: true, onClosed: () => {} }}
        edit={{ name: " 项目 Shell ", allowed, onName: () => {}, onSave, onClose }}
      />,
    );
  await show(true);
  const submit = () =>
    act(async () => {
      dialog()
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
  await submit();
  expect(onSave).toHaveBeenCalledExactlyOnceWith("项目 Shell");
  expect(onClose).not.toHaveBeenCalled();
  expect(dialog().querySelector('[role="alert"]')?.textContent).toBe("连接已失效");
  expect(dialog().querySelector<HTMLInputElement>('[aria-label="分栏名称"]')?.value).toBe(" 项目 Shell ");
  await show(false);
  await submit();
  expect(onSave).toHaveBeenCalledOnce();
  await click(button("取消"));
  expect(onClose).toHaveBeenCalledOnce();
});
