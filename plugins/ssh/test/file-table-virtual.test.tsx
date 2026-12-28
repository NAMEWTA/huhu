// @vitest-environment jsdom
import { FileIcon, FileRowIcon } from "@huhu/ui";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import postcss from "postcss";
import { act, Profiler, useEffect, useState, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import type { FileEntry } from "../src/shared/files.js";
import { FileTable } from "../src/ui/FileTable.js";
import { fileTableWindow } from "../src/ui/file-table-window.js";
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
test("5000项窗口只产生实际所需行，包括两端、不同密度与可见范围", () => {
  const first = fileTableWindow(5000, 0, 320, 32, 40);
  expect(first.start).toBe(0);
  expect(first.end).toBeLessThan(40);
  const last = fileTableWindow(5000, 160000, 320, 32, 40);
  expect(last.end).toBe(5000);
  expect(last.end - last.start).toBeLessThan(40);
  expect(first.before + first.after + (first.end - first.start) * 32).toBe(5000 * 32);
  expect(fileTableWindow(5000, 0, 320, 48, 40).end).toBeLessThanOrEqual(first.end);
});
test("虚拟目录只为已注册文档的列头和安全字形启用字重轴，字体失效后立即恢复原级联", async () => {
  const axes = new Map<string, string>();
  for (const [sheet, axis] of [
    ["../src/ui/file-workspace-table.css", '"wght" 700'],
    ["../../../packages/ui/src/styles/components/button-base.css", '"wght" 500'],
  ] as const) {
    const css = postcss.parse(readFileSync(new FileURL(sheet, import.meta.url), "utf8"));
    css.walkRules((rule) => {
      rule.walkDecls("font-variation-settings", (decl) => {
        expect(decl.value).toBe(axis);
        expect(rule.parent).toMatchObject({ name: "supports", params: '(font-variation-settings: "wght" 500)' });
        expect(
          rule.nodes.some((node) => node.type === "decl" && node.prop === "font-weight" && node.value === "400"),
        ).toBe(true);
        axes.set(decl.value, rule.selector);
      });
    });
  }
  const headers = axes.get('"wght" 700')!;
  const buttons = axes.get('"wght" 500')!;
  expect(headers).toBeTruthy();
  expect(buttons).toBeTruthy();
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const mixed = [{ ...entries[0]!, name: "fixture-0001-📁.txt" }, ...entries];
  const table = (items: FileEntry[]) => (
    <FileTable caption="远端目录" entries={items} menuActions={() => []} onOpen={() => {}} />
  );
  const marker = "data-ui-noto-variable";
  try {
    await act(() => root.render(table(mixed)));
    expect(document.querySelector(headers)).toBeNull();
    expect(document.querySelector(buttons)).toBeNull();
    document.documentElement.setAttribute(marker, "");
    expect(element.querySelector("th:last-child")!.matches(headers)).toBe(true);
    expect(element.querySelector("th button.hu-btn")!.matches(buttons)).toBe(true);
    expect(element.querySelector('button[title="fixture-0000.txt"]')!.matches(buttons)).toBe(true);
    expect(element.querySelector('button[title="fixture-0001-📁.txt"]')!.matches(buttons)).toBe(false);
    document.documentElement.removeAttribute(marker);
    expect(document.querySelector(headers)).toBeNull();
    expect(document.querySelector(buttons)).toBeNull();
    document.documentElement.setAttribute(marker, "");
    await act(() => root.render(table(mixed.slice(0, 2))));
    expect(document.querySelector(headers)).toBeNull();
    expect(document.querySelector(buttons)).toBeNull();
  } finally {
    document.documentElement.removeAttribute(marker);
    await act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
test("虚拟文件行按原顺序合并同笔画的绝对路径，保留混合图形、相对起点和 Markdown", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    for (const [name, dir, merged] of [
      ["trace.LOG", false, true],
      ["笔记.txt", false, true],
      ["README", false, true],
      ["photo.png", false, false],
      ["example.ts", false, false],
      ["笔记.md", false, false],
      ["folder.txt", true, false],
    ] as const) {
      await act(() =>
        root.render(
          <>
            <FileIcon name={name} dir={dir} />
            <FileRowIcon name={name} dir={dir} />
          </>,
        ),
      );
      const original = host.firstElementChild!;
      const glyph = host.lastElementChild!;
      expect(host.childElementCount).toBe(2);
      expect(glyph.cloneNode(false).isEqualNode(original.cloneNode(false))).toBe(true);
      if (!merged) {
        expect(glyph.isEqualNode(original)).toBe(true);
        continue;
      }
      const paths = Array.from(original.children, (path) => path.getAttribute("d"));
      expect(paths.length).toBeGreaterThan(1);
      expect(glyph.childElementCount).toBe(1);
      expect(glyph.querySelector("path")?.getAttribute("d")).toBe(paths.join(" "));
    }
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

test("5000个合成文件实际FileTable只挂窗口、键盘到两端、保留跨窗口勾选和单一上下文菜单", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.appendChild(element);
  const root = createRoot(element);
  const action = vi.fn(),
    opened = vi.fn(),
    factory = vi.fn((entry: FileEntry) => [{ id: "inspect", label: "属性", run: () => action(entry.name) }]);
  function Pane({ scope, items }: { scope: string; items: FileEntry[] }) {
    const [names, setNames] = useState<string[]>([]);
    useEffect(() => setNames([]), [scope]);
    return (
      <FileTable
        caption="纯合成目录"
        entries={items}
        current={null}
        onOpen={opened}
        menuActions={factory}
        menuScope={scope}
        selection={{
          names,
          disabled: false,
          toggle: (name) => setNames((old) => (old.includes(name) ? old.filter((n) => n !== name) : [...old, name])),
          setAll: setNames,
        }}
      />
    );
  }
  const row = (name: string) =>
    [...element.querySelectorAll<HTMLElement>('[data-testid="files-row"]')].find((r) => r.dataset.fileRowName === name);
  const key = (node: HTMLElement, k: string, shift = false) =>
    act(() =>
      node.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey: shift, bubbles: true, cancelable: true })),
    );
  try {
    await act(() => root.render(<Pane scope="local-fixture-A" items={entries} />));
    const viewport = element.querySelector<HTMLElement>("[data-file-virtual]")!;
    expect(viewport).toBeTruthy();
    const strokes = '[data-testid="files-open"] svg[data-file-icon="text"][aria-hidden="true"] > path';
    const firstWindow = element.querySelectorAll('[data-testid="files-row"]');
    expect(firstWindow.length).toBeGreaterThan(1);
    expect(element.querySelectorAll(strokes)).toHaveLength(firstWindow.length);
    Object.defineProperty(viewport, "clientHeight", { configurable: true, value: 320 });
    await act(() => viewport.dispatchEvent(new Event("scroll")));
    expect(element.querySelectorAll('[data-testid="files-row"]').length).toBeLessThan(60);
    expect(element.querySelector("table")?.getAttribute("aria-rowcount")).toBe("5001");
    expect(factory).not.toHaveBeenCalled();
    const first = row("fixture-0000.txt")!;
    expect(first.querySelectorAll(strokes)).toHaveLength(1);
    await act(() => first.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    const firstOpen = first.querySelector<HTMLElement>('[data-testid="files-open"]')!;
    await act(() => firstOpen.focus());
    await key(firstOpen, "End");
    const last = row("fixture-4999.txt")!;
    expect(last).toBeTruthy();
    expect(last.querySelectorAll(strokes)).toHaveLength(1);
    expect(row("fixture-0000.txt")).toBeUndefined();
    expect(document.activeElement).toBe(last.querySelector('[data-testid="files-open"]'));
    await act(() => last.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(element.querySelector<HTMLInputElement>('th input[type="checkbox"]')?.indeterminate).toBe(true);
    await key(last.querySelector<HTMLElement>('[data-testid="files-open"]')!, "Home");
    const retained = row("fixture-0000.txt")!;
    expect(retained.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    await key(retained.querySelector<HTMLElement>('[data-testid="files-open"]')!, "End");
    await key(row("fixture-4999.txt")!.querySelector<HTMLElement>('[data-testid="files-open"]')!, "F10", true);
    expect(document.querySelectorAll('[role="menu"]').length).toBe(1);
    expect(document.querySelector('[role="menu"]')?.getAttribute("aria-label")).toBe("操作 fixture-4999.txt");
    const savedMenuItem = document.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    // Same name in a new fixture directory is not the old action owner.
    await act(() => root.render(<Pane scope="local-fixture-B" items={entries.map((x) => ({ ...x }))} />));
    await act(() => savedMenuItem.click());
    expect(action).not.toHaveBeenCalled();
    await act(() => {
      viewport.scrollTop = 0;
      viewport.dispatchEvent(new Event("scroll"));
    });
    const again = row("fixture-0000.txt")!;
    expect(again).toBeTruthy();
    expect(again.querySelectorAll(strokes)).toHaveLength(1);
    expect(again.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(false);
    await act(() => again.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 })));
    expect(document.querySelectorAll('[role="menu"]').length).toBe(1);
    expect(document.querySelector('[role="menu"]')?.getAttribute("aria-label")).toBe("操作 fixture-0000.txt");
    await act(() => document.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click());
    expect(action).toHaveBeenCalledExactlyOnceWith("fixture-0000.txt");
    expect(opened).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});

test("同一窗口重新布局不重建无变化的实际行，更新当前操作仍命中新所有者", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const noop = () => {};
  const handle = vi.fn((_name: string) => ({ onPointerDown: noop, onPointerMove: noop, onPointerUp: noop }));
  const selection = { names: [], disabled: false, toggle: noop, setAll: noop, handle };
  const opened = vi.fn(),
    replacement = vi.fn();
  const menuActions = () => [];
  const view = (caption: string, open: (entry: FileEntry) => void) => (
    <FileTable
      caption={caption}
      entries={entries}
      onOpen={open}
      menuActions={menuActions}
      selection={selection}
      menuScope="stable"
    />
  );
  try {
    await act(() => root.render(view("原目录", opened)));
    const button = element.querySelector<HTMLButtonElement>('[data-testid="files-open"]');
    expect(button).toBeTruthy();
    const initial = handle.mock.calls.length;
    expect(initial).toBeGreaterThan(0);
    await act(() => root.render(view("同一目录的说明", opened)));
    expect(handle).toHaveBeenCalledTimes(initial);
    expect(element.querySelector('[data-testid="files-open"]')).toBe(button);
    await act(() => root.render(view("新操作生效", replacement)));
    await act(() => button!.click());
    expect(opened).not.toHaveBeenCalled();
    expect(replacement).toHaveBeenCalledExactlyOnceWith(entries[0]);
  } finally {
    await act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});

test("A20 首次已提交窗口只读取一次真实表头和行尺寸，目录换代仍从第一行装配", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const noop = () => {};
  const selection = { names: [], disabled: false, toggle: noop, setAll: noop };
  const open = vi.fn();
  const menuActions = () => [];
  const view = (scope: string, items = entries) => (
    <FileTable
      caption="纯合成目录"
      entries={items}
      onOpen={open}
      menuActions={menuActions}
      selection={selection}
      menuScope={scope}
    />
  );
  const read = HTMLElement.prototype.getBoundingClientRect;
  let headerReads = 0,
    rowReads = 0;
  const geometry = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.matches(".ssh-file-table thead")) headerReads++;
    if (this.matches('.ssh-file-table [data-testid="files-row"]')) rowReads++;
    return read.call(this);
  });
  try {
    await act(() => root.render(view("synthetic-directory-a")));
    expect(headerReads).toBe(1);
    expect(rowReads).toBe(1);
    const viewport = element.querySelector<HTMLElement>("[data-file-virtual]")!;
    Object.defineProperty(viewport, "clientHeight", { configurable: true, value: 320 });
    await act(() => {
      viewport.scrollTop = 80000;
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(viewport.scrollTop).toBe(80000);
    expect(element.querySelector('[data-file-row-name="fixture-0000.txt"]')).toBeNull();
    await act(() => root.render(view("synthetic-directory-a", [...entries])));
    expect(viewport.scrollTop).toBe(80000);
    await act(() =>
      root.render(
        view(
          "synthetic-directory-b",
          entries.map((entry) => ({ ...entry })),
        ),
      ),
    );
    expect(viewport.scrollTop).toBe(0);
    expect(element.querySelector('[data-file-row-name="fixture-0000.txt"]')).toBeTruthy();
    expect(element.querySelectorAll('[data-testid="files-row"]').length).toBeLessThan(60);
  } finally {
    await act(() => root.unmount());
    geometry.mockRestore();
    element.remove();
    vi.unstubAllGlobals();
  }
});

test("A20 同次可见文件行复用库区参考年，跨年重绘仍更新真实时间文案", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const nowBefore = Date.parse("2026-12-31T15:59:59Z");
  const nowAfter = Date.parse("2026-12-31T16:00:00Z");
  const mtime = Date.parse("2026-06-01T02:03:00Z");
  const items = entries.map((entry) => ({ ...entry, mtime }));
  const noop = () => {};
  const selection = { names: [], disabled: false, toggle: noop, setAll: noop };
  const open = vi.fn();
  const menuActions = () => [];
  let commits = 0;
  const committedRows: number[] = [];
  const view = (caption: string) => (
    <Profiler
      id="a20-file-date"
      onRender={() => {
        commits++;
        committedRows.push(element.querySelectorAll('[data-testid="files-row"]').length);
      }}
    >
      <FileTable
        caption={caption}
        entries={items}
        onOpen={open}
        menuActions={menuActions}
        selection={selection}
        menuScope="synthetic-year-boundary"
      />
    </Profiler>
  );
  const clock = vi.spyOn(Date, "now").mockReturnValue(nowBefore);
  const format = Intl.DateTimeFormat.prototype.formatToParts;
  let referenceReads = 0,
    actualDateReads = 0;
  const parts = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockImplementation(function (
    this: Intl.DateTimeFormat,
    value?: Date | number,
  ) {
    if (value === nowBefore || value === nowAfter) referenceReads++;
    if (value instanceof Date && value.getTime() === mtime) actualDateReads++;
    return format.call(this, value);
  });
  try {
    await act(() => root.render(view("同一库区本年")));
    const rows = element.querySelectorAll('[data-testid="files-row"]').length;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(60);
    expect(commits).toBeGreaterThan(0);
    expect(committedRows).toHaveLength(commits);
    expect(committedRows.every((count) => count >= 1)).toBe(true);
    expect(committedRows.at(-1)).toBe(rows);
    expect(actualDateReads).toBe(committedRows.reduce((sum, count) => sum + count, 0));
    expect(referenceReads).toBe(commits);
    const time = () => element.querySelector<HTMLElement>('[data-testid="files-row"] [data-file-column="mtime"]')!;
    expect(time().getAttribute("title")).toBe("6月1日 10:03");
    clock.mockReturnValue(nowAfter);
    referenceReads = 0;
    actualDateReads = 0;
    commits = 0;
    committedRows.length = 0;
    await act(() => root.render(view("同一库区新年")));
    expect(time().getAttribute("title")).toBe("2026年6月1日 10:03");
    expect(commits).toBeGreaterThan(0);
    expect(actualDateReads).toBe(rows * commits);
    expect(referenceReads).toBe(commits);
  } finally {
    await act(() => root.unmount());
    parts.mockRestore();
    clock.mockRestore();
    element.remove();
    vi.unstubAllGlobals();
  }
});

