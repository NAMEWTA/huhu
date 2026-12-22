// @vitest-environment jsdom
import { cleanup, act, fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { OkRoot, releaseDocumentProviders } from "./OkRoot";
import { Schema } from "@tiptap/pm/model";
import { Boundary, RichMarkdownEditor, type EditorViewMode, type RichEditorPort } from "./RichMarkdownEditor";
import { getEditorForDoc } from "@/editor/active-editor";
import { getMarkdownSourceViewForDoc } from "@/editor/full-page-cm-views";
import { findRanges } from "./inline-find";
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
  let port: RichEditorPort | null = null;
  const updates = vi.fn();
  const onPort = (current: RichEditorPort | null) => {
    port = current;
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
  const target = () => (mode === "source" ? getMarkdownSourceViewForDoc(name)?.contentDOM : getEditorForDoc(name)?.view.dom);
  await waitFor(() => expect(target()?.isConnected).toBe(true));
  const dom = target()!;
  if (!readOnly && mode !== "read") {
    fireEvent.compositionStart(dom);
    expect(port?.isComposing()).toBe(true);
    fireEvent.keyDown(dom, { ctrlKey: true, key: "f", isComposing: true });
    expect(container.querySelector("[role=search]")).toBeNull();
    fireEvent.compositionEnd(dom);
    await waitFor(() => expect(port?.isComposing()).toBe(false));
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
    await act(async () => port?.undo());
    await waitFor(() => expect(count()).toBe("1 / 2"));
    fireEvent.click([...bar.querySelectorAll("button")].find((el) => el.textContent === "Replace all matches")!);
    await waitFor(() => expect(count()).toBe("0 / 0"));
    expect(updates.mock.calls.at(-1)![0]).toContain("合并 合并");
    await act(async () => port?.undo());
    await waitFor(() => expect(count()).toBe("1 / 2"));
  } else {
    fireEvent.click(button);
    expect(updates).not.toHaveBeenCalled();
  }
  fireEvent.keyDown(input!, { key: "Escape" });
  expect(container.contains(bar)).toBe(false);
  expect(document.activeElement).toBe(dom);
  expect(dom.querySelector(".editor-find-match")).toBeNull();
});

test("跨行查找跳过非文本块，替换不会吞掉分隔线", () => {
  const schema = new Schema({ nodes: { doc: { content: "(paragraph|rule)+" }, paragraph: { content: "text*" }, rule: {}, text: {} } });
  const line = schema.node("paragraph", null, schema.text("甲"));
  const doc = schema.node("doc", null, [line, schema.node("rule"), line]);
  expect(findRanges(doc, "甲\n甲", false, false)).toEqual([]);
  expect(findRanges(doc, "甲", false, false)).toEqual([
    { from: 1, to: 2 },
    { from: 5, to: 6 },
  ]);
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
