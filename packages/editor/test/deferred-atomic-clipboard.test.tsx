// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AllSelection } from "@tiptap/pm/state";
import { afterEach, expect, test, vi } from "vitest";
import { releaseDocumentProviders } from "../src/host/document-provider-lifetime";
import { OkRoot } from "../src/rich/OkRoot";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { getEditorForDoc } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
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

const transfer = vi.hoisted(() => ({ first: Promise.withResolvers<void>(), requests: 0 }));
vi.mock(import("../src/rich/media-node-view"), async (original) => {
  const { mediaNodeView } = await original();
  return {
    mediaNodeView: <M,>(load: () => Promise<M>) => {
      const show = mediaNodeView(load);
      return async () => {
        if (++transfer.requests === 1) await transfer.first.promise;
        return show();
      };
    },
  };
});

const docName = "media-clipboard.md";

afterEach(() => {
  cleanup();
  releaseDocumentProviders(docName);
});

test("复制顶层和嵌套视频时等待或失败都保留原文，重试按当前文档显示", async () => {
  const changed = vi.fn();
  const top = "/assets/intro.mp4";
  const nested = "/assets/nested.mp4";
  const source = [
    '<video src="' + top + '" controls />',
    '说明文字',
    '<Callout type="note">\n\n<video src="' + nested + '" controls />\n\n</Callout>',
  ].join("\n\n");
  const app = render(
    <OkRoot poolKey={docName}>
      <RichMarkdownEditor docName={docName} value={source} onChange={changed} properties={false} />
    </OkRoot>,
  );
  const body = () => app.container.querySelector(".ProseMirror")!;
  await waitFor(() => expect(body().querySelectorAll('[role=status][aria-busy=true]')).toHaveLength(2));
  expect(body().querySelector(".callout-body [role=status]")).not.toBeNull();
  const editor = getEditorForDoc(docName)!;
  const before = editor.getJSON();
  const copy = () => {
    const view = editor.view;
    act(() => view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc))));
    const { dom, text } = view.serializeForClipboard(view.state.selection.content());
    expect(text).toContain(top);
    expect(text).toContain(nested);
    expect(dom.textContent).toContain("说明文字");
    expect(dom.querySelectorAll("button, [role=status]")).toHaveLength(0);
    expect(dom.textContent).not.toMatch(/Loading|Retry|Failed to load/);
    const blocks = Array.from(dom.querySelectorAll("pre.mdx-component code"),(el) => el.textContent);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain(top);
    expect(dom.querySelector(".callout-body pre.mdx-component code")?.textContent).toContain(nested);
    expect(blocks[1]).toContain(nested);
    expect(blocks[1]).not.toContain("Callout");
  };
  copy();
  await act(async () => transfer.first.reject(new Error("media request failed")));
  await waitFor(() => expect(app.getAllByRole("button",{name:"Retry"})).toHaveLength(2));
  copy();
  fireEvent.click(app.getAllByRole("button",{name:"Retry"})[0]!);
  await waitFor(() => expect(body().querySelectorAll("video.ok-video")).toHaveLength(2));
  expect(transfer.requests).toBe(2);
  expect(editor.getJSON()).toEqual(before);
  expect(changed).not.toHaveBeenCalled();
});
