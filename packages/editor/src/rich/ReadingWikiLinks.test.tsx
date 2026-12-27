// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { AllSelection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { getEditorForDoc } from "@/editor/active-editor";
import { getInteractionLayer } from "@/editor/interaction-layer-host";
import { getHostWikiPages } from "@/lib/host-features";
import { releaseDocumentProviders } from "../host/document-provider-lifetime";
import { coreRoutes, type HostPageSummary } from "../host/routes/core";
import { OkRoot } from "./OkRoot";
import { RichMarkdownEditor, type EditorViewMode, type RichEditorPort } from "./RichMarkdownEditor";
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
  releaseDocumentProviders("reading");
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

function notePage(docName: string): HostPageSummary {
  return { docName, title: docName, size: 0, modified: "2026-11-20", docExt: "md" };
}

async function openNote(initial: string) {
  const openDocument = vi.fn();
  const updates = vi.fn();
  const port: { current: RichEditorPort | null } = { current: null };
  const routes = coreRoutes({
    listPages: () => [notePage("目标")],
    listDocuments: () => [],
  });
  function Note({ mode, source = routes }: { mode: EditorViewMode; source?: typeof routes }) {
    const [body, setBody] = useState(initial);
    return (
      <OkRoot poolKey="reading" routes={source} documentHost={{ openDocument }}>
        <RichMarkdownEditor
          docName="来源"
          value={body}
          mode={mode}
          properties={false}
          onChange={(text) => {
            updates(text);
            setBody(text);
          }}
          onPort={(next) => {
            port.current = next;
          }}
        />
      </OkRoot>
    );
  }
  const view = render(<Note mode="rich" />);
  await waitFor(() => {
    expect(getEditorForDoc("来源")?.view.dom.isConnected).toBe(true);
    expect(getHostWikiPages(getEditorForDoc("来源")!)?.snapshot?.pages.has("目标")).toBe(true);
  });
  const editor = getEditorForDoc("来源")!;
  const changeMode = (mode: EditorViewMode, source = routes) => view.rerender(<Note mode={mode} source={source} />);
  return { view, changeMode, editor, openDocument, updates, port };
}

test("手输双链后切到阅读可点击和按回车打开，切回保留选区、原文和撤销", async () => {
  const { view, changeMode, editor, openDocument, updates, port } = await openNote("");
  const typed = "链接到 [[目标]]";
  await act(async () => {
    editor.view.dispatch(editor.state.tr.insertText(typed, 1));
    await port.current!.flush();
  });
  const saved = updates.mock.calls.at(-1)![0];
  expect(saved).toContain(typed);
  updates.mockClear();
  const { doc, selection } = editor.state;
  expect(doc.textContent).toBe(typed);
  changeMode("read");
  const link = await view.findByRole("button", { name: "Wiki link: 目标" });
  expect(link.textContent).toBe("目标");
  expect(link.getAttribute("data-resolution-state")).toBe("resolved");
  const nodeId = link.getAttribute("data-node-id")!;
  fireEvent.click(link);
  await waitFor(() => expect(openDocument).toHaveBeenCalledExactlyOnceWith("目标"));
  openDocument.mockClear();
  fireEvent.keyDown(link, { key: "Enter" });
  await waitFor(() => expect(openDocument).toHaveBeenCalledExactlyOnceWith("目标"));
  changeMode("rich");
  expect(link.isConnected).toBe(false);
  expect(getInteractionLayer(editor).getRegistration(nodeId)).toBeFalsy();
  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(editor.state.selection.eq(selection)).toBe(true);
  await act(async () => port.current!.flush());
  expect(port.current!.getDraft()).toBe(saved);
  expect(updates).not.toHaveBeenCalled();
  await act(async () => port.current!.undo());
  await waitFor(() => expect(editor.state.doc.textContent).toBe(""));
});

