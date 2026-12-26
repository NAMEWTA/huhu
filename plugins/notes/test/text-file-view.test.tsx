// @vitest-environment jsdom
import "./editor-range-geometry.js";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type ReactNode } from "react";
import { TextFileView } from "../src/ui/viewers/TextFileView.js";
import { HtmlView } from "../src/ui/viewers/HtmlPreview.js";
import { NoteExplorer, type ExplorerProps } from "../src/ui/NoteExplorer.js";
import { unsupportedEncoding } from "../src/shared/text-encoding.js";

const h = vi.hoisted(() => ({
  vault: { readOnly: false },
  snap: {
    loaded: true,
    text: "draft",
    state: "dirty",
    baseVersion: "v1",
    hasUnsaved: true,
    flushError: "",
    writeUnconfirmed: false,
  },
  session: { save: vi.fn(), verifyPendingWrite: vi.fn(), setText: vi.fn(), currentText: (): string => h.snap.text },
  encoding: { state: "ok", encodings: [] as string[], version: "v1" },
  engine: { call: vi.fn(), endpoint: { host: { kind: "desktop" } } },
  host: { previewGrant: vi.fn(), previewRevoke: vi.fn() },
}));
vi.mock("@huhu/workbench", () => ({
  host: () => h.host,
  useEngine: () => h.engine,
  useHasCapability: () => false,
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
  useCapability: (name: string) => ({
    data:
      name === "vault.info" ? h.vault : name === "notes.textEncoding" ? h.encoding : { editor: { autosave: false } },
    refetch: vi.fn(),
  }),
}));
vi.mock("../src/ui/documents/useDocumentSession.js", () => ({
  useDocumentSession: () => h,
  useNoteWriteAccess: () => ({ notice: h.vault.readOnly ? "此资料库以只读方式打开，不能编辑或保存文档。" : "" }),
}));
vi.mock("../src/ui/explorer/ResourceTree.js", () => ({ ResourceTree: () => null }));
vi.mock("../src/ui/viewers/FileChrome.js", () => ({
  FileToolbar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  Object.assign(h.snap, {
    text: "draft",
    state: "dirty",
    baseVersion: "v1",
    hasUnsaved: true,
    flushError: "",
    writeUnconfirmed: false,
  });
  Object.assign(h.encoding, { state: "ok", encodings: [] });
  h.vault.readOnly = false;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const file = () => <TextFileView path="memo.txt" language="text" />;
test("编码错误只给出解码预览和显式转码，不显示混合换行操作", async () => {
  h.encoding = { state: "encoding", encodings: ["GB18030"], version: "v1" };
  h.engine.call.mockResolvedValueOnce({ text: "你好", truncated: false });
  render(file());
  expect(screen.getByText(unsupportedEncoding)).toBeTruthy();
  expect(screen.queryByTestId("file-readonly-note")).toBeNull();
  fireEvent.change(screen.getByLabelText("原文件编码"), { target: { value: "GB18030" } });
  fireEvent.click(screen.getByText("预览解码"));
  expect((await screen.findByTestId("file-encoding-preview")).textContent).toBe("你好");
  expect(screen.getByText("转换并保存为 UTF-8")).toBeTruthy();
  expect(h.engine.call).toHaveBeenCalledTimes(1);
  expect(h.engine.call).toHaveBeenCalledWith("notes.previewEncoding", {
    path: "memo.txt",
    encoding: "GB18030",
    expectedVersion: "v1",
  });
});

test("外部换编码与混合换行互斥，允许显式统一换行并保持 BOM", () => {
  Object.assign(h.snap, {
    state: "saved",
    text: "\uFEFF甲\r\n乙\n丙",
    flushError: unsupportedEncoding,
    hasUnsaved: false,
  });
  const { rerender } = render(file());
  expect(screen.getByTestId("file-encoding-unsupported")).toBeTruthy();
  expect(screen.queryByTestId("file-readonly-note")).toBeNull();
  h.snap.flushError = "";
  rerender(file());
  expect(screen.queryByTestId("file-encoding-unsupported")).toBeNull();
  expect(screen.getByTestId("file-readonly-note").textContent).toContain("混用");
  expect(h.session.setText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("统一为 LF"));
  expect(h.session.setText).toHaveBeenCalledWith("\uFEFF甲\n乙\n丙", "plain");
  h.vault.readOnly = true;
  rerender(file());
  expect(screen.queryByText("统一为 LF")).toBeNull();
});

test("本地 Mod+S 只保存可写脏稿，结果未知只复核原回执", async () => {
  const { rerender, container } = render(file());
  const editor = container.querySelector(".cm-content")!;
  fireEvent.keyDown(editor, { ctrlKey: true, key: "s" });
  fireEvent.keyDown(editor, { metaKey: true, key: "s", isComposing: true });
  expect(h.session.save).toHaveBeenCalledTimes(1);
  h.snap.writeUnconfirmed = true;
  h.snap.state = "conflict";
  rerender(file());
  expect(screen.getByTestId("save-state").textContent).toContain("待核实");
  fireEvent.keyDown(editor, { metaKey: true, key: "s" });
  await act(async () => screen.getByTestId("note-verify-save").click());
  expect(h.session.verifyPendingWrite).toHaveBeenCalledOnce();
  expect(screen.getByTestId("note-view-diff")).toBeTruthy();
  h.snap.writeUnconfirmed = false;
  h.snap.state = "dirty";
  h.vault.readOnly = true;
  rerender(file());
  fireEvent.keyDown(editor, { metaKey: true, key: "s" });
  expect(h.session.save).toHaveBeenCalledOnce();
  expect(screen.queryByTestId("note-verify-save")).toBeNull();
});

test("新建文件夹和其他创建入口同时受 canCreate 控制", () => {
  const create = vi.fn();
  const explorer = (canCreate: boolean) => (
    <NoteExplorer
      {...({
        section: "favorites",
        notes: [],
        tags: [],
        query: "",
        allCount: 0,
        canCreate,
        onNewFolder: create,
      } as unknown as ExplorerProps)}
    />
  );
  const { rerender } = render(explorer(false));
  const button = screen.getByRole("button", { name: "新建文件夹" }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(create).not.toHaveBeenCalled();
  rerender(explorer(true));
  fireEvent.click(button);
  expect(create).toHaveBeenCalledOnce();
});

test("HTML 刷新撤销旧授权，迟到的签发不能替换当前 iframe", async () => {
  Object.assign(h.snap, { state: "saved", hasUnsaved: false, text: "<p>hello</p>" });
  const late = Promise.withResolvers<{ ok: true; url: string; nonce: string }>();
  h.host.previewGrant
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce({ ok: true, url: "about:blank#new", nonce: "new" });
  const { unmount } = render(<HtmlView path="test.html" />);
  fireEvent.click(screen.getByTestId("html-refresh"));
  const frame = await screen.findByTestId("html-preview-frame");
  await act(async () => late.resolve({ ok: true, url: "about:blank#old", nonce: "old" }));
  expect(frame.getAttribute("src")).toBe("about:blank#new");
  expect(h.host.previewRevoke).toHaveBeenCalledExactlyOnceWith("old");
  unmount();
  expect(h.host.previewRevoke).toHaveBeenLastCalledWith("new");
});

test("JSON 诊断只显示停笔后的当前文本，换文档和清空不保留旧结果", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const json = (path = "a.json") => <TextFileView path={path} language="json" />;
    h.snap.text = "{}";
    const { rerender } = render(json());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(screen.getByTestId("file-diagnostic").textContent).toContain("语法正确");
    h.snap.text = "{";
    rerender(json());
    expect(screen.queryByTestId("file-diagnostic")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(130);
    });
    h.snap.text = '{"a":';
    rerender(json());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(130);
    });
    expect(screen.queryByTestId("file-diagnostic")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(screen.getByTestId("file-diagnostic").textContent).toContain("语法错误");
    h.snap.text = "[]";
    rerender(json("b.json"));
    expect(screen.queryByTestId("file-diagnostic")).toBeNull();
    h.snap.text = " ";
    rerender(json("b.json"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(screen.queryByTestId("file-diagnostic")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
test("长收藏列表只挂载可见批次，保留选中行、首尾和菜单操作", () => {
  const notes = Array.from({ length: 1000 }, (_, i) => ({ path: i + ".md", title: "第" + i + "条", id: String(i) }));
  const onOpen = vi.fn(),
    onMenu = vi.fn();
  const renderList = (items: typeof notes) => (
    <NoteExplorer
      {...({
        section: "favorites",
        notes: items,
        selected: "478.md",
        tags: [],
        query: "",
        onOpen,
        onMenu,
      } as unknown as ExplorerProps)}
    />
  );
  const { rerender } = render(renderList(notes));
  expect(screen.getAllByTestId("note-item").length).toBeLessThan(200);
  const selected = screen.getByTitle("478.md");
  expect(selected.getAttribute("aria-current")).toEqual("true");
  fireEvent.click(selected);
  expect(onOpen).toHaveBeenCalledWith("478.md");
  fireEvent.click(screen.getByRole("button", { name: "文件操作 第999条" }));
  expect(onMenu).toHaveBeenCalledWith(notes[999], expect.any(HTMLElement));
  rerender(renderList(notes.slice(0, 2)));
  expect(screen.getAllByTestId("note-item")).toHaveLength(2);
  expect(screen.queryByTitle("478.md")).toBeNull();
});
