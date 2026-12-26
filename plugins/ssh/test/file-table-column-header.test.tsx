// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useMemo, useState, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import type { FileEntry } from "../src/shared/files.js";
import { deviceDefaults } from "../src/ui/device-preferences.js";
import { FileTable } from "../src/ui/FileTable.js";
import { fileTableWindow } from "../src/ui/file-table-window.js";

vi.mock("@huhu/workbench", () => ({ useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }) }));
const { resizeRender } = vi.hoisted(() => ({ resizeRender: vi.fn() }));
vi.mock("../src/ui/FileColumnResize.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ui/FileColumnResize.js")>();
  return {
    ...actual,
    FileColumnResize(props: Parameters<typeof actual.FileColumnResize>[0]) {
      resizeRender(props.label, props.width);
      return <actual.FileColumnResize {...props} />;
    },
  };
});

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const entries: FileEntry[] = Array.from({ length: 5000 }, (_, i) => ({
  name: "fixture-" + String(4999 - i).padStart(4, "0") + ".log",
  type: "file",
  size: i,
  mtime: i * 1000,
  mode: i % 2 ? "-rw-r--r--" : "-rwxr-x---",
}));
const ordered = [...entries].sort((a, b) => a.name.localeCompare(b.name));
const noop = () => undefined;
const menuActions = () => [];
const preferencesKey = "huhu.ssh.device-preferences.v1";

function fixture() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", undefined);
  const previous = localStorage.getItem(preferencesKey);
  localStorage.removeItem(preferencesKey);
  resizeRender.mockClear();
  const host = document.createElement("div");
  host.className = "ssh-file-list";
  document.body.append(host);
  Object.defineProperty(host, "clientHeight", { configurable: true, value: 600 });
  const root = createRoot(host);
  const original = HTMLElement.prototype.getBoundingClientRect;
  const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === host) return new DOMRect(0, 0, 800, 600);
    if (host.contains(this)) {
      if (this.matches(".ssh-file-table")) return new DOMRect(0, -host.scrollTop, 800, 140040);
      if (this.matches("thead")) return new DOMRect(0, 0, 800, 40);
      if (this.matches('[data-testid="files-row"]')) return new DOMRect(0, 0, 800, 28);
    }
    return original.call(this);
  });
  const replaced = vi.fn<(names: string[]) => void>();
  function Pane() {
    const [names, setNames] = useState<string[]>([]);
    const selection = useMemo(
      () => ({
        names,
        disabled: false,
        toggle: (name: string) =>
          setNames((old) => (old.includes(name) ? old.filter((id) => id !== name) : [...old, name])),
        setAll: (next: string[]) => {
          replaced(next);
          setNames(next);
        },
      }),
      [names],
    );
    return (
      <FileTable
        caption="合成目录"
        entries={entries}
        onOpen={noop}
        menuActions={menuActions}
        menuScope="same-directory"
        selection={selection}
      />
    );
  }
  const header = () => host.querySelector("thead")!;
  const names = () =>
    [...host.querySelectorAll<HTMLElement>('[data-testid="files-row"]')].map((node) => node.dataset.fileRowName!);
  const scroll = async (top: number) =>
    act(() => {
      host.scrollTop = top;
      host.dispatchEvent(new Event("scroll"));
    });
  const assertWindow = (items = ordered) => {
    const actual = fileTableWindow(5000, host.scrollTop, 600, 28, 40);
    expect(names()).toEqual(items.slice(actual.start, actual.end).map((entry) => entry.name));
    expect(names().length).toBeLessThan(40);
    expect(host.querySelector("table")?.getAttribute("aria-rowcount")).toBe("5001");
  };
  const nameHeader = () => header().querySelector<HTMLElement>('th[data-file-column="name"]')!;
  return {
    host,
    header,
    names,
    scroll,
    nameHeader,
    assertWindow,
    replaced,
    mount: () => act(() => root.render(<Pane />)),
    close: async () => {
      await act(() => root.unmount());
      rect.mockRestore();
      host.remove();
      if (previous === null) localStorage.removeItem(preferencesKey);
      else localStorage.setItem(preferencesKey, previous);
      vi.unstubAllGlobals();
    },
  };
}

test("虚拟窗口与列头共享一次列选择，偏好变化同步更新行、列头和时间格式化", async () => {
  const f = fixture();
  const reads = vi.spyOn(deviceDefaults.hiddenFileColumns, "includes");
  const dates = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
  const row = () => f.host.querySelector<HTMLTableRowElement>('[data-testid="files-row"]')!;
  const setColumns = (hiddenFileColumns: string[]) =>
    act(() => {
      const newValue = JSON.stringify({ hiddenFileColumns });
      localStorage.setItem(preferencesKey, newValue);
      window.dispatchEvent(new StorageEvent("storage", { key: preferencesKey, newValue }));
    });
  try {
    await f.mount();
    f.assertWindow();
    expect(row().cells).toHaveLength(6);
    expect(reads.mock.calls.map(([key]) => key).sort()).toEqual(["mode", "mtime", "size"]);
    await f.scroll(3200);
    f.assertWindow();
    expect(reads).toHaveBeenCalledTimes(3);
    const current = row();
    const time = current.querySelector('[data-file-column="mtime"]')!.textContent;
    expect(time).toBeTruthy();
    dates.mockClear();
    await setColumns(["size", "mtime", "mode"]);
    f.assertWindow();
    expect(row()).toBe(current);
    expect(f.header().querySelectorAll("th")).toHaveLength(3);
    expect(row().cells).toHaveLength(3);
    expect(row().querySelector('[data-file-column="mtime"]')).toBeNull();
    expect(dates).not.toHaveBeenCalled();
    await setColumns([]);
    expect(f.header().querySelectorAll("th")).toHaveLength(6);
    expect(row().cells).toHaveLength(6);
    expect(row().querySelector('[data-file-column="mtime"]')?.textContent).toBe(time);
    expect(dates).toHaveBeenCalled();
  } finally {
    dates.mockRestore();
    reads.mockRestore();
    await f.close();
  }
});

