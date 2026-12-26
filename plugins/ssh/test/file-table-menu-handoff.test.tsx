// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import type { FileEntry } from "../src/shared/files.js";
import { FileTable } from "../src/ui/FileTable.js";
vi.mock("@huhu/workbench", () => ({ useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }) }));
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const entries: FileEntry[] = Array.from({ length: 5000 }, (_, i) => ({
  name: "fixture-" + String(i).padStart(4, "0") + ".txt",
  type: "file",
  mtime: 0,
  size: i,
  mode: "644",
}));

test("A20共享行菜单普通命令在原激活事件立即且仅执行一次，待交接命令不可跨同名目录", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const order: string[] = [];
  const handoff = vi.fn<(scope: string, entry: string) => void>();
  const render = (scope: string) =>
    act(() =>
      root.render(
        <FileTable
          caption="5000项合成文件"
          entries={entries}
          menuScope={scope}
          onOpen={() => undefined}
          menuActions={(entry) => [
            { id: "download", label: "直接操作", run: () => order.push(scope + ":" + entry.name) },
            {
              id: "properties",
              label: "打开后继",
              run: () => handoff(scope, entry.name),
              resolveNextFocus: () => null,
            },
          ]}
        />,
      ),
    );
  const trigger = () => container.querySelector<HTMLButtonElement>('button[aria-label="操作 fixture-0000.txt"]')!;
  const item = (id: string) =>
    document.querySelector<HTMLButtonElement>(`[role="menuitem"][data-menu-action="${id}"]`)!;
  const suspendExit = (node: HTMLElement) => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const layer = node.closest<HTMLElement>(".hu-anchored-popover")!;
    Object.defineProperty(layer, "getAnimations", { configurable: true, value: () => [{ finished }] });
    return { layer, finish };
  };
  try {
    await render("fixture-A");
    const anchor = trigger();
    await act(() => anchor.click());
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1);
    const direct = item("download");
    const directExit = suspendExit(direct);
    await act(() => {
      order.push("begin");
      direct.click();
      // Reentrant/rapid second activation before the event's commit cannot run.
      direct.click();
      order.push("returned");
      expect(order).toEqual(["begin", "fixture-A:fixture-0000.txt", "returned"]);
    });
    expect(directExit.layer.hasAttribute("inert")).toBe(true);
    await act(() => directExit.finish());
    expect(document.activeElement).toBe(anchor);
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(0);
    await act(() => anchor.click());
    const deferred = item("properties");
    const deferredExit = suspendExit(deferred);
    await act(() => {
      deferred.click();
      deferred.click();
    });
    expect(deferredExit.layer.hasAttribute("inert")).toBe(true);
    expect(handoff).not.toHaveBeenCalled();
    // Reuse the exact same entries and names but commit a distinct directory.
    // The old delayed ordinary command must not run with a new menu owner.
    await render("fixture-B");
    expect(anchor.isConnected).toBe(false);
    expect(trigger()).not.toBe(anchor);
    await act(() => deferredExit.finish());
    expect(handoff).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(container.querySelector("[data-file-virtual]"));
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(0);
    await act(() => trigger().click());
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1);
    await act(() => item("properties").click());
    expect(handoff).toHaveBeenCalledExactlyOnceWith("fixture-B", "fixture-0000.txt");
    expect(order).toEqual(["begin", "fixture-A:fixture-0000.txt", "returned"]);
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

test("A20新提交文件范围重新显示首屏，同范围重读不抹去末行滚动位置", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (scope: string, items: FileEntry[]) =>
    act(() =>
      root.render(
        <FileTable
          caption="5000项合成文件"
          entries={items}
          menuScope={scope}
          onOpen={() => undefined}
          menuActions={() => [{ id: "properties", label: "属性", run: () => undefined }]}
        />,
      ),
    );
  const open = (name: string) =>
    container.querySelector<HTMLButtonElement>(`[data-file-row-name="${name}"] [data-testid="files-open"]`);
  try {
    await render("fixture-A", entries);
    const viewport = container.querySelector<HTMLElement>("[data-file-virtual]")!;
    Object.defineProperty(viewport, "clientHeight", { configurable: true, value: 320 });
    await act(() => {
      viewport.dispatchEvent(new Event("scroll"));
    });
    await act(() => {
      const first = open("fixture-0000.txt")!;
      first.focus();
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
    });
    expect(open("fixture-4999.txt")).not.toBeNull();
    expect(open("fixture-0000.txt")).toBeNull();
    const position = viewport.scrollTop;
    expect(position).toBeGreaterThan(0);
    // Genuine directory reread replaces the entry objects, not the scope.
    await render(
      "fixture-A",
      entries.map((entry) => ({ ...entry })),
    );
    expect(viewport.scrollTop).toBe(position);
    expect(open("fixture-4999.txt")).not.toBeNull();
    await render("fixture-B", entries);
    expect(viewport.scrollTop).toBe(0);
    expect(open("fixture-0000.txt")).not.toBeNull();
    expect(open("fixture-4999.txt")).toBeNull();
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
