// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CapabilityError, queryKey, type useQueryClient } from "@huhu/workbench";
import { act, isValidElement, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WorkspaceView } from "../src/shared/workspace-layout.js";
import { TargetWorkspaceCanvas } from "../src/ui/TargetWorkspaceCanvas.js";
import { TargetHistory } from "../src/ui/TargetHistory.js";
import type { TargetLaunchRecovery } from "../src/ui/target-launch.js";
import { rememberTargetWorkspace } from "../src/ui/workspaceConfiguration.js";
import { workspaceToolContent } from "../src/ui/workspaceToolContent.js";
import { rememberSpaceFocus } from "../src/ui/space-navigation.js";

const { QueryClient } = createRequire(new FileURL("../../../packages/workbench/package.json", import.meta.url))(
  "@tanstack/react-query",
) as { QueryClient: new () => ReturnType<typeof useQueryClient> };
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};
const engine = vi.hoisted(() => ({
  vaultId: "target-move",
  endpoint: { baseUrl: "http://127.0.0.1" },
  call: vi.fn(),
}));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => engine,
  useCapability: () => ({ data: [] }),
  terminalToken: () => undefined,
}));
vi.mock("../src/ui/ScopedTerminal.js", () => ({
  ScopedTerminal: ({ sessionId }: { sessionId: string }) => (
    <textarea className="xterm-helper-textarea" data-terminal={sessionId} />
  ),
}));

const view: WorkspaceView = {
  spaceId: "remote",
  writable: true,
  version: 5,
  layout: {
    tabs: ["source", "other"].map((id) => ({
      id,
      pane: { kind: "leaf", id: id + "-leaf", sessionId: id + "-session" },
    })),
  },
};
const beginWrite = vi.fn();
const finish = vi.fn();
const onView = vi.fn<(view: WorkspaceView) => Promise<WorkspaceView>>();
const onRecovery = vi.fn<(item: TargetLaunchRecovery, keep: boolean) => void>();
const noop = () => {};
let root: ReturnType<typeof createRoot>;
let outer: HTMLDivElement;
const render = (
  options: {
    connected?: boolean;
    writable?: boolean;
    busy?: boolean;
    recoveries?: TargetLaunchRecovery[];
    current?: WorkspaceView;
  } = {},
) =>
  act(async () => {
    root.render(
      <TargetWorkspaceCanvas
        scope={{ spaceId: view.spaceId, spaceRevision: 7 }}
        view={options.current ?? { ...view, writable: options.writable ?? true }}
        onView={onView}
        busy={options.busy ?? false}
        beginWrite={beginWrite}
        onNotice={noop}
        onOpenSettings={noop}
        onReview={noop}
        machine="fixture"
        spaceName="remote"
        rootDirectory="/fixture"
        clearRequestedLaunch={noop}
        launchButton={{ current: null }}
        recoveries={options.recoveries ?? []}
        onRecovery={onRecovery}
        connected={options.connected ?? true}
        onLaunchReadiness={noop}
      />,
    );
  });
const handle = () =>
  outer.querySelector<HTMLButtonElement>(
    '[data-testid="homecli-workspace-tabstrip"] [data-testid="workspace-pane-drag"]',
  )!;
const tab = (id: string) => outer.querySelector<HTMLButtonElement>(`[data-strip-tab="${id}"]`)!;
const menu = () =>
  outer.querySelector<HTMLButtonElement>(
    '[data-testid="homecli-workspace-tabstrip"] [data-testid="workspace-pane-menu"]',
  )!;
const click = (button: HTMLButtonElement) =>
  act(async () => {
    button.focus();
    button.click();
  });
const escape = () =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
async function moveToOtherTab() {
  await render();
  expect(handle().disabled).toBe(false);
  await click(handle());
  expect(handle().getAttribute("aria-label")).toBe("取消移动");
  await click(tab("other"));
  expect(handle().getAttribute("aria-label")).toBe("交换分栏");
}
function expectNoWrite() {
  expect(beginWrite).not.toHaveBeenCalled();
  expect(engine.call.mock.calls.some(([name]) => name === "homecli.layout.save")).toBe(false);
  expect(onView).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("CSS", { escape: (value: string) => value, supports: () => false });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  rememberSpaceFocus(engine.vaultId, view.spaceId, { tab: "source", leaf: "source-leaf", sessionId: "source-session" });
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.layout.save") return { ...view, version: 6 };
    throw new Error(name);
  });
  beginWrite.mockReturnValue(finish);
  onView.mockImplementation(async (saved) => saved);
  outer = document.body.appendChild(document.createElement("div"));
  root = createRoot(outer);
});
afterEach(async () => {
  await act(() => root.unmount());
  outer.remove();
  vi.unstubAllGlobals();
});

