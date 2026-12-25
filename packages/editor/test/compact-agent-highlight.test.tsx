// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { URL as FileURL } from "node:url";
import { CompactMarkdownInput } from "../src/rich/compact";
import type { ReferenceCandidate } from "../src/rich/at-reference";
import { OkRoot } from "../src/rich/OkRoot";
import { releaseDocumentProviders } from "../src/host/document-provider-lifetime";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { getEditorForDoc } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import { agentInsertFlashKey } from "../src/vendor/open-knowledge/app/src/editor/plugins/agent-insert-flash";
import "./vendor-jsdom-setup";

vi.mock("@/lib/i18n", async () => {
  const { i18n } = await import("@lingui/core");
  i18n.load("en", {});
  i18n.activate("en");
  return { i18n };
});
vi.mock("@/lib/activate-locale", () => ({ dynamicActivate: async () => undefined, getRequestedLocale: () => "en" }));
vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: { workerSrc: "test-worker" } }));

test.each(["body", "comment"])("%s 的 @ 菜单原地接收首次索引，撤权后拒绝旧行与回车", async (field) => {
  const id = `reference-${field}`;
  const docName = `compact-input/${id}`;
  let pages: ReferenceCandidate[] = [];
  const search = (query: string) => pages.filter(({ path }) => path.startsWith(query));
  const onPort = vi.fn();
  const onChange = vi.fn();
  const input = () => (
    <CompactMarkdownInput id={id} value="" onChange={onChange} onPort={onPort} pages={pages} referenceSearch={search} />
  );
  const view = render(input());
  await waitFor(() => expect(getEditorForDoc(docName)).toBeTruthy());
  const editor = getEditorForDoc(docName)!;
  await act(async () => {
    editor.view.focus();
    editor.view.dispatch(editor.state.tr.insertText("草稿 @p", 1));
  });
  const menu = await screen.findByTestId("editor-ref-menu");
  expect(menu.childElementCount).toBe(0);
  const draft = editor.state.doc;
  const selection = editor.state.selection;
  onPort.mockClear();
  onChange.mockClear();

  // The search callback stays stable and no editor transaction delivers the index.
  pages = [
    { path: "private.md", kind: "file" },
    { path: "other.md", kind: "file" },
  ];
  view.rerender(input());
  const old = within(menu).getByRole("option");
  expect(old.textContent).toContain("private.md");
  pages = [...pages, { path: "public.md", kind: "file" }];
  view.rerender(input());
  const [first, second] = within(menu).getAllByRole("option");
  const rebuild = vi.spyOn(menu, "replaceChildren");
  expect(editor.view.dom.getAttribute("aria-controls")).toBe(menu.id);
  expect(editor.view.dom.getAttribute("aria-activedescendant")).toBe(first!.id);
  fireEvent.keyDown(editor.view.dom, { key: "ArrowDown" });
  expect(editor.view.dom.getAttribute("aria-activedescendant")).toBe(second!.id);
  expect(second!.getAttribute("aria-selected")).toBe("true");
  expect(first!.getAttribute("aria-selected")).toBe("false");
  fireEvent.keyDown(editor.view.dom, { key: "ArrowUp" });
  expect(editor.view.dom.getAttribute("aria-activedescendant")).toBe(first!.id);
  fireEvent.mouseEnter(second!);
  expect(editor.view.dom.getAttribute("aria-activedescendant")).toBe(second!.id);
  expect(rebuild).not.toHaveBeenCalled();
  expect(menu.firstElementChild).toBe(first);
  pages = [];
  view.rerender(input());
  expect(menu.childElementCount).toBe(0);
  expect(menu.hidden).toBe(true);
  expect(editor.view.dom.hasAttribute("aria-activedescendant")).toBe(false);
  fireEvent.mouseDown(old);
  expect(getEditorForDoc(docName)).toBe(editor);
  expect(document.activeElement).toBe(editor.view.dom);
  expect(editor.state.doc.eq(draft)).toBe(true);
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(onPort).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();

  if (field === "comment") {
    // The editor may handle Enter normally, but it must not insert the old link.
    fireEvent.keyDown(editor.view.dom, { key: "Enter", keyCode: 13 });
    expect(editor.state.doc.textContent).toContain("草稿 @p");
    expect(editor.state.doc.toString()).not.toContain("wikiLink");
    return;
  }
  pages = [{ path: "public.md", kind: "file" }];
  view.rerender(input());
  expect(within(menu).getByRole("option").textContent).toContain("public.md");
  fireEvent.mouseDown(old);
  expect(editor.state.doc.eq(draft)).toBe(true);
  // Revoke between paint and selection, before the next React commit.
  pages = [];
  fireEvent.keyDown(editor.view.dom, { key: "Enter", keyCode: 13 });
  expect(editor.state.doc.eq(draft)).toBe(true);
  expect(menu.childElementCount).toBe(0);
});