test("首个真实几何全窗口及后续滚动不重渲染未变化的四个原生列宽控件", async () => {
  const f = fixture();
  try {
    await f.mount();
    const thead = f.header();
    const sort = f.nameHeader().querySelector("button")!;
    const firstCalls = resizeRender.mock.calls.length;
    expect(thead.querySelectorAll('[role="separator"]')).toHaveLength(4);
    f.assertWindow();
    await act(() => sort.focus());
    for (const top of [3200, 6400, 9600, 139440, 0]) {
      await f.scroll(top);
      f.assertWindow();
      expect(f.header()).toBe(thead);
      expect(document.activeElement).toBe(sort);
    }
    // This observes only ordinary component renders through the real underlying
    // ResizeHandle; it is not a browser paint or latency assertion.
    expect(firstCalls).toBe(4);
    expect(resizeRender).toHaveBeenCalledTimes(4);
  } finally {
    await f.close();
  }
});

test("文件首末屏权限直接放在等宽单元格，名称按钮保留完整名称与图标", async () => {
  const f = fixture();
  try {
    await f.mount();
    for (const top of [0, 139440, 0]) {
      await f.scroll(top);
      f.assertWindow();
      const { start, end } = fileTableWindow(5000, top, 600, 28, 40);
      const rows = [...f.host.querySelectorAll<HTMLTableRowElement>('[data-testid="files-row"]')];
      const actual = rows.map((row) => {
        expect(row.cells).toHaveLength(6);
        const mode = row.querySelector("td.mono")!;
        expect(mode.childElementCount).toBe(0);
        const button = row.querySelector<HTMLButtonElement>('[data-testid="files-open"]')!;
        expect(button.disabled).toBe(false);
        expect(button.querySelector("[data-file-icon]")).not.toBeNull();
        return [button.title, button.textContent, mode.textContent];
      });
      expect(actual).toEqual(ordered.slice(start, end).map(({ name, mode }) => [name, name, mode]));
    }
  } finally {
    await f.close();
  }
});

test("无拖放手柄的首屏和末屏选择列只挂原生复选框，键盘跨窗保留已选项", async () => {
  const f = fixture();
  const checks = () => {
    f.assertWindow();
    const inputs = f.host.querySelectorAll<HTMLInputElement>('[data-testid="files-row"] > td:first-child > input');
    const labels = [...inputs].map((input) => input.getAttribute("aria-label"));
    expect(labels).toEqual(f.names().map((name) => "选择 " + name));
    return inputs;
  };
  try {
    await f.mount();
    const first = checks()[0]!;
    expect(first.type).toBe("checkbox");
    await act(() => {
      first.focus();
      first.click();
    });
    expect(first.checked).toBe(true);
    const end = new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true });
    await act(() => first.dispatchEvent(end));
    const last = checks();
    expect(document.activeElement).toBe(last[last.length - 1]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("选择 " + ordered.at(-1)!.name);
    await f.scroll(0);
    expect(checks()[0]?.checked).toBe(true);
  } finally {
    await f.close();
  }
});

test("真实表头继续按原始目录次序全选、排序和键盘调整列宽", async () => {
  const f = fixture();
  try {
    await f.mount();
    const headerCheck = f.header().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    const first = f.host.querySelector<HTMLInputElement>('[data-testid="files-row"] input[type="checkbox"]')!;
    await act(() => first.click());
    expect(headerCheck.indeterminate).toBe(true);
    await act(() => headerCheck.click());
    expect(f.replaced).toHaveBeenCalledExactlyOnceWith(entries.map((entry) => entry.name));
    expect(headerCheck.checked).toBe(true);
    expect(headerCheck.indeterminate).toBe(false);
    const name = f.nameHeader();
    const sort = name.querySelector("button")!;
    await act(() => sort.click());
    expect(name.getAttribute("aria-sort")).toBe("descending");
    f.assertWindow([...ordered].reverse());
    const resize = name.querySelector<HTMLElement>('[role="separator"]')!;
    const width = Number(resize.getAttribute("aria-valuenow"));
    const key = (isComposing: boolean) =>
      act(() =>
        resize.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true, isComposing }),
        ),
      );
    await key(true);
    expect(resize.getAttribute("aria-valuenow")).toBe(String(width));
    await key(false);
    expect(resize.getAttribute("aria-valuenow")).toBe(String(width + 8));
    expect(JSON.parse(localStorage.getItem(preferencesKey)!).fileColumnWidths.name).toBe(width + 8);
    expect(f.header().querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    f.assertWindow([...ordered].reverse());
  } finally {
    await f.close();
  }
});