test("另一根的清单晚到并卸载，已有节点和手输双链始终按各自的清单和宿主打开", async () => {
  const { view, editor, changeMode, openDocument } = await openNote("[[目标|原有]]\n");
  act(() => editor.view.dispatch(editor.state.tr.insertText("[[目标]] [[乙独有]] ", 1)));
  changeMode("read");
  const first = within(view.container);
  const targets = first.getAllByRole("button", { name: "Wiki link: 目标" });
  expect(targets).toHaveLength(2);
  const foreign = first.getByRole("button", { name: "Wiki link: 乙独有" });
  const openOther = vi.fn();
  const later = Promise.withResolvers<HostPageSummary[]>();
  const other = render(
    <OkRoot
      routes={coreRoutes({ listPages: () => later.promise, listDocuments: () => [] })}
      documentHost={{ openDocument: openOther }}
    >
      <button>乙窗口</button>
      <RichMarkdownEditor docName="乙来源" value="[[乙独有]]" mode="read" properties={false} onChange={vi.fn()} />
    </OkRoot>,
  );
  const second = within(other.container);
  const theirs = await second.findByRole("button", { name: "Wiki link: 乙独有" });
  expect(theirs.getAttribute("data-resolution-state")).toBe("loading");
  await act(async () => later.resolve([notePage("乙独有")]));
  await waitFor(() => expect(theirs.getAttribute("data-resolution-state")).toBe("resolved"));
  second.getByRole("button", { name: "乙窗口" }).focus();
  expect(foreign.getAttribute("data-resolution-state")).not.toBe("resolved");
  fireEvent.click(foreign);
  expect(openDocument).not.toHaveBeenCalled();
  for (const target of targets) {
    expect(target.getAttribute("data-resolution-state")).toBe("resolved");
    fireEvent.click(target);
  }
  expect(openDocument.mock.calls).toEqual([["目标"], ["目标"]]);
  expect(openOther).not.toHaveBeenCalled();
  expect(window.location.hash).toBe("");
  fireEvent.click(theirs);
  expect(openOther).toHaveBeenCalledExactlyOnceWith("乙独有");
  other.unmount();
  openDocument.mockClear();
  fireEvent.keyDown(targets[0]!, { key: "Enter" });
  expect(openDocument).toHaveBeenCalledExactlyOnceWith("目标");
});

test("清单撤权后立即停用跳转，旧请求晚到也不能恢复权限或改写正文", async () => {
  const { view, editor, changeMode, openDocument, updates } = await openNote("[[目标]]\n");
  changeMode("read");
  const target = view.getByRole("button", { name: "Wiki link: 目标" });
  const delayed = Promise.withResolvers<HostPageSummary[]>();
  const listPages = vi.fn(() => delayed.promise);
  const { doc } = editor.state;
  updates.mockClear();
  changeMode("read", coreRoutes({ listPages, listDocuments: () => [] }));
  expect(target.getAttribute("data-resolution-state")).toBe("loading");
  fireEvent.click(target);
  expect(openDocument).not.toHaveBeenCalled();
  await waitFor(() => expect(listPages).toHaveBeenCalled());
  changeMode("read", coreRoutes({ listPages: () => [], listDocuments: () => [] }));
  await waitFor(() => expect(target.getAttribute("data-resolution-state")).not.toBe("loading"));
  await act(async () => delayed.resolve([notePage("目标")]));
  expect(target.getAttribute("data-resolution-state")).not.toBe("resolved");
  fireEvent.click(target);
  expect(openDocument).not.toHaveBeenCalled();
  changeMode("read");
  await waitFor(() => expect(target.getAttribute("data-resolution-state")).toBe("resolved"));
  fireEvent.click(target);
  expect(openDocument).toHaveBeenCalledExactlyOnceWith("目标");
  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(updates).not.toHaveBeenCalled();
});

test("阅读保留已有节点、转义、代码和嵌入，未解析的目标不触发导航", async () => {
  const { view, changeMode, editor, openDocument } = await openNote("[[已有]] 和 `[[代码]]`\n");
  const typed = "[[未收录#小节|别名]] ![[嵌入]] \\[[转义]] [[未完成 ";
  act(() => editor.view.dispatch(editor.state.tr.insertText(typed, 1)));
  changeMode("read");
  const link = await view.findByRole("button", { name: "Wiki link: 未收录#小节" });
  expect(link.textContent).toBe("别名");
  expect(link.getAttribute("data-resolution-state")).not.toBe("resolved");
  expect(view.getAllByRole("button", { name: /^Wiki link:/ })).toHaveLength(2);
  expect(view.getByRole("button", { name: "Wiki link: 已有" })).toBeTruthy();
  fireEvent.click(link);
  expect(window.location.hash).toBe("");
  expect(openDocument).not.toHaveBeenCalled();
});

test("阅读查找将高亮和滚动落在可点击的双链上，切换命中及关闭后清除高亮", async () => {
  const { view, editor, port, changeMode, openDocument, updates } = await openNote("");
  await act(async () => {
    editor.view.dispatch(editor.state.tr.insertText("链接到 [[目标]]，还有目标。", 1));
    await port.current!.flush();
  });
  updates.mockClear();
  changeMode("read");
  const scope = view.container.querySelector<HTMLElement>("[data-ok-editor]")!;
  vi.spyOn(scope, "getClientRects").mockReturnValue([new DOMRect(0, 0, 700, 500)] as unknown as DOMRectList);
  fireEvent.keyDown(editor.view.dom, { key: "f", ctrlKey: true });
  const bar = view.getByTestId("find-replace-bar");
  const input = bar.querySelector("textarea")!;
  const link = view.getByRole("button", { name: "Wiki link: 目标" });
  const scroll = vi.spyOn(link, "scrollIntoView");
  fireEvent.change(input, { target: { value: "目标" } });
  expect(bar.querySelector("[role=status]")?.textContent).toBe("1 / 2");
  expect(link.classList.contains("editor-find-match-active")).toBe(true);
  expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
  fireEvent.click(link);
  await waitFor(() => expect(openDocument).toHaveBeenCalledExactlyOnceWith("目标"));
  fireEvent.keyDown(input, { key: "Enter" });
  expect(bar.querySelector("[role=status]")?.textContent).toBe("2 / 2");
  expect(link.classList.contains("editor-find-match")).toBe(true);
  expect(link.classList.contains("editor-find-match-active")).toBe(false);
  fireEvent.keyDown(input, { key: "Escape" });
  expect(link.classList.contains("editor-find-match")).toBe(false);
  expect(link.isConnected).toBe(true);
  expect(updates).not.toHaveBeenCalled();
});

