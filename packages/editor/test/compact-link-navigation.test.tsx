// @vitest-environment jsdom
import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { CompactMarkdownInput, type CompactPage } from "../src/rich/compact";
import { getEditorForDoc } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import { getInteractionLayer } from "../src/vendor/open-knowledge/app/src/editor/interaction-layer-host";
import {
  __resetPageListCacheForTests,
  getPageListCache,
} from "../src/vendor/open-knowledge/app/src/editor/page-list-cache";
import { hashFromDocName } from "../src/vendor/open-knowledge/app/src/lib/doc-hash";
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

const stem = "项目/深层/会议 纪要";
const target = stem + ".mdx";
const folder = "项目/深层/日记";
const folderIndex = folder + "/index.mdx";
const emptyFolder = "项目/深层/空目录/";

beforeEach(() => {
  __resetPageListCacheForTests();
  window.history.replaceState(null, "", "/");
});

async function activate(doc: NonNullable<ReturnType<typeof getEditorForDoc>>, target: string) {
  const chip = [...doc.view.dom.querySelectorAll<HTMLElement>("[data-wiki-link]")].find(
    (item) => item.dataset.target === target,
  );
  expect(chip?.getAttribute("data-resolution-state")).toBe("resolved");
  const nodeId = chip!.dataset.nodeId!;
  const registration = getInteractionLayer(doc).getRegistration(nodeId);
  expect(registration?.handlePrimary).toBeTypeOf("function");
  await act(async () => {
    doc.view.focus();
    expect(registration?.handlePrimary?.({ nodeId, type: "wikiLink", newTab: false })).toBe(true);
  });
}

test("已有文档和目录首页的内联链接打开获准快照中的精确 MDX 文件", async () => {
  const open = vi.fn();
  const value = "[[" + stem + "]] [[" + folder + "/]]";
  const view = render(
    <CompactMarkdownInput
      id="compact-known-link"
      value={value}
      onChange={vi.fn()}
      pages={[{ path: target }, { path: folderIndex }, { path: folder + "/" }]}
      onOpenPath={open}
    />,
  );
  try {
    const docName = "compact-input/compact-known-link";
    await waitFor(() => {
      expect(getEditorForDoc(docName)).toBeTruthy();
      expect(getPageListCache()?.pages.has(stem)).toBe(true);
      expect(getPageListCache()?.pages.has(folder + "/index")).toBe(true);
    });
    const doc = getEditorForDoc(docName)!;
    await activate(doc, stem);
    await waitFor(() => expect(open).toHaveBeenCalledExactlyOnceWith(target));
    open.mockClear();
    await activate(doc, folder + "/");
    await waitFor(() => expect(open).toHaveBeenCalledExactlyOnceWith(folderIndex));
  } finally {
    view.unmount();
  }
});

test("晚到的获准索引原位刷新双链而不重建草稿，目录存在和撤销后的旧跳转按当前快照判断", async () => {
  // A confirmed unrelated page proves the first local request settled before
  // the next snapshot replaces it; an in-flight initial read cannot fake green.
  let pages: readonly CompactPage[] = [{ path: "普通笔记.md" }];
  let value = "[[" + stem + "]]";
  const changed = vi.fn((text: string) => {
    value = text;
  });
  const open = vi.fn();
  const onPort = vi.fn();
  const docName = "compact-input/compact-late-link";
  const input = () => (
    <CompactMarkdownInput
      id="compact-late-link"
      value={value}
      onPort={onPort}
      onChange={changed}
      pages={pages}
      onOpenPath={open}
    />
  );
  const view = render(input());
  try {
    await waitFor(() => {
      expect(getEditorForDoc(docName)).toBeTruthy();
      expect(getPageListCache()?.pages.has("普通笔记")).toBe(true);
      expect(getPageListCache()?.pages.has(stem)).toBe(false);
    });
    const doc = getEditorForDoc(docName)!;
    await act(async () => {
      doc.view.focus();
      doc.commands.insertContentAt(1, "未提交草稿 ");
    });
    const draft = doc.state.doc;
    const selection = doc.state.selection;
    const firstPort = onPort.mock.calls.at(-1)?.[0];
    changed.mockClear();
    onPort.mockClear();

    pages = [{ path: "普通笔记.md" }, { path: target }, { path: emptyFolder }];
    view.rerender(input());
    await waitFor(() => {
      expect(getPageListCache()?.pages.has(stem)).toBe(true);
      expect(getPageListCache()?.folderPaths.has(emptyFolder.slice(0, -1))).toBe(true);
    });
    expect(getEditorForDoc(docName)).toBe(doc);
    expect(doc.state.doc.eq(draft)).toBe(true);
    expect(doc.state.selection.eq(selection)).toBe(true);
    expect(changed).not.toHaveBeenCalled();
    expect(firstPort).toBeTruthy();
    expect(onPort).not.toHaveBeenCalled();

    await activate(doc, stem);
    await waitFor(() => expect(open).toHaveBeenCalledExactlyOnceWith(target));

    // The renderer still exists, but its authoritative snapshot no longer
    // contains the document. Do not turn an ordinary old link into a new path.
    pages = [{ path: "普通笔记.md" }, { path: emptyFolder }];
    view.rerender(input());
    await waitFor(() => expect(getPageListCache()?.pages.has(stem)).toBe(false));
    open.mockClear();
    await act(async () => {
      window.location.hash = hashFromDocName(stem);
    });
    await waitFor(() => expect(window.location.hash).toBe(""));
    expect(open).not.toHaveBeenCalled();
    expect(getEditorForDoc(docName)).toBe(doc);
    expect(doc.state.doc.eq(draft)).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  } finally {
    view.unmount();
  }
});
