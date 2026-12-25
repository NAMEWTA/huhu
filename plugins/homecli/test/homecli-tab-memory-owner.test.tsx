// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useEffect, useRef, type ReactNode } from "react";
import { MotionProvider } from "@huhu/ui";
import { type TerminalViewProps } from "@huhu/ui/terminal";
import type { HuhuEvent } from "@huhu/contracts";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { SpaceLayout } from "../src/shared/workspace-layout.js";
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
const click = (node: HTMLElement) => act(async () => node.click());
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

type TestSpace = typeof space;
const secondSpace = { ...space, id: "second-space", name: "另一工作区", root: "/work/second" };

function session(owner: TestSpace, id: string) {
  return {
    id,
    spaceId: owner.id,
    name: id,
    cwd: owner.root,
    provider: "shell",
    terminalId: "terminal-" + id,
    state: "running",
    generation: "generation-" + id,
    requestId: "request-" + id,
  };
}
function tab(id: string, leaf: string, sessionId: string): SpaceLayout["tabs"][number] {
  return { id, pane: { kind: "leaf", id: leaf, sessionId } };
}
function layout(owner: TestSpace, version: number, tabs: SpaceLayout["tabs"]) {
  fake.data.set(`homecli.layout.local.get:${owner.id}`, {
    spaceId: owner.id,
    writable: true,
    version,
    layout: { tabs },
  });
}
function setup(owners: TestSpace[], sessions: ReturnType<typeof session>[]) {
  fake.data.set("homecli.runtime.coreStatus", { state: "connected", version: "1.0.0" });
  fake.data.set("homecli.machines.list", {
    ownership: "owned",
    engineHost: "fixture",
    local: { os: "linux", arch: "x64", keepsRunningAfterLogout: true },
    core: { id: "fixture-core", host: "fixture", version: "1.0.0" },
    machines: [],
    recent: [],
  });
  fake.data.set("homecli.workspaces.local.list", owners);
  fake.data.set("homecli.workspaces.list", []);
  fake.data.set("homecli.sessions.list", sessions);
  fake.data.set("homecli.sessions.live", { coreId: "fixture-core", agents: [], spaces: [] });
  fake.call.mockImplementation(async (name) => {
    if (name === "homecli.runtime.status")
      return {
        host: "fixture",
        phase: "ready",
        executable: { path: "/fixture/core", version: "1.0.0", source: "existing", manager: null },
        daemon: { version: "1.0.0", generation: 1 },
        ownership: "owned",
      };
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    return fake.data.get(name) ?? {};
  });
}
const render = () => mount(<HomecliModule section="" onSection={() => {}} />);
const pane = (id: string) => outer.querySelector<HTMLElement>(`[data-pane-id="${id}"]`);
const tabButton = (id: string) => outer.querySelector<HTMLElement>(`[role="tab"][data-strip-tab="${id}"]`)!;
const spaceButton = (id: string) =>
  outer.querySelector<HTMLElement>(`[data-testid="homecli-space-item"][data-space-id="${id}"]`)!;
function noTerminalWrites() {
  expect(
    fake.call.mock.calls.filter(
      ([name, , options]) =>
        options?.write && (name.startsWith("homecli.layout.") || name.startsWith("homecli.sessions.")),
    ),
  ).toEqual([]);
}

test("A20 已访问标签只属于原Space与修订，同名标签不可提前保活别的终端", async () => {
  const aFirst = session(space, "a-first");
  const aSecond = session(space, "a-second");
  const bFirst = session(secondSpace, "b-first");
  const bSecond = session(secondSpace, "b-second");
  const aTabs = [tab("first", "a-first-pane", aFirst.id), tab("second", "a-second-pane", aSecond.id)];
  const bTabs = [tab("first", "b-first-pane", bFirst.id), tab("second", "b-second-pane", bSecond.id)];
  setup([space, secondSpace], [aFirst, aSecond, bFirst, bSecond]);
  layout(space, 1, aTabs);
  layout(secondSpace, 1, bTabs);
  rememberSpaceSelection("fixture", space.id);
  await render();
  expect(pane("a-first-pane")).not.toBeNull();
  expect(pane("a-second-pane")).toBeNull();
  await click(tabButton("second"));
  const visited = pane("a-second-pane");
  expect(visited).not.toBeNull();
  await click(tabButton("first"));
  expect(pane("a-second-pane")).toBe(visited);
  expect(visited?.hidden).toBe(true);

  await click(spaceButton(secondSpace.id));
  await vi.waitFor(() => expect(pane("b-first-pane")?.dataset.active).toBe("true"));
  // The old bare-tab-id Set makes this unrelated, unvisited B terminal mount.
  expect(pane("b-second-pane")).toBeNull();
  await click(tabButton("second"));
  expect(pane("b-second-pane")?.dataset.active).toBe("true");
  await click(spaceButton(space.id));
  await vi.waitFor(() => expect(pane("a-first-pane")?.dataset.active).toBe("true"));
  expect(pane("a-second-pane")?.hidden).toBe(true);

  // A real configuration revision is a new scope, even if names and layout
  // ids happen to be identical. A different Space remains independent.
  const revised = { ...space, revision: space.revision + 1 };
  fake.data.set("homecli.workspaces.local.list", [revised, secondSpace]);
  layout(revised, 2, aTabs);
  await render();
  expect(pane("a-first-pane")).not.toBeNull();
  expect(pane("a-second-pane")).toBeNull();
  noTerminalWrites();
});