function copySelection(view: EditorView) {
  const clipboard = new Map<string, string>();
  fireEvent.copy(view.dom, {
    clipboardData: {
      clearData: () => clipboard.clear(),
      setData: (mime: string, value: string) => clipboard.set(mime, value),
    },
  });
  const { body } = new DOMParser().parseFromString(clipboard.get("text/html")!, "text/html");
  return { text: clipboard.get("text/plain")?.trim(), body };
}

// Use ProseMirror's DOM position mapping and selection hook on a real native range.
function drag(view: EditorView, anchor: Node, a: number, focus: Node, b: number) {
  window.getSelection()!.setBaseAndExtent(anchor, a, focus, b);
  const from = view.state.doc.resolve(view.posAtDOM(anchor, a, 1));
  const to = view.state.doc.resolve(view.posAtDOM(focus, b, 1));
  const selected =
    view.someProp("createSelectionBetween", (create) => create(view, from, to)) ?? TextSelection.between(from, to);
  act(() => view.dispatch(view.state.tr.setSelection(selected)));
  return selected;
}

test("正向和反向拖选至标签末尾都包含完整双链，停在标签前不多复制", async () => {
  const { view, editor, changeMode } = await openNote("");
  const text = "链接到 [[目标]]";
  act(() => editor.view.dispatch(editor.state.tr.insertText(text, 1)));
  changeMode("read");
  const link = view.getByRole("button", { name: "Wiki link: 目标" });
  const label = link.lastChild!;
  const parent = link.parentNode!;
  const index = Array.from(parent.childNodes).indexOf(link);
  const start = editor.view.domAtPos(1, 1);
  const before = drag(editor.view, start.node, start.offset, parent, index);
  expect(before.to).toBe(1 + "链接到 ".length);
  expect(copySelection(editor.view).text).toBe("链接到");
  const forward = drag(editor.view, start.node, start.offset, label, label.textContent!.length);
  expect(forward.head).toBe(1 + text.length);
  const copied = copySelection(editor.view);
  expect(copied.text).toBe(text);
  expect(copied.body.querySelectorAll("a.wiki-link[data-target='目标']")).toHaveLength(1);
  expect(copied.body.textContent?.trim()).toBe("链接到 目标");
  const backward = drag(editor.view, parent, index + 1, start.node, start.offset);
  expect(backward.anchor).toBe(1 + text.length);
  expect(backward.head).toBe(1);
  expect(copySelection(editor.view).text).toBe(text);
});

test("首个链接前的空选区不扩张，只选标签时复制对应原文", async () => {
  const { view, editor, changeMode } = await openNote("");
  act(() => editor.view.dispatch(editor.state.tr.insertText("[[目标|显示名]] 后文", 1)));
  changeMode("read");
  const link = view.getByRole("button", { name: "Wiki link: 目标" });
  const parent = link.parentNode!;
  const index = Array.from(parent.childNodes).indexOf(link);
  const caret = drag(editor.view, parent, index, parent, index);
  expect(caret.empty).toBe(true);
  expect(caret.from).toBe(1);
  const chip = drag(editor.view, parent, index, parent, index + 1);
  expect(chip.empty).toBe(false);
  expect(copySelection(editor.view).text).toBe("[[目标|显示名]]");
});

test("阅读全选复制只输出一次双链，链接不继承相邻文字的粗体", async () => {
  const { view, editor, port, changeMode } = await openNote("**前缀**\n");
  await act(async () => {
    const { doc, tr, schema } = editor.state;
    editor.view.dispatch(tr.insert(doc.content.size - 1, schema.text("[[目标]]")));
    await port.current!.flush();
  });
  changeMode("read");
  const link = view.getByRole("button", { name: "Wiki link: 目标" });
  expect(link.closest("strong")).toBeNull();
  act(() => editor.view.dispatch(editor.state.tr.setSelection(new AllSelection(editor.state.doc))));
  const { text, body } = copySelection(editor.view);
  expect(text).toBe("**前缀**[[目标]]");
  expect(body.querySelectorAll("a.wiki-link[data-target='目标']")).toHaveLength(1);
  expect(body.textContent?.trim()).toBe("前缀目标");
});
