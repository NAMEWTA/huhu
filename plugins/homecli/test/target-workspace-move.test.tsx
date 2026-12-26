// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WorkspaceView } from "../src/shared/workspace-layout.js";
import { TargetWorkspaceCanvas } from "../src/ui/TargetWorkspaceCanvas.js";
import { rememberSpaceFocus } from "../src/ui/space-navigation.js";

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
const onView = vi.fn();
const noop = () => {};
let root: ReturnType<typeof createRoot>;
let outer: HTMLDivElement;
const render = (options: { connected?: boolean; writable?: boolean; busy?: boolean } = {}) =>
  act(async () => {
    root.render(
      <TargetWorkspaceCanvas
        scope={{ spaceId: view.spaceId, spaceRevision: 7 }}
        view={{ ...view, writable: options.writable ?? true }}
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
        recoveries={[]}
        onRecovery={noop}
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