test.each(["Escape", "blur"])("目标机点按移动后用 %s 取消，回到原标签及原终端且不保存", async (reason) => {
  await moveToOtherTab();
  if (reason === "Escape") {
    await click(menu());
    expect(menu().getAttribute("aria-expanded")).toBe("true");
    await escape();
    expect(menu().getAttribute("aria-expanded")).toBe("false");
    expect(handle().getAttribute("aria-label")).toBe("交换分栏");
    await escape();
  } else
    await act(async () => {
      window.dispatchEvent(new Event("blur"));
    });
  expect(tab("source").getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(outer.querySelector('[data-terminal="source-session"]'));
  expect(handle().getAttribute("aria-label")).toBe("移动分栏");
  expectNoWrite();
});

test.each([{ connected: false }, { writable: false }, { busy: true }])(
  "目标机移动中失去编辑条件 %o，原菜单落点和重连均不提交",
  async (change) => {
    await moveToOtherTab();
    await click(menu());
    const drop = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).find((button) =>
      button.textContent?.includes("交换分栏"),
    )!;
    expect(drop).toBeDefined();
    await render(change);
    await act(async () => {
      drop.click();
    });
    expectNoWrite();
    expect(handle().disabled).toBe(true);
    expect(handle().getAttribute("aria-label")).toBe("移动分栏");
    await render();
    expect(handle().disabled).toBe(false);
    expect(handle().getAttribute("aria-label")).toBe("移动分栏");
    expectNoWrite();
  },
);

test("目标机有效跨标签交换只送一次版本化布局并接受回执", async () => {
  await moveToOtherTab();
  await click(handle());
  const [source, other] = view.layout.tabs;
  expect(engine.call.mock.calls.filter(([name]) => name === "homecli.layout.save")).toEqual([
    [
      "homecli.layout.save",
      {
        spaceId: view.spaceId,
        spaceRevision: 7,
        baseVersion: 5,
        layout: {
          tabs: [
            { id: "source", pane: other!.pane },
            { id: "other", pane: source!.pane },
          ],
        },
      },
      { write: true },
    ],
  ]);
  expect(beginWrite).toHaveBeenCalledTimes(1);
  expect(onView).toHaveBeenCalledWith({ ...view, version: 6 });
  expect(finish).toHaveBeenCalledWith(true);
});

function pendingGrip() {
  const button = handle();
  let held: number | undefined;
  button.setPointerCapture = (id) => {
    held = id;
  };
  button.hasPointerCapture = (id) => held === id;
  const release = vi.fn((id: number) => {
    if (held === id) held = undefined;
  });
  button.releasePointerCapture = release;
  const canvas = outer.querySelector<HTMLElement>('[data-testid="homecli-workspace-canvas"]')!;
  const transferred = vi.fn();
  canvas.setPointerCapture = transferred;
  canvas.hasPointerCapture = () => false;
  const pointer = (type: string, clientX: number, pointerId = 7) =>
    act(() => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX,
        cancelable: true,
        detail: type === "click" ? 1 : 0,
      });
      button.dispatchEvent(Object.assign(event, { isPrimary: true, pointerId }));
    });
  return { button, pointer, release, transferred };
}

test.each(["Escape", "blur", "撤权后恢复", "pointercancel"])(
  "目标机手柄在越过阈值前 %s，取消旧按下、释放捕获且不吞下次输入",
  async (reason) => {
    await render();
    const { button, pointer, release, transferred } = pendingGrip();
    button.focus();
    await pointer("pointerdown", 1);
    await pointer("pointermove", 6);
    expect(button.hasPointerCapture(7)).toBe(true);
    if (reason === "撤权后恢复") {
      await render({ writable: false });
      await render();
    } else if (reason === "Escape") await escape();
    else if (reason === "pointercancel") await pointer("pointercancel", 6);
    else
      await act(() => {
        window.dispatchEvent(new Event("blur"));
      });
    expect(release).toHaveBeenCalledWith(7);
    expect(button.hasPointerCapture(7)).toBe(false);
    await pointer("pointermove", 9);
    expect(transferred).not.toHaveBeenCalled();
    await pointer("pointerup", 9);
    await pointer("click", 9);
    expect(handle().getAttribute("aria-label")).toBe("移动分栏");
    await pointer("pointerdown", 10);
    await pointer("pointerup", 10);
    await pointer("click", 10);
    expect(handle().getAttribute("aria-label")).toBe("取消移动");
    await escape();
    expectNoWrite();
  },
);

