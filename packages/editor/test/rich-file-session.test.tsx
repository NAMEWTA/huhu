// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { releaseDocumentProviders } from "../src/host/document-provider-lifetime";
import * as envelope from "../src/host/markdown-file-envelope";
import { OkRoot } from "../src/rich/OkRoot";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { getEditorForDoc, subscribeEditorRegistry } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import { getDescriptor, getRegisteredDescriptors } from "../src/vendor/open-knowledge/app/src/editor/registry";
import { getComponentItems } from "../src/vendor/open-knowledge/app/src/editor/slash-command/component-items";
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

// Observe the actual module edges, including direct imports from the node view and lightbox.
const views = vi.hoisted(() => new Set<string>());
vi.mock(import("../src/vendor/open-knowledge/app/src/editor/components/Pdf"), async (original) => {
  views.add("Pdf");
  return original();
});
vi.mock(import("../src/vendor/open-knowledge/app/src/editor/components/Video"), async (original) => {
  views.add("video");
  return original();
});
vi.mock(import("../src/vendor/open-knowledge/app/src/editor/components/ExcalidrawEmbed"), async (original) => {
  views.add("Excalidraw");
  return original();
});
vi.mock(import("../src/vendor/open-knowledge/app/src/editor/components/Mermaid"), async (original) => {
  views.add("MermaidFence");
  return original();
});

const docName = "cold-file-session";
afterEach(() => {
  cleanup();
  releaseDocumentProviders(docName);
  vi.restoreAllMocks();
});

test("纯正文和装饰预览不启动媒体视图，首次视频嵌入复用播放器", async () => {
  const changed = vi.fn();
  const app = render(
    <OkRoot poolKey={docName}>
      <RichMarkdownEditor docName={docName} value="普通正文" onChange={changed} properties={false} />
    </OkRoot>,
  );
  await waitFor(() => expect(getEditorForDoc(docName)?.getText()).toContain("普通正文"));
  expect(getEditorForDoc(docName)?.isEditable).toBe(true);
  const descriptors = getRegisteredDescriptors();
  for (const name of ["video", "Pdf", "MermaidFence", "Excalidraw"]) {
    expect(descriptors.find((item) => item.name === name)).toMatchObject({ hasChildren: false, isSelfClosing: true });
  }
  const preview = getComponentItems().find((item) => item.name === "component-video")?.preview;
  expect(preview).toBeDefined();
  expect([...views]).toEqual([]);
  const sample = render(<>{preview?.render()}</>);
  const poster=sample.container.querySelector("video")!;
  expect(poster.controls).toBe(true);
  expect(poster.getAttribute("poster")).toBeTruthy();
  expect(poster.closest("[inert]")).not.toBeNull();
  expect([...views]).toEqual([]);
  const Embedded = getDescriptor("WikiEmbedVideo").Component;
  expect(Embedded).toBe(getDescriptor("video").Component);
  sample.rerender(<Embedded src="/clip.mp4" title="当前视频" />);
  await waitFor(() => expect(sample.container.querySelector("video")?.title).toBe("当前视频"));
  expect([...views]).toEqual(["video"]);
  expect(app.container.querySelector(".ProseMirror")?.textContent).toContain("普通正文");
  expect(changed).not.toHaveBeenCalled();
});

test("只改字号不扫描正文，外部替换仍按文件换行和 BOM 读取且不回写", async () => {
  const body = vi.spyOn(envelope, "markdownFileBody");
  const changed = vi.fn();
  const content = (value: string, fontSize: number) => (
    <OkRoot poolKey={docName}>
      <RichMarkdownEditor docName={docName} fontSize={fontSize} value={value} onChange={changed} properties={false} />
    </OkRoot>
  );
  const original = "\uFEFF原文\r\n\r\n第二段\r\n";
  const app = render(content(original, 14));
  await waitFor(() => expect(getEditorForDoc(docName)?.getText()).toContain("第二段"));
  expect(body).toHaveBeenCalledWith(original);
  body.mockClear();
  app.rerender(content(original, 16));
  expect(body).not.toHaveBeenCalled();
  const replacement = "\uFEFF替换\r\n\r\n末段\r\n";
  app.rerender(content(replacement, 16));
  await waitFor(() => expect(getEditorForDoc(docName)?.getText()).toContain("末段"));
  expect(getEditorForDoc(docName)?.getText()).not.toMatch(/原文|\uFEFF|\r/);
  expect(changed).not.toHaveBeenCalled();
});

test("首开就绪的富文本不插入加载占位，重开停放文档仍校准新正文", async () => {
  const changed = vi.fn();
  const content = (value: string) => (
    <OkRoot poolKey={docName}>
      <RichMarkdownEditor docName={docName} value={value} onChange={changed} properties={false} />
    </OkRoot>
  );
  const placeholders: Element[] = [];
  const spy = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(".editor-ok-loading")) placeholders.push(node);
        placeholders.push(...node.querySelectorAll(".editor-ok-loading"));
      }
  });
  spy.observe(document.body, { childList: true, subtree: true });
  const app = render(content("初次正文"));
  try {
    await waitFor(() => expect(getEditorForDoc(docName)?.getText()).toContain("初次正文"));
    expect(getEditorForDoc(docName)?.isEditable).toBe(true);
    expect(placeholders).toHaveLength(0);
  } finally {
    spy.disconnect();
  }
  app.rerender(null);
  const opened: string[] = [];
  const stop = subscribeEditorRegistry(() => {
    const editor = getEditorForDoc(docName);
    if (editor) opened.push(editor.getText());
  });
  try {
    app.rerender(content("外部修改"));
    await waitFor(() => expect(getEditorForDoc(docName)?.getText()).toContain("外部修改"));
    expect(opened[0]).toContain("外部修改");
    expect(opened.join("")).not.toContain("初次正文");
  } finally {
    stop();
  }
  expect(changed).not.toHaveBeenCalled();
});
