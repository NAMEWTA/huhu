// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ChangeFileTree } from "../src/components/ChangeFileTree.js";
import { DirectoryFileTree } from "../src/components/DirectoryFileTree.js";
import { FileTree } from "../src/components/FileTree.js";
import {
  createFileTreeDirectories,
  type FileTreeEntry,
  type FileTreePage,
} from "../src/components/file-tree-directory.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(280);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const folder = { path: "src", kind: "directory" } as const;
const file = (path: string) => ({ path, kind: "file" }) as const;
const rows = () =>
  Array.from(
    host.querySelector("file-tree-container")?.shadowRoot?.querySelectorAll<HTMLButtonElement>('[role="treeitem"]') ??
      [],
  );
const row = (path: string) => rows().find((element) => element.dataset.itemPath === path)!;
const key = async (element: HTMLElement, name: string) =>
  act(
    () =>
      void element.dispatchEvent(
        new KeyboardEvent("keydown", { key: name, bubbles: true, composed: true, cancelable: true }),
      ),
  );

function deferredPage() {
  let resolve!: (page: FileTreePage) => void;
  const promise = new Promise<FileTreePage>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("路径树目录优先，支持方向键、Enter、展开和受控选中", async () => {
  const entries: FileTreeEntry[] = [file("aaa.md"), file("src/main.ts"), folder];
  const opened = vi.fn();
  function Harness() {
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
    const [selected, setSelected] = useState<string>();
    return (
      <FileTree
        label="测试文件"
        entries={entries}
        selected={selected}
        expanded={expanded}
        onToggle={(path, open) => {
          opened(path, open);
          setExpanded(new Set(open ? [path] : []));
        }}
        onSelect={setSelected}
      />
    );
  }
  await act(async () => root.render(<Harness />));
  await vi.waitFor(() => expect(rows().map((entry) => entry.dataset.itemPath)).toEqual(["src/", "aaa.md"]));
  await vi.waitFor(() => expect(row("aaa.md").dataset.fileIcon).toBe("markdown"));
  await vi.waitFor(() =>
    expect(row("src/").querySelector("[data-huhu-folder-icon] use")?.getAttribute("href")).toBe("#huhu-tree-folder"),
  );
  expect(rows().filter((entry) => entry.tabIndex === 0)).toHaveLength(1);
  await act(() => row("src/").focus());
  await key(row("src/"), "ArrowRight");
  expect(opened).toHaveBeenLastCalledWith("src", true);
  await vi.waitFor(() => expect(row("src/").getAttribute("aria-expanded")).toBe("true"));
  await vi.waitFor(() =>
    expect(row("src/").querySelector("[data-huhu-folder-icon] use")?.getAttribute("href")).toBe(
      "#huhu-tree-folder-open",
    ),
  );
  await key(row("src/"), "ArrowRight");
  await vi.waitFor(() => expect(row("src/main.ts").tabIndex).toBe(0));
  await key(row("src/main.ts"), "Enter");
  await vi.waitFor(() => expect(row("src/main.ts").getAttribute("aria-selected")).toBe("true"));
  await key(row("src/main.ts"), "ArrowLeft");
  await vi.waitFor(() => expect(row("src/").tabIndex).toBe(0));
  await key(row("src/"), "ArrowLeft");
  expect(opened).toHaveBeenLastCalledWith("src", false);
  await vi.waitFor(() => expect(row("src/main.ts")).toBeUndefined());
  expect(row("aaa.md")).toBeDefined();
});

test("B02 文件树全选后返回差异来源，焦点和选中项按完整路径恢复", async () => {
  const target = "z/同名 [1].md";
  const first = "a/同名 [1].md";
  const focus = { current: null as (() => void) | null };
  await act(async () =>
    root.render(
      <>
        <FileTree
          label="变更文件"
          initiallyOpen
          entries={[file(first), file(target)]}
          selected={target}
          focusSelectedRef={focus}
        />
        <button onClick={() => focus.current?.()}>返回文件</button>
      </>,
    ),
  );
  await vi.waitFor(() => expect(row(target).getAttribute("aria-selected")).toBe("true"));
  await act(() => {
    row(target).focus();
    row(target).dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true, composed: true, cancelable: true }),
    );
  });
  await vi.waitFor(() => expect(row(first).getAttribute("aria-selected")).toBe("true"));
  const back = host.querySelector("button")!;
  await act(() => {
    back.focus();
    back.click();
  });
  await vi.waitFor(() => {
    expect(host.querySelector("file-tree-container")?.shadowRoot?.activeElement).toBe(row(target));
    expect(rows().filter((entry) => entry.getAttribute("aria-selected") === "true")).toEqual([row(target)]);
  });
});