test("未达阈值时嵌套菜单先消费 Escape，卸载释放原手柄捕获", async () => {
  await render();
  const { pointer, release, button } = pendingGrip();
  await pointer("pointerdown", 0);
  await pointer("lostpointercapture", 0, 8);
  await click(menu());
  await escape();
  expect(menu().getAttribute("aria-expanded")).toBe("false");
  expect(button.hasPointerCapture(7)).toBe(true);
  await act(() => root.render(null));
  expect(release).toHaveBeenCalledExactlyOnceWith(7);
  expectNoWrite();
});

test("丢失捕获后即使旧点击未到达也允许键盘激活", async () => {
  await render();
  const { pointer, button, transferred } = pendingGrip();
  await pointer("pointerdown", 0);
  button.releasePointerCapture(7);
  await pointer("lostpointercapture", 0);
  await pointer("pointermove", 9);
  expect(transferred).not.toHaveBeenCalled();
  await click(button);
  expect(handle().getAttribute("aria-label")).toBe("取消移动");
  await escape();
  await pointer("click", 9);
  expect(handle().getAttribute("aria-label")).toBe("移动分栏");
  expectNoWrite();
});

const scope = { spaceId: view.spaceId, spaceRevision: 7 };
const request: TargetLaunchRecovery = {
  ...scope,
  baseVersion: 3,
  id: "hc-terminal-12345678123456781234567812345678",
  provider: "shell",
  target: { kind: "leaf", tab: "source", leaf: "source-leaf", direction: "left" },
  options: {},
};
const terminal = { id: request.id, address: "box/t3", machineId: "machine", label: "Shell" };
const receipt = {
  machineId: terminal.machineId,
  coreId: "core",
  spaceId: view.spaceId,
  address: terminal.address,
  checkoutRoot: "/fixture",
  processGeneration: "gen-3",
};
const pending = { ...request, receipt };
const observed = { ...view, version: 6 };
const placed: WorkspaceView = {
  ...view,
  version: 7,
  layout: {
    tabs: [
      ...view.layout.tabs,
      { id: "placed", pane: { kind: "leaf", id: `pane-${request.id}`, sessionId: request.id } },
    ],
  },
};
const calls = (name: string) => engine.call.mock.calls.filter(([cmd]) => cmd === name).map(([, input]) => input);
const retry = () => outer.querySelector<HTMLButtonElement>('[data-testid="workspace-launch-recovery"] button')!;
const placement = (baseVersion: number) => ({
  ...scope,
  sessionId: request.id,
  generation: receipt.processGeneration,
  placementId: request.id,
  baseVersion,
});

test("切回 Space 的旧查询迟到时仍保留核对后补入的原进程和新布局，不取消其他修订的查询", async () => {
  const qc = new QueryClient();
  const key = queryKey(engine.vaultId, "homecli.layout.get", scope);
  const other = queryKey(engine.vaultId, "homecli.layout.get", { ...scope, spaceRevision: 8 });
  const accept = (next: WorkspaceView) => rememberTargetWorkspace(qc, engine.vaultId, next, scope.spaceRevision);
  onView.mockImplementation(accept);
  let finishPlacement!: (result: WorkspaceView) => void;
  const saving = new Promise<WorkspaceView>((resolve) => {
    finishPlacement = resolve;
  });
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.workspaces.launch") return { terminal, receipt, workspace: observed, live: true };
    if (name === "homecli.layout.place") return saving;
    throw new Error(name);
  });
  try {
    await render({ recoveries: [request] });
    await click(retry());
    expect(calls("homecli.workspaces.launch")).toEqual([request]);
    expect(calls("homecli.layout.place")).toEqual([placement(6)]);
    expect(onRecovery).toHaveBeenLastCalledWith(pending, true);
    expect(qc.getQueryData(key)).toEqual(observed);
    await act(() => root.render(null));
    await render({ current: observed, recoveries: [pending], busy: true });
    let finishRead!: (result: WorkspaceView) => void;
    const stale = new Promise<WorkspaceView>((resolve) => {
      finishRead = resolve;
    });
    const oldRead = qc.fetchQuery({ queryKey: key, queryFn: () => stale }).catch(() => undefined);
    const otherRead = qc.fetchQuery({ queryKey: other, queryFn: () => stale });
    await act(async () => finishPlacement(placed));
    expect(finish).toHaveBeenCalledWith(true);
    expect(onRecovery).toHaveBeenLastCalledWith(request, false);
    finishRead(observed);
    await Promise.all([oldRead, otherRead]);
    expect(qc.getQueryData(other)).toEqual(observed);
    expect(qc.getQueryData(key)).toEqual(placed);
    await accept(observed);
    expect(qc.getQueryData(key)).toEqual(placed);
  } finally {
    qc.clear();
  }
});

