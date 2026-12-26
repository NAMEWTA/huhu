// @vitest-environment jsdom
import { cleanup, act, fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { OkRoot } from "./OkRoot";
import { releaseDocumentProviders } from "../host/document-provider-lifetime";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import { mdManager, schema } from "../vendor/open-knowledge/server-bridge/md-manager";
import type { Surface } from "./editor-marks";
import { Boundary, RichMarkdownEditor, type EditorViewMode, type RichEditorPort } from "./RichMarkdownEditor";
import { getEditorForDoc } from "@/editor/active-editor";
import { getMarkdownSourceViewForDoc } from "@/editor/full-page-cm-views";
import { findRanges, replaceRanges } from "./inline-find";
import "../../test/vendor-jsdom-setup";

vi.mock("@/lib/i18n", async () => {
  const { i18n } = await import("@lingui/core");
  i18n.load("en", {});
  i18n.activate("en");
  return { i18n };
});
vi.mock("@/lib/activate-locale", () => ({ dynamicActivate: async () => undefined, getRequestedLocale: () => "en" }));
vi.mock("@lingui/core/macro", () => import("../vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: { workerSrc: "test-worker" } }));

afterEach(() => {
  cleanup();
  releaseDocumentProviders("find");
  vi.restoreAllMocks();
});

test("CRLF、大小写折叠与字面量使用编辑器坐标", () => {
  expect(findRanges("İ.甲\r\n乙.甲\n乙", ".甲\r\n乙", false, false)).toEqual([
    { from: 1, to: 5 },
    { from: 5, to: 9 },
  ]);
  expect(findRanges("a A aa", "a", true, true)).toEqual([{ from: 0, to: 1 }]);
});

test.each([
  ["rich", false],
  ["read", false],
  ["source", false],
  ["rich", true],
  ["source", true],
] as const)("内联查找 %s 只读库 %s，跨行、组合态、回焦和撤销", async (mode: EditorViewMode, readOnly: boolean) => {
  const name = "find-" + mode + readOnly;
  const value = mode === "source" ? "甲\r\n乙 甲\r\n乙\r\n" : "甲\r\n\r\n乙 甲\r\n\r\n乙\r\n";
  const port: { current: RichEditorPort | null } = { current: null };
  const updates = vi.fn();
  const onPort = (current: RichEditorPort | null) => {
    port.current = current;
  };
  function Note() {
    const [body, setBody] = useState(value);
    return (
      <OkRoot poolKey="find">
        <RichMarkdownEditor
          docName={name}
          mode={mode}
          properties={false}
          value={body}
          readOnly={readOnly}
          onChange={(next) => {
            updates(next);
            setBody(next);
          }}
          onPort={onPort}
        />
      </OkRoot>
    );
  }
  const { container, getByTestId } = render(<Note />);
  const scope = container.querySelector<HTMLElement>("[data-ok-editor]")!;
  expect(scope).toBeTruthy();
  vi.spyOn(scope, "getClientRects").mockReturnValue([new DOMRect(0, 0, 700, 500)] as unknown as DOMRectList);
  const target = () =>
    mode === "source" ? getMarkdownSourceViewForDoc(name)?.contentDOM : getEditorForDoc(name)?.view.dom;
  // The first source editor dynamically mounts CodeMirror. A loaded wrapper alone is not an editable target.
  await waitFor(() => expect(target()?.isConnected).toBe(true), { timeout: 5_000 });
  const dom = target()!;
  if (!readOnly && mode !== "read") {
    fireEvent.compositionStart(dom);
    expect(port.current?.isComposing()).toBe(true);
    fireEvent.keyDown(dom, { ctrlKey: true, key: "f", isComposing: true });
    expect(container.querySelector("[role=search]")).toBeNull();
    fireEvent.compositionEnd(dom);
    await waitFor(() => expect(port.current?.isComposing()).toBe(false));
  }
  fireEvent.keyDown(dom, { ctrlKey: true, key: "f" });
  const bar = getByTestId("find-replace-bar");
  const [input, replace] = bar.querySelectorAll("textarea");
  expect(document.activeElement).toBe(input);
  fireEvent.change(input!, { target: { value: "甲\r\n乙" } });
  const count = () => bar.querySelector("[role=status]")?.textContent;
  expect(count()).toBe("1 / 2");
  expect(dom.querySelectorAll(".editor-find-match-active").length).toBeGreaterThan(0);
  fireEvent.compositionStart(input!);
  fireEvent.keyDown(input!, { key: "Enter" });
  fireEvent.keyDown(input!, { key: "Escape", isComposing: true });
  fireEvent.compositionEnd(input!);
  fireEvent.keyDown(input!, { key: "Enter", keyCode: 229 });
  expect(count()).toBe("1 / 2");
  fireEvent.keyDown(input!, { key: "Enter" });
  expect(count()).toBe("2 / 2");
  fireEvent.keyDown(input!, { key: "Enter", shiftKey: true });
  expect(count()).toBe("1 / 2");
  const button = [...bar.querySelectorAll("button")].find((el) => el.textContent === "Replace")!;
  const locked = readOnly || mode === "read";
  expect(replace!.disabled).toBe(locked);
  expect(button.disabled).toBe(locked);
  if (!locked) {
    fireEvent.change(replace!, { target: { value: "合并" } });
    fireEvent.keyDown(replace!, { key: "Enter", isComposing: true });
    expect(updates).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() => expect(updates).toHaveBeenCalledWith(expect.stringContaining("合并")));
    expect(updates.mock.calls.at(-1)![0]).not.toMatch(/(?<!\r)\n/);
    await act(async () => port.current?.undo());
    await waitFor(() => expect(count()).toBe("1 / 2"));
    fireEvent.click([...bar.querySelectorAll("button")].find((el) => el.textContent === "Replace all matches")!);
    await waitFor(() => expect(count()).toBe("0 / 0"));
    // The match counter updates before the document provider hands the new body to the session.
    await waitFor(() => expect(updates.mock.calls.at(-1)![0]).toContain("合并 合并"));
    await act(async () => port.current?.undo());
    await waitFor(() => expect(count()).toBe("1 / 2"));
    await waitFor(() => expect(updates.mock.calls.at(-1)![0]).toBe(value));
  } else {
    fireEvent.click(button);
    expect(updates).not.toHaveBeenCalled();
  }
  fireEvent.keyDown(input!, { key: "Escape" });
  expect(container.contains(bar)).toBe(false);
  expect(document.activeElement).toBe(dom);
  expect(dom.querySelector(".editor-find-match")).toBeNull();
});

function parsedDocument(source: string) {
  const doc = schema.nodeFromJSON(mdManager.parseWithFallback(source));
  let state = EditorState.create({ doc });
  const dispatch = vi.fn((transaction: Transaction) => {
    state = state.apply(transaction);
  });
  const surface = {
    isEditable: true,
    get state() {
      return state;
    },
    view: { composing: false, dispatch },
  } as unknown as Surface;
  return { doc, state, surface, dispatch, serialize: () => mdManager.serialize(state.doc.toJSON()) };
}

test.each([
  ["图片", "![kitten](images/cat.png)"],
  ["Mermaid", "```mermaid\ngraph TD; A-->B\n```"],
  ["空组件", '<Card title="Card" />'],
  ["分隔线", "---"],
  ["表格", "| A | B |\n| --- | --- |\n| 1 | 2 |"],
])("实际 Markdown 的%s阻断跨段查找，单次和批量替换均拒绝越界", (_label, block) => {
  const source = "left\n\n" + block + "\n\nright\n";
  const { doc, state, surface, dispatch, serialize } = parsedDocument(source);
  const original = serialize();
  expect(doc.childCount).toBe(3);
  expect(doc.child(1).isTextblock).toBe(false);
  expect(findRanges(doc, "left\nright", false, false)).toEqual([]);
  const [left] = findRanges(doc, "left", false, false);
  const [right] = findRanges(doc, "right", false, false);
  // Simulate a stale or malformed hit reaching the write path without the search filter.
  const unsafe = { from: left!.from, to: right!.to };
  const transaction = vi.spyOn(state, "tr", "get");
  replaceRanges(surface, [unsafe], "joined");
  expect(transaction).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  expect(serialize()).toBe(original);
  replaceRanges(
    surface,
    [
      { from: left!.from, to: left!.from + 1 },
      { from: left!.from + 1, to: right!.to },
    ],
    "joined",
  );
  expect(transaction).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  expect(serialize()).toBe(original);

  // Real replace-all keeps the protected occurrence while updating both legal matches.
  const mixed = parsedDocument(source + "\nleft\n\nright\n\nleft\n\nright\n");
  const hits = findRanges(mixed.doc, "left\nright", false, false);
  expect(hits).toHaveLength(2);
  replaceRanges(mixed.surface, hits, "joined");
  expect(mixed.dispatch).toHaveBeenCalledOnce();
  expect(mixed.serialize()).toBe(original + "\njoined\n\njoined\n");
});

test("实际 Markdown 的直接相邻段落允许跨行替换", () => {
  const { doc, surface, dispatch, serialize } = parsedDocument("left\n\nright\n");
  const hits = findRanges(doc, "left\r\nright", false, false);
  expect(hits).toHaveLength(1);
  replaceRanges(surface, hits, "joined");
  expect(dispatch).toHaveBeenCalledOnce();
  expect(serialize()).toBe("joined\n");
});

test.each([false, true])("顶层原生对话框独占按键，背景保留查询与高亮（编辑器自身位于对话框 %s）", async (inside) => {
  const name = "find-modal-" + inside;
  const editor = (
    <OkRoot poolKey="find">
      <RichMarkdownEditor docName={name} properties={false} value={"alpha beta\n"} onChange={vi.fn()} />
    </OkRoot>
  );
  const { container, getByTestId, queryByTestId } = render(
    <>
      {inside ? <dialog open>{editor}</dialog> : editor}
      <dialog data-testid="foreground-dialog">
        <button>关闭</button>
        <p tabIndex={-1}>差异</p>
      </dialog>
    </>,
  );
  const scope = container.querySelector<HTMLElement>("[data-ok-editor]")!;
  vi.spyOn(scope, "getClientRects").mockReturnValue([new DOMRect(0, 0, 700, 500)] as unknown as DOMRectList);
  await waitFor(() => expect(getEditorForDoc(name)?.view.dom.isConnected).toBe(true));
  const dom = getEditorForDoc(name)!.view.dom;
  const dialog = getByTestId("foreground-dialog") as HTMLDialogElement;
  dialog.open = true;
  const button = dialog.querySelector("button")!;
  button.focus();
  expect(fireEvent.keyDown(button, { key: "f", ctrlKey: true })).toBe(true);
  expect(queryByTestId("find-replace-bar")).toBeNull();
  expect(document.activeElement).toBe(button);
  dialog.open = false;
  dom.focus();
  fireEvent.keyDown(dom, { key: "f", ctrlKey: true });
  const bar = getByTestId("find-replace-bar");
  const input = bar.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "alpha" } });
  dialog.open = true;
  const detail = dialog.querySelector("p")!;
  detail.focus();
  expect(fireEvent.keyDown(detail, { key: "Escape" })).toBe(true);
  expect(fireEvent.keyDown(window, { key: "Escape" })).toBe(true);
  expect(document.activeElement).toBe(detail);
  expect(input.value).toBe("alpha");
  expect(getByTestId("find-replace-bar")).toBe(bar);
  expect(dom.querySelector(".editor-find-match-active")?.textContent).toBe("alpha");
  dialog.open = false;
  input.focus();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(queryByTestId("find-replace-bar")).toBeNull();
  expect(document.activeElement).toBe(dom);
});