test("B02 返回未挂载的选中行时，用户已移走的焦点不被夺回", async () => {
  const target = "z.md";
  const entries = [...Array.from({ length: 40 }, (_, i) => file(`entry-${i}.md`)), file(target)];
  const focus = { current: null as (() => void) | null };
  await act(async () =>
    root.render(
      <>
        <FileTree label="变更文件" entries={entries} selected={target} focusSelectedRef={focus} />
        <button onClick={() => focus.current?.()}>返回文件</button>
        <button>切换面板</button>
      </>,
    ),
  );
  await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0));
  const initial = rows().find((entry) => entry.dataset.itemParked !== "true")!;
  await act(() => initial.focus());
  await key(initial, "Home");
  await vi.waitFor(() => expect(row("entry-0.md")).toBeDefined());
  const mounted = () =>
    rows().find((entry) => entry.dataset.itemPath === target && entry.dataset.itemParked !== "true");
  expect(mounted()).toBeUndefined();
  const [back, outside] = host.querySelectorAll("button");
  await act(() => {
    back!.focus();
    back!.click();
    outside!.focus();
  });
  await vi.waitFor(() => expect(mounted()?.getAttribute("aria-selected")).toBe("true"));
  expect(document.activeElement).toBe(outside);
});

test("远端树只读取已展开的目录，加载新页后保留原来的文件和兄弟目录", async () => {
  const page2 = deferredPage();
  const load = vi.fn(async (path: string, cursor: string | undefined): Promise<FileTreePage> => {
    if (!path) return { entries: [folder, { path: "other", kind: "directory" }] };
    if (cursor) return page2.promise;
    return { entries: [file("src/main.ts")], nextCursor: "next" };
  });
  function Harness() {
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
    return <DirectoryFileTree label="远端文件" expanded={expanded} onExpanded={setExpanded} loadPage={load} />;
  }
  await act(async () => root.render(<Harness />));
  await vi.waitFor(() => expect(row("src/")).toBeDefined());
  expect(load.mock.calls.map(([path]) => path)).toEqual([""]);
  await act(async () => row("src/").click());
  await vi.waitFor(() => expect(row("src/main.ts")).toBeDefined());
  expect(load.mock.calls.map(([path]) => path)).toEqual(["", "src"]);
  const more = Array.from(host.querySelectorAll("button")).find(
    (button) => button.textContent === "加载 src 的下一页",
  )!;
  await act(async () => more.click());
  expect(row("src/main.ts")).toBeDefined();
  expect(more.disabled).toBe(true);
  await act(async () => page2.resolve({ entries: [file("src/next.md")] }));
  await vi.waitFor(() => expect(row("src/next.md")).toBeDefined());
  expect(row("src/main.ts")).toBeDefined();
  expect(row("other/")).toBeDefined();
  expect(load.mock.calls).toEqual([
    ["", undefined, expect.any(AbortSignal)],
    ["src", undefined, expect.any(AbortSignal)],
    ["src", "next", expect.any(AbortSignal)],
  ]);
});