test("历史回执迟于补放时不覆盖新布局，缓存写入后按当前工具和实际落位决定聚焦", async () => {
  const qc = new QueryClient();
  const owner = {
    id: scope.spaceId,
    revision: scope.spaceRevision,
    name: "box",
    machineId: terminal.machineId,
    root: "/fixture",
    createdAt: "2026-01-01",
    colorSlot: 0,
    hidden: false,
  };
  const currentToolKey = { current: "history" };
  const home = {
    qc,
    engine,
    aux: "history",
    desktop: true,
    targetReady: owner.id,
    setRemoteFocus: vi.fn(),
    setCheckoutSelection: vi.fn(),
    setAux: vi.fn(),
  };
  const args = [
    home,
    { remote: owner, toolSpace: owner, remoteOnline: true, remoteSpaces: {}, hosts: {}, targetView: { data: view } },
    { toolKey: currentToolKey.current, historyMemory: { current: new Map() }, overlay: true },
    {},
    { currentToolKey },
    {},
    {},
    {},
    {},
  ] as unknown as Parameters<typeof workspaceToolContent>;
  const history = workspaceToolContent(...args);
  if (!isValidElement<ComponentProps<typeof TargetHistory>>(history) || history.type !== TargetHistory)
    throw new Error("未打开目标机历史");
  const key = queryKey(engine.vaultId, "homecli.layout.get", scope);
  try {
    await rememberTargetWorkspace(qc, engine.vaultId, placed, owner.revision);
    const reply = history.props.onTerminal(observed, "source-session", owner);
    currentToolKey.current = "other-pane";
    await reply;
    expect(qc.getQueryData(key)).toEqual(placed);
    expect(home.setRemoteFocus).not.toHaveBeenCalled();
    currentToolKey.current = "history";
    const closed = { id: "old", pane: { kind: "leaf" as const, id: "old-pane", sessionId: "closed-session" } };
    await history.props.onTerminal({ ...observed, layout: { tabs: [closed] } }, "closed-session", owner);
    expect(qc.getQueryData(key)).toEqual(placed);
    expect(home.setRemoteFocus).not.toHaveBeenCalled();
    expect(home.setCheckoutSelection).not.toHaveBeenCalled();
    expect(home.setAux).not.toHaveBeenCalled();
    await history.props.onTerminal(observed, "source-session", owner);
    expect(qc.getQueryData(key)).toEqual(placed);
    expect(home.setRemoteFocus).toHaveBeenCalledExactlyOnceWith({ id: "source-session", request: expect.any(String) });
    expect(home.setAux).toHaveBeenCalledWith(null);
  } finally {
    qc.clear();
  }
});

test.each(["unknown", "rejected"])("原启动遇到认证失效时按照写入结果 %s 保留或清除恢复项", async (outcome) => {
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.workspaces.launch") throw new CapabilityError("UNAUTHENTICATED", "令牌失效", { outcome });
    if (name === "homecli.layout.get") return observed;
    throw new Error(name);
  });
  await render({ recoveries: [request] });
  await click(retry());
  expect(onRecovery).toHaveBeenLastCalledWith(request, outcome === "unknown");
  expect(calls("homecli.workspaces.launch")).toEqual([request]);
  expect(calls("homecli.layout.place")).toEqual([]);
  expect(finish).toHaveBeenCalledWith(false);
});

