// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { releaseDocumentProviders } from "../src/host/document-provider-lifetime";
import type { HostRouteHandler } from "../src/host/host-fetch";
import { coreRoutes } from "../src/host/routes/core";
import { OkRoot } from "../src/rich/OkRoot";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { getEditorForDoc } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import {
  getHostWikiPages,
  refreshHostWikiReferenceScope,
} from "../src/vendor/open-knowledge/app/src/lib/host-features";
import { attachOkFetch } from "../src/vendor/open-knowledge/app/src/lib/ok-fetch";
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

const docName = "wiki-suggestion-scope";
const popup = () => document.querySelector('[data-suggestion-popup="wiki-link-suggestion"]');

function vault(name: string) {
  const title = `Guide ${name}`;
  const backlinks = vi.fn(async () => []);
  const routes = coreRoutes({
    listPages: () => [{ docName: name, title, docExt: "md", size: 1, modified: "2026-01-01" }],
    listDocuments: () => [{ kind: "asset", path: `${name}.png` }],
    suggestions: {
      readDocument: async (doc) => (doc === "target" ? `# ${title}` : ""),
      listBacklinks: backlinks,
    },
  });
  const pages = vi.fn<HostRouteHandler>(routes["GET /api/pages"]!);
  const headings = vi.fn<HostRouteHandler>(routes["GET /api/page-headings"]!);
  routes["GET /api/pages"] = pages;
  routes["GET /api/page-headings"] = headings;
  return { name, routes, pages, headings, backlinks };
}

async function mount(owner: ReturnType<typeof vault>, variant: "document" | "compact" = "document") {
  const onChange = vi.fn();
  const content = (host: typeof owner) => (
    <OkRoot poolKey={docName} routes={host.routes}>
      <RichMarkdownEditor docName={docName} variant={variant} value="" onChange={onChange} properties={false} />
    </OkRoot>
  );
  const app = render(content(owner));
  await waitFor(() => {
    const editor = getEditorForDoc(docName);
    expect(editor && getHostWikiPages(editor)?.snapshot?.pages.has(owner.name)).toBe(true);
  });
  return {
    editor: getEditorForDoc(docName)!,
    switchTo: (host: typeof owner) => act(async () => app.rerender(content(host))),
    park: () => app.rerender(null),
  };
}

function typeText(editor: NonNullable<ReturnType<typeof getEditorForDoc>>, text: string) {
  act(() => editor.view.dispatch(editor.state.tr.insertText(text)));
}

afterEach(() => {
  cleanup();
  releaseDocumentProviders(docName);
});

// Compact inputs have no comment plugin whose re-registration can tear down a stale menu.
test.each(["document", "compact"] as const)("%s 原位换库时撤下页面和资源，旧行和回车都不能写入", async (variant) => {
  const { editor, switchTo } = await mount(vault("first"), variant);
  typeText(editor, "[[");
  const old = await screen.findByRole("option", { name: /Guide first/ });
  expect(popup()?.textContent).toContain("first.png");
  const { doc, selection } = editor.state;
  act(() => refreshHostWikiReferenceScope(editor));
  expect(old.isConnected).toBe(true);
  await switchTo(vault("second"));
  expect(getEditorForDoc(docName)).toBe(editor);
  expect(popup()).toBeNull();
  fireEvent.mouseDown(old);
  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(editor.state.selection.eq(selection)).toBe(true);
  fireEvent.keyDown(editor.view.dom, { key: "Enter", keyCode: 13 });
  expect(editor.state.doc.textContent).toContain("[[");
  expect(editor.view.dom.querySelector("[data-wiki-link]")).toBeNull();
});

test("换库后继续输入同一页面的标题，复用新库查询并用回车插入新锚点", async () => {
  const { editor, switchTo } = await mount(vault("first"));
  typeText(editor, "[[target#");
  const old = await screen.findByRole("option", { name: /Guide first/ });
  const second = vault("second");
  await switchTo(second);
  expect(popup()).toBeNull();
  typeText(editor, "gu");
  await screen.findByRole("option", { name: /Guide second/ });
  typeText(editor, "ide");
  await screen.findByRole("option", { name: /Guide second/ });
  expect(second.headings).toHaveBeenCalledTimes(1);
  fireEvent.mouseDown(old);
  expect(editor.state.doc.textContent).toBe("[[target#guide");
  fireEvent.keyDown(editor.view.dom, { key: "Enter", keyCode: 13 });
  const chip = editor.view.dom.querySelector<HTMLElement>("[data-wiki-link]");
  expect(chip?.dataset.target).toBe("target");
  expect(chip?.dataset.anchor).toBe("guide-second");
  expect(popup()).toBeNull();
});

test.each(["pages", "headings"] as const)("%s 旧回执迟到不能覆盖新候选，停放后不借用其它宿主", async (kind) => {
  const first = vault("first");
  const second = vault("second");
  const { editor, switchTo, park } = await mount(first);
  const gate = Promise.withResolvers<void>();
  const request = first[kind].mockClear();
  const original = request.getMockImplementation()!;
  request.mockImplementationOnce(async (input) => {
    await gate.promise;
    return original(input);
  });
  const fallback = vi.fn(async () => new Response(null, { status: 404 }));
  const detach = attachOkFetch(fallback);
  try {
    typeText(editor, kind === "pages" ? "[[" : "[[target#");
    expect(request).toHaveBeenCalledTimes(1);
    const signal = request.mock.calls[0]![0].signal;
    await switchTo(second);
    expect(signal?.aborted).toBe(true);
    expect(getEditorForDoc(docName)).toBe(editor);
    typeText(editor, "guide");
    const current = await screen.findByRole("option", { name: /Guide second/ });
    if (kind === "pages") expect(second.backlinks).toHaveBeenCalledWith(docName);
    await act(async () => gate.resolve());
    expect(current.isConnected).toBe(true);
    expect(popup()?.textContent).not.toContain("first");
    park();
    expect(editor.isDestroyed).toBe(false);
    expect(popup()).toBeNull();
    typeText(editor, "s");
    expect(popup()).toBeNull();
    expect(fallback).not.toHaveBeenCalled();
  } finally {
    gate.resolve();
    detach();
  }
});