test("A20 数值排序的首个窗口不预读非可见文件名，全选保持输入顺序且排除链接和特殊项", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const setAll = vi.fn();
  const noop = () => {};
  let offscreenNameReads = 0;
  const items = entries
    .map((entry, index): FileEntry => {
      const type = index === 0 ? "link" : index === 1 ? "other" : index === 2 ? "dir" : "file";
      if (index !== 2500) return { ...entry, type };
      return {
        ...entry,
        type,
        get name() {
          offscreenNameReads++;
          return entry.name;
        },
      };
    })
    .reverse();
  const expected = entries
    .slice(2)
    .reverse()
    .map((entry) => entry.name);
  const view = (rows: FileEntry[], names: string[] = []) => (
    <FileTable
      caption="纯合成选择目录"
      entries={rows}
      onOpen={noop}
      menuActions={() => []}
      menuScope="initial"
      selection={{ names, disabled: false, toggle: noop, setAll }}
    />
  );
  const check = () => element.querySelector<HTMLInputElement>('th input[type="checkbox"]')!;
  try {
    await act(() => root.render(view([])));
    await act(() => element.querySelector<HTMLButtonElement>('th[data-file-column="size"] button')!.click());
    expect(element.querySelector('th[data-file-column="size"]')?.getAttribute("aria-sort")).toBe("ascending");
    await act(() => root.render(view(items)));
    expect(element.querySelector("table")?.getAttribute("aria-rowcount")).toBe("5001");
    expect(element.querySelector('[data-file-row-name="fixture-2500.txt"]')).toBeNull();
    expect([check().disabled, check().checked, check().indeterminate]).toEqual([false, false, false]);
    expect(offscreenNameReads).toBe(0);
    await act(() => check().click());
    expect(setAll).toHaveBeenCalledExactlyOnceWith(expected);
    expect(offscreenNameReads).toBeGreaterThan(0);
    await act(() => root.render(view(items, ["absent-from-directory"])));
    expect([check().checked, check().indeterminate]).toEqual([false, false]);
    await act(() => root.render(view(items, [expected[9]!, "absent-from-directory"])));
    expect([check().checked, check().indeterminate]).toEqual([false, true]);
    await act(() => root.render(view(items, expected)));
    expect([check().checked, check().indeterminate]).toEqual([true, false]);
    await act(() => check().click());
    expect(setAll).toHaveBeenLastCalledWith([]);
    await act(() => root.render(view(items.filter((item) => item.type === "link" || item.type === "other"))));
    expect([check().disabled, check().checked, check().indeterminate]).toEqual([true, false, false]);
  } finally {
    await act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});

