// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AllSelection } from "@tiptap/pm/state";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { getEditorForDoc } from "@/editor/active-editor";
import { getInteractionLayer } from "@/editor/interaction-layer-host";
import { getPageListCache } from "@/editor/page-list-cache";
import { releaseDocumentProviders } from "../host/document-provider-lifetime";
import { coreRoutes } from "../host/routes/core";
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

async function openNote(initial: string) {
  const openDocument = vi.fn();
  const updates = vi.fn();
  const port: { current: RichEditorPort | null } = { current: null };
  const routes = coreRoutes({
    listPages: () => [{ docName: "目标", title: "目标", size: 0, modified: "2026-11-20", docExt: "md" }],
    listDocuments: () => [],
  });
  function Note({ mode }: { mode: EditorViewMode }) {
    const [body, setBody] = useState(initial);
    return (
      <OkRoot poolKey="reading" routes={routes} documentHost={{ openDocument }}>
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
    expect(getPageListCache()?.pages.has("目标")).toBe(true);
  });
  const editor = getEditorForDoc("来源")!;
  const changeMode = (mode: EditorViewMode) => view.rerender(<Note mode={mode} />);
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
  const clipboard = new Map<string, string>();
  fireEvent.copy(editor.view.dom, {
    clipboardData: {
      clearData: () => clipboard.clear(),
      setData: (mime: string, value: string) => clipboard.set(mime, value),
    },
  });
  expect(clipboard.get("text/plain")?.trim()).toBe("**前缀**[[目标]]");
  const { body } = new DOMParser().parseFromString(clipboard.get("text/html")!, "text/html");
  expect(body.querySelectorAll("a.wiki-link[data-target='目标']")).toHaveLength(1);
  expect(body.textContent?.trim()).toBe("前缀目标");
});
