// @vitest-environment jsdom
import { act, render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { getEditorForDoc } from "@/editor/active-editor";
import { CompactMarkdownInput, CompactMarkdownView } from "./compact";
import "../../test/vendor-jsdom-setup";

const catalog = vi.hoisted(() => vi.fn<(locale: string) => Promise<object>>().mockResolvedValue({}));
vi.mock("../host/locale-catalog-loaders", () => ({ editorCatalog: catalog }));
vi.mock("#huhu-editor-locale", () => import("../host/hosted-editor-locale"));
vi.mock("@/lib/i18n", () => import("../host/hosted-editor-locale"));
vi.mock("@/lib/activate-locale", () => import("../host/hosted-editor-locale"));
vi.mock("@lingui/core/macro", () => import("../vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: { workerSrc: "test-worker" } }));

test("紧凑读写视图等到设置后只取英文，切换中文时保留正文草稿和选区", async () => {
  const changed = vi.fn();
  const surfaces = (locale: string | null) => (
    <>
      <CompactMarkdownInput id="archive" value="body" locale={locale} onChange={changed} />
      <CompactMarkdownView id="preview" value="preview" locale={locale} />
    </>
  );
  const view = render(surfaces(null));
  const editor = () => getEditorForDoc("compact-input/archive");
  expect(view.container.querySelectorAll("[role=status]")).toHaveLength(2);
  expect(catalog).not.toHaveBeenCalled();
  expect(editor()).toBeFalsy();

  view.rerender(surfaces("en"));
  await waitFor(() => {
    expect(view.container.querySelectorAll("[data-ok-root][lang=en]")).toHaveLength(2);
    expect(editor()).toBeTruthy();
  });
  expect(new Set(catalog.mock.calls.map(([locale]) => locale))).toEqual(new Set(["en"]));
  const doc = editor()!;
  await act(async () => {
    doc.view.focus();
    doc.commands.insertContentAt(1, "draft ");
  });
  const { doc: draft, selection } = doc.state;
  expect(draft.textContent).toContain("draft");

  view.rerender(surfaces("zh-Hans"));
  await waitFor(() => expect(view.container.querySelectorAll("[data-ok-root][lang=zh-Hans]")).toHaveLength(2));
  expect(catalog).toHaveBeenCalledWith("zh-Hans");
  expect(editor()).toBe(doc);
  expect(doc.state.doc.eq(draft)).toBe(true);
  expect(doc.state.selection.eq(selection)).toBe(true);
});