test("A20 local table keyboard fallback focuses an actual windowed non-action row with the shared inset ring", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const opened = vi.fn();
  try {
    await act(() =>
      root.render(
        <FileTable caption="本机目录项目" entries={entries} menuScope="local-fixture" onOpen={opened} compact />,
      ),
    );
    const region = element.querySelector<HTMLElement>('[data-file-virtual="true"]')!;
    Object.defineProperty(region, "clientHeight", { configurable: true, value: 320 });
    await act(() => region.dispatchEvent(new Event("scroll")));
    await act(() => region.focus());
    await act(() =>
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true })),
    );
    const last = element.querySelector<HTMLElement>('[data-file-row-name="fixture-4999.txt"]')!;
    expect(last).toBeTruthy();
    expect(last.querySelector('[data-testid="files-open"]')).toBeNull();
    expect(document.activeElement).toBe(last);
    expect(last.dataset.focusRing).toBe("inset");
    expect(element.querySelector('[data-file-row-name="fixture-0000.txt"]')).toBeNull();
    await act(() => last.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })));
    const first = element.querySelector<HTMLElement>('[data-file-row-name="fixture-0000.txt"]')!;
    expect(document.activeElement).toBe(first);
    expect(first.dataset.focusRing).toBe("inset");
    expect(opened).not.toHaveBeenCalled();
    expect(element.querySelectorAll("[data-file-row-name]").length).toBeLessThan(60);
  } finally {
    await act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