test.each(["body", "workbench", "dialog"])("@ 菜单挂在 %s 时仅菜单内的长路径使用省略号", async (host) => {
  const id = "path-" + host;
  const path = "project/" + "长路径".repeat(36) + ".md";
  const input = (
    <CompactMarkdownInput id={id} value="" onChange={vi.fn()} referenceSearch={() => [{ path, kind: "file" }]} />
  );
  // jsdom cannot apply the surrounding CSS cascade layer. Use the actual path selectors and declarations.
  const editorCss = readFileSync(new FileURL("../src/editor.css", import.meta.url), "utf8");
  const rules = editorCss.match(/[^{}]*\.editor-ref-path\s*\{[^}]*\}/g);
  expect(rules).toHaveLength(1);
  const { container, getByTestId } = render(
    <>
      <style>{rules!.join("\n")}</style>
      <span className="editor-ref-path" data-testid="unrelated-path">
        {path}
      </span>
      {host === "body" ? (
        input
      ) : (
        <div className="hu-app">{host === "dialog" ? <dialog open>{input}</dialog> : input}</div>
      )}
    </>,
  );
  const name = "compact-input/" + id;
  await waitFor(() => expect(getEditorForDoc(name)?.view.dom.isConnected).toBe(true));
  const editor = getEditorForDoc(name)!;
  await act(async () => {
    editor.view.focus();
    editor.view.dispatch(editor.state.tr.insertText("@p", 1));
  });
  const menu = await screen.findByTestId("editor-ref-menu");
  expect(menu.parentElement).toBe(
    host === "body" ? document.body : container.querySelector(host === "dialog" ? "dialog" : ".hu-app"),
  );
  const row = within(menu).getByRole("option");
  const label = row.querySelector<HTMLElement>(".editor-ref-path")!;
  expect(label.textContent).toBe(path);
  expect(row.title).toBe(path);
  const style = getComputedStyle(label);
  expect(style.textOverflow).toBe("ellipsis");
  expect(style.overflow).toBe("hidden");
  expect(style.whiteSpace).toBe("nowrap");
  expect(getComputedStyle(getByTestId("unrelated-path")).textOverflow).not.toBe("ellipsis");
});

test("紧凑输入各自可编辑，代理插入范围高亮只在活动笔记中注册", async () => {
  const poolKey = "agent-highlight-test";
  const view = render(
    <>
      <CompactMarkdownInput id="description" value="正文" onChange={vi.fn()} />
      <CompactMarkdownInput id="comment" value="评论" onChange={vi.fn()} />
      <OkRoot poolKey={poolKey}>
        <RichMarkdownEditor docName="note" value="笔记" onChange={vi.fn()} />
      </OkRoot>
    </>,
  );
  try {
    await waitFor(() => {
      expect(getEditorForDoc("compact-input/description")?.view.dom.textContent).toBe("正文");
      expect(getEditorForDoc("compact-input/comment")?.view.dom.textContent).toBe("评论");
      const note = getEditorForDoc("note");
      expect(note && agentInsertFlashKey.getState(note.state)).toBeTruthy();
    });
    const description = getEditorForDoc("compact-input/description")!;
    const comment = getEditorForDoc("compact-input/comment")!;
    expect(agentInsertFlashKey.getState(description.state)).toBeUndefined();
    expect(agentInsertFlashKey.getState(comment.state)).toBeUndefined();
    await act(async () => {
      description.commands.insertContentAt(1, "新");
    });
    expect(description.getText()).toBe("新正文");
    expect(comment.getText()).toBe("评论");
  } finally {
    view.unmount();
    releaseDocumentProviders(poolKey);
  }
});