test.each(["首帧前", "正常绘制"] as const)("%s可通过 End 到达尚未挂载的目录列表末尾并预览文件", async (phase) => {
  // 目录响应与键盘输入可能在同一帧内完成，不依赖本机的绘制快慢。
  if (phase === "首帧前") vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  const loadPage = async () => ({
    entries: [...Array.from({ length: 36 }, (_, index) => file(`entry-${index}.txt`)), file("readme.txt")],
  });
  const onSelect = vi.fn();
  await act(async () =>
    root.render(
      <DirectoryFileTree
        label="目录内容"
        expanded={new Set()}
        onExpanded={() => undefined}
        onSelect={onSelect}
        loadPage={loadPage}
      />,
    ),
  );
  await vi.waitFor(() => expect(row("entry-0.txt")).toBeDefined());
  expect(row("readme.txt")).toBeUndefined();
  const reveal = vi.fn();
  const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: reveal });
  try {
    await act(() => row("entry-0.txt").focus());
    reveal.mockClear();
    await key(row("entry-0.txt"), "End");
    await vi.waitFor(() => expect(row("readme.txt")).toBeDefined());
    await vi.waitFor(() =>
      expect(host.querySelector("file-tree-container")?.shadowRoot?.activeElement).toBe(row("readme.txt")),
    );
    await vi.waitFor(() => expect(reveal.mock.contexts).toContain(row("readme.txt")));
    expect(reveal).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  } finally {
    if (scroll) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scroll);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  }
  await key(row("readme.txt"), "Enter");
  expect(onSelect).toHaveBeenCalledWith("readme.txt");
});

test.each([false, true])("变更树切成完整路径列表时保留重命名状态与当前文件（紧凑=%s）", async (compactView) => {
  const change = { id: "renamed", path: "src/next.ts", oldPath: "src/old.ts", status: "renamed" };
  await act(async () =>
    root.render(<ChangeFileTree files={[change]} selected={change.id} compactView={compactView} />),
  );
  await vi.waitFor(() => expect(row(change.path)?.title).toBe("src/old.ts → src/next.ts"));
  expect(row(change.path).getAttribute("aria-selected")).toBe("true");
  const mode = (name: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (button) => button.textContent?.trim() === name,
    )!;
  const toggle = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  await act(async () => (compactView ? toggle("切换为路径列表") : mode("列表")).click());
  const selected = host.querySelector('button[aria-pressed="true"]');
  expect(selected?.textContent).toContain("src/old.ts → src/next.ts");
  expect(selected?.querySelector('[data-file-icon="code"]')).not.toBeNull();
  expect(selected?.querySelector('[aria-label="已重命名"]')?.textContent).toBe("R");
  await act(async () => (compactView ? toggle("切换为目录树") : mode("树形")).click());
  expect(row(change.path).getAttribute("aria-selected")).toBe("true");
});

test("目录分页保留已读条目，限制同目录并发并处理失败后的重试", async () => {
  const listings = createFileTreeDirectories();
  const load = vi
    .fn<(path: string, cursor: string | undefined, signal: AbortSignal) => Promise<FileTreePage>>()
    .mockResolvedValueOnce({ entries: [file("src/first.md")], nextCursor: "page2" })
    .mockRejectedValueOnce(new Error("权限不足"))
    .mockResolvedValueOnce({ entries: [file("src/first.md"), file("src/second.txt")], nextCursor: "page2" });
  await listings.read("src", load, "open");
  await Promise.all([listings.read("src", load, "more"), listings.read("src", load, "more")]);
  expect(load).toHaveBeenCalledTimes(2);
  expect(listings.getSnapshot().get("src")).toEqual({
    page: { entries: [file("src/first.md")], nextCursor: "page2" },
    pending: false,
    error: "权限不足",
  });
  await listings.read("src", load, "more");
  expect(listings.getSnapshot().get("src")).toEqual({
    page: { entries: [file("src/first.md"), file("src/second.txt")], nextCursor: undefined, truncated: true },
    pending: false,
  });
});

test("刷新或换来源后，迟到的目录结果不会覆盖当前内容", async () => {
  const listings = createFileTreeDirectories();
  const first = deferredPage();
  const old = listings.read("", () => first.promise, "open");
  await listings.read("", async () => ({ entries: [file("fresh.md")] }), "refresh");
  first.resolve({ entries: [file("old.md")] });
  await old;
  expect(listings.getSnapshot().get("")?.page?.entries).toEqual([file("fresh.md")]);

  const second = deferredPage();
  const pending = listings.read("src", () => second.promise, "open");
  listings.abort();
  second.resolve({ entries: [file("src/old.md")] });
  await pending;
  expect(listings.getSnapshot().get("src")).toBeUndefined();
});
