// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import type { FileEntry } from "../src/shared/files.js";
import { FileTable } from "../src/ui/FileTable.js";
import { fileTableWindow } from "../src/ui/file-table-window.js";

vi.mock("@huhu/workbench", () => ({ useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }) }));
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const entries: FileEntry[] = Array.from({ length: 5000 }, (_, i) => ({
  name: "fixture-" + String(i).padStart(4, "0") + ".txt",
  type: "file",
  mtime: 0,
  size: i,
  mode: "644",
}));
const changedFirst = [{ ...entries[0]!, name: "a-first-replacement.txt" }, ...entries.slice(1)];
const noop = () => undefined;

class ObservedNodes {
  static instances: ObservedNodes[] = [];
  readonly current = new Set<Element>();
  readonly attached: Element[] = [];
  readonly detached: Element[] = [];
  disconnected = false;
  constructor(private readonly receive: ResizeObserverCallback) {
    ObservedNodes.instances.push(this);
  }
  observe = (node: Element) => {
    this.current.add(node);
    this.attached.push(node);
  };
  unobserve = (node: Element) => {
    this.current.delete(node);
    this.detached.push(node);
  };
  disconnect = () => {
    this.current.clear();
    this.disconnected = true;
  };
  deliver(node: Element) {
    expect(this.current.has(node)).toBe(true);
    this.deliverQueued(node);
  }
  deliverQueued(node: Element) {
    this.receive([{ target: node } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
}

function fixture(withObserver = true) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  ObservedNodes.instances = [];
  vi.stubGlobal("ResizeObserver", withObserver ? ObservedNodes : undefined);
  const host = document.createElement("div");
  host.className = "ssh-file-list";
  document.body.append(host);
  const root = createRoot(host);
  const size = { width: 600, height: 320, row: 36, header: 40, offset: 80 };
  Object.defineProperty(host, "clientHeight", { configurable: true, get: () => size.height });
  Object.defineProperty(host, "clientWidth", { configurable: true, get: () => size.width });
  const reads = { host: 0, region: 0, header: 0, rows: [] as Element[] };
  const original = HTMLElement.prototype.getBoundingClientRect;
  const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === host) {
      reads.host++;
      return new DOMRect(0, 100, size.width, size.height);
    }
    if (this.matches(".ssh-file-table") && host.contains(this)) {
      reads.region++;
      return new DOMRect(0, 100 + size.offset - host.scrollTop, size.width, entries.length * size.row + size.header);
    }
    if (this.matches(".ssh-file-table thead") && host.contains(this)) {
      reads.header++;
      return new DOMRect(0, 0, size.width, size.header);
    }
    if (this.matches('[data-testid="files-row"]') && host.contains(this)) {
      reads.rows.push(this);
      return new DOMRect(0, 0, size.width, size.row);
    }
    return original.call(this);
  });
  const add = vi.spyOn(host, "addEventListener");
  const remove = vi.spyOn(host, "removeEventListener");
  const listeners = () =>
    add.mock.calls.filter(
      ([event, , options]) => event === "scroll" && typeof options === "object" && options?.passive === true,
    );
  const removed = (handler: EventListenerOrEventListenerObject) =>
    remove.mock.calls.filter(([event, listener]) => event === "scroll" && listener === handler);
  const render = (items = entries, compact = false, scope = "same-directory") =>
    act(() =>
      root.render(<FileTable caption="纯合成目录" entries={items} onOpen={noop} compact={compact} menuScope={scope} />),
    );
  const rows = () => [...host.querySelectorAll<HTMLElement>('[data-testid="files-row"]')];
  const assertWindow = (items = entries) => {
    const expected = fileTableWindow(
      items.length,
      Math.max(0, host.scrollTop - size.offset),
      size.height,
      size.row,
      size.header,
    );
    const actual = rows();
    expect(actual.map((row) => row.dataset.fileRowName)).toEqual(
      items.slice(expected.start, expected.end).map((item) => item.name),
    );
    expect(actual.length).toBeLessThan(40);
    expect(host.querySelector("table")?.getAttribute("aria-rowcount")).toBe(String(items.length + 1));
    return expected;
  };
  const scroll = (top: number) =>
    act(() => {
      host.scrollTop = top;
      host.dispatchEvent(new Event("scroll"));
    });
  let closed = false;
  return {
    host,
    size,
    reads,
    render,
    rows,
    assertWindow,
    scroll,
    listeners,
    removed,
    unmount: async () => {
      if (!closed) {
        closed = true;
        await act(() => root.unmount());
      }
    },
    close: async () => {
      if (!closed) await act(() => root.unmount());
      closed = true;
      add.mockRestore();
      remove.mockRestore();
      measure.mockRestore();
      host.remove();
      vi.unstubAllGlobals();
    },
  };
}