test("标注与查找重叠时互不覆盖，编辑清除标注、撤销恢复时复用插件", async () => {
  const name = "find-memo";
  const value = "hello memo\n";
  const passages = [{ start: 6, end: 10, exact: "memo", prefix: "hello ", suffix: "" }];
  const handle: { current: RichEditorPort | null } = { current: null };
  function Note() {
    const [body, setBody] = useState(value);
    return (
      <OkRoot poolKey="find">
        <RichMarkdownEditor
          docName={name}
          properties={false}
          value={body}
          onChange={setBody}
          onPort={(p) => {
            handle.current = p;
          }}
          rememberedPassages={body === value ? passages : []}
        />
      </OkRoot>
    );
  }
  const { container, getByTestId } = render(<Note />);
  const remembered = () => container.querySelector(".editor-remembered-passage")?.textContent;
  await waitFor(() => expect(remembered()).toBe("memo"));
  const editor = getEditorForDoc(name)!;
  act(() => handle.current?.openFind?.());
  const bar = getByTestId("find-replace-bar");
  fireEvent.change(bar.querySelector("textarea")!, { target: { value: "memo" } });
  expect(container.querySelector(".editor-find-match-active")?.textContent).toBe("memo");
  expect(remembered()).toBe("memo");
  fireEvent.click([...bar.querySelectorAll("button")].at(-1)!);
  expect(remembered()).toBe("memo");
  expect(container.querySelector(".editor-find-match")).toBeNull();
  const register = vi.spyOn(editor, "registerPlugin");
  act(() => editor.view.dispatch(editor.state.tr.insertText("x", 1)));
  await waitFor(() => expect(remembered()).toBeUndefined());
  await act(async () => handle.current?.undo());
  await waitFor(() => expect(remembered()).toBe("memo"));
  expect(register).not.toHaveBeenCalled();
});

test("编辑器异常可原地重试，文档内容变化时自动恢复", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function Broken(): never {
    throw new Error("加载失败");
  }
  const tree = (value: string, broken: boolean) => (
    <Boundary value={value} mode="rich">
      {broken ? <Broken /> : <p>{value}</p>}
    </Boundary>
  );
  const { getByText, rerender } = render(tree("旧稿", true));
  rerender(tree("旧稿", false));
  fireEvent.click(getByText("重新打开编辑器"));
  expect(getByText("旧稿")).toBeTruthy();
  rerender(tree("旧稿", true));
  rerender(tree("新稿", false));
  expect(getByText("新稿")).toBeTruthy();
});