test("补放再次冲突、重试断线后保留原地址，只按原代次和最新版本重试标签", async () => {
  let version = 6;
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.workspaces.launch") return { terminal, receipt, workspace: observed, live: true };
    if (name === "homecli.machines.terminal") return terminal;
    if (name === "homecli.layout.get") return { ...view, version };
    if (name === "homecli.layout.place") {
      if (++version === 7) throw new CapabilityError("VERSION_CONFLICT", "布局冲突");
      if (version === 8) throw new CapabilityError("HERDR_UNAVAILABLE", "断线");
      return { ...placed, version };
    }
    throw new Error(name);
  });
  await render({ recoveries: [request] });
  await click(retry());
  expect(onRecovery.mock.calls).toEqual([
    [request, true],
    [pending, true],
  ]);
  expect(finish).toHaveBeenLastCalledWith(false);
  await act(() => root.render(null));
  await render({ recoveries: [pending] });
  expect(outer.textContent).toContain("box/t3");
  expect(retry().textContent).toContain("放入标签");
  await click(retry());
  expect(onRecovery.mock.calls.every(([, keep]) => keep)).toBe(true);
  expect(finish).toHaveBeenLastCalledWith(false);
  await render({ recoveries: [pending], connected: false });
  expect(retry().disabled).toBe(true);
  await render({ recoveries: [pending] });
  await click(retry());
  expect(calls("homecli.workspaces.launch")).toEqual([request]);
  expect(calls("homecli.machines.terminal")).toEqual([{ id: request.id }, { id: request.id }]);
  expect(calls("homecli.layout.place")).toEqual([placement(6), placement(7), placement(8)]);
  expect(onView).toHaveBeenLastCalledWith({ ...placed, version: 9 });
  expect(onRecovery).toHaveBeenLastCalledWith(pending, false);
  expect(finish).toHaveBeenLastCalledWith(true);
});

const retained = { ...terminal, generation: receipt.processGeneration, connection: "live", keep: true };
test.each(["已落位并保留", "已退出"])("重试回读原终端%s时撤销恢复项，不再写入或启动", async (outcome) => {
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [retained] };
    if (name === "homecli.machines.terminal") return outcome === "已退出" ? { ...terminal, exitCode: null } : terminal;
    if (name === "homecli.layout.get") return outcome === "已退出" ? observed : placed;
    throw new Error(name);
  });
  await render({ recoveries: [pending] });
  await click(retry());
  expect(onRecovery).toHaveBeenCalledExactlyOnceWith(pending, false);
  expect(calls("homecli.workspaces.launch")).toEqual([]);
  expect(calls("homecli.layout.place")).toEqual([]);
  if (outcome === "已退出") expect(outer.textContent).toContain("原终端已退出");
  else expect(onView).toHaveBeenLastCalledWith(placed);
});

test("补放被拒后回读到同名新进程不认作原进程，也不改用新代次重试", async () => {
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals")
      return { ready: true, terminals: [{ ...terminal, generation: "other", connection: "live" }] };
    if (name === "homecli.machines.terminal") return terminal;
    if (name === "homecli.layout.get") return calls(name).length === 1 ? observed : placed;
    if (name === "homecli.layout.place") throw new CapabilityError("VERSION_CONFLICT", "代次变化");
    throw new Error(name);
  });
  await render({ recoveries: [pending] });
  await click(retry());
  await render({ recoveries: [pending], current: placed });
  expect(outer.textContent).toContain("代次变化");
  await click(retry());
  expect(outer.textContent).toContain("无法核实原终端的进程代次");
  expect(calls("homecli.layout.place")).toEqual([placement(6)]);
  expect(calls("homecli.workspaces.launch")).toEqual([]);
  expect(onRecovery.mock.calls.every(([, keep]) => keep)).toBe(true);
  expect(finish).toHaveBeenCalledWith(false);
});

