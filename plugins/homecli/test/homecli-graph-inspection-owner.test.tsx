// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useEffect, useRef, type ReactNode } from "react";
import { MotionProvider } from "@huhu/ui";
import { type TerminalViewProps } from "@huhu/ui/terminal";
import type { HuhuEvent } from "@huhu/contracts";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HomecliModule } from "../src/ui/HomecliModule.js";
import { rememberSpaceSelection } from "../src/ui/space-navigation.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};
const fake = vi.hoisted(() => ({
  connectionGeneration: 1,
  data: new Map<string, unknown>(),
  listeners: new Set<(event: HuhuEvent) => void>(),
  fetching: new Set<string>(),
  errors: new Map<string, Error>(),
  call: vi.fn(
    async (
      _capability: string,
      _input?: unknown,
      _options?: { signal?: AbortSignal; write?: boolean },
    ): Promise<unknown> => ({}),
  ),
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
    host: () => ({}),
    useEngine: () => engine,
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    useEngineEvents: (handler: (event: HuhuEvent) => void) => {
      const latest = useRef(handler);
      latest.current = handler;
      useEffect(() => {
        const deliver = (event: HuhuEvent) => latest.current(event);
        fake.listeners.add(deliver);
        return () => void fake.listeners.delete(deliver);
      }, []);
    },
    useQueryClient: () => fake.qc,
    useHasCapability: (name: string) => fake.data.get(name) !== false,
    useCapability: (name: string, input?: { spaceId?: string }) => {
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
  TerminalView: (props: TerminalViewProps) => (
    <div data-testid="homecli-pty" data-visible={props.visible} data-paused={props.paused} />
  ),
}));

let outer: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  localStorage.clear();
  fake.connectionGeneration = 1;
  fake.data.clear();
  fake.fetching.clear();
  fake.errors.clear();
  fake.listeners.clear();
  fake.call.mockReset();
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
  expect(fake.listeners.size).toBe(0);
  outer.remove();
  vi.unstubAllGlobals();
});

const mount = (node: ReactNode) =>
  act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
const button = (label: string) =>
  [...outer.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
  )!;
const click = (node: HTMLElement) => act(async () => node.click());
const dialog = () => outer.querySelector<HTMLDialogElement>("dialog[open]")!;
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

const graphCore = (id: string) => ({ id, host: "fixture", version: "1.0.0" });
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

// A20 structural step, independent of the behavior cases below.
test("A20 提交图谱的读取与浏览生命周期由独立所有者承载", () => {
  const source = readFileSync(new FileURL("../src/ui/HomecliModule.tsx", import.meta.url), "utf8");
  expect(source).not.toMatch(/\b(?:setGraphScope|setGraphBrowsing|graphReturn)\b/);
  expect(source).toContain("useWorkspaceGraphInspection");
});

test.each(["knowledge.policyChanged", "engine.closing"] as const)(
  "U01 当前库 %s 使旧提交图谱终止，其他库事件不干扰，同源重开为新读取",
  async (type) => {
    const local = "homecli.workspaces.local";
    fake.data.set("homecli.machines.list", graphHosts("fixture-core"));
    fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
    fake.data.set("homecli.workspaces.local.list", [space]);
    fake.data.set("homecli.workspaces.list", []);
    fake.data.set("homecli.layout.local.get", graphLayout(space.id, true));
    fake.data.set(`${local}.gitSummary`, { branch: "main", ahead: 0, behind: 0, linked: false });
    fake.data.set(`${local}.worktree.list`, { repository: space.root, worktrees: [graphCheckout(space.root)] });
    fake.data.set(`${local}.changes`, { revision: "status", branch: "main", files: [] });
    rememberSpaceSelection("fixture", space.id);
    const reads = pendingGraphHistory();
    await mount(<HomecliModule section="" onSection={() => {}} />);
    await openChangesGraph();
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    const first = reads[0]!;
    const readScope = {
      name: `${local}.gitHistory`,
      scope: {
        spaceId: space.id,
        spaceRevision: space.revision,
        checkoutRoot: undefined,
        request: { kind: "history" },
      },
    };
    expect(first).toMatchObject(readScope);
    const originalTrigger = button("打开图谱");
    const originalChanges = changesPane();
    const emit = (vaultId: string) =>
      act(async () => {
        const event: HuhuEvent = { id: "event-" + vaultId, vaultId, type, at: "2026-12-25T00:00:00Z", payload: {} };
        for (const send of Array.from(fake.listeners)) send(event);
      });

    await emit("another-vault");
    expect(graphPane()).not.toBeNull();
    expect(first.signal.aborted).toBe(false);
    expect(reads).toHaveLength(1);
    const focusElsewhere = document.body.appendChild(document.createElement("button"));
    try {
      focusElsewhere.focus();
      await emit("fixture");
      expect(graphPane()).toBeNull();
      expect(first.signal.aborted).toBe(true);
      expect(changesPane()).toBe(originalChanges);
      expect(originalChanges?.hidden).toBe(false);
      expect(document.activeElement).toBe(focusElsewhere);
      const oldId = "1".repeat(40);
      await act(async () => first.resolve(graphHistory(oldId, "旧来源的迟到提交")));
      expect(outer.textContent).not.toContain("旧来源的迟到提交");
      expect(reads).toHaveLength(1);
      expect(originalTrigger.isConnected).toBe(true);

      // Only the explicit current-source action may reopen the same source.
      await click(originalTrigger);
      await vi.waitFor(() => expect(reads).toHaveLength(2));
      expect(reads[1]).toMatchObject(readScope);
      expect(reads[1]!.signal).not.toBe(first.signal);
      const newId = "2".repeat(40);
      await act(async () => reads[1]!.resolve(graphHistory(newId, "同源重新核对的提交")));
      await vi.waitFor(() => expect(graphPane()?.querySelector(`tr[data-commit="${newId}"]`) ?? null).not.toBeNull());
      expect(outer.textContent).not.toContain("旧来源的迟到提交");
      await click(button("返回工作区变更"));
      expect(graphPane()).toBeNull();
      expect(document.activeElement).toBe(originalTrigger);
      expect(changesPane()).toBe(originalChanges);
      expect(fake.call.mock.calls.filter(([name]) => name === `${local}.commit`)).toHaveLength(0);
      expect(
        fake.call.mock.calls.filter(([name, , options]) => name.endsWith(".gitHistory") && options?.write),
      ).toHaveLength(0);
    } finally {
      focusElsewhere.remove();
    }
  },
);