test("A20 等待或读取失败不丢真实标签记忆，确认关闭后同名新标签不继承旧访问和分栏焦点", async () => {
  const first = session(space, "first-session");
  const left = session(space, "left-session");
  const right = session(space, "right-session");
  const second = {
    id: "second",
    pane: {
      kind: "split" as const,
      id: "split",
      axis: "columns" as const,
      ratio: 0.5,
      first: tab("unused-left", "reused-left", left.id).pane,
      second: tab("unused-right", "reused-right", right.id).pane,
    },
  };
  const onlyFirst = [tab("first", "first-pane", first.id)];
  const tabs = [...onlyFirst, second];
  setup([space], [first, left, right]);
  layout(space, 1, tabs);
  rememberSpaceSelection("fixture", space.id);
  await render();
  await click(tabButton("second"));
  await act(async () => pane("reused-right")!.focus());
  expect(pane("reused-right")?.dataset.active).toBe("true");
  await click(tabButton("first"));
  expect(pane("reused-right")?.hidden).toBe(true);

  // A transient current query can omit the tab; neither waiting nor an
  // actual read failure proves a close. Recover the original browsing focus.
  fake.fetching.add("homecli.layout.local.get");
  layout(space, 1, onlyFirst);
  await render();
  fake.fetching.delete("homecli.layout.local.get");
  fake.errors.set("homecli.layout.local.get", new Error("ordinary temporary read failure"));
  await render();
  fake.errors.delete("homecli.layout.local.get");
  layout(space, 1, tabs);
  await render();
  expect(pane("reused-right")?.hidden).toBe(true);
  await click(tabButton("second"));
  expect(pane("reused-right")?.dataset.active).toBe("true");
  await click(tabButton("first"));

  const retainedFocus = document.body.appendChild(document.createElement("button"));
  try {
    retainedFocus.focus();
    // The real observed source layout now advances and confirms the tab is
    // absent. This models an acknowledged close, not a new stop request.
    layout(space, 2, onlyFirst);
    await render();
    expect(pane("reused-left")).toBeNull();
    expect(pane("reused-right")).toBeNull();
    expect(document.activeElement).toBe(retainedFocus);

    // A later actual source creates a different view with deliberately
    // reused ordinary layout ids. Old hidden views must not reattach until
    // the user explicitly visits it again.
    const nextLeft = session(space, "next-left-session");
    const nextRight = session(space, "next-right-session");
    fake.data.set("homecli.sessions.list", [first, nextLeft, nextRight]);
    const replaced = {
      ...second,
      pane: {
        ...second.pane,
        first: tab("unused-left", "reused-left", nextLeft.id).pane,
        second: tab("unused-right", "reused-right", nextRight.id).pane,
      },
    };
    layout(space, 3, [...onlyFirst, replaced]);
    await render();
    expect(pane("reused-left")).toBeNull();
    expect(pane("reused-right")).toBeNull();
    expect(document.activeElement).toBe(retainedFocus);
    await click(tabButton("second"));
    expect(pane("reused-left")?.dataset.active).toBe("true");
    expect(pane("reused-left")?.dataset.sessionId).toBe(nextLeft.id);
    expect(pane("reused-right")?.dataset.active).toBe("false");
    noTerminalWrites();
  } finally {
    retainedFocus.remove();
  }
});