test("A20 嵌套实际滚动宿主首次只读取一次完整几何，显式宽窄resize重新读取表头和当前首行", async () => {
  const f = fixture();
  try {
    await f.render();
    const first = f.rows()[0]!;
    expect(f.reads).toEqual({ host: 1, region: 1, header: 1, rows: [first] });
    f.assertWindow();
    const observer = ObservedNodes.instances[0]!;
    expect(observer.current).toEqual(new Set([f.host, f.host.querySelector("thead"), first]));
    // A real observed host can become narrower, its rows and header taller.
    // JSDOM has no layout engine: only the physical rect getters are fixtures,
    // not the observer ownership, React commit, or product window calculation.
    Object.assign(f.size, { width: 320, height: 260, row: 48, header: 44 });
    const before = { ...f.reads, rows: f.reads.rows.length };
    await act(() => observer.deliver(f.host));
    expect(f.reads.host - before.host).toBe(1);
    expect(f.reads.region - before.region).toBe(1);
    expect(f.reads.header - before.header).toBe(1);
    expect(f.reads.rows.slice(before.rows)).toEqual([f.rows()[0]]);
    f.assertWindow();
    expect(ObservedNodes.instances).toHaveLength(1);
    Object.assign(f.size, { row: 32, header: 36 });
    const compactReads = f.reads.rows.length;
    await f.render(entries, true);
    expect(f.reads.rows.slice(compactReads)).toEqual([f.rows()[0]]);
    f.assertWindow();
    expect(ObservedNodes.instances).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("A20 同范围同起点重新读取并换首行名称，旧实际行解绑且观察新真实行", async () => {
  const f = fixture();
  try {
    await f.render();
    const before = f.rows()[0]!;
    const observer = ObservedNodes.instances[0]!;
    expect(observer.current.has(before)).toBe(true);
    await f.render(changedFirst);
    const after = f.rows()[0]!;
    expect(after.dataset.fileRowName).toBe(changedFirst[0]!.name);
    expect(after).not.toBe(before);
    expect(before.isConnected).toBe(false);
    expect(f.host.scrollTop).toBe(0);
    expect(ObservedNodes.instances).toHaveLength(1);
    expect(observer.current.has(before)).toBe(false);
    expect(observer.detached).toContain(before);
    expect(observer.current).toEqual(new Set([f.host, f.host.querySelector("thead"), after]));
    expect(observer.attached.filter((node) => node === after)).toHaveLength(1);
    f.size.row = 44;
    await act(() => observer.deliver(after));
    expect(f.reads.rows.at(-1)).toBe(after);
    f.assertWindow(changedFirst);
  } finally {
    await f.close();
  }
});

test("A20 同一真实滚动宿主跨多个窗口和两端保持唯一观察器及scroll绑定，卸载真实清理", async () => {
  const f = fixture();
  try {
    await f.render();
    const observer = ObservedNodes.instances[0]!;
    const initial = f.rows()[0]!;
    const listener = f.listeners()[0]?.[1];
    expect(listener).toBeTruthy();
    for (const top of [3600, 7200, f.size.offset + f.size.header + entries.length * f.size.row - f.size.height, 0]) {
      await f.scroll(top);
      const first = f.rows()[0]!;
      const expected = f.assertWindow();
      expect(first.dataset.fileRowName).toBe(entries[expected.start]!.name);
      expect(ObservedNodes.instances).toHaveLength(1);
      expect(f.listeners()).toHaveLength(1);
      expect(observer.current).toEqual(new Set([f.host, f.host.querySelector("thead"), first]));
      expect(f.removed(listener!)).toHaveLength(0);
    }
    expect(observer.detached).toContain(initial);
    expect(f.rows()[0]!.dataset.fileRowName).toBe(entries[0]!.name);
    // New committed directory resets even when the last row had focus; old scope reread preserves offset.
    await f.scroll(3600);
    await f.render(entries.map((item) => ({ ...item })));
    expect(f.host.scrollTop).toBe(3600);
    const oldScopeRow = f.rows()[0]!;
    await f.render(entries, false, "new-directory");
    expect(f.host.scrollTop).toBe(0);
    expect(f.rows()[0]!.dataset.fileRowName).toBe(entries[0]!.name);
    expect(oldScopeRow.isConnected).toBe(false);
    expect(observer.current).toEqual(new Set([f.host, f.host.querySelector("thead"), f.rows()[0]]));
    expect(ObservedNodes.instances).toHaveLength(1);
    await f.unmount();
    expect(observer.disconnected).toBe(true);
    expect(observer.current.size).toBe(0);
    expect(f.removed(listener!)).toHaveLength(1);
    const lastRead = { ...f.reads, rows: f.reads.rows.length };
    // An already queued observer notification cannot access unmounted owned DOM.
    await act(() => observer.deliverQueued(oldScopeRow));
    expect({ ...f.reads, rows: f.reads.rows.length }).toEqual(lastRead);
  } finally {
    await f.close();
  }
});

test("A20 没有ResizeObserver时同起点首行物理变化仍同步读取真实新行尺寸", async () => {
  const f = fixture(false);
  try {
    await f.render();
    const prior = f.rows()[0]!;
    const reads = f.reads.rows.length;
    f.size.row = 52;
    await f.render(changedFirst);
    const row = f.rows()[0]!;
    expect(row).not.toBe(prior);
    expect(prior.isConnected).toBe(false);
    expect(f.reads.rows.slice(reads)).toEqual([row]);
    f.assertWindow(changedFirst);
    expect(ObservedNodes.instances).toHaveLength(0);
  } finally {
    await f.close();
  }
});

test("A20 未打开行菜单不执行实际浮层feature探测，键盘打开与原退场命令仍完整", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const showDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "showPopover");
  const hideDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "hidePopover");
  const originalCSS = globalThis.CSS;
  const restoreNativeCapabilities = () => {
    if (showDescriptor) Object.defineProperty(HTMLElement.prototype, "showPopover", showDescriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    if (hideDescriptor) Object.defineProperty(HTMLElement.prototype, "hidePopover", hideDescriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
    vi.stubGlobal("CSS", originalCSS);
  };
  // Real ActionMenu/AnchoredPopover, only the native browser capabilities are fixtures.
  const show = vi.fn();
  const hide = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "showPopover", { configurable: true, value: show });
  Object.defineProperty(HTMLElement.prototype, "hidePopover", { configurable: true, value: hide });
  const supports = vi.fn((_name: string, _value?: string) => false);
  vi.stubGlobal("CSS", { ...globalThis.CSS, supports });
  const probes = () => supports.mock.calls.filter(([name]) => name === "position-area" || name === "overlay");
  const action = vi.fn();
  const factory = vi.fn((entry: FileEntry) => [
    { id: "first", label: "属性", run: () => action(entry.name) },
    { id: "second", label: "打开", run: noop },
  ]);
  try {
    await act(() =>
      root.render(<FileTable caption="纯合成目录" entries={entries} onOpen={noop} menuActions={factory} />),
    );
    expect(factory).not.toHaveBeenCalled();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(probes()).toHaveLength(0);
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
    trigger.focus();
    await act(() =>
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
    );
    const syntheticSurface = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(syntheticSurface.getAttribute("aria-label")).toBe("操作 fixture-0000.txt");
    expect(probes().length).toBeGreaterThan(0);
    expect(show).toHaveBeenCalled();
    await act(() => trigger.click());
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(hide).toHaveBeenCalled();

    // JSDOM has no real showPopover: the capability stub above cannot place a
    // popover in its top layer. It leaves popover=manual unfocusable. Restore
    // actual host capability, then use the genuine fallback DOM/menu, with no
    // mock focus and no product method replacement, for the keyboard journey.
    restoreNativeCapabilities();
    trigger.focus();
    await act(() =>
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
    );
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu.getAttribute("aria-label")).toBe("操作 fixture-0000.txt");
    const first = menu.querySelector<HTMLButtonElement>('[data-menu-action="first"]')!;
    const second = menu.querySelector<HTMLButtonElement>('[data-menu-action="second"]')!;
    expect(document.activeElement).toBe(first);
    await act(() =>
      first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
    );
    expect(document.activeElement).toBe(second);
    await act(() =>
      second.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true })),
    );
    expect(document.activeElement).toBe(first);
    const layer = menu.closest<HTMLElement>(".hu-anchored-popover")!;
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    Object.defineProperty(layer, "getAnimations", { configurable: true, value: () => [{ finished }] });
    await act(() => {
      first.click();
      first.click();
    });
    expect(action).toHaveBeenCalledExactlyOnceWith(entries[0]!.name);
    expect(layer.isConnected).toBe(true);
    expect(layer.hasAttribute("inert")).toBe(true);
    await act(() => finish());
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(() => root.unmount());
    restoreNativeCapabilities();
    container.remove();
    vi.unstubAllGlobals();
  }
});