test("补放回执丢失后自动回读到原进程已落位且保留，按同一代次撤销恢复项", async () => {
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [retained] };
    if (name === "homecli.workspaces.launch") return { terminal, receipt, workspace: observed, live: true };
    if (name === "homecli.layout.place") throw new CapabilityError("RUN_UNKNOWN", "回执丢失");
    if (name === "homecli.layout.get") return placed;
    throw new Error(name);
  });
  await render({ recoveries: [request] });
  await click(retry());
  expect(onRecovery).toHaveBeenLastCalledWith(pending, true);
  expect(onView).toHaveBeenLastCalledWith(placed);
  await render({ recoveries: [pending], current: placed });
  expect(onRecovery).toHaveBeenLastCalledWith(pending, false);
  expect(calls("homecli.layout.place")).toEqual([placement(6)]);
  expect(calls("homecli.workspaces.launch")).toEqual([request]);
});

test("已落位但保留状态未确认时保持恢复入口，只能用原代次与落位标识重试", async () => {
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [{ ...retained, keep: false }] };
    if (name === "homecli.machines.terminal") return terminal;
    if (name === "homecli.layout.get") return placed;
    if (name === "homecli.layout.place") {
      if (calls(name).length === 1) throw new CapabilityError("RUN_UNKNOWN", "保留结果待核对");
      return placed;
    }
    throw new Error(name);
  });
  await render({ recoveries: [pending], current: placed });
  expect(outer.textContent).toContain("标签已保存，终端保留状态待核对");
  expect(retry().textContent).toBe("核对并保留原终端");
  await click(retry());
  expect(finish).toHaveBeenLastCalledWith(false);
  expect(onRecovery).not.toHaveBeenCalled();
  await click(retry());
  expect(calls("homecli.layout.place")).toEqual([placement(7), placement(7)]);
  expect(calls("homecli.workspaces.launch")).toEqual([]);
  expect(onRecovery).toHaveBeenCalledExactlyOnceWith(pending, false);
  expect(finish).toHaveBeenLastCalledWith(true);
});

test.each([{ writable: false }, { connected: false }])("恢复项遇到 %o 禁止补放", async (change) => {
  await render({ ...change, recoveries: [pending] });
  expect(retry().disabled).toBe(true);
  await click(retry());
  expectNoWrite();
  expect(calls("homecli.layout.place")).toEqual([]);
  expect(calls("homecli.workspaces.launch")).toEqual([]);
  expect(onRecovery).not.toHaveBeenCalled();
});

test.each([request, pending])("Space 已改版时只能查原终端或收起提示，不借新版补放或启动 %#", async (item) => {
  const stale = { ...item, spaceRevision: 6 };
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.machines.terminal") return terminal;
    throw new Error(name);
  });
  await render({ recoveries: [stale], writable: false });
  expect(retry().textContent).toBe("核对原终端");
  await click(retry());
  expect(calls("homecli.machines.terminal")).toEqual([{ id: item.id }]);
  expect(outer.textContent).toContain("box/t3 · 仍在运行");
  expect(onRecovery).not.toHaveBeenCalled();
  const dismiss = outer.querySelector<HTMLButtonElement>(
    '[data-testid="workspace-launch-recovery"] button:last-child',
  )!;
  expect(dismiss.textContent).toBe("收起提示");
  await click(dismiss);
  expect(onRecovery).toHaveBeenCalledExactlyOnceWith(stale, false);
  expectNoWrite();
  expect(engine.call.mock.calls.some(([, , options]) => options?.write)).toBe(false);
});

test("启动回执迟到时聚焦缓存实际采用的新版分栏", async () => {
  const qc = new QueryClient();
  const accept = (saved: WorkspaceView) => rememberTargetWorkspace(qc, engine.vaultId, saved, scope.spaceRevision);
  onView.mockImplementation(accept);
  const latest: WorkspaceView = {
    ...placed,
    version: 8,
    layout: {
      tabs: [view.layout.tabs[0]!, { id: "other", pane: { kind: "leaf", id: "other-leaf", sessionId: request.id } }],
    },
  };
  engine.call.mockImplementation(async (name: string) => {
    if (name === "homecli.layout.terminals") return { ready: true, terminals: [] };
    if (name === "homecli.workspaces.launch") return { terminal, receipt, workspace: placed, live: true };
    throw new Error(name);
  });
  try {
    await accept(latest);
    await render({ current: latest, recoveries: [request] });
    expect(tab("source").getAttribute("aria-selected")).toBe("true");
    await click(retry());
    expect(tab("other").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(outer.querySelector(`[data-terminal="${request.id}"]`));
    expect(calls("homecli.layout.place")).toEqual([]);
  } finally {
    qc.clear();
  }
});
